import {
  addDesktopShortcut,
  getLocalDateKey,
  hasReturnedFromSidebar,
  reportDesktopMissionGranted,
  reportSidebarMissionGranted,
} from '../../cocos/TikTokMinisBridge';
import {
  DIORAMA_ANCHORS,
  DIORAMA_H,
  DIORAMA_W,
  getDioramaSettlementPos,
  getDominantSeason,
  getMapScale,
  renderDioramaTerritory,
  SeasonKey,
} from '../../core/dioramaTerritoryRenderer';
import { AGES, formatNum, SETTLEMENT_META, TECH_NODES, WONDERS } from '../../core/gameData';
import { saveGameState } from '../../core/storageAdapter';
import { BiText, SettlementId } from '../../core/types';
import { NativeAppContext, NativeMainTab } from '../nativeTypes';
import {
  drawGlassPill,
  drawLinearPill,
  fontSpec,
  truncateText,
} from '../uiPrimitives';
import { drawVectorIcon, VectorIconName } from '../vectorIcons';

/**
 * Chronicle Polis — 1:1 Pixel-Parity Live Realm Map, Top HUD, Bottom Floating Dock,
 * White Bottom Navigation Bar, and Toast / Power-Surge / Particle VFX Overlay (`web_02_realm.png`).
 */

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface DioramaViewportTransform {
  ox: number;
  oy: number;
  scale: number;
  mapW: number;
  mapH: number;
}

export interface RealmHudLayout {
  navH: number;
  navBar: Rect;
  navTabs: Record<NativeMainTab, Rect>;
  mapRect: Rect;
  row1: Rect;
  eraChip: Rect;
  settingsBtn: Rect;
  row2: Rect;
  resCards: [Rect, Rect, Rect, Rect];
  /** Top Y coordinate for Council / Tech / War overlay drawers (cleanly below Row 2 HUD) */
  drawerTopY: number;
  questBar: Rect;
  eraPill: Rect;
  policyPill: Rect;
  capitalSpotlight: Rect;
}

export const BOTTOM_NAV_BASE_H = 68;

// Smooth HUD counter tweening state (runs cleanly at 60fps)
interface HudCounterCache {
  initialized: boolean;
  pop: number;
  gold: number;
  sci: number;
  army: number;
}
const hudCounters: HudCounterCache = {
  initialized: false,
  pop: 0,
  gold: 0,
  sci: 0,
  army: 0,
};

// Track unique FX banner audio / lifetime so we trigger SFX once and auto-dismiss after 3.6s
let lastHandledFxBannerId = 0;
let fxBannerShownAtSec = 0;

// Double-tap zoom & exact tap-point tracking on map terrain
let lastMapTapTimeSec = -10;
let lastMapTapX = 0;
let lastMapTapY = 0;
let pendingTapX: number | null = null;
let pendingTapY: number | null = null;

/**
 * Optional hook for `nativeEntry.ts` to record exact tap coordinates before `hits.dispatchTap(x, y)`
 * so tapping empty map terrain spawns `+8G` particles right under the player's finger.
 */
export function setRealmTapPoint(x: number, y: number): void {
  pendingTapX = x;
  pendingTapY = y;
}

function fmtCompact(n: number): string {
  return formatNum(n);
}

export function getBottomNavHeight(app: NativeAppContext): number {
  return BOTTOM_NAV_BASE_H + app.safe.bottomInset;
}

export function getEffectiveSeasonPhase(app: NativeAppContext): number {
  const mode = app.settings.seasonMode;
  if (mode === 'spring') return 0;
  if (mode === 'summer') return 1;
  if (mode === 'autumn') return 2;
  if (mode === 'winter') return 3;
  return app.mapCamera.seasonPhase;
}

export function getDioramaViewportTransform(app: NativeAppContext): DioramaViewportTransform {
  const { width: w, height: h } = app.viewport;
  const navH = getBottomNavHeight(app);
  const mapW = w;
  const mapH = Math.max(240, h - navH + 8);
  const scale = Math.max(mapW / DIORAMA_W, mapH / DIORAMA_H);
  const dw = DIORAMA_W * scale;
  const dh = DIORAMA_H * scale;
  const ox = (mapW - dw) * 0.5;
  const oy = (mapH - dh) * 0.5;
  return { ox, oy, scale, mapW, mapH };
}

export function dioramaToScreen(
  dioramaX: number,
  dioramaY: number,
  tf: DioramaViewportTransform
): { x: number; y: number } {
  return {
    x: tf.ox + dioramaX * tf.scale,
    y: tf.oy + dioramaY * tf.scale,
  };
}

/**
 * Computes exact, shared screen rectangles for HUD, Bottom Nav, Floating Dock, and Capital Spotlight.
 * Consumed by `realmHud.ts`, `tutorialSpotlight.ts`, and `native-panels` drawers!
 */
export function getRealmHudLayout(app: NativeAppContext): RealmHudLayout {
  const { width: w, height: h } = app.viewport;
  const navH = getBottomNavHeight(app);
  const navY = h - navH;

  // Row 1: sits cleanly to the LEFT of the TikTok capsule (`safe.row1RightClear`)
  const row1Y = app.safe.topInset;
  const row1H = 28;
  const row1Right = Math.max(180, w - app.safe.row1RightClear - 2);
  const setW = 58;
  const setX = Math.max(120, row1Right - setW);
  const eraX = 8;
  const eraW = Math.max(100, setX - eraX - 6);

  // Row 2: 4 equal dark frosted resource cards
  const row2Y = row1Y + row1H + 5;
  const row2H = 38;
  const cardGap = 5;
  const cardW = (w - 16 - cardGap * 3) / 4;
  const resCards: [Rect, Rect, Rect, Rect] = [
    { x: 8, y: row2Y, w: cardW, h: row2H },
    { x: 8 + (cardW + cardGap), y: row2Y, w: cardW, h: row2H },
    { x: 8 + (cardW + cardGap) * 2, y: row2Y, w: cardW, h: row2H },
    { x: 8 + (cardW + cardGap) * 3, y: row2Y, w: cardW, h: row2H },
  ];

  const drawerTopY = row2Y + row2H + 8;

  // Bottom Nav 5 columns matching CSS `grid-template-columns: 1fr 1fr 1.25fr 1fr 1fr`
  const padX = 6;
  const colGap = 4;
  const innerW = w - padX * 2 - colGap * 4;
  const unitW = innerW / 5.25;
  const centerColW = unitW * 1.25;
  const colStarts = [
    padX,
    padX + unitW + colGap,
    padX + unitW * 2 + colGap * 2,
    padX + unitW * 2 + centerColW + colGap * 3,
    padX + unitW * 3 + centerColW + colGap * 4,
  ];
  const tabY = navY + 8;
  const tabH = 52;
  const packsW = Math.min(76, Math.max(70, Math.round(centerColW)));
  const packsH = 68;
  const packsX = colStarts[2] + (centerColW - packsW) * 0.5;
  const packsY = navY - 12;

  const navTabs: Record<NativeMainTab, Rect> = {
    realm: { x: colStarts[0], y: tabY, w: unitW, h: tabH },
    council: { x: colStarts[1], y: tabY, w: unitW, h: tabH },
    packs: { x: packsX, y: packsY, w: packsW, h: packsH },
    tech: { x: colStarts[3], y: tabY, w: unitW, h: tabH },
    war: { x: colStarts[4], y: tabY, w: unitW, h: tabH },
  };

  // Bottom Floating Dock (above Bottom Nav, cleanly clearing the raised PACKS button on center!)
  const dockBottomY = navY - 8;
  const cornerPillH = 26;
  const cornerY = dockBottomY - cornerPillH;
  const eraPill: Rect = { x: 8, y: cornerY, w: 86, h: cornerPillH };
  const policyPill: Rect = { x: w - 8 - 112, y: cornerY, w: 112, h: cornerPillH };
  const questH = 34;
  const questBar: Rect = { x: 8, y: cornerY - 6 - questH, w: w - 16, h: questH };

  // Live Capital spotlight rect for Tutorial Step 0
  const tf = getDioramaViewportTransform(app);
  const capDiorama = getDioramaSettlementPos('capital', app.mapCamera.panX, app.mapCamera.panY, app.mapCamera.zoom);
  const capScreen = dioramaToScreen(capDiorama.x, capDiorama.y, tf);
  const spotW = Math.min(248, w - 72);
  const spotH = 196;
  const capitalSpotlight: Rect = {
    x: Math.max(12, Math.min(w - spotW - 12, capScreen.x - spotW * 0.5)),
    y: Math.max(row2Y + row2H + 10, Math.min(questBar.y - spotH - 10, capScreen.y - spotH * 0.52)),
    w: spotW,
    h: spotH,
  };

  return {
    navH,
    navBar: { x: 0, y: navY, w, h: navH },
    navTabs,
    mapRect: { x: 0, y: 0, w, h: navY },
    row1: { x: 8, y: row1Y, w: row1Right - 8, h: row1H },
    eraChip: { x: eraX, y: row1Y, w: eraW, h: row1H },
    settingsBtn: { x: setX, y: row1Y, w: setW, h: row1H },
    row2: { x: 8, y: row2Y, w: w - 16, h: row2H },
    resCards,
    drawerTopY,
    questBar,
    eraPill,
    policyPill,
    capitalSpotlight,
  };
}

/**
 * Computes viewport-aware pan limits so the drawn continent background always fills the
 * screen with zero black bars while allowing edge cities (e.g. Granary Town, Fortress North,
 * Port East) to pan cleanly into the center of narrow portrait viewports.
 */
export function getViewportPanBounds(
  app: NativeAppContext,
  zoom = app.mapCamera.zoom
): { maxPanX: number; maxPanY: number } {
  const tf = getDioramaViewportTransform(app);
  const scale = getMapScale(zoom);
  const baseW = DIORAMA_W * scale;
  const baseH = DIORAMA_H * scale;
  const visW = tf.mapW / Math.max(0.01, tf.scale);
  const visH = tf.mapH / Math.max(0.01, tf.scale);
  return {
    maxPanX: Math.max(0, Math.round((baseW - visW) / (2 * 1.4))),
    maxPanY: Math.max(0, Math.round((baseH - visH) / (2 * 1.4))),
  };
}

/**
 * Sets a wide panoramic FOV (`0.80`) and centers the target settlement squarely in the safe
 * middle of the viewport (`0.50w, 0.48h`), clamps pan cleanly so the 2-second Golden Sky-Pillar,
 * shockwave rings, and completion ribbon are ALWAYS 100% visible, and switches to Realm.
 */
export function focusSettlementOnMap(
  app: NativeAppContext,
  id: SettlementId,
  label: BiText
): void {
  const anchor = DIORAMA_ANCHORS.find((a) => a.id === id) ?? DIORAMA_ANCHORS[0];
  const targetZoom = 0.9;
  app.mapCamera.zoom = targetZoom;
  app.settings.mapZoom = targetZoom;

  const tf = getDioramaViewportTransform(app);
  const mapScale = getMapScale(targetZoom);
  const baseW = DIORAMA_W * mapScale;
  const baseH = DIORAMA_H * mapScale;

  const targetScreenX = app.viewport.width * 0.5;
  const targetScreenY = app.viewport.height * 0.46;
  const targetDioramaX = (targetScreenX - tf.ox) / Math.max(0.01, tf.scale);
  const targetDioramaY = (targetScreenY - tf.oy) / Math.max(0.01, tf.scale);

  const unpannedX = (DIORAMA_W - baseW) * 0.5 + anchor.nx * baseW;
  const unpannedY = (DIORAMA_H - baseH) * 0.5 + anchor.ny * baseH;
  const rawPanX = (targetDioramaX - unpannedX) / 1.4;
  const rawPanY = (targetDioramaY - unpannedY) / 1.4;

  const bounds = getViewportPanBounds(app, targetZoom);
  app.mapCamera.panX = Math.max(-bounds.maxPanX, Math.min(bounds.maxPanX, rawPanX));
  app.mapCamera.panY = Math.max(-bounds.maxPanY, Math.min(bounds.maxPanY, rawPanY));

  app.closeModal();
  app.closePackModal();
  app.openTab('realm');
  app.engine.focusConstructionFx(id, label);
  app.triggerSkyPillar(id, '#FDE047', app.t(label));

  const dPos = getDioramaSettlementPos(id, app.mapCamera.panX, app.mapCamera.panY, app.mapCamera.zoom);
  const sPos = dioramaToScreen(dPos.x, dPos.y, tf);
  app.spawnParticles(sPos.x, sPos.y, 26, ['#FDE047', '#F59E0B', '#FFFBEB'], 180);
  app.spawnFloatText(sPos.x, sPos.y - 24, `✦ ${app.t(label)}`, '#FEF08A', 1.1);
  app.markDirty();
}

/**
 * Pan handler for touch/pointer drag on the Live Realm Map.
 */
export function handleRealmMapDrag(dx: number, dy: number, app: NativeAppContext): void {
  const bounds = getViewportPanBounds(app, app.mapCamera.zoom);
  app.mapCamera.panX = Math.max(-bounds.maxPanX, Math.min(bounds.maxPanX, app.mapCamera.panX + dx * 0.92));
  app.mapCamera.panY = Math.max(-bounds.maxPanY, Math.min(bounds.maxPanY, app.mapCamera.panY + dy * 0.92));
  app.markDirty();
}

