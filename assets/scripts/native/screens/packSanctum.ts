import { formatNum, HEROIC_SPIRITS } from '../../core/gameData';
import { PersonCard, Rarity } from '../../core/types';
import { isRewardedAdUiEnabled, WEB_EDITION_CONFIG } from '../../core/webAdProvider';
import { assignPackVisualVariety } from '../../hd2d/pixelPortraitEngine';
import { drawMysteryCardBack, drawTcgCard } from '../components/tcgCardCanvas';
import { NativeAppContext } from '../nativeTypes';
import {
  drawGlassPill,
  drawGlossyButton,
  drawLinearPill,
  drawPixelFrame,
  fontSpec,
  truncateText,
} from '../uiPrimitives';
import { drawVectorIcon } from '../vectorIcons';

/**
 * Chronicle Polis — Full-Screen Dark Velvet 3+2 Pack Opening Sanctum
 * Matches `web_03_pack_foil.png` & `web_04_pack_reveal.png` 1:1:
 * - 100% opaque full-screen dark velvet radial gradient (zero HUD ghosting, zero flat circles)
 * - Stage 1: Metallic foil booster pack with serrated tear strip, diagonal sheen, crown crest, Sanctum XP + Pity bars & dark Ad supply rows
 * - Stage 2: 0.55s Tear & Burst animation (pack shake -> top strip rip -> glowing slit -> radial orb + 36 particles)
 * - Stage 3: 3+2 upright TCG reveal grid with staggered deal-in, 3D scaleX card flip, radiant NEW S/SS flash banner, & First-Pull spotlight rects
 */

export interface RevealedCardRect {
  uid: string;
  idx: number;
  rarity: Rarity;
  x: number;
  y: number;
  w: number;
  h: number;
}

const assignedPackVarietyPulls = new WeakSet<PersonCard[]>();

interface FlipAnimState {
  elapsed: number;
  duration: number;
  rarity: Rarity;
  cardName: string;
  midpointTriggered: boolean;
}

interface NewRevealBannerState {
  rarity: 'S' | 'SS';
  name: string;
  elapsed: number;
  duration: number;
}

const TEAR_DURATION = 0.35;
const BURST_DURATION = 0.22;
const DEAL_STAGGER = 0.095;
const DEAL_CARD_DUR = 0.34;
const FLIP_DURATION = 0.38;

const RARITY_RANK: Record<Rarity, number> = { C: 1, B: 2, A: 3, S: 4, SS: 5 };

let pendingMultiCount = 1;
let pendingPrevPower = 0;
let lastFrameTimeSec = -1;
let dealAudioPlayed = 0;
let dealAnimActive = false;
let firstPullSpotlightArmed = false;
let firstPullSpotlightDelay = 0;

const activeFlips = new Map<number, FlipAnimState>();
let newRevealBanner: NewRevealBannerState | null = null;
let lastCardRects: RevealedCardRect[] = [];

function fmtCompact(n: number): string {
  return formatNum(n);
}

function easeOutBack(t: number): number {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
}

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - t, 3);
}

/** Exposes exact screen rects of the currently visible revealed cards for Tutorial Spotlight & QA. */
export function getRevealedCardRects(): RevealedCardRect[] {
  return lastCardRects.map((r) => ({ ...r }));
}

/**
 * Returns the screen rect of the highest-rarity revealed card (SS -> S -> A) in the current pull
 * so `tutorialSpotlight.ts` can spotlight the user's first historical legend!
 */
export function getFirstNotableCardRect(app?: NativeAppContext): RevealedCardRect | null {
  if (lastCardRects.length === 0) return null;
  if (app?.tutorial.cardInspectUid) {
    const exact = lastCardRects.find((r) => r.uid === app.tutorial.cardInspectUid);
    if (exact) return { ...exact };
  }
  const sorted = [...lastCardRects].sort((a, b) => RARITY_RANK[b.rarity] - RARITY_RANK[a.rarity]);
  const top = sorted[0];
  if (!top) return null;
  if (top.rarity === 'SS' || top.rarity === 'S' || top.rarity === 'A') {
    return { ...top };
  }
  return { ...top };
}

function settlePullAndPowerSurge(app: NativeAppContext): void {
  if (!app.state.lastPull) return;
  const before = app.engine.getArmyPower();
  app.engine.settleLastPull();
  const diff = app.engine.getArmyPower() - before;
  if (diff > 0) {
    app.showPowerSurge(diff, app.tr('fx.power_surge', { delta: fmtCompact(diff) }));
  }
  app.saveNow(false);
}

/** Begins the Stage 2 Foil Tear -> Burst -> Stage 3 3+2 Deal sequence. */
export function startPackOpenSequence(app: NativeAppContext, multiCount = 1): void {
  if (app.state.packsAvailable <= 0) return;
  if (app.packModal.stage === 'tearing' || app.packModal.stage === 'burst') return;

  if (app.state.lastPull) {
    settlePullAndPowerSurge(app);
  }
  if (app.state.packsAvailable <= 0) return;

  const actualMulti = multiCount > 1 ? Math.min(5, app.state.packsAvailable) : 1;
  pendingMultiCount = actualMulti;
  pendingPrevPower = app.engine.getArmyPower();

  activeFlips.clear();
  newRevealBanner = null;
  dealAudioPlayed = 0;
  dealAnimActive = false;
  firstPullSpotlightArmed = false;
  firstPullSpotlightDelay = 0;
  lastCardRects = [];

  app.packModal.open = true;
  app.packModal.stage = 'tearing';
  app.packModal.stageTimer = 0;
  app.packModal.multiMode = actualMulti > 1;
  app.packModal.justRevealedIdx = -1;
  app.packModal.dealAnimTimer = 0;
  app.audio.playPackTear();
  app.markDirty();
}

function triggerRareRevealCelebration(
  app: NativeAppContext,
  rarity: 'S' | 'SS',
  cardName: string,
  ox: number,
  oy: number
): void {
  app.audio.playRareReveal(rarity);
  newRevealBanner = {
    rarity,
    name: cardName,
    elapsed: 0,
    duration: 1.15,
  };
  app.fx.screenFlashColor = rarity === 'SS' ? '#fef08a' : '#d8b4fe';
  app.fx.screenFlashAlpha = rarity === 'SS' ? 0.42 : 0.34;
  app.fx.screenShakeTimer = rarity === 'SS' ? 0.24 : 0.16;
  app.fx.screenShakeAmp = rarity === 'SS' ? 5 : 3.2;

  const colors =
    rarity === 'SS'
      ? ['#fef08a', '#fbbf24', '#f59e0b', '#ffffff']
      : ['#f3e8ff', '#d8b4fe', '#a855f7', '#ffffff'];
  app.spawnParticles(ox, oy, rarity === 'SS' ? 36 : 26, colors, 220);
  app.spawnFloatText(ox, oy - 14, `✦ NEW ${rarity} ✦`, rarity === 'SS' ? '#fde047' : '#e9d5ff', 1.15);
}

function beginCardFlip(app: NativeAppContext, idx: number, card: PersonCard, cx: number, cy: number): void {
  if (activeFlips.has(idx)) return;
  app.audio.playClick();
  activeFlips.set(idx, {
    elapsed: 0,
    duration: FLIP_DURATION,
    rarity: card.rarity,
    cardName: app.t(card.name),
    midpointTriggered: false,
  });
  app.packModal.justRevealedIdx = idx;

  // Immediately mark flipped in engine when flip passes midpoint, or store origin for VFX
  const onMidpoint = () => {
    const flipped = app.engine.flipPullCard(idx);
    if (flipped && (flipped.rarity === 'S' || flipped.rarity === 'SS')) {
      triggerRareRevealCelebration(app, flipped.rarity, app.t(flipped.name), cx, cy);
    }
    app.saveNow(false);
  };
  // Attach midpoint handler via flip map check during tick; store cx/cy via map
  flipOrigins.set(idx, { x: cx, y: cy, onMidpoint });
  app.markDirty();
}

