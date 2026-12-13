import {
  DIORAMA_ANCHORS, DIORAMA_H, DIORAMA_W, getDioramaSettlementPos, getDominantSeason,
  getMapScale, renderDioramaTerritory, SeasonKey,
} from '../../core/dioramaTerritoryRenderer';
import { AGES, formatNum, SETTLEMENT_META, TECH_NODES, WONDERS } from '../../core/gameData';
import { BiText, SettlementId } from '../../core/types';
import { NativeAppContext, NativeMainTab } from '../nativeTypes';
import {
  drawGlassPill, drawLinearPill, drawPixelFrame, fontSpec, traceChamferedRect, truncateText,
} from '../uiPrimitives';
import { drawVectorIcon, VectorIconName } from '../vectorIcons';

export interface Rect { x: number; y: number; w: number; h: number; }
export interface DioramaViewportTransform { ox: number; oy: number; scale: number; mapW: number; mapH: number; }
export interface RealmHudLayout {
  navH: number; navBar: Rect; navTabs: Record<NativeMainTab, Rect>; mapRect: Rect;
  row1: Rect; eraChip: Rect; settingsBtn: Rect; row2: Rect; resCards: [Rect, Rect, Rect, Rect];
  drawerTopY: number; questBar: Rect; eraPill: Rect; policyPill: Rect; capitalSpotlight: Rect;
}

export const BOTTOM_NAV_BASE_H = 68;
const hudCounters = { initialized: false, pop: 0, gold: 0, sci: 0, army: 0 };
let lastHandledFxBannerId = 0, fxBannerShownAtSec = 0;
let lastMapTapTimeSec = -10, lastMapTapX = 0, lastMapTapY = 0;
let pendingTapX: number | null = null, pendingTapY: number | null = null;
let pendingTitlePacks = 0, pendingTitleGold = 0;

export function setRealmTapPoint(x: number, y: number): void { pendingTapX = x; pendingTapY = y; }
export function queuePendingTitleRewards(packs: number, gold: number): void { if (packs > 0) pendingTitlePacks += packs; if (gold > 0) pendingTitleGold += gold; }
export function consumePendingTitleRewards(app: NativeAppContext): void {
  if (pendingTitlePacks <= 0 && pendingTitleGold <= 0) return;
  app.state.packsAvailable += pendingTitlePacks; app.state.gold += pendingTitleGold;
  pendingTitlePacks = 0; pendingTitleGold = 0;
}

export const getBottomNavHeight = (app: NativeAppContext): number => BOTTOM_NAV_BASE_H + app.safe.bottomInset;
export function getEffectiveSeasonPhase(app: NativeAppContext): number {
  const m = app.settings.seasonMode;
  return m === 'spring' ? 0 : m === 'summer' ? 1 : m === 'autumn' ? 2 : m === 'winter' ? 3 : app.mapCamera.seasonPhase;
}

export function getDioramaViewportTransform(app: NativeAppContext): DioramaViewportTransform {
  const { width: mapW, height: h } = app.viewport, mapH = Math.max(240, h - getBottomNavHeight(app) + 8);
  const scale = Math.max(mapW / DIORAMA_W, mapH / DIORAMA_H);
  return { ox: (mapW - DIORAMA_W * scale) * 0.5, oy: (mapH - DIORAMA_H * scale) * 0.5, scale, mapW, mapH };
}

export const dioramaToScreen = (dx: number, dy: number, tf: DioramaViewportTransform) => ({ x: tf.ox + dx * tf.scale, y: tf.oy + dy * tf.scale });

export function getRealmHudLayout(app: NativeAppContext): RealmHudLayout {
  const { width: w, height: h } = app.viewport, navH = getBottomNavHeight(app), navY = h - navH;
  const row1Y = app.safe.topInset, row1H = 28, row1Right = Math.max(180, w - app.safe.row1RightClear - 2);
  const setW = 58, setX = Math.max(120, row1Right - setW), eraW = Math.max(100, setX - 14);
  const row2Y = row1Y + row1H + 5, row2H = 38, cardW = (w - 31) / 4;
  const resCards: [Rect, Rect, Rect, Rect] = [0, 1, 2, 3].map((i) => ({ x: 8 + (cardW + 5) * i, y: row2Y, w: cardW, h: row2H })) as [Rect, Rect, Rect, Rect];

  const unitW = (w - 28) / 5.25, centerColW = unitW * 1.25;
  const colStarts = [6, 10 + unitW, 14 + unitW * 2, 18 + unitW * 2 + centerColW, 22 + unitW * 3 + centerColW];
  const packsW = Math.min(76, Math.max(70, Math.round(centerColW)));
  const navTabs: Record<NativeMainTab, Rect> = {
    realm: { x: colStarts[0], y: navY + 8, w: unitW, h: 52 },
    council: { x: colStarts[1], y: navY + 8, w: unitW, h: 52 },
    packs: { x: colStarts[2] + (centerColW - packsW) * 0.5, y: navY - 12, w: packsW, h: 68 },
    tech: { x: colStarts[3], y: navY + 8, w: unitW, h: 52 },
    war: { x: colStarts[4], y: navY + 8, w: unitW, h: 52 },
  };

  const cornerY = navY - 34, questBar: Rect = { x: 8, y: cornerY - 40, w: w - 16, h: 34 };
  const tf = getDioramaViewportTransform(app);
  const capD = getDioramaSettlementPos('capital', app.mapCamera.panX, app.mapCamera.panY, app.mapCamera.zoom);
  const capS = dioramaToScreen(capD.x, capD.y, tf), spotW = Math.min(248, w - 72), spotH = 196;
  return {
    navH, navBar: { x: 0, y: navY, w, h: navH }, navTabs, mapRect: { x: 0, y: 0, w, h: navY },
    row1: { x: 8, y: row1Y, w: row1Right - 8, h: row1H }, eraChip: { x: 8, y: row1Y, w: eraW, h: row1H },
    settingsBtn: { x: setX, y: row1Y, w: setW, h: row1H }, row2: { x: 8, y: row2Y, w: w - 16, h: row2H }, resCards,
    drawerTopY: row2Y + row2H + 8, questBar, eraPill: { x: 8, y: cornerY, w: 86, h: 26 },
    policyPill: { x: w - 120, y: cornerY, w: 112, h: 26 },
    capitalSpotlight: { x: Math.max(12, Math.min(w - spotW - 12, capS.x - spotW * 0.5)), y: Math.max(row2Y + row2H + 10, Math.min(questBar.y - spotH - 10, capS.y - spotH * 0.52)), w: spotW, h: spotH },
  };
}

export function getViewportPanBounds(app: NativeAppContext, zoom = app.mapCamera.zoom): { maxPanX: number; maxPanY: number } {
  const tf = getDioramaViewportTransform(app), sc = getMapScale(zoom);
  return {
    maxPanX: Math.max(0, Math.round((DIORAMA_W * sc - tf.mapW / Math.max(0.01, tf.scale)) / 2.8)),
    maxPanY: Math.max(0, Math.round((DIORAMA_H * sc - tf.mapH / Math.max(0.01, tf.scale)) / 2.8)),
  };
}

function clampPan(app: NativeAppContext, zoom = app.mapCamera.zoom): void {
  const b = getViewportPanBounds(app, zoom);
  app.mapCamera.panX = Math.max(-b.maxPanX, Math.min(b.maxPanX, app.mapCamera.panX));
  app.mapCamera.panY = Math.max(-b.maxPanY, Math.min(b.maxPanY, app.mapCamera.panY));
}

export function focusSettlementOnMap(app: NativeAppContext, id: SettlementId, label: BiText): void {
  const anchor = DIORAMA_ANCHORS.find((a) => a.id === id) ?? DIORAMA_ANCHORS[0], targetZoom = 0.9;
  app.mapCamera.zoom = targetZoom; app.settings.mapZoom = targetZoom;
  const tf = getDioramaViewportTransform(app), ms = getMapScale(targetZoom), baseW = DIORAMA_W * ms, baseH = DIORAMA_H * ms;
  const tdx = (app.viewport.width * 0.5 - tf.ox) / Math.max(0.01, tf.scale), tdy = (app.viewport.height * 0.46 - tf.oy) / Math.max(0.01, tf.scale);
  app.mapCamera.panX = (tdx - ((DIORAMA_W - baseW) * 0.5 + anchor.nx * baseW)) / 1.4;
  app.mapCamera.panY = (tdy - ((DIORAMA_H - baseH) * 0.5 + anchor.ny * baseH)) / 1.4;
  clampPan(app, targetZoom);
  app.closeModal(); app.closePackModal(); app.openTab('realm');
  app.engine.focusConstructionFx(id, label);
  app.triggerSkyPillar(id, '#FDE047', app.t(label));
  const dPos = getDioramaSettlementPos(id, app.mapCamera.panX, app.mapCamera.panY, app.mapCamera.zoom);
  const sPos = dioramaToScreen(dPos.x, dPos.y, tf);
  app.spawnParticles(sPos.x, sPos.y, 18, ['#FDE047', '#F59E0B', '#FFFBEB'], 150);
  app.markDirty();
}

export function handleRealmMapDrag(dx: number, dy: number, app: NativeAppContext): void {
  app.mapCamera.panX += dx * 0.92; app.mapCamera.panY += dy * 0.92;
  clampPan(app); app.markDirty();
}