/**
 * Pinch / wheel zoom handler on the Live Realm Map with bounds clamping.
 */
export function handleRealmMapZoom(
  scaleFactor: number,
  _cx: number,
  _cy: number,
  app: NativeAppContext
): void {
  app.mapCamera.zoom = Math.max(0.74, Math.min(1.24, app.mapCamera.zoom * scaleFactor));
  const bounds = getViewportPanBounds(app, app.mapCamera.zoom);
  app.mapCamera.panX = Math.max(-bounds.maxPanX, Math.min(bounds.maxPanX, app.mapCamera.panX));
  app.mapCamera.panY = Math.max(-bounds.maxPanY, Math.min(bounds.maxPanY, app.mapCamera.panY));
  app.markDirty();
}

/**
 * Handles tapping empty terrain on the Realm Map:
 * - Double-tap within 320ms toggles between close-up (1.02) and wide continental overview (0.78)
 * - Single tap harvests bonus Gold (`8 × age.popMultiplier`) with coin SFX, floating `+8G`, and golden sparks!
 */
export function handleRealmTerrainTap(x: number, y: number, app: NativeAppContext): void {
  if (!app.isWorldTimeFlowing()) return;
  const now = app.fx.timeSec;
  const dist = Math.hypot(x - lastMapTapX, y - lastMapTapY);
  if (now - lastMapTapTimeSec < 0.34 && dist < 44) {
    lastMapTapTimeSec = -10;
    const nextZoom = app.mapCamera.zoom > 0.88 ? 0.78 : 1.02;
    app.mapCamera.zoom = nextZoom;
    app.settings.mapZoom = nextZoom;
    const bounds = getViewportPanBounds(app, nextZoom);
    app.mapCamera.panX = Math.max(-bounds.maxPanX, Math.min(bounds.maxPanX, app.mapCamera.panX));
    app.mapCamera.panY = Math.max(-bounds.maxPanY, Math.min(bounds.maxPanY, app.mapCamera.panY));
    app.audio.playClick();
    app.markDirty();
    return;
  }

  lastMapTapTimeSec = now;
  lastMapTapX = x;
  lastMapTapY = y;

  const bonus = Math.round(8 * AGES[app.state.ageIndex].popMultiplier);
  app.state.gold += bonus;
  app.audio.playCoin();
  app.spawnParticles(x, y, 10, ['#FBBF24', '#FEF08A', '#FFFBEB'], 110);
  app.spawnFloatText(x, y - 10, `+${bonus}G`, '#FEF08A', 1.0);
  app.markDirty();
}

// ============================================================================
// 1. LIVE REALM MAP RENDERER (Diorama + Non-Overlapping Bubbles + City Pins)
// ============================================================================

interface PlacedBubble {
  id: string;
  kind: 'gold' | 'science' | 'pop' | 'crisis' | 'opportunity';
  label: string;
  cx: number;
  cy: number;
  w: number;
  h: number;
  bobOffset: number;
  pulseScale: number;
  onTap: () => void;
}