const flipOrigins = new Map<number, { x: number; y: number; onMidpoint: () => void }>();

function flipAllUnrevealed(app: NativeAppContext): void {
  const pull = app.state.lastPull;
  if (!pull) return;
  let bestRare: PersonCard | null = null;
  for (let i = 0; i < pull.length; i++) {
    if (!app.state.lastPullFlipped[i]) {
      const c = pull[i];
      if (!bestRare || RARITY_RANK[c.rarity] > RARITY_RANK[bestRare.rarity]) {
        bestRare = c;
      }
      if (!activeFlips.has(i)) {
        activeFlips.set(i, {
          elapsed: 0,
          duration: FLIP_DURATION,
          rarity: c.rarity,
          cardName: app.t(c.name),
          midpointTriggered: true,
        });
      }
    }
  }
  app.engine.flipAllPullCards();
  if (bestRare && (bestRare.rarity === 'SS' || bestRare.rarity === 'S')) {
    triggerRareRevealCelebration(
      app,
      bestRare.rarity,
      app.t(bestRare.name),
      app.viewport.width * 0.5,
      app.viewport.height * 0.45
    );
  }
  app.saveNow(false);
  app.markDirty();
}

/** Advances Pack Sanctum animations (tear -> burst -> staggered deal -> 3D card flips -> radiant banner). */
export function tickPackSanctum(app: NativeAppContext, dt: number): void {
  if (!app.packModal.open) return;
  const clampedDt = Math.min(0.05, Math.max(0, dt));

  if (app.packModal.stage === 'tearing') {
    app.packModal.stageTimer += clampedDt;
    if (app.packModal.stageTimer >= TEAR_DURATION) {
      const cards =
        pendingMultiCount > 1
          ? app.engine.openMultiPack(pendingMultiCount)
          : app.engine.openPack();
      if (!cards) {
        app.packModal.stage = 'idle';
        app.packModal.stageTimer = 0;
        return;
      }

      const topCard = [...cards].sort((a, b) => RARITY_RANK[b.rarity] - RARITY_RANK[a.rarity])[0];
      app.packModal.burstRarity = app.state.lastPackJackpot ? 'SS' : topCard.rarity;
      app.packModal.stage = 'burst';
      app.packModal.stageTimer = 0;

      if (app.state.lastPackJackpot) {
        app.audio.playJackpot();
      }

      const burstPalette =
        app.packModal.burstRarity === 'SS'
          ? ['#ffffff', '#fef08a', '#fbbf24', '#f59e0b']
          : app.packModal.burstRarity === 'S'
          ? ['#ffffff', '#f3e8ff', '#c084fc', '#9333ea']
          : app.packModal.burstRarity === 'A'
          ? ['#ffffff', '#a5f3fc', '#22d3ee', '#0891b2']
          : ['#ffffff', '#e0f2fe', '#7dd3fc', '#38bdf8'];

      app.spawnParticles(
        app.viewport.width * 0.5,
        app.viewport.height * 0.46,
        app.state.lastPackJackpot ? 42 : 36,
        burstPalette,
        240
      );

      if (app.state.lastPackJackpot) {
        app.spawnFloatText(
          app.viewport.width * 0.5,
          app.viewport.height * 0.36,
          app.tr('pack.jackpot'),
          '#fde047',
          1.2
        );
      }

      app.fx.screenFlashColor = burstPalette[1];
      app.fx.screenFlashAlpha = 0.36;
      app.fx.screenShakeTimer = 0.18;
      app.fx.screenShakeAmp = app.state.lastPackJackpot ? 5.5 : 3.5;

      const deltaPwr = app.engine.getArmyPower() - pendingPrevPower;
      if (deltaPwr > 0) {
        app.showPowerSurge(deltaPwr, app.tr('fx.power_surge', { delta: fmtCompact(deltaPwr) }));
      }
      app.saveNow(false);
    }
    return;
  }

  if (app.packModal.stage === 'burst') {
    app.packModal.stageTimer += clampedDt;
    if (app.packModal.stageTimer >= BURST_DURATION) {
      app.packModal.stage = 'cards';
      app.packModal.stageTimer = 0;
      app.packModal.dealAnimTimer = 0;
      dealAudioPlayed = 0;
      dealAnimActive = true;
    }
    return;
  }

  // Stage 3: Cards revealed / flipping
  if (app.state.lastPull) {
    app.packModal.stage = 'cards';
    if (dealAnimActive) {
      app.packModal.dealAnimTimer += clampedDt;

      // Trigger staggered card deal SFX once per card as it begins dealing in
      while (
        dealAudioPlayed < app.state.lastPull.length &&
        app.packModal.dealAnimTimer >= dealAudioPlayed * DEAL_STAGGER
      ) {
        app.audio.playCardDeal(dealAudioPlayed);
        dealAudioPlayed++;
      }
      if (
        app.packModal.dealAnimTimer >=
        app.state.lastPull.length * DEAL_STAGGER + DEAL_CARD_DUR + 0.05
      ) {
        dealAnimActive = false;
      }
    }

    // Advance 3D flip tweens
    for (const [idx, fl] of activeFlips.entries()) {
      fl.elapsed += clampedDt;
      if (!fl.midpointTriggered && fl.elapsed >= fl.duration * 0.5) {
        fl.midpointTriggered = true;
        const orig = flipOrigins.get(idx);
        if (orig) {
          orig.onMidpoint();
          flipOrigins.delete(idx);
        }
      }
      if (fl.elapsed >= fl.duration) {
        activeFlips.delete(idx);
      }
    }

    // Arm First-Pull Hero Dossier Spotlight once all 5 cards are revealed
    const hasUnflipped = app.state.lastPullFlipped.some((v) => !v);
    if (
      !hasUnflipped &&
      activeFlips.size === 0 &&
      !app.settings.cardInspectTutDone &&
      !app.tutorial.cardInspectUid &&
      !app.dossierCardId &&
      app.tutorial.step < 0
    ) {
      if (!firstPullSpotlightArmed) {
        firstPullSpotlightArmed = true;
        firstPullSpotlightDelay = 0;
      } else {
        firstPullSpotlightDelay += clampedDt;
        if (firstPullSpotlightDelay >= 0.65) {
          const sorted = [...app.state.lastPull].sort(
            (a, b) => RARITY_RANK[b.rarity] - RARITY_RANK[a.rarity]
          );
          const best = sorted[0];
          if (best && (best.rarity === 'SS' || best.rarity === 'S' || best.rarity === 'A')) {
            app.tutorial.cardInspectUid = best.uid;
            app.markDirty();
          }
        }
      }
    }
  }

  // Radiant New S/SS Flash Banner
  if (newRevealBanner) {
    newRevealBanner.elapsed += clampedDt;
    if (newRevealBanner.elapsed >= newRevealBanner.duration) {
      newRevealBanner = null;
    }
  }
}

