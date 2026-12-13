import {
  addDesktopShortcut,
  diffCalendarDays,
  getLocalDateKey,
  hasReturnedFromSidebar,
  openSidebarMission,
  reportDesktopMissionGranted,
} from '../../cocos/TikTokMinisBridge';
import { isDrawableImage } from '../../core/canvas2d';
import {
  AGES,
  CITY_FOCUS_META,
  CITY_PROJECTS,
  CIV_POLICY_BRANCHES,
  CIV_POLICY_NODES,
  COUNCIL_SEATS,
  formatNum,
  POLICY_CARDS,
  SETTLEMENT_META,
  STAT_META,
  VICTORY_DEFS,
  WONDERS,
} from '../../core/gameData';
import { createInitialState, generateRivalBoard } from '../../core/gameEngine';
import { t as i18nT } from '../../core/i18n';
import { isRewardedAdUiEnabled, isTikTokRetentionUiVisible } from '../../core/webAdProvider';
import {
  clearSavedGame,
  commitDailyCheckIn,
  DAILY_CHECKIN_REWARDS,
  exportSaveCode,
  getPlatformDisplayName,
  importSaveCode,
  loadGameEnvelope,
  saveGameState,
  UserSettings,
} from '../../core/storageAdapter';
import {
  CityFocusId,
  CouncilSeatId,
  Lang,
  PolicySlotType,
  SettlementId,
} from '../../core/types';
import {
  hasPixelArchetypeImage,
  renderPixelFullBodyCanvas,
} from '../../hd2d/pixelPortraitEngine';
import { drawPixelOrnamentFrame } from '../../hd2d/pixelUiSkin';
import { drawTcgCard } from '../components/tcgCardCanvas';
import { getAllAssets } from '../nativeAssets';
import { isTikTokNative } from '../nativeEnv';
import { NativeAppContext } from '../nativeTypes';
import {
  drawGlossyButton,
  drawLinearPill,
  drawPixelFrame,
  drawShadowCard,
  drawWrappedText,
  fillRoundRect,
  fontSpec,
  strokeRoundRect,
  traceChamferedRect,
  truncateText,
  UI_COLORS,
  wrapTextLines,
} from '../uiPrimitives';
import { drawVectorIcon, VectorIconName } from '../vectorIcons';
import {
  focusSettlementOnMap,
  getViewportPanBounds,
  grantSidebarPerkReward,
  queuePendingTitleRewards,
} from './realmHud';
import { resolveTechTargetSettlement } from './techDrawer';

/**
 * Chronicle Polis — Unified Bottom-Anchored, Top-Rounded, Adaptive-Height Bottom Sheets.
 *
 * Geometry guarantees (every single modal):
 *  - Flush with bottom edge: `x = 0`, `w = viewport.width`, `borderRadius: [22, 22, 0, 0]`
 *  - Strictly below TikTok top-right capsule:
 *      `maxTopY = Math.max(safe.capsuleTop + safe.capsuleHeight + 16, safe.topInset + 56)`
 *      `maxSheetH = viewport.height - maxTopY`
 *  - Adaptive height hugging exact content:
 *      `sheetH = Math.min(maxSheetH, headerH + contentH + bottomPad)`
 *      `sheetY = viewport.height - sheetH`
 *      `bottomPad = Math.max(14, safe.bottomInset + 14)`
 *  - Subtle centered `36×4px` drag handle pill 8px from top of every sheet
 *  - Clicking the dark scrim above `sheetY` cleanly closes dismissable sheets
 *
 * Handles:
 *  1. Settings & Save Modal (+ TikTok Minis Shortcuts card & quiet v1.0 footer)
 *  2. Settlement Expansion & World Wonders Modal
 *  3. Council Seat Picker Modal
 *  4. 3-Slot Government Policies Modal
 *  5. Crisis / Opportunity Event Modal
 *  6. Tech Discovery Celebration Modal (with optional "Stay Here" vs "View on Continent Map")
 *  7. Offline Idle Earnings Modal (`Claim` + `2× Claim ▶ AD`)
 *  8. TikTok Retention Modals (`desktop` | `sidebar` | `day2`)
 *  9. 7-Day Daily Check-In Celebration Bottom Sheet (`daily_checkin`)
 * 10. Rewarded Ad Feedback Bottom Sheet (`ad_result`: `success` | `cancelled` | `failed`)
 * 11. Web Mock Ad Countdown Bottom Sheet (`mockAd`)
 */

export interface BottomSheetLayout {
  sheetX: number;
  sheetY: number;
  sheetW: number;
  sheetH: number;
  maxTopY: number;
  maxSheetH: number;
  headerH: number;
  bodyX: number;
  bodyY: number;
  bodyW: number;
  bodyH: number;
  bottomPad: number;
  needsScroll: boolean;
}

const SHEET_RADII: [number, number, number, number] = [6, 6, 0, 0];
const SHEET_HEADER_H = 54;

export function computeBottomSheetRect(
  app: NativeAppContext,
  contentH: number,
  headerH = SHEET_HEADER_H
): BottomSheetLayout {
  const { width: vw, height: vh } = app.viewport;
  const safe = app.safe;
  const maxTopY = Math.max(safe.capsuleTop + safe.capsuleHeight + 16, safe.topInset + 56);
  const maxSheetH = Math.max(200, vh - maxTopY);
  const bottomPad = Math.max(14, safe.bottomInset + 14);
  const rawTotalH = headerH + contentH + bottomPad;
  const sheetH = Math.min(maxSheetH, rawTotalH);
  const sheetY = vh - sheetH;
  const bodyY = sheetY + headerH;
  const bodyH = Math.max(40, sheetH - headerH);

  return {
    sheetX: 0,
    sheetY,
    sheetW: vw,
    sheetH,
    maxTopY,
    maxSheetH,
    headerH,
    bodyX: 14,
    bodyY,
    bodyW: vw - 28,
    bodyH,
    bottomPad,
    needsScroll: rawTotalH > maxSheetH + 1,
  };
}

function fmtCompact(n: number): string {
  return formatNum(n);
}

function isDay2Unlocked(settings: UserSettings): boolean {
  return diffCalendarDays(settings.firstLoginDate, getLocalDateKey()) >= 1;
}

function isSidebarClaimedToday(settings: UserSettings): boolean {
  const today = getLocalDateKey();
  return settings.sidebarClaimedDate === today || settings.sidebarRewardedDate === today;
}

function getSettlementSprite(app: NativeAppContext, id: SettlementId): HTMLImageElement | null {
  const sp = app.assets.citySprites;
  const s = app.state;
  const lv = s.settlementLevels[id] ?? 1;
  if (id === 'capital') {
    const capUp = s.settlementUpgrades?.capital ?? 1;
    const ageTier = 1 + Math.floor((Math.min(9, Math.max(0, s.ageIndex)) * 6) / 9);
    const visualTier = Math.min(7, Math.max(1, Math.max(capUp, ageTier)));
    const capSprites = [
      sp.capitalLv1 ?? sp.age1,
      sp.capitalLv2 ?? sp.age2,
      sp.capitalLv3 ?? sp.age3,
      sp.capitalLv4 ?? sp.age4,
      sp.capitalLv5 ?? sp.age5,
      sp.capitalLv6 ?? sp.age5,
      sp.capitalLv7 ?? sp.capitalLv6 ?? sp.age5,
    ];
    return capSprites[visualTier - 1] ?? sp.age1 ?? null;
  }
  if (id === 'granary_town') return (lv >= 2 && sp.granaryT2) || sp.granary || null;
  if (id === 'academy_hill') return (lv >= 2 && sp.academyT2) || sp.academy || null;
  if (id === 'fortress_north') return (lv >= 2 && sp.fortressT2) || sp.fortress || null;
  if (id === 'port_east') return (lv >= 2 && sp.portT2) || sp.port || null;
  if (id === 'silk_market') return sp.market || null;
  if (id === 'artisan_foundry') return sp.foundry || null;
  if (id === 'sanctuary_grove') return sp.sanctuary || null;
  return sp.age1 || null;
}

function drawBackdrop(
  ctx: CanvasRenderingContext2D,
  app: NativeAppContext,
  id: string,
  dismissible = true,
  onDismiss?: () => void
): void {
  const { width: vw, height: vh } = app.viewport;
  ctx.fillStyle = 'rgba(12, 19, 32, 0.74)';
  ctx.fillRect(0, 0, vw, vh);
  app.hits.addModalBarrier(id, vw, vh, () => {
    if (dismissible) {
      app.audio.playClick();
      if (onDismiss) onDismiss();
      else app.closeModal();
    }
  });
}

function drawCloseBtn(
  ctx: CanvasRenderingContext2D,
  app: NativeAppContext,
  id: string,
  cx: number,
  cy: number,
  onClose: () => void
): void {
  const sz = 24;
  drawPixelFrame(ctx, cx - sz * 0.5, cy - sz * 0.5, sz, sz, {
    cut: 2,
    bgTop: '#382819',
    bgBottom: '#1c130b',
    borderColor: '#C9983E',
    borderWidth: 1.1,
    offsetShadow: false,
  });
  drawVectorIcon(ctx, 'close', cx, cy, 10.5, '#F5DFA4', 2.1);
  app.hits.addHit(id, cx - 18, cy - 18, 36, 36, onClose);
}

function drawBottomSheetFrame(
  ctx: CanvasRenderingContext2D,
  app: NativeAppContext,
  title: string,
  contentH: number,
  opts: {
    icon?: VectorIconName;
    titleColor?: string;
    borderColor?: string;
    headerBg?: string;
    hideClose?: boolean;
    onClose?: () => void;
  } = {}
): BottomSheetLayout {
  const layout = computeBottomSheetRect(app, contentH, SHEET_HEADER_H);

  drawShadowCard(ctx, layout.sheetX, layout.sheetY, layout.sheetW, layout.sheetH, {
    bg: UI_COLORS.sheetBg,
    borderColor: opts.borderColor ?? '#B8893A',
    borderWidth: 1.6,
    radius: SHEET_RADII,
    shadowColor: 'rgba(0, 0, 0, 0.55)',
    shadowBlur: 24,
    shadowOffsetY: -6,
  });

  // Absorb taps inside sheet surface so scrim taps strictly above `sheetY` dismiss
  app.hits.addHit('modal-sheet-surface', layout.sheetX, layout.sheetY, layout.sheetW, layout.sheetH, () => {
    // absorber
  });

  // Carved Dark-Oak & Antique-Gold RPG Chronicle Header Bar (replaces iOS gray drag handle sheet!)
  ctx.save();
  traceChamferedRect(ctx, layout.sheetX + 1, layout.sheetY + 1, layout.sheetW - 2, layout.headerH - 1, [5, 5, 0, 0]);
  ctx.clip();
  const hGrad = ctx.createLinearGradient(layout.sheetX, layout.sheetY, layout.sheetX, layout.sheetY + layout.headerH);
  hGrad.addColorStop(0, '#2c1f14');
  hGrad.addColorStop(1, '#1a120b');
  ctx.fillStyle = hGrad;
  ctx.fillRect(layout.sheetX, layout.sheetY, layout.sheetW, layout.headerH);
  // Top & bottom double antique-gold engraved trim rules
  ctx.fillStyle = '#D4A24C';
  ctx.fillRect(layout.sheetX, layout.sheetY + 1, layout.sheetW, 2);
  ctx.fillStyle = '#C9983E';
  ctx.fillRect(layout.sheetX, layout.sheetY + layout.headerH - 2, layout.sheetW, 1.8);
  // Subtle corner brass rivets
  ctx.fillStyle = '#F5D88E';
  ctx.fillRect(layout.sheetX + 5, layout.sheetY + 6, 2, 2);
  ctx.fillRect(layout.sheetX + layout.sheetW - 7, layout.sheetY + 6, 2, 2);
  ctx.restore();

  // Title (+ optional icon) in crisp illuminated ivory-gold
  let tx = layout.sheetX + 14;
  const titleMidY = layout.sheetY + layout.headerH * 0.5 + 1;
  const headerFg = '#FEF3C7';
  if (opts.icon) {
    drawVectorIcon(ctx, opts.icon, tx + 7, titleMidY, 15, '#F5D07B', 2);
    tx += 21;
  }
  const rightReserve = opts.hideClose ? 16 : 46;
  ctx.font = fontSpec(900, 13.2);
  ctx.fillStyle = headerFg;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(truncateText(ctx, title, layout.sheetW - tx - rightReserve), tx, titleMidY);

  if (!opts.hideClose) {
    const closeCb =
      opts.onClose ??
      (() => {
        app.audio.playClick();
        app.closeModal();
      });
    drawCloseBtn(ctx, app, 'modal-close-btn', layout.sheetX + layout.sheetW - 24, titleMidY, closeCb);
  }

  return layout;
}

function drawSegmentedControl(
  ctx: CanvasRenderingContext2D,
  app: NativeAppContext,
  idPrefix: string,
  x: number,
  y: number,
  w: number,
  h: number,
  items: { key: string; label: string; active: boolean; icon?: VectorIconName; onTap: () => void }[],
  clipMinY: number,
  clipMaxY: number
): void {
  drawPixelFrame(ctx, x, y, w, h, {
    bgTop: '#ece3d0',
    bgBottom: '#e1d6be',
    borderColor: '#b89658',
    outerInk: 'rgba(66, 46, 24, 0.45)',
    cut: 4,
    offsetShadow: false,
  });
  const pad = 2.5;
  const gap = 2;
  const itemW = (w - pad * 2 - gap * (items.length - 1)) / items.length;
  const itemH = h - pad * 2;

  items.forEach((it, idx) => {
    const ix = x + pad + idx * (itemW + gap);
    const iy = y + pad;
    if (it.active) {
      drawPixelFrame(ctx, ix, iy, itemW, itemH, {
        bgTop: '#2a1d13',
        bgBottom: '#1a120b',
        borderColor: '#d4a24c',
        cut: 3,
        offsetShadow: false,
      });
    }
    const cx = ix + itemW * 0.5;
    const cy = iy + itemH * 0.5 + 0.5;
    ctx.font = fontSpec(800, items.length >= 5 ? 8.8 : 9.8);
    ctx.fillStyle = it.active ? '#fde68a' : '#574635';
    ctx.textBaseline = 'middle';

    if (it.icon) {
      const tw = ctx.measureText(it.label).width;
      const total = Math.min(itemW - 6, 11 + tw);
      const sx = cx - total * 0.5;
      drawVectorIcon(ctx, it.icon, sx + 4.5, cy - 0.5, 9.5, it.active ? '#fde68a' : '#574635', 1.8);
      ctx.textAlign = 'left';
      ctx.fillText(truncateText(ctx, it.label, itemW - 15), sx + 11, cy);
    } else {
      ctx.textAlign = 'center';
      ctx.fillText(truncateText(ctx, it.label, itemW - 6), cx, cy);
    }

    const hitTop = Math.max(clipMinY, iy);
    const hitBot = Math.min(clipMaxY, iy + itemH);
    if (hitBot > hitTop + 2) {
      app.hits.addHit(`${idPrefix}-${it.key}`, ix, hitTop, itemW, hitBot - hitTop, it.onTap);
    }
  });
}

function drawAdRowButton(
  ctx: CanvasRenderingContext2D,
  app: NativeAppContext,
  id: string,
  x: number,
  y: number,
  w: number,
  h: number,
  label: string,
  pillText: string,
  disabled: boolean,
  clipMinY: number,
  clipMaxY: number,
  onTap: () => void
): void {
  ctx.save();
  if (disabled) ctx.globalAlpha = 0.46;
  drawShadowCard(ctx, x, y, w, h, {
    bg: '#ffffff',
    borderColor: '#d9e4fb',
    borderWidth: 1.2,
    radius: 11,
    shadowColor: 'rgba(24, 32, 47, 0.05)',
    shadowBlur: 6,
    shadowOffsetY: 2,
  });

  ctx.font = fontSpec(900, 9.5);
  const pillW = Math.max(48, ctx.measureText(pillText).width + 20);
  const pillH = 22;
  const pillX = x + w - 9 - pillW;
  const pillY = y + (h - pillH) * 0.5;
  drawLinearPill(ctx, pillX, pillY, pillW, pillH, ['#2563eb', '#1d4ed8'], { radius: 11 });
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(pillText, pillX + pillW * 0.5, pillY + pillH * 0.5 + 0.5);

  const labelMaxW = pillX - (x + 11) - 8;
  ctx.font = fontSpec(800, 11);
  ctx.fillStyle = UI_COLORS.ink;
  ctx.textAlign = 'left';
  ctx.fillText(truncateText(ctx, label, labelMaxW), x + 11, y + h * 0.5 + 0.5);
  ctx.restore();

  if (!disabled) {
    const hitTop = Math.max(clipMinY, y);
    const hitBot = Math.min(clipMaxY, y + h);
    if (hitBot > hitTop + 4) {
      app.hits.addHit(id, x, hitTop, w, hitBot - hitTop, onTap);
    }
  }
}

// ============================================================================
// 1. SETTINGS & SAVE BOTTOM SHEET (+ TikTok Minis Shortcuts Card + v1.0 Footer)
// ============================================================================