function drawExtraSkyPillars(
  ctx: CanvasRenderingContext2D,
  app: NativeAppContext,
  tf: DioramaViewportTransform
): void {
  // When `state.mapPulseTimer > 0`, renderDioramaTerritory already renders the primary 2s Golden Sky-Pillar!
  // Here we render any additional `app.fx.skyPillars` not covered by `state.mapPulseTimer`.
  if (app.fx.skyPillars.length === 0 || app.state.mapPulseTimer > 0) return;
  const timeSec = app.fx.timeSec;

  for (const pillar of app.fx.skyPillars) {
    const prog = Math.max(0, Math.min(1, pillar.elapsed / Math.max(0.1, pillar.duration || 2.0)));
    // Crisp 2.0s envelope: fast 0–0.2s ease-in, radiant 0.2–1.4s peak, clean 1.4–2.0s fade-out
    const fadeIn = prog < 0.10 ? prog / 0.10 : 1;
    const fadeOut = prog > 0.70 ? Math.max(0, (1 - prog) / 0.30) : 1;
    const alpha = fadeIn * fadeOut;
    if (alpha <= 0.01) continue;

    const dPos = getDioramaSettlementPos(
      pillar.settlement,
      app.mapCamera.panX,
      app.mapCamera.panY,
      app.mapCamera.zoom
    );
    const p = dioramaToScreen(dPos.x, dPos.y, tf);

    ctx.save();
    const beamW = 36 + Math.sin(timeSec * 8) * 5;
    const beamG = ctx.createLinearGradient(p.x - beamW, 0, p.x + beamW, 0);
    beamG.addColorStop(0, 'rgba(251, 191, 36, 0)');
    beamG.addColorStop(0.3, `rgba(251, 191, 36, ${(0.28 * alpha).toFixed(3)})`);
    beamG.addColorStop(0.5, `rgba(255, 253, 224, ${(0.72 * alpha).toFixed(3)})`);
    beamG.addColorStop(0.7, `rgba(251, 191, 36, ${(0.28 * alpha).toFixed(3)})`);
    beamG.addColorStop(1, 'rgba(251, 191, 36, 0)');
    ctx.fillStyle = beamG;
    ctx.fillRect(p.x - beamW, 0, beamW * 2, p.y + 10);

    for (let ring = 0; ring < 2; ring++) {
      const rp = (prog * 2.1 + ring * 0.45) % 1;
      const ra = (1 - rp) * alpha;
      const rx = 20 + rp * 86;
      const ry = rx * 0.6;
      ctx.strokeStyle =
        ring === 0
          ? `rgba(254, 240, 138, ${(ra * 0.92).toFixed(3)})`
          : `rgba(56, 189, 248, ${(ra * 0.8).toFixed(3)})`;
      ctx.lineWidth = 3 * (1 - rp) + 1;
      ctx.beginPath();
      ctx.ellipse(p.x, p.y + 3, rx, ry, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    if (pillar.label) {
      const txt = `✦ ${pillar.label} ✦`;
      ctx.font = fontSpec(900, 12);
      const tw = Math.max(120, Math.ceil(ctx.measureText(txt).width) + 26);
      const bx = Math.max(tw * 0.5 + 12, Math.min(app.viewport.width - tw * 0.5 - 12, p.x));
      const by = Math.max(app.safe.topInset + 96, p.y - 68 - Math.sin(prog * Math.PI) * 8);
      ctx.globalAlpha = alpha;
      drawGlassPill(ctx, bx - tw * 0.5, by - 14, tw, 28, {
        bg: 'rgba(22, 18, 12, 0.92)',
        borderColor: '#FBBF24',
        borderWidth: 1.8,
        radius: 14,
      });
      ctx.fillStyle = '#FEF08A';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(txt, bx, by + 0.5);
    }
    ctx.restore();
  }
}

interface ImperialPanelOpts {
  radius?: number;
  bgTop?: string;
  bgBottom?: string;
  borderColor?: string;
  borderWidth?: number;
  topAccentColor?: string;
  ornate?: boolean;
  shadowBlur?: number;
}

/**
 * Handcrafted Octopath HD-2D × Civ V Obsidian-and-Antique-Gold panel primitive:
 * warm obsidian-espresso gradient, subtle top ivory specular bevel, dark outer ink rim,
 * burnished gold inner trim, and optional gilded diamond corner studs.
 */
function drawImperialPanel(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  opts: ImperialPanelOpts = {}
): void {
  const r = opts.radius ?? 9;
  const bgTop = opts.bgTop ?? 'rgba(30, 23, 17, 0.90)';
  const bgBottom = opts.bgBottom ?? 'rgba(15, 11, 8, 0.93)';
  const borderColor = opts.borderColor ?? 'rgba(209, 163, 74, 0.72)';
  const borderWidth = opts.borderWidth ?? 1.1;

  ctx.save();
  if ((opts.shadowBlur ?? 8) > 0) {
    ctx.shadowColor = 'rgba(0, 0, 0, 0.42)';
    ctx.shadowBlur = opts.shadowBlur ?? 8;
    ctx.shadowOffsetY = 2;
  }

  const grad = ctx.createLinearGradient(x, y, x, y + h);
  grad.addColorStop(0, bgTop);
  grad.addColorStop(1, bgBottom);
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fill();

  ctx.shadowColor = 'transparent';
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;

  // Inner top specular ivory highlight & optional resource color strip
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.clip();
  const topSpec = ctx.createLinearGradient(x, y, x, y + Math.min(10, h * 0.4));
  topSpec.addColorStop(0, 'rgba(255, 246, 214, 0.14)');
  topSpec.addColorStop(1, 'rgba(255, 246, 214, 0)');
  ctx.fillStyle = topSpec;
  ctx.fillRect(x, y, w, Math.min(10, h * 0.4));
  if (opts.topAccentColor) {
    ctx.fillStyle = opts.topAccentColor;
    ctx.fillRect(x + 8, y + 0.5, Math.max(8, w - 16), 2);
  }
  ctx.restore();

  // Outer carved bronze ink frame
  ctx.strokeStyle = 'rgba(10, 7, 4, 0.76)';
  ctx.lineWidth = 2.0;
  ctx.beginPath();
  ctx.roundRect(x + 0.5, y + 0.5, w - 1, h - 1, Math.max(0, r - 0.5));
  ctx.stroke();

  // Inner antique gold hairline bevel
  ctx.strokeStyle = borderColor;
  ctx.lineWidth = borderWidth;
  ctx.beginPath();
  ctx.roundRect(x + 1.1, y + 1.1, w - 2.2, h - 2.2, Math.max(0, r - 1.1));
  ctx.stroke();

  // Optional tiny antique-gold diamond corner studs
  if (opts.ornate && w >= 64 && h >= 22) {
    ctx.fillStyle = '#F5D07B';
    for (const [dx, dy] of [
      [x + 6, y + h * 0.5],
      [x + w - 6, y + h * 0.5],
    ]) {
      ctx.beginPath();
      ctx.moveTo(dx, dy - 2.4);
      ctx.lineTo(dx + 2.4, dy);
      ctx.lineTo(dx, dy + 2.4);
      ctx.lineTo(dx - 2.4, dy);
      ctx.closePath();
      ctx.fill();
    }
  }
  ctx.restore();
}

function drawHarvestBubblePill(ctx: CanvasRenderingContext2D, b: PlacedBubble): void {
  const bx = b.cx - b.w * 0.5;
  const by = b.cy + b.bobOffset - b.h * 0.5;
  const cy = b.cy + b.bobOffset;

  ctx.save();
  if (b.pulseScale !== 1) {
    ctx.translate(b.cx, cy);
    ctx.scale(b.pulseScale, b.pulseScale);
    ctx.translate(-b.cx, -cy);
  }

  let fill: string | CanvasGradient;
  let border = '#D99B26';
  let textColor = '#3B2308';
  let iconName: VectorIconName | null = 'coin';
  let iconColor = '#B45309';

  if (b.kind === 'pop') {
    const g = ctx.createLinearGradient(bx, by, bx, by + b.h);
    g.addColorStop(0, '#F6FFF8');
    g.addColorStop(1, '#DCFCE7');
    fill = g;
    border = '#16A34A';
    textColor = '#14532D';
    iconName = 'pop';
    iconColor = '#15803D';
  } else if (b.kind === 'science') {
    const g = ctx.createLinearGradient(bx, by, bx, by + b.h);
    g.addColorStop(0, '#F5FAFF');
    g.addColorStop(1, '#DBEAFE');
    fill = g;
    border = '#2563EB';
    textColor = '#1E3A8A';
    iconName = 'sci';
    iconColor = '#1D4ED8';
  } else if (b.kind === 'crisis') {
    const g = ctx.createLinearGradient(bx, by, bx, by + b.h);
    g.addColorStop(0, '#EF4444');
    g.addColorStop(1, '#B91C1C');
    fill = g;
    border = '#FEF08A';
    textColor = '#FFFFFF';
    iconName = 'warning';
    iconColor = '#FEF08A';
  } else if (b.kind === 'opportunity') {
    const g = ctx.createLinearGradient(bx, by, bx + b.w, by + b.h);
    g.addColorStop(0, '#F59E0B');
    g.addColorStop(1, '#B45309');
    fill = g;
    border = '#FEF9C3';
    textColor = '#FFFBEB';
    iconName = 'sparkle';
    iconColor = '#FEF9C3';
  } else {
    const g = ctx.createLinearGradient(bx, by, bx, by + b.h);
    g.addColorStop(0, '#FFFDF5');
    g.addColorStop(1, '#F6E6BC');
    fill = g;
    border = '#C98A22';
    textColor = '#451A03';
    iconName = 'coin';
    iconColor = '#B45309';
  }

  ctx.shadowColor = 'rgba(15, 10, 4, 0.42)';
  ctx.shadowBlur = 10;
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = 3;

  const r = b.h * 0.5;
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.roundRect(bx, by, b.w, b.h, r);
  ctx.fill();

  // Tiny downward pointer crest anchoring medallion to the city below
  ctx.beginPath();
  ctx.moveTo(b.cx - 4.5, by + b.h - 1.5);
  ctx.lineTo(b.cx, by + b.h + 4);
  ctx.lineTo(b.cx + 4.5, by + b.h - 1.5);
  ctx.closePath();
  ctx.fill();

  ctx.shadowColor = 'transparent';
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;

  // Outer bronze ink hairline + rich inner colored rim
  ctx.strokeStyle = 'rgba(28, 18, 8, 0.55)';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.roundRect(bx + 0.5, by + 0.5, b.w - 1, b.h - 1, Math.max(0, r - 0.5));
  ctx.stroke();

  ctx.strokeStyle = border;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.roundRect(bx + 1.2, by + 1.2, b.w - 2.4, b.h - 2.4, Math.max(0, r - 1.2));
  ctx.stroke();

  ctx.font = fontSpec(900, 10.4);
  const txtW = ctx.measureText(b.label).width;
  const iconSz = iconName ? 11 : 0;
  const gap = iconName ? 3.5 : 0;
  const contentW = iconSz + gap + txtW;
  const startX = b.cx - contentW * 0.5;
  if (iconName) {
    drawVectorIcon(ctx, iconName, startX + iconSz * 0.5, cy, iconSz, iconColor, 2.0);
  }
  ctx.fillStyle = textColor;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(b.label, startX + iconSz + gap, cy + 0.5);

  ctx.restore();
}

/**
 * Renders the 60fps Live 3D Miniature Continent Diorama, Sky-Pillars,
 * Settlement Nameplates, and Non-Overlapping Bobbing Harvest Bubbles.
 */
export function renderRealmWorld(ctx: CanvasRenderingContext2D, app: NativeAppContext): void {
  const layout = getRealmHudLayout(app);
  const tf = getDioramaViewportTransform(app);
  const s = app.state;
  const timeSec = app.fx.timeSec;
  const effSeasonPhase = getEffectiveSeasonPhase(app);

  // 1. Render live continental diorama (HD-2D pixel cities, dashed rings,
  //    walking citizens, volumetric clouds, river sparkles, 4 seasons, 2s sky-pillar!)
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, tf.mapW, tf.mapH);
  ctx.clip();

  ctx.save();
  ctx.translate(tf.ox, tf.oy);
  ctx.scale(tf.scale, tf.scale);
  renderDioramaTerritory(
    ctx,
    app.assets.get('continent_diorama'),
    app.assets.citySprites,
    s,
    timeSec,
    app.mapCamera.panX,
    app.mapCamera.panY,
    app.mapCamera.zoom,
    effSeasonPhase,
    app.assets.images
  );
  ctx.restore();

  // Extra Sky-Pillar beams triggered via `app.triggerSkyPillar(...)`
  drawExtraSkyPillars(ctx, app, tf);

  const isRealmInteractive =
    app.activeTab === 'realm' &&
    !app.packModal.open &&
    !app.activeModal &&
    !app.dossierCardId;

  // Base terrain tap hit region (tapping fields collects gold / double-tap toggles zoom)
  if (isRealmInteractive) {
    const capD = getDioramaSettlementPos('capital', app.mapCamera.panX, app.mapCamera.panY, app.mapCamera.zoom);
    const capS = dioramaToScreen(capD.x, capD.y, tf);
    app.hits.addHit('realm-map-terrain', 0, layout.row2.y + layout.row2.h, tf.mapW, layout.navBar.y - (layout.row2.y + layout.row2.h), () => {
      const tx = pendingTapX ?? capS.x + 28;
      const ty = pendingTapY ?? capS.y + 42;
      pendingTapX = null;
      pendingTapY = null;
      handleRealmTerrainTap(tx, ty, app);
    });
  }

  // 2. Settlement Nameplates, Interactive City Tap Areas & Off-Screen Edge Pointers
  if (app.activeTab === 'realm' && !app.packModal.open) {
    const minVisY = layout.row2.y + layout.row2.h + 34;
    const maxVisY = layout.questBar.y - 10;
    const techSet = new Set(s.unlockedTechIds);
    const edgeLeftYUsed: number[] = [];
    const edgeRightYUsed: number[] = [];

    for (const anchor of DIORAMA_ANCHORS) {
      const unlocked = s.settlementLevels[anchor.id] > 0;
      const isFrontierPreview =
        !unlocked &&
        ((anchor.id === 'fortress_north' && techSet.has('flint_spears')) ||
          (anchor.id === 'academy_hill' && techSet.has('stone_circle')));
      const dPos = getDioramaSettlementPos(
        anchor.id,
        app.mapCamera.panX,
        app.mapCamera.panY,
        app.mapCamera.zoom
      );
      const cityCenter = dioramaToScreen(dPos.x, dPos.y, tf);

      if (!unlocked) {
        if (
          isFrontierPreview &&
          cityCenter.x > 16 &&
          cityCenter.x < tf.mapW - 16 &&
          cityCenter.y > minVisY - 8 &&
          cityCenter.y < maxVisY + 8
        ) {
          const previewLabel =
            anchor.id === 'fortress_north'
              ? app.lang === 'zh'
                ? '北境木营哨所'
                : app.lang === 'es'
                ? 'Puesto Fronterizo'
                : 'Frontier Outpost'
              : app.lang === 'zh'
              ? '高地观星巨石'
              : app.lang === 'es'
              ? 'Megalitos Astrales'
              : 'Star Megaliths';
          const pinPos = dioramaToScreen(dPos.x, dPos.y + 38, tf);
          const pinCenterY = Math.max(minVisY + 11, Math.min(maxVisY - 11, pinPos.y + 8));
          ctx.save();
          ctx.font = fontSpec(800, 8.8);
          const pinW = Math.ceil(ctx.measureText(previewLabel).width) + 16;
          const pinH = 19;
          const pinX = Math.max(8, Math.min(tf.mapW - pinW - 8, pinPos.x - pinW * 0.5));
          const pinY = pinCenterY - pinH * 0.5;
          drawImperialPanel(ctx, pinX, pinY, pinW, pinH, {
            radius: 5,
            bgTop: 'rgba(32, 24, 16, 0.84)',
            bgBottom: 'rgba(18, 13, 9, 0.88)',
            borderColor: 'rgba(205, 161, 78, 0.52)',
            borderWidth: 0.9,
            shadowBlur: 6,
          });
          ctx.fillStyle = '#E6D6B8';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(previewLabel, pinX + pinW * 0.5, pinY + pinH * 0.5 + 0.4);
          ctx.restore();
        }

        if (
          isRealmInteractive &&
          cityCenter.x > 24 &&
          cityCenter.x < tf.mapW - 24 &&
          cityCenter.y > minVisY &&
          cityCenter.y < maxVisY
        ) {
          app.hits.addHit(
            `locked-city:${anchor.id}`,
            cityCenter.x - 36,
            cityCenter.y - 28,
            72,
            56,
            () => {
              app.audio.playClick();
              const meta = SETTLEMENT_META[anchor.id];
              const unlockHint =
                anchor.id === 'fortress_north' && techSet.has('flint_spears')
                  ? app.lang === 'zh'
                    ? '北境哨所 · 研发「北隘石关」晋升完整要塞'
                    : 'Frontier Outpost · Research Ironpass Fortress to found'
                  : anchor.id === 'academy_hill' && techSet.has('stone_circle')
                  ? app.lang === 'zh'
                    ? '观星巨石 · 研发「学城与光学」落成观星学城'
                    : 'Star Megaliths · Research Lyceum & Optics to found'
                  : `${app.t(meta.name)} · ${app.t(meta.desc)}`;
              app.showToast(unlockHint, 'rgba(251, 191, 36, 0.78)', 2.4);
            }
          );
        }
        continue;
      }

      const cityOnScreen =
        cityCenter.x >= 10 &&
        cityCenter.x <= tf.mapW - 10 &&
        cityCenter.y >= minVisY - 12 &&
        cityCenter.y <= maxVisY + 12;

      if (!cityOnScreen) {
        // Sleek off-screen edge compass pill so unlocked cities are NEVER lost when zoomed/panned!
        const meta = SETTLEMENT_META[anchor.id];
        const isLeft = cityCenter.x < tf.mapW * 0.5;
        const usedList = isLeft ? edgeLeftYUsed : edgeRightYUsed;
        let edgeY = Math.max(minVisY + 16, Math.min(maxVisY - 16, cityCenter.y));
        while (usedList.some((uy) => Math.abs(uy - edgeY) < 26)) {
          edgeY = Math.min(maxVisY - 16, edgeY + 26);
        }
        usedList.push(edgeY);
        const shortName = app.t(meta.name);
        const edgeTxt = isLeft ? `◀ ${shortName}` : `${shortName} ▶`;
        ctx.save();
        ctx.font = fontSpec(800, 8.8);
        const ew = Math.min(104, Math.ceil(ctx.measureText(edgeTxt).width) + 14);
        const eh = 21;
        const ex = isLeft ? 6 : tf.mapW - ew - 6;
        const ey = edgeY - eh * 0.5;
        drawImperialPanel(ctx, ex, ey, ew, eh, {
          radius: 10,
          bgTop: 'rgba(38, 26, 14, 0.92)',
          bgBottom: 'rgba(18, 12, 7, 0.94)',
          borderColor: 'rgba(245, 198, 92, 0.85)',
          borderWidth: 1.1,
          shadowBlur: 8,
        });
        ctx.fillStyle = '#FEF08A';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(truncateText(ctx, edgeTxt, ew - 10), ex + ew * 0.5, ey + eh * 0.5 + 0.4);
        ctx.restore();
        if (isRealmInteractive) {
          app.hits.addHit(`edge-city:${anchor.id}`, ex - 4, ey - 4, ew + 8, eh + 8, () => {
            app.audio.playClick();
            focusSettlementOnMap(app, anchor.id, meta.name);
          });
        }
        continue;
      }

      const pinPos = dioramaToScreen(dPos.x, dPos.y + 44, tf);
      const pinCenterY = Math.max(minVisY + 12, Math.min(maxVisY - 12, pinPos.y + 10));

      const hasWonder = WONDERS.some((w) => w.settlement === anchor.id && s.builtWonderIds.includes(w.id));
      const upLv = s.settlementUpgrades?.[anchor.id] ?? 1;
      const focusId = s.cityFocus?.[anchor.id] ?? 'balanced';
      const focusTag =
        focusId === 'balanced'
          ? ''
          : app.lang === 'zh'
          ? { growth: '粮', gold: '金', science: '科', culture: '文', military: '军' }[focusId]
          : { growth: 'GR', gold: 'GD', science: 'SC', culture: 'CL', military: 'ML' }[focusId];
      const focusColor =
        focusId === 'growth'
          ? '#4ADE80'
          : focusId === 'gold'
          ? '#FBBF24'
          : focusId === 'science'
          ? '#60A5FA'
          : focusId === 'culture'
          ? '#C084FC'
          : '#FB7185';
      const nameStr = `${hasWonder ? '★ ' : ''}${app.t(SETTLEMENT_META[anchor.id].name)}`;
      const lvStr = `Lv.${upLv}`;

      ctx.save();
      ctx.font = fontSpec(800, 9.6);
      const nameW = ctx.measureText(nameStr).width;
      ctx.font = fontSpec(900, 8.4);
      const lvW = ctx.measureText(lvStr).width + 9;
      const fTagW = focusTag ? ctx.measureText(focusTag).width + 8 : 0;
      const pinW = Math.ceil(nameW + lvW + (fTagW ? fTagW + 4 : 0) + 18);
      const pinH = 22;
      const pinX = Math.max(8, Math.min(tf.mapW - pinW - 8, pinPos.x - pinW * 0.5));
      const pinY = pinCenterY - pinH * 0.5;

      drawImperialPanel(ctx, pinX, pinY, pinW, pinH, {
        radius: 6,
        bgTop: 'rgba(34, 24, 15, 0.92)',
        bgBottom: 'rgba(17, 12, 8, 0.95)',
        borderColor: anchor.id === 'capital' ? 'rgba(245, 198, 92, 0.90)' : 'rgba(205, 161, 78, 0.72)',
        borderWidth: anchor.id === 'capital' ? 1.3 : 1.05,
        shadowBlur: 10,
      });

      let curX = pinX + 8;
      ctx.font = fontSpec(800, 9.6);
      ctx.fillStyle = '#FFF7E2';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(nameStr, curX, pinY + pinH * 0.5 + 0.5);
      curX += nameW + 5;

      // Burnished gold level crest badge
      ctx.fillStyle = 'rgba(217, 155, 38, 0.24)';
      ctx.beginPath();
      ctx.roundRect(curX, pinY + 4, lvW, pinH - 8, 4);
      ctx.fill();
      ctx.strokeStyle = 'rgba(245, 204, 102, 0.62)';
      ctx.lineWidth = 0.8;
      ctx.stroke();
      ctx.font = fontSpec(900, 8.2);
      ctx.fillStyle = '#FDE68A';
      ctx.textAlign = 'center';
      ctx.fillText(lvStr, curX + lvW * 0.5, pinY + pinH * 0.5 + 0.4);
      curX += lvW + 4;

      if (focusTag) {
        ctx.fillStyle = 'rgba(15, 11, 8, 0.72)';
        ctx.beginPath();
        ctx.roundRect(curX, pinY + 4, fTagW, pinH - 8, 4);
        ctx.fill();
        ctx.strokeStyle = focusColor;
        ctx.lineWidth = 0.9;
        ctx.stroke();
        ctx.fillStyle = focusColor;
        ctx.fillText(focusTag, curX + fTagW * 0.5, pinY + pinH * 0.5 + 0.4);
      }
      ctx.restore();

      if (isRealmInteractive) {
        const openSettlement = () => {
          app.audio.playClick();
          app.openModal({ kind: 'settlement', settlementId: anchor.id });
        };
        // Tap either the HD-2D city model or the nameplate pill (clamped strictly inside visible map area)
        const hitTop = Math.max(minVisY - 4, cityCenter.y - 44);
        const hitBot = Math.min(maxVisY + 4, cityCenter.y + 38);
        if (hitBot > hitTop + 8) {
          app.hits.addHit(
            `city-model:${anchor.id}`,
            Math.max(0, cityCenter.x - 46),
            hitTop,
            92,
            hitBot - hitTop,
            openSettlement
          );
        }
        app.hits.addHit(`city-pin:${anchor.id}`, pinX - 4, pinY - 4, pinW + 8, pinH + 8, openSettlement);
      }
    }

    // 3. Collect & De-Overlap Bobbing Harvest Bubbles + Crisis/Opportunity Badge
    const placed: PlacedBubble[] = [];
    const perSettlementCount = new Map<SettlementId, number>();

    ctx.save();
    ctx.font = fontSpec(800, 10.8);

    for (let i = 0; i < s.bubbles.length; i++) {
      const b = s.bubbles[i];
      if (s.settlementLevels[b.settlement] <= 0) continue;
      const dPos = getDioramaSettlementPos(
        b.settlement,
        app.mapCamera.panX,
        app.mapCamera.panY,
        app.mapCamera.zoom
      );
      const cityPos = dioramaToScreen(dPos.x, dPos.y, tf);
      if (cityPos.x < 10 || cityPos.x > tf.mapW - 10 || cityPos.y < minVisY - 12 || cityPos.y > maxVisY + 12) {
        continue;
      }
      const basePos = dioramaToScreen(dPos.x, dPos.y - 54, tf);
      const idxOnCity = perSettlementCount.get(b.settlement) ?? 0;
      perSettlementCount.set(b.settlement, idxOnCity + 1);

      const label =
        b.kind === 'gold'
          ? `+${fmtCompact(b.amount)}G`
          : b.kind === 'science'
          ? `+${fmtCompact(b.amount)} SCI`
          : `+${fmtCompact(b.amount)} POP`;

      const bw = Math.max(76, Math.ceil(ctx.measureText(label).width) + 32);
      const bh = 25;

      // Fan multiple bubbles on the same settlement cleanly so they NEVER overlap!
      const fanOffsetX = idxOnCity === 0 ? 0 : idxOnCity % 2 === 1 ? -46 : 46;
      const fanOffsetY = idxOnCity === 0 ? 0 : -Math.ceil(idxOnCity / 2) * 28;
      const cx = Math.max(bw * 0.5 + 8, Math.min(tf.mapW - bw * 0.5 - 8, basePos.x + fanOffsetX));
      const cy = Math.max(minVisY + 14, Math.min(maxVisY - 16, basePos.y + fanOffsetY));
      const bobOffset = Math.sin(timeSec * 3.4 + i * 1.15) * 3.2;

      placed.push({
        id: `bubble:${b.id}`,
        kind: b.kind,
        label,
        cx,
        cy,
        w: bw,
        h: bh,
        bobOffset,
        pulseScale: 1,
        onTap: () => {
          const res = app.engine.collectBubble(b.id);
          if (res) {
            app.audio.playCoin();
            const col =
              res.kind === 'gold' ? '#FBBF24' : res.kind === 'science' ? '#3B82F6' : '#22C55E';
            const popTxt =
              res.kind === 'gold'
                ? `+${fmtCompact(res.amount)}G`
                : res.kind === 'science'
                ? `+${fmtCompact(res.amount)} SCI`
                : `+${fmtCompact(res.amount)} POP`;
            app.spawnParticles(cx, cy, 14, [col, '#FEF08A', '#FFFFFF'], 135);
            app.spawnFloatText(cx, cy - 10, popTxt, col, 1.08);
            app.saveNow(false);
            app.markDirty();
          }
        },
      });
    }

    if (s.activeCrisis) {
      const targetSt =
        s.settlementLevels[s.activeCrisis.settlement] > 0 ? s.activeCrisis.settlement : 'capital';
      const dPos = getDioramaSettlementPos(
        targetSt,
        app.mapCamera.panX,
        app.mapCamera.panY,
        app.mapCamera.zoom
      );
      const basePos = dioramaToScreen(dPos.x, dPos.y - 88, tf);
      const isGood =
        s.activeCrisis.type === 'opportunity' ||
        s.activeCrisis.type === 'discovery' ||
        s.activeCrisis.type === 'festival';
      const label = truncateText(
        ctx,
        `${isGood ? '✦' : '!'} ${app.t(s.activeCrisis.title)}`,
        tf.mapW - 44
      );
      const bw = Math.max(88, Math.ceil(ctx.measureText(label).width) + 22);
      const bh = 26;
      const cx = Math.max(bw * 0.5 + 8, Math.min(tf.mapW - bw * 0.5 - 8, basePos.x));
      const cy = Math.max(minVisY + 14, Math.min(maxVisY - 16, basePos.y));

      placed.push({
        id: 'bubble:crisis',
        kind: isGood ? 'opportunity' : 'crisis',
        label,
        cx,
        cy,
        w: bw,
        h: bh,
        bobOffset: Math.sin(timeSec * 5.2) * 2.5,
        pulseScale: 1 + Math.sin(timeSec * 6.5) * 0.04,
        onTap: () => {
          app.audio.playClick();
          app.openModal({ kind: 'crisis' });
        },
      });
    }
    ctx.restore();

    // Pairwise 2D AABB repulsion pass: guarantees zero bubble overlap even across nearby cities!
    const padGap = 6;
    for (let pass = 0; pass < 3; pass++) {
      for (let i = 0; i < placed.length; i++) {
        for (let j = i + 1; j < placed.length; j++) {
          const a = placed[i];
          const b = placed[j];
          const overlapX = (a.w + b.w) * 0.5 + padGap - Math.abs(a.cx - b.cx);
          const overlapY = (a.h + b.h) * 0.5 + padGap - Math.abs(a.cy - b.cy);
          if (overlapX > 0 && overlapY > 0) {
            // Separate vertically first so bubbles stack cleanly above roofs
            const pushY = overlapY * 0.5 + 1;
            if (b.cy <= a.cy) {
              b.cy = Math.max(minVisY + 14, b.cy - pushY * 1.4);
              a.cy = Math.min(maxVisY - 16, a.cy + pushY * 0.6);
            } else {
              a.cy = Math.max(minVisY + 14, a.cy - pushY * 1.4);
              b.cy = Math.min(maxVisY - 16, b.cy + pushY * 0.6);
            }
          }
        }
      }
    }

    for (const b of placed) {
      drawHarvestBubblePill(ctx, b);
      if (isRealmInteractive) {
        app.hits.addHit(
          b.id,
          b.cx - b.w * 0.5 - 4,
          b.cy + b.bobOffset - b.h * 0.5 - 4,
          b.w + 8,
          b.h + 8,
          b.onTap
        );
      }
    }
  }

  ctx.restore();
}

// ============================================================================
// 2. TOP HUD (Row 1 + Row 2) + SHARED PERK HELPERS + BOTTOM DOCK
// ============================================================================

let pendingTitlePacks = 0;
let pendingTitleGold = 0;

/** Queues packs & gold earned on Title Screen (before a realm save exists) for the first realm launch. */
export function queuePendingTitleRewards(packs: number, gold: number): void {
  if (packs > 0) pendingTitlePacks += packs;
  if (gold > 0) pendingTitleGold += gold;
}

/** Credits packs & gold earned on Title Screen (before a realm save exists) into a freshly started realm. */
export function consumePendingTitleRewards(app: NativeAppContext): void {
  if (pendingTitlePacks <= 0 && pendingTitleGold <= 0) return;
  app.state.packsAvailable += pendingTitlePacks;
  app.state.gold += pendingTitleGold;
  pendingTitlePacks = 0;
  pendingTitleGold = 0;
}

const SEASON_TINT: Record<SeasonKey, string> = {
  spring: '#F9A8D4',
  summer: '#FDE047',
  autumn: '#FB923C',
  winter: '#BAE6FD',
};

function lerpCounter(cur: number, target: number): number {
  const diff = target - cur;
  if (Math.abs(diff) < 1.2) return target;
  return cur + diff * 0.35;
}

/** True while Top HUD resource counters are still mid-tween toward target values. */
export function isHudCounterTweening(app: NativeAppContext): boolean {
  if (!hudCounters.initialized) return true;
  const s = app.state;
  const liveArmy = app.engine.getArmyPower();
  return (
    Math.abs(hudCounters.pop - s.population) >= 1.2 ||
    Math.abs(hudCounters.gold - s.gold) >= 1.2 ||
    Math.abs(hudCounters.sci - s.science) >= 1.2 ||
    Math.abs(hudCounters.army - liveArmy) >= 1.2
  );
}

/**
 * Shared direct action for the top-level Desktop Shortcut perk (called from Title Screen,
 * Daily Perk Spotlight Guide, and Settings so all entry points stay 100% synced).
 */
export function triggerDesktopPerkAction(
  app: NativeAppContext,
  onFeedback?: (msg: string) => void
): void {
  const set = app.settings;
  const alreadyClaimed = Boolean(set.desktopAdded || set.desktopClaimed);
  if (!set.desktopClicked) {
    set.desktopClicked = true;
    app.persistSettings();
    app.markDirty();
  }
  if (alreadyClaimed) {
    const msg = app.tr('tt.desktop_done');
    app.showToast(msg, 'rgba(74, 222, 128, 0.88)');
    onFeedback?.(msg);
    return;
  }
  void addDesktopShortcut(false).then((res) => {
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
      const msg = app.tr('tt.desktop_claimed_toast');
      app.showToast(msg, 'rgba(251, 191, 36, 0.94)');
      app.spawnParticles(
        app.viewport.width * 0.5,
        app.viewport.height * 0.34,
        24,
        ['#fde047', '#f59e0b', '#ffffff'],
        165
      );
      app.spawnFloatText(app.viewport.width * 0.5, app.viewport.height * 0.32, '+2P · +250G', '#fde047', 1.15);
      if (app.screenMode === 'title' && !app.activeModal) {
        app.openModal({
          kind: 'ad_result',
          status: 'success',
          placement: 'extra_packs',
          title: app.tr('perk_guide.desktop_title'),
          subtitle: msg,
          rewardBadges: [app.tr('perk.desktop_badge', { packs: 2 }), '+250G'],
        });
      }
      onFeedback?.(msg);
    } else {
      const msg = res.cancelled ? app.tr('tt.desktop_cancel') : app.tr('tt.desktop_unsupported');
      app.showToast(msg, 'rgba(251, 191, 36, 0.85)');
      onFeedback?.(msg);
    }
    app.markDirty();
  });
}

