import { getLocalDateKey, hasReturnedFromSidebar } from '../../cocos/TikTokMinisBridge';
import { isDrawableImage } from '../../core/canvas2d';
import { AGES, formatNum } from '../../core/gameData';
import {
  clearSavedGame,
  computeOfflineEarnings,
  getDailyCheckInStatus,
} from '../../core/storageAdapter';
import { isTikTokRetentionUiVisible } from '../../core/webAdProvider';
import { NativeAppContext } from '../nativeTypes';
import {
  drawDividerWithDiamond,
  drawGlassPill,
  fontSpec,
  traceChamferedRect,
  truncateText,
} from '../uiPrimitives';
import { drawVectorIcon } from '../vectorIcons';
import {
  drawTopLevelPerkButton,
  Rect,
  triggerDesktopPerkAction,
  triggerSidebarPerkAction,
} from './realmHud';

/**
 * Chronicle Polis — 1:1 Pixel-Parity Title Cover Screen (`web_01_title.png`).
 *
 * Visual Fidelity Checklist:
 * - Full-bleed `assets.title_cover` (`object-fit: cover`, gentle 16s breathing zoom, zero stretching)
 * - Exact CSS top readability scrim + bottom vignette (`title-vignette`)
 * - 28 smooth rising golden embers with gentle horizontal sinusoidal sway
 * - Top bar cleanly to the LEFT of the TikTok capsule (`safe.row1RightClear`):
 *     Left: `v1.0 · Release` dark translucent gold-bordered pill
 *     Right: `⚙ Settings` pill (`drawVectorIcon('gear')`) — NO uninvited language pill!
 * - Title cluster:
 *     Bare letterspaced uppercase gold kicker `C H R O N I C L E   P O L I S` (NO box!)
 *     Large bold `Chronicle Polis` with multi-stop metallic gold linear gradient + dark drop shadow
 *     Tapered horizontal hairline divider with glowing 4-point center gold diamond
 *     Crisp white localized subtitle `Miniature Continent Epic · Legends of Humanity`
 * - Bottom glossy gold CTA (`#FEF08A -> #F59E0B -> #D97706`) with warm amber `shadowBlur` glow,
 *   cream highlight border, subtle animated diagonal sheen sweep, and bold dark ink `#1C1917` text
 * - Subtle bottom storage caption (`TikTok Minis Storage · Auto-Save Enabled` / localized)
 */

interface EmberSpec {
  nx: number;
  dur: number;
  delay: number;
  swayAmp: number;
  swayFreq: number;
  radius: number;
  bright: number;
}

// 28 deterministic smooth rising golden embers
const TITLE_EMBERS: readonly EmberSpec[] = Array.from({ length: 28 }, (_, i) => {
  const seed = (i * 37 + 13) % 100;
  return {
    nx: 0.04 + ((i * 73 + seed * 3) % 92) / 100,
    dur: 5.4 + (i % 6) * 1.15,
    delay: (i * 0.61) % 7.5,
    swayAmp: 10 + (i % 5) * 6,
    swayFreq: 0.9 + (i % 4) * 0.35,
    radius: 1.8 + (i % 4) * 0.85,
    bright: 0.65 + (i % 3) * 0.14,
  };
});

export interface TitleLayoutRects {
  verPill: Rect;
  settingsBtn: Rect;
  desktopPerkBtn: Rect;
  sidebarPerkBtn: Rect;
  dailyGiftBtn: Rect;
  primaryCta: Rect;
  secondaryCta: Rect | null;
}

function fmtCompact(n: number): string {
  return formatNum(n);
}

function drawSpacedCenteredText(
  ctx: CanvasRenderingContext2D,
  text: string,
  cx: number,
  y: number,
  letterSpacing: number
): void {
  if (!text) return;
  if (letterSpacing <= 0) {
    ctx.textAlign = 'center';
    ctx.fillText(text, cx, y);
    return;
  }
  const chars = Array.from(text);
  let totalW = 0;
  const widths: number[] = [];
  for (let i = 0; i < chars.length; i++) {
    const cw = ctx.measureText(chars[i]).width;
    widths.push(cw);
    totalW += cw + (i < chars.length - 1 ? letterSpacing : 0);
  }
  ctx.textAlign = 'left';
  let cursor = cx - totalW * 0.5;
  for (let i = 0; i < chars.length; i++) {
    ctx.fillText(chars[i], cursor, y);
    cursor += widths[i] + letterSpacing;
  }
}