function renderSettingsModal(
  ctx: CanvasRenderingContext2D,
  app: NativeAppContext,
  modal: Extract<NonNullable<NativeAppContext['activeModal']>, { kind: 'settings' }>
): void {
  drawBackdrop(ctx, app, 'settings-backdrop', true);

  const s = app.state;
  const set = app.settings;
  const inGame = app.screenMode === 'game';

  const showTtPerks = isTikTokRetentionUiVisible();
  const prefH = 294;
  const ttCardH = showTtPerks ? 120 : 0;
  const saveH = inGame ? 118 : 76;
  const progH = 112;
  const footerH = 22;
  const contentH =
    12 + prefH + (showTtPerks ? 10 + ttCardH : 0) + 10 + saveH + 10 + progH + 10 + footerH;

  const frame = drawBottomSheetFrame(ctx, app, app.tr('settings.title'), contentH, {
    icon: 'gear',
  });

  const scrollKey = 'modal:settings';
  const scrollRect = { x: frame.sheetX, y: frame.bodyY, w: frame.sheetW, h: frame.bodyH };
  const totalScrollH = contentH + frame.bottomPad;
  const scrollState = app.scrolls.configure(scrollKey, scrollRect, totalScrollH);

  ctx.save();
  ctx.beginPath();
  ctx.rect(frame.sheetX, frame.bodyY, frame.sheetW, frame.bodyH);
  ctx.clip();

  const bx = frame.bodyX;
  const bw = frame.bodyW;
  const clipMinY = frame.bodyY;
  const clipMaxY = frame.bodyY + frame.bodyH;
  let cy = frame.bodyY + 12 - scrollState.offset;

  // ── Group 1: Preferences ─────────────────────────────────────────────────
  drawShadowCard(ctx, bx, cy, bw, prefH, {
    bg: '#ffffff',
    borderColor: '#e5ded0',
    radius: 13,
    shadowColor: 'rgba(32,26,16,0.04)',
    shadowBlur: 6,
    shadowOffsetY: 2,
  });

  let ry = cy + 12;
  ctx.font = fontSpec(900, 10);
  ctx.fillStyle = '#9a5d0a';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText(app.tr('settings.group_pref').toUpperCase(), bx + 11, ry);
  ry += 20;

  const drawPrefRow = (
    key: string,
    label: string,
    sub: string,
    segW: number,
    items: { key: string; label: string; active: boolean; onTap: () => void }[],
    showDiv: boolean
  ) => {
    if (showDiv) {
      ctx.fillStyle = '#f2ece0';
      ctx.fillRect(bx + 11, ry - 4, bw - 22, 1);
    }
    const textW = bw - 22 - segW - 8;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.font = fontSpec(800, 11.2);
    ctx.fillStyle = UI_COLORS.ink;
    ctx.fillText(truncateText(ctx, label, textW), bx + 11, ry + 2);
    if (sub) {
      ctx.font = fontSpec(600, 9.2);
      ctx.fillStyle = '#64748b';
      ctx.fillText(truncateText(ctx, sub, textW), bx + 11, ry + 17);
    }
    drawSegmentedControl(
      ctx,
      app,
      `set-${key}`,
      bx + bw - 11 - segW,
      ry + (sub ? 3 : 0),
      segW,
      26,
      items,
      clipMinY,
      clipMaxY
    );
    ry += sub ? 40 : 34;
  };

  // Row 1: BGM Toggle
  drawPrefRow(
    'bgm',
    app.lang === 'zh' ? '背景音乐' : app.lang === 'es' ? 'Música BGM' : 'Music (BGM)',
    app.lang === 'zh' ? '大陆氛围配乐' : app.lang === 'es' ? 'Música ambiental' : 'Ambient realm soundtrack',
    108,
    [
      {
        key: 'on',
        label: app.tr('settings.on'),
        active: !set.bgmMuted,
        onTap: () => {
          set.bgmMuted = false;
          app.audio.setBgmMuted(false);
          app.audio.playClick();
          app.persistSettings();
          app.markDirty();
        },
      },
      {
        key: 'off',
        label: app.tr('settings.off'),
        active: set.bgmMuted,
        onTap: () => {
          set.bgmMuted = true;
          app.audio.setBgmMuted(true);
          app.persistSettings();
          app.markDirty();
        },
      },
    ],
    false
  );

  // Row 2: SFX Toggle
  drawPrefRow(
    'sfx',
    app.tr('settings.sfx'),
    app.tr('settings.sfx_sub'),
    108,
    [
      {
        key: 'on',
        label: app.tr('settings.on'),
        active: !set.muted,
        onTap: () => {
          set.muted = false;
          app.audio.setSfxMuted(false);
          app.audio.playClick();
          app.persistSettings();
          app.markDirty();
        },
      },
      {
        key: 'off',
        label: app.tr('settings.off'),
        active: set.muted,
        onTap: () => {
          set.muted = true;
          app.audio.setSfxMuted(true);
          app.persistSettings();
          app.markDirty();
        },
      },
    ],
    true
  );

  // Row 3: Time Speed 1x / 2x
  drawPrefRow(
    'speed',
    app.tr('settings.speed'),
    app.tr('settings.speed_sub'),
    108,
    [
      {
        key: '1x',
        label: '1×',
        active: s.timeScale === 1,
        onTap: () => {
          app.audio.playClick();
          s.timeScale = 1;
          set.timeScale = 1;
          app.persistSettings();
          app.markDirty();
        },
      },
      {
        key: '2x',
        label: '2×',
        active: s.timeScale === 2,
        onTap: () => {
          app.audio.playClick();
          s.timeScale = 2;
          set.timeScale = 2;
          app.persistSettings();
          app.markDirty();
        },
      },
    ],
    true
  );

  // Row 4: Camera Zoom Close / Wide
  drawPrefRow(
    'zoom',
    app.tr('settings.zoom'),
    app.tr('settings.zoom_sub'),
    112,
    [
      {
        key: 'near',
        label: app.tr('settings.zoom_near'),
        active: app.mapCamera.zoom >= 0.9,
        onTap: () => {
          app.audio.playClick();
          app.mapCamera.zoom = 1.0;
          set.mapZoom = 1.0;
          app.persistSettings();
          app.markDirty();
        },
      },
      {
        key: 'far',
        label: app.tr('settings.zoom_far'),
        active: app.mapCamera.zoom < 0.9,
        onTap: () => {
          app.audio.playClick();
          app.mapCamera.zoom = 0.78;
          set.mapZoom = 0.78;
          const b = getViewportPanBounds(app, app.mapCamera.zoom);
          app.mapCamera.panX = Math.max(-b.maxPanX, Math.min(b.maxPanX, app.mapCamera.panX));
          app.mapCamera.panY = Math.max(-b.maxPanY, Math.min(b.maxPanY, app.mapCamera.panY));
          app.persistSettings();
          app.markDirty();
        },
      },
    ],
    true
  );

  // Row 5: 5-Mode Season Selector
  ctx.fillStyle = '#f2ece0';
  ctx.fillRect(bx + 11, ry - 4, bw - 22, 1);
  ctx.font = fontSpec(800, 11.2);
  ctx.fillStyle = UI_COLORS.ink;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText(app.tr('settings.seasons'), bx + 11, ry + 2);
  const seasonItems: {
    key: UserSettings['seasonMode'];
    label: string;
    icon?: VectorIconName;
  }[] = [
    { key: 'auto', label: app.tr('settings.season_auto') },
    { key: 'spring', label: app.tr('season.spring'), icon: 'spring' },
    { key: 'summer', label: app.tr('season.summer'), icon: 'summer' },
    { key: 'autumn', label: app.tr('season.autumn'), icon: 'autumn' },
    { key: 'winter', label: app.tr('season.winter'), icon: 'winter' },
  ];
  drawSegmentedControl(
    ctx,
    app,
    'set-season',
    bx + 11,
    ry + 20,
    bw - 22,
    26,
    seasonItems.map((si) => ({
      key: si.key,
      label: si.label,
      icon: si.icon,
      active: set.seasonMode === si.key,
      onTap: () => {
        app.audio.playClick();
        set.seasonMode = si.key;
        if (si.key === 'spring') app.mapCamera.seasonPhase = 0;
        else if (si.key === 'summer') app.mapCamera.seasonPhase = 1;
        else if (si.key === 'autumn') app.mapCamera.seasonPhase = 2;
        else if (si.key === 'winter') app.mapCamera.seasonPhase = 3;
        app.persistSettings();
        app.markDirty();
      },
    })),
    clipMinY,
    clipMaxY
  );
  ry += 54;

  // Row 6: Language Switcher (EN / 中文 / ES)
  drawPrefRow(
    'lang',
    app.tr('settings.language'),
    '',
    164,
    (
      [
        { key: 'en', label: 'English' },
        { key: 'zh', label: '中文' },
        { key: 'es', label: 'Español' },
      ] as { key: Lang; label: string }[]
    ).map((l) => ({
      key: l.key,
      label: l.label,
      active: app.lang === l.key,
      onTap: () => {
        app.audio.playClick();
        app.setLang(l.key);
      },
    })),
    true
  );

  cy += prefH + 10;

  if (showTtPerks) {
  // ── Group 2: TikTok Minis Shortcuts Card (Add to Desktop + Pin to Sidebar) ──
  drawShadowCard(ctx, bx, cy, bw, ttCardH, {
    bg: '#fffdf7',
    borderColor: '#f3d48b',
    borderWidth: 1.2,
    radius: 13,
    shadowColor: 'rgba(180, 120, 16, 0.08)',
    shadowBlur: 8,
    shadowOffsetY: 2,
  });

  ctx.font = fontSpec(900, 10);
  ctx.fillStyle = '#b45309';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText(`✦ ${app.tr('settings.group_tt').toUpperCase()}`, bx + 11, cy + 10);

  const ttBtnW = 86;
  const ttTextMaxW = bw - 22 - ttBtnW - 8;

  // Shortcut Row 1: Add to Desktop
  const deskDone = Boolean(set.desktopAdded || set.desktopClaimed);
  const dRowY = cy + 30;
  ctx.font = fontSpec(800, 11.2);
  ctx.fillStyle = UI_COLORS.ink;
  ctx.fillText(truncateText(ctx, app.tr('settings.tt_desktop'), ttTextMaxW), bx + 11, dRowY + 1);
  ctx.font = fontSpec(600, 9.2);
  ctx.fillStyle = '#64748b';
  ctx.fillText(truncateText(ctx, app.tr('settings.tt_desktop_sub'), ttTextMaxW), bx + 11, dRowY + 16);

  drawGlossyButton(ctx, bx + bw - 11 - ttBtnW, dRowY + 1, ttBtnW, 28, {
    label: deskDone ? app.tr('settings.tt_desktop_done') : app.tr('settings.tt_desktop_btn'),
    colors: deskDone ? ['#dcfce7', '#bbf7d0'] : ['#f59e0b', '#d97706'],
    textColor: deskDone ? '#15803d' : '#ffffff',
    borderColor: deskDone ? '#86efac' : '#fef08a',
    radius: 8,
    fontSize: 10,
    fontWeight: 900,
    vertical: true,
  });
  if (!deskDone) {
    const hTop = Math.max(clipMinY, dRowY + 1);
    const hBot = Math.min(clipMaxY, dRowY + 29);
    if (hBot > hTop + 2) {
      app.hits.addHit('set-tt-desktop', bx + bw - 11 - ttBtnW, hTop, ttBtnW, hBot - hTop, () => {
        app.audio.playClick();
        set.desktopClicked = true;
        app.persistSettings();
        void addDesktopShortcut(deskDone).then((res) => {
          if (res.ok) {
            set.desktopAdded = true;
            set.desktopClaimed = true;
            set.desktopClicked = true;
            app.persistSettings();
            if (app.screenMode === 'game') {
              app.engine.claimDesktopReward();
              app.saveNow(false);
            } else if (app.savedEnvelope?.state) {
              app.savedEnvelope.state.packsAvailable += 2;
              app.savedEnvelope.state.gold += 250;
              const updated = saveGameState(app.savedEnvelope.state);
              if (updated) app.savedEnvelope = updated;
            } else {
              queuePendingTitleRewards(2, 250);
            }
            reportDesktopMissionGranted();
            app.audio.playQuestClaim();
            modal.feedbackMsg = app.tr('tt.desktop_claimed_toast');
            app.spawnParticles(
              app.viewport.width * 0.5,
              app.viewport.height * 0.5,
              20,
              ['#fde047', '#f59e0b'],
              160
            );
          } else {
            modal.feedbackMsg = res.cancelled
              ? app.tr('tt.desktop_cancel')
              : app.tr('tt.desktop_unsupported');
          }
          app.markDirty();
        });
      });
    }
  }

  // Divider inside TikTok Shortcuts card
  ctx.fillStyle = '#f3ead6';
  ctx.fillRect(bx + 11, cy + 68, bw - 22, 1);

  // Shortcut Row 2: Pin to Sidebar
  const sideDone = isSidebarClaimedToday(set);
  const sideReady = !sideDone && hasReturnedFromSidebar();
  const sRowY = cy + 77;
  ctx.font = fontSpec(800, 11.2);
  ctx.fillStyle = UI_COLORS.ink;
  ctx.fillText(truncateText(ctx, app.tr('settings.tt_sidebar'), ttTextMaxW), bx + 11, sRowY + 1);
  ctx.font = fontSpec(600, 9.2);
  ctx.fillStyle = '#64748b';
  ctx.fillText(truncateText(ctx, app.tr('settings.tt_sidebar_sub'), ttTextMaxW), bx + 11, sRowY + 16);

  const sideBtnLabel = sideDone
    ? app.tr('settings.tt_sidebar_done')
    : sideReady
    ? app.tr('settings.tt_sidebar_claim')
    : app.tr('settings.tt_sidebar_btn');
  drawGlossyButton(ctx, bx + bw - 11 - ttBtnW, sRowY + 1, ttBtnW, 28, {
    label: sideBtnLabel,
    colors: sideDone
      ? ['#dcfce7', '#bbf7d0']
      : sideReady
      ? ['#22c55e', '#15803d']
      : ['#f59e0b', '#d97706'],
    textColor: sideDone ? '#15803d' : '#ffffff',
    borderColor: sideDone ? '#86efac' : sideReady ? '#bbf7d0' : '#fef08a',
    radius: 8,
    fontSize: 10,
    fontWeight: 900,
    vertical: true,
  });
  if (!sideDone) {
    const hTop = Math.max(clipMinY, sRowY + 1);
    const hBot = Math.min(clipMaxY, sRowY + 29);
    if (hBot > hTop + 2) {
      app.hits.addHit('set-tt-sidebar', bx + bw - 11 - ttBtnW, hTop, ttBtnW, hBot - hTop, () => {
        app.audio.playClick();
        if (sideReady) {
          grantSidebarPerkReward(app, (msg) => {
            modal.feedbackMsg = msg;
          });
        } else {
          app.openModal({
            kind: 'ttRetention',
            retentionKind: 'sidebar',
          });
          app.markDirty();
        }
      });
    }
  }

  cy += ttCardH + 10;
  }

  // ── Group 3: Save Data ───────────────────────────────────────────────────
  drawShadowCard(ctx, bx, cy, bw, saveH, {
    bg: '#ffffff',
    borderColor: '#e5ded0',
    radius: 13,
    shadowColor: 'rgba(32,26,16,0.04)',
    shadowBlur: 6,
    shadowOffsetY: 2,
  });

  const platName = getPlatformDisplayName(app.lang);
  ctx.font = fontSpec(900, 10);
  ctx.fillStyle = '#9a5d0a';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText(
    truncateText(ctx, app.tr('settings.group_save', { platform: platName }).toUpperCase(), bw - 22),
    bx + 11,
    cy + 10
  );

  const savedAt = app.savedEnvelope?.savedAt ?? Date.now();
  const d = new Date(savedAt);
  const timeStr = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}:${String(d.getSeconds()).padStart(2, '0')}`;

  const saveBtnW = 82;
  ctx.font = fontSpec(800, 11.2);
  ctx.fillStyle = UI_COLORS.ink;
  ctx.fillText(app.tr('settings.autosave'), bx + 11, cy + 30);
  ctx.font = fontSpec(600, 9.2);
  ctx.fillStyle = modal.feedbackMsg ? '#15803d' : '#64748b';
  ctx.fillText(
    truncateText(
      ctx,
      modal.feedbackMsg || app.tr('settings.last_saved', { time: timeStr }),
      bw - 22 - saveBtnW - 8
    ),
    bx + 11,
    cy + 45
  );

  drawGlossyButton(ctx, bx + bw - 11 - saveBtnW, cy + 32, saveBtnW, 28, {
    label: app.tr('settings.save_now'),
    colors: ['#1ea34e', '#15803d'],
    textColor: '#ffffff',
    radius: 8,
    fontSize: 10.2,
    fontWeight: 800,
    disabled: !inGame,
    vertical: true,
  });
  if (inGame) {
    const hTop = Math.max(clipMinY, cy + 32);
    const hBot = Math.min(clipMaxY, cy + 60);
    if (hBot > hTop + 2) {
      app.hits.addHit('set-save-now', bx + bw - 11 - saveBtnW, hTop, saveBtnW, hBot - hTop, () => {
        app.audio.playQuestClaim();
        app.saveNow(false);
        const nowD = new Date();
        const ts = `${String(nowD.getHours()).padStart(2, '0')}:${String(nowD.getMinutes()).padStart(2, '0')}:${String(nowD.getSeconds()).padStart(2, '0')}`;
        modal.feedbackMsg = app.tr('settings.saved_at', { time: ts });
        app.markDirty();
      });
    }
  }

  if (inGame) {
    ctx.fillStyle = '#f2ece0';
    ctx.fillRect(bx + 11, cy + 68, bw - 22, 1);
    const halfBtnW = (bw - 22 - 8) * 0.5;
    const codeY = cy + 77;
    drawGlossyButton(ctx, bx + 11, codeY, halfBtnW, 28, {
      label: app.tr('settings.export_code'),
      colors: ['#334155', '#18202f'],
      textColor: '#ffffff',
      radius: 8,
      fontSize: 10.2,
      fontWeight: 800,
      vertical: true,
    });
    drawGlossyButton(ctx, bx + 11 + halfBtnW + 8, codeY, halfBtnW, 28, {
      label: app.tr('settings.import_code'),
      colors: ['#df9323', '#b86c0e'],
      textColor: '#ffffff',
      radius: 8,
      fontSize: 10.2,
      fontWeight: 800,
      vertical: true,
    });

    const hTop = Math.max(clipMinY, codeY);
    const hBot = Math.min(clipMaxY, codeY + 28);
    if (hBot > hTop + 2) {
      app.hits.addHit('set-export', bx + 11, hTop, halfBtnW, hBot - hTop, () => {
        app.audio.playClick();
        const code = exportSaveCode(app.state);
        const g = globalThis as unknown as {
          tt?: { setClipboardData?: (o: { data: string }) => void };
          navigator?: { clipboard?: { writeText?: (s: string) => Promise<void> } };
        };
        try {
          if (isTikTokNative() && g.tt?.setClipboardData) {
            g.tt.setClipboardData({ data: code });
          } else {
            g.navigator?.clipboard?.writeText?.(code).catch(() => {});
          }
        } catch {
          // ignore clipboard errors
        }
        modal.feedbackMsg = app.tr('settings.code_copied');
        app.showToast(app.tr('settings.code_copied'), 'rgba(74, 222, 128, 0.85)');
        app.markDirty();
      });

      app.hits.addHit('set-import', bx + 11 + halfBtnW + 8, hTop, halfBtnW, hBot - hTop, () => {
        app.audio.playClick();
        const applyCode = (raw: string | null) => {
          if (!raw) return;
          const imported = importSaveCode(raw, createInitialState());
          if (imported) {
            app.audio.playEraUp();
            app.engine.state = imported;
            app.state = imported;
            app.state.lang = app.lang;
            app.engine.recomputeDerived();
            if (app.state.rivalBoard.length === 0) {
              app.state.rivalBoard = generateRivalBoard(app.state.ageIndex, app.engine.getArmyPower());
            }
            app.savedEnvelope = loadGameEnvelope(createInitialState());
            app.closeModal();
            app.showToast(app.tr('settings.code_imported'), 'rgba(74, 222, 128, 0.85)');
          } else {
            modal.feedbackMsg = app.tr('settings.code_invalid');
            app.markDirty();
          }
        };

        const g = globalThis as unknown as {
          tt?: { getClipboardData?: (o: { success?: (r: { data?: string }) => void }) => void };
          window?: { prompt?: (msg: string) => string | null };
        };
        if (isTikTokNative() && g.tt?.getClipboardData) {
          g.tt.getClipboardData({ success: (res) => applyCode(res?.data ?? null) });
        } else if (g.window?.prompt) {
          applyCode(g.window.prompt(app.tr('settings.code_placeholder')));
        }
      });
    }
  }

  cy += saveH + 10;

  // ── Group 4: Guide & Progress ────────────────────────────────────────────
  drawShadowCard(ctx, bx, cy, bw, progH, {
    bg: '#ffffff',
    borderColor: '#e5ded0',
    radius: 13,
    shadowColor: 'rgba(32,26,16,0.04)',
    shadowBlur: 6,
    shadowOffsetY: 2,
  });

  ctx.font = fontSpec(900, 10);
  ctx.fillStyle = '#9a5d0a';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText(app.tr('settings.group_progress').toUpperCase(), bx + 11, cy + 10);

  const halfW = (bw - 22 - 8) * 0.5;
  const row1Y = cy + 30;
  drawGlossyButton(ctx, bx + 11, row1Y, halfW, 30, {
    label: app.tr('settings.replay_tut'),
    colors: ['#df9323', '#b86c0e'],
    textColor: '#ffffff',
    radius: 8,
    fontSize: 10.5,
    fontWeight: 800,
    disabled: !inGame,
    vertical: true,
  });
  drawGlossyButton(ctx, bx + 11 + halfW + 8, row1Y, halfW, 30, {
    label: app.tr('settings.go_title'),
    colors: ['#334155', '#18202f'],
    textColor: '#ffffff',
    radius: 8,
    fontSize: 10.5,
    fontWeight: 800,
    disabled: !inGame,
    vertical: true,
  });

  if (inGame) {
    const hTop = Math.max(clipMinY, row1Y);
    const hBot = Math.min(clipMaxY, row1Y + 30);
    if (hBot > hTop + 2) {
      app.hits.addHit('set-replay-tut', bx + 11, hTop, halfW, hBot - hTop, () => {
        app.audio.playClick();
        app.closeModal();
        app.closePackModal();
        app.openTab('realm');
        set.cardInspectTutDone = false;
        app.persistSettings();
        app.tutorial.cardInspectUid = null;
        app.tutorial.step = 0;
        app.markDirty();
      });
      app.hits.addHit('set-go-title', bx + 11 + halfW + 8, hTop, halfW, hBot - hTop, () => {
        app.audio.playClick();
        app.saveNow(false);
        app.closeModal();
        app.screenMode = 'title';
        app.audio.switchBgm('title');
        app.markDirty();
      });
    }
  }

  const resetY = cy + 68;
  drawGlossyButton(ctx, bx + 11, resetY, bw - 22, 32, {
    label: modal.confirmResetArmed
      ? app.tr('settings.reset_confirm')
      : app.tr('settings.reset_save'),
    colors: ['#dc2626', '#b91c1c'],
    textColor: '#ffffff',
    radius: 9,
    fontSize: 10.8,
    fontWeight: 900,
    vertical: true,
  });

  const rhTop = Math.max(clipMinY, resetY);
  const rhBot = Math.min(clipMaxY, resetY + 32);
  if (rhBot > rhTop + 2) {
    app.hits.addHit('set-reset-save', bx + 11, rhTop, bw - 22, rhBot - rhTop, () => {
      if (!modal.confirmResetArmed) {
        app.audio.playClick();
        modal.confirmResetArmed = true;
        app.markDirty();
        return;
      }
      app.audio.playBuild();
      clearSavedGame();
      app.savedEnvelope = null;
      set.tutorialDone = false;
      set.cardInspectTutDone = false;
      set.firstSpiritGuideShown = false;
      app.persistSettings();
      app.tutorial.cardInspectUid = null;
      app.closeModal();
      app.startGame(true);
      app.tutorial.step = 0;
      app.saveNow(false);
    });
  }

  cy += progH + 10;

  // Quiet subtle version footer strictly inside Settings (never on Title Screen!)
  ctx.font = fontSpec(600, 10);
  ctx.fillStyle = '#94a3b8';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(app.tr('settings.version_footer'), bx + bw * 0.5, cy + footerH * 0.5);

  app.scrolls.drawScrollbar(ctx, scrollKey);
  ctx.restore();
}

// ============================================================================
// 2. SETTLEMENT EXPANSION & WORLD WONDERS BOTTOM SHEET
// ============================================================================

function renderSettlementModal(
  ctx: CanvasRenderingContext2D,
  app: NativeAppContext,
  settlementId: SettlementId
): void {
  drawBackdrop(ctx, app, 'settlement-backdrop', true);
  const s = app.state;
  const meta = SETTLEMENT_META[settlementId];
  const seat = COUNCIL_SEATS.find((x) => x.settlement === settlementId) ?? COUNCIL_SEATS[0];
  const seated = app.engine.getCouncilCard(seat.id);
  const wonder = WONDERS.find((w) => w.settlement === settlementId) ?? WONDERS[0];
  const wonderBuilt = s.builtWonderIds.includes(wonder.id);
  const wCost = app.engine.getWonderEffectiveCost(wonder);
  const canBuildWonder =
    !wonderBuilt &&
    s.ageIndex >= wonder.unlockAge &&
    s.gold >= wCost.goldCost &&
    s.science >= wCost.sciCost;
  const upLv = app.engine.getSettlementUpgradeLevel(settlementId);
  const upCost = app.engine.getSettlementUpgradeCost(settlementId);
  const canExpand = upLv < 10 && s.gold >= upCost;

  const heroRowH = 92;
  const adjH = 34;
  const focusH = 74;
  const projH = 76;
  const expH = 58;
  const wonderH = 82;
  const seatedCardH = seated ? 208 : 44;
  const contentH =
    12 +
    heroRowH +
    8 +
    adjH +
    8 +
    focusH +
    8 +
    projH +
    8 +
    expH +
    8 +
    wonderH +
    12 +
    20 +
    seatedCardH +
    12 +
    38;

  const frame = drawBottomSheetFrame(ctx, app, `${app.t(meta.name)} · Lv.${upLv}`, contentH);

  const scrollKey = 'modal:settlement';
  const scrollRect = { x: frame.sheetX, y: frame.bodyY, w: frame.sheetW, h: frame.bodyH };
  const bx = frame.bodyX;
  const bw = frame.bodyW;
  const clipMinY = frame.bodyY;
  const clipMaxY = frame.bodyY + frame.bodyH;
  const scrollState = app.scrolls.configure(scrollKey, scrollRect, contentH + frame.bottomPad);

  ctx.save();
  ctx.beginPath();
  ctx.rect(frame.sheetX, frame.bodyY, frame.sheetW, frame.bodyH);
  ctx.clip();

  let cy = frame.bodyY + 12 - scrollState.offset;

  // 3D City Sprite Showcase + Description
  drawShadowCard(ctx, bx, cy, bw, heroRowH, {
    bg: '#ffffff',
    borderColor: UI_COLORS.cardBorder,
    radius: 13,
    shadowBlur: 6,
  });
  const spriteBox = 74;
  fillRoundRect(ctx, bx + 9, cy + 9, spriteBox, spriteBox, 10, '#eef5e8');
  const citySprite = getSettlementSprite(app, settlementId);
  if (isDrawableImage(citySprite)) {
    const sw = citySprite.naturalWidth || citySprite.width || 128;
    const sh = citySprite.naturalHeight || citySprite.height || 128;
    const sc = Math.min((spriteBox - 8) / sw, (spriteBox - 8) / sh);
    const dw = sw * sc;
    const dh = sh * sc;
    ctx.drawImage(
      citySprite,
      bx + 9 + (spriteBox - dw) * 0.5,
      cy + 9 + (spriteBox - dh) * 0.5,
      dw,
      dh
    );
  }
  const infoX = bx + 9 + spriteBox + 10;
  const infoW = bx + bw - 10 - infoX;
  ctx.font = fontSpec(900, 12.5);
  ctx.fillStyle = UI_COLORS.ink;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText(truncateText(ctx, `${app.t(meta.name)} · Lv.${upLv}`, infoW), infoX, cy + 12);
  drawWrappedText(ctx, app.t(meta.desc), infoX, cy + 31, infoW, 14, {
    color: '#475569',
    font: fontSpec(600, 10.2),
    maxLines: 3,
  });
  cy += heroRowH + 8;

  // Adjacency Bonus Pill Card
  drawShadowCard(ctx, bx, cy, bw, adjH, {
    bg: '#f0fdf4',
    borderColor: '#86efac',
    radius: 11,
    shadowBlur: 0,
  });
  ctx.font = fontSpec(900, 10);
  ctx.fillStyle = '#15803d';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(truncateText(ctx, `✦ ${app.t(meta.adjacency)}`, bw - 20), bx + 10, cy + adjH * 0.5);
  cy += adjH + 8;

  // Civ V City Production Focus Selector (6 specialized governance stances!)
  {
    const curFocus = app.engine.getCityFocus(settlementId);
    const fMeta = CITY_FOCUS_META[curFocus];
    drawShadowCard(ctx, bx, cy, bw, focusH, {
      bg: '#ffffff',
      borderColor: '#dfd7c7',
      borderWidth: 1.2,
      radius: 12,
      shadowBlur: 5,
    });
    ctx.font = fontSpec(900, 9.6);
    ctx.fillStyle = '#9a5d0a';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    const focusTitle =
      app.lang === 'zh' ? '城邦生产焦点' : app.lang === 'es' ? 'ENFOQUE DE CIUDAD' : 'CITY PRODUCTION FOCUS';
    ctx.fillText(focusTitle, bx + 10, cy + 8);

    ctx.font = fontSpec(700, 9.0);
    ctx.fillStyle = fMeta.color;
    ctx.textAlign = 'right';
    ctx.fillText(truncateText(ctx, app.t(fMeta.desc), bw - 120), bx + bw - 10, cy + 8.5);

    const focusOrder: CityFocusId[] = ['balanced', 'growth', 'gold', 'science', 'culture', 'military'];
    const pillGap = 4;
    const pillW = (bw - 20 - pillGap * (focusOrder.length - 1)) / focusOrder.length;
    const pillY = cy + 28;
    const pillH = 36;
    focusOrder.forEach((fid, idx) => {
      const fx = bx + 10 + idx * (pillW + pillGap);
      const item = CITY_FOCUS_META[fid];
      const active = curFocus === fid;
      fillRoundRect(ctx, fx, pillY, pillW, pillH, 8, active ? item.color : '#f1f5f9');
      strokeRoundRect(ctx, fx, pillY, pillW, pillH, 8, active ? '#fef08a' : '#cbd5e1', active ? 1.4 : 1);
      ctx.font = fontSpec(900, 9.4);
      ctx.fillStyle = active ? '#ffffff' : '#334155';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(truncateText(ctx, app.t(item.short), pillW - 4), fx + pillW * 0.5, pillY + pillH * 0.5 + 0.5);

      const hTop = Math.max(clipMinY, pillY);
      const hBot = Math.min(clipMaxY, pillY + pillH);
      if (hBot > hTop + 2) {
        app.hits.addHit(`st-focus-${fid}`, fx, hTop, pillW, hBot - hTop, () => {
          if (app.engine.setCityFocus(settlementId, fid)) {
            app.audio.playClick();
            app.showToast(`${app.t(meta.name)} · ${app.t(item.name)}`, 'rgba(15, 23, 42, 0.9)', 1.5);
            app.saveNow(false);
            app.markDirty();
          }
        });
      }
    });
  }
  cy += focusH + 8;

  // Civ V Empire City Projects (Festival / Royal Symposium / Imperial Levy)
  {
    drawShadowCard(ctx, bx, cy, bw, projH, {
      bg: '#faf8f2',
      borderColor: '#dfd7c7',
      borderWidth: 1.2,
      radius: 12,
      shadowBlur: 5,
    });
    ctx.font = fontSpec(900, 9.6);
    ctx.fillStyle = '#7c3aed';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    const projTitle =
      app.lang === 'zh'
        ? '专项工程 · 即时战略指令'
        : app.lang === 'es'
        ? 'PROYECTOS DE CIUDAD'
        : 'CITY PROJECTS';
    ctx.fillText(projTitle, bx + 10, cy + 8);

    const pGap = 6;
    const pW = (bw - 20 - pGap * 2) / 3;
    const pY = cy + 25;
    const pH = 42;
    CITY_PROJECTS.forEach((proj, idx) => {
      const px = bx + 10 + idx * (pW + pGap);
      const cost = app.engine.getCityProjectCost(proj.id);
      const cd = Math.ceil(s.cityProjectCdSec?.[proj.id] ?? 0);
      const ready = cd <= 0 && s.gold >= cost;

      drawLinearPill(
        ctx,
        px,
        pY,
        pW,
        pH,
        ready ? [proj.color, '#1e1b4b'] : ['#e2e8f0', '#cbd5e1'],
        {
          radius: 8,
          borderColor: ready ? '#fef08a' : '#cbd5e1',
          borderWidth: ready ? 1.2 : 1,
          vertical: true,
        }
      );

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = fontSpec(900, 9.2);
      ctx.fillStyle = ready ? '#ffffff' : '#64748b';
      ctx.fillText(truncateText(ctx, app.t(proj.name), pW - 8), px + pW * 0.5, pY + 14);

      ctx.font = fontSpec(800, 8.6);
      ctx.fillStyle = ready ? '#fef08a' : '#475569';
      ctx.fillText(cd > 0 ? `${cd}s` : `${fmtCompact(cost)}G`, px + pW * 0.5, pY + 30);

      if (ready) {
        const hTop = Math.max(clipMinY, pY);
        const hBot = Math.min(clipMaxY, pY + pH);
        if (hBot > hTop + 2) {
          app.hits.addHit(`st-proj-${proj.id}`, px, hTop, pW, hBot - hTop, () => {
            if (app.engine.runCityProject(proj.id, settlementId)) {
              app.audio.playQuestClaim();
              app.spawnParticles(px + pW * 0.5, pY + 14, 18, ['#fde047', proj.color, '#ffffff'], 130);
              app.saveNow(false);
              app.markDirty();
            }
          });
        }
      }
    });
  }
  cy += projH + 8;

  // City Expansion Card
  drawLinearPill(ctx, bx, cy, bw, expH, ['#fffbeb', '#fef3c7'], {
    radius: 13,
    borderColor: '#f59e0b',
    borderWidth: 1.4,
  });
  const expBtnW = 76;
  const expTextW = bw - 20 - expBtnW - 8;
  ctx.font = fontSpec(900, 11);
  ctx.fillStyle = '#b45309';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText(
    truncateText(
      ctx,
      app.tr('settlement.expand_title', {
        cur: upLv,
        arrow: upLv < 10 ? ` → Lv.${upLv + 1}` : '',
      }),
      expTextW
    ),
    bx + 10,
    cy + 12
  );
  ctx.font = fontSpec(600, 9.5);
  ctx.fillStyle = '#475569';
  ctx.fillText(truncateText(ctx, app.tr('settlement.expand_sub'), expTextW), bx + 10, cy + 30);

  drawGlossyButton(ctx, bx + bw - 10 - expBtnW, cy + 14, expBtnW, 30, {
    label: upLv >= 10 ? 'MAX' : `${fmtCompact(upCost)}G`,
    colors: canExpand ? ['#df9323', '#b86c0e'] : ['#e2e8f0', '#cbd5e1'],
    textColor: canExpand ? '#ffffff' : '#94a3b8',
    radius: 8,
    fontSize: 10.5,
    fontWeight: 900,
    disabled: !canExpand,
    vertical: true,
  });
  if (canExpand) {
    const hTop = Math.max(clipMinY, cy + 14);
    const hBot = Math.min(clipMaxY, cy + 44);
    if (hBot > hTop + 2) {
      app.hits.addHit('st-expand-btn', bx + bw - 10 - expBtnW, hTop, expBtnW, hBot - hTop, () => {
        const before = app.engine.getArmyPower();
        if (app.engine.upgradeSettlement(settlementId)) {
          app.audio.playBuild();
          const newLv = app.engine.getSettlementUpgradeLevel(settlementId);
          focusSettlementOnMap(app, settlementId, {
            en: `${meta.name.en} Lv.${newLv}!`,
            zh: `${meta.name.zh} 扩建至 Lv.${newLv}！`,
            es: `¡${i18nT(meta.name, 'es')} Nv.${newLv}!`,
          });
          const diff = app.engine.getArmyPower() - before;
          if (diff > 0) app.showPowerSurge(diff);
          app.saveNow(false);
        }
      });
    }
  }
  cy += expH + 8;

  // World Wonder Card
  drawShadowCard(ctx, bx, cy, bw, wonderH, {
    bg: wonderBuilt ? '#fffbeb' : '#ffffff',
    borderColor: wonderBuilt ? '#f59e0b' : '#e2d8c5',
    borderWidth: 1.4,
    radius: 13,
    shadowBlur: 6,
  });
  const wBtnW = 76;
  const wTextW = bw - 20 - wBtnW - 8;
  ctx.font = fontSpec(900, 9.5);
  ctx.fillStyle = '#b45309';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText(`★ ${app.tr('settlement.wonder_kicker')}`, bx + 10, cy + 10);
  ctx.font = fontSpec(900, 12);
  ctx.fillStyle = UI_COLORS.ink;
  ctx.fillText(truncateText(ctx, app.t(wonder.name), wTextW), bx + 10, cy + 25);
  ctx.font = fontSpec(600, 9.5);
  ctx.fillStyle = '#475569';
  ctx.fillText(truncateText(ctx, app.t(wonder.desc), wTextW), bx + 10, cy + 43);
  if (!wonderBuilt) {
    ctx.font = fontSpec(700, 9);
    ctx.fillStyle = '#64748b';
    ctx.fillText(`${fmtCompact(wCost.goldCost)}G · ${fmtCompact(wCost.sciCost)}S`, bx + 10, cy + 60);
  }
  drawGlossyButton(ctx, bx + bw - 10 - wBtnW, cy + (wonderH - 30) * 0.5, wBtnW, 30, {
    label: wonderBuilt ? app.tr('settlement.wonder_built') : app.tr('settlement.wonder_build'),
    colors: wonderBuilt
      ? ['#22c55e', '#15803d']
      : canBuildWonder
      ? ['#df9323', '#b86c0e']
      : ['#e2e8f0', '#cbd5e1'],
    textColor: wonderBuilt || canBuildWonder ? '#ffffff' : '#94a3b8',
    radius: 8,
    fontSize: 10.2,
    fontWeight: 900,
    disabled: !canBuildWonder && !wonderBuilt,
    vertical: true,
  });
  if (canBuildWonder) {
    const hTop = Math.max(clipMinY, cy + 20);
    const hBot = Math.min(clipMaxY, cy + wonderH - 20);
    if (hBot > hTop + 2) {
      app.hits.addHit('st-wonder-btn', bx + bw - 10 - wBtnW, hTop, wBtnW, hBot - hTop, () => {
        if (app.engine.buildWonder(wonder.id)) {
          app.audio.playEraUp();
          focusSettlementOnMap(app, settlementId, wonder.name);
          app.saveNow(false);
        }
      });
    }
  }
  cy += wonderH + 12;

  // Assigned Official Section
  ctx.font = fontSpec(800, 10.8);
  ctx.fillStyle = '#9a5d0a';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText(
    `${app.t(seat.name)} · ${app.t(STAT_META[seat.stat].label)} ${app.engine.getSeatScore(seat.id)}`,
    bx,
    cy
  );
  cy += 20;

  if (seated) {
    const miniW = 148;
    const miniH = 204;
    const mx = bx + (bw - miniW) * 0.5;
    drawTcgCard(ctx, seated, mx, cy, miniW, miniH, {
      lang: app.lang,
      compact: true,
      showGlow: true,
      getHeadshot: (c) => app.getPortraitCanvas(c, 'headshot'),
    });
    const hTop = Math.max(clipMinY, cy);
    const hBot = Math.min(clipMaxY, cy + miniH);
    if (hBot > hTop + 4) {
      app.hits.addHit('st-seated-card', mx, hTop, miniW, hBot - hTop, () => {
        app.audio.playClick();
        app.openDossier(seated.uid);
      });
    }
    cy += seatedCardH;
  } else {
    drawShadowCard(ctx, bx, cy, bw, 44, {
      bg: '#ffffff',
      borderColor: UI_COLORS.cardBorder,
      radius: 11,
      shadowBlur: 4,
    });
    drawWrappedText(ctx, app.tr('settlement.seat_vacant'), bx + 10, cy + 12, bw - 20, 14, {
      color: '#64748b',
      font: fontSpec(600, 10.5),
      maxLines: 2,
    });
    cy += seatedCardH;
  }

  cy += 12;
  const footW = (bw - 8) * 0.5;
  drawGlossyButton(ctx, bx, cy, footW, 38, {
    label: app.tr('settlement.assign_seat'),
    colors: ['#df9323', '#b86c0e'],
    textColor: '#ffffff',
    radius: 10,
    fontSize: 11.5,
    fontWeight: 900,
    vertical: true,
  });
  drawGlossyButton(ctx, bx + footW + 8, cy, footW, 38, {
    label: app.tr('settlement.tech_tree'),
    colors: ['#334155', '#18202f'],
    textColor: '#ffffff',
    radius: 10,
    fontSize: 11.5,
    fontWeight: 900,
    vertical: true,
  });

  const fhTop = Math.max(clipMinY, cy);
  const fhBot = Math.min(clipMaxY, cy + 38);
  if (fhBot > fhTop + 2) {
    app.hits.addHit('st-assign-seat', bx, fhTop, footW, fhBot - fhTop, () => {
      app.audio.playClick();
      app.openModal({ kind: 'seatPicker', seatId: seat.id });
    });
    app.hits.addHit('st-open-tech', bx + footW + 8, fhTop, footW, fhBot - fhTop, () => {
      app.audio.playTabSwitch();
      app.closeModal();
      app.openTab('tech');
    });
  }

  if (frame.needsScroll) {
    app.scrolls.drawScrollbar(ctx, scrollKey);
  }
  ctx.restore();
}

// ============================================================================
// 3. COUNCIL SEAT PICKER BOTTOM SHEET
// ============================================================================

function renderSeatPickerModal(
  ctx: CanvasRenderingContext2D,
  app: NativeAppContext,
  seatId: CouncilSeatId
): void {
  drawBackdrop(ctx, app, 'seatpicker-backdrop', true);
  const seat = COUNCIL_SEATS.find((x) => x.id === seatId) ?? COUNCIL_SEATS[0];
  const title = app.tr('council.pick_seat_title', {
    seat: app.t(seat.name),
    stat: app.t(STAT_META[seat.stat].label),
  });

  const sorted = [...app.state.livingRoster].sort(
    (a, b) => b.stats[seat.stat] - a.stats[seat.stat]
  );

  const bwPre = app.viewport.width - 28;
  const gap = 8;
  const cardW = (bwPre - gap) * 0.5;
  const cardH = Math.round(cardW * 1.56);
  const rows = Math.max(1, Math.ceil(sorted.length / 2));
  const contentH = 12 + rows * (cardH + gap);

  const frame = drawBottomSheetFrame(ctx, app, title, contentH);
  const bx = frame.bodyX;
  const clipMinY = frame.bodyY;
  const clipMaxY = frame.bodyY + frame.bodyH;

  const scrollKey = 'modal:seatPicker';
  const scrollState = app.scrolls.configure(
    scrollKey,
    { x: frame.sheetX, y: frame.bodyY, w: frame.sheetW, h: frame.bodyH },
    contentH + frame.bottomPad
  );

  ctx.save();
  ctx.beginPath();
  ctx.rect(frame.sheetX, frame.bodyY, frame.sheetW, frame.bodyH);
  ctx.clip();

  const startY = frame.bodyY + 12 - scrollState.offset;
  sorted.forEach((card, idx) => {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    const cx = bx + col * (cardW + gap);
    const cy = startY + row * (cardH + gap);

    if (cy + cardH >= clipMinY - 20 && cy <= clipMaxY + 20) {
      drawTcgCard(ctx, card, cx, cy, cardW, cardH, {
        lang: app.lang,
        compact: true,
        showGlow: true,
        extraFooterHeight: 34,
        getHeadshot: (c) => app.getPortraitCanvas(c, 'headshot'),
      });

      const cHitTop = Math.max(clipMinY, cy);
      const cHitBot = Math.min(clipMaxY, cy + cardH);
      if (cHitBot > cHitTop + 4) {
        app.hits.addHit(`pick-dossier-${card.uid}`, cx, cHitTop, cardW, cHitBot - cHitTop, () => {
          app.audio.playClick();
          app.openDossier(card.uid);
        });
      }

      const btnY = cy + cardH - 32;
      const btnH = 26;
      drawGlossyButton(ctx, cx + 6, btnY, cardW - 12, btnH, {
        label: app.tr('council.seat_btn'),
        colors: ['#df9323', '#b86c0e'],
        textColor: '#ffffff',
        radius: 7,
        fontSize: 10.5,
        fontWeight: 900,
        vertical: true,
      });
      const bHitTop = Math.max(clipMinY, btnY);
      const bHitBot = Math.min(clipMaxY, btnY + btnH);
      if (bHitBot > bHitTop + 2) {
        app.hits.addHit(`pick-seat-${card.uid}`, cx + 6, bHitTop, cardW - 12, bHitBot - bHitTop, () => {
          const before = app.engine.getArmyPower();
          app.engine.assignCouncil(seatId, card.uid);
          app.audio.playTrainUp();
          const diff = app.engine.getArmyPower() - before;
          if (diff > 0) app.showPowerSurge(diff);
          app.closeModal();
          app.saveNow(false);
        });
      }
    }
  });

  if (frame.needsScroll) {
    app.scrolls.drawScrollbar(ctx, scrollKey);
  }
  ctx.restore();
}

// ============================================================================
// 4. CIV V SOCIAL POLICY TREES + 3-SLOT GOVERNMENT POLICIES BOTTOM SHEET
// ============================================================================

function renderPolicyModal(
  ctx: CanvasRenderingContext2D,
  app: NativeAppContext,
  modal: Extract<NonNullable<NativeAppContext['activeModal']>, { kind: 'policy' }>
): void {
  drawBackdrop(ctx, app, 'policy-backdrop', true);

  const s = app.state;
  const subTab: 'trees' | 'cards' = modal.subTab ?? 'trees';
  const rates = app.engine.getRates();
  const nextCost = app.engine.getNextCivPolicyCost();
  const adoptedManual = s.unlockedCivPolicyIds.filter(
    (id) => !CIV_POLICY_NODES.find((n) => n.id === id)?.isFinisher
  ).length;

  const segH = 32;
  const slotMeta: { id: PolicySlotType; titleKey: string; color: string }[] = [
    { id: 'military', titleKey: 'policy.slot_military', color: '#dc2626' },
    { id: 'economic', titleKey: 'policy.slot_economic', color: '#ca8a04' },
    { id: 'science', titleKey: 'policy.slot_science', color: '#2563eb' },
  ];

  let contentH = 12 + segH + 10;
  if (subTab === 'trees') {
    const bannerH = 58;
    const nodeH = 48;
    // 4 branches × (header 34 + 5 nodes × (48 + 5) + 12)
    contentH += bannerH + 10 + CIV_POLICY_BRANCHES.length * (36 + 5 * (nodeH + 5) + 14) + 16;
  } else {
    const cardH = 54;
    for (const sl of slotMeta) {
      const cards = POLICY_CARDS.filter((p) => p.slot === sl.id);
      contentH += 20 + cards.length * (cardH + 6) + 8;
    }
  }

  const modalTitle =
    app.lang === 'zh'
      ? '✦ 文明社会政策与政体'
      : app.lang === 'es'
      ? '✦ POLÍTICAS SOCIALES Y GOBIERNO'
      : '✦ SOCIAL POLICIES & GOVERNMENT';
  const frame = drawBottomSheetFrame(ctx, app, modalTitle, contentH);
  const bx = frame.bodyX;
  const bw = frame.bodyW;
  const clipMinY = frame.bodyY;
  const clipMaxY = frame.bodyY + frame.bodyH;

  const scrollKey = `modal:policy:${subTab}`;
  const scrollState = app.scrolls.configure(
    scrollKey,
    { x: frame.sheetX, y: frame.bodyY, w: frame.sheetW, h: frame.bodyH },
    contentH + frame.bottomPad
  );

  ctx.save();
  ctx.beginPath();
  ctx.rect(frame.sheetX, frame.bodyY, frame.sheetW, frame.bodyH);
  ctx.clip();

  let cy = frame.bodyY + 12 - scrollState.offset;

  // Top 2-Tab Segmented Switch: Social Policy Trees (Civ V) | Gov Cards (3-Slot)
  drawSegmentedControl(
    ctx,
    app,
    'pol-subtab',
    bx,
    cy,
    bw,
    segH,
    [
      {
        key: 'trees',
        label:
          app.lang === 'zh'
            ? `社会政策树 (${adoptedManual}/16)`
            : app.lang === 'es'
            ? `Árboles (${adoptedManual}/16)`
            : `Policy Trees (${adoptedManual}/16)`,
        active: subTab === 'trees',
        onTap: () => {
          app.audio.playClick();
          modal.subTab = 'trees';
          app.markDirty();
        },
      },
      {
        key: 'cards',
        label:
          app.lang === 'zh'
            ? '政体三槽插卡'
            : app.lang === 'es'
            ? 'Cartas de Gobierno'
            : 'Gov. Cards (3)',
        active: subTab === 'cards',
        onTap: () => {
          app.audio.playClick();
          modal.subTab = 'cards';
          app.markDirty();
        },
      },
    ],
    clipMinY,
    clipMaxY
  );
  cy += segH + 10;

  if (subTab === 'trees') {
    // Culture Treasury & Next Policy Cost Banner
    const bannerH = 58;
    const canAdoptAny = s.culture >= nextCost;
    drawLinearPill(ctx, bx, cy, bw, bannerH, ['#2e1065', '#1e1b4b'], {
      radius: 13,
      borderColor: canAdoptAny ? '#fde047' : '#a855f7',
      borderWidth: 1.5,
      shadowColor: 'rgba(88, 28, 135, 0.25)',
      shadowBlur: 10,
      shadowOffsetY: 3,
    });

    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.font = fontSpec(900, 11.5);
    ctx.fillStyle = '#e9d5ff';
    const culLabel =
      app.lang === 'zh'
        ? `✦ 文明文化：${fmtCompact(s.culture)}  (+${rates.culturePerSec}/s)`
        : app.lang === 'es'
        ? `✦ Cultura: ${fmtCompact(s.culture)} (+${rates.culturePerSec}/s)`
        : `✦ Culture: ${fmtCompact(s.culture)} (+${rates.culturePerSec}/s)`;
    ctx.fillText(truncateText(ctx, culLabel, bw - 110), bx + 12, cy + 10);

    ctx.font = fontSpec(700, 9.4);
    ctx.fillStyle = canAdoptAny ? '#fde047' : '#cbd5e1';
    const nextLabel =
      app.lang === 'zh'
        ? canAdoptAny
          ? `文化已就绪！点选下方任意可解锁政策（消耗 ${fmtCompact(nextCost)} 文化）`
          : `下一项社会政策需 ${fmtCompact(nextCost)} 文化`
        : app.lang === 'es'
        ? canAdoptAny
          ? `¡Política lista! Elige una doctrina abajo (${fmtCompact(nextCost)} Cul)`
          : `Siguiente política social: ${fmtCompact(nextCost)} Cultura`
        : canAdoptAny
        ? `Policy Ready! Tap any available tenet below (${fmtCompact(nextCost)} Cul)`
        : `Next Social Policy costs ${fmtCompact(nextCost)} Culture`;
    ctx.fillText(truncateText(ctx, nextLabel, bw - 24), bx + 12, cy + 28);

    // Progress bar toward next policy
    const pBarX = bx + 12;
    const pBarY = cy + 44;
    const pBarW = bw - 24;
    fillRoundRect(ctx, pBarX, pBarY, pBarW, 5, 2.5, 'rgba(255,255,255,0.16)');
    const cFrac = Math.min(1, s.culture / Math.max(1, nextCost));
    if (cFrac > 0.01) {
      drawLinearPill(ctx, pBarX, pBarY, Math.max(8, pBarW * cFrac), 5, ['#c084fc', '#fde047'], {
        radius: 2.5,
      });
    }
    cy += bannerH + 10;

    // 4 Civ V Policy Branches (Tradition / Liberty / Honor / Rationalism)
    const nodeH = 48;
    for (const br of CIV_POLICY_BRANCHES) {
      const nodes = CIV_POLICY_NODES.filter((n) => n.branch === br.id);
      const unlockedInBranch = nodes.filter((n) => !n.isFinisher && s.unlockedCivPolicyIds.includes(n.id)).length;
      const mastered = nodes.some((n) => n.isFinisher && s.unlockedCivPolicyIds.includes(n.id));
      const branchBoxH = 36 + nodes.length * (nodeH + 5) + 6;

      if (cy + branchBoxH >= clipMinY - 20 && cy <= clipMaxY + 20) {
        drawShadowCard(ctx, bx, cy, bw, branchBoxH, {
          bg: mastered ? '#fffdf5' : '#ffffff',
          borderColor: mastered ? '#f59e0b' : '#dfd7c7',
          borderWidth: mastered ? 1.6 : 1.2,
          radius: 13,
          accentLeftColor: br.accent,
          shadowColor: 'rgba(32, 26, 16, 0.05)',
          shadowBlur: 7,
          shadowOffsetY: 2,
        });

        // Branch Title Row
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.font = fontSpec(900, 11.8);
        ctx.fillStyle = br.accent;
        ctx.fillText(app.t(br.name), bx + 13, cy + 14);

        ctx.font = fontSpec(600, 8.8);
        ctx.fillStyle = '#64748b';
        ctx.fillText(truncateText(ctx, app.t(br.subtitle), bw - 120), bx + 13, cy + 27);

        ctx.font = fontSpec(900, 9.6);
        ctx.fillStyle = mastered ? '#15803d' : br.accent;
        ctx.textAlign = 'right';
        ctx.fillText(
          mastered ? (app.lang === 'zh' ? '★ 圆满' : '★ MASTERED') : `${unlockedInBranch}/4`,
          bx + bw - 11,
          cy + 17
        );

        // Vertical Tree Spine connecting the 5 nodes
        const spineX = bx + 20;
        const firstNodeCy = cy + 36 + nodeH * 0.5;
        const lastNodeCy = cy + 36 + (nodes.length - 1) * (nodeH + 5) + nodeH * 0.5;
        ctx.save();
        ctx.strokeStyle = '#cbd5e1';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(spineX, firstNodeCy);
        ctx.lineTo(spineX, lastNodeCy);
        ctx.stroke();
        ctx.restore();

        nodes.forEach((node, nIdx) => {
          const ny = cy + 36 + nIdx * (nodeH + 5);
          const nx = bx + 32;
          const nw = bw - 42;
          const adopted = s.unlockedCivPolicyIds.includes(node.id);
          const check = app.engine.canAdoptCivPolicy(node.id);
          const isFinisher = Boolean(node.isFinisher);

          // Tree node circle on spine
          ctx.save();
          ctx.beginPath();
          ctx.arc(spineX, ny + nodeH * 0.5, isFinisher ? 6 : 5, 0, Math.PI * 2);
          ctx.fillStyle = adopted ? br.accent : check.ok ? '#fde047' : '#e2e8f0';
          ctx.fill();
          ctx.strokeStyle = adopted ? '#fef08a' : br.accent;
          ctx.lineWidth = 1.5;
          ctx.stroke();
          ctx.restore();

          // Node Card
          fillRoundRect(
            ctx,
            nx,
            ny,
            nw,
            nodeH,
            9,
            adopted ? '#fefce8' : check.ok ? '#f5f3ff' : isFinisher ? '#f8fafc' : '#ffffff'
          );
          strokeRoundRect(
            ctx,
            nx,
            ny,
            nw,
            nodeH,
            9,
            adopted ? '#f59e0b' : check.ok ? '#9333ea' : '#e2e8f0',
            adopted || check.ok ? 1.4 : 1
          );

          const btnW = 68;
          const tMaxW = nw - btnW - 18;
          ctx.textAlign = 'left';
          ctx.textBaseline = 'top';
          ctx.font = fontSpec(900, 10.6);
          ctx.fillStyle = adopted ? '#92400e' : isFinisher ? '#64748b' : UI_COLORS.ink;
          ctx.fillText(
            truncateText(ctx, `${isFinisher ? '★ ' : ''}${app.t(node.name)}`, tMaxW),
            nx + 8,
            ny + 7
          );

          ctx.font = fontSpec(600, 9.0);
          ctx.fillStyle = '#475569';
          ctx.fillText(truncateText(ctx, app.t(node.desc), tMaxW), nx + 8, ny + 25);

          // Right Status / Adopt Button
          const rbx = nx + nw - btnW - 6;
          const rby = ny + (nodeH - 26) * 0.5;
          if (adopted) {
            fillRoundRect(ctx, rbx, rby, btnW, 26, 7, '#dcfce7');
            ctx.font = fontSpec(900, 9.2);
            ctx.fillStyle = '#15803d';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(app.lang === 'zh' ? '✓ 已采纳' : '✓ ACTIVE', rbx + btnW * 0.5, rby + 13.5);
          } else if (isFinisher) {
            fillRoundRect(ctx, rbx, rby, btnW, 26, 7, '#f1f5f9');
            ctx.font = fontSpec(800, 8.6);
            ctx.fillStyle = '#64748b';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(app.lang === 'zh' ? '圆满赠予' : 'AUTO', rbx + btnW * 0.5, rby + 13.5);
          } else if (check.ok) {
            drawGlossyButton(ctx, rbx, rby, btnW, 26, {
              label: `${fmtCompact(check.cost)} ✦`,
              colors: ['#9333ea', '#6b21a8'],
              textColor: '#ffffff',
              borderColor: '#fde047',
              radius: 7,
              fontSize: 9.5,
              fontWeight: 900,
              vertical: true,
            });
            const hTop = Math.max(clipMinY, ny);
            const hBot = Math.min(clipMaxY, ny + nodeH);
            if (hBot > hTop + 3) {
              app.hits.addHit(`civpol-${node.id}`, nx, hTop, nw, hBot - hTop, () => {
                if (app.engine.adoptCivPolicy(node.id)) {
                  app.audio.playEraUp();
                  app.spawnParticles(rbx + btnW * 0.5, rby + 12, 20, ['#fde047', '#c084fc', '#ffffff'], 140);
                  app.saveNow(false);
                  app.markDirty();
                }
              });
            }
          } else {
            fillRoundRect(ctx, rbx, rby, btnW, 26, 7, '#f1f5f9');
            ctx.font = fontSpec(800, 8.6);
            ctx.fillStyle = '#94a3b8';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(
              check.prereqMet ? `${fmtCompact(check.cost)} ✦` : app.lang === 'zh' ? '前置未启' : 'LOCKED',
              rbx + btnW * 0.5,
              rby + 13.5
            );
          }
        });
      }
      cy += branchBoxH + 10;
    }
  } else {
    const cardH = 54;
    for (const sl of slotMeta) {
      ctx.font = fontSpec(900, 10.8);
      ctx.fillStyle = sl.color;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillText(app.tr(sl.titleKey), bx, cy);
      cy += 20;

      const cards = POLICY_CARDS.filter((p) => p.slot === sl.id);
      for (const p of cards) {
        const active = s.activePolicies[sl.id] === p.id;
        const locked = s.ageIndex < p.unlockAge;

        if (cy + cardH >= clipMinY - 10 && cy <= clipMaxY + 10) {
          ctx.save();
          if (locked) ctx.globalAlpha = 0.5;
          drawShadowCard(ctx, bx, cy, bw, cardH, {
            bg: active ? '#fffbeb' : '#ffffff',
            borderColor: active ? '#f59e0b' : '#d7cebc',
            borderWidth: 1.5,
            radius: 11,
            accentLeftColor: sl.color,
            shadowColor: active ? 'rgba(245, 158, 11, 0.22)' : 'rgba(32, 26, 16, 0.04)',
            shadowBlur: active ? 10 : 4,
            shadowOffsetY: 2,
          });

          const statusTxt = locked
            ? app.tr('policy.unlock_age', { age: p.unlockAge + 1 })
            : active
            ? app.tr('policy.equipped')
            : app.tr('policy.equip');
          ctx.font = fontSpec(800, 9.5);
          const statusW = Math.max(54, ctx.measureText(statusTxt).width + 6);
          const statusCol = locked ? '#94a3b8' : active ? '#b45309' : '#2563eb';
          ctx.fillStyle = statusCol;
          ctx.textAlign = 'right';
          ctx.textBaseline = 'middle';
          ctx.fillText(statusTxt, bx + bw - 10, cy + cardH * 0.5);

          const textW = bw - 24 - statusW - 6;
          const nameLine = active ? `${app.t(p.name)} ${app.tr('policy.active_tag')}` : app.t(p.name);
          ctx.font = fontSpec(900, 11.5);
          ctx.fillStyle = UI_COLORS.ink;
          ctx.textAlign = 'left';
          ctx.textBaseline = 'top';
          ctx.fillText(truncateText(ctx, nameLine, textW), bx + 13, cy + 10);

          ctx.font = fontSpec(600, 9.8);
          ctx.fillStyle = '#475569';
          ctx.fillText(truncateText(ctx, app.t(p.desc), textW), bx + 13, cy + 29);
          ctx.restore();

          if (!locked) {
            const hTop = Math.max(clipMinY, cy);
            const hBot = Math.min(clipMaxY, cy + cardH);
            if (hBot > hTop + 4) {
              app.hits.addHit(`pol-${p.id}`, bx, hTop, bw, hBot - hTop, () => {
                app.audio.playClick();
                app.engine.setPolicy(sl.id, p.id);
                app.saveNow(false);
              });
            }
          }
        }
        cy += cardH + 6;
      }
      cy += 8;
    }
  }

  if (frame.needsScroll) {
    app.scrolls.drawScrollbar(ctx, scrollKey);
  }
  ctx.restore();
}

// ============================================================================
// 4B. CIV V VICTORY TRACKS & "JUST ONE MORE TURN" LEGACY MODAL
// ============================================================================

function renderVictoryModal(ctx: CanvasRenderingContext2D, app: NativeAppContext): void {
  const s = app.state;
  const dismissVictory = () => {
    if (s.victoryBannerId) app.engine.dismissVictoryBanner();
    app.closeModal();
  };
  drawBackdrop(ctx, app, 'victory-backdrop', true, dismissVictory);
  const list = app.engine.getVictoryProgress();
  const activeBannerDef = s.victoryBannerId
    ? VICTORY_DEFS.find((v) => v.id === s.victoryBannerId) ?? null
    : null;
  const legacyPct = Math.round(app.engine.getLegacyPrestigeBonus() * 100);
  const happy = app.engine.getHappinessBreakdown();

  const celebH = activeBannerDef ? 108 : 0;
  const auraH = 62;
  const itemH = 84;
  const contentH =
    12 + (celebH ? celebH + 10 : 0) + auraH + 10 + list.length * (itemH + 8) + 10 + 42;

  const title = activeBannerDef
    ? app.t(activeBannerDef.name)
    : app.lang === 'zh'
    ? '文明史诗胜利总览'
    : app.lang === 'es'
    ? 'RUTAS DE VICTORIA'
    : 'CIVILIZATION VICTORIES';

  const frame = drawBottomSheetFrame(ctx, app, title, contentH, {
    icon: 'crown',
    onClose: () => {
      app.audio.playClick();
      if (s.victoryBannerId) app.engine.dismissVictoryBanner();
      app.closeModal();
    },
  });

  const bx = frame.bodyX;
  const bw = frame.bodyW;
  const clipMinY = frame.bodyY;
  const clipMaxY = frame.bodyY + frame.bodyH;
  const scrollKey = 'modal:victory';
  const scrollState = app.scrolls.configure(
    scrollKey,
    { x: frame.sheetX, y: frame.bodyY, w: frame.sheetW, h: frame.bodyH },
    contentH + frame.bottomPad
  );

  ctx.save();
  ctx.beginPath();
  ctx.rect(frame.sheetX, frame.bodyY, frame.sheetW, frame.bodyH);
  ctx.clip();

  let cy = frame.bodyY + 12 - scrollState.offset;

  if (activeBannerDef) {
    drawLinearPill(ctx, bx, cy, bw, celebH, ['#78350f', '#1c1917'], {
      radius: 14,
      borderColor: '#fde047',
      borderWidth: 2,
      shadowColor: 'rgba(245, 158, 11, 0.35)',
      shadowBlur: 14,
    });
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.font = fontSpec(900, 14.5);
    ctx.fillStyle = '#fde047';
    ctx.fillText(`✦ ${app.t(activeBannerDef.name)} ✦`, bx + bw * 0.5, cy + 14);

    ctx.font = fontSpec(700, 10.6);
    ctx.fillStyle = '#fef3c7';
    ctx.fillText(app.t(activeBannerDef.subtitle), bx + bw * 0.5, cy + 37);

    ctx.font = fontSpec(800, 10.2);
    ctx.fillStyle = '#86efac';
    const rewMsg =
      app.lang === 'zh'
        ? '已解锁永久 +25% 全疆域遗产光环，并获赠 +10 全人类卡包！'
        : app.lang === 'es'
        ? '¡+25% Aura de Legado permanente y +10 Sobres obtenidos!'
        : '+25% Permanent Legacy Aura & +10 Humanity Packs unlocked!';
    ctx.fillText(truncateText(ctx, rewMsg, bw - 20), bx + bw * 0.5, cy + 58);

    ctx.font = fontSpec(700, 9.4);
    ctx.fillStyle = '#cbd5e1';
    const contMsg =
      app.lang === 'zh'
        ? '点击下方「再来一回合」继续冲刺剩余史诗胜利！'
        : app.lang === 'es'
        ? 'Pulsa «Solo un turno más» para lograr las 4 Victorias.'
        : 'Tap "Just One More Turn" below to pursue all 4 Victories!';
    ctx.fillText(truncateText(ctx, contMsg, bw - 20), bx + bw * 0.5, cy + 80);
    cy += celebH + 10;
  }

  // Empire Happiness & Legacy Prestige Summary Card
  drawLinearPill(ctx, bx, cy, bw, auraH, ['#0f172a', '#1e293b'], {
    radius: 12,
    borderColor: '#fbbf24',
    borderWidth: 1.3,
  });
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.font = fontSpec(900, 11);
  ctx.fillStyle = '#fde047';
  ctx.fillText(
    app.lang === 'zh'
      ? `文明遗产光环：+${legacyPct}% 全产出与军力 (${s.victoryClaimedIds.length}/4)`
      : app.lang === 'es'
      ? `Prestigio de Legado: +${legacyPct}% Prod. y Ejército (${s.victoryClaimedIds.length}/4)`
      : `Legacy Prestige: +${legacyPct}% All Output & Army (${s.victoryClaimedIds.length}/4)`,
    bx + 12,
    cy + 11
  );
  ctx.font = fontSpec(700, 9.5);
  ctx.fillStyle = happy.total >= 5 ? '#4ade80' : happy.total >= 0 ? '#93c5fd' : '#fca5a5';
  const moodStr =
    app.lang === 'zh'
      ? `帝国满意度 ${happy.total >= 0 ? `+${happy.total}` : happy.total} · 黄金时代进度 ${Math.round((s.goldenAgeProgress / Math.max(1, s.goldenAgeTarget)) * 100)}%`
      : app.lang === 'es'
      ? `Felicidad ${happy.total >= 0 ? `+${happy.total}` : happy.total} · Edad de Oro ${Math.round((s.goldenAgeProgress / Math.max(1, s.goldenAgeTarget)) * 100)}%`
      : `Happiness ${happy.total >= 0 ? `+${happy.total}` : happy.total} · Golden Age ${Math.round((s.goldenAgeProgress / Math.max(1, s.goldenAgeTarget)) * 100)}%`;
  ctx.fillText(truncateText(ctx, moodStr, bw - 24), bx + 12, cy + 33);
  cy += auraH + 10;

  // 4 Victory Track Cards
  for (const v of list) {
    drawShadowCard(ctx, bx, cy, bw, itemH, {
      bg: v.claimed ? '#fffbeb' : '#ffffff',
      borderColor: v.claimed ? '#f59e0b' : v.ready ? '#22c55e' : '#dfd7c7',
      borderWidth: v.claimed || v.ready ? 1.6 : 1.1,
      radius: 12,
      accentLeftColor: v.def.accent,
      shadowBlur: 6,
    });

    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.font = fontSpec(900, 11.6);
    ctx.fillStyle = UI_COLORS.ink;
    ctx.fillText(truncateText(ctx, app.t(v.def.name), bw - 96), bx + 13, cy + 10);

    ctx.font = fontSpec(900, 10.2);
    ctx.fillStyle = v.claimed ? '#15803d' : v.def.accent;
    ctx.textAlign = 'right';
    ctx.fillText(
      v.claimed
        ? app.lang === 'zh'
          ? '★ 已达成'
          : app.lang === 'es'
          ? '★ LOGRADA'
          : '★ WON'
        : `${Math.round(v.pct * 100)}%`,
      bx + bw - 12,
      cy + 11
    );

    ctx.textAlign = 'left';
    ctx.font = fontSpec(600, 9.4);
    ctx.fillStyle = '#475569';
    ctx.fillText(truncateText(ctx, app.t(v.def.desc), bw - 26), bx + 13, cy + 29);

    ctx.font = fontSpec(800, 9.2);
    ctx.fillStyle = '#64748b';
    ctx.fillText(truncateText(ctx, app.t(v.detail), bw - 26), bx + 13, cy + 46);

    const pbX = bx + 13;
    const pbY = cy + 66;
    const pbW = bw - 26;
    fillRoundRect(ctx, pbX, pbY, pbW, 6, 3, '#e2e8f0');
    if (v.pct > 0.01) {
      drawLinearPill(ctx, pbX, pbY, Math.max(8, pbW * v.pct), 6, [v.def.accent, '#f59e0b'], {
        radius: 3,
      });
    }

    if (v.ready && !v.claimed) {
      const hTop = Math.max(clipMinY, cy);
      const hBot = Math.min(clipMaxY, cy + itemH);
      if (hBot > hTop + 4) {
        app.hits.addHit(`vic-claim-${v.id}`, bx, hTop, bw, hBot - hTop, () => {
          app.engine.claimVictory(v.id);
          app.audio.playJackpot();
          app.saveNow(false);
          app.markDirty();
        });
      }
    }
    cy += itemH + 8;
  }

  cy += 6;
  const ctaLabel =
    app.lang === 'zh'
      ? '✦ 再来一回合 · 继续书写文明'
      : app.lang === 'es'
      ? '✦ SOLO UN TURNO MÁS...'
      : '✦ JUST ONE MORE TURN...';
  drawGlossyButton(ctx, bx, cy, bw, 40, {
    label: ctaLabel,
    colors: ['#df9323', '#b86c0e'],
    textColor: '#ffffff',
    borderColor: '#fef08a',
    radius: 11,
    fontSize: 12,
    fontWeight: 900,
    vertical: true,
  });
  const cTop = Math.max(clipMinY, cy);
  const cBot = Math.min(clipMaxY, cy + 40);
  if (cBot > cTop + 3) {
    app.hits.addHit('vic-one-more-turn', bx, cTop, bw, cBot - cTop, () => {
      app.audio.playClick();
      if (s.victoryBannerId) app.engine.dismissVictoryBanner();
      app.closeModal();
      app.markDirty();
    });
  }

  if (frame.needsScroll) {
    app.scrolls.drawScrollbar(ctx, scrollKey);
  }
  ctx.restore();
}

// ============================================================================
// 5. CRISIS / OPPORTUNITY EVENT BOTTOM SHEET (ADAPTIVE HEIGHT)
// ============================================================================

function renderCrisisModal(ctx: CanvasRenderingContext2D, app: NativeAppContext): void {
  const c = app.state.activeCrisis;
  if (!c) {
    app.closeModal();
    return;
  }

  drawBackdrop(ctx, app, 'crisis-backdrop', true);
  const isGood = c.type === 'opportunity' || c.type === 'discovery' || c.type === 'festival';
  const headerTxt = `${isGood ? '✦' : '!'} ${app.tr(isGood ? 'crisis.header_good' : 'crisis.header')}`;

  const s = app.state;
  const bwPre = app.viewport.width - 28;
  ctx.font = fontSpec(600, 11);
  const descLines = wrapTextLines(ctx, app.t(c.desc), bwPre, 4);
  const adsEnabled = isRewardedAdUiEnabled();
  const optH = 124;
  const contentH = 12 + 22 + descLines.length * 15 + 10 + c.choices.length * (optH + 10) + (adsEnabled ? 42 : 0);

  const frame = drawBottomSheetFrame(ctx, app, headerTxt, contentH, {
    titleColor: isGood ? '#b45309' : '#dc2626',
    borderColor: isGood ? '#f59e0b' : '#fca5a5',
    headerBg: isGood ? '#fffbeb' : '#fef2f2',
  });

  const bx = frame.bodyX;
  const bw = frame.bodyW;
  const clipMinY = frame.bodyY;
  const clipMaxY = frame.bodyY + frame.bodyH;

  const scrollKey = 'modal:crisis';
  const scrollState = app.scrolls.configure(
    scrollKey,
    { x: frame.sheetX, y: frame.bodyY, w: frame.sheetW, h: frame.bodyH },
    contentH + frame.bottomPad
  );

  ctx.save();
  ctx.beginPath();
  ctx.rect(frame.sheetX, frame.bodyY, frame.sheetW, frame.bodyH);
  ctx.clip();

  let cy = frame.bodyY + 12 - scrollState.offset;

  ctx.font = fontSpec(900, 15);
  ctx.fillStyle = UI_COLORS.ink;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText(truncateText(ctx, app.t(c.title), bw), bx, cy);
  cy += 22;

  cy += drawWrappedText(ctx, app.t(c.desc), bx, cy, bw, 15, {
    color: '#475569',
    font: fontSpec(600, 11),
    maxLines: 4,
  });
  cy += 10;

  c.choices.forEach((ch, idx) => {
    const seatMeta = COUNCIL_SEATS.find((x) => x.id === ch.seat) ?? COUNCIL_SEATS[0];
    const seated = app.engine.getCouncilCard(ch.seat);
    const curScore = app.engine.getSeatScore(ch.seat);
    const req = app.engine.getCrisisThreshold(ch.baseThreshold);
    const chance = app.engine.getCrisisWinChance(ch.seat, ch.baseThreshold);
    const isStrong = curScore >= req;

    drawShadowCard(ctx, bx, cy, bw, optH, {
      bg: isStrong ? '#f4fdf7' : '#fff7f7',
      borderColor: isStrong ? '#22c55e' : '#fca5a5',
      borderWidth: 1.5,
      radius: 12,
      shadowBlur: 5,
    });

    const chanceTxt = app.tr('crisis.chance', { chance });
    ctx.font = fontSpec(900, 10.5);
    const chanceW = ctx.measureText(chanceTxt).width + 6;
    ctx.fillStyle = isStrong ? '#15803d' : '#dc2626';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'top';
    ctx.fillText(chanceTxt, bx + bw - 10, cy + 10);

    ctx.font = fontSpec(900, 12);
    ctx.fillStyle = UI_COLORS.ink;
    ctx.textAlign = 'left';
    ctx.fillText(
      truncateText(ctx, `${idx + 1}. ${app.t(ch.label)}`, bw - 20 - chanceW - 6),
      bx + 10,
      cy + 10
    );

    const checkLine = app.tr('crisis.check_line', {
      seat: app.t(seatMeta.name),
      stat: app.t(STAT_META[seatMeta.stat].label),
      holder: seated ? app.t(seated.name) : app.tr('crisis.vacant'),
      score: curScore,
      req,
    });
    ctx.font = fontSpec(600, 9.8);
    ctx.fillStyle = '#475569';
    ctx.fillText(truncateText(ctx, checkLine, bw - 20), bx + 10, cy + 30);

    // Progress bar
    const barW = bw - 20;
    fillRoundRect(ctx, bx + 10, cy + 48, barW, 6, 3, 'rgba(148,163,184,0.28)');
    const frac = Math.min(1, Math.max(0.04, curScore / Math.max(1, req)));
    fillRoundRect(ctx, bx + 10, cy + 48, barW * frac, 6, 3, isStrong ? '#22c55e' : '#ef4444');

    const outcomeLine = app.tr('crisis.outcome_line', {
      gold: Math.round(ch.rewardGold * AGES[s.ageIndex].popMultiplier),
      packs: ch.rewardPacks,
      pop: Math.round(ch.failPopLossPct * 100),
      goldLoss: Math.round(ch.failGoldLossPct * 100),
    });
    ctx.font = fontSpec(600, 9.3);
    ctx.fillStyle = '#64748b';
    ctx.fillText(truncateText(ctx, outcomeLine, bw - 20), bx + 10, cy + 61);

    const btnY = cy + 82;
    const btnH = 32;
    const swapW = isStrong ? 0 : 98;
    const execW = isStrong ? bw - 20 : bw - 20 - swapW - 8;

    drawGlossyButton(ctx, bx + 10, btnY, execW, btnH, {
      label: isStrong ? app.tr('crisis.execute') : app.tr('crisis.risk_it'),
      colors: isStrong ? ['#1ea34e', '#15803d'] : ['#dc2626', '#b91c1c'],
      textColor: '#ffffff',
      radius: 8,
      fontSize: 11,
      fontWeight: 900,
      vertical: true,
    });

    const hTop = Math.max(clipMinY, btnY);
    const hBot = Math.min(clipMaxY, btnY + btnH);
    if (hBot > hTop + 2) {
      app.hits.addHit(`crisis-do-${idx}`, bx + 10, hTop, execW, hBot - hTop, () => {
        app.closeModal();
        const won = app.engine.resolveCrisis(idx as 0 | 1);
        if (won) app.audio.playQuestClaim();
        else app.audio.playDefeat();
        app.saveNow(false);
      });
    }

    if (!isStrong) {
      const swapX = bx + 10 + execW + 8;
      drawGlossyButton(ctx, swapX, btnY, swapW, btnH, {
        label: app.tr('crisis.swap_official'),
        colors: ['#df9323', '#b86c0e'],
        textColor: '#ffffff',
        radius: 8,
        fontSize: 10.2,
        fontWeight: 800,
        vertical: true,
      });
      if (hBot > hTop + 2) {
        app.hits.addHit(`crisis-swap-${ch.seat}`, swapX, hTop, swapW, hBot - hTop, () => {
          app.audio.playClick();
          app.openModal({ kind: 'seatPicker', seatId: ch.seat });
        });
      }
    }

    cy += optH + 10;
  });

  if (adsEnabled) {
    drawAdRowButton(
      ctx,
      app,
      'crisis-ad-aid',
      bx,
      cy,
      bw,
      42,
      app.tr('crisis.ad_aid'),
      '▶ AD',
      false,
      clipMinY,
      clipMaxY,
      () => {
        app.audio.playClick();
        app.triggerRewardedAd(
          'crisis_aid',
          () => {
            app.closeModal();
            app.engine.rewardAdCrisisAid();
          },
          {
            rewardBadges: [
              app.tr('ad_reward.crisis_resolved'),
              app.tr('ad_reward.plus_1_pack'),
            ],
          }
        );
      }
    );
  }

  if (frame.needsScroll) {
    app.scrolls.drawScrollbar(ctx, scrollKey);
  }
  ctx.restore();
}

// ============================================================================
// 6. TECH DISCOVERY CELEBRATION BOTTOM SHEET (OPTIONAL MAP JUMP!)
// ============================================================================

function renderTechUnlockModal(
  ctx: CanvasRenderingContext2D,
  app: NativeAppContext,
  tech: Extract<NonNullable<NativeAppContext['activeModal']>, { kind: 'techUnlock' }>['tech']
): void {
  const dismissStay = () => {
    app.engine.clearRecentTechUnlock();
    app.closeModal();
  };

  drawBackdrop(ctx, app, 'tech-unlock-backdrop', true, dismissStay);

  const textW = app.viewport.width - 36;
  ctx.font = fontSpec(600, 11.2);
  const descLines = wrapTextLines(ctx, app.t(tech.desc), textW, 4);
  const contentH = 14 + 28 + 24 + descLines.length * 16 + 16 + 44 + 8 + 38;

  const frame = drawBottomSheetFrame(ctx, app, `✦ ${app.tr('tech.discovery_kicker')}`, contentH, {
    titleColor: '#15803d',
    borderColor: '#22c55e',
    headerBg: '#f0fdf4',
    onClose: () => {
      app.audio.playClick();
      dismissStay();
    },
  });

  const cx = frame.sheetW * 0.5;
  let cy = frame.bodyY + 14;

  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.font = fontSpec(900, 20);
  ctx.fillStyle = UI_COLORS.ink;
  ctx.fillText(truncateText(ctx, app.t(tech.name), textW), cx, cy);
  cy += 28;

  ctx.font = fontSpec(800, 12.5);
  ctx.fillStyle = '#2563eb';
  ctx.fillText(truncateText(ctx, app.t(tech.mapUnlockLabel), textW), cx, cy);
  cy += 24;

  cy += drawWrappedText(ctx, app.t(tech.desc), cx, cy, textW, 16, {
    align: 'center',
    color: '#475569',
    font: fontSpec(600, 11.2),
    maxLines: 4,
  });
  cy += 16;

  // Primary Emerald CTA: Optional jump to Continent Map (wide FOV 0.80 + centered Sky-Pillar!)
  const btnX = frame.bodyX;
  const btnW = frame.bodyW;
  drawGlossyButton(ctx, btnX, cy, btnW, 44, {
    label: app.tr('tech.view_map'),
    colors: ['#22c55e', '#15803d'],
    textColor: '#ffffff',
    borderColor: 'rgba(187, 247, 208, 0.85)',
    glowColor: 'rgba(21, 128, 61, 0.34)',
    glowBlur: 12,
    radius: 11,
    fontSize: 12.5,
    fontWeight: 900,
    vertical: true,
  });
  app.hits.addHit('tech-unlock-view-map', btnX, cy, btnW, 44, () => {
    app.audio.playEraUp();
    const targetSt = resolveTechTargetSettlement(tech.id);
    app.engine.clearRecentTechUnlock();
    focusSettlementOnMap(app, targetSt, tech.mapUnlockLabel);
  });

  cy += 44 + 8;

  // Secondary Button: Stay Here on Tech Tree (100% optional map jump!)
  drawShadowCard(ctx, btnX, cy, btnW, 38, {
    bg: '#ffffff',
    borderColor: '#d7cebc',
    borderWidth: 1.2,
    radius: 10,
    shadowBlur: 4,
    shadowOffsetY: 1,
  });
  ctx.font = fontSpec(800, 12);
  ctx.fillStyle = '#475569';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(app.tr('tech.stay_here'), cx, cy + 19.5);
  app.hits.addHit('tech-unlock-stay', btnX, cy, btnW, 38, () => {
    app.audio.playClick();
    dismissStay();
  });
}

// ============================================================================
// 7. OFFLINE IDLE EARNINGS BOTTOM SHEET (`Claim` + `2× Claim ▶ AD`)
// ============================================================================

function renderOfflineModal(
  ctx: CanvasRenderingContext2D,
  app: NativeAppContext,
  reward: { elapsedSec: number; gold: number; science: number; pop: number }
): void {
  drawBackdrop(ctx, app, 'offline-backdrop', false);

  const adsEnabled = isRewardedAdUiEnabled();
  const contentH = 12 + 24 + 22 + 58 + 14 + (adsEnabled ? 42 + 10 : 0) + 44;
  const frame = drawBottomSheetFrame(ctx, app, app.tr('offline.kicker'), contentH, {
    titleColor: '#b45309',
    borderColor: '#f59e0b',
    headerBg: '#fffbeb',
    hideClose: true,
  });

  const cx = frame.sheetW * 0.5;
  const bx = frame.bodyX;
  const bw = frame.bodyW;
  let cy = frame.bodyY + 12;

  const mins = Math.max(1, Math.round(reward.elapsedSec / 60));
  const durTxt =
    mins >= 60
      ? app.tr('offline.dur_hm', { h: Math.floor(mins / 60), m: mins % 60 })
      : app.tr('offline.dur_m', { m: mins });

  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.font = fontSpec(900, 17.5);
  ctx.fillStyle = UI_COLORS.ink;
  ctx.fillText(app.tr('offline.title'), cx, cy);
  cy += 24;

  ctx.font = fontSpec(600, 11);
  ctx.fillStyle = '#64748b';
  ctx.fillText(truncateText(ctx, app.tr('offline.desc', { duration: durTxt }), bw), cx, cy);
  cy += 22;

  // 3 Stat Tiles
  const tileGap = 8;
  const tileW = (bw - tileGap * 2) / 3;
  const tiles = [
    { label: app.tr('offline.gold'), val: `+${fmtCompact(reward.gold)}`, color: '#d97706' },
    { label: app.tr('offline.science'), val: `+${fmtCompact(reward.science)}`, color: '#2563eb' },
    { label: app.tr('offline.pop'), val: `+${fmtCompact(reward.pop)}`, color: '#15803d' },
  ];
  tiles.forEach((tl, idx) => {
    const tx = bx + idx * (tileW + tileGap);
    drawShadowCard(ctx, tx, cy, tileW, 58, {
      bg: '#ffffff',
      borderColor: UI_COLORS.cardBorder,
      radius: 12,
      shadowBlur: 5,
    });
    ctx.font = fontSpec(700, 9.5);
    ctx.fillStyle = '#64748b';
    ctx.fillText(tl.label, tx + tileW * 0.5, cy + 11);
    ctx.font = fontSpec(900, 15);
    ctx.fillStyle = tl.color;
    ctx.fillText(tl.val, tx + tileW * 0.5, cy + 30);
  });
  cy += 58 + 14;

  const applyReward = (mult: 1 | 2) => {
    app.state.gold += reward.gold * mult;
    app.state.science += reward.science * mult;
    app.state.population = Math.min(app.state.popCap, app.state.population + reward.pop * mult);
    app.closeModal();
    app.saveNow(false);
    app.spawnParticles(cx, app.viewport.height * 0.45, 24, ['#fde047', '#f59e0b', '#4ade80'], 160);
    app.spawnFloatText(cx, app.viewport.height * 0.45, `+${fmtCompact(reward.gold * mult)}G`, '#fde047', 1.15);
  };

  // 2x Claim Ad Button (only when Web/TT ads are enabled)
  if (adsEnabled) {
    const dblLabel =
      app.lang === 'zh'
        ? `2× 双倍领取 (+${fmtCompact(reward.gold * 2)}G)`
        : app.lang === 'es'
        ? `2× Reclamar (+${fmtCompact(reward.gold * 2)}G)`
        : `2× Claim Earnings (+${fmtCompact(reward.gold * 2)}G)`;
    drawAdRowButton(
      ctx,
      app,
      'offline-claim-2x',
      bx,
      cy,
      bw,
      42,
      dblLabel,
      '2× AD',
      false,
      0,
      app.viewport.height,
      () => {
        app.audio.playClick();
        app.triggerRewardedAd(
          'daily_double',
          () => {
            app.audio.playEraUp();
            applyReward(2);
          },
          {
            rewardBadges: [
              app.tr('ad_reward.offline_2x'),
              `+${fmtCompact(reward.gold * 2)}G`,
              `+${fmtCompact(reward.science * 2)} SCI`,
            ],
          }
        );
      }
    );
    cy += 42 + 10;
  }

  // Regular Claim CTA
  drawGlossyButton(ctx, bx, cy, bw, 44, {
    label: app.tr('offline.claim'),
    colors: ['#df9323', '#b86c0e'],
    textColor: '#ffffff',
    borderColor: 'rgba(254, 240, 138, 0.75)',
    radius: 11,
    fontSize: 13,
    fontWeight: 900,
    vertical: true,
  });
  app.hits.addHit('offline-claim-1x', bx, cy, bw, 44, () => {
    app.audio.playQuestClaim();
    applyReward(1);
  });
}

// ============================================================================
// 8. TIKTOK MINIS RETENTION BOTTOM SHEETS (`desktop` | `sidebar` | `day2`)
// ============================================================================

function renderRetentionModal(
  ctx: CanvasRenderingContext2D,
  app: NativeAppContext,
  modal: Extract<NonNullable<NativeAppContext['activeModal']>, { kind: 'ttRetention' }>
): void {
  drawBackdrop(ctx, app, 'retention-backdrop', true);
  const s = app.state;
  const set = app.settings;
  const activeAgeIdx =
    app.screenMode === 'game' ? s.ageIndex : app.savedEnvelope?.state?.ageIndex ?? s.ageIndex;
  const ageMul = (AGES[Math.min(AGES.length - 1, activeAgeIdx)] ?? AGES[0]).popMultiplier;
  const kind = modal.retentionKind;

  const headerTitle =
    kind === 'desktop'
      ? `✦ ${app.tr('tt.desktop_title')}`
      : kind === 'sidebar'
      ? `✦ ${app.tr('tt.sidebar_title')}`
      : `✦ ${app.tr('tt.day2_title')}`;

  const packs = kind === 'day2' ? 3 : 2;
  const gold = Math.round((kind === 'desktop' ? 250 : kind === 'sidebar' ? 250 : 350) * ageMul);
  const day2Unlocked = isDay2Unlocked(set);
  const sideClaimed = isSidebarClaimedToday(set);
  const sideReady = !sideClaimed && hasReturnedFromSidebar();
  const deskDone = Boolean(set.desktopAdded || set.desktopClaimed);

  const desc =
    kind === 'desktop'
      ? app.tr('tt.desktop_desc', { packs, gold })
      : kind === 'sidebar'
      ? app.tr('tt.sidebar_desc', { packs, gold })
      : day2Unlocked
      ? app.tr('tt.day2_desc_ready', { packs, gold })
      : app.tr('tt.day2_desc_locked', { packs, gold });

  const textW = app.viewport.width - 32;
  ctx.font = fontSpec(600, 11);
  const descLines = wrapTextLines(ctx, desc, textW, 3);
  const stepTextW = Math.max(180, textW - 24);
  const sideStep1 = kind === 'sidebar' ? app.tr('tt.sidebar_step1') : '';
  const sideStep2 =
    kind === 'sidebar' ? app.tr('tt.sidebar_step2', { packs, gold: fmtCompact(gold) }) : '';
  ctx.font = fontSpec(700, 10.2);
  const step1Lines = kind === 'sidebar' ? wrapTextLines(ctx, sideStep1, stepTextW, 2) : [];
  const step2Lines = kind === 'sidebar' ? wrapTextLines(ctx, sideStep2, stepTextW, 2) : [];
  const stepsBoxH =
    kind === 'sidebar' ? 10 + step1Lines.length * 14 + 5 + step2Lines.length * 14 + 10 : 0;

  ctx.font = fontSpec(800, 10.2);
  const noticeLines = modal.notice ? wrapTextLines(ctx, modal.notice, textW, 2) : [];
  const noticeH = noticeLines.length > 0 ? noticeLines.length * 14 + 8 : 0;

  const showDualDay2 = kind === 'day2' && !set.day2Claimed && day2Unlocked;
  const ctaBlockH = showDualDay2 ? 42 + 10 + 44 : 44;
  const contentH =
    12 +
    descLines.length * 15 +
    12 +
    62 +
    12 +
    (stepsBoxH > 0 ? stepsBoxH + 10 : 0) +
    noticeH +
    ctaBlockH;

  const frame = drawBottomSheetFrame(ctx, app, headerTitle, contentH, {
    titleColor: kind === 'sidebar' ? '#1d4ed8' : '#b45309',
    borderColor: kind === 'sidebar' ? '#3b82f6' : '#f59e0b',
    headerBg: kind === 'sidebar' ? '#eff6ff' : '#fffbeb',
  });

  const cx = frame.sheetW * 0.5;
  const bx = frame.bodyX;
  const bw = frame.bodyW;
  let cy = frame.bodyY + 12;

  cy += drawWrappedText(ctx, desc, cx, cy, textW, 15, {
    align: 'center',
    color: '#475569',
    font: fontSpec(600, 11),
    maxLines: 3,
  });
  cy += 12;

  // Reward Box
  drawLinearPill(ctx, bx, cy, bw, 62, ['#fffbeb', '#fef3c7'], {
    radius: 12,
    borderColor: '#f59e0b',
    borderWidth: 1.5,
  });

  const leftColX = bx + bw * 0.27;
  const rightColX = bx + bw * 0.73;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.font = fontSpec(900, 16.5);
  ctx.fillStyle = '#b45309';
  ctx.fillText(kind === 'day2' ? `+${packs} / +${packs * 2}` : `+${packs}`, leftColX, cy + 12);
  ctx.fillText(
    kind === 'day2' ? `+${fmtCompact(gold)} / +${fmtCompact(gold * 2)}` : `+${fmtCompact(gold)}`,
    rightColX,
    cy + 12
  );
  ctx.font = fontSpec(700, 9.8);
  ctx.fillStyle = '#64748b';
  ctx.fillText(app.tr('nav.packs'), leftColX, cy + 37);
  ctx.fillText(app.tr('offline.gold'), rightColX, cy + 37);
  cy += 62 + 12;

  if (kind === 'sidebar' && stepsBoxH > 0) {
    drawLinearPill(ctx, bx, cy, bw, stepsBoxH, ['#eff6ff', '#e0f2fe'], {
      radius: 10,
      borderColor: '#93c5fd',
      borderWidth: 1.2,
    });
    let sy = cy + 10;
    sy += drawWrappedText(ctx, sideStep1, bx + 12, sy, bw - 24, 14, {
      align: 'left',
      color: '#1e3a8a',
      font: fontSpec(700, 10.2),
      maxLines: 2,
    });
    sy += 5;
    drawWrappedText(ctx, sideStep2, bx + 12, sy, bw - 24, 14, {
      align: 'left',
      color: '#1e40af',
      font: fontSpec(700, 10.2),
      maxLines: 2,
    });
    cy += stepsBoxH + 10;
  }

  if (noticeLines.length > 0 && modal.notice) {
    cy += drawWrappedText(ctx, modal.notice, cx, cy, bw, 14, {
      align: 'center',
      color: kind === 'sidebar' ? '#1d4ed8' : '#b45309',
      font: fontSpec(800, 10.2),
      maxLines: 2,
    });
    cy += 8;
  }

  if (kind === 'desktop') {
    drawGlossyButton(ctx, bx, cy, bw, 44, {
      label: deskDone ? app.tr('tt.desktop_done') : app.tr('tt.desktop_cta'),
      colors: ['#df9323', '#b86c0e'],
      textColor: '#ffffff',
      radius: 11,
      fontSize: 12.5,
      fontWeight: 900,
      disabled: deskDone,
      vertical: true,
    });
    if (!deskDone) {
      app.hits.addHit('tt-desktop-cta', bx, cy, bw, 44, () => {
        app.audio.playClick();
        set.desktopClicked = true;
        app.persistSettings();
        void addDesktopShortcut(deskDone).then((res) => {
          if (res.ok) {
            set.desktopAdded = true;
            set.desktopClaimed = true;
            set.desktopClicked = true;
            app.persistSettings();
            app.engine.claimDesktopReward();
            reportDesktopMissionGranted();
            app.audio.playQuestClaim();
            app.closeModal();
            app.showToast(app.tr('tt.desktop_claimed_toast'), 'rgba(251, 191, 36, 0.9)');
            app.spawnParticles(cx, app.viewport.height * 0.45, 24, ['#fde047', '#f59e0b'], 160);
            app.saveNow(false);
          } else {
            modal.notice = res.cancelled
              ? app.tr('tt.desktop_cancel')
              : app.tr('tt.desktop_unsupported');
            app.markDirty();
          }
        });
      });
    }
  } else if (kind === 'sidebar') {
    const lbl = sideClaimed
      ? app.tr('tt.sidebar_done')
      : sideReady
      ? app.tr('tt.sidebar_claim')
      : app.tr('tt.sidebar_go');
    drawGlossyButton(ctx, bx, cy, bw, 44, {
      label: lbl,
      colors: sideReady ? ['#1ea34e', '#15803d'] : ['#2563eb', '#1d4ed8'],
      textColor: '#ffffff',
      radius: 11,
      fontSize: 12.5,
      fontWeight: 900,
      disabled: sideClaimed,
      vertical: true,
    });
    if (!sideClaimed) {
      app.hits.addHit('tt-sidebar-cta', bx, cy, bw, 44, () => {
        app.audio.playClick();
        set.sidebarClicked = true;
        app.persistSettings();
        if (sideReady) {
          grantSidebarPerkReward(app);
        } else {
          void openSidebarMission().then((res) => {
            if (res.reason === 'in_flight') return;
            if (res.ok && res.returnedFromSidebar) {
              grantSidebarPerkReward(app);
            } else if (!res.ok && !res.cancelled && res.reason === 'unsupported') {
              modal.notice = app.tr('tt.sidebar_unsupported');
              app.markDirty();
            } else {
              modal.notice = app.tr('tt.sidebar_hint');
              app.markDirty();
            }
          });
        }
      });
    }
  } else {
    if (showDualDay2) {
      drawAdRowButton(
        ctx,
        app,
        'tt-day2-2x',
        bx,
        cy,
        bw,
        42,
        app.tr('tt.day2_claim_2x', { packs: packs * 2 }),
        '2× AD',
        false,
        0,
        app.viewport.height,
        () => {
          app.audio.playClick();
          app.triggerRewardedAd(
            'day2_double',
            () => {
              set.day2Claimed = true;
              app.persistSettings();
              app.engine.claimDay2Reward(true);
              app.closeModal();
            },
            {
              rewardBadges: [
                `+${packs * 2} ${app.tr('nav.packs')}`,
                `+${fmtCompact(gold * 2)}G`,
              ],
            }
          );
        }
      );
      cy += 42 + 10;
      drawGlossyButton(ctx, bx, cy, bw, 44, {
        label: app.tr('tt.day2_claim', { packs, gold: fmtCompact(gold) }),
        colors: ['#1ea34e', '#15803d'],
        textColor: '#ffffff',
        radius: 11,
        fontSize: 12.5,
        fontWeight: 900,
        vertical: true,
      });
      app.hits.addHit('tt-day2-1x', bx, cy, bw, 44, () => {
        set.day2Claimed = true;
        app.persistSettings();
        app.engine.claimDay2Reward(false);
        app.audio.playQuestClaim();
        app.closeModal();
        app.showToast(app.tr('tt.day2_claimed_toast'), 'rgba(251, 191, 36, 0.9)');
        app.saveNow(false);
      });
    } else {
      drawGlossyButton(ctx, bx, cy, bw, 44, {
        label: set.day2Claimed ? app.tr('tt.day2_done') : app.tr('tt.day2_tomorrow'),
        colors: ['#cbd5e1', '#94a3b8'],
        textColor: '#475569',
        radius: 11,
        fontSize: 12.5,
        fontWeight: 900,
        disabled: true,
        vertical: true,
      });
    }
  }
}

// ============================================================================
// 9. 7-DAY DAILY CHECK-IN CELEBRATORY PACK CLAIM SHEET (`daily_checkin`)
// ============================================================================

function drawMiniHeroFoilPack(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  packs: number,
  timeSec: number
): void {
  const pw = 54;
  const ph = 74;
  const bob = Math.sin(timeSec * 3.4) * 1.5;

  ctx.save();
  ctx.translate(cx, cy + bob);

  // Soft warm golden glow aura behind foil booster pack
  const aura = ctx.createRadialGradient(0, 0, 6, 0, 0, 46);
  aura.addColorStop(0, 'rgba(254, 240, 138, 0.58)');
  aura.addColorStop(0.55, 'rgba(245, 158, 11, 0.24)');
  aura.addColorStop(1, 'rgba(245, 158, 11, 0)');
  ctx.fillStyle = aura;
  ctx.beginPath();
  ctx.arc(0, 0, 46, 0, Math.PI * 2);
  ctx.fill();

  ctx.rotate(-0.09);

  // Drop shadow + metallic golden foil wrapper
  ctx.shadowColor = 'rgba(0, 0, 0, 0.52)';
  ctx.shadowBlur = 14;
  ctx.shadowOffsetY = 6;
  const foil = ctx.createLinearGradient(-pw * 0.5, -ph * 0.5, pw * 0.5, ph * 0.5);
  foil.addColorStop(0, '#FEF08A');
  foil.addColorStop(0.28, '#F59E0B');
  foil.addColorStop(0.62, '#B45309');
  foil.addColorStop(0.85, '#FBBF24');
  foil.addColorStop(1, '#FEF9C3');
  ctx.fillStyle = foil;
  ctx.beginPath();
  ctx.roundRect(-pw * 0.5, -ph * 0.5, pw, ph, 7);
  ctx.fill();

  ctx.shadowColor = 'transparent';
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;

  // Clip inside foil pack for crimped edges, diagonal holographic sheen & center crest
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(-pw * 0.5, -ph * 0.5, pw, ph, 7);
  ctx.clip();

  // Top & bottom metallic crimp bands
  ctx.fillStyle = 'rgba(120, 53, 15, 0.45)';
  ctx.fillRect(-pw * 0.5, -ph * 0.5, pw, 9);
  ctx.fillRect(-pw * 0.5, ph * 0.5 - 9, pw, 9);
  ctx.strokeStyle = 'rgba(254, 249, 195, 0.65)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(-pw * 0.5, -ph * 0.5 + 9);
  ctx.lineTo(pw * 0.5, -ph * 0.5 + 9);
  ctx.moveTo(-pw * 0.5, ph * 0.5 - 9);
  ctx.lineTo(pw * 0.5, ph * 0.5 - 9);
  ctx.stroke();

  // Royal obsidian inner frame panel
  ctx.fillStyle = '#1C1427';
  ctx.beginPath();
  ctx.roundRect(-pw * 0.5 + 5, -ph * 0.5 + 13, pw - 10, ph - 26, 4);
  ctx.fill();
  ctx.strokeStyle = '#FDE047';
  ctx.lineWidth = 1.2;
  ctx.stroke();

  // Center golden star emblem
  drawVectorIcon(ctx, 'star', 0, -2, 22, '#FDE047', 1.6);
  drawVectorIcon(ctx, 'sparkle', 0, -2, 10, '#FFFBEB', 1.4);

  // Diagonal holographic foil sheen streak
  const sheen = ctx.createLinearGradient(-pw * 0.7, -ph * 0.3, pw * 0.7, ph * 0.3);
  sheen.addColorStop(0.25, 'rgba(255, 255, 255, 0)');
  sheen.addColorStop(0.48, 'rgba(255, 255, 255, 0.38)');
  sheen.addColorStop(0.62, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = sheen;
  ctx.fillRect(-pw * 0.5, -ph * 0.5, pw, ph);
  ctx.restore();

  // Crisp bright outer foil border
  ctx.strokeStyle = '#FEF9C3';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(-pw * 0.5 + 0.75, -ph * 0.5 + 0.75, pw - 1.5, ph - 1.5, 6.25);
  ctx.stroke();

  // Quantity pill badge (`×2`) overlapping bottom-right of foil pack
  ctx.rotate(0.09);
  const qtyTxt = `×${packs}`;
  ctx.font = fontSpec(900, 11.5);
  const qw = Math.max(28, Math.ceil(ctx.measureText(qtyTxt).width) + 12);
  const qh = 20;
  const qx = pw * 0.5 - qw * 0.62;
  const qy = ph * 0.5 - qh * 0.72;
  drawLinearPill(ctx, qx, qy, qw, qh, ['#EF4444', '#B91C1C'], {
    radius: 10,
    borderColor: '#FEF08A',
    borderWidth: 1.6,
    shadowColor: 'rgba(0, 0, 0, 0.45)',
    shadowBlur: 6,
    shadowOffsetY: 2,
  });
  ctx.fillStyle = '#FFFFFF';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(qtyTxt, qx + qw * 0.5, qy + qh * 0.5 + 0.5);

  ctx.restore();
}

function renderDailyCheckInModal(
  ctx: CanvasRenderingContext2D,
  app: NativeAppContext,
  modal: Extract<NonNullable<NativeAppContext['activeModal']>, { kind: 'daily_checkin' }>
): void {
  drawBackdrop(ctx, app, 'checkin-backdrop', true);
  const s = app.state;
  const set = app.settings;
  const timeSec = app.fx.timeSec;
  const ageMul = AGES[s.ageIndex]?.popMultiplier ?? 1;
  const activeDay = Math.max(1, Math.min(7, modal.day || 1));
  const claimed = Boolean(modal.alreadyClaimed || set.todayCheckedIn);
  const todayTier = DAILY_CHECKIN_REWARDS[activeDay - 1] ?? DAILY_CHECKIN_REWARDS[0];
  const rewardPacks = todayTier.packs;
  const rewardGold = Math.round(todayTier.gold * ageMul);

  const adsEnabled = isRewardedAdUiEnabled();
  const heroH = 114;
  const row1H = 68;
  const row2H = 68;
  const ctaBlockH = claimed ? 46 : adsEnabled ? 48 + 10 + 42 : 48;
  const contentH = 12 + heroH + 12 + row1H + 8 + row2H + 14 + ctaBlockH;

  const frame = drawBottomSheetFrame(ctx, app, app.tr('checkin.kicker'), contentH, {
    icon: 'gift',
    titleColor: '#b45309',
    borderColor: '#f59e0b',
    headerBg: '#fffbeb',
  });

  const scrollKey = 'modal:daily_checkin';
  const scrollRect = { x: frame.sheetX, y: frame.bodyY, w: frame.sheetW, h: frame.bodyH };
  const scrollState = app.scrolls.configure(scrollKey, scrollRect, contentH + frame.bottomPad);
  const clipMinY = frame.bodyY;
  const clipMaxY = frame.bodyY + frame.bodyH;

  ctx.save();
  ctx.beginPath();
  ctx.rect(frame.sheetX, frame.bodyY, frame.sheetW, frame.bodyH);
  ctx.clip();

  const cx = frame.sheetW * 0.5;
  const bx = frame.bodyX;
  const bw = frame.bodyW;
  let cy = frame.bodyY + 12 - scrollState.offset;

  // ── 1. RADIANT DARK-OBSIDIAN & GOLD HERO PACK SHOWCASE BANNER ──
  ctx.save();
  const heroR = 16;
  const heroBg = ctx.createLinearGradient(bx, cy, bx + bw, cy + heroH);
  heroBg.addColorStop(0, '#191326');
  heroBg.addColorStop(0.52, '#2B1B12');
  heroBg.addColorStop(1, '#1A1222');

  ctx.shadowColor = 'rgba(180, 83, 9, 0.34)';
  ctx.shadowBlur = 18;
  ctx.shadowOffsetY = 5;
  ctx.fillStyle = heroBg;
  ctx.beginPath();
  ctx.roundRect(bx, cy, bw, heroH, heroR);
  ctx.fill();

  ctx.shadowColor = 'transparent';
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;

  // Clipped radial golden sunburst & sparkling stars inside banner
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(bx, cy, bw, heroH, heroR);
  ctx.clip();

  const packCx = bx + 50;
  const packCy = cy + heroH * 0.52;

  // Warm radial golden glow behind pack
  const radGlow = ctx.createRadialGradient(packCx, packCy, 8, packCx, packCy, 155);
  radGlow.addColorStop(0, 'rgba(251, 191, 36, 0.38)');
  radGlow.addColorStop(0.45, 'rgba(217, 119, 6, 0.14)');
  radGlow.addColorStop(1, 'rgba(25, 19, 38, 0)');
  ctx.fillStyle = radGlow;
  ctx.fillRect(bx, cy, bw, heroH);

  // 12-ray golden sunburst radiating from behind booster pack
  ctx.save();
  ctx.translate(packCx, packCy);
  const rayCount = 12;
  for (let i = 0; i < rayCount; i++) {
    const a0 = (i / rayCount) * Math.PI * 2 + timeSec * 0.12;
    const a1 = a0 + Math.PI / rayCount * 0.42;
    ctx.fillStyle = 'rgba(253, 224, 71, 0.10)';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(a0) * 190, Math.sin(a0) * 190);
    ctx.lineTo(Math.cos(a1) * 190, Math.sin(a1) * 190);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // Crisp golden sparkles across the banner
  drawVectorIcon(ctx, 'sparkle', bx + 18, cy + 20, 10, 'rgba(254, 240, 138, 0.85)', 1.2);
  drawVectorIcon(ctx, 'sparkle', bx + 84, cy + 24, 8, 'rgba(251, 191, 36, 0.80)', 1.2);
  drawVectorIcon(ctx, 'sparkle', bx + bw - 22, cy + 20, 11, 'rgba(254, 240, 138, 0.85)', 1.2);
  drawVectorIcon(ctx, 'sparkle', bx + bw - 38, cy + heroH - 18, 8, 'rgba(251, 191, 36, 0.72)', 1.2);
  ctx.restore();

  // Crisp bright golden border around hero banner
  ctx.strokeStyle = '#FBBF24';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.roundRect(bx + 0.9, cy + 0.9, bw - 1.8, heroH - 1.8, heroR - 0.9);
  ctx.stroke();

  // Left: Metallic Golden Foil Booster Pack Graphic
  drawMiniHeroFoilPack(ctx, packCx, packCy, rewardPacks, timeSec);

  // Right: Celebratory Kicker + Bold Golden Headline + Gold Bonus Pill
  const textX = bx + 98;
  const textMaxW = bw - 110;

  // Top ribbon kicker pill
  const kickerTxt =
    modal.fromSidebar && isTikTokRetentionUiVisible()
      ? app.tr('checkin.hero_kicker_sidebar', { day: activeDay })
      : app.tr('checkin.hero_kicker', { day: activeDay });
  ctx.font = fontSpec(900, 9.2);
  const kickTrunc = truncateText(ctx, kickerTxt, textMaxW - 14);
  const kickW = Math.min(textMaxW, Math.ceil(ctx.measureText(kickTrunc).width) + 14);
  drawLinearPill(ctx, textX, cy + 12, kickW, 18, ['rgba(245, 158, 11, 0.34)', 'rgba(180, 83, 9, 0.28)'], {
    radius: 9,
    borderColor: 'rgba(253, 224, 71, 0.65)',
    borderWidth: 1,
  });
  ctx.fillStyle = '#FEF08A';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(kickTrunc, textX + 7, cy + 21.5);

  // Bold high-impact headline (`FREE +2 HUMANITY PACKS!` / `免费领 +2 全人类卡包！`)
  const heroHeadline = claimed
    ? app.tr('checkin.hero_claimed_headline', { packs: rewardPacks })
    : app.tr('checkin.hero_headline', { packs: rewardPacks });
  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.65)';
  ctx.shadowBlur = 6;
  ctx.shadowOffsetY = 2;
  const hlUsedH = drawWrappedText(ctx, heroHeadline, textX, cy + 35, textMaxW, 19.5, {
    font: fontSpec(900, 15.5),
    color: '#FFFBEB',
    maxLines: 2,
  });
  ctx.restore();

  // Bottom row inside banner: Gold bonus pill + Day streak tag
  const pillRowY = Math.min(cy + heroH - 28, cy + 38 + hlUsedH + 4);
  const goldPillTxt = app.tr('checkin.hero_gold_pill', { gold: fmtCompact(rewardGold) });
  ctx.font = fontSpec(900, 9.6);
  const goldTxtW = Math.ceil(ctx.measureText(goldPillTxt).width);
  const goldPillW = Math.min(textMaxW - 54, goldTxtW + 24);
  drawLinearPill(ctx, textX, pillRowY, goldPillW, 20, ['#FEF08A', '#F59E0B'], {
    radius: 10,
    borderColor: '#FFFBEB',
    borderWidth: 1,
  });
  drawVectorIcon(ctx, 'coin', textX + 10.5, pillRowY + 10, 11, '#78350F', 2);
  ctx.fillStyle = '#451A03';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(truncateText(ctx, goldPillTxt, goldPillW - 21), textX + 18, pillRowY + 10.5);

  // Subtle Day progress tag beside Gold pill
  const dayProgTxt = app.tr('checkin.day_progress', { day: activeDay });
  ctx.font = fontSpec(800, 9.2);
  const dpW = Math.ceil(ctx.measureText(dayProgTxt).width) + 12;
  const dpX = textX + goldPillW + 6;
  if (dpX + dpW <= bx + bw - 8) {
    drawLinearPill(ctx, dpX, pillRowY, dpW, 20, ['rgba(255, 255, 255, 0.14)', 'rgba(255, 255, 255, 0.08)'], {
      radius: 10,
      borderColor: 'rgba(255, 255, 255, 0.25)',
      borderWidth: 1,
    });
    ctx.fillStyle = '#E2E8F0';
    ctx.textAlign = 'center';
    ctx.fillText(dayProgTxt, dpX + dpW * 0.5, pillRowY + 10.5);
  }
  ctx.restore();

  cy += heroH + 12;

  // ── 2. CLEAN 7-DAY CALENDAR STRIP (TODAY GLOWING GOLD + `READY / 可领` PILL!) ──
  const drawDayCell = (
    tier: (typeof DAILY_CHECKIN_REWARDS)[number],
    x: number,
    y: number,
    w: number,
    h: number
  ) => {
    const isPast = tier.day < activeDay || (claimed && tier.day === activeDay);
    const isToday = !claimed && tier.day === activeDay;
    const isGrand = Boolean(tier.isGrand);

    drawShadowCard(ctx, x, y, w, h, {
      bg: isToday ? '#fffbeb' : isPast ? '#f0fdf4' : isGrand ? '#fef9e7' : '#ffffff',
      borderColor: isToday ? '#f59e0b' : isPast ? '#4ade80' : isGrand ? '#eab308' : '#e4ddd0',
      borderWidth: isToday ? 2.2 : 1.1,
      radius: 11,
      shadowColor: isToday ? 'rgba(245, 158, 11, 0.34)' : 'rgba(24, 32, 47, 0.04)',
      shadowBlur: isToday ? 12 : 4,
      shadowOffsetY: 2,
    });

    // Top day label OR glowing `READY / 可领` pill for TODAY
    if (isToday) {
      const readyTxt = `${app.tr('checkin.today')} · ${app.tr('checkin.ready_tag')}`;
      ctx.font = fontSpec(900, 8.2);
      const pillW = Math.min(w - 6, Math.ceil(ctx.measureText(readyTxt).width) + 10);
      const pillX = x + (w - pillW) * 0.5;
      drawLinearPill(ctx, pillX, y + 4.5, pillW, 14.5, ['#F59E0B', '#D97706'], {
        radius: 7.25,
      });
      ctx.fillStyle = '#FFFFFF';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(truncateText(ctx, readyTxt, pillW - 4), x + w * 0.5, y + 12);
    } else {
      const topLabel = app.tr('checkin.day_short', { day: tier.day });
      ctx.font = fontSpec(900, 8.8);
      ctx.fillStyle = isPast ? '#15803d' : isGrand ? '#b45309' : '#64748b';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillText(topLabel, x + w * 0.5, y + 7);
    }

    // Reward value (`+2P` / `✓` / `★ +6P`)
    ctx.font = fontSpec(900, isGrand ? 14.5 : isToday ? 13.5 : 12.5);
    ctx.fillStyle = isPast ? '#15803d' : isToday || isGrand ? '#b45309' : UI_COLORS.ink;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    const mainTxt = isPast
      ? '✓'
      : isGrand
      ? `★ +${tier.packs}P`
      : `+${tier.packs}P`;
    ctx.fillText(mainTxt, x + w * 0.5, y + 25);

    // Gold subtext
    ctx.font = fontSpec(700, 9);
    ctx.fillStyle = isPast ? '#16a34a' : '#9a5d0a';
    const subGold = `+${fmtCompact(Math.round(tier.gold * ageMul))}G`;
    ctx.fillText(subGold, x + w * 0.5, y + 48);
  };

  // Row 1: Days 1..4
  const gap = 7;
  const col4W = (bw - gap * 3) / 4;
  for (let i = 0; i < 4; i++) {
    drawDayCell(DAILY_CHECKIN_REWARDS[i], bx + i * (col4W + gap), cy, col4W, row1H);
  }
  cy += row1H + 8;

  // Row 2: Days 5, 6 (1 col each) + Day 7 Grand Chest (2 cols wide!)
  drawDayCell(DAILY_CHECKIN_REWARDS[4], bx, cy, col4W, row2H);
  drawDayCell(DAILY_CHECKIN_REWARDS[5], bx + (col4W + gap), cy, col4W, row2H);
  drawDayCell(DAILY_CHECKIN_REWARDS[6], bx + 2 * (col4W + gap), cy, col4W * 2 + gap, row2H);
  cy += row2H + 14;

  const grantCheckIn = (mult: 1 | 2) => {
    commitDailyCheckIn(set);
    const totalPacks = rewardPacks * mult;
    const totalGold = rewardGold * mult;
    app.state.packsAvailable += totalPacks;
    app.state.gold += totalGold;
    app.engine.recomputeDerived();
    app.saveNow(false);
    app.spawnParticles(cx, app.viewport.height * 0.45, 32, ['#fde047', '#f59e0b', '#4ade80', '#ffffff'], 195);
    app.spawnFloatText(
      cx,
      app.viewport.height * 0.44,
      `+${totalPacks}P · +${fmtCompact(totalGold)}G`,
      '#fde047',
      1.2
    );
  };

  // ── 3. PROMINENT OVERSIZED EMERALD-GOLD CLAIM CTA + SLEEK AD 2× BUTTON ──
  if (!claimed) {
    drawGlossyButton(ctx, bx, cy, bw, 48, {
      label: app.tr('checkin.claim_big', { packs: rewardPacks }),
      sublabel: app.tr('checkin.claim_big_sub', { gold: fmtCompact(rewardGold) }),
      sublabelColor: 'rgba(255, 251, 235, 0.90)',
      colors: ['#22C55E', '#16A34A', '#15803D'],
      textColor: '#FFFFFF',
      borderColor: '#FEF08A',
      glowColor: 'rgba(22, 163, 74, 0.48)',
      glowBlur: 16,
      radius: 13,
      fontSize: 14.5,
      fontWeight: 900,
      icon: 'gift',
      iconSize: 16,
      vertical: true,
    });
    const hit1Top = Math.max(clipMinY, cy);
    const hit1Bot = Math.min(clipMaxY, cy + 48);
    if (hit1Bot > hit1Top + 4) {
      app.hits.addHit('checkin-claim-1x', bx, hit1Top, bw, hit1Bot - hit1Top, () => {
        app.audio.playQuestClaim();
        grantCheckIn(1);
        app.closeModal();
      });
    }
    if (adsEnabled) {
      cy += 48 + 10;

      drawAdRowButton(
        ctx,
        app,
        'checkin-claim-2x',
        bx,
        cy,
        bw,
        42,
        app.tr('checkin.claim_2x_big', { packs: rewardPacks * 2, gold: fmtCompact(rewardGold * 2) }),
        '▶ 2× AD',
        false,
        clipMinY,
        clipMaxY,
        () => {
          app.audio.playClick();
          app.triggerRewardedAd(
            'day2_double',
            () => {
              app.closeModal();
              grantCheckIn(2);
            },
            {
              rewardBadges: [
                app.tr('ad_reward.checkin_2x'),
                `+${rewardPacks * 2} ${app.tr('nav.packs')}`,
                `+${fmtCompact(rewardGold * 2)}G`,
              ],
            }
          );
        }
      );
    }
  } else {
    drawGlossyButton(ctx, bx, cy, bw, 46, {
      label: app.tr('checkin.done'),
      colors: ['#22c55e', '#15803d'],
      textColor: '#ffffff',
      borderColor: '#bbf7d0',
      radius: 12,
      fontSize: 13,
      fontWeight: 900,
      icon: 'check',
      iconSize: 14,
      vertical: true,
    });
    const doneTop = Math.max(clipMinY, cy);
    const doneBot = Math.min(clipMaxY, cy + 46);
    if (doneBot > doneTop + 4) {
      app.hits.addHit('checkin-done-close', bx, doneTop, bw, doneBot - doneTop, () => {
        app.audio.playClick();
        app.closeModal();
      });
    }
  }

  app.scrolls.drawScrollbar(ctx, scrollKey);
  ctx.restore();
}

// ============================================================================
// 10. REWARDED AD FEEDBACK BOTTOM SHEET (`ad_result`: success | cancelled | failed)
// ============================================================================

function renderAdResultModal(
  ctx: CanvasRenderingContext2D,
  app: NativeAppContext,
  modal: Extract<NonNullable<NativeAppContext['activeModal']>, { kind: 'ad_result' }>
): void {
  drawBackdrop(ctx, app, 'ad-result-backdrop', true);

  const isSuccess = modal.status === 'success';
  const isCancelled = modal.status === 'cancelled';

  const headerTitle =
    modal.title ??
    (isSuccess
      ? app.tr('ad_result.success_title')
      : isCancelled
      ? app.tr('ad_result.cancelled_title')
      : app.tr('ad_result.failed_title'));

  const bodyText =
    modal.subtitle ??
    (isSuccess
      ? app.tr('ad_result.success_sub')
      : isCancelled
      ? app.tr('ad_result.cancelled_body')
      : modal.reason === 'busy'
      ? app.tr('ad_result.failed_busy')
      : app.tr('ad_result.failed_body'));

  const badges = isSuccess && modal.rewardBadges && modal.rewardBadges.length > 0 ? modal.rewardBadges : [];
  const textW = app.viewport.width - 36;
  ctx.font = fontSpec(600, 11.2);
  const bodyLines = wrapTextLines(ctx, bodyText, textW, 3);

  // Measure wrapped reward badge rows for exact adaptive height
  const badgeH = 30;
  const badgeGap = 8;
  let badgeRows = 0;
  const badgeWidths: number[] = [];
  if (badges.length > 0) {
    ctx.font = fontSpec(900, 11.5);
    badgeRows = 1;
    let curRowW = 0;
    for (const b of badges) {
      const bwItem = Math.min(textW, Math.ceil(ctx.measureText(b).width) + 26);
      badgeWidths.push(bwItem);
      if (curRowW > 0 && curRowW + badgeGap + bwItem > textW) {
        badgeRows += 1;
        curRowW = bwItem;
      } else {
        curRowW = curRowW === 0 ? bwItem : curRowW + badgeGap + bwItem;
      }
    }
  }

  const iconBlockH = 54;
  const badgeBlockH = badgeRows > 0 ? badgeRows * badgeH + (badgeRows - 1) * badgeGap + 14 : 0;
  const reasonNoteH = !isSuccess && !isCancelled && modal.reason && modal.reason !== 'busy' ? 18 : 0;
  const contentH = 14 + iconBlockH + 10 + bodyLines.length * 16 + 12 + badgeBlockH + reasonNoteH + 44;

  const frame = drawBottomSheetFrame(ctx, app, headerTitle, contentH, {
    titleColor: isSuccess ? '#b45309' : isCancelled ? '#b45309' : '#334155',
    borderColor: isSuccess ? '#f59e0b' : isCancelled ? '#fbbf24' : '#94a3b8',
    headerBg: isSuccess ? '#fffbeb' : isCancelled ? '#fefce8' : '#f1f5f9',
  });

  const cx = frame.sheetW * 0.5;
  const bx = frame.bodyX;
  const bw = frame.bodyW;
  let cy = frame.bodyY + 14;

  // Celebratory / Status Emblem Circle
  const orbR = 25;
  const orbCy = cy + orbR;
  ctx.save();
  if (isSuccess) {
    const g = ctx.createRadialGradient(cx, orbCy - 4, 4, cx, orbCy, orbR);
    g.addColorStop(0, '#fef08a');
    g.addColorStop(0.55, '#f59e0b');
    g.addColorStop(1, '#d97706');
    ctx.shadowColor = 'rgba(245, 158, 11, 0.45)';
    ctx.shadowBlur = 16;
    ctx.fillStyle = g;
  } else if (isCancelled) {
    ctx.fillStyle = '#fef3c7';
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 2;
  } else {
    ctx.fillStyle = '#e2e8f0';
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 2;
  }
  ctx.beginPath();
  ctx.arc(cx, orbCy, orbR, 0, Math.PI * 2);
  ctx.fill();
  if (!isSuccess) ctx.stroke();
  ctx.restore();

  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = fontSpec(900, isSuccess ? 22 : 20);
  ctx.fillStyle = isSuccess ? '#1c1306' : isCancelled ? '#b45309' : '#475569';
  ctx.fillText(isSuccess ? '✦' : isCancelled ? '!' : '✕', cx, orbCy + 1);
  ctx.restore();
  cy += iconBlockH + 10;

  // Message copy
  cy += drawWrappedText(ctx, bodyText, cx, cy, textW, 16, {
    align: 'center',
    color: '#475569',
    font: fontSpec(600, 11.2),
    maxLines: 3,
  });
  cy += 12;

  // Reward Badge Pills (for success)
  if (badges.length > 0) {
    // Group badges into centered rows
    const rows: Array<{ items: Array<{ text: string; w: number }>; totalW: number }> = [];
    let current: Array<{ text: string; w: number }> = [];
    let curW = 0;
    for (let i = 0; i < badges.length; i++) {
      const item = { text: badges[i], w: badgeWidths[i] };
      if (current.length > 0 && curW + badgeGap + item.w > textW) {
        rows.push({ items: current, totalW: curW });
        current = [item];
        curW = item.w;
      } else {
        current.push(item);
        curW = current.length === 1 ? item.w : curW + badgeGap + item.w;
      }
    }
    if (current.length > 0) rows.push({ items: current, totalW: curW });

    for (const row of rows) {
      let rx = cx - row.totalW * 0.5;
      for (const item of row.items) {
        drawLinearPill(ctx, rx, cy, item.w, badgeH, ['#fffbeb', '#fef3c7'], {
          radius: 15,
          borderColor: '#f59e0b',
          borderWidth: 1.5,
          shadowColor: 'rgba(245, 158, 11, 0.16)',
          shadowBlur: 6,
          shadowOffsetY: 2,
        });
        ctx.font = fontSpec(900, 11.5);
        ctx.fillStyle = '#92400e';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(item.text, rx + item.w * 0.5, cy + badgeH * 0.5 + 0.5);
        rx += item.w + badgeGap;
      }
      cy += badgeH + badgeGap;
    }
    cy += 6;
  }

  if (reasonNoteH > 0 && modal.reason) {
    ctx.font = fontSpec(600, 9.5);
    ctx.fillStyle = '#94a3b8';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText(truncateText(ctx, `(${modal.reason})`, bw), cx, cy);
    cy += reasonNoteH;
  }

  // Action Buttons
  if (isSuccess) {
    drawGlossyButton(ctx, bx, cy, bw, 44, {
      label: app.tr('ad_result.success_cta'),
      colors: ['#22c55e', '#15803d'],
      textColor: '#ffffff',
      borderColor: '#bbf7d0',
      glowColor: 'rgba(21, 128, 61, 0.34)',
      glowBlur: 12,
      radius: 11,
      fontSize: 13.5,
      fontWeight: 900,
      vertical: true,
    });
    app.hits.addHit('ad-result-ok', bx, cy, bw, 44, () => {
      app.audio.playClick();
      app.closeModal();
    });
  } else {
    const hasRetry = typeof modal.onRetry === 'function';
    if (hasRetry) {
      const gapBtn = 10;
      const leftW = Math.round((bw - gapBtn) * 0.42);
      const rightW = bw - gapBtn - leftW;

      drawShadowCard(ctx, bx, cy, leftW, 44, {
        bg: '#ffffff',
        borderColor: '#cbd5e1',
        borderWidth: 1.2,
        radius: 11,
        shadowBlur: 4,
      });
      ctx.font = fontSpec(800, 12);
      ctx.fillStyle = '#475569';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(
        app.tr(isCancelled ? 'ad_result.cancel' : 'ad_result.close'),
        bx + leftW * 0.5,
        cy + 22.5
      );
      app.hits.addHit('ad-result-close', bx, cy, leftW, 44, () => {
        app.audio.playClick();
        app.closeModal();
      });

      const retryX = bx + leftW + gapBtn;
      drawGlossyButton(ctx, retryX, cy, rightW, 44, {
        label: app.tr(isCancelled ? 'ad_result.cancelled_retry' : 'ad_result.failed_retry'),
        colors: isCancelled ? ['#f59e0b', '#d97706'] : ['#2563eb', '#1d4ed8'],
        textColor: '#ffffff',
        borderColor: isCancelled ? '#fef08a' : '#bfdbfe',
        radius: 11,
        fontSize: 12.5,
        fontWeight: 900,
        vertical: true,
      });
      app.hits.addHit('ad-result-retry', retryX, cy, rightW, 44, () => {
        app.audio.playClick();
        const retry = modal.onRetry;
        app.closeModal();
        retry?.();
      });
    } else {
      drawGlossyButton(ctx, bx, cy, bw, 44, {
        label: app.tr('ad_result.close'),
        colors: ['#475569', '#334155'],
        textColor: '#ffffff',
        radius: 11,
        fontSize: 12.5,
        fontWeight: 900,
        vertical: true,
      });
      app.hits.addHit('ad-result-close', bx, cy, bw, 44, () => {
        app.audio.playClick();
        app.closeModal();
      });
    }
  }
}

// ============================================================================
// 11. MOCK AD COUNTDOWN BOTTOM SHEET (WEB PREVIEW FALLBACK)
// ============================================================================

function renderMockAdModal(
  ctx: CanvasRenderingContext2D,
  app: NativeAppContext,
  modal: Extract<NonNullable<NativeAppContext['activeModal']>, { kind: 'mockAd' }>
): void {
  drawBackdrop(ctx, app, 'mockad-backdrop', false);

  const contentH = 18 + 26 + 20 + 10 + 10;
  const frame = drawBottomSheetFrame(ctx, app, app.tr('tt.ad_title'), contentH, {
    titleColor: '#2563eb',
    borderColor: '#60a5fa',
    headerBg: '#eff6ff',
    hideClose: true,
  });

  const cx = frame.sheetW * 0.5;
  let cy = frame.bodyY + 18;

  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.font = fontSpec(900, 16);
  ctx.fillStyle = UI_COLORS.ink;
  ctx.fillText(app.tr('tt.ad_playing', { secs: Math.max(1, Math.ceil(modal.secsLeft)) }), cx, cy);
  cy += 34;

  const barW = frame.bodyW - 16;
  const barX = frame.bodyX + 8;
  fillRoundRect(ctx, barX, cy, barW, 8, 4, '#e2e8f0');
  const prog = Math.max(0.05, Math.min(1, 1 - modal.secsLeft / 2.2));
  drawLinearPill(ctx, barX, cy, barW * prog, 8, ['#2563eb', '#38bdf8'], { radius: 4 });
}

// ============================================================================
// 12. FIRST ETERNAL SPIRIT ASCENSION GUIDANCE BOTTOM SHEET (`spirit_ascension`)
// ============================================================================

function renderSpiritAscensionModal(
  ctx: CanvasRenderingContext2D,
  app: NativeAppContext,
  modal: Extract<NonNullable<NativeAppContext['activeModal']>, { kind: 'spirit_ascension' }>
): void {
  const spirit =
    app.state.heroicSpirits.find((c) => c.uid === modal.spiritUid) ??
    app.state.heroicSpirits[app.state.heroicSpirits.length - 1] ??
    null;

  const acknowledgeSpiritGuide = () => {
    app.settings.firstSpiritGuideShown = true;
    app.persistSettings();
    app.engine.clearNewlyAscendedSpirit();
  };

  if (!spirit) {
    acknowledgeSpiritGuide();
    app.closeModal();
    return;
  }

  const dismissGuide = () => {
    acknowledgeSpiritGuide();
    app.closeModal();
    app.saveNow(false);
  };

  drawBackdrop(ctx, app, 'spirit-ascension-backdrop', true, dismissGuide);

  const bwPre = app.viewport.width - 28;
  const cardPadX = 11;
  const cardPadY = 9;
  const badgeColW = 34;
  const cardTextW = Math.max(120, bwPre - cardPadX * 2 - badgeColW);

  const c1Title = app.tr('spirit_guide.card1_title');
  const c1Body = app.tr('spirit_guide.card1_body');
  const c2Title = app.tr('spirit_guide.card2_title');
  const c2Body = app.tr('spirit_guide.card2_body');
  const c3Title = app.tr('spirit_guide.card3_title');
  const skillName = spirit.activeSkill
    ? app.t(spirit.activeSkill.name)
    : app.t(spirit.trait.name);
  const skillDesc = spirit.activeSkill
    ? `${app.t(spirit.activeSkill.desc)} · ${app.tr('spirit_guide.counter_tip')}`
    : app.t(spirit.trait.desc);

  // Measure exact wrapped heights so EN / ZH / ES never clip or overlap
  ctx.font = fontSpec(600, 10.4);
  const c1Lines = wrapTextLines(ctx, c1Body, cardTextW, 3);
  const c2Lines = wrapTextLines(ctx, c2Body, cardTextW, 3);
  const c3DescLines = wrapTextLines(ctx, skillDesc, cardTextW, 3);
  ctx.font = fontSpec(900, 11.2);
  const c3SkillLines = wrapTextLines(ctx, `✦ ${skillName}`, cardTextW, 2);

  const lineH = 14.5;
  const c1H = Math.max(54, cardPadY * 2 + 16 + 3 + c1Lines.length * lineH);
  const c2H = Math.max(54, cardPadY * 2 + 16 + 3 + c2Lines.length * lineH);
  const c3H = Math.max(
    64,
    cardPadY * 2 + 14 + 3 + c3SkillLines.length * 15 + 2 + c3DescLines.length * lineH
  );

  const bannerH = 128;
  const btnH = 44;
  const contentH = 12 + bannerH + 10 + c1H + 8 + c2H + 8 + c3H + 12 + btnH + 4;

  const frame = drawBottomSheetFrame(
    ctx,
    app,
    `✦ ${app.tr('spirit_guide.sheet_title')}`,
    contentH,
    {
      titleColor: '#92400e',
      borderColor: '#f59e0b',
      headerBg: '#fffbeb',
      onClose: () => {
        app.audio.playClick();
        dismissGuide();
      },
    }
  );

  const scrollKey = 'modal:spirit_ascension';
  const scrollState = app.scrolls.configure(
    scrollKey,
    { x: frame.sheetX, y: frame.bodyY, w: frame.sheetW, h: frame.bodyH },
    contentH + frame.bottomPad
  );

  const bx = frame.bodyX;
  const bw = frame.bodyW;
  const clipMinY = frame.bodyY;
  const clipMaxY = frame.bodyY + frame.bodyH;
  const tSec = app.fx.timeSec;

  ctx.save();
  ctx.beginPath();
  ctx.rect(frame.sheetX, frame.bodyY, frame.sheetW, frame.bodyH);
  ctx.clip();

  let cy = frame.bodyY + 12 - scrollState.offset;

  // ── 1. Radiant Obsidian-Gold Hero Banner ─────────────────────────────────
  ctx.save();
  const bGrad = ctx.createLinearGradient(bx, cy, bx + bw, cy + bannerH);
  bGrad.addColorStop(0, '#120d1d');
  bGrad.addColorStop(0.52, '#281908');
  bGrad.addColorStop(1, '#141022');
  ctx.shadowColor = 'rgba(180, 110, 12, 0.28)';
  ctx.shadowBlur = 18;
  ctx.shadowOffsetY = 5;
  ctx.fillStyle = bGrad;
  ctx.beginPath();
  ctx.roundRect(bx, cy, bw, bannerH, 16);
  ctx.fill();
  ctx.restore();

  // Clip animated sunburst rays & rising spirit sparkles strictly inside the banner
  const portW = 74;
  const portH = 102;
  const portX = bx + 12;
  const portY = cy + (bannerH - portH) * 0.5;
  const portCx = portX + portW * 0.5;
  const portCy = portY + portH * 0.5;

  ctx.save();
  ctx.beginPath();
  ctx.roundRect(bx, cy, bw, bannerH, 16);
  ctx.clip();

  // Golden radial halo behind portrait
  const haloGrad = ctx.createRadialGradient(portCx, portCy, 8, portCx, portCy, 118);
  haloGrad.addColorStop(0, 'rgba(253, 224, 71, 0.44)');
  haloGrad.addColorStop(0.45, 'rgba(245, 158, 11, 0.18)');
  haloGrad.addColorStop(1, 'rgba(245, 158, 11, 0)');
  ctx.fillStyle = haloGrad;
  ctx.fillRect(bx, cy, bw, bannerH);

  // Rotating golden sunburst rays
  const rayCount = 12;
  const baseAngle = tSec * 0.32;
  for (let i = 0; i < rayCount; i++) {
    const a0 = baseAngle + (i * Math.PI * 2) / rayCount;
    const a1 = a0 + 0.14;
    const rLen = 135;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(253, 224, 71, 0.10)' : 'rgba(251, 191, 36, 0.06)';
    ctx.beginPath();
    ctx.moveTo(portCx, portCy);
    ctx.lineTo(portCx + Math.cos(a0) * rLen, portCy + Math.sin(a0) * rLen);
    ctx.lineTo(portCx + Math.cos(a1) * rLen, portCy + Math.sin(a1) * rLen);
    ctx.closePath();
    ctx.fill();
  }

  // Animated rising golden spirit sparkles across banner
  for (let i = 0; i < 10; i++) {
    const prog = (tSec * (0.24 + (i % 3) * 0.09) + i * 0.17) % 1;
    const sx = bx + 16 + ((i * 41 + 19) % Math.max(40, Math.floor(bw - 32)));
    const sy = cy + bannerH - prog * (bannerH + 12);
    const alpha = Math.sin(prog * Math.PI) * 0.85;
    const sz = 2.2 + (i % 3) * 1.1;
    ctx.fillStyle = i % 2 === 0 ? `rgba(254, 240, 138, ${alpha.toFixed(2)})` : `rgba(251, 191, 36, ${alpha.toFixed(2)})`;
    ctx.beginPath();
    ctx.moveTo(sx, sy - sz);
    ctx.lineTo(sx + sz * 0.72, sy);
    ctx.lineTo(sx, sy + sz);
    ctx.lineTo(sx - sz * 0.72, sy);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // Banner golden border + top hairline glint
  ctx.save();
  ctx.strokeStyle = '#f59e0b';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.roundRect(bx + 0.8, cy + 0.8, bw - 1.6, bannerH - 1.6, 15.2);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(254, 240, 138, 0.45)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(bx + 20, cy + 2);
  ctx.lineTo(bx + bw - 20, cy + 2);
  ctx.stroke();
  ctx.restore();

  // Ascended Hero HD-2D Pixel Full-Body Portrait
  ctx.save();
  ctx.shadowColor = 'rgba(251, 191, 36, 0.55)';
  ctx.shadowBlur = 16;
  ctx.fillStyle = '#1b1424';
  ctx.beginPath();
  ctx.roundRect(portX, portY, portW, portH, 5);
  ctx.fill();
  ctx.restore();

  const assetImages = app.assets?.images ?? getAllAssets();
  const usePixelFullBody = hasPixelArchetypeImage(spirit, assetImages);
  const fullBody = usePixelFullBody
    ? renderPixelFullBodyCanvas(spirit, assetImages, 224, 280)
    : app.getPortraitCanvas(spirit, 'fullbody');
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(portX, portY, portW, portH, 5);
  ctx.clip();
  const fbW = fullBody.width || 224;
  const fbH = fullBody.height || 280;
  const fbScale = Math.max(portW / fbW, portH / fbH);
  const fdw = fbW * fbScale;
  const fdh = fbH * fbScale;
  ctx.imageSmoothingEnabled = !usePixelFullBody;
  ctx.drawImage(fullBody, portX + (portW - fdw) * 0.5, portY + (portH - fdh) * 0.5, fdw, fdh);
  ctx.restore();

  drawPixelOrnamentFrame(ctx, portX, portY, portW, portH, 'SS', {
    compact: true,
    pixelSize: 1.4,
    cornerStep: 2,
    innerInset: 2.5,
    showRivets: true,
    showFiligree: true,
    showInnerLine: true,
  });

  // Banner Right Column: Awakened Badge, Hero Name, Lifespan & Permanent Blessing
  const rx = portX + portW + 12;
  const rw = Math.max(100, bx + bw - 12 - rx);
  let ry = cy + 13;

  // Radiant golden badge pill
  const awakenLabel = `✦ ${app.tr('spirit_guide.awakened_badge')}`;
  ctx.font = fontSpec(900, 9.2);
  const awW = Math.min(rw, Math.ceil(ctx.measureText(awakenLabel).width) + 14);
  drawLinearPill(ctx, rx, ry, awW, 19, ['#f59e0b', '#fde047'], { radius: 9.5 });
  ctx.fillStyle = '#1c1306';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(truncateText(ctx, awakenLabel, awW - 8), rx + awW * 0.5, ry + 10);
  ry += 24;

  // Hero Name
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.font = fontSpec(900, 17);
  const heroNameStr = truncateText(ctx, app.t(spirit.name), rw);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.72)';
  ctx.fillText(heroNameStr, rx, ry + 1.2);
  ctx.fillStyle = '#ffffff';
  ctx.fillText(heroNameStr, rx, ry);
  ry += 22;

  // Lifespan & Eternal Spirit subtitle
  ctx.font = fontSpec(700, 10.4);
  ctx.fillStyle = '#fde68a';
  ctx.fillText(
    truncateText(ctx, app.tr('spirit_guide.lifespan_sub', { years: spirit.lifespan }), rw),
    rx,
    ry
  );
  ry += 18;

  // Permanent Pantheon Blessing Pill
  const blessText = `✦ ${app.t(spirit.trait.name)} · ${app.t(spirit.trait.desc)}`;
  const blessH = 26;
  ctx.save();
  ctx.fillStyle = 'rgba(251, 191, 36, 0.14)';
  ctx.strokeStyle = 'rgba(251, 191, 36, 0.42)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(rx, ry, rw, blessH, 8);
  ctx.fill();
  ctx.stroke();
  ctx.font = fontSpec(700, 9.4);
  ctx.fillStyle = '#fef3c7';
  ctx.textBaseline = 'middle';
  ctx.fillText(truncateText(ctx, blessText, rw - 12), rx + 7, ry + blessH * 0.5 + 0.5);
  ctx.restore();

  cy += bannerH + 10;

  // ── 2. Three Crisp, Scannable Guidance Cards ─────────────────────────────
  const drawGuideCard = (
    y: number,
    h: number,
    emblem: string,
    emblemColors: readonly string[],
    emblemFg: string,
    title: string,
    lines: string[],
    opts: { highlight?: boolean; skillHeaderLines?: string[] } = {}
  ) => {
    if (opts.highlight) {
      drawLinearPill(ctx, bx, y, bw, h, ['#fffbeb', '#fef3c7'], {
        radius: 13,
        borderColor: '#f59e0b',
        borderWidth: 1.5,
        shadowColor: 'rgba(245, 158, 11, 0.14)',
        shadowBlur: 10,
        shadowOffsetY: 3,
      });
    } else {
      drawShadowCard(ctx, bx, y, bw, h, {
        bg: '#ffffff',
        borderColor: '#e4ddd0',
        borderWidth: 1,
        radius: 13,
        shadowColor: 'rgba(32, 26, 16, 0.05)',
        shadowBlur: 8,
        shadowOffsetY: 2,
      });
    }

    // Left circular icon badge
    const orbR = 13;
    const orbCx = bx + cardPadX + orbR;
    const orbCy = y + cardPadY + orbR + 2;
    drawLinearPill(ctx, orbCx - orbR, orbCy - orbR, orbR * 2, orbR * 2, emblemColors, {
      radius: orbR,
    });
    ctx.font = fontSpec(900, 12.5);
    ctx.fillStyle = emblemFg;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(emblem, orbCx, orbCy + 0.5);

    const tx = bx + cardPadX + badgeColW;
    let ty = y + cardPadY;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.font = fontSpec(900, opts.highlight ? 10 : 11.4);
    ctx.fillStyle = opts.highlight ? '#b45309' : UI_COLORS.ink;
    ctx.fillText(truncateText(ctx, title, cardTextW), tx, ty);
    ty += opts.highlight ? 15 : 17;

    if (opts.skillHeaderLines && opts.skillHeaderLines.length > 0) {
      ctx.font = fontSpec(900, 11.2);
      ctx.fillStyle = '#92400e';
      for (const sl of opts.skillHeaderLines) {
        ctx.fillText(sl, tx, ty);
        ty += 15;
      }
      ty += 2;
    }

    ctx.font = fontSpec(600, 10.4);
    ctx.fillStyle = opts.highlight ? '#78350f' : '#475569';
    for (const ln of lines) {
      ctx.fillText(ln, tx, ty);
      ty += lineH;
    }
  };

  // Card 1: Mortal Life Ends, Spirit Endures
  drawGuideCard(
    cy,
    c1H,
    '✦',
    ['#fef08a', '#f59e0b'],
    '#1c1306',
    c1Title,
    c1Lines
  );
  cy += c1H + 8;

  // Card 2: Only Spirits Fight with Skills
  drawGuideCard(
    cy,
    c2H,
    '⚔',
    ['#ef4444', '#b91c1c'],
    '#ffffff',
    c2Title,
    c2Lines
  );
  cy += c2H + 8;

  // Card 3: Signature Spirit Ultimate Unlocked
  drawGuideCard(
    cy,
    c3H,
    '⚡',
    ['#2b1e10', '#181526'],
    '#fde047',
    c3Title,
    c3DescLines,
    { highlight: true, skillHeaderLines: c3SkillLines }
  );
  cy += c3H + 12;

  // ── 3. Two Action Buttons (View Pantheon + Battle with Spirit ⚔) ─────────
  const btnGap = 10;
  const leftW = Math.round((bw - btnGap) * 0.42);
  const rightW = bw - btnGap - leftW;
  const rightX = bx + leftW + btnGap;

  drawShadowCard(ctx, bx, cy, leftW, btnH, {
    bg: '#ffffff',
    borderColor: '#d6c6a8',
    borderWidth: 1.4,
    radius: 12,
    shadowColor: 'rgba(32, 26, 16, 0.08)',
    shadowBlur: 8,
    shadowOffsetY: 2,
  });
  ctx.font = fontSpec(900, 11.8);
  ctx.fillStyle = '#78350f';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(
    truncateText(ctx, app.tr('spirit_guide.btn_pantheon'), leftW - 10),
    bx + leftW * 0.5,
    cy + btnH * 0.5 + 0.5
  );

  drawGlossyButton(ctx, rightX, cy, rightW, btnH, {
    label: app.tr('spirit_guide.btn_battle'),
    colors: ['#fef08a', '#f59e0b', '#d97706'],
    textColor: '#1c1306',
    borderColor: '#fef3c7',
    glowColor: 'rgba(245, 158, 11, 0.44)',
    glowBlur: 14,
    radius: 12,
    fontSize: 12.2,
    fontWeight: 900,
    vertical: true,
  });

  const btnHitTop = Math.max(clipMinY, cy);
  const btnHitBot = Math.min(clipMaxY, cy + btnH);
  if (btnHitBot > btnHitTop + 4) {
    app.hits.addHit('spirit-guide-pantheon', bx, btnHitTop, leftW, btnHitBot - btnHitTop, () => {
      app.audio.playTabSwitch();
      acknowledgeSpiritGuide();
      app.closeModal();
      app.councilSubTab = 'pantheon';
      app.openTab('council');
      app.scrolls.reset('drawer:council:pantheon');
      app.saveNow(false);
    });

    app.hits.addHit('spirit-guide-war', rightX, btnHitTop, rightW, btnHitBot - btnHitTop, () => {
      app.audio.playTabSwitch();
      acknowledgeSpiritGuide();
      app.closeModal();
      app.openTab('war');
      app.scrolls.reset('drawer:war');
      app.saveNow(false);
    });
  }

  if (frame.needsScroll) {
    app.scrolls.drawScrollbar(ctx, scrollKey);
  }
  ctx.restore();
}

// ============================================================================
// MAIN DISPATCHER
// ============================================================================

export function renderActiveSubModal(ctx: CanvasRenderingContext2D, app: NativeAppContext): void {
  const modal = app.activeModal;
  if (!modal) return;

  switch (modal.kind) {
    case 'settings':
      renderSettingsModal(ctx, app, modal);
      break;
    case 'settlement':
      renderSettlementModal(ctx, app, modal.settlementId);
      break;
    case 'seatPicker':
      renderSeatPickerModal(ctx, app, modal.seatId);
      break;
    case 'policy':
      renderPolicyModal(ctx, app, modal);
      break;
    case 'victory':
      renderVictoryModal(ctx, app);
      break;
    case 'crisis':
      renderCrisisModal(ctx, app);
      break;
    case 'techUnlock':
      renderTechUnlockModal(ctx, app, modal.tech);
      break;
    case 'offline':
      renderOfflineModal(ctx, app, modal.reward);
      break;
    case 'ttRetention':
      renderRetentionModal(ctx, app, modal);
      break;
    case 'daily_checkin':
      renderDailyCheckInModal(ctx, app, modal);
      break;
    case 'ad_result':
      renderAdResultModal(ctx, app, modal);
      break;
    case 'mockAd':
      renderMockAdModal(ctx, app, modal);
      break;
    case 'spirit_ascension':
      renderSpiritAscensionModal(ctx, app, modal);
      break;
  }
}
