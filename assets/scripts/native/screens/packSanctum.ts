import { formatNum, HEROIC_SPIRITS } from '../../core/gameData';
import { PersonCard, Rarity } from '../../core/types';
import { isRewardedAdUiEnabled, WEB_EDITION_CONFIG } from '../../core/webAdProvider';
import { assignPackVisualVariety } from '../../hd2d/pixelPortraitEngine';
import { drawMysteryCardBack, drawTcgCard } from '../components/tcgCardCanvas';
import { createOffscreenCanvas } from '../nativeEnv';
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

export interface RevealedCardRect {
  uid: string;
  idx: number;
  rarity: Rarity;
  x: number;
  y: number;
  w: number;
  h: number;
}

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
const assignedPackVarietyPulls = new WeakSet<PersonCard[]>();

let pendingMultiCount = 1;
let pendingPrevPower = 0;
export function isPackSanctumAnimating(app: NativeAppContext): boolean {
  return (
    app.packModal.stage === 'tearing' ||
    app.packModal.stage === 'burst' ||
    dealAnimActive ||
    activeFlips.size > 0 ||
    newRevealBanner !== null
  );
}
let dealAudioPlayed = 0;
let dealAnimActive = false;
let firstPullSpotlightArmed = false;
let firstPullSpotlightDelay = 0;
let newRevealBanner: NewRevealBannerState | null = null;
let lastCardRects: RevealedCardRect[] = [];
let velvetCache: HTMLCanvasElement | null = null;

const activeFlips = new Map<number, FlipAnimState>();
const flipOrigins = new Map<number, { x: number; y: number; onMidpoint: () => void }>();

const easeOutBack = (t: number) => 1 + 2.70158 * Math.pow(t - 1, 3) + 1.70158 * Math.pow(t - 1, 2);
const easeOutCubic = (t: number) => 1 - Math.pow(1 - t, 3);

function txt(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  weight: number,
  size: number,
  color: string,
  align: CanvasTextAlign = 'left',
  maxW?: number
): void {
  ctx.font = fontSpec(weight, size);
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(maxW !== undefined ? truncateText(ctx, text, maxW) : text, x, y);
}

export function getRevealedCardRects(): RevealedCardRect[] {
  return lastCardRects.map((r) => ({ ...r }));
}

export function getFirstNotableCardRect(app?: NativeAppContext): RevealedCardRect | null {
  if (lastCardRects.length === 0) return null;
  if (app?.tutorial.cardInspectUid) {
    const exact = lastCardRects.find((r) => r.uid === app.tutorial.cardInspectUid);
    if (exact) return { ...exact };
  }
  const top = [...lastCardRects].sort((a, b) => RARITY_RANK[b.rarity] - RARITY_RANK[a.rarity])[0];
  return top ? { ...top } : null;
}

function settlePullAndPowerSurge(app: NativeAppContext): void {
  if (!app.state.lastPull) return;
  const before = app.engine.getArmyPower();
  app.engine.settleLastPull();
  const diff = app.engine.getArmyPower() - before;
  if (diff > 0) app.showPowerSurge(diff, app.tr('fx.power_surge', { delta: formatNum(diff) }));
  app.saveNow(false);
}