export function handleRealmMapZoom(scaleFactor: number, _cx: number, _cy: number, app: NativeAppContext): void {
  app.mapCamera.zoom = Math.max(0.74, Math.min(1.24, app.mapCamera.zoom * scaleFactor));
  clampPan(app); app.markDirty();
}

export function handleRealmTerrainTap(x: number, y: number, app: NativeAppContext): void {
  if (!app.isWorldTimeFlowing()) return;
  const now = app.fx.timeSec;
  if (now - lastMapTapTimeSec < 0.34 && Math.hypot(x - lastMapTapX, y - lastMapTapY) < 44) {
    lastMapTapTimeSec = -10;
    const nextZoom = app.mapCamera.zoom > 0.88 ? 0.78 : 1.02;
    app.mapCamera.zoom = nextZoom; app.settings.mapZoom = nextZoom;
    clampPan(app, nextZoom); app.audio.playClick(); app.markDirty(); return;
  }
  lastMapTapTimeSec = now; lastMapTapX = x; lastMapTapY = y;
  const bonus = Math.round(8 * AGES[app.state.ageIndex].popMultiplier);
  app.state.gold += bonus; app.audio.playCoin();
  app.spawnParticles(x, y, 10, ['#FBBF24', '#FEF08A', '#FFFBEB'], 110);
  app.spawnFloatText(x, y - 10, `+${bonus}G`, '#FEF08A', 1.0);
  app.markDirty();
}

interface PlacedBubble {
  id: string; kind: 'gold' | 'science' | 'pop' | 'crisis' | 'opportunity';
  label: string; cx: number; cy: number; w: number; h: number; bobOffset: number; pulseScale: number; onTap: () => void;
}

function drawImperialPanel(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, opts: {
  radius?: number; bgTop?: string; bgBottom?: string; borderColor?: string; borderWidth?: number; topAccentColor?: string; ornate?: boolean; shadowBlur?: number;
} = {}): void {
  drawPixelFrame(ctx, x, y, w, h, {
    cut: opts.radius !== undefined && opts.radius <= 6 ? 2 : 3,
    bgTop: opts.bgTop ?? 'rgba(34,25,17,0.93)', bgBottom: opts.bgBottom ?? 'rgba(17,12,8,0.95)',
    borderColor: opts.borderColor ?? 'rgba(209,163,74,0.78)', borderWidth: opts.borderWidth ?? 1.15,
    topAccentColor: opts.topAccentColor, ornate: opts.ornate, rivets: !opts.ornate && w >= 68 && h >= 28,
    offsetShadow: (opts.shadowBlur ?? 8) > 0,
  });
}