function drawVelvetBackdrop(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  // 100% opaque obsidian base — guarantees ZERO Top HUD ghosting through!
  ctx.fillStyle = '#0c0a14';
  ctx.fillRect(0, 0, w, h);

  // Smooth multi-stop dark velvet radial gradient (warm velvet umber center -> plum -> obsidian edges)
  const cx = w * 0.5;
  const cy = h * 0.30;
  const maxR = Math.max(w, h) * 0.82;
  const grad = ctx.createRadialGradient(cx, cy, 8, cx, cy, maxR);
  grad.addColorStop(0, '#302216');
  grad.addColorStop(0.32, '#21191a');
  grad.addColorStop(0.64, '#151420');
  grad.addColorStop(1, '#0b0c15');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);
}

function drawProgressBar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  pct: number
): void {
  const r = h * 0.5;
  ctx.save();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fill();

  const fillW = Math.max(0, Math.min(w, w * Math.max(0, Math.min(1, pct))));
  if (fillW > 1) {
    const grad = ctx.createLinearGradient(x, y, x + w, y);
    grad.addColorStop(0, '#a855f7');
    grad.addColorStop(1, '#fbbf24');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.roundRect(x, y, fillW, h, r);
    ctx.fill();
  }
  ctx.restore();
}

function drawMetallicFoilPack(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  pw: number,
  ph: number,
  packsCount: number,
  foilLabel: string,
  timeSec: number,
  tearProgress = 0
): void {
  const x = cx - pw * 0.5;
  const y = cy - ph * 0.5;
  const radius = 16;
  const topStripH = Math.round(ph * 0.18);

  ctx.save();

  if (tearProgress > 0) {
    const shake = Math.sin(tearProgress * 28) * 0.08 * (1 - tearProgress * 0.4);
    const grow = 1 + tearProgress * 0.22;
    ctx.translate(cx, cy);
    ctx.rotate(shake);
    ctx.scale(grow, grow);
    ctx.translate(-cx, -cy);
  }

  // Warm golden outer aura glow
  ctx.save();
  ctx.shadowColor = 'rgba(245, 158, 11, 0.58)';
  ctx.shadowBlur = 34 + (tearProgress > 0 ? tearProgress * 24 : Math.sin(timeSec * 2.6) * 5);
  ctx.shadowOffsetY = 6;
  ctx.fillStyle = '#92400e';
  ctx.beginPath();
  ctx.roundRect(x, y, pw, ph, radius);
  ctx.fill();
  ctx.restore();

  // Helper to paint the foil gradient + diagonal moving sheen
  const paintFoilFill = (rx: number, ry: number, rw: number, rh: number, rr: number | [number, number, number, number]) => {
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(rx, ry, rw, rh, rr);
    ctx.clip();

    const g = ctx.createLinearGradient(x, y, x + pw * 0.85, y + ph);
    g.addColorStop(0, '#fde047');
    g.addColorStop(0.28, '#e59a24');
    g.addColorStop(0.68, '#b45309');
    g.addColorStop(1, '#78350f');
    ctx.fillStyle = g;
    ctx.fillRect(rx, ry, rw, rh);

    // Subtle crimson-gold bottom radial richness
    const innerGlow = ctx.createRadialGradient(cx, cy - ph * 0.16, 4, cx, cy, pw * 0.9);
    innerGlow.addColorStop(0, 'rgba(255, 251, 235, 0.28)');
    innerGlow.addColorStop(0.55, 'rgba(251, 191, 36, 0.06)');
    innerGlow.addColorStop(1, 'rgba(120, 30, 12, 0.26)');
    ctx.fillStyle = innerGlow;
    ctx.fillRect(rx, ry, rw, rh);

    // Diagonal moving specular light sheen
    const cycle = ((timeSec * 0.45) % 2.8) - 0.8;
    const sheenX = x + cycle * pw * 1.45;
    const sheen = ctx.createLinearGradient(sheenX - 28, y, sheenX + 28, y + ph);
    sheen.addColorStop(0, 'rgba(255, 255, 255, 0)');
    sheen.addColorStop(0.5, 'rgba(255, 255, 255, 0.34)');
    sheen.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = sheen;
    ctx.fillRect(rx, ry, rw, rh);

    // Brighten during tearing climax
    if (tearProgress > 0.45) {
      ctx.fillStyle = `rgba(255, 251, 235, ${((tearProgress - 0.45) * 0.85).toFixed(2)})`;
      ctx.fillRect(rx, ry, rw, rh);
    }

    ctx.restore();
  };

  if (tearProgress <= 0) {
    // Intact Foil Booster Pack (Stage 1)
    paintFoilFill(x, y, pw, ph, radius);

    // Subtle top foil crimp ridges & tear perforation line
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(x, y, pw, ph, radius);
    ctx.clip();
    ctx.strokeStyle = 'rgba(255, 251, 235, 0.22)';
    ctx.lineWidth = 1;
    for (let sx = x + 8; sx < x + pw - 6; sx += 7) {
      ctx.beginPath();
      ctx.moveTo(sx, y + 3);
      ctx.lineTo(sx, y + 11);
      ctx.stroke();
    }
    ctx.setLineDash([4, 3]);
    ctx.strokeStyle = 'rgba(255, 251, 235, 0.32)';
    ctx.beginPath();
    ctx.moveTo(x + 4, y + topStripH);
    ctx.lineTo(x + pw - 4, y + topStripH);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();

    // Outer crisp cream-white foil border
    ctx.strokeStyle = '#fffbeb';
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.roundRect(x + 1.4, y + 1.4, pw - 2.8, ph - 2.8, radius - 1.4);
    ctx.stroke();

    // Embossed crown emblem + pack count + HUMANITY PACK label
    drawVectorIcon(ctx, 'crown', cx, cy - 26, 38, '#fffbeb', 2.2);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffffff';
    ctx.font = fontSpec(900, 26);
    ctx.fillText(`×${packsCount}`, cx, cy + 16);

    ctx.fillStyle = 'rgba(255, 251, 235, 0.94)';
    ctx.font = fontSpec(800, 9.6);
    ctx.fillText(truncateText(ctx, foilLabel, pw - 16), cx, cy + 40);
  } else {
    // Tearing Foil Pack (Stage 2)
    // Lower body
    const bodyY = y + topStripH;
    const bodyH = ph - topStripH;
    paintFoilFill(x, bodyY, pw, bodyH, [2, 2, radius, radius]);
    ctx.strokeStyle = '#fffbeb';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.roundRect(x + 1.3, bodyY, pw - 2.6, bodyH - 1.3, [2, 2, radius - 1.3, radius - 1.3]);
    ctx.stroke();

    drawVectorIcon(ctx, 'crown', cx, bodyY + bodyH * 0.42, 36, '#fffbeb', 2.2);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fffbeb';
    ctx.font = fontSpec(900, 10.5);
    ctx.fillText(truncateText(ctx, foilLabel, pw - 14), cx, bodyY + bodyH * 0.68);

    // Ripping top serrated strip flying upward & rotating off
    const ripQ = Math.max(0, Math.min(1, (tearProgress - 0.18) / 0.82));
    ctx.save();
    ctx.globalAlpha = Math.max(0, 1 - ripQ * 1.15);
    ctx.translate(x + ripQ * 42, y - ripQ * 48);
    ctx.rotate(ripQ * 0.48);
    paintFoilFill(0, 0, pw, topStripH, [radius, radius, 2, 2]);
    ctx.strokeStyle = '#fffbeb';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.roundRect(1.2, 1.2, pw - 2.4, topStripH - 1.2, [radius - 1.2, radius - 1.2, 2, 2]);
    ctx.stroke();
    ctx.restore();

    // Glowing golden/white slit light beam expanding across the tear line
    const slitQ = Math.max(0, Math.min(1, (tearProgress - 0.15) / 0.85));
    if (slitQ > 0.02) {
      const slitW = pw * (0.4 + slitQ * 1.7);
      const slitH = 6 + slitQ * 22;
      ctx.save();
      ctx.shadowColor = '#fde047';
      ctx.shadowBlur = 32;
      const slitGrad = ctx.createLinearGradient(cx - slitW * 0.5, bodyY, cx + slitW * 0.5, bodyY);
      slitGrad.addColorStop(0, 'rgba(255, 255, 255, 0)');
      slitGrad.addColorStop(0.25, '#fef08a');
      slitGrad.addColorStop(0.5, '#ffffff');
      slitGrad.addColorStop(0.75, '#fef08a');
      slitGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = slitGrad;
      ctx.beginPath();
      ctx.roundRect(cx - slitW * 0.5, bodyY - slitH * 0.5, slitW, slitH, slitH * 0.5);
      ctx.fill();
      ctx.restore();
    }
  }

  ctx.restore();
}

