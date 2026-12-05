import { getLocalDateKey } from '../../cocos/TikTokMinisBridge';
import { HEROIC_SPIRITS } from '../../core/gameData';
import { PersonCard } from '../../core/types';
import { NativeAppContext } from '../nativeTypes';
import {
  drawGlossyButton,
  drawWrappedText,
  fontSpec,
  truncateText,
  wrapTextLines,
} from '../uiPrimitives';
import {
  getRealmHudLayout,
  Rect,
  triggerDesktopPerkAction,
  triggerSidebarPerkAction,
} from './realmHud';
import { getTitleLayout } from './titleScreen';

/**
 * Chronicle Polis — 1:1 Web-Parity Interactive Spotlight Tutorials:
 *  1) 6-Step Chief Chronicler Spotlight Tutorial (Continent -> Packs -> Council -> Tech -> War -> Settings)
 *  2) Contextual First-Pull Hero Dossier Spotlight (spotlights revealed SS/S/A card inside Pack Sanctum)
 *
 * Uses true Canvas2D `evenodd` rounded-rect spotlight cutout, animated pulsing golden halo ring,
 * bouncing pointer triangle, circular Chief Historian LEGO portrait, warm-parchment card (`#FFFBF2`),
 * step progress dots, and glossy gold CTA.
 */

interface TutorialStepDef {
  id: string;
  getTargetRect: (app: NativeAppContext) => Rect;
  titleKey: string;
  bodyKey: string;
  preferredPlacement: 'top' | 'bottom';
  ctaKey?: string;
}

const TUTORIAL_STEPS: readonly TutorialStepDef[] = [
  {
    id: 'step-map',
    getTargetRect: (app) => getRealmHudLayout(app).capitalSpotlight,
    titleKey: 'tut.step1_title',
    bodyKey: 'tut.step1_body',
    preferredPlacement: 'bottom',
  },
  {
    id: 'step-packs',
    getTargetRect: (app) => getRealmHudLayout(app).navTabs.packs,
    titleKey: 'tut.step2_title',
    bodyKey: 'tut.step2_body',
    preferredPlacement: 'top',
  },
  {
    id: 'step-council',
    getTargetRect: (app) => getRealmHudLayout(app).navTabs.council,
    titleKey: 'tut.step3_title',
    bodyKey: 'tut.step3_body',
    preferredPlacement: 'top',
  },
  {
    id: 'step-tech',
    getTargetRect: (app) => getRealmHudLayout(app).navTabs.tech,
    titleKey: 'tut.step4_title',
    bodyKey: 'tut.step4_body',
    preferredPlacement: 'top',
  },
  {
    id: 'step-war',
    getTargetRect: (app) => getRealmHudLayout(app).navTabs.war,
    titleKey: 'tut.step5_title',
    bodyKey: 'tut.step5_body',
    preferredPlacement: 'top',
  },
  {
    id: 'step-settings',
    getTargetRect: (app) => getRealmHudLayout(app).settingsBtn,
    titleKey: 'tut.step6_title',
    bodyKey: 'tut.step6_body',
    preferredPlacement: 'bottom',
    ctaKey: 'tut.step6_cta',
  },
];

// Live pack-card rect registry so `native-cards` can publish exact revealed TCG card bounds
const livePackCardRects = new Map<string, Rect>();

export function clearPackCardRects(): void {
  livePackCardRects.clear();
}

export function registerPackCardRect(cardUid: string, rect: Rect): void {
  livePackCardRects.set(cardUid, rect);
}

export function getPackCardRect(cardUid: string): Rect | null {
  return livePackCardRects.get(cardUid) ?? null;
}

/**
 * Returns true if the 6-step tutorial, first-pull hero dossier spotlight, OR
 * the daily first-launch perk gesture guide is active.
 */
export function isTutorialSpotlightActive(app: NativeAppContext): boolean {
  if (app.activeModal) return false;
  if (app.screenMode === 'title') {
    return app.tutorial.perkGuide !== null;
  }
  if (app.screenMode !== 'game') return false;
  if (app.tutorial.step >= 0 && app.tutorial.step < TUTORIAL_STEPS.length) return true;
  if (
    app.packModal.open &&
    app.tutorial.cardInspectUid !== null &&
    !app.dossierCardId &&
    app.tutorial.step < 0
  ) {
    return true;
  }
  return false;
}