/**
 * Shared reward granter for the Daily Sidebar Revisit bonus (works identically on Title Screen,
 * with or without an existing save, and In-Game).
 */
export function grantSidebarPerkReward(
  app: NativeAppContext,
  onFeedback?: (msg: string) => void
): boolean {
  const set = app.settings;
  const today = getLocalDateKey();
  if (set.sidebarClaimedDate === today || set.sidebarRewardedDate === today) {
    const msg = app.tr('tt.sidebar_done');
    app.showToast(msg, 'rgba(74, 222, 128, 0.88)');
    onFeedback?.(msg);
    return false;
  }

  set.sidebarClaimedDate = today;
  set.sidebarRewardedDate = today;
  set.sidebarClicked = true;
  app.persistSettings();

  let grantedGold = 250;
  if (app.screenMode === 'game') {
    const res = app.engine.claimSidebarReward();
    grantedGold = res.gold;
    app.saveNow(false);
  } else if (app.savedEnvelope?.state) {
    const savedAge = AGES[Math.min(AGES.length - 1, app.savedEnvelope.state.ageIndex)] ?? AGES[0];
    grantedGold = Math.round(250 * savedAge.popMultiplier);
    app.savedEnvelope.state.packsAvailable += 2;
    app.savedEnvelope.state.gold += grantedGold;
    const updated = saveGameState(app.savedEnvelope.state);
    if (updated) app.savedEnvelope = updated;
  } else {
    queuePendingTitleRewards(2, 250);
  }

  reportSidebarMissionGranted();
  app.audio.playQuestClaim();
  const msg = app.tr('tt.sidebar_claimed_toast');
  app.showToast(msg, 'rgba(74, 222, 128, 0.94)');
  app.spawnParticles(
    app.viewport.width * 0.5,
    app.viewport.height * 0.34,
    24,
    ['#4ade80', '#38bdf8', '#fde047'],
    165
  );
  app.spawnFloatText(
    app.viewport.width * 0.5,
    app.viewport.height * 0.32,
    `+2P · +${fmtCompact(grantedGold)}G`,
    '#86efac',
    1.15
  );
  if (app.activeModal?.kind === 'ttRetention' && app.activeModal.retentionKind === 'sidebar') {
    app.closeModal();
  }
  if (app.screenMode === 'title' && !app.activeModal) {
    app.openModal({
      kind: 'ad_result',
      status: 'success',
      placement: 'extra_packs',
      title: app.tr('perk_guide.sidebar_title'),
      subtitle: msg,
      rewardBadges: [app.tr('perk.sidebar_badge', { packs: 2 }), `+${fmtCompact(grantedGold)}G`],
    });
  }
  onFeedback?.(msg);
  app.markDirty();
  return true;
}