function drawMetallicTitleText(
  ctx: CanvasRenderingContext2D,
  text: string,
  cx: number,
  cy: number,
  fontSize: number,
  letterSpacing: number,
  viewportW: number
): void {
  ctx.save();
  ctx.font = fontSpec(900, fontSize);
  ctx.textBaseline = 'middle';

  // Fit within viewport cleanly if CJK/Spanish/narrow phone
  const chars = Array.from(text);
  let rawW = 0;
  for (let i = 0; i < chars.length; i++) {
    rawW += ctx.measureText(chars[i]).width + (i < chars.length - 1 ? letterSpacing : 0);
  }
  const maxW = Math.max(240, viewportW - 24);
  let effSize = fontSize;
  let effSpacing = letterSpacing;
  if (rawW > maxW && rawW > 0) {
    const ratio = maxW / rawW;
    effSize = Math.max(24, Math.floor(fontSize * ratio));
    effSpacing = letterSpacing * ratio;
    ctx.font = fontSpec(900, effSize);
  }

  // Pass 1: Warm dark drop shadow underneath for crisp separation against sky
  ctx.save();
  ctx.fillStyle = 'rgba(12, 8, 4, 0.72)';
  ctx.shadowColor = 'rgba(0, 0, 0, 0.78)';
  ctx.shadowBlur = 16;
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = 4;
  drawSpacedCenteredText(ctx, text, cx, cy + 1, effSpacing);
  ctx.restore();

  // Pass 2: Multi-stop metallic gold linear gradient fill (#FFF8DC -> #FDE68A -> #F59E0B)
  const topY = cy - effSize * 0.52;
  const botY = cy + effSize * 0.52;
  const grad = ctx.createLinearGradient(0, topY, 0, botY);
  grad.addColorStop(0.0, '#FFFDF2');
  grad.addColorStop(0.22, '#FFF8DC');
  grad.addColorStop(0.52, '#FDE68A');
  grad.addColorStop(0.84, '#F59E0B');
  grad.addColorStop(1.0, '#D97706');
  ctx.fillStyle = grad;
  drawSpacedCenteredText(ctx, text, cx, cy, effSpacing);

  ctx.restore();
}

function drawTitlePrimaryCta(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  label: string,
  timeSec: number
): void {
  const ch = 6;
  ctx.save();

  // Crisp HD-2D antique bronze-gold tactile offset drop shadow
  ctx.fillStyle = 'rgba(12, 7, 3, 0.72)';
  traceChamferedRect(ctx, x, y + 4, w, h, ch);
  ctx.fill();

  // Rich burnished imperial gold gradient plaque
  const grad = ctx.createLinearGradient(x, y, x, y + h);
  grad.addColorStop(0.0, '#FEF08A');
  grad.addColorStop(0.38, '#F5B932');
  grad.addColorStop(0.84, '#D97706');
  grad.addColorStop(1.0, '#B45309');

  ctx.shadowColor = 'rgba(245, 158, 11, 0.36)';
  ctx.shadowBlur = 12;
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = 2;
  ctx.fillStyle = grad;
  traceChamferedRect(ctx, x, y, w, h, ch);
  ctx.fill();

  ctx.shadowColor = 'transparent';
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;

  // Clip inside chamfered plaque for top bevel highlight, bottom groove & diagonal sheen sweep
  ctx.save();
  traceChamferedRect(ctx, x, y, w, h, ch);
  ctx.clip();

  ctx.fillStyle = 'rgba(255, 253, 232, 0.42)';
  ctx.fillRect(x, y, w, 3);

  ctx.fillStyle = 'rgba(92, 41, 8, 0.36)';
  ctx.fillRect(x, y + h - 4, w, 4);

  // Animated diagonal sheen every 3.4s
  const phase = (timeSec % 3.4) / 3.4;
  if (phase > 0.62) {
    const p = (phase - 0.62) / 0.38;
    const sheenW = w * 0.38;
    const sx = x - sheenW + p * (w + sheenW * 2.2);
    ctx.save();
    ctx.transform(1, 0, -0.42, 1, sx, y);
    const sg = ctx.createLinearGradient(0, 0, sheenW, 0);
    sg.addColorStop(0, 'rgba(255, 255, 255, 0)');
    sg.addColorStop(0.5, 'rgba(255, 252, 224, 0.42)');
    sg.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = sg;
    ctx.fillRect(0, 0, sheenW, h);
    ctx.restore();
  }
  ctx.restore();

  // Outer dark-iron rim + inner warm ivory-gold bevel
  ctx.strokeStyle = '#3A210B';
  ctx.lineWidth = 2;
  traceChamferedRect(ctx, x + 0.5, y + 0.5, w - 1, h - 1, ch);
  ctx.stroke();

  ctx.strokeStyle = '#FEF3C7';
  ctx.lineWidth = 1.4;
  traceChamferedRect(ctx, x + 2.5, y + 2.5, w - 5, h - 5, Math.max(2, ch - 2));
  ctx.stroke();

  // Four antique pixel brass corner rivets
  ctx.fillStyle = '#78350F';
  ctx.fillRect(x + 7, y + 7, 2.5, 2.5);
  ctx.fillRect(x + w - 9.5, y + 7, 2.5, 2.5);
  ctx.fillRect(x + 7, y + h - 9.5, 2.5, 2.5);
  ctx.fillRect(x + w - 9.5, y + h - 9.5, 2.5, 2.5);

  // Bold dark ink `#1C1208` engraved text
  ctx.fillStyle = '#1C1208';
  ctx.font = fontSpec(900, 14.5);
  ctx.textBaseline = 'middle';
  drawSpacedCenteredText(ctx, label, x + w * 0.5, y + h * 0.5, 1.5);

  ctx.restore();
}

