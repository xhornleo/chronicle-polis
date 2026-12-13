import { isDrawableImage } from '../../core/canvas2d';
import {
  AGES, BOSS_TRAITS, CITY_FOCUS_META, CITY_PROJECTS, CIV_ORIGINS, CIV_ORIGIN_BY_ID, CIV_POLICY_BRANCHES,
  CIV_POLICY_NODES, COUNCIL_SEATS, formatNum, IDEOLOGIES, POLICY_CARDS, SETTLEMENT_META,
  STAT_META, VICTORY_DEFS, WONDERS,
} from '../../core/gameData';
import {
  createInitialState, generateRivalBoard,
  getSpiritCombatProfile, getSpiritIndividualBlessingPct,
} from '../../core/gameEngine';
import { t as i18nT } from '../../core/i18n';
import { isRewardedAdUiEnabled } from '../../core/webAdProvider';
import {
  clearSavedGame, commitDailyCheckIn, DAILY_CHECKIN_REWARDS, exportSaveCode,
  getPlatformDisplayName, importSaveCode, loadGameEnvelope, UserSettings,
} from '../../core/storageAdapter';
import { CityFocusId, CivOriginId, CouncilSeatId, Lang, PolicySlotType, SettlementId } from '../../core/types';
import { hasPixelArchetypeImage, renderPixelFullBodyCanvas } from '../../hd2d/pixelPortraitEngine';
import { drawPixelOrnamentFrame } from '../../hd2d/pixelUiSkin';
import { drawTcgCard } from '../components/tcgCardCanvas';
import { getAllAssets } from '../nativeAssets';
import { NativeAppContext } from '../nativeTypes';
import {
  drawGlossyButton, drawLinearPill, drawPixelFrame, drawShadowCard, drawWrappedText,
  fillRoundRect, fontSpec, strokeRoundRect, traceChamferedRect, truncateText, UI_COLORS, wrapTextLines,
} from '../uiPrimitives';
import { drawVectorIcon, VectorIconName } from '../vectorIcons';
import { focusSettlementOnMap, getViewportPanBounds } from './realmHud';
import { resolveTechTargetSettlement } from './techDrawer';

export interface BottomSheetLayout {
  sheetX: number; sheetY: number; sheetW: number; sheetH: number;
  maxTopY: number; maxSheetH: number; headerH: number;
  bodyX: number; bodyY: number; bodyW: number; bodyH: number;
  bottomPad: number; needsScroll: boolean;
}

const SHEET_RADII: [number, number, number, number] = [6, 6, 0, 0];
const SHEET_HEADER_H = 54;
const WHITE_CARD = { bg: '#ffffff', borderColor: '#e5ded0', radius: 13, shadowColor: 'rgba(32,26,16,0.04)', shadowBlur: 6, shadowOffsetY: 2 };

export function computeBottomSheetRect(app: NativeAppContext, contentH: number, headerH = SHEET_HEADER_H): BottomSheetLayout {
  const { width: vw, height: vh } = app.viewport, safe = app.safe;
  const maxTopY = Math.max(safe.capsuleTop + safe.capsuleHeight + 16, safe.topInset + 56);
  const maxSheetH = Math.max(200, vh - maxTopY), bottomPad = Math.max(14, safe.bottomInset + 14);
  const rawTotalH = headerH + contentH + bottomPad, sheetH = Math.min(maxSheetH, rawTotalH), sheetY = vh - sheetH;
  return {
    sheetX: 0, sheetY, sheetW: vw, sheetH, maxTopY, maxSheetH, headerH,
    bodyX: 14, bodyY: sheetY + headerH, bodyW: vw - 28, bodyH: Math.max(40, sheetH - headerH),
    bottomPad, needsScroll: rawTotalH > maxSheetH + 1,
  };
}

function addClippedHit(app: NativeAppContext, id: string, x: number, y: number, w: number, h: number, minY: number, maxY: number, onTap: () => void): void {
  const top = Math.max(minY, y), bot = Math.min(maxY, y + h);
  if (bot > top + 2) app.hits.addHit(id, x, top, w, bot - top, onTap);
}

function drawText(
  ctx: CanvasRenderingContext2D, text: string, x: number, y: number,
  size: number, weight: number, color: string, align: CanvasTextAlign = 'left',
  baseline: CanvasTextBaseline = 'top', maxW?: number
): void {
  ctx.font = fontSpec(weight, size);
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = baseline;
  ctx.fillText(maxW ? truncateText(ctx, text, maxW) : text, x, y);
}

function withSheetScroll(
  ctx: CanvasRenderingContext2D, app: NativeAppContext, scrollKey: string,
  frame: BottomSheetLayout, contentH: number, fn: (startY: number, minY: number, maxY: number) => void, alwaysDrawBar = false
): void {
  const scrollState = app.scrolls.configure(scrollKey, { x: frame.sheetX, y: frame.bodyY, w: frame.sheetW, h: frame.bodyH }, contentH + frame.bottomPad);
  ctx.save();
  ctx.beginPath();
  ctx.rect(frame.sheetX, frame.bodyY, frame.sheetW, frame.bodyH);
  ctx.clip();
  fn(frame.bodyY + 12 - scrollState.offset, frame.bodyY, frame.bodyY + frame.bodyH);
  if (alwaysDrawBar || frame.needsScroll) app.scrolls.drawScrollbar(ctx, scrollKey);
  ctx.restore();
}