export function startPackOpenSequence(app: NativeAppContext, multiCount = 1): void {
  if (app.state.packsAvailable <= 0) return;
  if (app.packModal.stage === 'tearing' || app.packModal.stage === 'burst') return;
  if (app.state.lastPull) settlePullAndPowerSurge(app);
  if (app.state.packsAvailable <= 0) return;

  const actualMulti = multiCount > 1 ? Math.min(5, app.state.packsAvailable) : 1;
  pendingMultiCount = actualMulti;
  pendingPrevPower = app.engine.getArmyPower();
  activeFlips.clear();
  flipOrigins.clear();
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

function triggerRareRevealCelebration(app: NativeAppContext, rarity: 'S' | 'SS', cardName: string, ox: number, oy: number): void {
  const isSS = rarity === 'SS';
  app.audio.playRareReveal(rarity);
  newRevealBanner = { rarity, name: cardName, elapsed: 0, duration: 1.15 };
  app.fx.screenFlashColor = isSS ? '#fef08a' : '#d8b4fe';
  app.fx.screenFlashAlpha = isSS ? 0.42 : 0.34;
  app.fx.screenShakeTimer = isSS ? 0.24 : 0.16;
  app.fx.screenShakeAmp = isSS ? 5 : 3.2;
  app.spawnParticles(
    ox,
    oy,
    isSS ? 36 : 26,
    isSS ? ['#fef08a', '#fbbf24', '#f59e0b', '#ffffff'] : ['#f3e8ff', '#d8b4fe', '#a855f7', '#ffffff'],
    220
  );
  app.spawnFloatText(ox, oy - 14, app.tr('pack.new_tag', { rarity }), isSS ? '#fde047' : '#e9d5ff', 1.15);
}

function beginCardFlip(app: NativeAppContext, idx: number, card: PersonCard, cx: number, cy: number): void {
  if (activeFlips.has(idx)) return;
  app.audio.playClick();
  activeFlips.set(idx, { elapsed: 0, duration: FLIP_DURATION, rarity: card.rarity, cardName: app.t(card.name), midpointTriggered: false });
  app.packModal.justRevealedIdx = idx;
  flipOrigins.set(idx, {
    x: cx,
    y: cy,
    onMidpoint: () => {
      const flipped = app.engine.flipPullCard(idx);
      if (flipped && (flipped.rarity === 'S' || flipped.rarity === 'SS')) {
        triggerRareRevealCelebration(app, flipped.rarity, app.t(flipped.name), cx, cy);
      }
      app.saveNow(false);
    },
  });
  app.markDirty();
}

function flipAllUnrevealed(app: NativeAppContext): void {
  const pull = app.state.lastPull;
  if (!pull) return;
  let bestRare: PersonCard | null = null;
  for (let i = 0; i < pull.length; i++) {
    if (app.state.lastPullFlipped[i]) continue;
    const c = pull[i];
    if (!bestRare || RARITY_RANK[c.rarity] > RARITY_RANK[bestRare.rarity]) bestRare = c;
    if (!activeFlips.has(i)) {
      activeFlips.set(i, { elapsed: 0, duration: FLIP_DURATION, rarity: c.rarity, cardName: app.t(c.name), midpointTriggered: true });
    }
  }
  app.engine.flipAllPullCards();
  if (bestRare && (bestRare.rarity === 'SS' || bestRare.rarity === 'S')) {
    triggerRareRevealCelebration(app, bestRare.rarity, app.t(bestRare.name), app.viewport.width * 0.5, app.viewport.height * 0.45);
  }
  app.saveNow(false);
  app.markDirty();
}

export function tickPackSanctum(app: NativeAppContext, dt: number): void {
  if (!app.packModal.open) return;
  const clampedDt = Math.min(0.05, Math.max(0, dt));

  if (app.packModal.stage === 'tearing') {
    app.packModal.stageTimer += clampedDt;
    if (app.packModal.stageTimer >= TEAR_DURATION) {
      const cards = pendingMultiCount > 1 ? app.engine.openMultiPack(pendingMultiCount) : app.engine.openPack();
      if (!cards) {
        app.packModal.stage = 'idle';
        app.packModal.stageTimer = 0;
        return;
      }
      const topCard = [...cards].sort((a, b) => RARITY_RANK[b.rarity] - RARITY_RANK[a.rarity])[0];
      app.packModal.burstRarity = app.state.lastPackJackpot ? 'SS' : topCard.rarity;
      app.packModal.stage = 'burst';
      app.packModal.stageTimer = 0;
      if (app.state.lastPackJackpot) app.audio.playJackpot();

      const br = app.packModal.burstRarity;
      const palette =
        br === 'SS' ? ['#ffffff', '#fef08a', '#fbbf24', '#f59e0b']
        : br === 'S' ? ['#ffffff', '#f3e8ff', '#c084fc', '#9333ea']
        : br === 'A' ? ['#ffffff', '#a5f3fc', '#22d3ee', '#0891b2']
        : ['#ffffff', '#e0f2fe', '#7dd3fc', '#38bdf8'];

      app.spawnParticles(app.viewport.width * 0.5, app.viewport.height * 0.46, app.state.lastPackJackpot ? 42 : 36, palette, 240);
      if (app.state.lastPackJackpot) {
        app.spawnFloatText(app.viewport.width * 0.5, app.viewport.height * 0.36, app.tr('pack.jackpot'), '#fde047', 1.2);
      }
      app.fx.screenFlashColor = palette[1];
      app.fx.screenFlashAlpha = 0.36;
      app.fx.screenShakeTimer = 0.18;
      app.fx.screenShakeAmp = app.state.lastPackJackpot ? 5.5 : 3.5;

      const deltaPwr = app.engine.getArmyPower() - pendingPrevPower;
      if (deltaPwr > 0) app.showPowerSurge(deltaPwr, app.tr('fx.power_surge', { delta: formatNum(deltaPwr) }));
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

  if (app.state.lastPull) {
    app.packModal.stage = 'cards';
    if (dealAnimActive) {
      app.packModal.dealAnimTimer += clampedDt;
      while (dealAudioPlayed < app.state.lastPull.length && app.packModal.dealAnimTimer >= dealAudioPlayed * DEAL_STAGGER) {
        app.audio.playCardDeal(dealAudioPlayed++);
      }
      if (app.packModal.dealAnimTimer >= app.state.lastPull.length * DEAL_STAGGER + DEAL_CARD_DUR + 0.05) {
        dealAnimActive = false;
      }
    }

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
      if (fl.elapsed >= fl.duration) activeFlips.delete(idx);
    }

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
          const best = [...app.state.lastPull].sort((a, b) => RARITY_RANK[b.rarity] - RARITY_RANK[a.rarity])[0];
          if (best && (best.rarity === 'SS' || best.rarity === 'S' || best.rarity === 'A')) {
            app.tutorial.cardInspectUid = best.uid;
            app.markDirty();
          }
        }
      }
    }
  }

  if (newRevealBanner) {
    newRevealBanner.elapsed += clampedDt;
    if (newRevealBanner.elapsed >= newRevealBanner.duration) newRevealBanner = null;
  }
}