function enterGameFromTitle(app: NativeAppContext, forceNew: boolean): void {
  app.audio.unlock();
  app.audio.switchBgm('realm');
  app.audio.playEraUp();

  app.tutorial.perkGuide = null;

  const existingEnv = app.savedEnvelope;
  if (forceNew || !existingEnv) {
    clearSavedGame();
    app.savedEnvelope = null;
    app.settings.cardInspectTutDone = false;
    app.persistSettings();
    app.tutorial.cardInspectUid = null;
    app.startGame(true);
    app.engine.recomputeDerived();
    app.activeTab = 'realm';
    app.packModal.open = false;
    app.tutorial.step = 0; // Auto-trigger 6-step Chief Chronicler spotlight tutorial
    app.saveNow(false);
    app.markDirty();
    return;
  }

  // Returning player: load saved realm + compute offline earnings (daily check-in now lives on Title Screen!)
  app.startGame(false);
  app.engine.recomputeDerived();
  const off = computeOfflineEarnings(existingEnv.savedAt, app.engine.getRates());
  app.activeTab = 'realm';
  app.packModal.open = false;
  if (off) {
    app.openModal({ kind: 'offline', reward: off });
  } else if (!app.settings.tutorialDone) {
    app.tutorial.step = 0;
  }
  app.saveNow(false);
  app.markDirty();
}

/**
 * Computes deterministic layout rectangles for the Title Cover screen,
 * including the 3 standalone landing-page perk pills cleanly docked above the CTA block.
 */