function findCardAnywhere(app: NativeAppContext, uid: string): PersonCard | null {
  const s = app.state;
  return (
    s.lastPull?.find((c) => c.uid === uid) ??
    s.livingRoster.find((c) => c.uid === uid) ??
    s.heroicSpirits.find((c) => c.uid === uid) ??
    null
  );
}

/**
 * Fallback 3+2 TCG card slot rect inside Pack Sanctum when live card rects are not explicitly registered.
 */
function computeFallbackPackCardRect(app: NativeAppContext, uid: string): Rect {
  const { width: w, height: h } = app.viewport;
  const pull = app.state.lastPull ?? [];
  const idx = Math.max(0, pull.findIndex((c) => c.uid === uid));
  const padX = 10;
  const gap = 8;
  const cardW = Math.floor((w - padX * 2 - gap * 2) / 3);
  const cardH = Math.min(220, Math.round(cardW * 1.72));
  const topStart = Math.max(app.safe.topInset + 72, Math.round((h - cardH * 2 - gap - 90) * 0.5));

  if (idx < 3) {
    return {
      x: padX + idx * (cardW + gap),
      y: topStart,
      w: cardW,
      h: cardH,
    };
  }
  const row2W = cardW * 2 + gap;
  const row2StartX = (w - row2W) * 0.5;
  return {
    x: row2StartX + (idx - 3) * (cardW + gap),
    y: topStart + cardH + gap,
    w: cardW,
    h: cardH,
  };
}

function padSpotlightRect(raw: Rect, w: number, h: number, pad = 5): Rect {
  const x = Math.max(4, raw.x - pad);
  const y = Math.max(4, raw.y - pad);
  const maxW = Math.max(24, w - 4 - x);
  const maxH = Math.max(24, h - 4 - y);
  return {
    x,
    y,
    w: Math.min(maxW, raw.w + pad * 2),
    h: Math.min(maxH, raw.h + pad * 2),
  };
}

function drawSpotlightBackdropAndHalo(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  spot: Rect,
  timeSec: number
): void {
  const radius = Math.min(16, spot.w * 0.5, spot.h * 0.5);

  // 1. Dark backdrop (`rgba(10, 14, 26, 0.72)`) with TRUE `evenodd` rounded-rect spotlight cutout!
  ctx.save();
  ctx.fillStyle = 'rgba(10, 14, 26, 0.72)';
  ctx.beginPath();
  ctx.rect(0, 0, w, h);
  ctx.roundRect(spot.x, spot.y, spot.w, spot.h, radius);
  ctx.fill('evenodd');
  ctx.restore();

  // 2. Animated pulsing golden halo ring around spotlight cutout
  const pulse = (Math.sin(timeSec * 4.4) + 1) * 0.5; // 0..1
  const blur = 14 + pulse * 16;
  ctx.save();
  ctx.strokeStyle = '#FDE047';
  ctx.lineWidth = 2.6;
  ctx.shadowColor = `rgba(251, 191, 36, ${(0.68 + pulse * 0.3).toFixed(2)})`;
  ctx.shadowBlur = blur;
  ctx.beginPath();
  ctx.roundRect(spot.x, spot.y, spot.w, spot.h, radius);
  ctx.stroke();

  // Second crisp bright inner golden trace
  ctx.shadowBlur = 0;
  ctx.strokeStyle = 'rgba(255, 251, 235, 0.75)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(spot.x + 1.5, spot.y + 1.5, spot.w - 3, spot.h - 3, Math.max(0, radius - 1.5));
  ctx.stroke();
  ctx.restore();
}

/**
 * Draws an animated bouncing vector pointing hand / finger gesture icon aimed straight up
 * at `(tipX, tipY)` with concentric golden tap-ripple rings so the user immediately knows
 * which top-level perk button to tap!
 */