function drawBurstStage(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  rarity: Rarity,
  progress: number
): void {
  const cx = w * 0.5;
  const cy = h * 0.46;
  const p = Math.max(0, Math.min(1, progress));
  const radius = 50 + easeOutCubic(p) * Math.max(w, h) * 0.62;
  const alpha = p < 0.65 ? 0.95 : Math.max(0, (1 - p) / 0.35);

  const midCol =
    rarity === 'SS'
      ? '#fde047'
      : rarity === 'S'
      ? '#d8b4fe'
      : rarity === 'A'
      ? '#67e8f9'
      : '#bae6fd';
  const outerCol =
    rarity === 'SS'
      ? 'rgba(245, 158, 11, 0)'
      : rarity === 'S'
      ? 'rgba(147, 51, 234, 0)'
      : rarity === 'A'
      ? 'rgba(8, 145, 178, 0)'
      : 'rgba(56, 189, 248, 0)';

  ctx.save();
  ctx.globalAlpha = alpha;

  // Radial orb expansion
  const g = ctx.createRadialGradient(cx, cy, 4, cx, cy, radius);
  g.addColorStop(0, '#ffffff');
  g.addColorStop(0.36, midCol);
  g.addColorStop(1, outerCol);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.fill();

  // Crisp light rays radiating from center
  ctx.translate(cx, cy);
  ctx.rotate(p * 0.5);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
  ctx.lineWidth = 2.5;
  for (let i = 0; i < 12; i++) {
    ctx.rotate((Math.PI * 2) / 12);
    ctx.beginPath();
    ctx.moveTo(radius * 0.16, 0);
    ctx.lineTo(radius * 0.92, 0);
    ctx.stroke();
  }
  ctx.restore();
}

function drawNewPullBannerOverlay(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  banner: NewRevealBannerState
): void {
  const p = banner.elapsed / Math.max(0.01, banner.duration);
  const alpha = p < 0.14 ? p / 0.14 : p > 0.76 ? Math.max(0, (1 - p) / 0.24) : 1;
  const popScale = p < 0.2 ? 0.65 + easeOutBack(p / 0.2) * 0.35 : 1;
  const isSS = banner.rarity === 'SS';

  ctx.save();
  ctx.globalAlpha = alpha;

  // Full-screen radiant flash behind banner
  const cx = w * 0.5;
  const cy = h * 0.45;
  const rad = Math.max(w, h) * 0.65;
  const bg = ctx.createRadialGradient(cx, cy, 8, cx, cy, rad);
  if (isSS) {
    bg.addColorStop(0, 'rgba(254, 240, 138, 0.72)');
    bg.addColorStop(0.45, 'rgba(245, 158, 11, 0.28)');
    bg.addColorStop(1, 'rgba(0, 0, 0, 0)');
  } else {
    bg.addColorStop(0, 'rgba(192, 132, 252, 0.68)');
    bg.addColorStop(0.45, 'rgba(124, 58, 237, 0.24)');
    bg.addColorStop(1, 'rgba(0, 0, 0, 0)');
  }
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Center pill banner
  const text = `✦ NEW ${banner.rarity} · ${banner.name} ✦`;
  ctx.font = fontSpec(900, 15.5);
  const bw = Math.min(w - 32, ctx.measureText(text).width + 40);
  const bh = 42;

  ctx.translate(cx, cy);
  ctx.scale(popScale, popScale);
  drawLinearPill(
    ctx,
    -bw * 0.5,
    -bh * 0.5,
    bw,
    bh,
    isSS
      ? ['#b45309', '#f59e0b', '#fef08a', '#f59e0b', '#b45309']
      : ['#5b21b6', '#a855f7', '#5b21b6'],
    {
      radius: 21,
      borderColor: isSS ? '#ffffff' : '#e9d5ff',
      borderWidth: 2,
      shadowColor: isSS ? 'rgba(251, 191, 36, 0.78)' : 'rgba(168, 85, 247, 0.78)',
      shadowBlur: 32,
      shadowOffsetY: 0,
    }
  );
  ctx.fillStyle = isSS ? '#1c1306' : '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(truncateText(ctx, text, bw - 20), 0, 1);

  ctx.restore();
}

function drawDarkAdSupplyRow(
  ctx: CanvasRenderingContext2D,
  app: NativeAppContext,
  id: string,
  x: number,
  y: number,
  w: number,
  h: number,
  label: string,
  pillLabel: string,
  showPlayIcon: boolean,
  disabled: boolean,
  onTap: () => void
): void {
  ctx.save();
  if (disabled) ctx.globalAlpha = 0.45;

  drawGlassPill(ctx, x, y, w, h, {
    bg: 'rgba(255, 255, 255, 0.065)',
    borderColor: 'rgba(147, 197, 253, 0.28)',
    borderWidth: 1,
    radius: 11,
    topSheen: false,
  });

  // Compact right blue AD pill
  ctx.font = fontSpec(800, 9.5);
  const pillTextW = ctx.measureText(pillLabel).width;
  const pillW = Math.max(44, Math.ceil(pillTextW + (showPlayIcon ? 24 : 16)));
  const pillH = 22;
  const pillX = x + w - 10 - pillW;
  const pillY = y + (h - pillH) * 0.5;

  drawLinearPill(ctx, pillX, pillY, pillW, pillH, ['#3b82f6', '#2563eb'], {
    radius: 11,
  });

  ctx.fillStyle = '#ffffff';
  ctx.textBaseline = 'middle';
  if (showPlayIcon) {
    const iconSize = 8;
    const contentW = iconSize + 3 + pillTextW;
    const startX = pillX + (pillW - contentW) * 0.5;
    drawVectorIcon(ctx, 'play', startX + iconSize * 0.5, pillY + pillH * 0.5, iconSize, '#ffffff');
    ctx.textAlign = 'left';
    ctx.fillText(pillLabel, startX + iconSize + 3, pillY + pillH * 0.52);
  } else {
    ctx.textAlign = 'center';
    ctx.fillText(pillLabel, pillX + pillW * 0.5, pillY + pillH * 0.52);
  }

  // Left sleek white text
  ctx.font = fontSpec(700, 11.5);
  ctx.fillStyle = '#f8fafc';
  ctx.textAlign = 'left';
  ctx.fillText(truncateText(ctx, label, pillX - x - 18), x + 12, y + h * 0.52);

  ctx.restore();

  if (!disabled) {
    app.hits.addHit(id, x, y, w, h, onTap);
  }
}