function getSettlementSprite(app: NativeAppContext, id: SettlementId): HTMLImageElement | null {
  const sp = app.assets.citySprites, s = app.state, lv = s.settlementLevels[id] ?? 1;
  if (id === 'capital') {
    const tier = Math.min(7, Math.max(1, Math.max(s.settlementUpgrades?.capital ?? 1, 1 + Math.floor((Math.min(9, Math.max(0, s.ageIndex)) * 6) / 9))));
    return [sp.capitalLv1 ?? sp.age1, sp.capitalLv2 ?? sp.age2, sp.capitalLv3 ?? sp.age3, sp.capitalLv4 ?? sp.age4, sp.capitalLv5 ?? sp.age5, sp.capitalLv6 ?? sp.age5, sp.capitalLv7 ?? sp.capitalLv6 ?? sp.age5][tier - 1] ?? sp.age1 ?? null;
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

function drawBackdrop(ctx: CanvasRenderingContext2D, app: NativeAppContext, id: string, dismissible = true, onDismiss?: () => void): void {
  const { width: vw, height: vh } = app.viewport;
  ctx.fillStyle = 'rgba(12, 19, 32, 0.74)';
  ctx.fillRect(0, 0, vw, vh);
  app.hits.addModalBarrier(id, vw, vh, () => {
    if (!dismissible) return;
    app.audio.playClick();
    if (onDismiss) onDismiss(); else app.closeModal();
  });
}

function drawBottomSheetFrame(
  ctx: CanvasRenderingContext2D, app: NativeAppContext, title: string, contentH: number,
  opts: { icon?: VectorIconName; borderColor?: string; hideClose?: boolean; onClose?: () => void } = {}
): BottomSheetLayout {
  const layout = computeBottomSheetRect(app, contentH, SHEET_HEADER_H);
  drawShadowCard(ctx, layout.sheetX, layout.sheetY, layout.sheetW, layout.sheetH, {
    bg: UI_COLORS.sheetBg, borderColor: opts.borderColor ?? '#B8893A', borderWidth: 1.6,
    radius: SHEET_RADII, shadowColor: 'rgba(0,0,0,0.55)', shadowBlur: 24, shadowOffsetY: -6,
  });
  app.hits.addHit('modal-sheet-surface', layout.sheetX, layout.sheetY, layout.sheetW, layout.sheetH, () => {});

  ctx.save();
  traceChamferedRect(ctx, layout.sheetX + 1, layout.sheetY + 1, layout.sheetW - 2, layout.headerH - 1, [5, 5, 0, 0]);
  ctx.clip();
  const hGrad = ctx.createLinearGradient(layout.sheetX, layout.sheetY, layout.sheetX, layout.sheetY + layout.headerH);
  hGrad.addColorStop(0, '#2c1f14'); hGrad.addColorStop(1, '#1a120b');
  ctx.fillStyle = hGrad; ctx.fillRect(layout.sheetX, layout.sheetY, layout.sheetW, layout.headerH);
  ctx.fillStyle = '#D4A24C'; ctx.fillRect(layout.sheetX, layout.sheetY + 1, layout.sheetW, 2);
  ctx.fillStyle = '#C9983E'; ctx.fillRect(layout.sheetX, layout.sheetY + layout.headerH - 2, layout.sheetW, 1.8);
  ctx.fillStyle = '#F5D88E'; ctx.fillRect(layout.sheetX + 5, layout.sheetY + 6, 2, 2); ctx.fillRect(layout.sheetX + layout.sheetW - 7, layout.sheetY + 6, 2, 2);
  ctx.restore();

  let tx = layout.sheetX + 14;
  const midY = layout.sheetY + layout.headerH * 0.5 + 1;
  if (opts.icon) { drawVectorIcon(ctx, opts.icon, tx + 7, midY, 15, '#F5D07B', 2); tx += 21; }
  drawText(ctx, title, tx, midY, 13.2, 900, '#FEF3C7', 'left', 'middle', layout.sheetW - tx - (opts.hideClose ? 16 : 46));

  if (!opts.hideClose) {
    const cx = layout.sheetX + layout.sheetW - 24;
    drawPixelFrame(ctx, cx - 12, midY - 12, 24, 24, { cut: 2, bgTop: '#382819', bgBottom: '#1c130b', borderColor: '#C9983E', borderWidth: 1.1, offsetShadow: false });
    drawVectorIcon(ctx, 'close', cx, midY, 10.5, '#F5DFA4', 2.1);
    app.hits.addHit('modal-close-btn', cx - 18, midY - 18, 36, 36, opts.onClose ?? (() => { app.audio.playClick(); app.closeModal(); }));
  }
  return layout;
}

function drawSegmentedControl(
  ctx: CanvasRenderingContext2D, app: NativeAppContext, idPrefix: string, x: number, y: number, w: number, h: number,
  items: { key: string; label: string; active: boolean; icon?: VectorIconName; onTap: () => void }[], minY: number, maxY: number
): void {
  drawPixelFrame(ctx, x, y, w, h, { bgTop: '#ece3d0', bgBottom: '#e1d6be', borderColor: '#b89658', outerInk: 'rgba(66,46,24,0.45)', cut: 4, offsetShadow: false });
  const pad = 2.5, gap = 2, itemW = (w - pad * 2 - gap * (items.length - 1)) / items.length, itemH = h - pad * 2;
  items.forEach((it, idx) => {
    const ix = x + pad + idx * (itemW + gap), iy = y + pad, cx = ix + itemW * 0.5, cy = iy + itemH * 0.5 + 0.5;
    if (it.active) drawPixelFrame(ctx, ix, iy, itemW, itemH, { bgTop: '#2a1d13', bgBottom: '#1a120b', borderColor: '#d4a24c', cut: 3, offsetShadow: false });
    const fg = it.active ? '#fde68a' : '#574635';
    ctx.font = fontSpec(800, items.length >= 5 ? 8.8 : 9.8);
    if (it.icon) {
      const total = Math.min(itemW - 6, 11 + ctx.measureText(it.label).width), sx = cx - total * 0.5;
      drawVectorIcon(ctx, it.icon, sx + 4.5, cy - 0.5, 9.5, fg, 1.8);
      drawText(ctx, it.label, sx + 11, cy, items.length >= 5 ? 8.8 : 9.8, 800, fg, 'left', 'middle', itemW - 15);
    } else {
      drawText(ctx, it.label, cx, cy, items.length >= 5 ? 8.8 : 9.8, 800, fg, 'center', 'middle', itemW - 6);
    }
    addClippedHit(app, `${idPrefix}-${it.key}`, ix, iy, itemW, itemH, minY, maxY, it.onTap);
  });
}

function drawAdRowButton(
  ctx: CanvasRenderingContext2D, app: NativeAppContext, id: string, x: number, y: number, w: number, h: number,
  label: string, pillText: string, disabled: boolean, minY: number, maxY: number, onTap: () => void
): void {
  ctx.save();
  if (disabled) ctx.globalAlpha = 0.46;
  drawShadowCard(ctx, x, y, w, h, { bg: '#ffffff', borderColor: '#d9e4fb', borderWidth: 1.2, radius: 11, shadowColor: 'rgba(24,32,47,0.05)', shadowBlur: 6, shadowOffsetY: 2 });
  ctx.font = fontSpec(900, 9.5);
  const pillW = Math.max(48, ctx.measureText(pillText).width + 20), pillX = x + w - 9 - pillW, pillY = y + (h - 22) * 0.5;
  drawLinearPill(ctx, pillX, pillY, pillW, 22, ['#2563eb', '#1d4ed8'], { radius: 11 });
  drawText(ctx, pillText, pillX + pillW * 0.5, pillY + 11.5, 9.5, 900, '#ffffff', 'center', 'middle');
  drawText(ctx, label, x + 11, y + h * 0.5 + 0.5, 11, 800, UI_COLORS.ink, 'left', 'middle', pillX - x - 19);
  ctx.restore();
  if (!disabled) addClippedHit(app, id, x, y, w, h, minY, maxY, onTap);
}

// 1. SETTINGS & SAVE MODAL
function renderSettingsModal(ctx: CanvasRenderingContext2D, app: NativeAppContext, modal: Extract<NonNullable<NativeAppContext['activeModal']>, { kind: 'settings' }>): void {
  drawBackdrop(ctx, app, 'settings-backdrop', true);
  const s = app.state, set = app.settings, inGame = app.screenMode === 'game';
  const prefH = 294, saveH = inGame ? 118 : 76, progH = 112, footerH = 22;
  const contentH = 12 + prefH + 10 + saveH + 10 + progH + 10 + footerH;
  const frame = drawBottomSheetFrame(ctx, app, app.tr('settings.title'), contentH, { icon: 'gear' });

  withSheetScroll(ctx, app, 'modal:settings', frame, contentH, (startY, minY, maxY) => {
    const bx = frame.bodyX, bw = frame.bodyW;
    let cy = startY;

    // Group 1: Preferences
    drawShadowCard(ctx, bx, cy, bw, prefH, WHITE_CARD);
    let ry = cy + 12;
    drawText(ctx, app.tr('settings.group_pref').toUpperCase(), bx + 11, ry, 10, 900, '#9a5d0a');
    ry += 20;

    const drawPrefRow = (key: string, label: string, sub: string, segW: number, items: { key: string; label: string; active: boolean; onTap: () => void }[], div: boolean) => {
      if (div) { ctx.fillStyle = '#f2ece0'; ctx.fillRect(bx + 11, ry - 4, bw - 22, 1); }
      const tw = bw - 30 - segW;
      drawText(ctx, label, bx + 11, ry + 2, 11.2, 800, UI_COLORS.ink, 'left', 'top', tw);
      if (sub) drawText(ctx, sub, bx + 11, ry + 17, 9.2, 600, '#64748b', 'left', 'top', tw);
      drawSegmentedControl(ctx, app, `set-${key}`, bx + bw - 11 - segW, ry + (sub ? 3 : 0), segW, 26, items, minY, maxY);
      ry += sub ? 40 : 34;
    };

    drawPrefRow('bgm', app.lang === 'zh' ? '背景音乐' : app.lang === 'es' ? 'Música BGM' : 'Music (BGM)', app.lang === 'zh' ? '大陆氛围配乐' : app.lang === 'es' ? 'Música ambiental' : 'Ambient realm soundtrack', 108, [
      { key: 'on', label: app.tr('settings.on'), active: !set.bgmMuted, onTap: () => { set.bgmMuted = false; app.audio.setBgmMuted(false); app.audio.playClick(); app.persistSettings(); app.markDirty(); } },
      { key: 'off', label: app.tr('settings.off'), active: set.bgmMuted, onTap: () => { set.bgmMuted = true; app.audio.setBgmMuted(true); app.persistSettings(); app.markDirty(); } },
    ], false);
    drawPrefRow('sfx', app.tr('settings.sfx'), app.tr('settings.sfx_sub'), 108, [
      { key: 'on', label: app.tr('settings.on'), active: !set.muted, onTap: () => { set.muted = false; app.audio.setSfxMuted(false); app.audio.playClick(); app.persistSettings(); app.markDirty(); } },
      { key: 'off', label: app.tr('settings.off'), active: set.muted, onTap: () => { set.muted = true; app.audio.setSfxMuted(true); app.persistSettings(); app.markDirty(); } },
    ], true);
    drawPrefRow('speed', app.tr('settings.speed'), app.tr('settings.speed_sub'), 108, ([1, 2] as const).map((v) => ({
      key: `${v}x`, label: `${v}×`, active: s.timeScale === v,
      onTap: () => { app.audio.playClick(); s.timeScale = v; set.timeScale = v; app.persistSettings(); app.markDirty(); },
    })), true);
    drawPrefRow('zoom', app.tr('settings.zoom'), app.tr('settings.zoom_sub'), 112, [
      { key: 'near', label: app.tr('settings.zoom_near'), active: app.mapCamera.zoom >= 0.9, onTap: () => { app.audio.playClick(); app.mapCamera.zoom = 1.0; set.mapZoom = 1.0; app.persistSettings(); app.markDirty(); } },
      { key: 'far', label: app.tr('settings.zoom_far'), active: app.mapCamera.zoom < 0.9, onTap: () => { app.audio.playClick(); app.mapCamera.zoom = 0.78; set.mapZoom = 0.78; const b = getViewportPanBounds(app, 0.78); app.mapCamera.panX = Math.max(-b.maxPanX, Math.min(b.maxPanX, app.mapCamera.panX)); app.mapCamera.panY = Math.max(-b.maxPanY, Math.min(b.maxPanY, app.mapCamera.panY)); app.persistSettings(); app.markDirty(); } },
    ], true);

    ctx.fillStyle = '#f2ece0'; ctx.fillRect(bx + 11, ry - 4, bw - 22, 1);
    drawText(ctx, app.tr('settings.seasons'), bx + 11, ry + 2, 11.2, 800, UI_COLORS.ink);
    const seasons: { key: UserSettings['seasonMode']; label: string; icon?: VectorIconName; phase?: number }[] = [
      { key: 'auto', label: app.tr('settings.season_auto') }, { key: 'spring', label: app.tr('season.spring'), icon: 'spring', phase: 0 },
      { key: 'summer', label: app.tr('season.summer'), icon: 'summer', phase: 1 }, { key: 'autumn', label: app.tr('season.autumn'), icon: 'autumn', phase: 2 },
      { key: 'winter', label: app.tr('season.winter'), icon: 'winter', phase: 3 },
    ];
    drawSegmentedControl(ctx, app, 'set-season', bx + 11, ry + 20, bw - 22, 26, seasons.map((si) => ({
      key: si.key, label: si.label, icon: si.icon, active: set.seasonMode === si.key,
      onTap: () => { app.audio.playClick(); set.seasonMode = si.key; if (si.phase !== undefined) app.mapCamera.seasonPhase = si.phase; app.persistSettings(); app.markDirty(); },
    })), minY, maxY);
    ry += 54;

    drawPrefRow('lang', app.tr('settings.language'), '', 164, ([['en', 'English'], ['zh', '中文'], ['es', 'Español']] as [Lang, string][]).map(([k, lbl]) => ({
      key: k, label: lbl, active: app.lang === k, onTap: () => { app.audio.playClick(); app.setLang(k); },
    })), true);
    cy += prefH + 10;

    // Group 2: Save Data
    drawShadowCard(ctx, bx, cy, bw, saveH, WHITE_CARD);
    drawText(ctx, app.tr('settings.group_save', { platform: getPlatformDisplayName(app.lang) }).toUpperCase(), bx + 11, cy + 10, 10, 900, '#9a5d0a', 'left', 'top', bw - 22);
    const fmtTime = (ms: number) => { const d = new Date(ms); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}:${String(d.getSeconds()).padStart(2, '0')}`; };
    drawText(ctx, app.tr('settings.autosave'), bx + 11, cy + 30, 11.2, 800, UI_COLORS.ink);
    drawText(ctx, modal.feedbackMsg || app.tr('settings.last_saved', { time: fmtTime(app.savedEnvelope?.savedAt ?? Date.now()) }), bx + 11, cy + 45, 9.2, 600, modal.feedbackMsg ? '#15803d' : '#64748b', 'left', 'top', bw - 112);

    drawGlossyButton(ctx, bx + bw - 93, cy + 32, 82, 28, { label: app.tr('settings.save_now'), colors: ['#1ea34e', '#15803d'], textColor: '#ffffff', radius: 8, fontSize: 10.2, fontWeight: 800, disabled: !inGame, vertical: true });
    if (inGame) {
      addClippedHit(app, 'set-save-now', bx + bw - 93, cy + 32, 82, 28, minY, maxY, () => {
        app.audio.playQuestClaim(); app.saveNow(false); modal.feedbackMsg = app.tr('settings.saved_at', { time: fmtTime(Date.now()) }); app.markDirty();
      });
      ctx.fillStyle = '#f2ece0'; ctx.fillRect(bx + 11, cy + 68, bw - 22, 1);
      const halfW = (bw - 30) * 0.5, codeY = cy + 77;
      drawGlossyButton(ctx, bx + 11, codeY, halfW, 28, { label: app.tr('settings.export_code'), colors: ['#334155', '#18202f'], textColor: '#ffffff', radius: 8, fontSize: 10.2, fontWeight: 800, vertical: true });
      drawGlossyButton(ctx, bx + 19 + halfW, codeY, halfW, 28, { label: app.tr('settings.import_code'), colors: ['#df9323', '#b86c0e'], textColor: '#ffffff', radius: 8, fontSize: 10.2, fontWeight: 800, vertical: true });
      addClippedHit(app, 'set-export', bx + 11, codeY, halfW, 28, minY, maxY, () => {
        app.audio.playClick();
        try { navigator?.clipboard?.writeText?.(exportSaveCode(app.state)).catch(() => {}); } catch { /* ignore */ }
        modal.feedbackMsg = app.tr('settings.code_copied');
        app.showToast(app.tr('settings.code_copied'), 'rgba(74,222,128,0.85)');
        app.markDirty();
      });
      addClippedHit(app, 'set-import', bx + 19 + halfW, codeY, halfW, 28, minY, maxY, () => {
        app.audio.playClick();
        const raw = typeof window !== 'undefined' && window.prompt ? window.prompt(app.tr('settings.code_placeholder')) : null;
        if (!raw) return;
        const imported = importSaveCode(raw, createInitialState());
        if (imported) {
          app.audio.playEraUp(); app.engine.state = imported; app.state = imported; app.state.lang = app.lang; app.engine.recomputeDerived();
          if (app.state.rivalBoard.length === 0) app.state.rivalBoard = generateRivalBoard(app.state.ageIndex, app.engine.getArmyPower(), app.state.dynastyCount ?? 0);
          app.savedEnvelope = loadGameEnvelope(createInitialState()); app.closeModal(); app.showToast(app.tr('settings.code_imported'), 'rgba(74,222,128,0.85)');
        } else { modal.feedbackMsg = app.tr('settings.code_invalid'); app.markDirty(); }
      });
    }
    cy += saveH + 10;

    // Group 3: Guide & Progress
    drawShadowCard(ctx, bx, cy, bw, progH, WHITE_CARD);
    drawText(ctx, app.tr('settings.group_progress').toUpperCase(), bx + 11, cy + 10, 10, 900, '#9a5d0a');
    const halfW = (bw - 30) * 0.5, r1Y = cy + 30;
    drawGlossyButton(ctx, bx + 11, r1Y, halfW, 30, { label: app.tr('settings.replay_tut'), colors: ['#df9323', '#b86c0e'], textColor: '#ffffff', radius: 8, fontSize: 10.5, fontWeight: 800, disabled: !inGame, vertical: true });
    drawGlossyButton(ctx, bx + 19 + halfW, r1Y, halfW, 30, { label: app.tr('settings.go_title'), colors: ['#334155', '#18202f'], textColor: '#ffffff', radius: 8, fontSize: 10.5, fontWeight: 800, disabled: !inGame, vertical: true });
    if (inGame) {
      addClippedHit(app, 'set-replay-tut', bx + 11, r1Y, halfW, 30, minY, maxY, () => {
        app.audio.playClick(); app.closeModal(); app.closePackModal(); app.openTab('realm');
        set.cardInspectTutDone = false; app.persistSettings(); app.tutorial.cardInspectUid = null; app.tutorial.step = 0; app.markDirty();
      });
      addClippedHit(app, 'set-go-title', bx + 19 + halfW, r1Y, halfW, 30, minY, maxY, () => {
        app.audio.playClick(); app.saveNow(false); app.closeModal(); app.screenMode = 'title'; app.audio.switchBgm('title'); app.markDirty();
      });
    }
    const resetY = cy + 68;
    drawGlossyButton(ctx, bx + 11, resetY, bw - 22, 32, { label: modal.confirmResetArmed ? app.tr('settings.reset_confirm') : app.tr('settings.reset_save'), colors: ['#dc2626', '#b91c1c'], textColor: '#ffffff', radius: 9, fontSize: 10.8, fontWeight: 900, vertical: true });
    addClippedHit(app, 'set-reset-save', bx + 11, resetY, bw - 22, 32, minY, maxY, () => {
      if (!modal.confirmResetArmed) { app.audio.playClick(); modal.confirmResetArmed = true; app.markDirty(); return; }
      app.audio.playBuild(); clearSavedGame(); app.savedEnvelope = null;
      set.tutorialDone = false; set.cardInspectTutDone = false; set.firstSpiritGuideShown = false; app.persistSettings();
      app.tutorial.cardInspectUid = null; app.closeModal(); app.startGame(true); app.tutorial.step = 0; app.saveNow(false);
    });
    cy += progH + 10;
    drawText(ctx, app.tr('settings.version_footer'), bx + bw * 0.5, cy + footerH * 0.5, 10, 600, '#94a3b8', 'center', 'middle');
  }, true);
}

// 2. SETTLEMENT EXPANSION & WORLD WONDERS MODAL
function renderSettlementModal(ctx: CanvasRenderingContext2D, app: NativeAppContext, settlementId: SettlementId): void {
  drawBackdrop(ctx, app, 'settlement-backdrop', true);
  const s = app.state, meta = SETTLEMENT_META[settlementId];
  const seat = COUNCIL_SEATS.find((x) => x.settlement === settlementId) ?? COUNCIL_SEATS[0];
  const seated = app.engine.getCouncilCard(seat.id), wonder = WONDERS.find((w) => w.settlement === settlementId) ?? WONDERS[0];
  const wonderBuilt = s.builtWonderIds.includes(wonder.id), wCost = app.engine.getWonderEffectiveCost(wonder);
  const canBuildWonder = !wonderBuilt && s.ageIndex >= wonder.unlockAge && s.gold >= wCost.goldCost && s.science >= wCost.sciCost;
  const upLv = app.engine.getSettlementUpgradeLevel(settlementId), upCost = app.engine.getSettlementUpgradeCost(settlementId), canExpand = upLv < 10 && s.gold >= upCost;
  const seatedCardH = seated ? 208 : 44;
  const contentH = 12 + 92 + 8 + 34 + 8 + 74 + 8 + 76 + 8 + 58 + 8 + 82 + 12 + 20 + seatedCardH + 12 + 38;
  const frame = drawBottomSheetFrame(ctx, app, `${app.t(meta.name)} · Lv.${upLv}`, contentH);

  withSheetScroll(ctx, app, 'modal:settlement', frame, contentH, (startY, minY, maxY) => {
    const bx = frame.bodyX, bw = frame.bodyW;
    let cy = startY;

    // City Sprite & Description
    drawShadowCard(ctx, bx, cy, bw, 92, { bg: '#ffffff', borderColor: UI_COLORS.cardBorder, radius: 13, shadowBlur: 6 });
    fillRoundRect(ctx, bx + 9, cy + 9, 74, 74, 10, '#eef5e8');
    const sprite = getSettlementSprite(app, settlementId);
    if (isDrawableImage(sprite)) {
      const sw = sprite.naturalWidth || 128, sh = sprite.naturalHeight || 128, sc = Math.min(66 / sw, 66 / sh);
      ctx.drawImage(sprite, bx + 9 + (74 - sw * sc) * 0.5, cy + 9 + (74 - sh * sc) * 0.5, sw * sc, sh * sc);
    }
    const infoX = bx + 93, infoW = bw - 103;
    drawText(ctx, `${app.t(meta.name)} · Lv.${upLv}`, infoX, cy + 12, 12.5, 900, UI_COLORS.ink, 'left', 'top', infoW);
    drawWrappedText(ctx, app.t(meta.desc), infoX, cy + 31, infoW, 14, { color: '#475569', font: fontSpec(600, 10.2), maxLines: 3 });
    cy += 100;

    // Adjacency Pill
    drawShadowCard(ctx, bx, cy, bw, 34, { bg: '#f0fdf4', borderColor: '#86efac', radius: 11, shadowBlur: 0 });
    drawText(ctx, `✦ ${app.t(meta.adjacency)}`, bx + 10, cy + 17, 10, 900, '#15803d', 'left', 'middle', bw - 20);
    cy += 42;

    // City Production Focus
    const curFocus = app.engine.getCityFocus(settlementId), fMeta = CITY_FOCUS_META[curFocus];
    drawShadowCard(ctx, bx, cy, bw, 74, { bg: '#ffffff', borderColor: '#dfd7c7', borderWidth: 1.2, radius: 12, shadowBlur: 5 });
    drawText(ctx, app.lang === 'zh' ? '城邦生产焦点' : app.lang === 'es' ? 'ENFOQUE DE CIUDAD' : 'CITY PRODUCTION FOCUS', bx + 10, cy + 8, 9.6, 900, '#9a5d0a');
    drawText(ctx, app.t(fMeta.desc), bx + bw - 10, cy + 8.5, 9.0, 700, fMeta.color, 'right', 'top', bw - 120);
    const focusOrder: CityFocusId[] = ['balanced', 'growth', 'gold', 'science', 'culture', 'military'];
    const pillW = (bw - 40) / 6;
    focusOrder.forEach((fid, idx) => {
      const fx = bx + 10 + idx * (pillW + 4), item = CITY_FOCUS_META[fid], active = curFocus === fid;
      fillRoundRect(ctx, fx, cy + 28, pillW, 36, 8, active ? item.color : '#f1f5f9');
      strokeRoundRect(ctx, fx, cy + 28, pillW, 36, 8, active ? '#fef08a' : '#cbd5e1', active ? 1.4 : 1);
      drawText(ctx, app.t(item.short), fx + pillW * 0.5, cy + 46.5, 9.4, 900, active ? '#ffffff' : '#334155', 'center', 'middle', pillW - 4);
      addClippedHit(app, `st-focus-${fid}`, fx, cy + 28, pillW, 36, minY, maxY, () => {
        if (app.engine.setCityFocus(settlementId, fid)) { app.audio.playClick(); app.showToast(`${app.t(meta.name)} · ${app.t(item.name)}`, 'rgba(15,23,42,0.9)', 1.5); app.saveNow(false); app.markDirty(); }
      });
    });
    cy += 82;

    // City Projects
    drawShadowCard(ctx, bx, cy, bw, 76, { bg: '#faf8f2', borderColor: '#dfd7c7', borderWidth: 1.2, radius: 12, shadowBlur: 5 });
    drawText(ctx, app.lang === 'zh' ? '专项工程 · 即时战略指令' : app.lang === 'es' ? 'PROYECTOS DE CIUDAD' : 'CITY PROJECTS', bx + 10, cy + 8, 9.6, 900, '#7c3aed');
    const pW = (bw - 32) / 3;
    CITY_PROJECTS.forEach((proj, idx) => {
      const px = bx + 10 + idx * (pW + 6), cost = app.engine.getCityProjectCost(proj.id), cd = Math.ceil(s.cityProjectCdSec?.[proj.id] ?? 0), ready = cd <= 0 && s.gold >= cost;
      drawLinearPill(ctx, px, cy + 25, pW, 42, ready ? [proj.color, '#1e1b4b'] : ['#e2e8f0', '#cbd5e1'], { radius: 8, borderColor: ready ? '#fef08a' : '#cbd5e1', borderWidth: ready ? 1.2 : 1, vertical: true });
      drawText(ctx, app.t(proj.name), px + pW * 0.5, cy + 39, 9.2, 900, ready ? '#ffffff' : '#64748b', 'center', 'middle', pW - 8);
      drawText(ctx, cd > 0 ? `${cd}s` : `${formatNum(cost)}G`, px + pW * 0.5, cy + 55, 8.6, 800, ready ? '#fef08a' : '#475569', 'center', 'middle');
      if (ready) addClippedHit(app, `st-proj-${proj.id}`, px, cy + 25, pW, 42, minY, maxY, () => {
        if (app.engine.runCityProject(proj.id, settlementId)) { app.audio.playQuestClaim(); app.spawnParticles(px + pW * 0.5, cy + 39, 18, ['#fde047', proj.color, '#ffffff'], 130); app.saveNow(false); app.markDirty(); }
      });
    });
    cy += 84;

    // Expansion Card
    drawLinearPill(ctx, bx, cy, bw, 58, ['#fffbeb', '#fef3c7'], { radius: 13, borderColor: '#f59e0b', borderWidth: 1.4 });
    drawText(ctx, app.tr('settlement.expand_title', { cur: upLv, arrow: upLv < 10 ? ` → Lv.${upLv + 1}` : '' }), bx + 10, cy + 12, 11, 900, '#b45309', 'left', 'top', bw - 104);
    drawText(ctx, app.tr('settlement.expand_sub'), bx + 10, cy + 30, 9.5, 600, '#475569', 'left', 'top', bw - 104);
    drawGlossyButton(ctx, bx + bw - 86, cy + 14, 76, 30, { label: upLv >= 10 ? 'MAX' : `${formatNum(upCost)}G`, colors: canExpand ? ['#df9323', '#b86c0e'] : ['#e2e8f0', '#cbd5e1'], textColor: canExpand ? '#ffffff' : '#94a3b8', radius: 8, fontSize: 10.5, fontWeight: 900, disabled: !canExpand, vertical: true });
    if (canExpand) addClippedHit(app, 'st-expand-btn', bx + bw - 86, cy + 14, 76, 30, minY, maxY, () => {
      const before = app.engine.getArmyPower();
      if (app.engine.upgradeSettlement(settlementId)) {
        app.audio.playBuild();
        const newLv = app.engine.getSettlementUpgradeLevel(settlementId);
        focusSettlementOnMap(app, settlementId, { en: `${meta.name.en} Lv.${newLv}!`, zh: `${meta.name.zh} 扩建至 Lv.${newLv}！`, es: `¡${i18nT(meta.name, 'es')} Nv.${newLv}!` });
        const diff = app.engine.getArmyPower() - before; if (diff > 0) app.showPowerSurge(diff);
        app.saveNow(false);
      }
    });
    cy += 66;

    // World Wonder Card
    drawShadowCard(ctx, bx, cy, bw, 82, { bg: wonderBuilt ? '#fffbeb' : '#ffffff', borderColor: wonderBuilt ? '#f59e0b' : '#e2d8c5', borderWidth: 1.4, radius: 13, shadowBlur: 6 });
    drawText(ctx, `★ ${app.tr('settlement.wonder_kicker')}`, bx + 10, cy + 10, 9.5, 900, '#b45309');
    drawText(ctx, app.t(wonder.name), bx + 10, cy + 25, 12, 900, UI_COLORS.ink, 'left', 'top', bw - 104);
    drawText(ctx, app.t(wonder.desc), bx + 10, cy + 43, 9.5, 600, '#475569', 'left', 'top', bw - 104);
    if (!wonderBuilt) drawText(ctx, `${formatNum(wCost.goldCost)}G · ${formatNum(wCost.sciCost)}S`, bx + 10, cy + 60, 9, 700, '#64748b');
    drawGlossyButton(ctx, bx + bw - 86, cy + 26, 76, 30, { label: wonderBuilt ? app.tr('settlement.wonder_built') : app.tr('settlement.wonder_build'), colors: wonderBuilt ? ['#22c55e', '#15803d'] : canBuildWonder ? ['#df9323', '#b86c0e'] : ['#e2e8f0', '#cbd5e1'], textColor: wonderBuilt || canBuildWonder ? '#ffffff' : '#94a3b8', radius: 8, fontSize: 10.2, fontWeight: 900, disabled: !canBuildWonder && !wonderBuilt, vertical: true });
    if (canBuildWonder) addClippedHit(app, 'st-wonder-btn', bx + bw - 86, cy + 20, 76, 42, minY, maxY, () => {
      if (app.engine.buildWonder(wonder.id)) { app.audio.playEraUp(); focusSettlementOnMap(app, settlementId, wonder.name); app.saveNow(false); }
    });
    cy += 94;

    // Assigned Official
    drawText(ctx, `${app.t(seat.name)} · ${app.t(STAT_META[seat.stat].label)} ${app.engine.getSeatScore(seat.id)}`, bx, cy, 10.8, 800, '#9a5d0a');
    cy += 20;
    if (seated) {
      const mx = bx + (bw - 148) * 0.5;
      drawTcgCard(ctx, seated, mx, cy, 148, 204, { lang: app.lang, compact: true, showGlow: true, getHeadshot: (c) => app.getPortraitCanvas(c, 'headshot') });
      addClippedHit(app, 'st-seated-card', mx, cy, 148, 204, minY, maxY, () => { app.audio.playClick(); app.openDossier(seated.uid); });
    } else {
      drawShadowCard(ctx, bx, cy, bw, 44, { bg: '#ffffff', borderColor: UI_COLORS.cardBorder, radius: 11, shadowBlur: 4 });
      drawWrappedText(ctx, app.tr('settlement.seat_vacant'), bx + 10, cy + 12, bw - 20, 14, { color: '#64748b', font: fontSpec(600, 10.5), maxLines: 2 });
    }
    cy += seatedCardH + 12;

    const footW = (bw - 8) * 0.5;
    drawGlossyButton(ctx, bx, cy, footW, 38, { label: app.tr('settlement.assign_seat'), colors: ['#df9323', '#b86c0e'], textColor: '#ffffff', radius: 10, fontSize: 11.5, fontWeight: 900, vertical: true });
    drawGlossyButton(ctx, bx + footW + 8, cy, footW, 38, { label: app.tr('settlement.tech_tree'), colors: ['#334155', '#18202f'], textColor: '#ffffff', radius: 10, fontSize: 11.5, fontWeight: 900, vertical: true });
    addClippedHit(app, 'st-assign-seat', bx, cy, footW, 38, minY, maxY, () => { app.audio.playClick(); app.openModal({ kind: 'seatPicker', seatId: seat.id }); });
    addClippedHit(app, 'st-open-tech', bx + footW + 8, cy, footW, 38, minY, maxY, () => { app.audio.playTabSwitch(); app.closeModal(); app.openTab('tech'); });
  });
}

// 3. COUNCIL SEAT PICKER MODAL
function renderSeatPickerModal(ctx: CanvasRenderingContext2D, app: NativeAppContext, seatId: CouncilSeatId): void {
  drawBackdrop(ctx, app, 'seatpicker-backdrop', true);
  const seat = COUNCIL_SEATS.find((x) => x.id === seatId) ?? COUNCIL_SEATS[0];
  const sorted = [...app.state.livingRoster].sort((a, b) => b.stats[seat.stat] - a.stats[seat.stat]);
  const cardW = (app.viewport.width - 36) * 0.5, cardH = Math.round(cardW * 1.56);
  const contentH = 12 + Math.max(1, Math.ceil(sorted.length / 2)) * (cardH + 8);
  const frame = drawBottomSheetFrame(ctx, app, app.tr('council.pick_seat_title', { seat: app.t(seat.name), stat: app.t(STAT_META[seat.stat].label) }), contentH);

  withSheetScroll(ctx, app, 'modal:seatPicker', frame, contentH, (startY, minY, maxY) => {
    sorted.forEach((card, idx) => {
      const cx = frame.bodyX + (idx % 2) * (cardW + 8), cy = startY + Math.floor(idx / 2) * (cardH + 8);
      if (cy + cardH < minY - 20 || cy > maxY + 20) return;
      drawTcgCard(ctx, card, cx, cy, cardW, cardH, { lang: app.lang, compact: true, showGlow: true, extraFooterHeight: 34, getHeadshot: (c) => app.getPortraitCanvas(c, 'headshot') });
      addClippedHit(app, `pick-dossier-${card.uid}`, cx, cy, cardW, cardH, minY, maxY, () => { app.audio.playClick(); app.openDossier(card.uid); });
      const btnY = cy + cardH - 32;
      drawGlossyButton(ctx, cx + 6, btnY, cardW - 12, 26, { label: app.tr('council.seat_btn'), colors: ['#df9323', '#b86c0e'], textColor: '#ffffff', radius: 7, fontSize: 10.5, fontWeight: 900, vertical: true });
      addClippedHit(app, `pick-seat-${card.uid}`, cx + 6, btnY, cardW - 12, 26, minY, maxY, () => {
        const before = app.engine.getArmyPower();
        app.engine.assignCouncil(seatId, card.uid); app.audio.playTrainUp();
        const diff = app.engine.getArmyPower() - before; if (diff > 0) app.showPowerSurge(diff);
        app.closeModal(); app.saveNow(false);
      });
    });
  });
}

// 3b. BATTLE SPIRIT PICKER MODAL
function renderSpiritPickerModal(ctx: CanvasRenderingContext2D, app: NativeAppContext): void {
  drawBackdrop(ctx, app, 'spiritpicker-backdrop', true);
  const active = app.engine.getActiveBattleSpirit();
  const activeBoss = app.state.rivalBoard.find((r) => !r.conquered && r.isGreatEmpire && r.bossTrait);
  const activeBossTrait = activeBoss?.bossTrait ? BOSS_TRAITS[activeBoss.bossTrait] : null;
  const spirits = app.state.heroicSpirits
    .filter((sp) => sp.rarity === 'SS')
    .sort((a, b) => {
      if (a.uid === active?.uid) return -1;
      if (b.uid === active?.uid) return 1;
      const aMatch = activeBossTrait?.counterDoctrines.includes(getSpiritCombatProfile(a).doctrine) ? 1 : 0;
      const bMatch = activeBossTrait?.counterDoctrines.includes(getSpiritCombatProfile(b).doctrine) ? 1 : 0;
      if (aMatch !== bMatch) return bMatch - aMatch;
      return (b.level * 25 + b.stats.might + b.stats.leadership) - (a.level * 25 + a.stats.might + a.stats.leadership);
    });

  const estBodyW = app.viewport.width - 28;
  const avSz = 50;
  const btnW = 76;
  const textW = Math.max(80, estBodyW - 11 - avSz - 9 - btnW - 10 - 8);

  ctx.font = fontSpec(600, 10.2);
  const subLines = wrapTextLines(ctx, app.tr('war.spirit_picker_sub'), estBodyW - 8, 3);
  const subH = subLines.length * 14 + 8;
  const rows = spirits.map((sp) => {
    const profile = getSpiritCombatProfile(sp);
    const combo = app.engine.getBattleComboSynergy(sp);
    const countersBoss = Boolean(activeBossTrait?.counterDoctrines.includes(profile.doctrine));
    const scaleTxt = app.tr('war.spirit_stat_scale', {
      stat: app.t(STAT_META[profile.statKey].short),
      val: profile.statValue,
      dmg: profile.dmgPct,
    });
    const skillHeader = `⚡ ${app.t(profile.def.skillName)} · ${scaleTxt}`;
    ctx.font = fontSpec(800, 9.2);
    const skillHeadLines = wrapTextLines(ctx, skillHeader, textW, 2);
    ctx.font = fontSpec(600, 8.7);
    const descLines = wrapTextLines(ctx, app.t(profile.def.mechanicDesc), textW, 2);
    const shortTrait = app.t(sp.trait.name).replace(/^SS\s*英灵护佑\s*·\s*/i, '');
    const effLabel = app.tr(`trait.eff_${sp.trait.effectType}`);
    const livePct = getSpiritIndividualBlessingPct(sp);
    const passiveLine = `✦ ${shortTrait} · ${effLabel} +${livePct}%`;
    ctx.font = fontSpec(700, 8.4);
    const traitLines = wrapTextLines(ctx, passiveLine, textW, 2);
    const h = Math.max(
      96,
      Math.ceil(9 + 17 + 18 + skillHeadLines.length * 13 + descLines.length * 12 + 3 + traitLines.length * 12 + (combo ? 14 : 0) + 9)
    );
    return { sp, profile, combo, countersBoss, skillHeadLines, descLines, traitLines, h };
  });
  const contentH = 8 + subH + (rows.length ? rows.reduce((acc, r) => acc + r.h + 8, 0) : 96) + 8;
  const frame = drawBottomSheetFrame(ctx, app, app.tr('war.spirit_picker_title'), contentH, { icon: 'sword', borderColor: '#f59e0b' });

  withSheetScroll(ctx, app, 'modal:spiritPicker', frame, contentH, (startY, minY, maxY) => {
    const bx = frame.bodyX, bw = frame.bodyW;
    let cy = startY;
    for (const ln of subLines) {
      drawText(ctx, ln, bx + 4, cy, 10.2, 600, '#64748b');
      cy += 14;
    }
    cy += 8;

    if (rows.length === 0) {
      drawShadowCard(ctx, bx, cy, bw, 84, { bg: '#fffdf7', borderColor: '#e5c37a', borderWidth: 1.3, radius: 13, shadowBlur: 6 });
      drawWrappedText(ctx, app.tr('war.spirit_empty'), bx + bw * 0.5, cy + 20, bw - 28, 16, { align: 'center', font: fontSpec(700, 10.5), color: '#78350f', maxLines: 3 });
      return;
    }

    for (const { sp, profile, combo, countersBoss, skillHeadLines, descLines, traitLines, h: cardH } of rows) {
      const isDeployed = sp.uid === active?.uid;
      if (cy + cardH >= minY - 20 && cy <= maxY + 20) {
        drawShadowCard(ctx, bx, cy, bw, cardH, {
          bg: isDeployed ? '#fffbeb' : countersBoss ? '#f4fdf7' : '#ffffff',
          borderColor: isDeployed ? '#f59e0b' : countersBoss ? '#22c55e' : '#dfd7c7',
          borderWidth: isDeployed || countersBoss ? 1.8 : 1.1,
          radius: 13,
          accentLeftColor: profile.def.accent,
          shadowColor: isDeployed ? 'rgba(245,158,11,0.18)' : 'rgba(32,26,16,0.05)',
          shadowBlur: isDeployed ? 10 : 6,
          shadowOffsetY: 2,
        });

        addClippedHit(app, `sp-dossier-${sp.uid}`, bx, cy, bw, cardH, minY, maxY, () => {
          app.audio.playClick();
          app.openDossier(sp.uid);
        });

        const avX = bx + 11, avY = cy + Math.round((cardH - avSz) * 0.5);
        const hs = app.getPortraitCanvas(sp, 'headshot');
        ctx.save();
        ctx.beginPath(); ctx.roundRect(avX, avY, avSz, avSz, 8); ctx.clip();
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(hs, 0, 0, hs.width, hs.height, avX, avY, avSz, avSz);
        ctx.restore();
        strokeRoundRect(ctx, avX, avY, avSz, avSz, 8, isDeployed ? '#f59e0b' : profile.def.accent, 1.5);

        const btnH = 28, detH = 22, stackGap = 5;
        const stackY = cy + Math.round((cardH - (btnH + stackGap + detH)) * 0.5);
        const btnX = bx + bw - btnW - 10;
        if (isDeployed) {
          fillRoundRect(ctx, btnX, stackY, btnW, btnH, 8, '#dcfce7');
          strokeRoundRect(ctx, btnX, stackY, btnW, btnH, 8, '#22c55e', 1.2);
          drawText(ctx, app.tr('war.spirit_deployed'), btnX + btnW * 0.5, stackY + btnH * 0.5 + 0.5, 9.0, 900, '#15803d', 'center', 'middle', btnW - 6);
        } else {
          drawGlossyButton(ctx, btnX, stackY, btnW, btnH, {
            label: app.tr('war.spirit_deploy_btn'),
            colors: ['#f59e0b', '#d97706'],
            textColor: '#ffffff',
            borderColor: '#fef08a',
            radius: 8,
            fontSize: 9.0,
            fontWeight: 900,
            vertical: true,
          });
          addClippedHit(app, `sp-deploy-${sp.uid}`, btnX - 2, stackY - 2, btnW + 4, btnH + 4, minY, maxY, () => {
            if (!app.engine.setActiveBattleSpirit(sp.uid)) return;
            app.audio.playWarHorn();
            app.spawnParticles(btnX + btnW * 0.5, stackY + btnH * 0.5, 18, ['#fde047', '#f59e0b', '#ffffff'], 130);
            app.closeModal();
            app.saveNow(false);
          });
        }

        const detY = stackY + btnH + stackGap;
        fillRoundRect(ctx, btnX, detY, btnW, detH, 7, isDeployed ? '#fef3c7' : '#f8f3e7');
        strokeRoundRect(ctx, btnX, detY, btnW, detH, 7, isDeployed ? '#d97706' : '#d6c3a1', 1.0);
        drawText(ctx, app.tr('war.spirit_detail_btn'), btnX + btnW * 0.5, detY + detH * 0.5 + 0.5, 8.8, 800, '#92400e', 'center', 'middle', btnW - 6);

        const tx = avX + avSz + 9, tw = Math.max(80, btnX - tx - 8);
        let ty = cy + 9;
        drawText(ctx, `${app.t(sp.name)} · Lv.${sp.level}`, tx, ty, 11.4, 900, UI_COLORS.ink, 'left', 'top', tw);
        ty += 17;

        // Doctrine badge + optional Boss Counter match pill
        const docLbl = app.t(profile.def.badge);
        const cLbl = countersBoss ? app.tr('war.boss_counter_match') : '';
        ctx.font = fontSpec(900, 7.8);
        const cNeedW = countersBoss ? Math.min(92, Math.ceil(ctx.measureText(cLbl).width) + 10) : 0;
        ctx.font = fontSpec(800, 8.2);
        const docMaxW = countersBoss ? Math.max(72, tw - cNeedW - 4) : tw;
        const docW = Math.min(docMaxW, Math.ceil(ctx.measureText(docLbl).width) + 10);
        fillRoundRect(ctx, tx, ty, docW, 15, 4, `${profile.def.accent}1f`);
        strokeRoundRect(ctx, tx, ty, docW, 15, 4, `${profile.def.accent}88`, 0.9);
        drawText(ctx, docLbl, tx + docW * 0.5, ty + 7.8, 8.2, 800, profile.def.accent, 'center', 'middle', docW - 6);
        if (countersBoss && tw - docW - 4 >= 44) {
          const cX = tx + docW + 4;
          const cW = Math.min(tw - docW - 4, cNeedW);
          fillRoundRect(ctx, cX, ty, cW, 15, 4, '#dcfce7');
          strokeRoundRect(ctx, cX, ty, cW, 15, 4, '#22c55e', 0.9);
          drawText(ctx, cLbl, cX + cW * 0.5, ty + 7.8, 7.8, 900, '#15803d', 'center', 'middle', cW - 4);
        }
        ty += 18;

        for (const hl of skillHeadLines) {
          drawText(ctx, hl, tx, ty, 9.2, 800, '#b45309', 'left', 'top');
          ty += 13;
        }
        for (const dl of descLines) {
          drawText(ctx, dl, tx, ty, 8.7, 600, '#78350f', 'left', 'top');
          ty += 12;
        }
        ty += 3;
        for (const tl of traitLines) {
          drawText(ctx, tl, tx, ty, 8.4, 700, '#475569', 'left', 'top');
          ty += 12;
        }
        if (combo) {
          drawText(
            ctx,
            app.tr('war.spirit_combo_tag', { pct: Math.round(combo.bonusPct * 100), partner: app.t(combo.partner.name) }),
            tx,
            ty + 2,
            8.6,
            800,
            '#9333ea',
            'left',
            'top',
            tw
          );
        }
      }
      cy += cardH + 8;
    }
  });
}

// 4. CIV V SOCIAL POLICY TREES + EXCLUSIVE IDEOLOGIES + 3-SLOT GOV POLICIES MODAL
function renderPolicyModal(ctx: CanvasRenderingContext2D, app: NativeAppContext, modal: Extract<NonNullable<NativeAppContext['activeModal']>, { kind: 'policy' }>): void {
  drawBackdrop(ctx, app, 'policy-backdrop', true);
  const s = app.state, subTab: 'trees' | 'cards' | 'ideology' = modal.subTab ?? 'trees';
  const rates = app.engine.getRates(), nextCost = app.engine.getNextCivPolicyCost();
  const adoptedManual = s.unlockedCivPolicyIds.filter((id) => !CIV_POLICY_NODES.find((n) => n.id === id)?.isFinisher).length;
  const slotMeta: { id: PolicySlotType; titleKey: string; color: string }[] = [
    { id: 'military', titleKey: 'policy.slot_military', color: '#dc2626' },
    { id: 'economic', titleKey: 'policy.slot_economic', color: '#ca8a04' },
    { id: 'science', titleKey: 'policy.slot_science', color: '#2563eb' },
  ];
  let contentH = 54;
  if (subTab === 'trees') contentH += 68 + CIV_POLICY_BRANCHES.length * 315 + 16;
  else if (subTab === 'ideology') contentH += 76 + IDEOLOGIES.length * 116 + 16;
  else for (const sl of slotMeta) contentH += 28 + POLICY_CARDS.filter((p) => p.slot === sl.id).length * 60;

  const title = app.lang === 'zh' ? '✦ 文明社会政策与政体' : app.lang === 'es' ? '✦ POLÍTICAS SOCIALES Y GOBIERNO' : '✦ SOCIAL POLICIES & GOVERNMENT';
  const frame = drawBottomSheetFrame(ctx, app, title, contentH);

  withSheetScroll(ctx, app, `modal:policy:${subTab}`, frame, contentH, (startY, minY, maxY) => {
    const bx = frame.bodyX, bw = frame.bodyW;
    let cy = startY;
    drawSegmentedControl(ctx, app, 'pol-subtab', bx, cy, bw, 32, [
      { key: 'trees', label: app.lang === 'zh' ? `政策树 (${adoptedManual}/16)` : app.lang === 'es' ? `Árboles (${adoptedManual}/16)` : `Trees (${adoptedManual}/16)`, active: subTab === 'trees', onTap: () => { app.audio.playClick(); modal.subTab = 'trees'; app.markDirty(); } },
      { key: 'ideology', label: app.tr('ideology.tab'), active: subTab === 'ideology', onTap: () => { app.audio.playClick(); modal.subTab = 'ideology'; app.markDirty(); } },
      { key: 'cards', label: app.lang === 'zh' ? '政体三槽' : app.lang === 'es' ? 'Cartas (3)' : 'Gov. Cards', active: subTab === 'cards', onTap: () => { app.audio.playClick(); modal.subTab = 'cards'; app.markDirty(); } },
    ], minY, maxY);
    cy += 42;

    if (subTab === 'ideology') {
      const unlocked = s.ageIndex >= 2;
      drawLinearPill(ctx, bx, cy, bw, 64, ['#1e1b4b', '#172554'], { radius: 12, borderColor: unlocked ? '#fde047' : '#64748b', borderWidth: 1.4 });
      drawWrappedText(ctx, unlocked ? app.tr('ideology.sub') : app.tr('ideology.locked'), bx + 12, cy + 9, bw - 24, 13, { font: fontSpec(700, 9.3), color: unlocked ? '#fef3c7' : '#cbd5e1', maxLines: 2 });
      const culLbl =
        app.lang === 'zh'
          ? `当前文化：${formatNum(s.culture)} (+${rates.culturePerSec}/s)`
          : app.lang === 'es'
            ? `Cultura: ${formatNum(s.culture)} (+${rates.culturePerSec}/s)`
            : `Culture: ${formatNum(s.culture)} (+${rates.culturePerSec}/s)`;
      drawText(ctx, culLbl, bx + 12, cy + 43, 9.2, 800, '#c4b5fd', 'left', 'top', bw - 24);
      cy += 74;

      for (const ide of IDEOLOGIES) {
        const chk = app.engine.canAdoptIdeology(ide.id);
        const cardH = 106;
        if (cy + cardH >= minY - 20 && cy <= maxY + 20) {
          ctx.save();
          if (chk.locked) ctx.globalAlpha = 0.56;
          drawShadowCard(ctx, bx, cy, bw, cardH, {
            bg: chk.active ? '#fffbeb' : '#ffffff',
            borderColor: chk.active ? '#f59e0b' : '#dfd7c7',
            borderWidth: chk.active ? 1.8 : 1.1,
            radius: 13,
            accentLeftColor: ide.accent,
            shadowColor: chk.active ? 'rgba(245,158,11,0.18)' : 'rgba(32,26,16,0.05)',
            shadowBlur: chk.active ? 10 : 6,
            shadowOffsetY: 2,
          });
          const bW = 84, bX = bx + bw - bW - 10, bY = cy + 12;
          const tw = bX - bx - 20;
          drawText(ctx, app.t(ide.name), bx + 13, cy + 10, 12.2, 900, ide.accent, 'left', 'top', tw);
          drawText(ctx, app.t(ide.subtitle), bx + 13, cy + 27, 9.0, 700, '#64748b', 'left', 'top', tw);
          drawWrappedText(ctx, `+ ${app.t(ide.pros)}`, bx + 13, cy + 46, bw - 26, 13.5, { font: fontSpec(700, 9.2), color: '#15803d', maxLines: 2 });
          drawText(ctx, `− ${app.t(ide.cons)}`, bx + 13, cy + 82, 8.9, 700, '#b91c1c', 'left', 'top', bw - 26);

          if (chk.active) {
            fillRoundRect(ctx, bX, bY, bW, 28, 8, '#dcfce7');
            strokeRoundRect(ctx, bX, bY, bW, 28, 8, '#22c55e', 1.2);
            drawText(ctx, app.tr('ideology.active'), bX + bW * 0.5, bY + 14.5, 8.8, 900, '#15803d', 'center', 'middle', bW - 6);
          } else if (chk.locked) {
            fillRoundRect(ctx, bX, bY, bW, 28, 8, '#f1f5f9');
            drawText(ctx, app.tr('policy.unlock_age', { age: ide.unlockAge + 1 }), bX + bW * 0.5, bY + 14.5, 8.6, 800, '#94a3b8', 'center', 'middle', bW - 6);
          } else {
            const btnLbl = chk.cost === 0 ? app.tr('ideology.adopt') : app.tr('ideology.switch', { cost: formatNum(chk.cost) });
            drawGlossyButton(ctx, bX, bY, bW, 28, {
              label: btnLbl,
              colors: chk.ok ? ['#9333ea', '#6b21a8'] : ['#cbd5e1', '#94a3b8'],
              textColor: '#ffffff',
              borderColor: chk.ok ? '#fde047' : '#e2e8f0',
              radius: 8,
              fontSize: 8.8,
              fontWeight: 900,
              vertical: true,
              disabled: !chk.ok,
            });
            if (chk.ok) {
              addClippedHit(app, `ideology-${ide.id}`, bX - 2, bY - 2, bW + 4, 32, minY, maxY, () => {
                if (app.engine.adoptIdeology(ide.id)) {
                  app.audio.playEraUp();
                  app.spawnParticles(bX + bW * 0.5, bY + 14, 22, ['#fde047', ide.accent, '#ffffff'], 150);
                  app.saveNow(false);
                  app.markDirty();
                }
              });
            }
          }
          ctx.restore();
        }
        cy += cardH + 10;
      }
      return;
    }

    if (subTab === 'trees') {
      const canAdoptAny = s.culture >= nextCost;
      drawLinearPill(ctx, bx, cy, bw, 58, ['#2e1065', '#1e1b4b'], { radius: 13, borderColor: canAdoptAny ? '#fde047' : '#a855f7', borderWidth: 1.5, shadowColor: 'rgba(88,28,135,0.25)', shadowBlur: 10, shadowOffsetY: 3 });
      drawText(ctx, app.lang === 'zh' ? `✦ 文明文化：${formatNum(s.culture)}  (+${rates.culturePerSec}/s)` : app.lang === 'es' ? `✦ Cultura: ${formatNum(s.culture)} (+${rates.culturePerSec}/s)` : `✦ Culture: ${formatNum(s.culture)} (+${rates.culturePerSec}/s)`, bx + 12, cy + 10, 11.5, 900, '#e9d5ff', 'left', 'top', bw - 110);
      const nextLbl = app.lang === 'zh' ? (canAdoptAny ? `文化已就绪！点选下方任意可解锁政策（消耗 ${formatNum(nextCost)} 文化）` : `下一项社会政策需 ${formatNum(nextCost)} 文化`) : app.lang === 'es' ? (canAdoptAny ? `¡Política lista! Elige una doctrina abajo (${formatNum(nextCost)} Cul)` : `Siguiente política social: ${formatNum(nextCost)} Cultura`) : (canAdoptAny ? `Policy Ready! Tap any available tenet below (${formatNum(nextCost)} Cul)` : `Next Social Policy costs ${formatNum(nextCost)} Culture`);
      drawText(ctx, nextLbl, bx + 12, cy + 28, 9.4, 700, canAdoptAny ? '#fde047' : '#cbd5e1', 'left', 'top', bw - 24);
      fillRoundRect(ctx, bx + 12, cy + 44, bw - 24, 5, 2.5, 'rgba(255,255,255,0.16)');
      const frac = Math.min(1, s.culture / Math.max(1, nextCost));
      if (frac > 0.01) drawLinearPill(ctx, bx + 12, cy + 44, Math.max(8, (bw - 24) * frac), 5, ['#c084fc', '#fde047'], { radius: 2.5 });
      cy += 68;

      for (const br of CIV_POLICY_BRANCHES) {
        const nodes = CIV_POLICY_NODES.filter((n) => n.branch === br.id);
        const unlocked = nodes.filter((n) => !n.isFinisher && s.unlockedCivPolicyIds.includes(n.id)).length;
        const mastered = nodes.some((n) => n.isFinisher && s.unlockedCivPolicyIds.includes(n.id));
        const boxH = 42 + nodes.length * 53;
        if (cy + boxH >= minY - 20 && cy <= maxY + 20) {
          drawShadowCard(ctx, bx, cy, bw, boxH, { bg: mastered ? '#fffdf5' : '#ffffff', borderColor: mastered ? '#f59e0b' : '#dfd7c7', borderWidth: mastered ? 1.6 : 1.2, radius: 13, accentLeftColor: br.accent, shadowColor: 'rgba(32,26,16,0.05)', shadowBlur: 7, shadowOffsetY: 2 });
          drawText(ctx, app.t(br.name), bx + 13, cy + 14, 11.8, 900, br.accent, 'left', 'middle');
          drawText(ctx, app.t(br.subtitle), bx + 13, cy + 27, 8.8, 600, '#64748b', 'left', 'middle', bw - 120);
          drawText(ctx, mastered ? app.tr('policy.mastered') : `${unlocked}/4`, bx + bw - 11, cy + 17, 9.6, 900, mastered ? '#15803d' : br.accent, 'right', 'middle');

          const spineX = bx + 20;
          ctx.strokeStyle = '#cbd5e1'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(spineX, cy + 60); ctx.lineTo(spineX, cy + 36 + (nodes.length - 1) * 53 + 24); ctx.stroke();

          nodes.forEach((node, nIdx) => {
            const ny = cy + 36 + nIdx * 53, nx = bx + 32, nw = bw - 42;
            const adopted = s.unlockedCivPolicyIds.includes(node.id), check = app.engine.canAdoptCivPolicy(node.id), isFin = Boolean(node.isFinisher);
            ctx.beginPath(); ctx.arc(spineX, ny + 24, isFin ? 6 : 5, 0, Math.PI * 2);
            ctx.fillStyle = adopted ? br.accent : check.ok ? '#fde047' : '#e2e8f0'; ctx.fill();
            ctx.strokeStyle = adopted ? '#fef08a' : br.accent; ctx.lineWidth = 1.5; ctx.stroke();

            fillRoundRect(ctx, nx, ny, nw, 48, 9, adopted ? '#fefce8' : check.ok ? '#f5f3ff' : isFin ? '#f8fafc' : '#ffffff');
            strokeRoundRect(ctx, nx, ny, nw, 48, 9, adopted ? '#f59e0b' : check.ok ? '#9333ea' : '#e2e8f0', adopted || check.ok ? 1.4 : 1);
            drawText(ctx, `${isFin ? '★ ' : ''}${app.t(node.name)}`, nx + 8, ny + 7, 10.6, 900, adopted ? '#92400e' : isFin ? '#64748b' : UI_COLORS.ink, 'left', 'top', nw - 86);
            drawText(ctx, app.t(node.desc), nx + 8, ny + 25, 9.0, 600, '#475569', 'left', 'top', nw - 86);

            const rbx = nx + nw - 74, rby = ny + 11;
            if (adopted) {
              fillRoundRect(ctx, rbx, rby, 68, 26, 7, '#dcfce7');
              drawText(ctx, app.tr('policy.adopted'), rbx + 34, rby + 13.5, 9.2, 900, '#15803d', 'center', 'middle', 64);
            } else if (isFin) {
              fillRoundRect(ctx, rbx, rby, 68, 26, 7, '#f1f5f9');
              drawText(ctx, app.tr('policy.auto_finisher'), rbx + 34, rby + 13.5, 8.6, 800, '#64748b', 'center', 'middle', 64);
            } else if (check.ok) {
              drawGlossyButton(ctx, rbx, rby, 68, 26, { label: `${formatNum(check.cost)} ✦`, colors: ['#9333ea', '#6b21a8'], textColor: '#ffffff', borderColor: '#fde047', radius: 7, fontSize: 9.5, fontWeight: 900, vertical: true });
              addClippedHit(app, `civpol-${node.id}`, nx, ny, nw, 48, minY, maxY, () => {
                if (app.engine.adoptCivPolicy(node.id)) { app.audio.playEraUp(); app.spawnParticles(rbx + 34, rby + 12, 20, ['#fde047', '#c084fc', '#ffffff'], 140); app.saveNow(false); app.markDirty(); }
              });
            } else {
              fillRoundRect(ctx, rbx, rby, 68, 26, 7, '#f1f5f9');
              drawText(ctx, check.prereqMet ? `${formatNum(check.cost)} ✦` : app.tr('policy.locked'), rbx + 34, rby + 13.5, 8.6, 800, '#94a3b8', 'center', 'middle', 64);
            }
          });
        }
        cy += boxH + 10;
      }
    } else {
      for (const sl of slotMeta) {
        drawText(ctx, app.tr(sl.titleKey), bx, cy, 10.8, 900, sl.color);
        cy += 20;
        for (const p of POLICY_CARDS.filter((c) => c.slot === sl.id)) {
          const active = s.activePolicies[sl.id] === p.id, locked = s.ageIndex < p.unlockAge;
          if (cy + 54 >= minY - 10 && cy <= maxY + 10) {
            ctx.save(); if (locked) ctx.globalAlpha = 0.5;
            drawShadowCard(ctx, bx, cy, bw, 54, { bg: active ? '#fffbeb' : '#ffffff', borderColor: active ? '#f59e0b' : '#d7cebc', borderWidth: 1.5, radius: 11, accentLeftColor: sl.color, shadowColor: active ? 'rgba(245,158,11,0.22)' : 'rgba(32,26,16,0.04)', shadowBlur: active ? 10 : 4, shadowOffsetY: 2 });
            const stTxt = locked ? app.tr('policy.unlock_age', { age: p.unlockAge + 1 }) : active ? app.tr('policy.equipped') : app.tr('policy.equip');
            ctx.font = fontSpec(800, 9.5); const stW = Math.max(54, ctx.measureText(stTxt).width + 6);
            drawText(ctx, stTxt, bx + bw - 10, cy + 27, 9.5, 800, locked ? '#94a3b8' : active ? '#b45309' : '#2563eb', 'right', 'middle');
            drawText(ctx, active ? `${app.t(p.name)} ${app.tr('policy.active_tag')}` : app.t(p.name), bx + 13, cy + 10, 11.5, 900, UI_COLORS.ink, 'left', 'top', bw - 30 - stW);
            drawText(ctx, app.t(p.desc), bx + 13, cy + 29, 9.8, 600, '#475569', 'left', 'top', bw - 30 - stW);
            ctx.restore();
            if (!locked) addClippedHit(app, `pol-${p.id}`, bx, cy, bw, 54, minY, maxY, () => { app.audio.playClick(); app.engine.setPolicy(sl.id, p.id); app.saveNow(false); });
          }
          cy += 60;
        }
        cy += 8;
      }
    }
  });
}

// 5. CIV V VICTORY MODAL
function renderVictoryModal(ctx: CanvasRenderingContext2D, app: NativeAppContext): void {
  const s = app.state;
  const dismiss = () => { if (s.victoryBannerId) app.engine.dismissVictoryBanner(); app.closeModal(); };
  drawBackdrop(ctx, app, 'victory-backdrop', true, dismiss);
  const list = app.engine.getVictoryProgress(), activeDef = s.victoryBannerId ? VICTORY_DEFS.find((v) => v.id === s.victoryBannerId) ?? null : null;
  const legacyPct = Math.round(app.engine.getLegacyPrestigeBonus() * 100), happy = app.engine.getHappinessBreakdown();
  const canAscend = app.engine.canAscendDynasty();
  const originDef = CIV_ORIGIN_BY_ID[s.civOrigin ?? 'river_cradle'];
  const dynastyNum = (s.dynastyCount ?? 0) + 1;
  const contentH = 12 + (activeDef ? 118 : 0) + 74 + list.length * 92 + 86 + 52;
  const title = activeDef ? app.t(activeDef.name) : app.lang === 'zh' ? '文明史诗胜利总览' : app.lang === 'es' ? 'RUTAS DE VICTORIA' : 'CIVILIZATION VICTORIES';
  const frame = drawBottomSheetFrame(ctx, app, title, contentH, { icon: 'crown', onClose: () => { app.audio.playClick(); dismiss(); } });

  withSheetScroll(ctx, app, 'modal:victory', frame, contentH, (startY, minY, maxY) => {
    const bx = frame.bodyX, bw = frame.bodyW;
    let cy = startY;
    if (activeDef) {
      drawLinearPill(ctx, bx, cy, bw, 108, ['#78350f', '#1c1917'], { radius: 14, borderColor: '#fde047', borderWidth: 2, shadowColor: 'rgba(245,158,11,0.35)', shadowBlur: 14 });
      drawText(ctx, `✦ ${app.t(activeDef.name)} ✦`, bx + bw * 0.5, cy + 14, 14.5, 900, '#fde047', 'center');
      drawText(ctx, app.t(activeDef.subtitle), bx + bw * 0.5, cy + 37, 10.6, 700, '#fef3c7', 'center', 'top', bw - 20);
      drawText(ctx, app.lang === 'zh' ? '已解锁永久 +25% 全疆域遗产光环，并获赠 +10 全人类卡包！' : app.lang === 'es' ? '¡+25% Aura de Legado permanente y +10 Sobres obtenidos!' : '+25% Permanent Legacy Aura & +10 Humanity Packs unlocked!', bx + bw * 0.5, cy + 58, 10.2, 800, '#86efac', 'center', 'top', bw - 20);
      drawText(ctx, app.lang === 'zh' ? '点击下方「再来一回合」继续冲刺剩余史诗胜利！' : app.lang === 'es' ? 'Pulsa «Solo un turno más» para lograr las 4 Victorias.' : 'Tap "Just One More Turn" below to pursue all 4 Victories!', bx + bw * 0.5, cy + 80, 9.4, 700, '#cbd5e1', 'center', 'top', bw - 20);
      cy += 118;
    }

    drawLinearPill(ctx, bx, cy, bw, 64, ['#0f172a', '#1e293b'], { radius: 12, borderColor: '#fbbf24', borderWidth: 1.3 });
    drawText(ctx, app.lang === 'zh' ? `第 ${dynastyNum} 周目 · ${app.t(originDef.name)} · 遗产 +${legacyPct}%` : app.lang === 'es' ? `Dinastía ${dynastyNum} · ${app.t(originDef.name)} · Legado +${legacyPct}%` : `Dynasty ${dynastyNum} · ${app.t(originDef.name)} · Legacy +${legacyPct}%`, bx + 12, cy + 11, 10.6, 900, '#fde047', 'left', 'top', bw - 24);
    const gaPct = Math.round((s.goldenAgeProgress / Math.max(1, s.goldenAgeTarget)) * 100), hSign = happy.total >= 0 ? `+${happy.total}` : `${happy.total}`;
    const rates = app.engine.getRates();
    const upkeepStr = app.tr('hud.upkeep_label', { val: formatNum(rates.goldUpkeepPerSec) });
    const statusLine =
      app.lang === 'zh'
        ? `满意度 ${hSign} · 黄金时代 ${gaPct}% · ${upkeepStr}`
        : app.lang === 'es'
          ? `Felicidad ${hSign} · Edad de Oro ${gaPct}% · ${upkeepStr}`
          : `Happiness ${hSign} · Golden Age ${gaPct}% · ${upkeepStr}`;
    drawText(ctx, statusLine, bx + 12, cy + 34, 9.2, 700, happy.total >= 6 ? '#4ade80' : happy.total >= 0 ? '#93c5fd' : '#fca5a5', 'left', 'top', bw - 24);
    cy += 74;

    for (const v of list) {
      drawShadowCard(ctx, bx, cy, bw, 84, { bg: v.claimed ? '#fffbeb' : '#ffffff', borderColor: v.claimed ? '#f59e0b' : v.ready ? '#22c55e' : '#dfd7c7', borderWidth: v.claimed || v.ready ? 1.6 : 1.1, radius: 12, accentLeftColor: v.def.accent, shadowBlur: 6 });
      drawText(ctx, app.t(v.def.name), bx + 13, cy + 10, 11.6, 900, UI_COLORS.ink, 'left', 'top', bw - 96);
      drawText(ctx, v.claimed ? (app.lang === 'zh' ? '★ 已达成' : app.lang === 'es' ? '★ LOGRADA' : '★ WON') : `${Math.round(v.pct * 100)}%`, bx + bw - 12, cy + 11, 10.2, 900, v.claimed ? '#15803d' : v.def.accent, 'right');
      drawText(ctx, app.t(v.def.desc), bx + 13, cy + 29, 9.4, 600, '#475569', 'left', 'top', bw - 26);
      drawText(ctx, app.t(v.detail), bx + 13, cy + 46, 9.2, 800, '#64748b', 'left', 'top', bw - 26);
      fillRoundRect(ctx, bx + 13, cy + 66, bw - 26, 6, 3, '#e2e8f0');
      if (v.pct > 0.01) drawLinearPill(ctx, bx + 13, cy + 66, Math.max(8, (bw - 26) * v.pct), 6, [v.def.accent, '#f59e0b'], { radius: 3 });
      if (v.ready && !v.claimed) addClippedHit(app, `vic-claim-${v.id}`, bx, cy, bw, 84, minY, maxY, () => { app.engine.claimVictory(v.id); app.audio.playJackpot(); app.saveNow(false); app.markDirty(); });
      cy += 92;
    }

    // New Dynasty Ascension (New Game+ Prestige Loop)
    drawShadowCard(ctx, bx, cy, bw, 76, { bg: canAscend ? '#faf5ff' : '#f8fafc', borderColor: canAscend ? '#9333ea' : '#cbd5e1', borderWidth: canAscend ? 1.5 : 1.0, radius: 12, accentLeftColor: '#9333ea', shadowBlur: 6 });
    const dBtnW = 86, dBtnX = bx + bw - dBtnW - 10, dBtnY = cy + 22;
    drawText(ctx, app.tr('dynasty.card_title'), bx + 13, cy + 10, 10.8, 900, '#6b21a8', 'left', 'top', bw - (canAscend ? dBtnW + 28 : 24));
    drawWrappedText(ctx, app.tr(canAscend ? 'dynasty.card_sub' : 'dynasty.locked'), bx + 13, cy + 29, bw - (canAscend ? dBtnW + 28 : 24), 13.5, { font: fontSpec(600, 8.9), color: '#475569', maxLines: 3 });
    if (canAscend) {
      drawGlossyButton(ctx, dBtnX, dBtnY, dBtnW, 32, { label: app.tr('dynasty.btn'), colors: ['#9333ea', '#6b21a8'], textColor: '#ffffff', borderColor: '#fde047', radius: 9, fontSize: 9.8, fontWeight: 900, vertical: true });
      addClippedHit(app, 'vic-dynasty-ascend', dBtnX - 2, dBtnY - 2, dBtnW + 4, 36, minY, maxY, () => {
        app.audio.playClick();
        if (s.victoryBannerId) app.engine.dismissVictoryBanner();
        app.openModal({ kind: 'originPicker', mode: 'dynasty', selectedOrigin: s.civOrigin ?? 'river_cradle' });
      });
    }
    cy += 84;

    cy += 4;
    drawGlossyButton(ctx, bx, cy, bw, 40, { label: app.lang === 'zh' ? '✦ 再来一回合 · 继续书写文明' : app.lang === 'es' ? '✦ SOLO UN TURNO MÁS...' : '✦ JUST ONE MORE TURN...', colors: ['#df9323', '#b86c0e'], textColor: '#ffffff', borderColor: '#fef08a', radius: 11, fontSize: 12, fontWeight: 900, vertical: true });
    addClippedHit(app, 'vic-one-more-turn', bx, cy, bw, 40, minY, maxY, () => { app.audio.playClick(); dismiss(); app.markDirty(); });
  });
}

// 5b. CIVILIZATION ORIGIN PICKER MODAL (New Era & Dynasty Ascension)
function renderOriginPickerModal(ctx: CanvasRenderingContext2D, app: NativeAppContext, modal: Extract<NonNullable<NativeAppContext['activeModal']>, { kind: 'originPicker' }>): void {
  drawBackdrop(ctx, app, 'origin-backdrop', true);
  const selected: CivOriginId = modal.selectedOrigin ?? 'river_cradle';
  const isDynasty = modal.mode === 'dynasty';
  const nextDynasty = (app.state.dynastyCount ?? 0) + 1;
  const estBodyW = app.viewport.width - 28;
  ctx.font = fontSpec(600, 10);
  const subTxt = isDynasty
    ? app.tr('origin.dynasty_sub', { num: nextDynasty + 1, pct: nextDynasty * 15 })
    : app.tr('origin.modal_sub');
  const subLines = wrapTextLines(ctx, subTxt, estBodyW - 8, 3);
  const subH = subLines.length * 14 + 10;
  const contentH = 8 + subH + CIV_ORIGINS.length * 102 + 56;
  const frame = drawBottomSheetFrame(ctx, app, app.tr('origin.modal_title'), contentH, { icon: 'crown', borderColor: isDynasty ? '#9333ea' : '#f59e0b' });

  withSheetScroll(ctx, app, 'modal:originPicker', frame, contentH, (startY, minY, maxY) => {
    const bx = frame.bodyX, bw = frame.bodyW;
    let cy = startY;
    for (const ln of subLines) {
      drawText(ctx, ln, bx + 4, cy, 10, 600, isDynasty ? '#6b21a8' : '#64748b');
      cy += 14;
    }
    cy += 8;

    for (const o of CIV_ORIGINS) {
      const isSel = o.id === selected;
      const cardH = 94;
      if (cy + cardH >= minY - 20 && cy <= maxY + 20) {
        drawShadowCard(ctx, bx, cy, bw, cardH, {
          bg: isSel ? '#fffbeb' : '#ffffff',
          borderColor: isSel ? '#f59e0b' : '#dfd7c7',
          borderWidth: isSel ? 2.0 : 1.1,
          radius: 13,
          accentLeftColor: o.accent,
          shadowColor: isSel ? 'rgba(245,158,11,0.22)' : 'rgba(32,26,16,0.05)',
          shadowBlur: isSel ? 10 : 5,
          shadowOffsetY: 2,
        });
        drawText(ctx, app.t(o.name), bx + 13, cy + 9, 11.8, 900, o.accent, 'left', 'top', bw - 48);
        drawText(ctx, app.t(o.subtitle), bx + 13, cy + 25, 8.9, 700, '#64748b', 'left', 'top', bw - 48);
        if (isSel) {
          fillRoundRect(ctx, bx + bw - 30, cy + 10, 20, 20, 10, '#f59e0b');
          drawText(ctx, '✓', bx + bw - 20, cy + 20.5, 11, 900, '#ffffff', 'center', 'middle');
        }
        drawWrappedText(ctx, `+ ${app.t(o.pros)}`, bx + 13, cy + 43, bw - 26, 13, { font: fontSpec(700, 8.9), color: '#15803d', maxLines: 2 });
        drawText(ctx, `− ${app.t(o.cons)}`, bx + 13, cy + 74, 8.6, 700, o.id === 'river_cradle' ? '#64748b' : '#b91c1c', 'left', 'top', bw - 26);

        addClippedHit(app, `origin-pick-${o.id}`, bx, cy, bw, cardH, minY, maxY, () => {
          app.audio.playClick();
          modal.selectedOrigin = o.id;
          app.markDirty();
        });
      }
      cy += cardH + 8;
    }

    cy += 4;
    drawGlossyButton(ctx, bx, cy, bw, 44, {
      label: app.tr(isDynasty ? 'origin.dynasty_start_btn' : 'origin.start_btn'),
      colors: isDynasty ? ['#9333ea', '#6b21a8'] : ['#f59e0b', '#d97706', '#b45309'],
      textColor: '#ffffff',
      borderColor: '#fef08a',
      glowColor: isDynasty ? 'rgba(147,51,234,0.4)' : 'rgba(217,119,6,0.4)',
      glowBlur: 10,
      radius: 11,
      fontSize: 12.6,
      fontWeight: 900,
      vertical: true,
    });
    addClippedHit(app, 'origin-confirm', bx, cy, bw, 44, minY, maxY, () => {
      const chosen: CivOriginId = (app.activeModal?.kind === 'originPicker' ? app.activeModal.selectedOrigin : undefined) ?? selected;
      app.audio.unlock();
      app.audio.playEraUp();
      if (isDynasty) {
        if (app.engine.ascendNewDynasty(chosen)) {
          app.state = app.engine.state;
          app.closeModal();
          app.openTab('realm');
          app.spawnParticles(app.viewport.width * 0.5, app.viewport.height * 0.45, 36, ['#fde047', '#c084fc', '#ffffff'], 190);
          app.saveNow(false);
          app.markDirty();
        }
      } else {
        clearSavedGame();
        app.savedEnvelope = null;
        app.settings.cardInspectTutDone = false;
        app.persistSettings();
        app.tutorial.cardInspectUid = null;
        app.closeModal();
        app.startGame(true, chosen);
        app.markDirty();
      }
    });
  });
}

// 6. CRISIS / OPPORTUNITY MODAL
function renderCrisisModal(ctx: CanvasRenderingContext2D, app: NativeAppContext): void {
  const c = app.state.activeCrisis;
  if (!c) { app.closeModal(); return; }
  drawBackdrop(ctx, app, 'crisis-backdrop', true);
  const isGood = c.type === 'opportunity' || c.type === 'discovery' || c.type === 'festival', adsEnabled = isRewardedAdUiEnabled();
  ctx.font = fontSpec(600, 11);
  const descLines = wrapTextLines(ctx, app.t(c.desc), app.viewport.width - 28, 4);
  const contentH = 44 + descLines.length * 15 + c.choices.length * 134 + (adsEnabled ? 42 : 0);
  const frame = drawBottomSheetFrame(ctx, app, `${isGood ? '✦' : '!'} ${app.tr(isGood ? 'crisis.header_good' : 'crisis.header')}`, contentH, { borderColor: isGood ? '#f59e0b' : '#fca5a5' });

  withSheetScroll(ctx, app, 'modal:crisis', frame, contentH, (startY, minY, maxY) => {
    const bx = frame.bodyX, bw = frame.bodyW;
    let cy = startY;
    drawText(ctx, app.t(c.title), bx, cy, 15, 900, UI_COLORS.ink, 'left', 'top', bw); cy += 22;
    cy += drawWrappedText(ctx, app.t(c.desc), bx, cy, bw, 15, { color: '#475569', font: fontSpec(600, 11), maxLines: 4 }) + 10;

    c.choices.forEach((ch, idx) => {
      const seatMeta = COUNCIL_SEATS.find((x) => x.id === ch.seat) ?? COUNCIL_SEATS[0];
      const seated = app.engine.getCouncilCard(ch.seat), curScore = app.engine.getSeatScore(ch.seat), req = app.engine.getCrisisThreshold(ch.baseThreshold);
      const chance = app.engine.getCrisisWinChance(ch.seat, ch.baseThreshold), isStrong = curScore >= req;

      drawShadowCard(ctx, bx, cy, bw, 124, { bg: isStrong ? '#f4fdf7' : '#fff7f7', borderColor: isStrong ? '#22c55e' : '#fca5a5', borderWidth: 1.5, radius: 12, shadowBlur: 5 });
      const chTxt = app.tr('crisis.chance', { chance });
      ctx.font = fontSpec(900, 10.5); const chW = ctx.measureText(chTxt).width + 6;
      drawText(ctx, chTxt, bx + bw - 10, cy + 10, 10.5, 900, isStrong ? '#15803d' : '#dc2626', 'right');
      drawText(ctx, `${idx + 1}. ${app.t(ch.label)}`, bx + 10, cy + 10, 12, 900, UI_COLORS.ink, 'left', 'top', bw - 26 - chW);
      drawText(ctx, app.tr('crisis.check_line', { seat: app.t(seatMeta.name), stat: app.t(STAT_META[seatMeta.stat].label), holder: seated ? app.t(seated.name) : app.tr('crisis.vacant'), score: curScore, req }), bx + 10, cy + 30, 9.8, 600, '#475569', 'left', 'top', bw - 20);

      fillRoundRect(ctx, bx + 10, cy + 48, bw - 20, 6, 3, 'rgba(148,163,184,0.28)');
      fillRoundRect(ctx, bx + 10, cy + 48, (bw - 20) * Math.min(1, Math.max(0.04, curScore / Math.max(1, req))), 6, 3, isStrong ? '#22c55e' : '#ef4444');
      drawText(ctx, app.tr('crisis.outcome_line', { gold: Math.round(ch.rewardGold * AGES[app.state.ageIndex].popMultiplier), packs: ch.rewardPacks, pop: Math.round(ch.failPopLossPct * 100), goldLoss: Math.round(ch.failGoldLossPct * 100) }), bx + 10, cy + 61, 9.3, 600, '#64748b', 'left', 'top', bw - 20);

      const swapW = isStrong ? 0 : 98, execW = isStrong ? bw - 20 : bw - 28 - swapW;
      drawGlossyButton(ctx, bx + 10, cy + 82, execW, 32, { label: isStrong ? app.tr('crisis.execute') : app.tr('crisis.risk_it'), colors: isStrong ? ['#1ea34e', '#15803d'] : ['#dc2626', '#b91c1c'], textColor: '#ffffff', radius: 8, fontSize: 11, fontWeight: 900, vertical: true });
      addClippedHit(app, `crisis-do-${idx}`, bx + 10, cy + 82, execW, 32, minY, maxY, () => {
        app.closeModal();
        if (app.engine.resolveCrisis(idx as 0 | 1)) app.audio.playQuestClaim(); else app.audio.playDefeat();
        app.saveNow(false);
      });
      if (!isStrong) {
        drawGlossyButton(ctx, bx + 18 + execW, cy + 82, swapW, 32, { label: app.tr('crisis.swap_official'), colors: ['#df9323', '#b86c0e'], textColor: '#ffffff', radius: 8, fontSize: 10.2, fontWeight: 800, vertical: true });
        addClippedHit(app, `crisis-swap-${ch.seat}`, bx + 18 + execW, cy + 82, swapW, 32, minY, maxY, () => { app.audio.playClick(); app.openModal({ kind: 'seatPicker', seatId: ch.seat }); });
      }
      cy += 134;
    });

    if (adsEnabled) {
      drawAdRowButton(ctx, app, 'crisis-ad-aid', bx, cy, bw, 42, app.tr('crisis.ad_aid'), '▶ AD', false, minY, maxY, () => {
        app.audio.playClick();
        app.triggerRewardedAd('crisis_aid', () => { app.closeModal(); app.engine.rewardAdCrisisAid(); }, { rewardBadges: [app.tr('ad_reward.crisis_resolved'), app.tr('ad_reward.plus_1_pack')] });
      });
    }
  });
}

// 7. TECH UNLOCK MODAL
function renderTechUnlockModal(ctx: CanvasRenderingContext2D, app: NativeAppContext, tech: Extract<NonNullable<NativeAppContext['activeModal']>, { kind: 'techUnlock' }>['tech']): void {
  const dismissStay = () => { app.engine.clearRecentTechUnlock(); app.closeModal(); };
  drawBackdrop(ctx, app, 'tech-unlock-backdrop', true, dismissStay);
  const textW = app.viewport.width - 36;
  ctx.font = fontSpec(600, 11.2);
  const contentH = 172 + wrapTextLines(ctx, app.t(tech.desc), textW, 4).length * 16;
  const frame = drawBottomSheetFrame(ctx, app, `✦ ${app.tr('tech.discovery_kicker')}`, contentH, { borderColor: '#22c55e', onClose: () => { app.audio.playClick(); dismissStay(); } });
  const cx = frame.sheetW * 0.5;
  let cy = frame.bodyY + 14;
  drawText(ctx, app.t(tech.name), cx, cy, 20, 900, UI_COLORS.ink, 'center', 'top', textW); cy += 28;
  drawText(ctx, app.t(tech.mapUnlockLabel), cx, cy, 12.5, 800, '#2563eb', 'center', 'top', textW); cy += 24;
  cy += drawWrappedText(ctx, app.t(tech.desc), cx, cy, textW, 16, { align: 'center', color: '#475569', font: fontSpec(600, 11.2), maxLines: 4 }) + 16;

  drawGlossyButton(ctx, frame.bodyX, cy, frame.bodyW, 44, { label: app.tr('tech.view_map'), colors: ['#22c55e', '#15803d'], textColor: '#ffffff', borderColor: 'rgba(187,247,208,0.85)', glowColor: 'rgba(21,128,61,0.34)', glowBlur: 12, radius: 11, fontSize: 12.5, fontWeight: 900, vertical: true });
  app.hits.addHit('tech-unlock-view-map', frame.bodyX, cy, frame.bodyW, 44, () => {
    app.audio.playEraUp(); app.engine.clearRecentTechUnlock(); focusSettlementOnMap(app, resolveTechTargetSettlement(tech.id), tech.mapUnlockLabel);
  });
  cy += 52;
  drawShadowCard(ctx, frame.bodyX, cy, frame.bodyW, 38, { bg: '#ffffff', borderColor: '#d7cebc', borderWidth: 1.2, radius: 10, shadowBlur: 4, shadowOffsetY: 1 });
  drawText(ctx, app.tr('tech.stay_here'), cx, cy + 19.5, 12, 800, '#475569', 'center', 'middle');
  app.hits.addHit('tech-unlock-stay', frame.bodyX, cy, frame.bodyW, 38, () => { app.audio.playClick(); dismissStay(); });
}

// 8. OFFLINE EARNINGS MODAL
function renderOfflineModal(ctx: CanvasRenderingContext2D, app: NativeAppContext, reward: { elapsedSec: number; gold: number; science: number; pop: number }): void {
  drawBackdrop(ctx, app, 'offline-backdrop', false);
  const adsEnabled = isRewardedAdUiEnabled();
  const contentH = 174 + (adsEnabled ? 52 : 0);
  const frame = drawBottomSheetFrame(ctx, app, app.tr('offline.kicker'), contentH, { borderColor: '#f59e0b', hideClose: true });
  const cx = frame.sheetW * 0.5, bx = frame.bodyX, bw = frame.bodyW;
  let cy = frame.bodyY + 12;

  const mins = Math.max(1, Math.round(reward.elapsedSec / 60));
  const durTxt = mins >= 60 ? app.tr('offline.dur_hm', { h: Math.floor(mins / 60), m: mins % 60 }) : app.tr('offline.dur_m', { m: mins });
  drawText(ctx, app.tr('offline.title'), cx, cy, 17.5, 900, UI_COLORS.ink, 'center'); cy += 24;
  drawText(ctx, app.tr('offline.desc', { duration: durTxt }), cx, cy, 11, 600, '#64748b', 'center', 'top', bw); cy += 22;

  const tileW = (bw - 16) / 3;
  [
    { label: app.tr('offline.gold'), val: `+${formatNum(reward.gold)}`, color: '#d97706' },
    { label: app.tr('offline.science'), val: `+${formatNum(reward.science)}`, color: '#2563eb' },
    { label: app.tr('offline.pop'), val: `+${formatNum(reward.pop)}`, color: '#15803d' },
  ].forEach((tl, idx) => {
    const tx = bx + idx * (tileW + 8);
    drawShadowCard(ctx, tx, cy, tileW, 58, { bg: '#ffffff', borderColor: UI_COLORS.cardBorder, radius: 12, shadowBlur: 5 });
    drawText(ctx, tl.label, tx + tileW * 0.5, cy + 11, 9.5, 700, '#64748b', 'center');
    drawText(ctx, tl.val, tx + tileW * 0.5, cy + 30, 15, 900, tl.color, 'center');
  });
  cy += 72;

  const applyReward = (mult: 1 | 2) => {
    app.state.gold += reward.gold * mult; app.state.science += reward.science * mult;
    app.state.population = Math.min(Math.max(app.state.popCap, app.state.population), app.state.population + reward.pop * mult);
    app.closeModal(); app.saveNow(false);
    app.spawnParticles(cx, app.viewport.height * 0.45, 24, ['#fde047', '#f59e0b', '#4ade80'], 160);
    app.spawnFloatText(cx, app.viewport.height * 0.45, `+${formatNum(reward.gold * mult)}G`, '#fde047', 1.15);
  };

  if (adsEnabled) {
    const lbl = app.lang === 'zh' ? `2× 双倍领取 (+${formatNum(reward.gold * 2)}G)` : app.lang === 'es' ? `2× Reclamar (+${formatNum(reward.gold * 2)}G)` : `2× Claim Earnings (+${formatNum(reward.gold * 2)}G)`;
    drawAdRowButton(ctx, app, 'offline-claim-2x', bx, cy, bw, 42, lbl, '2× AD', false, 0, app.viewport.height, () => {
      app.audio.playClick();
      app.triggerRewardedAd('daily_double', () => { app.audio.playEraUp(); applyReward(2); }, { rewardBadges: [app.tr('ad_reward.offline_2x'), `+${formatNum(reward.gold * 2)}G`, `+${formatNum(reward.science * 2)} SCI`] });
    });
    cy += 52;
  }
  drawGlossyButton(ctx, bx, cy, bw, 44, { label: app.tr('offline.claim'), colors: ['#df9323', '#b86c0e'], textColor: '#ffffff', borderColor: 'rgba(254,240,138,0.75)', radius: 11, fontSize: 13, fontWeight: 900, vertical: true });
  app.hits.addHit('offline-claim-1x', bx, cy, bw, 44, () => { app.audio.playQuestClaim(); applyReward(1); });
}

// 9. 7-DAY DAILY CHECK-IN MODAL
function drawMiniHeroFoilPack(ctx: CanvasRenderingContext2D, cx: number, cy: number, packs: number, timeSec: number): void {
  const pw = 54, ph = 74;
  ctx.save(); ctx.translate(cx, cy + Math.sin(timeSec * 3.4) * 1.5);
  const aura = ctx.createRadialGradient(0, 0, 6, 0, 0, 46);
  aura.addColorStop(0, 'rgba(254,240,138,0.58)'); aura.addColorStop(0.55, 'rgba(245,158,11,0.24)'); aura.addColorStop(1, 'rgba(245,158,11,0)');
  ctx.fillStyle = aura; ctx.beginPath(); ctx.arc(0, 0, 46, 0, Math.PI * 2); ctx.fill();
  ctx.rotate(-0.09);

  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.52)'; ctx.shadowBlur = 14; ctx.shadowOffsetY = 6;
  const foil = ctx.createLinearGradient(-pw * 0.5, -ph * 0.5, pw * 0.5, ph * 0.5);
  foil.addColorStop(0, '#FEF08A'); foil.addColorStop(0.28, '#F59E0B'); foil.addColorStop(0.62, '#B45309'); foil.addColorStop(0.85, '#FBBF24'); foil.addColorStop(1, '#FEF9C3');
  ctx.fillStyle = foil; ctx.beginPath(); ctx.roundRect(-pw * 0.5, -ph * 0.5, pw, ph, 7); ctx.fill();
  ctx.restore();

  ctx.save(); ctx.beginPath(); ctx.roundRect(-pw * 0.5, -ph * 0.5, pw, ph, 7); ctx.clip();
  ctx.fillStyle = 'rgba(120,53,15,0.45)'; ctx.fillRect(-pw * 0.5, -ph * 0.5, pw, 9); ctx.fillRect(-pw * 0.5, ph * 0.5 - 9, pw, 9);
  fillRoundRect(ctx, -pw * 0.5 + 5, -ph * 0.5 + 13, pw - 10, ph - 26, 4, '#1C1427');
  strokeRoundRect(ctx, -pw * 0.5 + 5, -ph * 0.5 + 13, pw - 10, ph - 26, 4, '#FDE047', 1.2);
  drawVectorIcon(ctx, 'star', 0, -2, 22, '#FDE047', 1.6);
  drawVectorIcon(ctx, 'sparkle', 0, -2, 10, '#FFFBEB', 1.4);
  const sheen = ctx.createLinearGradient(-pw * 0.7, -ph * 0.3, pw * 0.7, ph * 0.3);
  sheen.addColorStop(0.25, 'rgba(255,255,255,0)'); sheen.addColorStop(0.48, 'rgba(255,255,255,0.38)'); sheen.addColorStop(0.62, 'rgba(255,255,255,0)');
  ctx.fillStyle = sheen; ctx.fillRect(-pw * 0.5, -ph * 0.5, pw, ph);
  ctx.restore();
  strokeRoundRect(ctx, -pw * 0.5 + 0.75, -ph * 0.5 + 0.75, pw - 1.5, ph - 1.5, 6.25, '#FEF9C3', 1.5);

  ctx.rotate(0.09);
  const qtyTxt = `×${packs}`; ctx.font = fontSpec(900, 11.5);
  const qw = Math.max(28, Math.ceil(ctx.measureText(qtyTxt).width) + 12), qx = pw * 0.5 - qw * 0.62, qy = ph * 0.5 - 14.4;
  drawLinearPill(ctx, qx, qy, qw, 20, ['#EF4444', '#B91C1C'], { radius: 10, borderColor: '#FEF08A', borderWidth: 1.6, shadowColor: 'rgba(0,0,0,0.45)', shadowBlur: 6, shadowOffsetY: 2 });
  drawText(ctx, qtyTxt, qx + qw * 0.5, qy + 10.5, 11.5, 900, '#FFFFFF', 'center', 'middle');
  ctx.restore();
}

function renderDailyCheckInModal(ctx: CanvasRenderingContext2D, app: NativeAppContext, modal: Extract<NonNullable<NativeAppContext['activeModal']>, { kind: 'daily_checkin' }>): void {
  drawBackdrop(ctx, app, 'checkin-backdrop', true);
  const s = app.state, set = app.settings, timeSec = app.fx.timeSec;
  const effAge = app.screenMode === 'title' && app.savedEnvelope?.state ? app.savedEnvelope.state.ageIndex : s.ageIndex;
  const ageMul = AGES[effAge]?.popMultiplier ?? 1;
  const activeDay = Math.max(1, Math.min(7, modal.day || 1)), claimed = Boolean(modal.alreadyClaimed || set.todayCheckedIn);
  const todayTier = DAILY_CHECKIN_REWARDS[activeDay - 1] ?? DAILY_CHECKIN_REWARDS[0];
  const rewardPacks = todayTier.packs, rewardGold = Math.round(todayTier.gold * ageMul), adsEnabled = isRewardedAdUiEnabled();
  const contentH = 296 + (claimed ? 46 : adsEnabled ? 100 : 48);
  const frame = drawBottomSheetFrame(ctx, app, app.tr('checkin.kicker'), contentH, { icon: 'gift', borderColor: '#f59e0b' });

  withSheetScroll(ctx, app, 'modal:daily_checkin', frame, contentH, (startY, minY, maxY) => {
    const cx = frame.sheetW * 0.5, bx = frame.bodyX, bw = frame.bodyW;
    let cy = startY;

    // Hero Pack Showcase Banner
    drawLinearPill(ctx, bx, cy, bw, 114, ['#191326', '#2B1B12', '#1A1222'], { radius: 16, borderColor: '#FBBF24', borderWidth: 1.8, shadowColor: 'rgba(180,83,9,0.34)', shadowBlur: 18, shadowOffsetY: 5 });
    const packCx = bx + 50, packCy = cy + 59;
    ctx.save(); ctx.beginPath(); ctx.roundRect(bx, cy, bw, 114, 16); ctx.clip();
    const rg = ctx.createRadialGradient(packCx, packCy, 8, packCx, packCy, 155);
    rg.addColorStop(0, 'rgba(251,191,36,0.38)'); rg.addColorStop(0.45, 'rgba(217,119,6,0.14)'); rg.addColorStop(1, 'rgba(25,19,38,0)');
    ctx.fillStyle = rg; ctx.fillRect(bx, cy, bw, 114);
    ctx.fillStyle = 'rgba(253,224,71,0.10)';
    for (let i = 0; i < 12; i++) {
      const a0 = (i / 12) * Math.PI * 2 + timeSec * 0.12, a1 = a0 + 0.11;
      ctx.beginPath(); ctx.moveTo(packCx, packCy); ctx.lineTo(packCx + Math.cos(a0) * 190, packCy + Math.sin(a0) * 190); ctx.lineTo(packCx + Math.cos(a1) * 190, packCy + Math.sin(a1) * 190); ctx.closePath(); ctx.fill();
    }
    drawVectorIcon(ctx, 'sparkle', bx + 18, cy + 20, 10, 'rgba(254,240,138,0.85)', 1.2);
    drawVectorIcon(ctx, 'sparkle', bx + bw - 22, cy + 20, 11, 'rgba(254,240,138,0.85)', 1.2);
    ctx.restore();
    drawMiniHeroFoilPack(ctx, packCx, packCy, rewardPacks, timeSec);

    const textX = bx + 98, textMaxW = bw - 110;
    const kickTxt = app.tr('checkin.hero_kicker', { day: activeDay });
    ctx.font = fontSpec(900, 9.2);
    const kickW = Math.min(textMaxW, Math.ceil(ctx.measureText(truncateText(ctx, kickTxt, textMaxW - 14)).width) + 14);
    drawLinearPill(ctx, textX, cy + 12, kickW, 18, ['rgba(245,158,11,0.34)', 'rgba(180,83,9,0.28)'], { radius: 9, borderColor: 'rgba(253,224,71,0.65)', borderWidth: 1 });
    drawText(ctx, kickTxt, textX + 7, cy + 21.5, 9.2, 900, '#FEF08A', 'left', 'middle', kickW - 12);

    const hlUsedH = drawWrappedText(ctx, app.tr(claimed ? 'checkin.hero_claimed_headline' : 'checkin.hero_headline', { packs: rewardPacks }), textX, cy + 35, textMaxW, 19.5, { font: fontSpec(900, 15.5), color: '#FFFBEB', maxLines: 2 });
    const pillRowY = Math.min(cy + 86, cy + 42 + hlUsedH);
    const gTxt = app.tr('checkin.hero_gold_pill', { gold: formatNum(rewardGold) });
    ctx.font = fontSpec(900, 9.6);
    const gW = Math.min(textMaxW - 54, Math.ceil(ctx.measureText(gTxt).width) + 24);
    drawLinearPill(ctx, textX, pillRowY, gW, 20, ['#FEF08A', '#F59E0B'], { radius: 10, borderColor: '#FFFBEB', borderWidth: 1 });
    drawVectorIcon(ctx, 'coin', textX + 10.5, pillRowY + 10, 11, '#78350F', 2);
    drawText(ctx, gTxt, textX + 18, pillRowY + 10.5, 9.6, 900, '#451A03', 'left', 'middle', gW - 21);

    const dpTxt = app.tr('checkin.day_progress', { day: activeDay }); ctx.font = fontSpec(800, 9.2);
    const dpW = Math.ceil(ctx.measureText(dpTxt).width) + 12, dpX = textX + gW + 6;
    if (dpX + dpW <= bx + bw - 8) {
      drawLinearPill(ctx, dpX, pillRowY, dpW, 20, ['rgba(255,255,255,0.14)', 'rgba(255,255,255,0.08)'], { radius: 10, borderColor: 'rgba(255,255,255,0.25)', borderWidth: 1 });
      drawText(ctx, dpTxt, dpX + dpW * 0.5, pillRowY + 10.5, 9.2, 800, '#E2E8F0', 'center', 'middle');
    }
    cy += 126;

    // 7-Day Grid
    const drawDayCell = (tier: (typeof DAILY_CHECKIN_REWARDS)[number], x: number, y: number, w: number) => {
      const isPast = tier.day < activeDay || (claimed && tier.day === activeDay), isToday = !claimed && tier.day === activeDay, isGrand = Boolean(tier.isGrand);
      drawShadowCard(ctx, x, y, w, 68, { bg: isToday ? '#fffbeb' : isPast ? '#f0fdf4' : isGrand ? '#fef9e7' : '#ffffff', borderColor: isToday ? '#f59e0b' : isPast ? '#4ade80' : isGrand ? '#eab308' : '#e4ddd0', borderWidth: isToday ? 2.2 : 1.1, radius: 11, shadowColor: isToday ? 'rgba(245,158,11,0.34)' : 'rgba(24,32,47,0.04)', shadowBlur: isToday ? 12 : 4, shadowOffsetY: 2 });
      if (isToday) {
        const rTxt = `${app.tr('checkin.today')} · ${app.tr('checkin.ready_tag')}`; ctx.font = fontSpec(900, 8.2);
        const pW = Math.min(w - 6, Math.ceil(ctx.measureText(rTxt).width) + 10);
        drawLinearPill(ctx, x + (w - pW) * 0.5, y + 4.5, pW, 14.5, ['#F59E0B', '#D97706'], { radius: 7.25 });
        drawText(ctx, rTxt, x + w * 0.5, y + 12, 8.2, 900, '#FFFFFF', 'center', 'middle', pW - 4);
      } else {
        drawText(ctx, app.tr('checkin.day_short', { day: tier.day }), x + w * 0.5, y + 7, 8.8, 900, isPast ? '#15803d' : isGrand ? '#b45309' : '#64748b', 'center');
      }
      drawText(ctx, isPast ? '✓' : isGrand ? `★ +${tier.packs}P` : `+${tier.packs}P`, x + w * 0.5, y + 25, isGrand ? 14.5 : isToday ? 13.5 : 12.5, 900, isPast ? '#15803d' : isToday || isGrand ? '#b45309' : UI_COLORS.ink, 'center');
      drawText(ctx, `+${formatNum(Math.round(tier.gold * ageMul))}G`, x + w * 0.5, y + 48, 9, 700, isPast ? '#16a34a' : '#9a5d0a', 'center');
    };
    const col4W = (bw - 21) / 4;
    for (let i = 0; i < 4; i++) drawDayCell(DAILY_CHECKIN_REWARDS[i], bx + i * (col4W + 7), cy, col4W);
    cy += 76;
    drawDayCell(DAILY_CHECKIN_REWARDS[4], bx, cy, col4W);
    drawDayCell(DAILY_CHECKIN_REWARDS[5], bx + col4W + 7, cy, col4W);
    drawDayCell(DAILY_CHECKIN_REWARDS[6], bx + 2 * (col4W + 7), cy, col4W * 2 + 7);
    cy += 82;

    const grant = (mult: 1 | 2) => {
      commitDailyCheckIn(set);
      app.state.packsAvailable += rewardPacks * mult; app.state.gold += rewardGold * mult;
      app.engine.recomputeDerived(); app.saveNow(false);
      app.spawnParticles(cx, app.viewport.height * 0.45, 32, ['#fde047', '#f59e0b', '#4ade80', '#ffffff'], 195);
      app.spawnFloatText(cx, app.viewport.height * 0.44, `+${rewardPacks * mult}P · +${formatNum(rewardGold * mult)}G`, '#fde047', 1.2);
    };

    if (!claimed) {
      drawGlossyButton(ctx, bx, cy, bw, 48, { label: app.tr('checkin.claim_big', { packs: rewardPacks }), sublabel: app.tr('checkin.claim_big_sub', { gold: formatNum(rewardGold) }), sublabelColor: 'rgba(255,251,235,0.9)', colors: ['#22C55E', '#16A34A', '#15803D'], textColor: '#FFFFFF', borderColor: '#FEF08A', glowColor: 'rgba(22,163,74,0.48)', glowBlur: 16, radius: 13, fontSize: 14.5, fontWeight: 900, icon: 'gift', iconSize: 16, vertical: true });
      addClippedHit(app, 'checkin-claim-1x', bx, cy, bw, 48, minY, maxY, () => { app.audio.playQuestClaim(); grant(1); app.closeModal(); });
      if (adsEnabled) {
        cy += 58;
        drawAdRowButton(ctx, app, 'checkin-claim-2x', bx, cy, bw, 42, app.tr('checkin.claim_2x_big', { packs: rewardPacks * 2, gold: formatNum(rewardGold * 2) }), '▶ 2× AD', false, minY, maxY, () => {
          app.audio.playClick();
          app.triggerRewardedAd('day2_double', () => { app.closeModal(); grant(2); }, { rewardBadges: [app.tr('ad_reward.checkin_2x'), `+${rewardPacks * 2} ${app.tr('nav.packs')}`, `+${formatNum(rewardGold * 2)}G`] });
        });
      }
    } else {
      drawGlossyButton(ctx, bx, cy, bw, 46, { label: app.tr('checkin.done'), colors: ['#22c55e', '#15803d'], textColor: '#ffffff', borderColor: '#bbf7d0', radius: 12, fontSize: 13, fontWeight: 900, icon: 'check', iconSize: 14, vertical: true });
      addClippedHit(app, 'checkin-done-close', bx, cy, bw, 46, minY, maxY, () => { app.audio.playClick(); app.closeModal(); });
    }
  }, true);
}

// 10. SPIRIT ASCENSION GUIDANCE MODAL
function renderSpiritAscensionModal(ctx: CanvasRenderingContext2D, app: NativeAppContext, modal: Extract<NonNullable<NativeAppContext['activeModal']>, { kind: 'spirit_ascension' }>): void {
  const spirit = app.state.heroicSpirits.find((c) => c.uid === modal.spiritUid) ?? app.state.heroicSpirits[app.state.heroicSpirits.length - 1] ?? null;
  const ack = () => { app.settings.firstSpiritGuideShown = true; app.persistSettings(); app.engine.clearNewlyAscendedSpirit(); };
  if (!spirit) { ack(); app.closeModal(); return; }
  const dismiss = () => { ack(); app.closeModal(); app.saveNow(false); };
  drawBackdrop(ctx, app, 'spirit-ascension-backdrop', true, dismiss);

  const cardTextW = Math.max(120, app.viewport.width - 84);
  const spProf = getSpiritCombatProfile(spirit);
  const skillName = `${app.t(spProf.def.badge)} · ${app.t(spProf.def.skillName)}`;
  const skillDesc = `${app.t(spProf.def.mechanicDesc)} · ${app.tr('spirit_guide.counter_tip')}`;
  ctx.font = fontSpec(600, 10.4);
  const c1Lines = wrapTextLines(ctx, app.tr('spirit_guide.card1_body'), cardTextW, 3);
  const c2Lines = wrapTextLines(ctx, app.tr('spirit_guide.card2_body'), cardTextW, 3);
  const c3DescLines = wrapTextLines(ctx, skillDesc, cardTextW, 3);
  ctx.font = fontSpec(900, 11.2);
  const c3SkillLines = wrapTextLines(ctx, `✦ ${skillName}`, cardTextW, 2);
  const c1H = Math.max(54, 37 + c1Lines.length * 14.5), c2H = Math.max(54, 37 + c2Lines.length * 14.5), c3H = Math.max(64, 37 + c3SkillLines.length * 15 + c3DescLines.length * 14.5);
  const contentH = 12 + 128 + 10 + c1H + 8 + c2H + 8 + c3H + 12 + 48;
  const frame = drawBottomSheetFrame(ctx, app, `✦ ${app.tr('spirit_guide.sheet_title')}`, contentH, { borderColor: '#f59e0b', onClose: () => { app.audio.playClick(); dismiss(); } });

  withSheetScroll(ctx, app, 'modal:spirit_ascension', frame, contentH, (startY, minY, maxY) => {
    const bx = frame.bodyX, bw = frame.bodyW, tSec = app.fx.timeSec;
    let cy = startY;

    drawLinearPill(ctx, bx, cy, bw, 128, ['#120d1d', '#281908', '#141022'], { radius: 16, borderColor: '#f59e0b', borderWidth: 1.6, shadowColor: 'rgba(180,110,12,0.28)', shadowBlur: 18, shadowOffsetY: 5 });
    const portX = bx + 12, portY = cy + 13, portCx = portX + 37, portCy = portY + 51;
    ctx.save(); ctx.beginPath(); ctx.roundRect(bx, cy, bw, 128, 16); ctx.clip();
    const hg = ctx.createRadialGradient(portCx, portCy, 8, portCx, portCy, 118);
    hg.addColorStop(0, 'rgba(253,224,71,0.44)'); hg.addColorStop(0.45, 'rgba(245,158,11,0.18)'); hg.addColorStop(1, 'rgba(245,158,11,0)');
    ctx.fillStyle = hg; ctx.fillRect(bx, cy, bw, 128);
    for (let i = 0; i < 12; i++) {
      const a0 = tSec * 0.32 + (i * Math.PI * 2) / 12;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(253,224,71,0.10)' : 'rgba(251,191,36,0.06)';
      ctx.beginPath(); ctx.moveTo(portCx, portCy); ctx.lineTo(portCx + Math.cos(a0) * 135, portCy + Math.sin(a0) * 135); ctx.lineTo(portCx + Math.cos(a0 + 0.14) * 135, portCy + Math.sin(a0 + 0.14) * 135); ctx.closePath(); ctx.fill();
    }
    ctx.restore();

    const imgs = app.assets?.images ?? getAllAssets(), usePixel = hasPixelArchetypeImage(spirit, imgs);
    const fullBody = usePixel ? renderPixelFullBodyCanvas(spirit, imgs, 224, 280) : app.getPortraitCanvas(spirit, 'fullbody');
    ctx.save(); ctx.beginPath(); ctx.roundRect(portX, portY, 74, 102, 5); ctx.clip();
    const sc = Math.max(74 / (fullBody.width || 224), 102 / (fullBody.height || 280));
    ctx.imageSmoothingEnabled = !usePixel;
    ctx.drawImage(fullBody, portX + (74 - fullBody.width * sc) * 0.5, portY + (102 - fullBody.height * sc) * 0.5, fullBody.width * sc, fullBody.height * sc);
    ctx.restore();
    drawPixelOrnamentFrame(ctx, portX, portY, 74, 102, 'SS', { compact: true, pixelSize: 1.4, cornerStep: 2, innerInset: 2.5, showRivets: true, showFiligree: true, showInnerLine: true });

    const rx = portX + 86, rw = Math.max(100, bx + bw - 12 - rx);
    const awTxt = `✦ ${app.tr('spirit_guide.awakened_badge')}`; ctx.font = fontSpec(900, 9.2);
    const awW = Math.min(rw, Math.ceil(ctx.measureText(awTxt).width) + 14);
    drawLinearPill(ctx, rx, cy + 13, awW, 19, ['#f59e0b', '#fde047'], { radius: 9.5 });
    drawText(ctx, awTxt, rx + awW * 0.5, cy + 23, 9.2, 900, '#1c1306', 'center', 'middle', awW - 8);
    drawText(ctx, app.t(spirit.name), rx, cy + 37, 17, 900, '#ffffff', 'left', 'top', rw);
    drawText(ctx, app.tr('spirit_guide.lifespan_sub', { years: spirit.lifespan }), rx, cy + 59, 10.4, 700, '#fde68a', 'left', 'top', rw);
    fillRoundRect(ctx, rx, cy + 77, rw, 26, 8, 'rgba(251,191,36,0.14)');
    strokeRoundRect(ctx, rx, cy + 77, rw, 26, 8, 'rgba(251,191,36,0.42)', 1);
    drawText(ctx, `✦ ${app.t(spirit.trait.name)} · ${app.t(spirit.trait.desc)}`, rx + 7, cy + 90.5, 9.4, 700, '#fef3c7', 'left', 'middle', rw - 12);
    cy += 138;

    const drawGuideCard = (h: number, emb: string, embCols: readonly string[], embFg: string, title: string, lines: string[], hi = false, skLines?: string[]) => {
      if (hi) drawLinearPill(ctx, bx, cy, bw, h, ['#fffbeb', '#fef3c7'], { radius: 13, borderColor: '#f59e0b', borderWidth: 1.5, shadowColor: 'rgba(245,158,11,0.14)', shadowBlur: 10, shadowOffsetY: 3 });
      else drawShadowCard(ctx, bx, cy, bw, h, WHITE_CARD);
      drawLinearPill(ctx, bx + 11, cy + 11, 26, 26, embCols, { radius: 13 });
      drawText(ctx, emb, bx + 24, cy + 24.5, 12.5, 900, embFg, 'center', 'middle');
      const tx = bx + 45; let ty = cy + 9;
      drawText(ctx, title, tx, ty, hi ? 10 : 11.4, 900, hi ? '#b45309' : UI_COLORS.ink, 'left', 'top', cardTextW);
      ty += hi ? 15 : 17;
      if (skLines) { for (const sl of skLines) { drawText(ctx, sl, tx, ty, 11.2, 900, '#92400e'); ty += 15; } ty += 2; }
      for (const ln of lines) { drawText(ctx, ln, tx, ty, 10.4, 600, hi ? '#78350f' : '#475569'); ty += 14.5; }
      cy += h + 8;
    };
    drawGuideCard(c1H, '✦', ['#fef08a', '#f59e0b'], '#1c1306', app.tr('spirit_guide.card1_title'), c1Lines);
    drawGuideCard(c2H, '⚔', ['#ef4444', '#b91c1c'], '#ffffff', app.tr('spirit_guide.card2_title'), c2Lines);
    drawGuideCard(c3H, '⚡', ['#2b1e10', '#181526'], '#fde047', app.tr('spirit_guide.card3_title'), c3DescLines, true, c3SkillLines);
    cy += 4;

    const leftW = Math.round((bw - 10) * 0.42), rightW = bw - 10 - leftW, rightX = bx + leftW + 10;
    drawShadowCard(ctx, bx, cy, leftW, 44, { bg: '#ffffff', borderColor: '#d6c6a8', borderWidth: 1.4, radius: 12, shadowBlur: 8, shadowOffsetY: 2 });
    drawText(ctx, app.tr('spirit_guide.btn_pantheon'), bx + leftW * 0.5, cy + 22.5, 11.8, 900, '#78350f', 'center', 'middle', leftW - 10);
    drawGlossyButton(ctx, rightX, cy, rightW, 44, { label: app.tr('spirit_guide.btn_battle'), colors: ['#fef08a', '#f59e0b', '#d97706'], textColor: '#1c1306', borderColor: '#fef3c7', glowColor: 'rgba(245,158,11,0.44)', glowBlur: 14, radius: 12, fontSize: 12.2, fontWeight: 900, vertical: true });
    addClippedHit(app, 'spirit-guide-pantheon', bx, cy, leftW, 44, minY, maxY, () => {
      app.audio.playTabSwitch(); ack(); app.closeModal(); app.councilSubTab = 'pantheon'; app.openTab('council'); app.scrolls.reset('drawer:council:pantheon'); app.saveNow(false);
    });
    addClippedHit(app, 'spirit-guide-war', rightX, cy, rightW, 44, minY, maxY, () => {
      app.audio.playTabSwitch(); app.engine.setActiveBattleSpirit(spirit.uid); ack(); app.closeModal(); app.openTab('war'); app.scrolls.reset('drawer:war'); app.saveNow(false);
    });
  });
}

export function renderActiveSubModal(ctx: CanvasRenderingContext2D, app: NativeAppContext): void {
  const modal = app.activeModal;
  if (!modal) return;
  switch (modal.kind) {
    case 'settings': renderSettingsModal(ctx, app, modal); break;
    case 'settlement': renderSettlementModal(ctx, app, modal.settlementId); break;
    case 'seatPicker': renderSeatPickerModal(ctx, app, modal.seatId); break;
    case 'spiritPicker': renderSpiritPickerModal(ctx, app); break;
    case 'originPicker': renderOriginPickerModal(ctx, app, modal); break;
    case 'policy': renderPolicyModal(ctx, app, modal); break;
    case 'victory': renderVictoryModal(ctx, app); break;
    case 'crisis': renderCrisisModal(ctx, app); break;
    case 'techUnlock': renderTechUnlockModal(ctx, app, modal.tech); break;
    case 'offline': renderOfflineModal(ctx, app, modal.reward); break;
    case 'daily_checkin': renderDailyCheckInModal(ctx, app, modal); break;
    case 'spirit_ascension': renderSpiritAscensionModal(ctx, app, modal); break;
  }
}