function drawVelvetBackdrop(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  if (!velvetCache) {
    const s = createOffscreenCanvas(128, 128);
    s.ctx.fillStyle = '#0c0a14';
    s.ctx.fillRect(0, 0, 128, 128);
    const g = s.ctx.createRadialGradient(64, 38, 2, 64, 38, 105);
    g.addColorStop(0, '#302216');
    g.addColorStop(0.32, '#21191a');
    g.addColorStop(0.64, '#151420');
    g.addColorStop(1, '#0b0c15');
    s.ctx.fillStyle = g;
    s.ctx.fillRect(0, 0, 128, 128);
    velvetCache = s.canvas;
  }
  ctx.drawImage(velvetCache, 0, 0, w, h);
}

function drawProgressBar(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, pct: number): void {
  const r = h * 0.5;
  ctx.save();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fill();
  const fillW = Math.max(0, Math.min(w, w * Math.max(0, Math.min(1, pct))));
  if (fillW > 1) {
    const g = ctx.createLinearGradient(x, y, x + w, y);
    g.addColorStop(0, '#a855f7');
    g.addColorStop(1, '#fbbf24');
    ctx.fillStyle = g;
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

  // Outer golden aura (layered alpha glow avoids expensive 34px software shadowBlur)
  ctx.save();
  const auraR = Math.max(pw, ph) * 0.72 + (tearProgress > 0 ? tearProgress * 18 : Math.sin(timeSec * 2.6) * 4);
  const aura = ctx.createRadialGradient(cx, cy, pw * 0.25, cx, cy, auraR);
  aura.addColorStop(0, 'rgba(245, 158, 11, 0.48)');
  aura.addColorStop(0.65, 'rgba(245, 158, 11, 0.16)');
  aura.addColorStop(1, 'rgba(245, 158, 11, 0)');
  ctx.fillStyle = aura;
  ctx.beginPath();
  ctx.arc(cx, cy, auraR, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  const paintFoil = (rx: number, ry: number, rw: number, rh: number, rr: number | [number, number, number, number]) => {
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

    const inner = ctx.createRadialGradient(cx, cy - ph * 0.16, 4, cx, cy, pw * 0.9);
    inner.addColorStop(0, 'rgba(255, 251, 235, 0.28)');
    inner.addColorStop(0.55, 'rgba(251, 191, 36, 0.06)');
    inner.addColorStop(1, 'rgba(120, 30, 12, 0.26)');
    ctx.fillStyle = inner;
    ctx.fillRect(rx, ry, rw, rh);

    const sheenX = x + (((timeSec * 0.45) % 2.8) - 0.8) * pw * 1.45;
    const sheen = ctx.createLinearGradient(sheenX - 28, y, sheenX + 28, y + ph);
    sheen.addColorStop(0, 'rgba(255, 255, 255, 0)');
    sheen.addColorStop(0.5, 'rgba(255, 255, 255, 0.34)');
    sheen.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = sheen;
    ctx.fillRect(rx, ry, rw, rh);

    if (tearProgress > 0.45) {
      ctx.fillStyle = `rgba(255, 251, 235, ${((tearProgress - 0.45) * 0.85).toFixed(2)})`;
      ctx.fillRect(rx, ry, rw, rh);
    }
    ctx.restore();
  };

  if (tearProgress <= 0) {
    paintFoil(x, y, pw, ph, radius);
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(x, y, pw, ph, radius);
    ctx.clip();
    ctx.strokeStyle = 'rgba(255, 251, 235, 0.22)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let sx = x + 8; sx < x + pw - 6; sx += 7) {
      ctx.moveTo(sx, y + 3);
      ctx.lineTo(sx, y + 11);
    }
    ctx.stroke();
    ctx.setLineDash([4, 3]);
    ctx.strokeStyle = 'rgba(255, 251, 235, 0.32)';
    ctx.beginPath();
    ctx.moveTo(x + 4, y + topStripH);
    ctx.lineTo(x + pw - 4, y + topStripH);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();

    ctx.strokeStyle = '#fffbeb';
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.roundRect(x + 1.4, y + 1.4, pw - 2.8, ph - 2.8, radius - 1.4);
    ctx.stroke();

    drawVectorIcon(ctx, 'crown', cx, cy - 26, 38, '#fffbeb', 2.2);
    txt(ctx, `×${packsCount}`, cx, cy + 16, 900, 26, '#ffffff', 'center');
    txt(ctx, foilLabel, cx, cy + 40, 800, 9.6, 'rgba(255, 251, 235, 0.94)', 'center', pw - 16);
  } else {
    const bodyY = y + topStripH;
    const bodyH = ph - topStripH;
    paintFoil(x, bodyY, pw, bodyH, [2, 2, radius, radius]);
    ctx.strokeStyle = '#fffbeb';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.roundRect(x + 1.3, bodyY, pw - 2.6, bodyH - 1.3, [2, 2, radius - 1.3, radius - 1.3]);
    ctx.stroke();

    drawVectorIcon(ctx, 'crown', cx, bodyY + bodyH * 0.42, 36, '#fffbeb', 2.2);
    txt(ctx, foilLabel, cx, bodyY + bodyH * 0.68, 900, 10.5, '#fffbeb', 'center', pw - 14);

    const ripQ = Math.max(0, Math.min(1, (tearProgress - 0.18) / 0.82));
    ctx.save();
    ctx.globalAlpha = Math.max(0, 1 - ripQ * 1.15);
    ctx.translate(x + ripQ * 42, y - ripQ * 48);
    ctx.rotate(ripQ * 0.48);
    paintFoil(0, 0, pw, topStripH, [radius, radius, 2, 2]);
    ctx.strokeStyle = '#fffbeb';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.roundRect(1.2, 1.2, pw - 2.4, topStripH - 1.2, [radius - 1.2, radius - 1.2, 2, 2]);
    ctx.stroke();
    ctx.restore();

    const slitQ = Math.max(0, Math.min(1, (tearProgress - 0.15) / 0.85));
    if (slitQ > 0.02) {
      const slitW = pw * (0.4 + slitQ * 1.7);
      const slitH = 6 + slitQ * 22;
      const g = ctx.createLinearGradient(cx - slitW * 0.5, bodyY, cx + slitW * 0.5, bodyY);
      g.addColorStop(0, 'rgba(255, 255, 255, 0)');
      g.addColorStop(0.25, '#fef08a');
      g.addColorStop(0.5, '#ffffff');
      g.addColorStop(0.75, '#fef08a');
      g.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.roundRect(cx - slitW * 0.5, bodyY - slitH * 0.5, slitW, slitH, slitH * 0.5);
      ctx.fill();
    }
  }
  ctx.restore();
}

function drawBurstStage(ctx: CanvasRenderingContext2D, w: number, h: number, rarity: Rarity, progress: number): void {
  const cx = w * 0.5;
  const cy = h * 0.46;
  const p = Math.max(0, Math.min(1, progress));
  const radius = 50 + easeOutCubic(p) * Math.max(w, h) * 0.62;
  const mid = rarity === 'SS' ? '#fde047' : rarity === 'S' ? '#d8b4fe' : rarity === 'A' ? '#67e8f9' : '#bae6fd';
  const out = rarity === 'SS' ? 'rgba(245,158,11,0)' : rarity === 'S' ? 'rgba(147,51,234,0)' : rarity === 'A' ? 'rgba(8,145,178,0)' : 'rgba(56,189,248,0)';

  ctx.save();
  ctx.globalAlpha = p < 0.65 ? 0.95 : Math.max(0, (1 - p) / 0.35);
  const g = ctx.createRadialGradient(cx, cy, 4, cx, cy, radius);
  g.addColorStop(0, '#ffffff');
  g.addColorStop(0.36, mid);
  g.addColorStop(1, out);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.fill();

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

function drawNewPullBannerOverlay(ctx: CanvasRenderingContext2D, app: NativeAppContext, w: number, h: number, banner: NewRevealBannerState): void {
  const p = banner.elapsed / Math.max(0.01, banner.duration);
  const alpha = p < 0.14 ? p / 0.14 : p > 0.76 ? Math.max(0, (1 - p) / 0.24) : 1;
  const popScale = p < 0.2 ? 0.65 + easeOutBack(p / 0.2) * 0.35 : 1;
  const isSS = banner.rarity === 'SS';
  const cx = w * 0.5;
  const cy = h * 0.45;

  ctx.save();
  ctx.globalAlpha = alpha;
  const bg = ctx.createRadialGradient(cx, cy, 8, cx, cy, Math.max(w, h) * 0.65);
  bg.addColorStop(0, isSS ? 'rgba(254, 240, 138, 0.72)' : 'rgba(192, 132, 252, 0.68)');
  bg.addColorStop(0.45, isSS ? 'rgba(245, 158, 11, 0.28)' : 'rgba(124, 58, 237, 0.24)');
  bg.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  const text = app.tr('pack.new_banner', { rarity: banner.rarity, name: banner.name });
  ctx.font = fontSpec(900, 15.5);
  const bw = Math.min(w - 32, ctx.measureText(text).width + 40);
  ctx.translate(cx, cy);
  ctx.scale(popScale, popScale);
  drawLinearPill(
    ctx,
    -bw * 0.5,
    -21,
    bw,
    42,
    isSS ? ['#b45309', '#f59e0b', '#fef08a', '#f59e0b', '#b45309'] : ['#5b21b6', '#a855f7', '#5b21b6'],
    {
      radius: 21,
      borderColor: isSS ? '#ffffff' : '#e9d5ff',
      borderWidth: 2,
      shadowColor: isSS ? 'rgba(251, 191, 36, 0.78)' : 'rgba(168, 85, 247, 0.78)',
      shadowBlur: 18,
      shadowOffsetY: 0,
    }
  );
  txt(ctx, text, 0, 1, 900, 15.5, isSS ? '#1c1306' : '#ffffff', 'center', bw - 20);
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
  ctx.font = fontSpec(800, 9.5);
  const pillTextW = ctx.measureText(pillLabel).width;
  const pillW = Math.max(44, Math.ceil(pillTextW + (showPlayIcon ? 24 : 16)));
  const pillX = x + w - 10 - pillW;
  const pillY = y + (h - 22) * 0.5;
  drawLinearPill(ctx, pillX, pillY, pillW, 22, ['#3b82f6', '#2563eb'], { radius: 11 });
  if (showPlayIcon) {
    const startX = pillX + (pillW - (11 + pillTextW)) * 0.5;
    drawVectorIcon(ctx, 'play', startX + 4, pillY + 11, 8, '#ffffff');
    txt(ctx, pillLabel, startX + 11, pillY + 11.4, 800, 9.5, '#ffffff');
  } else {
    txt(ctx, pillLabel, pillX + pillW * 0.5, pillY + 11.4, 800, 9.5, '#ffffff', 'center');
  }
  txt(ctx, label, x + 12, y + h * 0.52, 700, 11.5, '#f8fafc', 'left', pillX - x - 18);
  ctx.restore();
  if (!disabled) app.hits.addHit(id, x, y, w, h, onTap);
}

export function renderPackSanctum(ctx: CanvasRenderingContext2D, app: NativeAppContext): void {
  if (!app.packModal.open) return;

  const { width: w, height: h } = app.viewport;
  const s = app.state;
  const safe = app.safe;
  const timeSec = app.fx.timeSec;

  app.hits.addModalBarrier('pack-sanctum-barrier', w, h, () => {});
  drawVelvetBackdrop(ctx, w, h);

  const topY = safe.topInset;
  const headerH = 28;
  const headerRight = w - safe.row1RightClear;

  // Stage 2: Tearing / Burst
  if (app.packModal.stage === 'tearing' || app.packModal.stage === 'burst') {
    const openLabel = `✦ ${app.tr('pack.opening')}`;
    txt(ctx, openLabel, 12, topY + headerH * 0.5, 900, 13, '#fef3c7', 'left', headerRight - 72);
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
    txt(ctx, pText, 18 + openW + pw * 0.5, topY + 14.2, 800, 9, '#fde047', 'center');

    if (app.packModal.stage === 'tearing') {
      drawMetallicFoilPack(ctx, w * 0.5, h * 0.46, 136, 182, s.packsAvailable, app.tr('pack.foil_label'), timeSec, Math.min(1, app.packModal.stageTimer / TEAR_DURATION));
    } else {
      drawBurstStage(ctx, w, h, app.packModal.burstRarity, Math.min(1, app.packModal.stageTimer / BURST_DURATION));
    }
    return;
  }

  // Header: Sanctum Lv + Optional Multi-Pull Badge + Close Button
  const sanctumTxt = app.tr('pack.sanctum_lv', { level: s.sanctumLevel });
  ctx.font = fontSpec(800, 10);
  const spW = Math.ceil(ctx.measureText(sanctumTxt).width) + 16;
  const spY = topY + 3;
  drawGlassPill(ctx, 10, spY, spW, 22, {
    bg: 'rgba(251, 191, 36, 0.20)',
    borderColor: 'rgba(251, 191, 36, 0.52)',
    radius: 11,
    topSheen: false,
  });
  txt(ctx, sanctumTxt, 10 + spW * 0.5, spY + 11.6, 800, 10, '#fde047', 'center');

  if (s.lastPull && s.lastMultiPullSummary) {
    const ms = s.lastMultiPullSummary;
    txt(ctx, app.tr('pack.multi_badge', { packs: ms.packs, cards: ms.totalCards }), 18 + spW, spY + 11.6, 800, 10.5, '#fde68a');
  }

  const closeX = headerRight - 28;
  const closeY = topY + 1;
  drawPixelFrame(ctx, closeX, closeY, 28, 26, { bgTop: '#2b1e13', bgBottom: '#18100a', borderColor: '#C9983E', cut: 3, offsetShadow: false });
  drawVectorIcon(ctx, 'close', closeX + 14, closeY + 13, 10.5, '#F5DFA4', 2.1);

  const handleCloseSanctum = () => {
    app.audio.playClick();
    app.tutorial.cardInspectUid = null;
    if (app.state.lastPull) settlePullAndPowerSurge(app);
    activeFlips.clear();
    flipOrigins.clear();
    newRevealBanner = null;
    lastCardRects = [];
    app.closePackModal();
  };
  app.hits.addHit('pack-close-top', closeX - 6, closeY - 6, 40, 38, handleCloseSanctum);

  // STAGE 3: 3+2 Upright TCG Reveal Grid
  if (s.lastPull && s.lastPull.length > 0) {
    const pull = s.lastPull;
    const hasUnflipped = s.lastPullFlipped.some((v) => !v);
    const multiSum = s.lastMultiPullSummary;
    let contentTop = topY + headerH + 6;

    if (s.lastPackJackpot || multiSum) {
      const multiStr = multiSum
        ? app.tr('pack.multi_settled', {
            count: multiSum.totalCards - 5,
            pop: formatNum(multiSum.popGain),
            soldiers: formatNum(multiSum.soldierGain),
            gold: formatNum(multiSum.goldGain),
          })
        : '';
      const ribText = s.lastPackJackpot
        ? `${app.tr('pack.jackpot_short')} · ${multiSum ? multiStr : app.tr('pack.jackpot_sub')}`
        : multiStr;

      if (s.lastPackJackpot) {
        drawLinearPill(ctx, 10, contentTop, w - 20, 24, ['#b45309', '#f59e0b', '#fef08a', '#f59e0b', '#b45309'], {
          radius: 12,
          shadowColor: 'rgba(251, 191, 36, 0.58)',
          shadowBlur: 12,
          shadowOffsetY: 2,
        });
      } else {
        drawGlassPill(ctx, 10, contentTop, w - 20, 24, {
          bg: 'rgba(34, 197, 94, 0.18)',
          borderColor: 'rgba(74, 222, 128, 0.55)',
          radius: 9,
          topSheen: false,
        });
      }
      txt(ctx, ribText, w * 0.5, contentTop + 12.7, 900, 10.2, s.lastPackJackpot ? '#1c1306' : '#bbf7d0', 'center', w - 36);
      contentTop += 32;
    }

    const bottomPad = Math.max(12, safe.bottomInset + 4);
    const btnRowH = 44;
    const footerTopY = h - bottomPad - btnRowH - (hasUnflipped ? 46 : 0);
    const availH = Math.max(240, footerTopY - contentTop - 16);
    const gridGap = 8;
    let cardW = Math.floor((w - 36) / 3);
    let cardH = Math.round(cardW / 0.62);
    if (cardH * 2 + gridGap > availH) {
      cardH = Math.floor((availH - gridGap) * 0.5);
      cardW = Math.min(cardW, Math.round(cardH * 0.67));
    }

    const gridStartY = Math.round(contentTop + Math.max(4, (availH - (cardH * 2 + gridGap)) * 0.5));
    const row1X = Math.round((w - (cardW * 3 + gridGap * 2)) * 0.5);
    const row2X = Math.round((w - (cardW * 2 + gridGap)) * 0.5);

    if (pull.length > 1 && !assignedPackVarietyPulls.has(pull)) {
      assignedPackVarietyPulls.add(pull);
      assignPackVisualVariety(pull, [...s.livingRoster, ...s.heroicSpirits]);
    }

    const nextRects: RevealedCardRect[] = [];
    for (let i = 0; i < pull.length; i++) {
      const card = pull[i];
      const topRow = i < 3;
      const cx0 = (topRow ? row1X : row2X) + (topRow ? i : i - 3) * (cardW + gridGap);
      const cy0 = gridStartY + (topRow ? 0 : cardH + gridGap);
      nextRects.push({ uid: card.uid, idx: i, rarity: card.rarity, x: cx0, y: cy0, w: cardW, h: cardH });

      let dealScale = 1;
      let dealOffY = 0;
      let dealAlpha = 1;
      if (dealAnimActive) {
        const p = Math.max(0, Math.min(1, (app.packModal.dealAnimTimer - i * DEAL_STAGGER) / DEAL_CARD_DUR));
        if (p <= 0.01) continue;
        dealScale = p < 1 ? 0.6 + easeOutBack(p) * 0.4 : 1;
        dealOffY = p < 1 ? (1 - easeOutCubic(p)) * 34 : 0;
        dealAlpha = p < 1 ? Math.min(1, p * 2.2) : 1;
      }

      const flip = activeFlips.get(i);
      const isFlipped = Boolean(s.lastPullFlipped[i]);
      ctx.save();
      if (dealOffY !== 0) ctx.translate(0, dealOffY);

      if (flip) {
        const fp = Math.min(1, flip.elapsed / flip.duration);
        const showFront = fp >= 0.5;
        const scaleX = showFront ? Math.max(0.04, (fp - 0.5) * 2) : Math.max(0.04, 1 - fp * 2);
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
        if (dealAlpha < 1) ctx.globalAlpha *= dealAlpha;
        if (dealScale !== 1) {
          ctx.translate(cx0 + cardW * 0.5, cy0 + cardH * 0.5);
          ctx.scale(dealScale, dealScale);
          ctx.translate(-(cx0 + cardW * 0.5), -(cy0 + cardH * 0.5));
        }
        drawMysteryCardBack(ctx, card.rarity, cx0, cy0, cardW, cardH, timeSec, app.lang);
        app.hits.addHit(`pack-flip-${i}`, cx0, cy0, cardW, cardH, () => beginCardFlip(app, i, card, cx0 + cardW * 0.5, cy0 + cardH * 0.5));
      } else {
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

    let rowY = footerTopY;
    if (hasUnflipped) {
      drawGlossyButton(ctx, 10, rowY, w - 20, 38, {
        label: app.tr('pack.reveal_all'),
        colors: ['#7c3aed', '#a855f7', '#f59e0b'],
        textColor: '#ffffff',
        borderColor: '#f3e8ff',
        glowColor: 'rgba(168, 85, 247, 0.55)',
        glowBlur: 12,
        radius: 12,
        fontSize: 12.5,
        fontWeight: 900,
      });
      app.hits.addHit('pack-reveal-all', 10, rowY, w - 20, 38, () => flipAllUnrevealed(app));
      rowY += 46;
    }

    const barW = w - 20;
    const wClose = Math.round(((barW - 14) * 0.9) / 3.15);
    const wAgain = Math.round(((barW - 14) * 1.0) / 3.15);
    const wMulti = barW - 14 - wClose - wAgain;

    drawGlassPill(ctx, 10, rowY, wClose, btnRowH, {
      bg: 'rgba(255, 255, 255, 0.09)',
      borderColor: 'rgba(255, 255, 255, 0.26)',
      radius: 11,
      topSheen: false,
    });
    txt(ctx, app.tr('pack.close'), 10 + wClose * 0.5, rowY + btnRowH * 0.52, 800, 12.5, '#e2e8f0', 'center');
    app.hits.addHit('pack-settle-close', 10, rowY, wClose, btnRowH, handleCloseSanctum);

    const xAgain = 17 + wClose;
    const canAgain = s.packsAvailable > 0;
    drawGlossyButton(ctx, xAgain, rowY, wAgain, btnRowH, {
      label: app.tr(canAgain ? 'pack.again_1' : 'pack.empty'),
      colors: ['#22c55e', '#1ea34e', '#15803d'],
      textColor: '#ffffff',
      borderColor: 'rgba(187, 247, 208, 0.45)',
      glowColor: 'rgba(21, 128, 61, 0.36)',
      glowBlur: 10,
      radius: 11,
      fontSize: 12.5,
      fontWeight: 900,
      vertical: true,
      disabled: !canAgain,
    });
    if (canAgain) app.hits.addHit('pack-again-1', xAgain, rowY, wAgain, btnRowH, () => startPackOpenSequence(app, 1));

    const xMulti = xAgain + wAgain + 7;
    const canMulti = s.packsAvailable >= 2;
    drawGlossyButton(ctx, xMulti, rowY, wMulti, btnRowH, {
      label: canMulti ? app.tr('pack.multi_rip', { count: Math.min(5, s.packsAvailable) }) : app.tr('pack.need_2'),
      colors: ['#f59e0b', '#ea580c', '#dc2626'],
      textColor: '#ffffff',
      borderColor: '#fef08a',
      glowColor: 'rgba(234, 88, 12, 0.55)',
      glowBlur: 12,
      radius: 11,
      fontSize: 12.5,
      fontWeight: 900,
      disabled: !canMulti,
    });
    if (canMulti) app.hits.addHit('pack-again-multi', xMulti, rowY, wMulti, btnRowH, () => startPackOpenSequence(app, 5));

    if (newRevealBanner) drawNewPullBannerOverlay(ctx, app, w, h, newRevealBanner);
    return;
  }

  // STAGE 1: Foil Pack Ready
  lastCardRects = [];
  const sBoxY = topY + headerH + 8;
  const sBoxW = w - 20;
  const xpNeed = app.engine.getSanctumXpNeeded();
  const rates = app.engine.getSanctumHeroRates();

  drawGlassPill(ctx, 10, sBoxY, sBoxW, 44, {
    bg: 'rgba(255, 255, 255, 0.06)',
    borderColor: 'rgba(251, 191, 36, 0.40)',
    radius: 10,
    topSheen: false,
  });
  txt(ctx, app.tr('pack.sanctum_rate', { level: s.sanctumLevel, rate: Math.round(rates.heroChance * 100) }), 20, sBoxY + 15, 800, 10.5, '#fef3c7');
  txt(ctx, s.sanctumLevel >= 15 ? 'MAX' : `${s.sanctumXp}/${xpNeed} XP`, w - 20, sBoxY + 15, 800, 10.5, '#fde047', 'right');
  drawProgressBar(ctx, 20, sBoxY + 29, sBoxW - 20, 6.5, s.sanctumLevel >= 15 ? 1 : s.sanctumXp / Math.max(1, xpNeed));

  const adsEnabled = isRewardedAdUiEnabled();
  const bottomPad = Math.max(12, safe.bottomInset + 6);
  const onlineCardH = adsEnabled ? 50 : 62;
  let bottomBlockTop = h - bottomPad;

  if (adsEnabled) {
    const ad2Y = bottomBlockTop - 42;
    const ad1Y = ad2Y - 50;
    drawDarkAdSupplyRow(ctx, app, 'pack-ad-supply', 10, ad1Y, sBoxW, 42, app.tr('pack.ad_supply', { left: s.adPackUsesLeft }), 'AD', true, s.adPackUsesLeft <= 0, () => {
      app.audio.playClick();
      app.triggerRewardedAd('extra_packs', () => {
        app.engine.rewardAdPacks();
        app.audio.playQuestClaim();
      });
    });
    drawDarkAdSupplyRow(ctx, app, 'pack-ad-daily', 10, ad2Y, sBoxW, 42, app.tr(s.dailyDoubled ? 'pack.ad_daily_done' : 'pack.ad_daily'), '2× AD', false, s.dailyDoubled, () => {
      app.audio.playClick();
      app.triggerRewardedAd('daily_double', () => {
        app.engine.rewardAdDoubleDaily();
        app.audio.playQuestClaim();
      });
    });
    bottomBlockTop = ad1Y - 8;
  } else {
    txt(ctx, app.tr('pack.sources_hint'), w * 0.5, bottomBlockTop - 8, 600, 9.4, 'rgba(226, 232, 240, 0.72)', 'center', w - 24);
    bottomBlockTop -= 22;
  }

  // Online Playtime Pack Supply Card
  const onlineY = bottomBlockTop - onlineCardH;
  const maxBanked = WEB_EDITION_CONFIG.onlinePackMaxStored;
  const intervalSec = WEB_EDITION_CONFIG.onlinePackIntervalSec;
  const isBankFull = s.onlinePacksReady >= maxBanked;
  const remSec = Math.max(0, Math.ceil(intervalSec - s.onlinePackChargeSec));
  const timeFmt = `${String(Math.floor(remSec / 60)).padStart(2, '0')}:${String(remSec % 60).padStart(2, '0')}`;
  const hasReady = s.onlinePacksReady > 0;

  drawGlassPill(ctx, 10, onlineY, sBoxW, onlineCardH, {
    bg: hasReady ? 'rgba(20, 83, 45, 0.42)' : 'rgba(255, 255, 255, 0.06)',
    borderColor: hasReady ? 'rgba(74, 222, 128, 0.65)' : 'rgba(251, 191, 36, 0.34)',
    borderWidth: hasReady ? 1.4 : 1,
    radius: 11,
    topSheen: false,
  });

  const claimBtnW = hasReady ? 86 : 0;
  const infoW = Math.max(100, sBoxW - (hasReady ? claimBtnW + 16 : 12) - 12);
  const headline = isBankFull ? app.tr('pack.online_full', { ready: s.onlinePacksReady, max: maxBanked }) : app.tr('pack.online_title', { time: timeFmt });
  txt(ctx, headline, 22, onlineY + (adsEnabled ? 17 : 20), 800, 10.6, hasReady ? '#dcfce7' : '#fef3c7', 'left', infoW);
  if (!adsEnabled) {
    txt(ctx, app.tr('pack.online_banked', { ready: s.onlinePacksReady, max: maxBanked }), 22, onlineY + 35, 700, 9.2, hasReady ? '#86efac' : '#cbd5e1');
  }
  drawProgressBar(ctx, 22, onlineY + onlineCardH - (adsEnabled ? 13 : 14), infoW, 6, isBankFull ? 1 : Math.max(0, Math.min(1, s.onlinePackChargeSec / Math.max(1, intervalSec))));

  if (hasReady) {
    const cbx = w - 18 - claimBtnW;
    const cbh = Math.min(34, onlineCardH - 14);
    const cby = onlineY + (onlineCardH - cbh) * 0.5;
    drawGlossyButton(ctx, cbx, cby, claimBtnW, cbh, {
      label: app.tr('pack.online_claim', { count: s.onlinePacksReady }),
      colors: ['#22c55e', '#16a34a', '#15803d'],
      textColor: '#ffffff',
      borderColor: '#fef08a',
      glowColor: 'rgba(34, 197, 94, 0.45)',
      glowBlur: 10,
      radius: 9,
      fontSize: 10.5,
      fontWeight: 900,
      vertical: true,
    });
    app.hits.addHit('pack-online-claim', cbx, cby, claimBtnW, cbh, () => {
      const gained = app.engine.claimOnlinePacks();
      if (gained <= 0) return;
      app.audio.playQuestClaim();
      app.saveNow(false);
      app.spawnParticles(w * 0.5, onlineY, 20, ['#4ade80', '#fde047', '#ffffff'], 150);
      app.spawnFloatText(w * 0.5, onlineY - 12, `+${gained}P`, '#86efac', 1.15);
      app.markDirty();
    });
  }

  // Center Foil Pack + Pity Bar + Open Buttons
  const stageMidY = (sBoxY + 56 + onlineY - 12) * 0.5;
  const packW = 132;
  const packH = 176;
  const blockStartY = Math.round(stageMidY - (packH + 110) * 0.5);
  const packCx = w * 0.5;
  const packCy = blockStartY + packH * 0.5 + Math.sin(timeSec * 2.2) * 3.5;

  drawMetallicFoilPack(ctx, packCx, packCy, packW, packH, s.packsAvailable, app.tr('pack.foil_label'), timeSec, 0);
  if (s.packsAvailable > 0) {
    app.hits.addHit('pack-foil-tap', packCx - packW * 0.5, packCy - packH * 0.5, packW, packH, () => startPackOpenSequence(app, 1));
  }

  const pityLabelY = blockStartY + packH + 24;
  txt(ctx, app.tr('pack.roster_pity', { count: HEROIC_SPIRITS.length, pity: s.pityCounter }), w * 0.5, pityLabelY, 800, 11.5, '#fef3c7', 'center');
  const pityW = Math.min(308, w - 44);
  drawProgressBar(ctx, (w - pityW) * 0.5, pityLabelY + 13, pityW, 7, s.pityCounter / 6);

  const ctaW = Math.min(326, w - 34);
  const ctaX = (w - ctaW) * 0.5;
  const ctaY = pityLabelY + 34;
  const btn1W = Math.round((ctaW - 9) / 2.25);
  const btn5W = ctaW - 9 - btn1W;

  const can1 = s.packsAvailable > 0;
  drawGlossyButton(ctx, ctaX, ctaY, btn1W, 44, {
    label: app.tr(can1 ? 'pack.open_1' : 'pack.no_packs'),
    colors: ['#df9323', '#c67d16', '#b0640c'],
    textColor: '#ffffff',
    borderColor: 'rgba(254, 240, 138, 0.35)',
    glowColor: 'rgba(184, 108, 14, 0.42)',
    glowBlur: 10,
    radius: 11,
    fontSize: 12.2,
    fontWeight: 900,
    vertical: true,
    disabled: !can1,
  });
  if (can1) app.hits.addHit('pack-open-1', ctaX, ctaY, btn1W, 44, () => startPackOpenSequence(app, 1));

  const can5 = s.packsAvailable >= 2;
  const multiRipCount = Math.min(5, s.packsAvailable);
  drawGlossyButton(ctx, ctaX + btn1W + 9, ctaY, btn5W, 44, {
    label: can5 ? app.tr('pack.open_multi', { count: multiRipCount, cards: multiRipCount * 5 }) : app.tr('pack.need_2_multi'),
    colors: ['#f59e0b', '#ea580c', '#dc2626'],
    textColor: '#ffffff',
    borderColor: '#fef08a',
    glowColor: 'rgba(234, 88, 12, 0.52)',
    glowBlur: 12,
    radius: 11,
    fontSize: 12.2,
    fontWeight: 900,
    disabled: !can5,
  });
  if (can5) app.hits.addHit('pack-open-5', ctaX + btn1W + 9, ctaY, btn5W, 44, () => startPackOpenSequence(app, 5));
}