export function getTitleLayout(app: NativeAppContext): TitleLayoutRects {
  const { width: w, height: h } = app.viewport;
  const topY = app.safe.topInset;
  const barH = 28;
  const rightLimit = w - app.safe.row1RightClear - 4;

  const verPill: Rect = { x: 12, y: topY + 1, w: 96, h: barH };
  const setW = 86;
  const settingsBtn: Rect = { x: Math.max(12, rightLimit - setW), y: topY + 1, w: setW, h: barH };

  const bottomPad = Math.max(22, app.safe.bottomInset + 18);
  const ctaX = 22;
  const ctaW = Math.max(220, w - 44);
  const ctaH = 50;
  const hasSave = Boolean(app.savedEnvelope);
  const hasSaveSummary = Boolean(app.savedEnvelope?.summary);

  let primaryCta: Rect;
  let secondaryCta: Rect | null;

  if (hasSave) {
    const secH = 38;
    const secY = h - bottomPad - secH;
    const priY = secY - 10 - ctaH;
    primaryCta = { x: ctaX, y: priY, w: ctaW, h: ctaH };
    secondaryCta = { x: ctaX, y: secY, w: ctaW, h: secH };
  } else {
    const priY = h - bottomPad - ctaH;
    primaryCta = { x: ctaX, y: priY, w: ctaW, h: ctaH };
    secondaryCta = null;
  }

  // Perk row right above the Save Summary / BEGIN / CONTINUE CTA block
  const ctaBlockTop = hasSaveSummary ? primaryCta.y - 9 - 44 : primaryCta.y;
  const perkPadX = 14;
  const perkGap = 6;
  const perkH = 32;
  const perkY = ctaBlockTop - 42;
  const showTtPerks = isTikTokRetentionUiVisible();
  let desktopPerkBtn: Rect;
  let sidebarPerkBtn: Rect;
  let dailyGiftBtn: Rect;
  if (showTtPerks) {
    const perkW = (w - perkPadX * 2 - perkGap * 2) / 3;
    desktopPerkBtn = { x: perkPadX, y: perkY, w: perkW, h: perkH };
    sidebarPerkBtn = { x: perkPadX + perkW + perkGap, y: perkY, w: perkW, h: perkH };
    dailyGiftBtn = { x: perkPadX + (perkW + perkGap) * 2, y: perkY, w: perkW, h: perkH };
  } else {
    const singleW = Math.min(210, w - 44);
    desktopPerkBtn = { x: 0, y: perkY, w: 0, h: 0 };
    sidebarPerkBtn = { x: 0, y: perkY, w: 0, h: 0 };
    dailyGiftBtn = { x: Math.round((w - singleW) * 0.5), y: perkY, w: singleW, h: perkH };
  }

  return {
    verPill,
    settingsBtn,
    desktopPerkBtn,
    sidebarPerkBtn,
    dailyGiftBtn,
    primaryCta,
    secondaryCta,
  };
}

export interface TitleScreenRenderOptions {
  /**
   * When true (HD-2D WebGL runtime), renders the typography + CTA statically ONCE
   * so GPU `worldLightingLayer` sunbeams & embers animate at 0 CPU redraws/sec!
   */
  staticForGpuOverlay?: boolean;
  /**
   * When true (HD-2D WebGL runtime), skips drawing the opaque backdrop & `title_cover.jpg`
   * onto Canvas2D because `titleCoverSprite` is rendered directly in WebGL on `worldLayer`
   * with zero Canvas2D resampling, while all Title chrome renders at full 2× DPR on `uiSurface`!
   */
  skipCoverBackground?: boolean;
}

/**
 * Renders the 1:1 Web-parity Title Cover screen and registers its interactive hit regions.
 */