/**
 * Shared action for the top-level Sidebar Revisit perk (called from Title Screen,
 * Daily Perk Spotlight Guide, and Settings so all entry points stay 100% synced).
 * Always opens the guided Sidebar Revisit bottom sheet before navigating out of the game,
 * unless the player has already returned from the Sidebar and can claim immediately.
 */
export function triggerSidebarPerkAction(
  app: NativeAppContext,
  onFeedback?: (msg: string) => void
): void {
  const set = app.settings;
  const today = getLocalDateKey();
  const sideClaimed = set.sidebarClaimedDate === today || set.sidebarRewardedDate === today;
  const sideReady = !sideClaimed && hasReturnedFromSidebar();

  if (sideReady) {
    grantSidebarPerkReward(app, onFeedback);
    return;
  }

  app.openModal({
    kind: 'ttRetention',
    retentionKind: 'sidebar',
  });
  app.markDirty();
}

export interface TopLevelPerkBtnOpts {
  rect: Rect;
  icon: VectorIconName;
  label: string;
  badgeText?: string;
  theme: 'desktop' | 'sidebar' | 'sidebar_ready' | 'daily' | 'done';
  showRedDot: boolean;
  timeSec: number;
}

/**
 * Renders a prominent, top-level standalone perk button on the Title / Landing Screen
 * with glossy gradient fill, breathing rim shimmer, vector icon, reward pill badge,
 * and red notification dot when unclaimed. Zero clipping across EN / ZH / ES at 390px!
 */