function drawExtraSkyPillars(ctx: CanvasRenderingContext2D, app: NativeAppContext, tf: DioramaViewportTransform): void {
  const s = app.state;
  const drawPill = (settlement: SettlementId, label: string, prog: number, alpha: number) => {
    const p = dioramaToScreen(getDioramaSettlementPos(settlement, app.mapCamera.panX, app.mapCamera.panY, app.mapCamera.zoom).x, getDioramaSettlementPos(settlement, app.mapCamera.panX, app.mapCamera.panY, app.mapCamera.zoom).y, tf);
    ctx.save(); ctx.font = fontSpec(800, 10.6);
    const txt = truncateText(ctx, `◆ ${label} ◆`, app.viewport.width - 48);
    const tw = Math.min(app.viewport.width - 28, Math.max(112, Math.ceil(ctx.measureText(txt).width) + 22));
    const bx = Math.max(tw * 0.5 + 12, Math.min(app.viewport.width - tw * 0.5 - 12, p.x));
    const by = Math.max(app.safe.topInset + 118, p.y - 62 - Math.sin(prog * Math.PI) * 6);
    ctx.globalAlpha = alpha;
    drawImperialPanel(ctx, bx - tw * 0.5, by - 13, tw, 26, { borderColor: '#D4A24C', borderWidth: 1.2, ornate: true, shadowBlur: 6 });
    ctx.fillStyle = '#FEF3C7'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(txt, bx, by + 0.5);
    ctx.restore();
  };
  if (s.mapPulseTimer > 0 && !s.fxBanner) {
    const prog = Math.max(0, Math.min(1, 1 - s.mapPulseTimer / 2.2));
    const alpha = (prog < 0.12 ? prog / 0.12 : 1) * (prog > 0.72 ? Math.max(0, (1 - prog) / 0.28) : 1);
    if (alpha > 0.01) drawPill(s.mapPulseSettlement, s.mapPulseLabel ? app.t(s.mapPulseLabel) : app.t({ en: 'Construction Complete', zh: '建设落成', es: 'Construcción completa' }), prog, alpha);
    return;
  }
  if (app.fx.skyPillars.length === 0) return;
  for (const pillar of app.fx.skyPillars) {
    const prog = Math.max(0, Math.min(1, pillar.elapsed / Math.max(0.1, pillar.duration || 2.0)));
    const alpha = (prog < 0.1 ? prog / 0.1 : 1) * (prog > 0.7 ? Math.max(0, (1 - prog) / 0.3) : 1);
    if (alpha <= 0.01) continue;
    const p = dioramaToScreen(getDioramaSettlementPos(pillar.settlement, app.mapCamera.panX, app.mapCamera.panY, app.mapCamera.zoom).x, getDioramaSettlementPos(pillar.settlement, app.mapCamera.panX, app.mapCamera.panY, app.mapCamera.zoom).y, tf);
    ctx.save(); ctx.imageSmoothingEnabled = false;
    for (let ring = 0; ring < 2; ring++) {
      const rp = (prog * 1.55 + ring * 0.45) % 1, ra = (1 - rp) * alpha, rx = 24 + rp * 64;
      ctx.strokeStyle = ring === 0 ? `rgba(245,204,102,${(ra * 0.8).toFixed(3)})` : `rgba(125,211,252,${(ra * 0.62).toFixed(3)})`;
      ctx.lineWidth = 2.2 * (1 - rp) + 0.9; ctx.setLineDash([5, 3]);
      ctx.beginPath(); ctx.ellipse(p.x, p.y + 4, rx, rx * 0.54, 0, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.restore();
    if (pillar.label) drawPill(pillar.settlement, pillar.label, prog, alpha);
  }
}

const BUBBLE_STYLES: Record<PlacedBubble['kind'], [string, string, string, string, VectorIconName, string]> = {
  gold: ['#FFFDF3', '#F3E3BC', '#C98A22', '#3B2006', 'coin', '#B45309'],
  pop: ['#F4FFF6', '#D6F5DF', '#16A34A', '#14532D', 'pop', '#15803D'],
  science: ['#F3F9FF', '#D5E7FC', '#2563EB', '#1E3A8A', 'sci', '#1D4ED8'],
  crisis: ['#DC2626', '#991B1B', '#FDE047', '#FFFFFF', 'warning', '#FEF08A'],
  opportunity: ['#D97706', '#92400E', '#FEF3C7', '#FFFBEB', 'sparkle', '#FEF9C3'],
};

function drawHarvestBubblePill(ctx: CanvasRenderingContext2D, b: PlacedBubble): void {
  const bx = Math.round(b.cx - b.w * 0.5), by = Math.round(b.cy + b.bobOffset - b.h * 0.5), cy = Math.round(b.cy + b.bobOffset);
  const [bgTop, bgBottom, border, textColor, iconName, iconColor] = BUBBLE_STYLES[b.kind];
  ctx.save();
  if (b.pulseScale !== 1) { ctx.translate(b.cx, cy); ctx.scale(b.pulseScale, b.pulseScale); ctx.translate(-b.cx, -cy); }
  ctx.fillStyle = 'rgba(12,8,4,0.42)'; traceChamferedRect(ctx, bx, by + 2, b.w, b.h, 3); ctx.fill();
  const grad = ctx.createLinearGradient(bx, by, bx, by + b.h); grad.addColorStop(0, bgTop); grad.addColorStop(1, bgBottom);
  ctx.fillStyle = grad; traceChamferedRect(ctx, bx, by, b.w, b.h, 3); ctx.fill();
  ctx.fillStyle = 'rgba(18,12,6,0.85)'; ctx.fillRect(Math.round(b.cx - 4), by + b.h, 8, 2); ctx.fillRect(Math.round(b.cx - 2), by + b.h + 2, 4, 2);
  ctx.fillStyle = bgBottom; ctx.fillRect(Math.round(b.cx - 3), by + b.h - 1, 6, 2); ctx.fillRect(Math.round(b.cx - 1), by + b.h + 1, 2, 2);
  ctx.strokeStyle = 'rgba(20,13,6,0.86)'; ctx.lineWidth = 2; traceChamferedRect(ctx, bx + 0.5, by + 0.5, b.w - 1, b.h - 1, 3); ctx.stroke();
  ctx.strokeStyle = border; ctx.lineWidth = 1.3; traceChamferedRect(ctx, bx + 1.5, by + 1.5, b.w - 3, b.h - 3, 2); ctx.stroke();
  ctx.font = fontSpec(900, 10.2);
  const startX = b.cx - (14.5 + ctx.measureText(b.label).width) * 0.5;
  drawVectorIcon(ctx, iconName, startX + 5.5, cy, 11, iconColor, 2.0);
  ctx.fillStyle = textColor; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillText(b.label, startX + 14.5, cy + 0.5);
  ctx.restore();
}

export function renderRealmWorld(ctx: CanvasRenderingContext2D, app: NativeAppContext): void {
  const layout = getRealmHudLayout(app), tf = getDioramaViewportTransform(app), s = app.state, timeSec = app.fx.timeSec;
  ctx.save(); ctx.beginPath(); ctx.rect(0, 0, tf.mapW, tf.mapH); ctx.clip();
  ctx.save(); ctx.translate(tf.ox, tf.oy); ctx.scale(tf.scale, tf.scale);
  renderDioramaTerritory(ctx, app.assets.get('continent_diorama'), app.assets.citySprites, s, timeSec, app.mapCamera.panX, app.mapCamera.panY, app.mapCamera.zoom, getEffectiveSeasonPhase(app), app.assets.images);
  ctx.restore();

  const isRealmInteractive = app.activeTab === 'realm' && !app.packModal.open && !app.activeModal && !app.dossierCardId;

  if (isRealmInteractive) {
    const capS = dioramaToScreen(getDioramaSettlementPos('capital', app.mapCamera.panX, app.mapCamera.panY, app.mapCamera.zoom).x, getDioramaSettlementPos('capital', app.mapCamera.panX, app.mapCamera.panY, app.mapCamera.zoom).y, tf);
    app.hits.addHit('realm-map-terrain', 0, layout.row2.y + layout.row2.h, tf.mapW, layout.navBar.y - (layout.row2.y + layout.row2.h), () => {
      const tx = pendingTapX ?? capS.x + 28, ty = pendingTapY ?? capS.y + 42;
      pendingTapX = null; pendingTapY = null; handleRealmTerrainTap(tx, ty, app);
    });
  }

  if (app.activeTab === 'realm' && !app.packModal.open) {
    const minVisY = layout.row2.y + layout.row2.h + 34, maxVisY = layout.questBar.y - 10;
    const techSet = new Set(s.unlockedTechIds), edgeLeftY: number[] = [], edgeRightY: number[] = [];

    for (const anchor of DIORAMA_ANCHORS) {
      const unlocked = s.settlementLevels[anchor.id] > 0;
      const dPos = getDioramaSettlementPos(anchor.id, app.mapCamera.panX, app.mapCamera.panY, app.mapCamera.zoom);
      const cityCenter = dioramaToScreen(dPos.x, dPos.y, tf);

      if (!unlocked) {
        const isPreview = (anchor.id === 'fortress_north' && techSet.has('flint_spears')) || (anchor.id === 'academy_hill' && techSet.has('stone_circle'));
        if (isPreview && cityCenter.x > 16 && cityCenter.x < tf.mapW - 16 && cityCenter.y > minVisY - 8 && cityCenter.y < maxVisY + 8) {
          const lbl = anchor.id === 'fortress_north' ? (app.lang === 'zh' ? '北境木营哨所' : app.lang === 'es' ? 'Puesto Fronterizo' : 'Frontier Outpost') : (app.lang === 'zh' ? '高地观星巨石' : app.lang === 'es' ? 'Megalitos Astrales' : 'Star Megaliths');
          const pinPos = dioramaToScreen(dPos.x, dPos.y + 38, tf);
          ctx.font = fontSpec(800, 8.8);
          const pw = Math.ceil(ctx.measureText(lbl).width) + 16, px = Math.max(8, Math.min(tf.mapW - pw - 8, pinPos.x - pw * 0.5)), py = Math.max(minVisY + 11, Math.min(maxVisY - 11, pinPos.y + 8)) - 9.5;
          drawImperialPanel(ctx, px, py, pw, 19, { radius: 5, bgTop: 'rgba(32,24,16,0.84)', bgBottom: 'rgba(18,13,9,0.88)', borderColor: 'rgba(205,161,78,0.52)', borderWidth: 0.9, shadowBlur: 6 });
          ctx.fillStyle = '#E6D6B8'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(lbl, px + pw * 0.5, py + 9.9);
        }
        if (isRealmInteractive && cityCenter.x > 24 && cityCenter.x < tf.mapW - 24 && cityCenter.y > minVisY && cityCenter.y < maxVisY) {
          app.hits.addHit(`locked-city:${anchor.id}`, cityCenter.x - 36, cityCenter.y - 28, 72, 56, () => {
            app.audio.playClick();
            const meta = SETTLEMENT_META[anchor.id];
            const hint = anchor.id === 'fortress_north' && techSet.has('flint_spears') ? (app.lang === 'zh' ? '北境哨所 · 研发「北隘石关」晋升完整要塞' : 'Frontier Outpost · Research Ironpass Fortress to found')
              : anchor.id === 'academy_hill' && techSet.has('stone_circle') ? (app.lang === 'zh' ? '观星巨石 · 研发「学城与光学」落成观星学城' : 'Star Megaliths · Research Lyceum & Optics to found')
              : `${app.t(meta.name)} · ${app.t(meta.desc)}`;
            app.showToast(hint, 'rgba(251,191,36,0.78)', 2.4);
          });
        }
        continue;
      }

      if (cityCenter.x < 10 || cityCenter.x > tf.mapW - 10 || cityCenter.y < minVisY - 12 || cityCenter.y > maxVisY + 12) {
        const meta = SETTLEMENT_META[anchor.id], isLeft = cityCenter.x < tf.mapW * 0.5, used = isLeft ? edgeLeftY : edgeRightY;
        let edgeY = Math.max(minVisY + 16, Math.min(maxVisY - 16, cityCenter.y));
        while (used.some((uy) => Math.abs(uy - edgeY) < 26)) edgeY = Math.min(maxVisY - 16, edgeY + 26);
        used.push(edgeY);
        const edgeTxt = isLeft ? `◀ ${app.t(meta.name)}` : `${app.t(meta.name)} ▶`;
        ctx.font = fontSpec(800, 8.8);
        const ew = Math.min(104, Math.ceil(ctx.measureText(edgeTxt).width) + 14), ex = isLeft ? 6 : tf.mapW - ew - 6, ey = edgeY - 10.5;
        drawImperialPanel(ctx, ex, ey, ew, 21, { radius: 10, bgTop: 'rgba(38,26,14,0.92)', bgBottom: 'rgba(18,12,7,0.94)', borderColor: 'rgba(245,198,92,0.85)', borderWidth: 1.1, shadowBlur: 8 });
        ctx.fillStyle = '#FEF08A'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(truncateText(ctx, edgeTxt, ew - 10), ex + ew * 0.5, ey + 10.9);
        if (isRealmInteractive) app.hits.addHit(`edge-city:${anchor.id}`, ex - 4, ey - 4, ew + 8, 29, () => { app.audio.playClick(); focusSettlementOnMap(app, anchor.id, meta.name); });
        continue;
      }

      const pinPos = dioramaToScreen(dPos.x, dPos.y + 44, tf), pinCy = Math.max(minVisY + 12, Math.min(maxVisY - 12, pinPos.y + 10));
      const hasWonder = WONDERS.some((w) => w.settlement === anchor.id && s.builtWonderIds.includes(w.id));
      const focusId = s.cityFocus?.[anchor.id] ?? 'balanced';
      const focusTag = focusId === 'balanced' ? '' : (app.lang === 'zh' ? { growth: '粮', gold: '金', science: '科', culture: '文', military: '军' } : { growth: 'GR', gold: 'GD', science: 'SC', culture: 'CL', military: 'ML' })[focusId];
      const focusCol = { growth: '#4ADE80', gold: '#FBBF24', science: '#60A5FA', culture: '#C084FC', military: '#FB7185', balanced: '#FB7185' }[focusId];
      const nameStr = `${hasWonder ? '★ ' : ''}${app.t(SETTLEMENT_META[anchor.id].name)}`, lvStr = `Lv.${s.settlementUpgrades?.[anchor.id] ?? 1}`;

      ctx.font = fontSpec(800, 9.6); const nameW = ctx.measureText(nameStr).width;
      ctx.font = fontSpec(900, 8.4); const lvW = ctx.measureText(lvStr).width + 9, fTagW = focusTag ? ctx.measureText(focusTag).width + 8 : 0;
      const pinW = Math.ceil(nameW + lvW + (fTagW ? fTagW + 4 : 0) + 18), pinX = Math.max(8, Math.min(tf.mapW - pinW - 8, pinPos.x - pinW * 0.5)), pinY = pinCy - 11;
      drawImperialPanel(ctx, pinX, pinY, pinW, 22, { radius: 6, borderColor: anchor.id === 'capital' ? 'rgba(245,198,92,0.9)' : 'rgba(205,161,78,0.72)', borderWidth: anchor.id === 'capital' ? 1.3 : 1.05, shadowBlur: 10 });

      let curX = pinX + 8;
      ctx.font = fontSpec(800, 9.6); ctx.fillStyle = '#FFF7E2'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillText(nameStr, curX, pinY + 11.5);
      curX += nameW + 5;
      ctx.fillStyle = 'rgba(217,155,38,0.24)'; ctx.beginPath(); ctx.roundRect(curX, pinY + 4, lvW, 14, 4); ctx.fill();
      ctx.strokeStyle = 'rgba(245,204,102,0.62)'; ctx.lineWidth = 0.8; ctx.stroke();
      ctx.font = fontSpec(900, 8.2); ctx.fillStyle = '#FDE68A'; ctx.textAlign = 'center'; ctx.fillText(lvStr, curX + lvW * 0.5, pinY + 11.4);
      if (focusTag) {
        curX += lvW + 4;
        ctx.fillStyle = 'rgba(15,11,8,0.72)'; ctx.beginPath(); ctx.roundRect(curX, pinY + 4, fTagW, 14, 4); ctx.fill();
        ctx.strokeStyle = focusCol; ctx.lineWidth = 0.9; ctx.stroke();
        ctx.fillStyle = focusCol; ctx.fillText(focusTag, curX + fTagW * 0.5, pinY + 11.4);
      }
      if (isRealmInteractive) {
        const openSt = () => { app.audio.playClick(); app.openModal({ kind: 'settlement', settlementId: anchor.id }); };
        const hTop = Math.max(minVisY - 4, cityCenter.y - 44), hBot = Math.min(maxVisY + 4, cityCenter.y + 38);
        if (hBot > hTop + 8) app.hits.addHit(`city-model:${anchor.id}`, Math.max(0, cityCenter.x - 46), hTop, 92, hBot - hTop, openSt);
        app.hits.addHit(`city-pin:${anchor.id}`, pinX - 4, pinY - 4, pinW + 8, 30, openSt);
      }
    }

    // Harvest Bubbles + Crisis Alert with AABB de-overlap
    drawExtraSkyPillars(ctx, app, tf);
    const placed: PlacedBubble[] = [], perCity = new Map<SettlementId, number>();
    ctx.font = fontSpec(800, 10.8);
    s.bubbles.forEach((b, i) => {
      if (s.settlementLevels[b.settlement] <= 0) return;
      const dPos = getDioramaSettlementPos(b.settlement, app.mapCamera.panX, app.mapCamera.panY, app.mapCamera.zoom);
      const cPos = dioramaToScreen(dPos.x, dPos.y, tf);
      if (cPos.x < 10 || cPos.x > tf.mapW - 10 || cPos.y < minVisY - 12 || cPos.y > maxVisY + 12) return;
      const idxOnCity = perCity.get(b.settlement) ?? 0; perCity.set(b.settlement, idxOnCity + 1);
      const label = b.kind === 'gold' ? `+${formatNum(b.amount)}G` : b.kind === 'science' ? `+${formatNum(b.amount)} SCI` : `+${formatNum(b.amount)} POP`;
      const bw = Math.max(76, Math.ceil(ctx.measureText(label).width) + 32), basePos = dioramaToScreen(dPos.x, dPos.y - 54, tf);
      const cx = Math.max(bw * 0.5 + 8, Math.min(tf.mapW - bw * 0.5 - 8, basePos.x + (idxOnCity === 0 ? 0 : idxOnCity % 2 === 1 ? -46 : 46)));
      const cy = Math.max(minVisY + 14, Math.min(maxVisY - 16, basePos.y - Math.ceil(idxOnCity / 2) * 28));
      placed.push({
        id: `bubble:${b.id}`, kind: b.kind, label, cx, cy, w: bw, h: 25, bobOffset: Math.sin(timeSec * 3.4 + i * 1.15) * 3.2, pulseScale: 1,
        onTap: () => {
          const res = app.engine.collectBubble(b.id); if (!res) return;
          app.audio.playCoin();
          const col = res.kind === 'gold' ? '#FBBF24' : res.kind === 'science' ? '#3B82F6' : '#22C55E';
          app.spawnParticles(cx, cy, 14, [col, '#FEF08A', '#FFFFFF'], 135);
          app.spawnFloatText(cx, cy - 10, res.kind === 'gold' ? `+${formatNum(res.amount)}G` : res.kind === 'science' ? `+${formatNum(res.amount)} SCI` : `+${formatNum(res.amount)} POP`, col, 1.08);
          app.saveNow(false); app.markDirty();
        },
      });
    });

    if (s.activeCrisis) {
      const targetSt = s.settlementLevels[s.activeCrisis.settlement] > 0 ? s.activeCrisis.settlement : 'capital';
      const basePos = dioramaToScreen(getDioramaSettlementPos(targetSt, app.mapCamera.panX, app.mapCamera.panY, app.mapCamera.zoom).x, getDioramaSettlementPos(targetSt, app.mapCamera.panX, app.mapCamera.panY, app.mapCamera.zoom).y - 88, tf);
      const isGood = s.activeCrisis.type === 'opportunity' || s.activeCrisis.type === 'discovery' || s.activeCrisis.type === 'festival';
      const label = truncateText(ctx, `${isGood ? '✦' : '!'} ${app.t(s.activeCrisis.title)}`, tf.mapW - 44), bw = Math.max(88, Math.ceil(ctx.measureText(label).width) + 22);
      placed.push({
        id: 'bubble:crisis', kind: isGood ? 'opportunity' : 'crisis', label,
        cx: Math.max(bw * 0.5 + 8, Math.min(tf.mapW - bw * 0.5 - 8, basePos.x)), cy: Math.max(minVisY + 14, Math.min(maxVisY - 16, basePos.y)),
        w: bw, h: 26, bobOffset: Math.sin(timeSec * 5.2) * 2.5, pulseScale: 1 + Math.sin(timeSec * 6.5) * 0.04,
        onTap: () => { app.audio.playClick(); app.openModal({ kind: 'crisis' }); },
      });
    }

    for (let pass = 0; pass < 3; pass++) {
      for (let i = 0; i < placed.length; i++) for (let j = i + 1; j < placed.length; j++) {
        const a = placed[i], b = placed[j], ox = (a.w + b.w) * 0.5 + 6 - Math.abs(a.cx - b.cx), oy = (a.h + b.h) * 0.5 + 6 - Math.abs(a.cy - b.cy);
        if (ox > 0 && oy > 0) {
          const py = oy * 0.5 + 1;
          if (b.cy <= a.cy) { b.cy = Math.max(minVisY + 14, b.cy - py * 1.4); a.cy = Math.min(maxVisY - 16, a.cy + py * 0.6); }
          else { a.cy = Math.max(minVisY + 14, a.cy - py * 1.4); b.cy = Math.min(maxVisY - 16, b.cy + py * 0.6); }
        }
      }
    }
    for (const b of placed) {
      drawHarvestBubblePill(ctx, b);
      if (isRealmInteractive) app.hits.addHit(b.id, b.cx - b.w * 0.5 - 4, b.cy + b.bobOffset - b.h * 0.5 - 4, b.w + 8, b.h + 8, b.onTap);
    }
  }
  ctx.restore();
}

const SEASON_TINT: Record<SeasonKey, string> = { spring: '#F9A8D4', summer: '#FDE047', autumn: '#FB923C', winter: '#BAE6FD' };
const lerpCounter = (cur: number, target: number) => Math.abs(target - cur) < 1.2 ? target : cur + (target - cur) * 0.35;

export function isHudCounterTweening(app: NativeAppContext): boolean {
  if (!hudCounters.initialized) return true;
  const s = app.state;
  return Math.abs(hudCounters.pop - s.population) >= 1.2 || Math.abs(hudCounters.gold - s.gold) >= 1.2 || Math.abs(hudCounters.sci - s.science) >= 1.2 || Math.abs(hudCounters.army - app.engine.getArmyPower()) >= 1.2;
}

export interface TopLevelPerkBtnOpts {
  rect: Rect; icon: VectorIconName; label: string; badgeText?: string; theme: 'daily' | 'done'; showRedDot: boolean; timeSec: number;
}

export function drawTopLevelPerkButton(ctx: CanvasRenderingContext2D, opts: TopLevelPerkBtnOpts): void {
  const { rect: { x, y, w, h }, icon, label, badgeText, theme, showRedDot, timeSec } = opts, pulse = (Math.sin(timeSec * 4.2) + 1) * 0.5;
  ctx.save();
  if (theme === 'done') {
    drawGlassPill(ctx, x, y, w, h, { bg: 'rgba(15,25,38,0.8)', borderColor: 'rgba(134,239,172,0.42)', borderWidth: 1, radius: 4, shadowColor: 'rgba(0,0,0,0.24)', shadowBlur: 6 });
    ctx.font = fontSpec(800, 9.8); const txt = truncateText(ctx, label, w - 26), sx = x + (w - (15 + ctx.measureText(txt).width)) * 0.5;
    drawVectorIcon(ctx, 'check', sx + 5.5, y + h * 0.5, 11, '#4ADE80', 2.4);
    ctx.fillStyle = '#D1FAE5'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillText(txt, sx + 15, y + h * 0.5 + 0.5);
    ctx.restore(); return;
  }
  ctx.fillStyle = 'rgba(10,6,3,0.58)'; traceChamferedRect(ctx, x, y + 2.5, w, h, 4); ctx.fill();
  const g = ctx.createLinearGradient(x, y, x, y + h); g.addColorStop(0, '#10B981'); g.addColorStop(0.55, '#059669'); g.addColorStop(1, '#047857');
  ctx.shadowColor = `rgba(250,204,21,${(0.38 + pulse * 0.28).toFixed(2)})`; ctx.shadowBlur = 8 + pulse * 4; ctx.shadowOffsetY = 1;
  ctx.fillStyle = g; traceChamferedRect(ctx, x, y, w, h, 4); ctx.fill();
  ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
  ctx.save(); traceChamferedRect(ctx, x, y, w, h, 4); ctx.clip();
  ctx.fillStyle = 'rgba(255,255,255,0.28)'; ctx.fillRect(x, y, w, 2.5); ctx.fillStyle = 'rgba(0,0,0,0.24)'; ctx.fillRect(x, y + h - 2.5, w, 2.5);
  ctx.restore();
  ctx.strokeStyle = '#181009'; ctx.lineWidth = 1.8; traceChamferedRect(ctx, x + 0.5, y + 0.5, w - 1, h - 1, 4); ctx.stroke();
  ctx.strokeStyle = '#FDE047'; ctx.lineWidth = 1.4; traceChamferedRect(ctx, x + 2, y + 2, w - 4, h - 4, 2.5); ctx.stroke();

  const cy = y + h * 0.5;
  ctx.textBaseline = 'middle';
  if (badgeText) {
    ctx.font = fontSpec(900, 8.8); const bW = Math.max(26, Math.ceil(ctx.measureText(badgeText).width) + 9), bX = x + w - 5 - bW;
    ctx.fillStyle = '#FEF08A'; ctx.beginPath(); ctx.roundRect(bX, cy - 8, bW, 16, 8); ctx.fill();
    ctx.fillStyle = '#064E3B'; ctx.textAlign = 'center'; ctx.fillText(badgeText, bX + bW * 0.5, cy + 0.4);
    drawVectorIcon(ctx, icon, x + 12.5, cy, 12, '#FEF08A', 2.1);
    ctx.font = fontSpec(900, 9.8); ctx.fillStyle = '#FFFBEB'; ctx.textAlign = 'left';
    ctx.fillText(truncateText(ctx, label, Math.max(28, bX - x - 25.5)), x + 22, cy + 0.5);
  } else {
    ctx.font = fontSpec(900, 10); const txt = truncateText(ctx, label, w - 32), sx = x + (w - (16.5 + ctx.measureText(txt).width)) * 0.5;
    drawVectorIcon(ctx, icon, sx + 6, cy, 12, '#FEF08A', 2.1);
    ctx.fillStyle = '#FFFBEB'; ctx.textAlign = 'left'; ctx.fillText(txt, sx + 16.5, cy + 0.5);
  }
  if (showRedDot) {
    ctx.shadowColor = 'rgba(239,68,68,0.72)'; ctx.shadowBlur = 6 + pulse * 3; ctx.fillStyle = '#EF4444';
    ctx.beginPath(); ctx.arc(x + w - 3, y + 3, 4.1, 0, Math.PI * 2); ctx.fill();
    ctx.shadowBlur = 0; ctx.strokeStyle = '#FFFFFF'; ctx.lineWidth = 1.4; ctx.stroke();
  }
  ctx.restore();
}

export function renderRealmHud(ctx: CanvasRenderingContext2D, app: NativeAppContext): void {
  const layout = getRealmHudLayout(app), w = app.viewport.width, s = app.state, timeSec = app.fx.timeSec;
  const age = AGES[Math.min(AGES.length - 1, s.ageIndex)] ?? AGES[0], rates = app.engine.getRates(), liveArmy = app.engine.getArmyPower();
  const cityCount = Object.values(s.settlementLevels).filter((v) => v > 0).length, paused = !app.isWorldTimeFlowing();

  if (!hudCounters.initialized) { hudCounters.initialized = true; hudCounters.pop = s.population; hudCounters.gold = s.gold; hudCounters.sci = s.science; hudCounters.army = liveArmy; }
  else { hudCounters.pop = lerpCounter(hudCounters.pop, s.population); hudCounters.gold = lerpCounter(hudCounters.gold, s.gold); hudCounters.sci = lerpCounter(hudCounters.sci, s.science); hudCounters.army = lerpCounter(hudCounters.army, liveArmy); }

  const scrimH = layout.row2.y + layout.row2.h + 34, scrim = ctx.createLinearGradient(0, 0, 0, scrimH);
  scrim.addColorStop(0, 'rgba(16,12,8,0.76)'); scrim.addColorStop(0.65, 'rgba(16,12,8,0.32)'); scrim.addColorStop(1, 'rgba(16,12,8,0)');
  ctx.fillStyle = scrim; ctx.fillRect(0, 0, w, scrimH);

  // Row 1: Era Cartouche & Settings Button
  const era = layout.eraChip, curSeason = getDominantSeason(getEffectiveSeasonPhase(app)), seasonShort = app.tr(`season.${curSeason}`);
  const ageName = app.t(age.name), cityYear = `· ${app.tr('hud.city_year', { cities: cityCount, year: s.year })} ·`;
  ctx.font = fontSpec(700, 10.5); const ageNameW = ctx.measureText(ageName).width;
  ctx.font = fontSpec(600, 9.8); const metaW = ctx.measureText(cityYear).width, sW = ctx.measureText(seasonShort).width;
  const pauseW = paused ? 20 : 0, speedW = !paused && s.timeScale > 1 ? 22 : 0;
  const actualEraW = Math.min(era.w, Math.max(126, Math.ceil(57 + ageNameW + metaW + sW + pauseW + speedW)));
  drawImperialPanel(ctx, era.x, era.y, actualEraW, era.h, { radius: era.h * 0.5, borderColor: 'rgba(229,184,92,0.76)', borderWidth: 1.15, shadowBlur: 8 });

  ctx.save(); ctx.beginPath(); ctx.roundRect(era.x + 2, era.y, actualEraW - 4, era.h, era.h * 0.5); ctx.clip();
  const cy = era.y + era.h * 0.5; let cx = era.x + 11;
  ctx.save(); ctx.fillStyle = paused ? '#FBBF24' : '#22C55E'; ctx.shadowColor = ctx.fillStyle; ctx.shadowBlur = paused ? 6 : 6 + Math.sin(timeSec * 4) * 2.5;
  ctx.beginPath(); ctx.arc(cx, cy, 3.5, 0, Math.PI * 2); ctx.fill(); ctx.restore(); cx += 8;
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.font = fontSpec(700, 10.5); ctx.fillStyle = '#FFF9EB';
  const drawnName = truncateText(ctx, ageName, Math.max(46, actualEraW - (cx - era.x) - (metaW + sW + pauseW + speedW + 29)));
  ctx.fillText(drawnName, cx, cy + 0.5); cx += ctx.measureText(drawnName).width + 4;
  ctx.font = fontSpec(600, 9.8); ctx.fillStyle = '#CBD5E1'; ctx.fillText(cityYear, cx, cy + 0.5); cx += metaW + 4;
  drawVectorIcon(ctx, curSeason, cx + 5.5, cy, 11, SEASON_TINT[curSeason], 1.8); cx += 13;
  ctx.fillStyle = '#E2E8F0'; ctx.font = fontSpec(700, 9.8); ctx.fillText(seasonShort, cx, cy + 0.5); cx += sW + 5;
  if (paused) {
    const px = Math.min(era.x + actualEraW - 19, cx);
    ctx.fillStyle = 'rgba(251,191,36,0.22)'; ctx.beginPath(); ctx.roundRect(px, cy - 7.5, 15, 15, 7.5); ctx.fill();
    ctx.fillStyle = '#FDE047'; ctx.fillRect(px + 4.8, cy - 3.6, 2, 7.2); ctx.fillRect(px + 8.4, cy - 3.6, 2, 7.2);
  } else if (s.timeScale > 1) {
    const sx = Math.min(era.x + actualEraW - 22, cx);
    ctx.fillStyle = 'rgba(251,191,36,0.22)'; ctx.beginPath(); ctx.roundRect(sx, cy - 7, 18, 14, 7); ctx.fill();
    ctx.fillStyle = '#FDE047'; ctx.font = fontSpec(800, 8.5); ctx.textAlign = 'center'; ctx.fillText(`${s.timeScale}×`, sx + 9, cy + 0.5);
  }
  ctx.restore();

  const setLabel = app.tr('hud.settings_short');
  ctx.font = fontSpec(800, 10); const setTw = ctx.measureText(setLabel).width, setW = Math.max(52, Math.ceil(setTw) + 28);
  const setX = layout.row1.x + layout.row1.w - setW, setY = layout.settingsBtn.y, setH = layout.settingsBtn.h;
  drawImperialPanel(ctx, setX, setY, setW, setH, { radius: setH * 0.5, borderColor: 'rgba(214,174,96,0.55)', borderWidth: 1.05, shadowBlur: 7 });
  const setSx = setX + (setW - (15 + setTw)) * 0.5;
  drawVectorIcon(ctx, 'gear', setSx + 5.5, setY + setH * 0.5, 11, '#F5DFA4', 2);
  ctx.fillStyle = '#FFF7E2'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillText(setLabel, setSx + 15, setY + setH * 0.5 + 0.5);
  app.hits.addHit('hud-settings', setX - 4, setY - 4, setW + 8, setH + 8, () => { app.audio.playClick(); app.openModal({ kind: 'settings', confirmResetArmed: false, feedbackMsg: '' }); });

  // Row 2: 4 Resource Cards
  const resDefs: { label: string; value: string; color: string; icon: VectorIconName; accent: string }[] = [
    { label: app.tr('hud.pop'), value: formatNum(hudCounters.pop), color: '#4ADE80', icon: 'pop', accent: 'rgba(74,222,128,0.72)' },
    { label: `${app.tr('hud.gold')} +${formatNum(rates.goldPerSec)}`, value: formatNum(hudCounters.gold), color: '#FCD34D', icon: 'coin', accent: 'rgba(251,191,36,0.85)' },
    { label: `${app.tr('hud.sci')} +${formatNum(rates.sciPerSec)}`, value: formatNum(hudCounters.sci), color: '#7DD3FC', icon: 'sci', accent: 'rgba(96,165,250,0.78)' },
    { label: app.tr('hud.army'), value: formatNum(hudCounters.army), color: '#FDA4AF', icon: 'army', accent: 'rgba(251,113,133,0.78)' },
  ];
  resDefs.forEach((def, i) => {
    const r = layout.resCards[i];
    drawImperialPanel(ctx, r.x, r.y, r.w, r.h, { radius: 9, borderColor: 'rgba(209,163,74,0.56)', borderWidth: 1.05, topAccentColor: def.accent, shadowBlur: 7 });
    ctx.font = fontSpec(700, 8.3);
    const lbl = truncateText(ctx, def.label, Math.max(24, r.w - 21.5)), topSx = r.x + (r.w - (12.5 + ctx.measureText(lbl).width)) * 0.5;
    drawVectorIcon(ctx, def.icon, topSx + 4.75, r.y + 12, 9.5, def.color, 1.9);
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#D8CCB8'; ctx.fillText(lbl, topSx + 12.5, r.y + 12.2);
    ctx.textAlign = 'center'; ctx.font = fontSpec(900, 12.6); ctx.fillStyle = def.color; ctx.fillText(def.value, r.x + r.w * 0.5, r.y + 27);
  });

  // Row 3 Civ V Ribbon & Bottom Floating Dock (Realm only)
  if (app.activeTab === 'realm' && !app.packModal.open) {
    const civY = layout.row2.y + layout.row2.h + 5, civH = 22, happy = app.engine.getHappinessBreakdown();
    const polReady = s.culture >= app.engine.getNextCivPolicyCost(), gaPct = Math.min(99, Math.round((s.goldenAgeProgress / Math.max(1, s.goldenAgeTarget)) * 100));
    const remW = w - 88, culW = Math.round(remW * 0.52), hapW = remW - culW, hapX = 13 + culW, winX = hapX + hapW + 5;
    const drawCivPill = (x: number, pw: number, bgT: string, bgB: string, rim: string, bw2: number, icon: VectorIconName, icCol: string, txt: string, txtCol: string, id: string, onTap: () => void) => {
      drawImperialPanel(ctx, x, civY, pw, civH, { radius: 11, bgTop: bgT, bgBottom: bgB, borderColor: rim, borderWidth: bw2, shadowBlur: 6 });
      ctx.font = fontSpec(800, 9.0); const drawn = truncateText(ctx, txt, pw - 22), sx = x + (pw - (13 + ctx.measureText(drawn).width)) * 0.5;
      drawVectorIcon(ctx, icon, sx + 4.75, civY + 11, 9.5, icCol, 1.8);
      ctx.fillStyle = txtCol; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillText(drawn, sx + 13, civY + 11.5);
      app.hits.addHit(id, x, civY - 2, pw, civH + 4, onTap);
    };
    const pulse = (Math.sin(timeSec * 5) + 1) * 0.5;
    drawCivPill(8, culW, polReady ? 'rgba(84,30,128,0.94)' : 'rgba(30,22,18,0.88)', polReady ? 'rgba(46,15,76,0.96)' : 'rgba(16,11,9,0.92)', polReady ? `rgba(253,224,71,${(0.68 + pulse * 0.32).toFixed(2)})` : 'rgba(192,132,252,0.52)', polReady ? 1.35 : 1, 'sparkle', polReady ? '#FEF08A' : '#D8B4FE', app.lang === 'zh' ? `文化 ${formatNum(s.culture)} +${rates.culturePerSec}${polReady ? ' · 可采纳' : ''}` : `CUL ${formatNum(s.culture)} +${rates.culturePerSec}${polReady ? ' !' : ''}`, polReady ? '#FEF08A' : '#F3E8FF', 'hud-civ-culture', () => { app.audio.playClick(); app.openModal({ kind: 'policy', subTab: 'trees' }); });
    const isGa = s.goldenAgeSec > 0, hapCol = isGa ? '#FEF08A' : happy.mood === 'jubilant' ? '#86EFAC' : happy.mood === 'content' ? '#BAE6FD' : '#FCA5A5';
    const hSign = happy.total >= 0 ? `+${happy.total}` : `${happy.total}`;
    drawCivPill(hapX, hapW, isGa ? 'rgba(148,72,14,0.94)' : 'rgba(30,23,16,0.88)', isGa ? 'rgba(84,38,8,0.96)' : 'rgba(16,12,8,0.92)', isGa ? '#FDE047' : happy.mood === 'unhappy' ? 'rgba(248,113,113,0.72)' : 'rgba(209,163,74,0.52)', isGa ? 1.3 : 1, 'star', isGa ? '#FDE047' : hapCol, isGa ? (app.lang === 'zh' ? `黄金时代 ${Math.ceil(s.goldenAgeSec)}s` : app.lang === 'es' ? `EDAD ORO ${Math.ceil(s.goldenAgeSec)}s` : `GOLDEN ${Math.ceil(s.goldenAgeSec)}s`) : (app.lang === 'zh' ? `满意 ${hSign} · 盛世 ${gaPct}%` : app.lang === 'es' ? `FEL ${hSign} · EO ${gaPct}%` : `HAP ${hSign} · GA ${gaPct}%`), hapCol, 'hud-civ-happiness', () => { app.audio.playClick(); app.openModal({ kind: 'settlement', settlementId: 'capital' }); });
    const won = s.victoryClaimedIds?.length ?? 0;
    drawCivPill(winX, 62, won > 0 ? 'rgba(130,62,16,0.92)' : 'rgba(30,23,16,0.88)', won > 0 ? 'rgba(72,32,8,0.95)' : 'rgba(16,12,8,0.92)', 'rgba(245,198,92,0.72)', 1.1, 'crown', '#FDE047', `${won}/4`, '#FEF08A', 'hud-civ-victory', () => { app.audio.playClick(); app.openModal({ kind: 'victory' }); });

    // Quest Bar
    const q = app.engine.getCurrentQuest();
    if (q) {
      const prog = app.engine.getQuestProgress(q), qb = layout.questBar, done = prog.done;
      drawImperialPanel(ctx, qb.x, qb.y, qb.w, qb.h, { radius: 11, bgTop: done ? 'rgba(18,66,40,0.96)' : 'rgba(32,24,16,0.92)', bgBottom: done ? 'rgba(11,42,26,0.96)' : 'rgba(16,12,8,0.95)', borderColor: done ? '#4ADE80' : 'rgba(218,172,82,0.72)', borderWidth: done ? 1.35 : 1.15, ornate: true, shadowBlur: done ? 14 : 12 });
      const btnLbl = done ? app.tr('dock.claim_quest', { packs: q.rewardPacks }) : app.tr('dock.quest_go');
      ctx.font = fontSpec(done ? 900 : 800, 10);
      const btnW = done ? Math.max(72, Math.ceil(ctx.measureText(btnLbl).width) + 20) : Math.max(48, Math.min(58, Math.ceil(ctx.measureText(btnLbl).width) + 22));
      const btnX = qb.x + qb.w - btnW - 7, btnY = qb.y + 6;
      ctx.save();
      if (done) { const sc = 1 + Math.sin(timeSec * 6.5) * 0.03; ctx.translate(btnX + btnW * 0.5, btnY + 11); ctx.scale(sc, sc); ctx.translate(-(btnX + btnW * 0.5), -(btnY + 11)); }
      drawLinearPill(ctx, btnX, btnY, btnW, 22, done ? ['#22C55E', '#15803D'] : ['#C68928', '#8F5812'], { radius: done ? 11 : 8, borderColor: done ? '#BBF7D0' : '#FDE68A', borderWidth: done ? 1.3 : 1.1 });
      ctx.fillStyle = done ? '#FFFFFF' : '#FFFBEB'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(btnLbl, btnX + btnW * 0.5, btnY + 11.5);
      ctx.restore();

      const progTxt = `${Math.min(prog.current, prog.target)}/${prog.target}`;
      ctx.font = fontSpec(800, 9.8); const progW = ctx.measureText(progTxt).width;
      ctx.font = fontSpec(900, 10.2); ctx.fillStyle = done ? '#86EFAC' : '#FCE39C'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      const titleStr = truncateText(ctx, `${done ? '✓' : '▸'} ${app.t(q.title)}`, Math.max(80, btnX - qb.x - 32 - progW));
      const titleW = ctx.measureText(titleStr).width;
      ctx.fillText(titleStr, qb.x + 14, qb.y + 17.5);
      ctx.font = fontSpec(800, 9.6); ctx.fillStyle = '#C9BBA3'; ctx.fillText(progTxt, qb.x + 22 + titleW, qb.y + 17.5);

      app.hits.addHit('dock-quest', qb.x, qb.y, qb.w, qb.h, () => {
        if (done) {
          const res = app.engine.claimCurrentQuest();
          if (res) { app.audio.playQuestClaim(); app.spawnParticles(w * 0.5, qb.y, 22, ['#4ADE80', '#FDE047', '#FFFFFF'], 170); app.spawnFloatText(w * 0.5, qb.y - 12, app.tr('dock.quest_reward_pop', { packs: res.rewardPacks, gold: res.rewardGold }), '#86EFAC', 1.12); app.saveNow(false); app.markDirty(); }
        } else {
          app.audio.playClick();
          if (q.checkType === 'packs' || q.checkType === 'codex') app.openPackModal();
          else if (q.checkType === 'train') app.openTab('council');
          else if (q.checkType === 'city_up' || q.checkType === 'wonder') app.openModal({ kind: 'settlement', settlementId: 'capital' });
          else if (q.checkType === 'battle') app.openTab('war');
          else app.openTab('tech');
        }
      });
    }

    // Bottom Corner Pills (Era Score + Policies)
    const isGolden = s.goldenAgeSec > 0;
    const eraTxt = isGolden ? app.tr('dock.golden_age', { sec: Math.ceil(s.goldenAgeSec) }) : app.tr('dock.era_score', { score: s.eraScore, target: s.eraScoreTarget });
    const polTxt = app.tr('dock.policy_btn');
    ctx.font = fontSpec(700, 10);
    const eraW = Math.min(138, Math.max(76, Math.ceil(ctx.measureText(eraTxt).width) + 20)), polW = Math.min(138, Math.max(96, Math.ceil(ctx.measureText(polTxt).width) + 20));
    const pillY = layout.eraPill.y, pillH = layout.eraPill.h;
    if (isGolden) drawLinearPill(ctx, 8, pillY, eraW, pillH, ['#F59E0B', '#D97706'], { radius: 10, borderColor: '#FEF08A', borderWidth: 1.25 });
    else drawImperialPanel(ctx, 8, pillY, eraW, pillH, { radius: 10, borderColor: 'rgba(209,163,74,0.62)', borderWidth: 1.05, shadowBlur: 7 });
    ctx.fillStyle = isGolden ? '#1C1306' : '#FFF7E2'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(eraTxt, 8 + eraW * 0.5, pillY + pillH * 0.5 + 0.5);

    const polX = w - 8 - polW;
    drawImperialPanel(ctx, polX, pillY, polW, pillH, { radius: 10, bgTop: polReady ? 'rgba(92,32,138,0.94)' : 'rgba(32,24,16,0.92)', bgBottom: polReady ? 'rgba(54,18,88,0.96)' : 'rgba(16,12,8,0.94)', borderColor: polReady ? '#FDE047' : 'rgba(232,185,86,0.78)', borderWidth: polReady ? 1.45 : 1.1, shadowBlur: 7 });
    ctx.fillStyle = '#FEF08A'; ctx.fillText(polReady ? `${polTxt} !` : polTxt, polX + polW * 0.5, pillY + pillH * 0.5 + 0.5);
    app.hits.addHit('dock-era', 8, pillY - 2, eraW, pillH + 4, () => app.openTab('tech'));
    app.hits.addHit('dock-policy', polX, pillY - 2, polW, pillH + 4, () => { app.audio.playClick(); app.openModal({ kind: 'policy', subTab: 'trees' }); });
  }
}

function hasTechNotification(app: NativeAppContext): boolean {
  const s = app.state;
  if (s.eurekaTechIds.some((id) => !s.unlockedTechIds.includes(id))) return true;
  return TECH_NODES.some((n) => n.ageIndex <= s.ageIndex && !s.unlockedTechIds.includes(n.id) && s.science >= Math.round(n.sciCost * (s.eurekaTechIds.includes(n.id) ? 0.6 : 1)) && s.gold >= Math.round(n.goldCost * (s.eurekaTechIds.includes(n.id) ? 0.6 : 1)));
}

function drawNavBadge(ctx: CanvasRenderingContext2D, cx: number, cy: number, text: string | null, icon: VectorIconName | null, style: 'red' | 'packs'): void {
  ctx.save(); ctx.font = fontSpec(900, 8.8);
  const w = icon ? 15 : Math.max(15, Math.ceil(ctx.measureText(text || '').width) + 8), x = Math.round(cx - w * 0.5), y = Math.round(cy - 7.5);
  ctx.fillStyle = '#0b0704'; traceChamferedRect(ctx, x - 0.5, y + 1, w + 1, 16, 2); ctx.fill();
  ctx.fillStyle = style === 'packs' ? '#19120b' : '#B91C1C'; traceChamferedRect(ctx, x, y, w, 15, 2); ctx.fill();
  ctx.strokeStyle = style === 'packs' ? '#F5D07B' : '#FDE68A'; ctx.lineWidth = style === 'packs' ? 1.2 : 1; traceChamferedRect(ctx, x + 0.6, y + 0.6, w - 1.2, 13.8, 1.5); ctx.stroke();
  if (icon) drawVectorIcon(ctx, icon, cx, cy, 9, '#FFFDF5', 1.6);
  else if (text) { ctx.fillStyle = style === 'packs' ? '#FEF08A' : '#FFFDF5'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(text, cx, cy + 0.5); }
  ctx.restore();
}

export function renderBottomNav(ctx: CanvasRenderingContext2D, app: NativeAppContext): void {
  const layout = getRealmHudLayout(app), nav = layout.navBar, s = app.state;
  const g = ctx.createLinearGradient(nav.x, nav.y, nav.x, nav.y + nav.h);
  g.addColorStop(0, '#241a11'); g.addColorStop(0.5, '#19120c'); g.addColorStop(1, '#110c07');
  ctx.fillStyle = g; ctx.fillRect(nav.x, nav.y, nav.w, nav.h);
  ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.fillRect(nav.x, nav.y - 2, nav.w, 2);
  ctx.fillStyle = '#C9983E'; ctx.fillRect(nav.x, nav.y, nav.w, 1.8);
  ctx.fillStyle = '#523816'; ctx.fillRect(nav.x, nav.y + 1.8, nav.w, 1.2);
  ctx.fillStyle = 'rgba(255,245,206,0.12)'; ctx.fillRect(nav.x, nav.y + 3, nav.w, 1);

  const sideTabs: { id: Exclude<NativeMainTab, 'packs'>; icon: VectorIconName; labelKey: string; badgeText?: string; badgeIcon?: VectorIconName }[] = [
    { id: 'realm', icon: 'map', labelKey: 'nav.realm', badgeText: s.activeCrisis ? '!' : undefined },
    { id: 'council', icon: 'crown', labelKey: 'nav.council' },
    { id: 'tech', icon: 'tech', labelKey: 'nav.tech', badgeIcon: hasTechNotification(app) ? 'sparkle' : undefined },
    { id: 'war', icon: 'sword', labelKey: 'nav.war', badgeText: s.warOrders > 0 ? String(s.warOrders) : undefined },
  ];
  for (const tab of sideTabs) {
    const r = layout.navTabs[tab.id], isActive = !app.packModal.open && app.activeTab === tab.id;
    drawPixelFrame(ctx, r.x + 2, r.y + (isActive ? 1 : 2), r.w - 4, r.h - (isActive ? 2 : 4), isActive
      ? { cut: 3, bgTop: '#47321b', bgBottom: '#2a1d0f', borderColor: '#F3CA6B', borderWidth: 1.25, topAccentColor: '#FDE68A', rivets: false, offsetShadow: false }
      : { cut: 2, bgTop: 'rgba(38,28,19,0.55)', bgBottom: 'rgba(22,16,10,0.65)', borderColor: 'rgba(166,127,64,0.28)', borderWidth: 0.9, offsetShadow: false });
    const fg = isActive ? '#FEF3C7' : '#BFA984', cx = r.x + r.w * 0.5;
    drawVectorIcon(ctx, tab.icon, cx, r.y + 18, 18, fg, 2);
    ctx.fillStyle = fg; ctx.font = fontSpec(800, 9.6); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(app.tr(tab.labelKey), cx, r.y + 39);
    if (tab.badgeText || tab.badgeIcon) drawNavBadge(ctx, r.x + r.w - 9, r.y + 7, tab.badgeText ?? null, tab.badgeIcon ?? null, 'red');
    app.hits.addHit(`nav-${tab.id}`, r.x, nav.y, r.w, BOTTOM_NAV_BASE_H, () => { if (app.packModal.open) app.closePackModal(); app.openTab(tab.id); });
  }

  const pr = layout.navTabs.packs, pcx = pr.x + pr.w * 0.5;
  drawPixelFrame(ctx, pr.x, pr.y, pr.w, pr.h, { cut: 5, bgTop: '#D99422', bgBottom: '#8C4D0B', borderColor: '#FEF0B3', outerInk: '#0c0703', borderWidth: 1.6, topAccentColor: '#FFFBEB', rivets: true, offsetShadow: true });
  drawVectorIcon(ctx, 'pack', pcx, pr.y + 25, 20, '#FFFBEB', 2.1);
  ctx.fillStyle = '#FFFBEB'; ctx.font = fontSpec(900, 10); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(app.tr('nav.packs'), pcx, pr.y + 49);
  const totalPackBadge = s.packsAvailable + (s.onlinePacksReady ?? 0);
  if (totalPackBadge > 0) drawNavBadge(ctx, pr.x + pr.w - 4, pr.y + 5, String(totalPackBadge), null, 'packs');
  app.hits.addHit('nav-packs', pr.x - 2, pr.y - 2, pr.w + 4, pr.h + 4, () => app.openPackModal());
}

export function renderFxOverlay(ctx: CanvasRenderingContext2D, app: NativeAppContext): void {
  const { fx, viewport: { width: w, height: h } } = app, layout = getRealmHudLayout(app);

  for (const p of fx.particles) {
    const t = Math.min(1, p.elapsed / Math.max(0.01, p.duration)), sz = p.size * (1 - t * 0.35);
    ctx.save(); ctx.globalAlpha = Math.max(0, 1 - t); ctx.fillStyle = p.color;
    if (p.shape === 'diamond') { ctx.translate(p.x, p.y); ctx.rotate(Math.PI * 0.25 + t * 3.2); ctx.fillRect(-sz * 0.5, -sz * 0.5, sz, sz); }
    else if (p.shape === 'spark') { ctx.translate(p.x, p.y); ctx.rotate(Math.atan2(p.vy, p.vx)); ctx.fillRect(-sz, -sz * 0.28, sz * 2, sz * 0.56); }
    else { ctx.beginPath(); ctx.arc(p.x, p.y, sz * 0.6, 0, Math.PI * 2); ctx.fill(); }
    ctx.restore();
  }

  for (const ft of fx.floatTexts) {
    const t = Math.min(1, ft.elapsed / Math.max(0.01, ft.duration)), sc = (t < 0.22 ? 0.9 + (t / 0.22) * 0.22 : 1.12 - ((t - 0.22) / 0.78) * 0.12) * ft.scale;
    ctx.save(); ctx.globalAlpha = Math.max(0, 1 - Math.pow(t, 1.8)); ctx.translate(ft.x, ft.y); ctx.scale(sc, sc);
    ctx.font = fontSpec(900, 14); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(10,15,25,0.85)'; ctx.strokeText(ft.text, 0, 0); ctx.fillStyle = ft.color; ctx.fillText(ft.text, 0, 0);
    ctx.restore();
  }

  let nextY = app.screenMode === 'title' ? app.safe.topInset + 36 : app.activeTab === 'realm' && !app.packModal.open ? layout.drawerTopY + 28 : layout.drawerTopY + 8;
  const banner = app.state.fxBanner;
  if (app.screenMode === 'game' && banner) {
    if (banner.id !== lastHandledFxBannerId) {
      lastHandledFxBannerId = banner.id; fxBannerShownAtSec = fx.timeSec;
      if (banner.type === 'era_up' || banner.type === 'golden_age') app.audio.playEraUp();
      else if (banner.type === 'tech_unlock' || banner.type === 'wonder') app.audio.playBuild();
      else if (banner.type === 'star_up' || banner.type === 'ascend') app.audio.playTrainUp();
      else if (banner.type === 'crisis_win') app.audio.playQuestClaim();
      app.spawnParticles(w * 0.5, nextY + 26, 18, [banner.type === 'tech_unlock' || banner.type === 'eureka' ? '#38BDF8' : banner.type === 'crisis_fail' ? '#EF4444' : '#FBBF24', '#FEF08A', '#FFFFFF'], 140);
    }
    const ageSec = fx.timeSec - fxBannerShownAtSec;
    if (ageSec >= 3.6) { app.engine.clearFxBanner(); }
    else {
      const enterP = Math.min(1, ageSec / 0.22), exitP = ageSec > 3.15 ? Math.max(0, (3.6 - ageSec) / 0.45) : 1;
      const bx = 12, bw = w - 24, bh = 46, by = Math.round(nextY + (1 - enterP) * -10);
      const acc = (banner.type === 'tech_unlock' || banner.type === 'eureka') ? { rim: '#60A5FA', bg: '#172554', icon: 'sci' as VectorIconName, fg: '#BAE6FD' }
        : banner.type === 'crisis_win' ? { rim: '#4ADE80', bg: '#14532D', icon: 'check' as VectorIconName, fg: '#BBF7D0' }
        : banner.type === 'crisis_fail' ? { rim: '#F87171', bg: '#7F1D1D', icon: 'warning' as VectorIconName, fg: '#FECACA' }
        : (banner.type === 'policy' || banner.type === 'ascend' || banner.type === 'star_up') ? { rim: '#C084FC', bg: '#3B0764', icon: 'sparkle' as VectorIconName, fg: '#F5D0FE' }
        : { rim: '#EAB308', bg: '#451A03', icon: 'crown' as VectorIconName, fg: '#FEF08A' };
      ctx.save(); ctx.globalAlpha = enterP * exitP;
      ctx.fillStyle = '#0c0804'; ctx.fillRect(bx - 3, by + 7, 4, bh - 14); ctx.fillRect(bx + bw - 1, by + 7, 4, bh - 14);
      ctx.fillStyle = acc.rim; ctx.fillRect(bx - 2, by + 9, 2, bh - 18); ctx.fillRect(bx + bw, by + 9, 2, bh - 18);
      drawPixelFrame(ctx, bx, by, bw, bh, { cut: 4, bgTop: 'rgba(34,24,15,0.96)', bgBottom: 'rgba(18,12,8,0.97)', borderColor: acc.rim, borderWidth: 1.35, topAccentColor: acc.rim, rivets: true, offsetShadow: true });
      drawPixelFrame(ctx, bx + 9, by + 9, 28, 28, { cut: 2, bgTop: acc.bg, bgBottom: '#0e0906', borderColor: acc.rim, borderWidth: 1.1, offsetShadow: false });
      drawVectorIcon(ctx, acc.icon, bx + 23, by + 23, 14, acc.fg, 2);
      const closeX = bx + bw - 29, closeY = by + 13;
      drawPixelFrame(ctx, closeX, closeY, 20, 20, { cut: 2, bgTop: '#322417', bgBottom: '#1c140c', borderColor: 'rgba(209,163,74,0.55)', borderWidth: 1, offsetShadow: false });
      drawVectorIcon(ctx, 'close', closeX + 10, closeY + 10, 9.5, '#E6D5B8', 2);
      const txtX = bx + 46, maxTw = Math.max(80, closeX - txtX - 8);
      ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      ctx.font = fontSpec(900, 11.4); ctx.fillStyle = acc.fg; ctx.fillText(truncateText(ctx, app.t(banner.title), maxTw), txtX, by + 16);
      ctx.font = fontSpec(600, 9.8); ctx.fillStyle = '#E5D8BF'; ctx.fillText(truncateText(ctx, app.t(banner.subtitle), maxTw), txtX, by + 32);
      ctx.restore();
      app.hits.addHit('fx-banner-close', closeX - 8, closeY - 8, 36, 36, () => { app.audio.playClick(); app.engine.clearFxBanner(); app.markDirty(); });
      nextY = by + bh + 8;
    }
  } else if (lastHandledFxBannerId !== 0) lastHandledFxBannerId = 0;

  if (fx.toast) {
    const t = fx.toast.elapsed / Math.max(0.01, fx.toast.duration);
    ctx.save(); ctx.globalAlpha = Math.max(0, Math.min(1, t < 0.12 ? t / 0.12 : t > 0.8 ? (1 - t) / 0.2 : 1));
    ctx.font = fontSpec(800, 10.6); const lbl = truncateText(ctx, fx.toast.text, w - 62), tw = Math.min(w - 28, Math.ceil(ctx.measureText(lbl).width) + 34), tx = Math.round((w - tw) * 0.5), ty = Math.round(nextY);
    drawPixelFrame(ctx, tx, ty, tw, 28, { cut: 3, bgTop: 'rgba(32,23,15,0.95)', bgBottom: 'rgba(16,11,7,0.97)', borderColor: fx.toast.color || '#D4A24C', borderWidth: 1.25, ornate: true, offsetShadow: true });
    ctx.fillStyle = '#FFF6DF'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(lbl, w * 0.5, ty + 14.5);
    ctx.restore();
  }

  if (fx.powerSurge) {
    const ps = fx.powerSurge, t = Math.min(1, ps.elapsed / Math.max(0.01, ps.duration));
    const sc = t < 0.18 ? 0.82 + (t / 0.18) * 0.24 : 1.06 - ((t - 0.18) / 0.82) * 0.08;
    const text = ps.label || app.tr('fx.power_surge', { delta: formatNum(Math.abs(ps.delta)) });
    ctx.save(); ctx.globalAlpha = Math.max(0, Math.min(1, t < 0.16 ? t / 0.16 : t > 0.75 ? (1 - t) / 0.25 : 1));
    ctx.translate(w * 0.5, h * 0.42 - t * 30); ctx.scale(sc, sc);
    ctx.font = fontSpec(900, 12.6); const bw = Math.min(w - 36, Math.ceil(ctx.measureText(text).width) + 46);
    drawPixelFrame(ctx, -bw * 0.5, -17, bw, 34, { cut: 4, bgTop: 'rgba(72,24,16,0.96)', bgBottom: 'rgba(28,12,8,0.97)', borderColor: '#F5CB5C', borderWidth: 1.5, ornate: true, offsetShadow: true });
    ctx.fillStyle = '#FEF3C7'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(text, 0, 0.5);
    ctx.restore();
  }

  if (fx.screenFlashAlpha > 0.01) { ctx.save(); ctx.globalAlpha = fx.screenFlashAlpha; ctx.fillStyle = fx.screenFlashColor; ctx.fillRect(0, 0, w, h); ctx.restore(); }
}