export function renderTitleScreen(
  ctx: CanvasRenderingContext2D,
  app: NativeAppContext,
  opts?: TitleScreenRenderOptions
): void {
  const { width: w, height: h } = app.viewport;
  const staticMode = Boolean(opts?.staticForGpuOverlay);
  const skipCover = Boolean(opts?.skipCoverBackground);
  const timeSec = staticMode ? 0 : app.fx.timeSec;
  const topY = app.safe.topInset;

  // 1. Deep fallback backdrop + Full-bleed `assets.title_cover` (`object-fit: cover`, gentle breathing)
  // Skipped when HD-2D WebGL renders `title_cover` natively on `worldLayer` (razor-sharp, zero resample!).
  if (!skipCover) {
    ctx.fillStyle = '#141C24';
    ctx.fillRect(0, 0, w, h);

    const cover = app.assets.get('title_cover');
    if (isDrawableImage(cover)) {
      const iw = cover.naturalWidth || cover.width || w;
      const ih = cover.naturalHeight || cover.height || h;
      const breathe = staticMode ? 1.02 : 1.02 + Math.sin((timeSec * Math.PI) / 16) * 0.025;
      const shiftY = staticMode ? -4 : -4 + Math.sin((timeSec * Math.PI) / 16) * -4;
      const scale = Math.max(w / iw, h / ih) * breathe;
      const dw = iw * scale;
      const dh = ih * scale;
      ctx.drawImage(cover, (w - dw) * 0.5, (h - dh) * 0.5 + shiftY, dw, dh);
    }
  }

  // 2. Top readability scrim + Bottom vignette (exact stops from `.title-vignette`)
  const vig = ctx.createLinearGradient(0, 0, 0, h);
  vig.addColorStop(0.0, 'rgba(12, 18, 28, 0.72)');
  vig.addColorStop(0.3, 'rgba(12, 18, 28, 0.14)');
  vig.addColorStop(0.58, 'rgba(12, 18, 28, 0.08)');
  vig.addColorStop(0.88, 'rgba(12, 18, 28, 0.88)');
  vig.addColorStop(1.0, 'rgba(10, 14, 22, 0.96)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, w, h);

  // 3. Canvas2D embers ONLY in standalone Canvas2D fallback (HD-2D WebGL renders 34 GPU embers!)
  if (!staticMode) {
    ctx.save();
    for (let i = 0; i < TITLE_EMBERS.length; i++) {
      const e = TITLE_EMBERS[i];
      const p = ((timeSec + e.delay) % e.dur) / e.dur;
      const alpha =
        p < 0.15
          ? (p / 0.15) * e.bright
          : p > 0.82
          ? ((1 - p) / 0.18) * e.bright
          : e.bright;
      if (alpha <= 0.01) continue;

      const ex = e.nx * w + Math.sin(timeSec * e.swayFreq + i * 1.7) * e.swayAmp;
      const ey = h + 12 - p * (h * 0.86);
      const r = e.radius * (0.7 + p * 0.55);

      const eg = ctx.createRadialGradient(ex, ey, 0, ex, ey, r * 2.4);
      eg.addColorStop(0, `rgba(255, 251, 235, ${alpha.toFixed(3)})`);
      eg.addColorStop(0.45, `rgba(251, 191, 36, ${(alpha * 0.75).toFixed(3)})`);
      eg.addColorStop(1, 'rgba(251, 191, 36, 0)');
      ctx.fillStyle = eg;
      ctx.beginPath();
      ctx.arc(ex, ey, r * 2.4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // 4. Top Bar: ONLY `⚙ Settings` cleanly to the LEFT of the TT capsule (`safe.row1RightClear`)
  const setLabel = app.tr('title.settings');

  ctx.save();
  ctx.font = fontSpec(800, 11);
  const setW = Math.max(76, Math.ceil(ctx.measureText(setLabel).width) + 34);
  ctx.restore();

  const barY = topY + 1;
  const barH = 28;
  const rightLimit = w - app.safe.row1RightClear - 4;
  const setX = Math.max(12, rightLimit - setW);

  // Settings button (Dark-Oak & Antique-Gold chamfered RPG pill with crisp vector gear icon)
  drawGlassPill(ctx, setX, barY, setW, barH, {
    bg: 'rgba(28, 20, 13, 0.88)',
    borderColor: '#C9983E',
    borderWidth: 1.2,
    radius: 4,
  });
  ctx.save();
  ctx.font = fontSpec(800, 11);
  const setTextW = ctx.measureText(setLabel).width;
  const gearSz = 12;
  const gap = 5;
  const contentW = gearSz + gap + setTextW;
  const contentStart = setX + (setW - contentW) * 0.5;
  drawVectorIcon(ctx, 'gear', contentStart + gearSz * 0.5, barY + barH * 0.5, gearSz, '#FFF9EB', 2);
  ctx.fillStyle = '#FFF9EB';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(setLabel, contentStart + gearSz + gap, barY + barH * 0.5 + 0.5);
  ctx.restore();

  app.hits.addHit('title-settings', setX - 4, barY - 4, setW + 8, barH + 8, () => {
    app.audio.unlock();
    app.audio.playClick();
    app.openModal({ kind: 'settings', confirmResetArmed: false, feedbackMsg: '' });
  });

  // 5. Title Crest Cluster (exact proportions & typography of `web_01_title.png`)
  const kickerY = barY + barH + 22;
  ctx.save();
  ctx.font = fontSpec(900, 10.5);
  ctx.fillStyle = '#FDE68A';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = 'rgba(0, 0, 0, 0.8)';
  ctx.shadowBlur = 10;
  ctx.shadowOffsetY = 2;
  drawSpacedCenteredText(ctx, app.tr('app.kicker'), w * 0.5, kickerY, 3.2);
  ctx.restore();

  const titleY = kickerY + 34;
  const titleText = app.tr('app.title');
  const titleSpacing = app.lang === 'zh' ? 6 : 2.2;
  drawMetallicTitleText(ctx, titleText, w * 0.5, titleY, 37, titleSpacing, w);

  // Tapered hairline divider with glowing 4-point center gold diamond
  const divY = titleY + 30;
  ctx.save();
  ctx.shadowColor = 'rgba(253, 224, 71, 0.75)';
  ctx.shadowBlur = 10;
  drawDividerWithDiamond(ctx, w * 0.5, divY, 92, '#FDE047', 4.2);
  ctx.restore();

  // Crisp white subtitle
  const tagY = divY + 19;
  ctx.save();
  ctx.font = fontSpec(700, 11.8);
  ctx.fillStyle = '#F8FAFC';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = 'rgba(0, 0, 0, 0.88)';
  ctx.shadowBlur = 10;
  ctx.shadowOffsetY = 2;
  ctx.fillText(truncateText(ctx, app.tr('app.tagline'), w - 28), w * 0.5, tagY);
  ctx.restore();

  // 6. Standalone Landing-Page Perk Pills (`Desktop +2P`, `Sidebar +2P`, `Daily Packs`)
  //    cleanly docked right above the Save Summary / BEGIN / CONTINUE CTA block!
  const layout = getTitleLayout(app);
  const env = app.savedEnvelope;

  const showTtPerks = isTikTokRetentionUiVisible();
  const todayKey = getLocalDateKey();
  const fromSidebar = showTtPerks && hasReturnedFromSidebar();
  const deskDone = Boolean(
    app.settings.desktopAdded || app.settings.desktopClaimed || app.settings.desktopClicked
  );
  const sideClaimed =
    app.settings.sidebarClaimedDate === todayKey || app.settings.sidebarRewardedDate === todayKey;
  const sideReady = !sideClaimed && fromSidebar;
  const sideDone = sideClaimed;
  const checkIn = getDailyCheckInStatus(app.settings, { fromSidebar });

  if (showTtPerks) {
    // Pill 1: Add to Desktop (+2P / +2包) — Glossy Amber-Gold standalone perk pill
    const dRect = layout.desktopPerkBtn;
    drawTopLevelPerkButton(ctx, {
      rect: dRect,
      icon: 'phone',
      label: deskDone ? app.tr('perk.desktop_done') : app.tr('perk.desktop_label'),
      badgeText: deskDone ? undefined : app.tr('perk.desktop_badge', { packs: 2 }),
      theme: deskDone ? 'done' : 'desktop',
      showRedDot: !deskDone,
      timeSec,
    });
    app.hits.addHit('title-perk-desktop', dRect.x - 1, dRect.y - 2, dRect.w + 2, dRect.h + 4, () => {
      app.audio.unlock();
      app.audio.playClick();
      triggerDesktopPerkAction(app);
    });

    // Pill 2: Pin to Sidebar (+2P / +2包) — Glossy Royal-Indigo/Sky standalone perk pill
    const sRect = layout.sidebarPerkBtn;
    drawTopLevelPerkButton(ctx, {
      rect: sRect,
      icon: 'sidebar',
      label: sideReady
        ? app.tr('perk.sidebar_ready')
        : sideDone
        ? app.tr('perk.sidebar_done')
        : app.tr('perk.sidebar_label'),
      badgeText: sideDone ? undefined : app.tr('perk.sidebar_badge', { packs: 2 }),
      theme: sideReady ? 'sidebar_ready' : sideDone ? 'done' : 'sidebar',
      showRedDot: !sideDone,
      timeSec,
    });
    app.hits.addHit('title-perk-sidebar', sRect.x - 1, sRect.y - 2, sRect.w + 2, sRect.h + 4, () => {
      app.audio.unlock();
      app.audio.playClick();
      triggerSidebarPerkAction(app);
    });
  }

  // Pill 3: Daily Packs Gift (`每日领卡包` / `Daily Packs`) — Glowing Emerald-Gold pill
  const gRect = layout.dailyGiftBtn;
  drawTopLevelPerkButton(ctx, {
    rect: gRect,
    icon: 'gift',
    label: checkIn.todayCheckedIn ? app.tr('perk.daily_done') : app.tr('perk.daily_label'),
    theme: checkIn.todayCheckedIn ? 'done' : 'daily',
    showRedDot: !checkIn.todayCheckedIn,
    timeSec,
  });
  app.hits.addHit('title-perk-daily', gRect.x - 1, gRect.y - 2, gRect.w + 2, gRect.h + 4, () => {
    app.audio.unlock();
    app.audio.playClick();
    app.openModal({
      kind: 'daily_checkin',
      day: checkIn.nextDay,
      streak: checkIn.streak,
      fromSidebar,
      alreadyClaimed: checkIn.todayCheckedIn,
    });
  });

  // 7. Bottom CTA Dock (Save Preview if returning + Glowing Gold CTA)

  if (env && env.summary) {
    const sum = env.summary;
    const savedAge = AGES[Math.min(AGES.length - 1, sum.ageIndex)] ?? AGES[0];
    const pillH = 44;
    const pillY = layout.primaryCta.y - 9 - pillH;
    const pillX = layout.primaryCta.x;
    const pillW = layout.primaryCta.w;

    drawGlassPill(ctx, pillX, pillY, pillW, pillH, {
      bg: 'rgba(15, 24, 38, 0.80)',
      borderColor: 'rgba(251, 191, 36, 0.48)',
      borderWidth: 1,
      radius: 13,
    });

    ctx.save();
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.font = fontSpec(900, 11.5);
    ctx.fillStyle = '#FDE68A';
    const metaTxt = app.tr('title.save_meta', { age: app.t(savedAge.name), year: sum.year });
    ctx.fillText(truncateText(ctx, metaTxt, pillW - 96), pillX + 12, pillY + 15);

    ctx.font = fontSpec(600, 9.5);
    ctx.fillStyle = '#CBD5E1';
    const detailTxt = app.tr('title.save_detail', {
      cities: sum.cityCount,
      pop: fmtCompact(sum.population),
      heroes: sum.heroCount,
    });
    ctx.fillText(truncateText(ctx, detailTxt, pillW - 96), pillX + 12, pillY + 31);

    ctx.textAlign = 'right';
    ctx.font = fontSpec(800, 9.5);
    ctx.fillStyle = '#86EFAC';
    ctx.fillText(app.tr('title.save_ready'), pillX + pillW - 12, pillY + pillH * 0.5);
    ctx.restore();

    // Primary CTA: CONTINUE REALM
    drawTitlePrimaryCta(
      ctx,
      layout.primaryCta.x,
      layout.primaryCta.y,
      layout.primaryCta.w,
      layout.primaryCta.h,
      app.tr('title.continue'),
      timeSec
    );
    app.hits.addHit(
      'title-continue',
      layout.primaryCta.x,
      layout.primaryCta.y,
      layout.primaryCta.w,
      layout.primaryCta.h,
      () => enterGameFromTitle(app, false)
    );

    // Secondary CTA: Start New Era
    if (layout.secondaryCta) {
      const sc = layout.secondaryCta;
      drawGlassPill(ctx, sc.x, sc.y, sc.w, sc.h, {
        bg: 'rgba(15, 23, 38, 0.72)',
        borderColor: 'rgba(255, 255, 255, 0.30)',
        borderWidth: 1,
        radius: 12,
      });
      ctx.save();
      ctx.fillStyle = '#F1F5F9';
      ctx.font = fontSpec(800, 12);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(app.tr('title.new_game'), sc.x + sc.w * 0.5, sc.y + sc.h * 0.5 + 0.5);
      ctx.restore();

      app.hits.addHit('title-new-game', sc.x, sc.y, sc.w, sc.h, () =>
        enterGameFromTitle(app, true)
      );
    }
  } else {
    // Fresh launch — matches `web_01_title.png` 1:1
    drawTitlePrimaryCta(
      ctx,
      layout.primaryCta.x,
      layout.primaryCta.y,
      layout.primaryCta.w,
      layout.primaryCta.h,
      app.tr('title.start'),
      timeSec
    );
    app.hits.addHit(
      'title-start',
      layout.primaryCta.x,
      layout.primaryCta.y,
      layout.primaryCta.w,
      layout.primaryCta.h,
      () => enterGameFromTitle(app, true)
    );
  }
}