export function drawTopLevelPerkButton(ctx: CanvasRenderingContext2D, opts: TopLevelPerkBtnOpts): void {
  const { rect, icon, label, badgeText, theme, showRedDot, timeSec } = opts;
  const { x, y, w, h } = rect;
  const r = 11;
  const pulse = (Math.sin(timeSec * 4.2) + 1) * 0.5; // 0..1

  ctx.save();

  if (theme === 'done') {
    drawGlassPill(ctx, x, y, w, h, {
      bg: 'rgba(15, 25, 38, 0.80)',
      borderColor: 'rgba(134, 239, 172, 0.42)',
      borderWidth: 1,
      radius: r,
      shadowColor: 'rgba(0, 0, 0, 0.24)',
      shadowBlur: 6,
    });

    const iconSz = 11;
    ctx.font = fontSpec(800, 9.8);
    const maxTxtW = w - 26;
    const txt = truncateText(ctx, label, maxTxtW);
    const tw = ctx.measureText(txt).width;
    const totalW = iconSz + 4 + tw;
    const sx = x + (w - totalW) * 0.5;
    drawVectorIcon(ctx, 'check', sx + iconSz * 0.5, y + h * 0.5, iconSz, '#4ADE80', 2.4);
    ctx.fillStyle = '#D1FAE5';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(txt, sx + iconSz + 4, y + h * 0.5 + 0.5);
    ctx.restore();
    return;
  }

  let gradStops: [string, string, string];
  let rimColor: string;
  let glowColor: string;
  let iconColor: string;
  let labelColor: string;
  let badgeBg: string;
  let badgeFg: string;

  if (theme === 'desktop') {
    gradStops = ['#F59E0B', '#D97706', '#B45309'];
    rimColor = '#FEF08A';
    glowColor = `rgba(251, 191, 36, ${(0.34 + pulse * 0.22).toFixed(2)})`;
    iconColor = '#FFFBEB';
    labelColor = '#FFFFFF';
    badgeBg = '#FEF08A';
    badgeFg = '#78350F';
  } else if (theme === 'sidebar') {
    gradStops = ['#2563EB', '#4338CA', '#3730A3'];
    rimColor = '#BAE6FD';
    glowColor = `rgba(96, 165, 250, ${(0.32 + pulse * 0.22).toFixed(2)})`;
    iconColor = '#E0F2FE';
    labelColor = '#FFFFFF';
    badgeBg = '#FEF08A';
    badgeFg = '#1E1B4B';
  } else if (theme === 'sidebar_ready') {
    gradStops = ['#10B981', '#0D9488', '#1D4ED8'];
    rimColor = '#FEF08A';
    glowColor = `rgba(52, 211, 153, ${(0.42 + pulse * 0.24).toFixed(2)})`;
    iconColor = '#ECFDF5';
    labelColor = '#FFFFFF';
    badgeBg = '#FEF08A';
    badgeFg = '#064E3B';
  } else {
    // 'daily' — glowing emerald-gold celebratory pill
    gradStops = ['#10B981', '#059669', '#047857'];
    rimColor = '#FDE047';
    glowColor = `rgba(250, 204, 21, ${(0.38 + pulse * 0.28).toFixed(2)})`;
    iconColor = '#FEF08A';
    labelColor = '#FFFBEB';
    badgeBg = '#FEF08A';
    badgeFg = '#064E3B';
  }

  // Glossy gradient body + subtle breathing glow shadow
  const grad = ctx.createLinearGradient(x, y, x + w * 0.35, y + h);
  grad.addColorStop(0, gradStops[0]);
  grad.addColorStop(0.55, gradStops[1]);
  grad.addColorStop(1, gradStops[2]);

  ctx.shadowColor = glowColor;
  ctx.shadowBlur = 10 + pulse * 5;
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = 2;
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fill();

  ctx.shadowColor = 'transparent';
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;

  // Clipped top glossy sheen + bottom 3D tactile bevel
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.clip();
  const sheen = ctx.createLinearGradient(x, y, x, y + h * 0.52);
  sheen.addColorStop(0, 'rgba(255, 255, 255, 0.30)');
  sheen.addColorStop(1, 'rgba(255, 255, 255, 0.02)');
  ctx.fillStyle = sheen;
  ctx.fillRect(x, y, w, h * 0.52);

  ctx.fillStyle = 'rgba(0, 0, 0, 0.16)';
  ctx.fillRect(x, y + h - 2.5, w, 2.5);
  ctx.restore();

  // Crisp breathing gold/sky rim border
  ctx.strokeStyle = rimColor;
  ctx.lineWidth = theme === 'daily' ? 1.6 : 1.35;
  ctx.beginPath();
  ctx.roundRect(x + 0.75, y + 0.75, w - 1.5, h - 1.5, Math.max(0, r - 0.75));
  ctx.stroke();

  const cy = y + h * 0.5;
  const iconSz = 12;

  if (badgeText) {
    // Icon + Label + Right-aligned bright reward chip (`+2P` / `+2包`)
    ctx.font = fontSpec(900, 8.8);
    const bTextW = Math.ceil(ctx.measureText(badgeText).width);
    const badgeW = Math.max(26, bTextW + 9);
    const badgeH = 16;
    const badgeX = x + w - 5 - badgeW;
    const badgeY = cy - badgeH * 0.5;

    ctx.fillStyle = badgeBg;
    ctx.beginPath();
    ctx.roundRect(badgeX, badgeY, badgeW, badgeH, badgeH * 0.5);
    ctx.fill();

    ctx.fillStyle = badgeFg;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(badgeText, badgeX + badgeW * 0.5, cy + 0.4);

    const leftPad = 6.5;
    const iconCx = x + leftPad + iconSz * 0.5;
    drawVectorIcon(ctx, icon, iconCx, cy, iconSz, iconColor, 2.1);

    const textX = x + leftPad + iconSz + 3.5;
    const maxLabelW = Math.max(28, badgeX - textX - 3.5);
    ctx.font = fontSpec(900, 9.8);
    ctx.fillStyle = labelColor;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(truncateText(ctx, label, maxLabelW), textX, cy + 0.5);
  } else {
    // Centered Icon + Label (used for `Daily Packs` / `每日领卡包`)
    ctx.font = fontSpec(900, 10);
    const maxLabelW = w - 16 - iconSz - 4;
    const txt = truncateText(ctx, label, maxLabelW);
    const tw = ctx.measureText(txt).width;
    const totalW = iconSz + 4.5 + tw;
    const sx = x + (w - totalW) * 0.5;
    drawVectorIcon(ctx, icon, sx + iconSz * 0.5, cy, iconSz, iconColor, 2.1);
    ctx.fillStyle = labelColor;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(txt, sx + iconSz + 4.5, cy + 0.5);
  }

  // Crisp top-right red notification dot when unclaimed
  if (showRedDot) {
    const dotX = x + w - 3;
    const dotY = y + 3;
    ctx.save();
    ctx.shadowColor = 'rgba(239, 68, 68, 0.72)';
    ctx.shadowBlur = 6 + pulse * 3;
    ctx.fillStyle = '#EF4444';
    ctx.beginPath();
    ctx.arc(dotX, dotY, 4.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.restore();
  }

  ctx.restore();
}

/**
 * Renders Top HUD (Row 1 left of TT capsule, Row 2 frosted resource strip — zero perk clutter!)
 * and Bottom Floating Dock (Quest Bar + Era & Policies corner pills).
 */
export function renderRealmHud(ctx: CanvasRenderingContext2D, app: NativeAppContext): void {
  const layout = getRealmHudLayout(app);
  const { width: w } = app.viewport;
  const s = app.state;
  const timeSec = app.fx.timeSec;
  const age = AGES[Math.min(AGES.length - 1, s.ageIndex)] ?? AGES[0];
  const rates = app.engine.getRates();
  const liveArmy = app.engine.getArmyPower();
  const cityCount = Object.values(s.settlementLevels).filter((v) => v > 0).length;
  const paused = !app.isWorldTimeFlowing();

  // Smooth resource counter tweening
  if (!hudCounters.initialized) {
    hudCounters.initialized = true;
    hudCounters.pop = s.population;
    hudCounters.gold = s.gold;
    hudCounters.sci = s.science;
    hudCounters.army = liveArmy;
  } else {
    hudCounters.pop = lerpCounter(hudCounters.pop, s.population);
    hudCounters.gold = lerpCounter(hudCounters.gold, s.gold);
    hudCounters.sci = lerpCounter(hudCounters.sci, s.science);
    hudCounters.army = lerpCounter(hudCounters.army, liveArmy);
  }

  // Subtle warm obsidian readability gradient behind HUD
  ctx.save();
  const scrimH = layout.row2.y + layout.row2.h + 34;
  const scrim = ctx.createLinearGradient(0, 0, 0, scrimH);
  scrim.addColorStop(0, 'rgba(16, 12, 8, 0.76)');
  scrim.addColorStop(0.65, 'rgba(16, 12, 8, 0.32)');
  scrim.addColorStop(1, 'rgba(16, 12, 8, 0)');
  ctx.fillStyle = scrim;
  ctx.fillRect(0, 0, w, scrimH);
  ctx.restore();

  // ── ROW 1: Left Era/Season Imperial Cartouche + Right Compact `⚙ SET` Cartouche ──
  const era = layout.eraChip;
  const curSeason = getDominantSeason(getEffectiveSeasonPhase(app));
  const seasonShort = app.tr(`season.${curSeason}`);
  const ageName = app.t(age.name);
  const cityYearText = `· ${app.tr('hud.city_year', { cities: cityCount, year: s.year })} ·`;

  ctx.save();
  ctx.font = fontSpec(700, 10.5);
  const ageNameW = ctx.measureText(ageName).width;
  ctx.font = fontSpec(600, 9.8);
  const metaW = ctx.measureText(cityYearText).width;
  const seasonTxtW = ctx.measureText(seasonShort).width;
  const pauseW = paused ? 20 : 0;
  const speedW = !paused && s.timeScale > 1 ? 22 : 0;
  const idealEraW = 10 + 7 + 5 + ageNameW + 4 + metaW + 4 + 12 + 3 + seasonTxtW + pauseW + speedW + 12;
  const actualEraW = Math.min(era.w, Math.max(126, Math.ceil(idealEraW)));

  drawImperialPanel(ctx, era.x, era.y, actualEraW, era.h, {
    radius: era.h * 0.5,
    borderColor: 'rgba(229, 184, 92, 0.76)',
    borderWidth: 1.15,
    shadowBlur: 8,
  });

  // Clip content cleanly inside Era pill
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(era.x + 2, era.y, actualEraW - 4, era.h, era.h * 0.5);
  ctx.clip();

  const cy = era.y + era.h * 0.5;
  let cx = era.x + 11;

  // Green pulsing live status dot (amber when paused)
  const dotColor = paused ? '#FBBF24' : '#22C55E';
  const dotGlow = paused ? 6 : 6 + Math.sin(timeSec * 4) * 2.5;
  ctx.save();
  ctx.fillStyle = dotColor;
  ctx.shadowColor = dotColor;
  ctx.shadowBlur = dotGlow;
  ctx.beginPath();
  ctx.arc(cx, cy, 3.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  cx += 8;

  // Era Name
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.font = fontSpec(700, 10.5);
  ctx.fillStyle = '#FFF9EB';
  const reserveRight = metaW + 4 + 12 + 3 + seasonTxtW + pauseW + speedW + 10;
  const maxNameW = Math.max(46, actualEraW - (cx - era.x) - reserveRight);
  const drawnName = truncateText(ctx, ageName, maxNameW);
  ctx.fillText(drawnName, cx, cy + 0.5);
  cx += ctx.measureText(drawnName).width + 4;

  // `· 1C · Y1 ·`
  ctx.font = fontSpec(600, 9.8);
  ctx.fillStyle = '#CBD5E1';
  ctx.fillText(cityYearText, cx, cy + 0.5);
  cx += metaW + 4;

  // Crisp monochrome vector season glyph (ZERO system emoji!) + `SPR`/`SUM`/`AUT`/`WIN`
  drawVectorIcon(ctx, curSeason, cx + 5.5, cy, 11, SEASON_TINT[curSeason], 1.8);
  cx += 13;
  ctx.fillStyle = '#E2E8F0';
  ctx.font = fontSpec(700, 9.8);
  ctx.fillText(seasonShort, cx, cy + 0.5);
  cx += seasonTxtW + 5;

  // Pause indicator (matching `web_09_tech.png`) or 2x speed tag
  if (paused) {
    const px = Math.min(era.x + actualEraW - 19, cx);
    ctx.fillStyle = 'rgba(251, 191, 36, 0.22)';
    ctx.beginPath();
    ctx.roundRect(px, cy - 7.5, 15, 15, 7.5);
    ctx.fill();
    ctx.fillStyle = '#FDE047';
    ctx.fillRect(px + 4.8, cy - 3.6, 2, 7.2);
    ctx.fillRect(px + 8.4, cy - 3.6, 2, 7.2);
  } else if (s.timeScale > 1) {
    const sx = Math.min(era.x + actualEraW - 22, cx);
    ctx.fillStyle = 'rgba(251, 191, 36, 0.22)';
    ctx.beginPath();
    ctx.roundRect(sx, cy - 7, 18, 14, 7);
    ctx.fill();
    ctx.fillStyle = '#FDE047';
    ctx.font = fontSpec(800, 8.5);
    ctx.textAlign = 'center';
    ctx.fillText(`${s.timeScale}×`, sx + 9, cy + 0.5);
  }
  ctx.restore();
  ctx.restore();

  // Right compact `⚙ SET` dark glass pill
  const setLabel = app.tr('hud.settings_short');
  ctx.save();
  ctx.font = fontSpec(800, 10);
  const setTextW = ctx.measureText(setLabel).width;
  const setPillW = Math.max(52, Math.ceil(setTextW) + 28);
  const setPillX = layout.row1.x + layout.row1.w - setPillW;
  const setPillY = layout.settingsBtn.y;
  const setPillH = layout.settingsBtn.h;

  drawImperialPanel(ctx, setPillX, setPillY, setPillW, setPillH, {
    radius: setPillH * 0.5,
    borderColor: 'rgba(214, 174, 96, 0.55)',
    borderWidth: 1.05,
    shadowBlur: 7,
  });

  const gearSz = 11;
  const innerContentW = gearSz + 4 + setTextW;
  const startX = setPillX + (setPillW - innerContentW) * 0.5;
  drawVectorIcon(ctx, 'gear', startX + gearSz * 0.5, setPillY + setPillH * 0.5, gearSz, '#F5DFA4', 2);
  ctx.fillStyle = '#FFF7E2';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(setLabel, startX + gearSz + 4, setPillY + setPillH * 0.5 + 0.5);
  ctx.restore();

  app.hits.addHit('hud-settings', setPillX - 4, setPillY - 4, setPillW + 8, setPillH + 8, () => {
    app.audio.playClick();
    app.openModal({ kind: 'settings', confirmResetArmed: false, feedbackMsg: '' });
  });

  // ── ROW 2: 4 Crafted Obsidian-and-Antique-Gold Resource Ledger Cards ──
  const resDefs: { label: string; value: string; color: string; icon: VectorIconName; accent: string }[] = [
    { label: app.tr('hud.pop'), value: fmtCompact(hudCounters.pop), color: '#4ADE80', icon: 'pop', accent: 'rgba(74, 222, 128, 0.72)' },
    {
      label: `${app.tr('hud.gold')} +${fmtCompact(rates.goldPerSec)}`,
      value: fmtCompact(hudCounters.gold),
      color: '#FCD34D',
      icon: 'coin',
      accent: 'rgba(251, 191, 36, 0.85)',
    },
    {
      label: `${app.tr('hud.sci')} +${fmtCompact(rates.sciPerSec)}`,
      value: fmtCompact(hudCounters.sci),
      color: '#7DD3FC',
      icon: 'sci',
      accent: 'rgba(96, 165, 250, 0.78)',
    },
    { label: app.tr('hud.army'), value: fmtCompact(hudCounters.army), color: '#FDA4AF', icon: 'army', accent: 'rgba(251, 113, 133, 0.78)' },
  ];

  for (let i = 0; i < 4; i++) {
    const r = layout.resCards[i];
    const def = resDefs[i];
    drawImperialPanel(ctx, r.x, r.y, r.w, r.h, {
      radius: 9,
      borderColor: 'rgba(209, 163, 74, 0.56)',
      borderWidth: 1.05,
      topAccentColor: def.accent,
      shadowBlur: 7,
    });
    ctx.save();
    ctx.font = fontSpec(700, 8.3);
    const iconSz = 9.5;
    const maxLblW = Math.max(24, r.w - iconSz - 12);
    const lblStr = truncateText(ctx, def.label, maxLblW);
    const lblW = ctx.measureText(lblStr).width;
    const rowTopW = iconSz + 3 + lblW;
    const topStartX = r.x + (r.w - rowTopW) * 0.5;
    drawVectorIcon(ctx, def.icon, topStartX + iconSz * 0.5, r.y + 12, iconSz, def.color, 1.9);

    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#D8CCB8';
    ctx.fillText(lblStr, topStartX + iconSz + 3, r.y + 12.2);

    ctx.textAlign = 'center';
    ctx.font = fontSpec(900, 12.6);
    ctx.fillStyle = def.color;
    ctx.fillText(def.value, r.x + r.w * 0.5, r.y + 27);
    ctx.restore();
  }

  // ── ROW 3 (REALM-ONLY): Imperial Civ V Ribbon (Culture · Happiness/Golden Age · Victories) ──
  if (app.activeTab === 'realm' && !app.packModal.open) {
    const civY = layout.row2.y + layout.row2.h + 5;
    const civH = 22;
    const gap = 5;
    const happy = app.engine.getHappinessBreakdown();
    const nextPolCost = app.engine.getNextCivPolicyCost();
    const polReady = s.culture >= nextPolCost;
    const gaPct = Math.min(99, Math.round((s.goldenAgeProgress / Math.max(1, s.goldenAgeTarget)) * 100));

    const totalW = w - 16;
    const winW = 62;
    const remW = totalW - winW - gap * 2;
    const culW = Math.round(remW * 0.52);
    const hapW = remW - culW;

    const culX = 8;
    const hapX = culX + culW + gap;
    const winX = hapX + hapW + gap;

    // Pill 1: Culture & Policy Ready Indicator
    const pulse = (Math.sin(timeSec * 5) + 1) * 0.5;
    drawImperialPanel(ctx, culX, civY, culW, civH, {
      radius: 11,
      bgTop: polReady ? 'rgba(84, 30, 128, 0.94)' : 'rgba(30, 22, 18, 0.88)',
      bgBottom: polReady ? 'rgba(46, 15, 76, 0.96)' : 'rgba(16, 11, 9, 0.92)',
      borderColor: polReady ? `rgba(253, 224, 71, ${(0.68 + pulse * 0.32).toFixed(2)})` : 'rgba(192, 132, 252, 0.52)',
      borderWidth: polReady ? 1.35 : 1,
      shadowBlur: 6,
    });
    const culTxt =
      app.lang === 'zh'
        ? `文化 ${fmtCompact(s.culture)} +${rates.culturePerSec}${polReady ? ' · 可采纳' : ''}`
        : `CUL ${fmtCompact(s.culture)} +${rates.culturePerSec}${polReady ? ' !' : ''}`;
    ctx.save();
    ctx.font = fontSpec(800, 9.0);
    const culIconSz = 9.5;
    const culDrawn = truncateText(ctx, culTxt, culW - 22);
    const culTotalW = culIconSz + 3.5 + ctx.measureText(culDrawn).width;
    const culSx = culX + (culW - culTotalW) * 0.5;
    drawVectorIcon(ctx, 'sparkle', culSx + culIconSz * 0.5, civY + civH * 0.5, culIconSz, polReady ? '#FEF08A' : '#D8B4FE', 1.8);
    ctx.fillStyle = polReady ? '#FEF08A' : '#F3E8FF';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(culDrawn, culSx + culIconSz + 3.5, civY + civH * 0.5 + 0.5);
    ctx.restore();

    app.hits.addHit('hud-civ-culture', culX, civY - 2, culW, civH + 4, () => {
      app.audio.playClick();
      app.openModal({ kind: 'policy', subTab: 'trees' });
    });

    // Pill 2: Empire Happiness + Golden Age Gauge
    const isGa = s.goldenAgeSec > 0;
    const hapCol = isGa
      ? '#FEF08A'
      : happy.mood === 'jubilant'
      ? '#86EFAC'
      : happy.mood === 'content'
      ? '#BAE6FD'
      : '#FCA5A5';
    drawImperialPanel(ctx, hapX, civY, hapW, civH, {
      radius: 11,
      bgTop: isGa ? 'rgba(148, 72, 14, 0.94)' : 'rgba(30, 23, 16, 0.88)',
      bgBottom: isGa ? 'rgba(84, 38, 8, 0.96)' : 'rgba(16, 12, 8, 0.92)',
      borderColor: isGa ? '#FDE047' : happy.mood === 'unhappy' ? 'rgba(248, 113, 113, 0.72)' : 'rgba(209, 163, 74, 0.52)',
      borderWidth: isGa ? 1.3 : 1,
      shadowBlur: 6,
    });
    const hapTxt = isGa
      ? app.lang === 'zh'
        ? `黄金时代 ${Math.ceil(s.goldenAgeSec)}s`
        : `GOLDEN ${Math.ceil(s.goldenAgeSec)}s`
      : app.lang === 'zh'
      ? `满意 ${happy.total >= 0 ? `+${happy.total}` : happy.total} · 盛世 ${gaPct}%`
      : `HAP ${happy.total >= 0 ? `+${happy.total}` : happy.total} · GA ${gaPct}%`;
    ctx.save();
    ctx.font = fontSpec(800, 9.0);
    const hapIconSz = 9.5;
    const hapDrawn = truncateText(ctx, hapTxt, hapW - 22);
    const hapTotalW = hapIconSz + 3.5 + ctx.measureText(hapDrawn).width;
    const hapSx = hapX + (hapW - hapTotalW) * 0.5;
    drawVectorIcon(ctx, 'star', hapSx + hapIconSz * 0.5, civY + civH * 0.5, hapIconSz, isGa ? '#FDE047' : hapCol, 1.8);
    ctx.fillStyle = hapCol;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(hapDrawn, hapSx + hapIconSz + 3.5, civY + civH * 0.5 + 0.5);
    ctx.restore();

    app.hits.addHit('hud-civ-happiness', hapX, civY - 2, hapW, civH + 4, () => {
      app.audio.playClick();
      app.openModal({ kind: 'settlement', settlementId: 'capital' });
    });

    // Pill 3: Victory Tracks Crown Button
    const wonCount = s.victoryClaimedIds?.length ?? 0;
    drawImperialPanel(ctx, winX, civY, winW, civH, {
      radius: 11,
      bgTop: wonCount > 0 ? 'rgba(130, 62, 16, 0.92)' : 'rgba(30, 23, 16, 0.88)',
      bgBottom: wonCount > 0 ? 'rgba(72, 32, 8, 0.95)' : 'rgba(16, 12, 8, 0.92)',
      borderColor: 'rgba(245, 198, 92, 0.72)',
      borderWidth: 1.1,
      shadowBlur: 6,
    });
    const winTxt = `${wonCount}/4`;
    ctx.save();
    ctx.font = fontSpec(900, 9.3);
    const winIconSz = 10.5;
    const winTotalW = winIconSz + 4 + ctx.measureText(winTxt).width;
    const winSx = winX + (winW - winTotalW) * 0.5;
    drawVectorIcon(ctx, 'crown', winSx + winIconSz * 0.5, civY + civH * 0.5, winIconSz, '#FDE047', 1.9);
    ctx.fillStyle = '#FEF08A';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(winTxt, winSx + winIconSz + 4, civY + civH * 0.5 + 0.5);
    ctx.restore();

    app.hits.addHit('hud-civ-victory', winX, civY - 2, winW, civH + 4, () => {
      app.audio.playClick();
      app.openModal({ kind: 'victory' });
    });
  }

  // ── BOTTOM FLOATING DOCK (ONLY on Realm tab when Pack Modal is closed! Zero Row 3 perk bar!) ──
  if (app.activeTab === 'realm' && !app.packModal.open) {
    // ── BOTTOM FLOATING DOCK: Quest Bar + 2 Compact Corner Pills (`Era 0/22` & `✦ 3 Policies`) ──
    const q = app.engine.getCurrentQuest();
    if (q) {
      const prog = app.engine.getQuestProgress(q);
      const qb = layout.questBar;
      const done = prog.done;

      if (done) {
        drawImperialPanel(ctx, qb.x, qb.y, qb.w, qb.h, {
          radius: 11,
          bgTop: 'rgba(18, 66, 40, 0.96)',
          bgBottom: 'rgba(11, 42, 26, 0.96)',
          borderColor: '#4ADE80',
          borderWidth: 1.35,
          ornate: true,
          shadowBlur: 14,
        });
      } else {
        drawImperialPanel(ctx, qb.x, qb.y, qb.w, qb.h, {
          radius: 11,
          bgTop: 'rgba(32, 24, 16, 0.92)',
          bgBottom: 'rgba(16, 12, 8, 0.95)',
          borderColor: 'rgba(218, 172, 82, 0.72)',
          borderWidth: 1.15,
          ornate: true,
          shadowBlur: 12,
        });
      }

      // Right action pill (`Go` compact 52px pill OR pulsing emerald `+2P Claim` button)
      const btnLabel = done ? app.tr('dock.claim_quest', { packs: q.rewardPacks }) : app.tr('dock.quest_go');
      ctx.save();
      ctx.font = fontSpec(done ? 900 : 800, 10);
      const btnW = done
        ? Math.max(72, Math.ceil(ctx.measureText(btnLabel).width) + 20)
        : Math.max(48, Math.min(58, Math.ceil(ctx.measureText(btnLabel).width) + 22));
      const btnH = 22;
      const btnX = qb.x + qb.w - btnW - 7;
      const btnY = qb.y + (qb.h - btnH) * 0.5;

      if (done) {
        const pulse = 1 + Math.sin(timeSec * 6.5) * 0.03;
        ctx.save();
        ctx.translate(btnX + btnW * 0.5, btnY + btnH * 0.5);
        ctx.scale(pulse, pulse);
        ctx.translate(-(btnX + btnW * 0.5), -(btnY + btnH * 0.5));
        drawLinearPill(ctx, btnX, btnY, btnW, btnH, ['#22C55E', '#15803D'], {
          radius: btnH * 0.5,
          borderColor: '#BBF7D0',
          borderWidth: 1.3,
        });
        ctx.fillStyle = '#FFFFFF';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(btnLabel, btnX + btnW * 0.5, btnY + btnH * 0.5 + 0.5);
        ctx.restore();
      } else {
        drawLinearPill(ctx, btnX, btnY, btnW, btnH, ['#C68928', '#8F5812'], {
          radius: 8,
          borderColor: '#FDE68A',
          borderWidth: 1.1,
        });
        ctx.fillStyle = '#FFFBEB';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(btnLabel, btnX + btnW * 0.5, btnY + btnH * 0.5 + 0.5);
      }

      // Left quest title + progress count
      const progTxt = `${Math.min(prog.current, prog.target)}/${prog.target}`;
      ctx.font = fontSpec(800, 9.8);
      const progW = ctx.measureText(progTxt).width;
      const maxTitleW = Math.max(80, btnX - qb.x - 28 - progW);

      ctx.font = fontSpec(900, 10.2);
      ctx.fillStyle = done ? '#86EFAC' : '#FCE39C';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      const titleStr = truncateText(ctx, `${done ? '✓' : '▸'} ${app.t(q.title)}`, maxTitleW);
      const titleW = ctx.measureText(titleStr).width;
      ctx.fillText(titleStr, qb.x + 14, qb.y + qb.h * 0.5 + 0.5);

      ctx.font = fontSpec(800, 9.6);
      ctx.fillStyle = '#C9BBA3';
      ctx.fillText(progTxt, qb.x + 14 + titleW + 6, qb.y + qb.h * 0.5 + 0.5);
      ctx.restore();

      // Tapping either the button or the quest bar activates/claims
      app.hits.addHit('dock-quest', qb.x, qb.y, qb.w, qb.h, () => {
        if (done) {
          const res = app.engine.claimCurrentQuest();
          if (res) {
            app.audio.playQuestClaim();
            app.spawnParticles(w * 0.5, qb.y, 22, ['#4ADE80', '#FDE047', '#FFFFFF'], 170);
            app.spawnFloatText(
              w * 0.5,
              qb.y - 12,
              app.tr('dock.quest_reward_pop', { packs: res.rewardPacks, gold: res.rewardGold }),
              '#86EFAC',
              1.12
            );
            app.saveNow(false);
            app.markDirty();
          }
        } else {
          app.audio.playClick();
          if (q.checkType === 'packs' || q.checkType === 'codex') {
            app.openPackModal();
          } else if (q.checkType === 'train') {
            app.openTab('council');
          } else if (q.checkType === 'city_up' || q.checkType === 'wonder') {
            app.openModal({ kind: 'settlement', settlementId: 'capital' });
          } else if (q.checkType === 'battle') {
            app.openTab('war');
          } else {
            app.openTab('tech');
          }
        }
      });
    }

    // Two compact corner pills below quest bar: left `Era 0/22` (~86px), right `✦ 3 Policies` (~112px)
    const isGolden = s.goldenAgeSec > 0;
    const eraScoreTxt = isGolden
      ? app.tr('dock.golden_age', { sec: Math.ceil(s.goldenAgeSec) })
      : app.tr('dock.era_score', { score: s.eraScore, target: s.eraScoreTarget });
    const policyTxt = app.tr('dock.policy_btn');

    ctx.save();
    ctx.font = fontSpec(700, 10);
    const eraPillW = Math.min(138, Math.max(76, Math.ceil(ctx.measureText(eraScoreTxt).width) + 20));
    const polPillW = Math.min(138, Math.max(96, Math.ceil(ctx.measureText(policyTxt).width) + 20));
    const pillH = layout.eraPill.h;
    const pillY = layout.eraPill.y;

    // Left Era pill
    if (isGolden) {
      drawLinearPill(ctx, 8, pillY, eraPillW, pillH, ['#F59E0B', '#D97706'], {
        radius: 10,
        borderColor: '#FEF08A',
        borderWidth: 1.25,
      });
    } else {
      drawImperialPanel(ctx, 8, pillY, eraPillW, pillH, {
        radius: 10,
        borderColor: 'rgba(209, 163, 74, 0.62)',
        borderWidth: 1.05,
        shadowBlur: 7,
      });
    }
    ctx.fillStyle = isGolden ? '#1C1306' : '#FFF7E2';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(eraScoreTxt, 8 + eraPillW * 0.5, pillY + pillH * 0.5 + 0.5);

    // Right Policies pill (glows gold-violet when a new Civ V Social Policy is ready to adopt!)
    const canAdoptPol = s.culture >= app.engine.getNextCivPolicyCost();
    const polX = w - 8 - polPillW;
    drawImperialPanel(ctx, polX, pillY, polPillW, pillH, {
      radius: 10,
      bgTop: canAdoptPol ? 'rgba(92, 32, 138, 0.94)' : 'rgba(32, 24, 16, 0.92)',
      bgBottom: canAdoptPol ? 'rgba(54, 18, 88, 0.96)' : 'rgba(16, 12, 8, 0.94)',
      borderColor: canAdoptPol ? '#FDE047' : 'rgba(232, 185, 86, 0.78)',
      borderWidth: canAdoptPol ? 1.45 : 1.1,
      shadowBlur: 7,
    });
    ctx.fillStyle = '#FEF08A';
    ctx.fillText(canAdoptPol ? `${policyTxt} !` : policyTxt, polX + polPillW * 0.5, pillY + pillH * 0.5 + 0.5);
    ctx.restore();

    app.hits.addHit('dock-era', 8, pillY - 2, eraPillW, pillH + 4, () => {
      app.openTab('tech');
    });
    app.hits.addHit('dock-policy', polX, pillY - 2, polPillW, pillH + 4, () => {
      app.audio.playClick();
      app.openModal({ kind: 'policy', subTab: 'trees' });
    });
  }
}

// ============================================================================
// 3. WHITE BOTTOM NAVIGATION BAR (4 Vector Tabs + Raised Glossy Gold PACKS CTA)
// ============================================================================

function hasTechNotification(app: NativeAppContext): boolean {
  const s = app.state;
  if (s.eurekaTechIds.some((id) => !s.unlockedTechIds.includes(id))) return true;
  return TECH_NODES.some((n) => {
    if (n.ageIndex > s.ageIndex || s.unlockedTechIds.includes(n.id)) return false;
    const disc = s.eurekaTechIds.includes(n.id) ? 0.6 : 1;
    return s.science >= Math.round(n.sciCost * disc) && s.gold >= Math.round(n.goldCost * disc);
  });
}

function drawNavBadge(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  text: string | null,
  icon: VectorIconName | null,
  style: 'red' | 'packs'
): void {
  const h = 16;
  ctx.save();
  ctx.font = fontSpec(800, 9.2);
  const tw = text ? Math.ceil(ctx.measureText(text).width) : 0;
  const w = icon ? 16 : Math.max(16, tw + 9);
  const x = cx - w * 0.5;
  const y = cy - h * 0.5;

  if (style === 'packs') {
    ctx.fillStyle = '#0F172A';
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, h * 0.5);
    ctx.fill();
    ctx.strokeStyle = '#FDE047';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.roundRect(x + 0.6, y + 0.6, w - 1.2, h - 1.2, h * 0.5 - 0.6);
    ctx.stroke();
    ctx.fillStyle = '#FDE047';
  } else {
    ctx.fillStyle = '#DC2626';
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, h * 0.5);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
  }

  if (icon) {
    drawVectorIcon(ctx, icon, cx, cy, 9.5, '#FFFFFF', 1.6);
  } else if (text) {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, cx, cy + 0.5);
  }
  ctx.restore();
}