/**
 * Main render entry for the Full-Screen Pack Opening Sanctum.
 * Automatically advances animations using `app.fx.timeSec` delta if `tickPackSanctum` wasn't called separately.
 */
export function renderPackSanctum(ctx: CanvasRenderingContext2D, app: NativeAppContext): void {
  if (!app.packModal.open) {
    lastFrameTimeSec = -1;
    return;
  }

  // Self-advance timer smoothly using app.fx.timeSec so animations work out-of-the-box
  if (lastFrameTimeSec >= 0) {
    const dt = app.fx.timeSec - lastFrameTimeSec;
    if (dt > 0.0001 && dt < 0.25) {
      tickPackSanctum(app, dt);
    }
  }
  lastFrameTimeSec = app.fx.timeSec;

  const { width: w, height: h } = app.viewport;
  const s = app.state;
  const safe = app.safe;
  const timeSec = app.fx.timeSec;

  // Full-screen modal touch barrier
  app.hits.addModalBarrier('pack-sanctum-barrier', w, h, () => {});

  // 100% opaque dark velvet radial background
  drawVelvetBackdrop(ctx, w, h);

  // ── Top Bar (respects safe.topInset & safe.row1RightClear to sit cleanly LEFT of TT capsule) ──
  const topY = safe.topInset;
  const headerH = 28;
  const headerRight = w - safe.row1RightClear;

  // Stage 2: Tearing / Burst header & center animation
  if (app.packModal.stage === 'tearing' || app.packModal.stage === 'burst') {
    ctx.save();
    ctx.font = fontSpec(900, 13);
    ctx.fillStyle = '#fef3c7';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    const openLabel = `✦ ${app.tr('pack.opening')}`;
    ctx.fillText(truncateText(ctx, openLabel, headerRight - 72), 12, topY + headerH * 0.5);

    const openW = Math.min(headerRight - 72, ctx.measureText(openLabel).width);
    const pText = app.tr('pack.paused');
    ctx.font = fontSpec(800, 9);
    const pw = ctx.measureText(pText).width + 14;
    drawGlassPill(ctx, 18 + openW, topY + 5, pw, 18, {
      bg: 'rgba(251, 191, 36, 0.22)',
      borderColor: 'rgba(251, 191, 36, 0.5)',
      radius: 9,
      topSheen: false,
    });
    ctx.fillStyle = '#fde047';
    ctx.textAlign = 'center';
    ctx.fillText(pText, 18 + openW + pw * 0.5, topY + 14.2);
    ctx.restore();

    if (app.packModal.stage === 'tearing') {
      const p = Math.min(1, app.packModal.stageTimer / TEAR_DURATION);
      drawMetallicFoilPack(
        ctx,
        w * 0.5,
        h * 0.46,
        136,
        182,
        s.packsAvailable,
        app.tr('pack.foil_label'),
        timeSec,
        p
      );
    } else {
      const p = Math.min(1, app.packModal.stageTimer / BURST_DURATION);
      drawBurstStage(ctx, w, h, app.packModal.burstRarity, p);
    }
    return;
  }

  // Left Sanctum Lv.X pill (golden-bordered dark pill matching web_03 & web_04)
  const sanctumPillTxt = app.tr('pack.sanctum_lv', { level: s.sanctumLevel });
  ctx.font = fontSpec(800, 10);
  const spW = Math.ceil(ctx.measureText(sanctumPillTxt).width) + 16;
  const spH = 22;
  const spY = topY + (headerH - spH) * 0.5;
  drawGlassPill(ctx, 10, spY, spW, spH, {
    bg: 'rgba(251, 191, 36, 0.20)',
    borderColor: 'rgba(251, 191, 36, 0.52)',
    radius: 11,
    topSheen: false,
  });
  ctx.fillStyle = '#fde047';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(sanctumPillTxt, 10 + spW * 0.5, spY + spH * 0.53);

  // Optional multi-pull badge next to Sanctum Lv in Stage 3
  if (s.lastPull && s.lastMultiPullSummary) {
    const ms = s.lastMultiPullSummary;
    const msTxt = app.tr('pack.multi_badge', { packs: ms.packs, cards: ms.totalCards });
    ctx.font = fontSpec(800, 10.5);
    ctx.fillStyle = '#fde68a';
    ctx.textAlign = 'left';
    ctx.fillText(msTxt, 10 + spW + 8, spY + spH * 0.53);
  }

  // Right Dark-Oak & Antique-Gold chamfered pixel `×` close button cleanly to the LEFT of TT capsule
  const closeW = 28;
  const closeH = 26;
  const closeX = headerRight - closeW;
  const closeY = topY + (headerH - closeH) * 0.5;
  ctx.save();
  drawPixelFrame(ctx, closeX, closeY, closeW, closeH, {
    bgTop: '#2b1e13',
    bgBottom: '#18100a',
    borderColor: '#C9983E',
    cut: 3,
    offsetShadow: false,
  });
  drawVectorIcon(ctx, 'close', closeX + closeW * 0.5, closeY + closeH * 0.5, 10.5, '#F5DFA4', 2.1);
  ctx.restore();

  const handleCloseSanctum = () => {
    app.audio.playClick();
    app.tutorial.cardInspectUid = null;
    if (app.state.lastPull) {
      settlePullAndPowerSurge(app);
    }
    activeFlips.clear();
    newRevealBanner = null;
    lastCardRects = [];
    app.closePackModal();
  };
  app.hits.addHit('pack-close-top', closeX - 6, closeY - 6, closeW + 12, closeH + 12, handleCloseSanctum);

  // ══════════════════════════════════════════════════════════════════════════
  // STAGE 3: 3+2 UPRIGHT TCG REVEAL GRID (web_04_pack_reveal.png 1:1)
  // ══════════════════════════════════════════════════════════════════════════
  if (s.lastPull && s.lastPull.length > 0) {
    const pull = s.lastPull;
    const hasUnflipped = s.lastPullFlipped.some((v) => !v);
    const multiSum = s.lastMultiPullSummary;

    let contentTop = topY + headerH + 6;

    // Optional Golden Jackpot / Multi-Pull Summary Ribbon
    if (s.lastPackJackpot || multiSum) {
      const ribH = 24;
      const ribX = 10;
      const ribW = w - 20;
      let ribText = '';
      if (s.lastPackJackpot && multiSum) {
        ribText = `${app.tr('pack.jackpot_short')} · ${app.tr('pack.multi_settled', {
          count: multiSum.totalCards - 5,
          pop: fmtCompact(multiSum.popGain),
          soldiers: fmtCompact(multiSum.soldierGain),
          gold: fmtCompact(multiSum.goldGain),
        })}`;
      } else if (s.lastPackJackpot) {
        // Proper space around ` · ` after Golden Jackpot!
        ribText = `${app.tr('pack.jackpot_short')} · ${app.tr('pack.jackpot_sub')}`;
      } else if (multiSum) {
        ribText = app.tr('pack.multi_settled', {
          count: multiSum.totalCards - 5,
          pop: fmtCompact(multiSum.popGain),
          soldiers: fmtCompact(multiSum.soldierGain),
          gold: fmtCompact(multiSum.goldGain),
        });
      }

      if (s.lastPackJackpot) {
        drawLinearPill(
          ctx,
          ribX,
          contentTop,
          ribW,
          ribH,
          ['#b45309', '#f59e0b', '#fef08a', '#f59e0b', '#b45309'],
          {
            radius: 12,
            shadowColor: 'rgba(251, 191, 36, 0.58)',
            shadowBlur: 18,
            shadowOffsetY: 2,
          }
        );
        ctx.fillStyle = '#1c1306';
      } else {
        drawGlassPill(ctx, ribX, contentTop, ribW, ribH, {
          bg: 'rgba(34, 197, 94, 0.18)',
          borderColor: 'rgba(74, 222, 128, 0.55)',
          radius: 9,
          topSheen: false,
        });
        ctx.fillStyle = '#bbf7d0';
      }
      ctx.font = fontSpec(900, 10.2);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(truncateText(ctx, ribText, ribW - 16), w * 0.5, contentTop + ribH * 0.53);
      contentTop += ribH + 8;
    }

    // Bottom Action Bar geometry
    const bottomPad = Math.max(12, safe.bottomInset + 4);
    const btnRowH = 44;
    const revealAllH = hasUnflipped ? 38 : 0;
    const revealGap = hasUnflipped ? 8 : 0;
    const footerTotalH = btnRowH + revealAllH + revealGap;
    const footerTopY = h - bottomPad - footerTotalH;

    // 3+2 Upright TCG Card Grid layout (balanced vertical centering, aspect ~0.64)
    const gridPadX = 10;
    const gridGap = 8;
    const availH = Math.max(240, footerTopY - contentTop - 16);
    let cardW = Math.floor((w - gridPadX * 2 - gridGap * 2) / 3);
    let cardH = Math.round(cardW / 0.62);
    if (cardH * 2 + gridGap > availH) {
      cardH = Math.floor((availH - gridGap) * 0.5);
      cardW = Math.min(cardW, Math.round(cardH * 0.67));
    }

    const totalGridH = cardH * 2 + gridGap;
    const gridStartY = Math.round(contentTop + Math.max(4, (availH - totalGridH) * 0.5));
    const row1TotalW = cardW * 3 + gridGap * 2;
    const row1StartX = Math.round((w - row1TotalW) * 0.5);
    const row2TotalW = cardW * 2 + gridGap;
    const row2StartX = Math.round((w - row2TotalW) * 0.5);

    const nextRects: RevealedCardRect[] = [];

    if (pull.length > 1 && !assignedPackVarietyPulls.has(pull)) {
      assignedPackVarietyPulls.add(pull);
      assignPackVisualVariety(pull, [...s.livingRoster, ...s.heroicSpirits]);
    }

    for (let i = 0; i < pull.length; i++) {
      const card = pull[i];
      const isTopRow = i < 3;
      const col = isTopRow ? i : i - 3;
      const cx0 = (isTopRow ? row1StartX : row2StartX) + col * (cardW + gridGap);
      const cy0 = gridStartY + (isTopRow ? 0 : cardH + gridGap);

      nextRects.push({
        uid: card.uid,
        idx: i,
        rarity: card.rarity,
        x: cx0,
        y: cy0,
        w: cardW,
        h: cardH,
      });

      // Staggered deal-in tween (only active after live pack tear; instant full-visibility on reopen/QA)
      let dealScale = 1;
      let dealOffY = 0;
      let dealAlpha = 1;
      if (dealAnimActive) {
        const localDealT = (app.packModal.dealAnimTimer - i * DEAL_STAGGER) / DEAL_CARD_DUR;
        const dealP = Math.max(0, Math.min(1, localDealT));
        if (dealP <= 0.01) continue;
        dealScale = dealP < 1 ? 0.6 + easeOutBack(dealP) * 0.4 : 1;
        dealOffY = dealP < 1 ? (1 - easeOutCubic(dealP)) * 34 : 0;
        dealAlpha = dealP < 1 ? Math.min(1, dealP * 2.2) : 1;
      }

      const flip = activeFlips.get(i);
      const isFlipped = Boolean(s.lastPullFlipped[i]);

      ctx.save();
      if (dealOffY !== 0) ctx.translate(0, dealOffY);

      if (flip) {
        // 3D scaleX card-flip tween: 1 -> 0 (mystery back) -> 1 (revealed face)
        const fp = Math.min(1, flip.elapsed / flip.duration);
        const showFront = fp >= 0.5;
        const scaleX = showFront
          ? Math.max(0.04, (fp - 0.5) * 2)
          : Math.max(0.04, 1 - fp * 2);

        if (!showFront) {
          ctx.translate(cx0 + cardW * 0.5, cy0 + cardH * 0.5);
          ctx.scale(scaleX * dealScale, dealScale);
          ctx.translate(-(cx0 + cardW * 0.5), -(cy0 + cardH * 0.5));
          drawMysteryCardBack(ctx, card.rarity, cx0, cy0, cardW, cardH, timeSec, app.lang);
        } else {
          drawTcgCard(ctx, card, cx0, cy0, cardW, cardH, {
            lang: app.lang,
            compact: true,
            showGlow: true,
            alpha: dealAlpha,
            scale: dealScale,
            scaleX,
            getHeadshot: (c) => app.getPortraitCanvas(c, 'headshot'),
          });
        }
      } else if (!isFlipped) {
        // Face-down pulsing mystery card back (NEW S / NEW SS)
        if (dealAlpha < 1) ctx.globalAlpha *= dealAlpha;
        if (dealScale !== 1) {
          ctx.translate(cx0 + cardW * 0.5, cy0 + cardH * 0.5);
          ctx.scale(dealScale, dealScale);
          ctx.translate(-(cx0 + cardW * 0.5), -(cy0 + cardH * 0.5));
        }
        drawMysteryCardBack(ctx, card.rarity, cx0, cy0, cardW, cardH, timeSec, app.lang);

        app.hits.addHit(`pack-flip-${i}`, cx0, cy0, cardW, cardH, () => {
          beginCardFlip(app, i, card, cx0 + cardW * 0.5, cy0 + cardH * 0.5);
        });
      } else {
        // Revealed upright TCG Card
        drawTcgCard(ctx, card, cx0, cy0, cardW, cardH, {
          lang: app.lang,
          compact: true,
          showGlow: true,
          alpha: dealAlpha,
          scale: dealScale,
          getHeadshot: (c) => app.getPortraitCanvas(c, 'headshot'),
        });

        app.hits.addHit(`pack-card-${i}`, cx0, cy0, cardW, cardH, () => {
          app.audio.playClick();
          if (app.tutorial.cardInspectUid) {
            app.tutorial.cardInspectUid = null;
            app.settings.cardInspectTutDone = true;
            app.persistSettings();
          }
          app.openDossier(card.uid);
        });
      }

      ctx.restore();
    }

    lastCardRects = nextRects;

    // Bottom Action Bar: optional `Reveal All S / SS` pill above `Close` / `1 Pack` / `5× RIP ⚡`
    let rowY = footerTopY;
    if (hasUnflipped) {
      const rx = 10;
      const rw = w - 20;
      drawGlossyButton(ctx, rx, rowY, rw, revealAllH, {
        label: app.tr('pack.reveal_all'),
        colors: ['#7c3aed', '#a855f7', '#f59e0b'],
        textColor: '#ffffff',
        borderColor: '#f3e8ff',
        glowColor: 'rgba(168, 85, 247, 0.55)',
        glowBlur: 18,
        radius: 12,
        fontSize: 12.5,
        fontWeight: 900,
      });
      app.hits.addHit('pack-reveal-all', rx, rowY, rw, revealAllH, () => {
        flipAllUnrevealed(app);
      });
      rowY += revealAllH + revealGap;
    }

    // 3-Button Row: Close (0.9fr) | 1 Pack (1.0fr emerald) | 5× RIP ⚡ (1.25fr orange-gold)
    const barX = 10;
    const barW = w - 20;
    const gap = 7;
    const totalFr = 0.9 + 1.0 + 1.25;
    const wClose = Math.round(((barW - gap * 2) * 0.9) / totalFr);
    const wAgain = Math.round(((barW - gap * 2) * 1.0) / totalFr);
    const wMulti = barW - gap * 2 - wClose - wAgain;

    // 1) Close (dark glass)
    drawGlassPill(ctx, barX, rowY, wClose, btnRowH, {
      bg: 'rgba(255, 255, 255, 0.09)',
      borderColor: 'rgba(255, 255, 255, 0.26)',
      radius: 11,
      topSheen: false,
    });
    ctx.fillStyle = '#e2e8f0';
    ctx.font = fontSpec(800, 12.5);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(app.tr('pack.close'), barX + wClose * 0.5, rowY + btnRowH * 0.52);
    app.hits.addHit('pack-settle-close', barX, rowY, wClose, btnRowH, handleCloseSanctum);

    // 2) 1 Pack (rich emerald green gradient)
    const xAgain = barX + wClose + gap;
    const canAgain = s.packsAvailable > 0;
    drawGlossyButton(ctx, xAgain, rowY, wAgain, btnRowH, {
      label: canAgain ? app.tr('pack.again_1') : app.tr('pack.empty'),
      colors: ['#22c55e', '#1ea34e', '#15803d'],
      textColor: '#ffffff',
      borderColor: 'rgba(187, 247, 208, 0.45)',
      glowColor: 'rgba(21, 128, 61, 0.36)',
      glowBlur: 14,
      radius: 11,
      fontSize: 12.5,
      fontWeight: 900,
      vertical: true,
      disabled: !canAgain,
    });
    if (canAgain) {
      app.hits.addHit('pack-again-1', xAgain, rowY, wAgain, btnRowH, () => {
        startPackOpenSequence(app, 1);
      });
    }

    // 3) 5× RIP ⚡ (luminous orange-gold gradient with outer glow)
    const xMulti = xAgain + wAgain + gap;
    const canMulti = s.packsAvailable >= 2;
    const multiCount = Math.min(5, s.packsAvailable);
    drawGlossyButton(ctx, xMulti, rowY, wMulti, btnRowH, {
      label: canMulti ? app.tr('pack.multi_rip', { count: multiCount }) : app.tr('pack.need_2'),
      colors: ['#f59e0b', '#ea580c', '#dc2626'],
      textColor: '#ffffff',
      borderColor: '#fef08a',
      glowColor: 'rgba(234, 88, 12, 0.55)',
      glowBlur: 18,
      radius: 11,
      fontSize: 12.5,
      fontWeight: 900,
      disabled: !canMulti,
    });
    if (canMulti) {
      app.hits.addHit('pack-again-multi', xMulti, rowY, wMulti, btnRowH, () => {
        startPackOpenSequence(app, 5);
      });
    }

    // Radiant New S / SS Acquisition Flash Overlay
    if (newRevealBanner) {
      drawNewPullBannerOverlay(ctx, w, h, newRevealBanner);
    }
    return;
  }

  // ══════════════════════════════════════════════════════════════════════════
  // STAGE 1: FOIL PACK READY (web_03_pack_foil.png 1:1)
  // ══════════════════════════════════════════════════════════════════════════
  lastCardRects = [];

  // Sanctum Lv + Hero Drop Rate + XP Box right below top bar
  const sBoxX = 10;
  const sBoxY = topY + headerH + 8;
  const sBoxW = w - 20;
  const sBoxH = 44;
  const xpNeed = app.engine.getSanctumXpNeeded();
  const xpFrac = s.sanctumLevel >= 15 ? 1 : s.sanctumXp / Math.max(1, xpNeed);
  const rates = app.engine.getSanctumHeroRates();

  drawGlassPill(ctx, sBoxX, sBoxY, sBoxW, sBoxH, {
    bg: 'rgba(255, 255, 255, 0.06)',
    borderColor: 'rgba(251, 191, 36, 0.40)',
    radius: 10,
    topSheen: false,
  });

  ctx.textBaseline = 'middle';
  ctx.font = fontSpec(800, 10.5);
  ctx.fillStyle = '#fef3c7';
  ctx.textAlign = 'left';
  ctx.fillText(
    app.tr('pack.sanctum_rate', {
      level: s.sanctumLevel,
      rate: Math.round(rates.heroChance * 100),
    }),
    sBoxX + 10,
    sBoxY + 15
  );

  ctx.fillStyle = '#fde047';
  ctx.textAlign = 'right';
  ctx.fillText(
    s.sanctumLevel >= 15 ? 'MAX' : `${s.sanctumXp}/${xpNeed} XP`,
    sBoxX + sBoxW - 10,
    sBoxY + 15
  );
  drawProgressBar(ctx, sBoxX + 10, sBoxY + 29, sBoxW - 20, 6.5, xpFrac);

  // Bottom Supply Dock: Online Playtime Recharge Card (always visible) + optional Ad Boost rows
  const adsEnabled = isRewardedAdUiEnabled();
  const bottomPad = Math.max(12, safe.bottomInset + 6);
  const adRowH = 42;
  const adGap = 8;
  const onlineCardH = adsEnabled ? 50 : 62;
  const hintH = adsEnabled ? 0 : 18;

  let bottomBlockTop = h - bottomPad;

  if (adsEnabled) {
    const ad2Y = bottomBlockTop - adRowH;
    const ad1Y = ad2Y - adGap - adRowH;

    drawDarkAdSupplyRow(
      ctx,
      app,
      'pack-ad-supply',
      10,
      ad1Y,
      w - 20,
      adRowH,
      app.tr('pack.ad_supply', { left: s.adPackUsesLeft }),
      'AD',
      true,
      s.adPackUsesLeft <= 0,
      () => {
        app.audio.playClick();
        app.triggerRewardedAd('extra_packs', () => {
          app.engine.rewardAdPacks();
          app.audio.playQuestClaim();
        });
      }
    );

    drawDarkAdSupplyRow(
      ctx,
      app,
      'pack-ad-daily',
      10,
      ad2Y,
      w - 20,
      adRowH,
      s.dailyDoubled ? app.tr('pack.ad_daily_done') : app.tr('pack.ad_daily'),
      '2× AD',
      false,
      s.dailyDoubled,
      () => {
        app.audio.playClick();
        app.triggerRewardedAd('daily_double', () => {
          app.engine.rewardAdDoubleDaily();
          app.audio.playQuestClaim();
        });
      }
    );

    bottomBlockTop = ad1Y - adGap;
  } else {
    // Subtle progression hint line at the very bottom
    const hintY = bottomBlockTop - 8;
    ctx.save();
    ctx.font = fontSpec(600, 9.4);
    ctx.fillStyle = 'rgba(226, 232, 240, 0.72)';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(truncateText(ctx, app.tr('pack.sources_hint'), w - 24), w * 0.5, hintY);
    ctx.restore();
    bottomBlockTop -= hintH + 4;
  }

  // Online Playtime Pack Supply Card
  const onlineY = bottomBlockTop - onlineCardH;
  const maxBanked = WEB_EDITION_CONFIG.onlinePackMaxStored;
  const intervalSec = WEB_EDITION_CONFIG.onlinePackIntervalSec;
  const isBankFull = s.onlinePacksReady >= maxBanked;
  const remSec = Math.max(0, Math.ceil(intervalSec - s.onlinePackChargeSec));
  const remMin = Math.floor(remSec / 60);
  const remRem = remSec % 60;
  const timeFmt = `${String(remMin).padStart(2, '0')}:${String(remRem).padStart(2, '0')}`;
  const chargeFrac = isBankFull ? 1 : Math.max(0, Math.min(1, s.onlinePackChargeSec / Math.max(1, intervalSec)));
  const hasReady = s.onlinePacksReady > 0;

  drawGlassPill(ctx, 10, onlineY, w - 20, onlineCardH, {
    bg: hasReady ? 'rgba(20, 83, 45, 0.42)' : 'rgba(255, 255, 255, 0.06)',
    borderColor: hasReady ? 'rgba(74, 222, 128, 0.65)' : 'rgba(251, 191, 36, 0.34)',
    borderWidth: hasReady ? 1.4 : 1,
    radius: 11,
    topSheen: false,
  });

  const claimBtnW = hasReady ? 86 : 0;
  const infoRight = 10 + (w - 20) - (hasReady ? claimBtnW + 16 : 12);
  const infoLeft = 22;
  const infoW = Math.max(100, infoRight - infoLeft);

  ctx.save();
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.font = fontSpec(800, 10.6);
  ctx.fillStyle = hasReady ? '#dcfce7' : '#fef3c7';
  const onlineHeadline = isBankFull
    ? app.tr('pack.online_full', { ready: s.onlinePacksReady, max: maxBanked })
    : app.tr('pack.online_title', { time: timeFmt });
  ctx.fillText(truncateText(ctx, onlineHeadline, infoW), infoLeft, onlineY + (adsEnabled ? 17 : 20));

  if (!adsEnabled) {
    ctx.font = fontSpec(700, 9.2);
    ctx.fillStyle = hasReady ? '#86efac' : '#cbd5e1';
    ctx.fillText(
      app.tr('pack.online_banked', { ready: s.onlinePacksReady, max: maxBanked }),
      infoLeft,
      onlineY + 35
    );
  }
  ctx.restore();

  drawProgressBar(
    ctx,
    infoLeft,
    onlineY + onlineCardH - (adsEnabled ? 13 : 14),
    infoW,
    6,
    chargeFrac
  );

  if (hasReady) {
    const cbx = 10 + (w - 20) - claimBtnW - 8;
    const cbh = Math.min(34, onlineCardH - 14);
    const cby = onlineY + (onlineCardH - cbh) * 0.5;
    drawGlossyButton(ctx, cbx, cby, claimBtnW, cbh, {
      label: app.tr('pack.online_claim', { count: s.onlinePacksReady }),
      colors: ['#22c55e', '#16a34a', '#15803d'],
      textColor: '#ffffff',
      borderColor: '#fef08a',
      glowColor: 'rgba(34, 197, 94, 0.45)',
      glowBlur: 12,
      radius: 9,
      fontSize: 10.5,
      fontWeight: 900,
      vertical: true,
    });
    app.hits.addHit('pack-online-claim', cbx, cby, claimBtnW, cbh, () => {
      const gained = app.engine.claimOnlinePacks();
      if (gained > 0) {
        app.audio.playQuestClaim();
        app.saveNow(false);
        app.spawnParticles(w * 0.5, onlineY, 20, ['#4ade80', '#fde047', '#ffffff'], 150);
        app.spawnFloatText(w * 0.5, onlineY - 12, `+${gained}P`, '#86efac', 1.15);
        app.markDirty();
      }
    });
  }

  // Center Stage: Metallic Foil Pack + Pity Bar + OPEN 1 PACK / 5× RAPID RIP ⚡
  const stageTop = sBoxY + sBoxH + 12;
  const stageBot = onlineY - 12;
  const stageMidY = (stageTop + stageBot) * 0.5;

  const packW = 132;
  const packH = 176;
  const totalBlockH = packH + 22 + 28 + 16 + 44;
  const blockStartY = Math.round(stageMidY - totalBlockH * 0.5);

  const bobOffset = Math.sin(timeSec * 2.2) * 3.5;
  const packCx = w * 0.5;
  const packCy = blockStartY + packH * 0.5 + bobOffset;

  drawMetallicFoilPack(
    ctx,
    packCx,
    packCy,
    packW,
    packH,
    s.packsAvailable,
    app.tr('pack.foil_label'),
    timeSec,
    0
  );

  if (s.packsAvailable > 0) {
    app.hits.addHit(
      'pack-foil-tap',
      packCx - packW * 0.5,
      packCy - packH * 0.5,
      packW,
      packH,
      () => startPackOpenSequence(app, 1)
    );
  }

  // Roster count + Pity progress bar
  const pityLabelY = blockStartY + packH + 24;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#fef3c7';
  ctx.font = fontSpec(800, 11.5);
  ctx.fillText(
    app.tr('pack.roster_pity', { count: HEROIC_SPIRITS.length, pity: s.pityCounter }),
    w * 0.5,
    pityLabelY
  );

  const pityW = Math.min(308, w - 44);
  const pityX = (w - pityW) * 0.5;
  drawProgressBar(ctx, pityX, pityLabelY + 13, pityW, 7, s.pityCounter / 6);

  // 2-Button Action Row: OPEN 1 PACK (1fr amber-gold) | 5× RAPID RIP ⚡ (1.25fr orange-red-gold)
  const ctaW = Math.min(326, w - 34);
  const ctaX = (w - ctaW) * 0.5;
  const ctaY = pityLabelY + 34;
  const ctaH = 44;
  const ctaGap = 9;
  const btn1W = Math.round(((ctaW - ctaGap) * 1.0) / 2.25);
  const btn5W = ctaW - ctaGap - btn1W;

  const can1 = s.packsAvailable > 0;
  drawGlossyButton(ctx, ctaX, ctaY, btn1W, ctaH, {
    label: can1 ? app.tr('pack.open_1') : app.tr('pack.no_packs'),
    colors: ['#df9323', '#c67d16', '#b0640c'],
    textColor: '#ffffff',
    borderColor: 'rgba(254, 240, 138, 0.35)',
    glowColor: 'rgba(184, 108, 14, 0.42)',
    glowBlur: 14,
    radius: 11,
    fontSize: 12.2,
    fontWeight: 900,
    vertical: true,
    disabled: !can1,
  });
  if (can1) {
    app.hits.addHit('pack-open-1', ctaX, ctaY, btn1W, ctaH, () => startPackOpenSequence(app, 1));
  }

  const can5 = s.packsAvailable >= 2;
  const multiRipCount = Math.min(5, s.packsAvailable);
  drawGlossyButton(ctx, ctaX + btn1W + ctaGap, ctaY, btn5W, ctaH, {
    label: can5
      ? app.tr('pack.open_multi', { count: multiRipCount, cards: multiRipCount * 5 })
      : app.tr('pack.need_2_multi'),
    colors: ['#f59e0b', '#ea580c', '#dc2626'],
    textColor: '#ffffff',
    borderColor: '#fef08a',
    glowColor: 'rgba(234, 88, 12, 0.52)',
    glowBlur: 18,
    radius: 11,
    fontSize: 12.2,
    fontWeight: 900,
    disabled: !can5,
  });
  if (can5) {
    app.hits.addHit('pack-open-5', ctaX + btn1W + ctaGap, ctaY, btn5W, ctaH, () =>
      startPackOpenSequence(app, 5)
    );
  }
}