export function drawPointerHand(
  ctx: CanvasRenderingContext2D,
  tipX: number,
  tipY: number,
  timeSec: number
): void {
  const phase = (timeSec * 1.15) % 1;
  const bounce = (Math.sin(timeSec * 6.2) + 1) * 0.5 * 7.5; // 0..7.5px bounce away from button

  ctx.save();

  // 1. Expanding golden tap-ripple rings right at the target fingertip
  for (let i = 0; i < 2; i++) {
    const rp = (phase + i * 0.5) % 1;
    const radius = 5 + rp * 19;
    const alpha = (1 - rp) * 0.85;
    ctx.strokeStyle = `rgba(253, 224, 71, ${alpha.toFixed(2)})`;
    ctx.lineWidth = 2.2 * (1 - rp * 0.45);
    ctx.beginPath();
    ctx.arc(tipX, tipY, radius, 0, Math.PI * 2);
    ctx.stroke();
  }

  // 2. Crisp illustrated pointing hand (index finger pointing up toward tipX, tipY)
  ctx.translate(tipX, tipY + 6 + bounce);
  ctx.rotate(-0.16);

  ctx.shadowColor = 'rgba(0, 0, 0, 0.52)';
  ctx.shadowBlur = 12;
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = 5;

  // Hand silhouette (warm ivory fill, rich sepia-ink outline)
  ctx.fillStyle = '#FFFDF7';
  ctx.strokeStyle = '#1E1B18';
  ctx.lineWidth = 2.2;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  ctx.beginPath();
  // Index finger tip at (0, 0)
  ctx.moveTo(-4.2, 16);
  ctx.lineTo(-4.2, 3.5);
  ctx.arc(0, 3.5, 4.2, Math.PI, 0, false);
  ctx.lineTo(4.2, 15);
  // Middle knuckle bump
  ctx.quadraticCurveTo(8.5, 13.5, 9.6, 16.5);
  ctx.lineTo(9.6, 20.5);
  // Ring knuckle bump
  ctx.quadraticCurveTo(13.8, 15.8, 14.8, 19);
  ctx.lineTo(14.8, 23);
  // Pinky outer edge
  ctx.quadraticCurveTo(18.5, 19.5, 19.2, 23);
  ctx.quadraticCurveTo(19.5, 31, 14, 35.5);
  // Wrist base
  ctx.lineTo(-4.5, 35.5);
  // Thumb tuck on left
  ctx.quadraticCurveTo(-12.5, 31, -13.5, 22.5);
  ctx.quadraticCurveTo(-14, 17.5, -9.5, 17.5);
  ctx.quadraticCurveTo(-6.2, 17.5, -4.2, 21.5);
  ctx.closePath();
  ctx.fill();

  ctx.shadowColor = 'transparent';
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;
  ctx.stroke();

  // Subtle finger crease lines for crisp illustrated clarity
  ctx.strokeStyle = 'rgba(30, 27, 24, 0.45)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(4.2, 15.5);
  ctx.lineTo(4.2, 22);
  ctx.moveTo(9.6, 18.5);
  ctx.lineTo(9.6, 24);
  ctx.moveTo(14.8, 21.5);
  ctx.lineTo(14.8, 26);
  ctx.stroke();

  // Golden royal cuff band at the wrist
  const cuffGrad = ctx.createLinearGradient(-5, 34, 15, 34);
  cuffGrad.addColorStop(0, '#F59E0B');
  cuffGrad.addColorStop(0.5, '#FEF08A');
  cuffGrad.addColorStop(1, '#D97706');
  ctx.fillStyle = cuffGrad;
  ctx.strokeStyle = '#78350F';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.roundRect(-5.5, 33.5, 20.5, 7, 3.5);
  ctx.fill();
  ctx.stroke();

  ctx.restore();
}

interface TooltipCardConfig {
  badgeText: string;
  titleText: string;
  bodyText: string;
  skipLabel: string;
  ctaLabel: string;
  stepIndex: number | null; // null = dossier / perk guide mode (no 6-dot progress bar)
  totalSteps: number;
  preferredPlacement: 'top' | 'bottom';
  /** Extra vertical clearance between spotlight rect and card (e.g. for pointing hand gesture!) */
  gapFromSpot?: number;
  hidePointerTri?: boolean;
  onSkip: () => void;
  onCta: () => void;
}