/**
 * Renders the pure-white 68px + safe.bottomInset Bottom Navigation Bar with monochrome
 * vector icons, warm cream `#F3ECE1` active pill, and raised luminous 3D gold PACKS button.
 */
export function renderBottomNav(ctx: CanvasRenderingContext2D, app: NativeAppContext): void {
  const layout = getRealmHudLayout(app);
  const nav = layout.navBar;
  const s = app.state;

  // 1. Warm illuminated parchment bar with engraved antique-gold top trim
  ctx.save();
  ctx.shadowColor = 'rgba(20, 14, 6, 0.24)';
  ctx.shadowBlur = 16;
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = -4;
  const navGrad = ctx.createLinearGradient(nav.x, nav.y, nav.x, nav.y + nav.h);
  navGrad.addColorStop(0, '#FBF5E8');
  navGrad.addColorStop(1, '#EFE3CC');
  ctx.fillStyle = navGrad;
  ctx.fillRect(nav.x, nav.y, nav.w, nav.h);
  ctx.restore();

  // Double engraved antique gold & warm ivory top divider rule
  ctx.save();
  ctx.fillStyle = '#C79B46';
  ctx.fillRect(nav.x, nav.y, nav.w, 1.5);
  ctx.fillStyle = 'rgba(255, 253, 245, 0.85)';
  ctx.fillRect(nav.x, nav.y + 1.5, nav.w, 1);
  ctx.restore();

  // 2. Four side tabs: Realm, Council, Tech, War
  const sideTabs: {
    id: Exclude<NativeMainTab, 'packs'>;
    icon: VectorIconName;
    labelKey: string;
    badgeText?: string;
    badgeIcon?: VectorIconName;
  }[] = [
    {
      id: 'realm',
      icon: 'map',
      labelKey: 'nav.realm',
      badgeText: s.activeCrisis ? '!' : undefined,
    },
    {
      id: 'council',
      icon: 'crown',
      labelKey: 'nav.council',
    },
    {
      id: 'tech',
      icon: 'tech',
      labelKey: 'nav.tech',
      badgeIcon: hasTechNotification(app) ? 'sparkle' : undefined,
    },
    {
      id: 'war',
      icon: 'sword',
      labelKey: 'nav.war',
      badgeText: s.warOrders > 0 ? String(s.warOrders) : undefined,
    },
  ];

  for (const tab of sideTabs) {
    const r = layout.navTabs[tab.id];
    const isActive = !app.packModal.open && app.activeTab === tab.id;

    if (isActive) {
      // Warm gilded parchment crest pill with antique-gold accent underline
      ctx.save();
      const actG = ctx.createLinearGradient(r.x, r.y, r.x, r.y + r.h);
      actG.addColorStop(0, '#F6E8CC');
      actG.addColorStop(1, '#E8D2A7');
      ctx.fillStyle = actG;
      ctx.beginPath();
      ctx.roundRect(r.x + 2, r.y, r.w - 4, r.h, 11);
      ctx.fill();
      ctx.strokeStyle = 'rgba(180, 125, 38, 0.52)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = '#B45309';
      ctx.beginPath();
      ctx.roundRect(r.x + r.w * 0.5 - 12, r.y + r.h - 4, 24, 2.4, 1.2);
      ctx.fill();
      ctx.restore();
    }

    const fg = isActive ? '#6E3208' : '#5E5343';
    const cx = r.x + r.w * 0.5;
    drawVectorIcon(ctx, tab.icon, cx, r.y + 18, 19, fg, 2);

    ctx.save();
    ctx.fillStyle = fg;
    ctx.font = fontSpec(800, 9.8);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(app.tr(tab.labelKey), cx, r.y + 39);
    ctx.restore();

    if (tab.badgeText || tab.badgeIcon) {
      drawNavBadge(ctx, r.x + r.w - 11, r.y + 7, tab.badgeText ?? null, tab.badgeIcon ?? null, 'red');
    }

    app.hits.addHit(`nav-${tab.id}`, r.x, nav.y, r.w, BOTTOM_NAV_BASE_H, () => {
      if (app.packModal.open) {
        app.closePackModal();
      }
      app.openTab(tab.id);
    });
  }

  // 3. Raised Center Luminous 3D Gold PACKS Button (-12px protrusion above nav!)
  const pr = layout.navTabs.packs;
  const radius = 16;

  ctx.save();
  const grad = ctx.createLinearGradient(pr.x, pr.y, pr.x + pr.w * 0.75, pr.y + pr.h);
  grad.addColorStop(0.0, '#FBBF24');
  grad.addColorStop(0.55, '#D97706');
  grad.addColorStop(1.0, '#B45309');

  ctx.shadowColor = 'rgba(184, 108, 14, 0.48)';
  ctx.shadowBlur = 18;
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = 6;
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.roundRect(pr.x, pr.y, pr.w, pr.h, radius);
  ctx.fill();

  ctx.shadowColor = 'transparent';
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;

  // Glossy top bevel highlight clipped inside card
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(pr.x, pr.y, pr.w, pr.h, radius);
  ctx.clip();
  const sheen = ctx.createLinearGradient(pr.x, pr.y, pr.x, pr.y + pr.h * 0.48);
  sheen.addColorStop(0, 'rgba(255, 255, 255, 0.30)');
  sheen.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = sheen;
  ctx.fillRect(pr.x, pr.y, pr.w, pr.h * 0.48);
  ctx.restore();

  // Crisp cream/white highlight border (`#FFF5D6`)
  ctx.strokeStyle = '#FFF5D6';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(pr.x + 1, pr.y + 1, pr.w - 2, pr.h - 2, radius - 1);
  ctx.stroke();

  // Crisp white `pack` vector icon + bold `PACKS` label
  const pcx = pr.x + pr.w * 0.5;
  drawVectorIcon(ctx, 'pack', pcx, pr.y + 25, 20, '#FFFFFF', 2);
  ctx.fillStyle = '#FFFFFF';
  ctx.font = fontSpec(900, 10);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(app.tr('nav.packs'), pcx, pr.y + 49);
  ctx.restore();

  const totalPackBadge = s.packsAvailable + (s.onlinePacksReady ?? 0);
  if (totalPackBadge > 0) {
    drawNavBadge(ctx, pr.x + pr.w - 4, pr.y + 4, String(totalPackBadge), null, 'packs');
  }

  app.hits.addHit('nav-packs', pr.x - 2, pr.y - 2, pr.w + 4, pr.h + 4, () => {
    app.openPackModal();
  });
}

// ============================================================================
// 4. FLOATING TOAST / EUREKA BANNER + POWER SURGE + PARTICLES / FLOAT POPUPS
// ============================================================================

/**
 * Renders the Eureka/FX Banner (cleanly BELOW Row 2 HUD, matching `web_09_tech.png`),
 * generic toast pill, Power Surge banner, floating popups, particles, and rarity screen flash.
 */
export function renderFxOverlay(ctx: CanvasRenderingContext2D, app: NativeAppContext): void {
  const { fx, viewport } = app;
  const w = viewport.width;
  const h = viewport.height;
  const layout = getRealmHudLayout(app);

  // 1. Confetti / Spark / Diamond Particle Burst Layer
  for (const p of fx.particles) {
    const t = Math.min(1, p.elapsed / Math.max(0.01, p.duration));
    const alpha = Math.max(0, 1 - t);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = p.color;
    const sz = p.size * (1 - t * 0.35);
    if (p.shape === 'diamond') {
      ctx.translate(p.x, p.y);
      ctx.rotate(Math.PI * 0.25 + t * 3.2);
      ctx.fillRect(-sz * 0.5, -sz * 0.5, sz, sz);
    } else if (p.shape === 'spark') {
      ctx.translate(p.x, p.y);
      ctx.rotate(Math.atan2(p.vy, p.vx));
      ctx.fillRect(-sz, -sz * 0.28, sz * 2, sz * 0.56);
    } else {
      ctx.beginPath();
      ctx.arc(p.x, p.y, sz * 0.6, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // 2. Floating Popups (`+8G`, `+85 POP`, `+2 Starter Packs!`)
  for (const ft of fx.floatTexts) {
    const t = Math.min(1, ft.elapsed / Math.max(0.01, ft.duration));
    const popScale = t < 0.22 ? 0.9 + (t / 0.22) * 0.22 : 1.12 - ((t - 0.22) / 0.78) * 0.12;
    const alpha = Math.max(0, 1 - Math.pow(t, 1.8));
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(ft.x, ft.y);
    ctx.scale(popScale * ft.scale, popScale * ft.scale);
    ctx.font = fontSpec(900, 14);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(10, 15, 25, 0.85)';
    ctx.strokeText(ft.text, 0, 0);
    ctx.fillStyle = ft.color;
    ctx.fillText(ft.text, 0, 0);
    ctx.restore();
  }

  // 3. Celebratory Eureka / FX Banner (`state.fxBanner`) — cleanly BELOW Row 2 HUD (and Row 3 Civ V Ribbon on Realm!)
  let nextBannerY =
    app.screenMode === 'title'
      ? app.safe.topInset + 36
      : app.activeTab === 'realm' && !app.packModal.open
      ? layout.drawerTopY + 28
      : layout.drawerTopY + 8;
  const banner = app.state.fxBanner;
  if (app.screenMode === 'game' && banner) {
    if (banner.id !== lastHandledFxBannerId) {
      lastHandledFxBannerId = banner.id;
      fxBannerShownAtSec = fx.timeSec;
      if (banner.type === 'era_up' || banner.type === 'golden_age') app.audio.playEraUp();
      else if (banner.type === 'tech_unlock' || banner.type === 'wonder') app.audio.playBuild();
      else if (banner.type === 'star_up' || banner.type === 'ascend') app.audio.playTrainUp();
      else if (banner.type === 'crisis_win') app.audio.playQuestClaim();
      const col =
        banner.type === 'tech_unlock' || banner.type === 'eureka'
          ? '#38BDF8'
          : banner.type === 'crisis_fail'
          ? '#EF4444'
          : '#FBBF24';
      app.spawnParticles(w * 0.5, nextBannerY + 26, 18, [col, '#FEF08A', '#FFFFFF'], 140);
    }

    const ageSec = fx.timeSec - fxBannerShownAtSec;
    if (ageSec >= 3.6) {
      app.engine.clearFxBanner();
    } else {
      const enterP = Math.min(1, ageSec / 0.24);
      const slideY = (1 - enterP) * -12;
      const bx = 14;
      const bw = w - 28;
      const bh = 54;
      const by = nextBannerY + slideY;

      ctx.save();
      ctx.globalAlpha = enterP;
      const bg = ctx.createLinearGradient(bx, by, bx + bw, by + bh);
      bg.addColorStop(0, 'rgba(24, 32, 47, 0.96)');
      bg.addColorStop(1, 'rgba(92, 52, 12, 0.95)');

      ctx.shadowColor = 'rgba(0, 0, 0, 0.45)';
      ctx.shadowBlur = 24;
      ctx.shadowOffsetY = 8;
      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.roundRect(bx, by, bw, bh, 14);
      ctx.fill();

      ctx.shadowColor = 'rgba(251, 191, 36, 0.36)';
      ctx.shadowBlur = 18;
      ctx.shadowOffsetY = 0;
      ctx.strokeStyle = '#FBBF24';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(bx + 1, by + 1, bw - 2, bh - 2, 13);
      ctx.stroke();

      ctx.shadowColor = 'transparent';
      ctx.shadowBlur = 0;

      // Close pill button on right (`#E6DFD1` with vector `close` icon)
      const closeR = 12;
      const closeCx = bx + bw - 22;
      const closeCy = by + bh * 0.5;
      ctx.fillStyle = '#E6DFD1';
      ctx.beginPath();
      ctx.arc(closeCx, closeCy, closeR, 0, Math.PI * 2);
      ctx.fill();
      drawVectorIcon(ctx, 'close', closeCx, closeCy, 11, '#475569', 2.2);

      // Left title + subtitle
      const maxTxtW = bw - 54;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.font = fontSpec(900, 12.2);
      ctx.fillStyle = '#FEF08A';
      ctx.fillText(truncateText(ctx, `✦ ${app.t(banner.title)}`, maxTxtW), bx + 13, by + 19);

      ctx.font = fontSpec(600, 10.5);
      ctx.fillStyle = '#E2E8F0';
      ctx.fillText(truncateText(ctx, app.t(banner.subtitle), maxTxtW), bx + 13, by + 37);
      ctx.restore();

      app.hits.addHit('fx-banner-close', closeCx - 18, closeCy - 18, 36, 36, () => {
        app.audio.playClick();
        app.engine.clearFxBanner();
        app.markDirty();
      });

      nextBannerY = by + bh + 8;
    }
  } else if (lastHandledFxBannerId !== 0) {
    lastHandledFxBannerId = 0;
  }

  // 4. Generic Short Toast Pill (`app.fx.toast`, cleanly below Row 2 HUD / Eureka Banner)
  if (fx.toast) {
    const t = fx.toast.elapsed / Math.max(0.01, fx.toast.duration);
    const alpha = t < 0.12 ? t / 0.12 : t > 0.8 ? (1 - t) / 0.2 : 1;
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
    ctx.font = fontSpec(700, 11.5);
    const label = truncateText(ctx, fx.toast.text, w - 56);
    const tw = Math.min(w - 28, Math.ceil(ctx.measureText(label).width) + 28);
    const tx = (w - tw) * 0.5;
    const ty = nextBannerY;

    drawGlassPill(ctx, tx, ty, tw, 32, {
      bg: 'rgba(15, 23, 38, 0.94)',
      borderColor: fx.toast.color || '#FBBF24',
      borderWidth: 1.5,
      radius: 16,
      shadowColor: 'rgba(0, 0, 0, 0.4)',
      shadowBlur: 14,
    });
    ctx.fillStyle = '#FFFBEB';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, w * 0.5, ty + 16.5);
    ctx.restore();
  }

  // 5. Power Surge Banner (`✦ POWER ▲ +XXX`)
  if (fx.powerSurge) {
    const ps = fx.powerSurge;
    const t = Math.min(1, ps.elapsed / Math.max(0.01, ps.duration));
    const alpha = t < 0.16 ? t / 0.16 : t > 0.75 ? (1 - t) / 0.25 : 1;
    const scale = t < 0.18 ? 0.78 + (t / 0.18) * 0.3 : 1.08 - ((t - 0.18) / 0.82) * 0.1;
    const riseY = t * 34;

    const text =
      ps.label || app.tr('fx.power_surge', { delta: fmtCompact(Math.abs(ps.delta)) });
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
    ctx.translate(w * 0.5, h * 0.42 - riseY);
    ctx.scale(scale, scale);

    ctx.font = fontSpec(900, 14);
    const bw = Math.min(w - 36, Math.ceil(ctx.measureText(text).width) + 36);
    const bh = 38;
    const g = ctx.createLinearGradient(-bw * 0.5, -bh * 0.5, bw * 0.5, bh * 0.5);
    g.addColorStop(0, 'rgba(16, 24, 38, 0.96)');
    g.addColorStop(1, 'rgba(146, 64, 14, 0.95)');

    ctx.shadowColor = 'rgba(251, 191, 36, 0.55)';
    ctx.shadowBlur = 24;
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.roundRect(-bw * 0.5, -bh * 0.5, bw, bh, 14);
    ctx.fill();

    ctx.strokeStyle = '#FDE047';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.shadowColor = 'transparent';
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#FEF08A';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 0, 0.5);
    ctx.restore();
  }

  // 6. Rarity Screen Flash
  if (fx.screenFlashAlpha > 0.01) {
    ctx.save();
    ctx.globalAlpha = fx.screenFlashAlpha;
    ctx.fillStyle = fx.screenFlashColor;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }
}