function drawTooltipCard(
  ctx: CanvasRenderingContext2D,
  app: NativeAppContext,
  spot: Rect,
  cfg: TooltipCardConfig
): void {
  const { width: w, height: h } = app.viewport;
  const timeSec = app.fx.timeSec;
  const cardX = 14;
  const cardW = w - 28;
  const padX = 14;
  const padTop = 13;
  const padBot = 12;
  const headerH = 54;
  const bodyFont = fontSpec(500, 11.5);
  const bodyLineH = 16.5;

  ctx.save();
  ctx.font = bodyFont;
  const bodyLines = wrapTextLines(ctx, cfg.bodyText, cardW - padX * 2, 5);
  ctx.restore();

  const bodyH = Math.max(32, bodyLines.length * bodyLineH);
  const footH = 34;
  const cardH = padTop + headerH + 9 + bodyH + 10 + footH + padBot;

  // Decide final placement so tooltip NEVER clips off-screen or overlaps the spotlight
  const minCardY = app.safe.topInset + 10;
  const maxCardY = h - app.safe.bottomInset - cardH - 12;
  const spaceAbove = spot.y - 18 - minCardY;
  const spaceBelow = h - app.safe.bottomInset - 12 - (spot.y + spot.h + 18);

  let placement: 'top' | 'bottom' = cfg.preferredPlacement;
  if (placement === 'top' && spaceAbove < cardH && spaceBelow > spaceAbove) {
    placement = 'bottom';
  } else if (placement === 'bottom' && spaceBelow < cardH && spaceAbove > spaceBelow) {
    placement = 'top';
  }

  const gapFromSpot = cfg.gapFromSpot ?? 16;
  const rawCardY =
    placement === 'top' ? spot.y - cardH - gapFromSpot : spot.y + spot.h + gapFromSpot;
  const cardY = Math.max(minCardY, Math.min(maxCardY, rawCardY));

  // Bouncing pointer arrow anchored between tooltip card & spotlight center
  const bounce = Math.sin(timeSec * 5.2) * 2.4;
  const ptrCx = Math.max(cardX + 26, Math.min(cardX + cardW - 26, spot.x + spot.w * 0.5));

  ctx.save();
  // Warm parchment card (`#FFFBF2` -> `#F6EFE0`, gold `#D97706` border, deep drop shadow)
  const cardGrad = ctx.createLinearGradient(cardX, cardY, cardX, cardY + cardH);
  cardGrad.addColorStop(0, '#FFFDF7');
  cardGrad.addColorStop(1, '#F6EFE0');

  ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
  ctx.shadowBlur = 32;
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = 12;
  ctx.fillStyle = cardGrad;
  ctx.beginPath();
  ctx.roundRect(cardX, cardY, cardW, cardH, 18);
  ctx.fill();

  ctx.shadowColor = 'transparent';
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;

  // Crisp gold border + subtle white inner top rim
  ctx.strokeStyle = '#D97706';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(cardX + 1, cardY + 1, cardW - 2, cardH - 2, 17);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(cardX + 18, cardY + 2.5);
  ctx.lineTo(cardX + cardW - 18, cardY + 2.5);
  ctx.stroke();

  // Pointer triangle (points down toward bottom spotlight, or up toward top spotlight)
  const triSize = 9;
  if (!cfg.hidePointerTri) {
    ctx.save();
    if (placement === 'top') {
      const baseY = cardY + cardH - 1;
      const tipY = baseY + triSize + Math.max(0, bounce);
      ctx.fillStyle = '#F6EFE0';
      ctx.beginPath();
      ctx.moveTo(ptrCx - triSize, baseY - 1);
      ctx.lineTo(ptrCx, tipY);
      ctx.lineTo(ptrCx + triSize, baseY - 1);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#D97706';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(ptrCx - triSize, baseY);
      ctx.lineTo(ptrCx, tipY);
      ctx.lineTo(ptrCx + triSize, baseY);
      ctx.stroke();
    } else {
      const baseY = cardY + 1;
      const tipY = baseY - triSize - Math.max(0, bounce);
      ctx.fillStyle = '#FFFDF7';
      ctx.beginPath();
      ctx.moveTo(ptrCx - triSize, baseY + 1);
      ctx.lineTo(ptrCx, tipY);
      ctx.lineTo(ptrCx + triSize, baseY + 1);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#D97706';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(ptrCx - triSize, baseY);
      ctx.lineTo(ptrCx, tipY);
      ctx.lineTo(ptrCx + triSize, baseY);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Header Row: Circular Chief Historian LEGO Avatar (52x52) + Step Badge + Title
  const avSize = 52;
  const avCx = cardX + padX + avSize * 0.5;
  const avCy = cardY + padTop + avSize * 0.5;

  ctx.save();
  ctx.shadowColor = 'rgba(180, 83, 9, 0.28)';
  ctx.shadowBlur = 10;
  ctx.shadowOffsetY = 3;
  ctx.fillStyle = '#2B1D12';
  ctx.beginPath();
  ctx.arc(avCx, avCy, avSize * 0.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  const portraitCanvas = app.getPortraitCanvas(app.tutorial.guideCard, 'headshot');
  ctx.save();
  ctx.beginPath();
  ctx.arc(avCx, avCy, avSize * 0.5 - 1.5, 0, Math.PI * 2);
  ctx.clip();
  ctx.drawImage(portraitCanvas, avCx - avSize * 0.5, avCy - avSize * 0.5, avSize, avSize);
  ctx.restore();

  ctx.save();
  ctx.strokeStyle = '#D97706';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.arc(avCx, avCy, avSize * 0.5, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  const headTxtX = cardX + padX + avSize + 11;
  const headTxtMaxW = cardW - padX * 2 - avSize - 11;

  // Badge pill (`#FEF3C7` fill, `#F59E0B` border, `#B45309` bold text)
  ctx.save();
  ctx.font = fontSpec(900, 9.2);
  const badgeStr = truncateText(ctx, cfg.badgeText, headTxtMaxW - 14);
  const badgeW = Math.ceil(ctx.measureText(badgeStr).width) + 14;
  const badgeH = 18;
  const badgeY = cardY + padTop + 2;

  ctx.fillStyle = '#FEF3C7';
  ctx.beginPath();
  ctx.roundRect(headTxtX, badgeY, badgeW, badgeH, 9);
  ctx.fill();
  ctx.strokeStyle = '#F59E0B';
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.fillStyle = '#B45309';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(badgeStr, headTxtX + 7, badgeY + badgeH * 0.5 + 0.5);

  // Title (`14px`, `#18202F`, up to 2 lines cleanly)
  drawWrappedText(ctx, cfg.titleText, headTxtX, badgeY + badgeH + 5, headTxtMaxW, 17, {
    font: fontSpec(900, 13.8),
    color: '#18202F',
    maxLines: 2,
  });
  ctx.restore();

  // Body Text (`11.5px`, `#334155`)
  const bodyY = cardY + padTop + headerH + 9;
  drawWrappedText(ctx, cfg.bodyText, cardX + padX, bodyY, cardW - padX * 2, bodyLineH, {
    font: bodyFont,
    color: '#334155',
    maxLines: 5,
  });

  // Footer Row: Step progress dots (left) + Skip link + Glossy Gold CTA (right)
  const footY = cardY + cardH - padBot - footH;
  const footCy = footY + footH * 0.5;

  // Step progress dots (`1/6 .. 6/6`)
  if (cfg.stepIndex !== null && cfg.totalSteps > 0) {
    let dx = cardX + padX;
    for (let i = 0; i < cfg.totalSteps; i++) {
      const isActive = i === cfg.stepIndex;
      const isDone = i < cfg.stepIndex;
      const dotW = isActive ? 18 : 6;
      const dotH = 6;
      if (isActive) {
        const dg = ctx.createLinearGradient(dx, footCy, dx + dotW, footCy);
        dg.addColorStop(0, '#D97706');
        dg.addColorStop(1, '#FBBF24');
        ctx.fillStyle = dg;
      } else {
        ctx.fillStyle = isDone ? '#22C55E' : '#D6CBB8';
      }
      ctx.beginPath();
      ctx.roundRect(dx, footCy - dotH * 0.5, dotW, dotH, 3);
      ctx.fill();
      dx += dotW + 5;
    }
  }

  // Right glossy gold CTA button
  ctx.font = fontSpec(900, 11.5);
  const ctaW = Math.min(184, Math.max(88, Math.ceil(ctx.measureText(cfg.ctaLabel).width) + 28));
  const ctaH = 32;
  const ctaX = cardX + cardW - padX - ctaW;
  const ctaY = footCy - ctaH * 0.5;

  drawGlossyButton(ctx, ctaX, ctaY, ctaW, ctaH, {
    label: cfg.ctaLabel,
    colors: ['#FEF08A', '#F59E0B', '#D97706'],
    textColor: '#1C1917',
    borderColor: '#FEF3C7',
    glowColor: 'rgba(245, 158, 11, 0.42)',
    glowBlur: 12,
    radius: 10,
    fontSize: 11.5,
    fontWeight: 900,
  });

  app.hits.addHit('tut-next', ctaX - 2, ctaY - 4, ctaW + 4, ctaH + 8, cfg.onCta);

  // Skip / Later link
  ctx.font = fontSpec(800, 11);
  const skipW = Math.max(44, Math.ceil(ctx.measureText(cfg.skipLabel).width) + 14);
  const skipX = cfg.stepIndex !== null ? ctaX - skipW - 8 : cardX + padX;
  const skipY = footCy - 14;

  ctx.fillStyle = '#64748B';
  ctx.textAlign = cfg.stepIndex !== null ? 'center' : 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(
    cfg.skipLabel,
    cfg.stepIndex !== null ? skipX + skipW * 0.5 : skipX + 2,
    footCy + 0.5
  );

  app.hits.addHit('tut-skip', skipX - 4, skipY, skipW + 8, 28, cfg.onSkip);

  ctx.restore();
}

function finishSixStepTutorial(app: NativeAppContext, grantGift: boolean): void {
  const firstTime = !app.settings.tutorialDone;
  app.tutorial.step = -1;
  app.settings.tutorialDone = true;
  app.persistSettings();

  if (grantGift && firstTime) {
    app.audio.playEraUp();
    app.state.packsAvailable += 2;
    const cx = app.viewport.width * 0.5;
    const cy = app.viewport.height * 0.46;
    app.spawnParticles(cx, cy, 28, ['#FDE047', '#F59E0B', '#FFFBEB'], 190);
    app.spawnFloatText(cx, cy - 16, app.tr('tut.gift_pop'), '#FEF08A', 1.18);
  } else {
    app.audio.playClick();
  }

  app.saveNow(false);
  app.markDirty();
}

/**
 * Renders either the First-Pull Hero Dossier Spotlight OR the 6-Step Chief Chronicler
 * Spotlight Tutorial, with a modal barrier so taps underneath never leak through.
 */
export function renderTutorialSpotlight(
  ctx: CanvasRenderingContext2D,
  app: NativeAppContext
): void {
  if (!isTutorialSpotlightActive(app)) return;
  const { width: w, height: h } = app.viewport;

  // ── MODE A: Contextual First-Pull Hero Dossier Spotlight (inside Pack Sanctum) ──
  if (
    app.packModal.open &&
    app.tutorial.cardInspectUid &&
    !app.dossierCardId &&
    app.tutorial.step < 0
  ) {
    const targetCard = findCardAnywhere(app, app.tutorial.cardInspectUid);
    if (!targetCard) {
      app.tutorial.cardInspectUid = null;
      return;
    }

    const rawRect =
      getPackCardRect(targetCard.uid) ?? computeFallbackPackCardRect(app, targetCard.uid);
    const spot = padSpotlightRect(rawRect, w, h, 4);
    const isLowerRow = spot.y > h * 0.42;

    // Absorb stray background taps
    app.hits.addModalBarrier('tut-dossier-barrier', w, h, () => {});

    drawSpotlightBackdropAndHalo(ctx, w, h, spot, app.fx.timeSec);

    const openHeroDossier = () => {
      app.audio.playRareReveal(targetCard.rarity === 'SS' ? 'SS' : 'S');
      const uid = targetCard.uid;
      app.tutorial.cardInspectUid = null;
      app.settings.cardInspectTutDone = true;
      app.persistSettings();
      app.openDossier(uid);
      app.markDirty();
    };

    const dismissDossierGuide = () => {
      app.audio.playClick();
      app.tutorial.cardInspectUid = null;
      app.settings.cardInspectTutDone = true;
      app.persistSettings();
      app.markDirty();
    };

    // Allow tapping directly on the spotlighted SS/S/A card!
    app.hits.addHit('tut-dossier-card-hit', spot.x, spot.y, spot.w, spot.h, openHeroDossier);

    drawTooltipCard(ctx, app, spot, {
      badgeText: app.tr('tut.dossier_badge'),
      titleText: app.tr('tut.dossier_title', { name: app.t(targetCard.name) }),
      bodyText: app.tr('tut.dossier_body'),
      skipLabel: app.tr('tut.dossier_skip'),
      ctaLabel: app.tr('tut.dossier_open'),
      stepIndex: null,
      totalSteps: 0,
      preferredPlacement: isLowerRow ? 'top' : 'bottom',
      onSkip: dismissDossierGuide,
      onCta: openHeroDossier,
    });
    return;
  }

  // ── MODE C: Title Screen Daily First-Launch Perk Spotlight Gesture Guide (`desktop` / `sidebar`) ──
  if (app.screenMode === 'title' && app.tutorial.perkGuide !== null) {
    const perkTarget = app.tutorial.perkGuide;
    const titleLayout = getTitleLayout(app);
    const rawRect =
      perkTarget === 'desktop' ? titleLayout.desktopPerkBtn : titleLayout.sidebarPerkBtn;
    const spot = padSpotlightRect(rawRect, w, h, 5);

    app.hits.addModalBarrier('tut-perk-barrier', w, h, () => {});
    drawSpotlightBackdropAndHalo(ctx, w, h, spot, app.fx.timeSec);

    const handlePerkNow = () => {
      app.audio.playClick();
      app.settings.lastPerkGuideDate = getLocalDateKey();
      if (perkTarget === 'desktop') {
        app.settings.desktopClicked = true;
      } else {
        app.settings.sidebarClicked = true;
      }
      app.tutorial.perkGuide = null;
      app.persistSettings();
      if (perkTarget === 'desktop') {
        triggerDesktopPerkAction(app);
      } else {
        triggerSidebarPerkAction(app);
      }
      app.markDirty();
    };

    const handlePerkLater = () => {
      app.audio.playClick();
      app.settings.lastPerkGuideDate = getLocalDateKey();
      app.tutorial.perkGuide = null;
      app.persistSettings();
      app.markDirty();
    };

    // Allow tapping directly on the spotlighted Title Screen perk pill!
    app.hits.addHit('tut-perk-spot-hit', spot.x, spot.y, spot.w, spot.h, handlePerkNow);

    // Warm parchment Chief Historian speech card positioned cleanly ABOVE the perk button
    drawTooltipCard(ctx, app, spot, {
      badgeText: app.tr('perk_guide.badge'),
      titleText: app.tr(
        perkTarget === 'desktop' ? 'perk_guide.desktop_title' : 'perk_guide.sidebar_title'
      ),
      bodyText: app.tr(
        perkTarget === 'desktop' ? 'perk_guide.desktop_body' : 'perk_guide.sidebar_body'
      ),
      skipLabel: app.tr('perk_guide.later'),
      ctaLabel: app.tr('perk_guide.cta'),
      stepIndex: null,
      totalSteps: 0,
      preferredPlacement: 'top',
      gapFromSpot: 18,
      hidePointerTri: false,
      onSkip: handlePerkLater,
      onCta: handlePerkNow,
    });

    // Crisp animated bouncing pointing hand aimed straight up at the spotlighted Title Screen perk pill!
    drawPointerHand(ctx, spot.x + spot.w * 0.5, spot.y + spot.h - 1, app.fx.timeSec);
    return;
  }

  // ── MODE B: 6-Step Chief Chronicler Spotlight Tutorial ──
  const stepIdx = app.tutorial.step;
  if (stepIdx < 0 || stepIdx >= TUTORIAL_STEPS.length) return;
  const step = TUTORIAL_STEPS[stepIdx];
  const isLast = stepIdx === TUTORIAL_STEPS.length - 1;
  const spot = padSpotlightRect(step.getTargetRect(app), w, h, 5);

  // Full-screen barrier so clicks never pass through to underlying map or nav buttons
  app.hits.addModalBarrier('tut-barrier', w, h, () => {});

  drawSpotlightBackdropAndHalo(ctx, w, h, spot, app.fx.timeSec);

  const ctaLabel = step.ctaKey
    ? app.tr(step.ctaKey)
    : isLast
    ? app.tr('tut.finish')
    : app.tr('tut.next');

  drawTooltipCard(ctx, app, spot, {
    badgeText: app.tr('tut.badge', { step: stepIdx + 1, total: TUTORIAL_STEPS.length }),
    titleText: app.tr(step.titleKey),
    bodyText: app.tr(step.bodyKey, { count: HEROIC_SPIRITS.length }),
    skipLabel: app.tr('tut.skip'),
    ctaLabel,
    stepIndex: stepIdx,
    totalSteps: TUTORIAL_STEPS.length,
    preferredPlacement: step.preferredPlacement,
    onSkip: () => finishSixStepTutorial(app, false),
    onCta: () => {
      if (isLast) {
        finishSixStepTutorial(app, true);
      } else {
        app.audio.playClick();
        app.tutorial.step = stepIdx + 1;
        app.markDirty();
      }
    },
  });
}
