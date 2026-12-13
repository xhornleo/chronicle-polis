import {
  CitySpritePack,
  DIORAMA_ANCHORS,
  getDioramaSettlementPos,
  getDominantSeason,
} from '../core/dioramaTerritoryRenderer';
import { CRISIS_EVENTS, formatNum, HEROIC_SPIRITS, TECH_NODES } from '../core/gameData';
import { buildHeroicCard, createInitialState, GameEngine, generateRivalBoard } from '../core/gameEngine';
import { normalizeLang, setGlobalLang, t as i18nT, tr as i18nTr } from '../core/i18n';
import {
  computeOfflineEarnings,
  getDailyCheckInStatus,
  loadGameEnvelope,
  loadSettings,
  saveGameState,
  saveSettings,
} from '../core/storageAdapter';
import { BiText, CivOriginId, Lang, PersonCard, Rarity, SettlementId } from '../core/types';
import { AdPlacement, showWebRewardedAd } from '../core/webAdProvider';
import { getAllAssets, getNativeAssetStore } from '../native/nativeAssets';
import { nativeAudio } from '../native/nativeAudio';
import { bindInputEvents, createOffscreenCanvas, getSafeMetrics, registerLifecycle, requestFrame } from '../native/nativeEnv';
import { AdRewardMeta, NativeAppContext, NativeMainTab, NativeModalState, PackModalState } from '../native/nativeTypes';
import {
  consumePendingTitleRewards,
  dioramaToScreen,
  focusSettlementOnMap,
  getBottomNavHeight,
  getDioramaViewportTransform,
  getEffectiveSeasonPhase,
  getRealmHudLayout,
  handleRealmMapDrag,
  handleRealmMapZoom,
  queuePendingTitleRewards,
  renderBottomNav,
  renderFxOverlay,
  renderRealmHud,
  renderRealmWorld,
  setRealmTapPoint,
} from '../native/screens/realmHud';
import { getTitleLayout, renderTitleScreen } from '../native/screens/titleScreen';
import { drawShadowCard, fontSpec, HitRegion, HitRegionManager, ScrollManager, ScrollRect, ScrollState, UI_COLORS } from '../native/uiPrimitives';
import { CanvasTextureSurface } from './canvasTextureBridge';
import {
  arePixelPortraitsLoaded,
  getHd2dAssetStore,
  getPixiTexture,
  getRawImage,
  preloadHd2dAssets,
  preloadRealmHd2dAssets,
  preloadWarHd2dAssets,
} from './hd2dAssetLoader';
import type { CardFxRect, CardFxStageMode, Hd2dCardFxLayer } from './hd2dCardFx';
import { Hd2dCityAnchor, Hd2dLightingRig, Hd2dSkyPillarInput } from './hd2dLighting';
import { HD2D_LAYER_NAMES, Hd2dStage } from './hd2dStage';
import {
  assignPackVisualVariety,
  clearPixelPortraitCache,
  hasPixelArchetypeImage,
  renderPixelFullBodyCanvas,
  renderPixelHeadshotCanvas,
} from './pixelPortraitEngine';
import type { TechGpuScroller } from './techGpuScroller';
import { PIXI, PixiRuntimeHandle } from './ttPixiAdapter';

type SurfaceLayerKey = 'world' | 'ui' | 'sanctum' | 'modal' | 'tutorial';
type HitLayerKey = 'world' | 'techScroll' | 'ui' | 'sanctum' | 'modal' | 'tutorial';
const SURFACE_LAYERS: readonly SurfaceLayerKey[] = ['world', 'ui', 'sanctum', 'modal', 'tutorial'];
const HIT_LAYERS: readonly HitLayerKey[] = ['world', 'techScroll', 'ui', 'sanctum', 'modal', 'tutorial'];
const RARITY_RANK: Record<Rarity, number> = { C: 1, B: 2, A: 3, S: 4, SS: 5 };

class LayeredHitManager extends HitRegionManager {
  private readonly buckets: Record<HitLayerKey, HitRegion[]> = { world: [], techScroll: [], ui: [], sanctum: [], modal: [], tutorial: [] };
  private active: HitLayerKey | null = null;
  private dirty = false;
  beginLayer(l: HitLayerKey) { this.active = l; this.buckets[l].length = 0; this.dirty = true; }
  endLayer() { this.active = null; }
  clearLayer(l: HitLayerKey) { if (this.buckets[l].length) { this.buckets[l].length = 0; this.dirty = true; } }
  override addHit(id: string, x: number, y: number, w: number, h: number, onTap: () => void, meta?: Record<string, unknown>) {
    if (w <= 0 || h <= 0) return;
    if (this.active) { this.buckets[this.active].push({ id, x, y, w, h, onTap, meta }); this.dirty = true; return; }
    super.addHit(id, x, y, w, h, onTap, meta);
  }
  syncComposed() {
    if (!this.dirty) return;
    this.dirty = false;
    super.clearHits();
    for (const l of HIT_LAYERS) for (const r of this.buckets[l]) super.addHit(r.id, r.x, r.y, r.w, r.h, r.onTap, r.meta);
  }
}

class LayeredScrollManager extends ScrollManager {
  private readonly buckets: Record<SurfaceLayerKey, { key: string; rect: ScrollRect; contentHeight: number }[]> = { world: [], ui: [], sanctum: [], modal: [], tutorial: [] };
  private active: SurfaceLayerKey | null = null;
  private dirty = false;
  private lastKey = '';
  beginLayer(l: SurfaceLayerKey) { this.active = l; this.buckets[l].length = 0; this.dirty = true; }
  endLayer() { this.active = null; }
  clearLayer(l: SurfaceLayerKey) { if (this.buckets[l].length) { this.buckets[l].length = 0; this.dirty = true; } }
  override configure(key: string, rect: ScrollRect, contentHeight: number): ScrollState {
    if (this.active) { this.buckets[this.active].push({ key, rect: { ...rect }, contentHeight }); this.dirty = true; }
    return super.configure(key, rect, contentHeight);
  }
  syncComposed(allowed: readonly SurfaceLayerKey[] = SURFACE_LAYERS) {
    const k = allowed.join(',');
    if (!this.dirty && k === this.lastKey) return;
    this.dirty = false;
    this.lastKey = k;
    super.beginFrame();
    for (const l of allowed) for (const e of this.buckets[l]) super.configure(e.key, e.rect, e.contentHeight);
  }
}

export type QaScreenName =
  | 'title' | 'realm' | 'pack_foil' | 'pack_reveal' | 'dossier' | 'council_living' | 'council_spirits'
  | 'council_bonds' | 'tech' | 'war' | 'war_battle' | 'settings' | 'policy' | 'settlement'
  | 'crisis' | 'tech_unlock' | 'tech_discovery' | 'tech_focus_map' | 'offline' | 'daily_checkin'
  | 'spirit_ascension' | 'tutorial';

export interface Hd2dEngineInfo {
  renderer: 'pixi-webgl-hd2d';
  pixiVersion: string;
  pixelPortraitsLoaded: boolean;
  pixelCapitalLoaded: boolean;
  dpr: number;
  logicalW: number;
  logicalH: number;
  isTikTok: boolean;
  layers: readonly string[];
  surfaceVersions: Record<SurfaceLayerKey, number>;
}

export interface Hd2dPerfStats {
  worldUploads: number;
  uiUploads: number;
  sanctumUploads: number;
  modalUploads: number;
  tutorialUploads: number;
  fps: number;
  highMotion: boolean;
  hasColorMatrixFilter: boolean;
  preserveDrawingBuffer: boolean;
  worldDpr: number;
  uiDpr: number;
  titleCoverWebGL: boolean;
  techBandUploads: number;
  techBandCount: number;
  techScrollerVisible: boolean;
  bgmTrack: string;
}

export interface Hd2dRuntimeBundle {
  app: NativeAppContext;
  runtime: PixiRuntimeHandle;
  stage: Hd2dStage;
  lightingRig: Hd2dLightingRig;
  cardFx: Hd2dCardFxLayer | null;
}

type WarMod = typeof import('../native/screens/warDrawer');
type CouncilDrawerMod = typeof import('../native/screens/councilDrawer');
type DossierMod = typeof import('../native/screens/dossierModal');
type TechBundle = {
  tech: typeof import('../native/screens/techDrawer');
  scroller: TechGpuScroller;
};
type SanctumBundle = {
  sanctum: typeof import('../native/screens/packSanctum');
  cardFx: Hd2dCardFxLayer;
};
type ModalsBundle = {
  subModals: typeof import('../native/screens/subModals');
  tutorial: typeof import('../native/screens/tutorialSpotlight');
};

function renderDrawerLoadingShell(ctx: CanvasRenderingContext2D, app: NativeAppContext): void {
  const { width: vw } = app.viewport;
  const layout = getRealmHudLayout(app);
  const sheetTop = layout.drawerTopY;
  const sheetBottom = Math.max(sheetTop + 120, layout.navBar.y + 2);
  const sheetH = sheetBottom - sheetTop;
  drawShadowCard(ctx, 0, sheetTop, vw, sheetH, {
    bg: UI_COLORS.sheetBg,
    borderColor: '#B8893A',
    borderWidth: 1.4,
    radius: [6, 6, 0, 0],
    shadowColor: 'rgba(10, 6, 3, 0.45)',
    shadowBlur: 14,
    shadowOffsetY: -4,
  });
  app.hits.addHit('drawer-loading-bg', 0, sheetTop, vw, sheetH, () => {});
  ctx.save();
  ctx.font = fontSpec(800, 12.5);
  ctx.fillStyle = '#8b6a34';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const lbl = app.lang === 'zh' ? '✦ 正在展开卷轴…' : app.lang === 'es' ? '✦ Cargando pergamino…' : '✦ Opening Scroll…';
  ctx.fillText(lbl, vw * 0.5, sheetTop + sheetH * 0.44);
  ctx.restore();
}

function renderSanctumLoadingShell(ctx: CanvasRenderingContext2D, app: NativeAppContext): void {
  const { width: vw, height: vh } = app.viewport;
  ctx.fillStyle = '#0b1020';
  ctx.fillRect(0, 0, vw, vh);
  app.hits.addHit('sanctum-loading-bg', 0, 0, vw, vh, () => {});
  ctx.save();
  ctx.font = fontSpec(800, 13);
  ctx.fillStyle = '#fde68a';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const lbl = app.lang === 'zh' ? '✦ 正在开启人类群星圣坛…' : app.lang === 'es' ? '✦ Abriendo Santuario…' : '✦ Opening Sanctum…';
  ctx.fillText(lbl, vw * 0.5, vh * 0.46);
  ctx.restore();
}

const fallbackPortraitCache = new Map<string, HTMLCanvasElement>();
const varietyAssignedPulls = new WeakSet<PersonCard[]>();
let nextFxId = 1;
let activeBundle: Hd2dRuntimeBundle | null = null;

export function getHd2dApp(): NativeAppContext | null { return activeBundle?.app ?? null; }
export function getHd2dRuntimeBundle(): Hd2dRuntimeBundle | null { return activeBundle; }

function getUnifiedPortraitCanvas(card: PersonCard, kind: 'headshot' | 'fullbody' = 'headshot'): HTMLCanvasElement {
  const pull = activeBundle?.app?.state?.lastPull;
  if (pull && pull.length > 1 && !varietyAssignedPulls.has(pull)) {
    varietyAssignedPulls.add(pull);
    assignPackVisualVariety(pull);
  }
  const images = getAllAssets();
  if (hasPixelArchetypeImage(card, images)) {
    return kind === 'fullbody'
      ? renderPixelFullBodyCanvas(card, images, 224, 280)
      : renderPixelHeadshotCanvas(card, images, 192);
  }
  const key = `${kind}:${card.rarity}`;
  let c = fallbackPortraitCache.get(key);
  if (!c) {
    const w = kind === 'fullbody' ? 112 : 96;
    const h = kind === 'fullbody' ? 140 : 96;
    const off = createOffscreenCanvas(w, h);
    off.ctx.fillStyle = card.rarity === 'SS' ? '#78350f' : card.rarity === 'S' ? '#581c87' : '#334155';
    off.ctx.fillRect(0, 0, w, h);
    c = off.canvas;
    fallbackPortraitCache.set(key, c);
  }
  return c;
}

function buildHd2dCitySprites(base: CitySpritePack): CitySpritePack {
  const g = (k: string, fb?: HTMLImageElement | null) => getRawImage(k) ?? fb ?? null;
  const lv1 = g('pixel_capital_lv1', base.age1), lv2 = g('pixel_capital_lv2', base.age2), lv3 = g('pixel_capital_lv3', base.age3);
  const lv4 = g('pixel_capital_lv4', base.age4), lv5 = g('pixel_capital_lv5', base.age5);
  const lv6 = getRawImage('pixel_capital_lv6') ?? getRawImage('pixel_capital_hd2d') ?? lv5;
  const lv7 = getRawImage('pixel_capital_lv7') ?? lv6;
  const granary = g('pixel_town_granary', base.granary), academy = g('pixel_town_academy', base.academy);
  const fortress = g('pixel_town_fortress', base.fortress), port = g('pixel_town_port', base.port);
  return {
    ...base,
    age1: lv1, age2: lv2, age3: lv3, age4: lv4, age5: lv5,
    capitalLv1: lv1, capitalLv2: lv2, capitalLv3: lv3, capitalLv4: lv4, capitalLv5: lv5, capitalLv6: lv6, capitalLv7: lv7,
    granary, granaryT2: granary, academy, academyT2: academy, fortress, fortressT2: fortress, port, portT2: port,
    market: g('pixel_town_market', base.market), foundry: g('pixel_town_foundry', base.foundry),
    sanctuary: g('pixel_town_sanctuary', base.sanctuary), metropolis: g('pixel_town_metropolis', base.metropolis),
    wonderLibrary: g('pixel_wonder_library', base.wonderLibrary), wonderGardens: g('pixel_wonder_gardens', base.wonderGardens),
  };
}

function syncHd2dAssetsToApp(app: NativeAppContext): void {
  const nativeStore = getNativeAssetStore();
  const hd2dStore = getHd2dAssetStore();
  app.assets = {
    ...nativeStore,
    images: hd2dStore.images,
    citySprites: buildHd2dCitySprites(nativeStore.citySprites),
    loadedCount: hd2dStore.loadedCount,
    totalCount: hd2dStore.totalCount,
    ready: hd2dStore.ready,
  };
}

function tickFx(app: NativeAppContext, dt: number): boolean {
  const fx = app.fx;
  fx.timeSec += dt;
  let visible = false;
  for (let i = fx.skyPillars.length - 1; i >= 0; i--) {
    fx.skyPillars[i].elapsed += dt;
    if (fx.skyPillars[i].elapsed >= fx.skyPillars[i].duration) fx.skyPillars.splice(i, 1);
  }
  for (let i = fx.floatTexts.length - 1; i >= 0; i--) {
    visible = true;
    fx.floatTexts[i].elapsed += dt;
    fx.floatTexts[i].y -= 36 * dt;
    if (fx.floatTexts[i].elapsed >= fx.floatTexts[i].duration) fx.floatTexts.splice(i, 1);
  }
  for (let i = fx.particles.length - 1; i >= 0; i--) {
    visible = true;
    const p = fx.particles[i];
    p.elapsed += dt;
    p.vy += p.gravity * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    if (p.elapsed >= p.duration) fx.particles.splice(i, 1);
  }
  if (fx.toast) { visible = true; fx.toast.elapsed += dt; if (fx.toast.elapsed >= fx.toast.duration) fx.toast = null; }
  if (fx.powerSurge) { visible = true; fx.powerSurge.elapsed += dt; if (fx.powerSurge.elapsed >= fx.powerSurge.duration) fx.powerSurge = null; }
  if (fx.screenFlashAlpha > 0) { visible = true; fx.screenFlashAlpha = Math.max(0, fx.screenFlashAlpha - dt * 2.4); }
  if (fx.screenShakeTimer > 0) fx.screenShakeTimer = Math.max(0, fx.screenShakeTimer - dt);
  return visible;
}

function collectCityAnchors(app: NativeAppContext): Hd2dCityAnchor[] {
  const tf = getDioramaViewportTransform(app);
  const navY = app.viewport.height - getBottomNavHeight(app);
  const w = app.viewport.width;
  const levels = app.state.settlementLevels;
  const zoomF = 0.8 + app.mapCamera.zoom * 0.2;
  const anchors: Hd2dCityAnchor[] = [];
  for (const a of DIORAMA_ANCHORS) {
    const isCap = a.id === 'capital';
    if (!isCap && (levels[a.id] ?? 0) <= 0) continue;
    const d = getDioramaSettlementPos(a.id, app.mapCamera.panX, app.mapCamera.panY, app.mapCamera.zoom);
    const sPos = dioramaToScreen(d.x, d.y, tf);
    if (sPos.x < -72 || sPos.x > w + 72 || sPos.y < -72 || sPos.y > navY + 48) continue;
    anchors.push({ id: a.id, x: sPos.x, y: sPos.y - (isCap ? 10 : 4) * app.mapCamera.zoom, isCapital: isCap, radius: (isCap ? 78 : 48) * zoomF, intensity: isCap ? 1.15 : 0.85 });
  }
  return anchors;
}

function collectSkyPillars(app: NativeAppContext): Hd2dSkyPillarInput[] {
  const pillars: Hd2dSkyPillarInput[] = [];
  const tf = getDioramaViewportTransform(app);
  const push = (id: SettlementId, elapsed: number, duration: number, color: string) => {
    const d = getDioramaSettlementPos(id, app.mapCamera.panX, app.mapCamera.panY, app.mapCamera.zoom);
    const s = dioramaToScreen(d.x, d.y, tf);
    pillars.push({ x: s.x, y: s.y, elapsed, duration, color });
  };
  if (app.state.mapPulseTimer > 0 && app.state.mapPulseSettlement) push(app.state.mapPulseSettlement, Math.max(0, 2 - app.state.mapPulseTimer), 2, '#fde047');
  for (const p of app.fx.skyPillars) push(p.settlement, p.elapsed, p.duration, p.color);
  return pillars;
}

export function mountHd2dRuntime(runtime: PixiRuntimeHandle, stage: Hd2dStage): Hd2dRuntimeBundle {
  if (activeBundle) return activeBundle;

  // Full native Retina DPR on all surfaces (zero resolution downgrade)
  const computeWorldDpr = (dpr: number) => dpr;
  const worldSurface = new CanvasTextureSurface(runtime.logicalW, runtime.logicalH, { dpr: computeWorldDpr(runtime.dpr), label: 'worldSurface' });
  const uiSurface = new CanvasTextureSurface(runtime.logicalW, runtime.logicalH, { dpr: runtime.dpr, label: 'uiSurface' });
  const battleArenaSurface = new CanvasTextureSurface(360, 168, { dpr: runtime.dpr, pixelArt: false, label: 'battleArenaSurface' });
  battleArenaSurface.sprite.visible = false;
  const sanctumSurface = new CanvasTextureSurface(runtime.logicalW, runtime.logicalH, { dpr: runtime.dpr, label: 'sanctumSurface' });
  const modalSurface = new CanvasTextureSurface(runtime.logicalW, runtime.logicalH, { dpr: runtime.dpr, label: 'modalSurface' });
  const tutorialSurface = new CanvasTextureSurface(runtime.logicalW, runtime.logicalH, { dpr: runtime.dpr, label: 'tutorialSurface' });

  const titleCoverSprite = new PIXI.Sprite(PIXI.Texture.EMPTY);
  titleCoverSprite.name = 'titleCoverSprite';
  titleCoverSprite.anchor.set(0.5);
  titleCoverSprite.visible = false;

  const syncTitleCover = (): boolean => {
    const tex = getPixiTexture('title_cover');
    if (!tex?.baseTexture || tex.baseTexture.destroyed) { titleCoverSprite.visible = false; return false; }
    if (titleCoverSprite.texture !== tex) {
      tex.baseTexture.scaleMode = PIXI.SCALE_MODES.LINEAR;
      titleCoverSprite.texture = tex;
    }
    const sc = Math.max(runtime.logicalW / (tex.width || 768), runtime.logicalH / (tex.height || 1376)) * 1.02;
    titleCoverSprite.scale.set(sc);
    titleCoverSprite.position.set(runtime.logicalW * 0.5, runtime.logicalH * 0.5 - 4);
    titleCoverSprite.visible = true;
    return true;
  };

  stage.worldLayer.addChild(worldSurface.sprite, titleCoverSprite);
  stage.uiLayer.addChild(uiSurface.sprite, battleArenaSurface.sprite);
  stage.sanctumLayer.addChild(sanctumSurface.sprite);
  stage.modalLayer.addChild(modalSurface.sprite);
  stage.tutorialLayer.addChild(tutorialSurface.sprite);

  const lightingRig = new Hd2dLightingRig(stage, { colorGrading: true, seasonsEnabled: true });

  // Decoupled lazy-loaded screen modules (JS-first background prefetch after Title boot -> 0ms first tab switch)
  let warMod: WarMod | null = null;
  let warPromise: Promise<WarMod | null> | null = null;
  let councilMod: CouncilDrawerMod | null = null;
  let councilPromise: Promise<CouncilDrawerMod | null> | null = null;
  let techMod: TechBundle | null = null;
  let techPromise: Promise<TechBundle | null> | null = null;
  let dossierMod: DossierMod | null = null;
  let dossierPromise: Promise<DossierMod | null> | null = null;
  let sanctumMod: SanctumBundle | null = null;
  let sanctumPromise: Promise<SanctumBundle | null> | null = null;
  let modalsMod: ModalsBundle | null = null;
  let modalsPromise: Promise<ModalsBundle | null> | null = null;
  let tabPrefetchPromise: Promise<unknown> | null = null;

  let interactionRev = 0;
  let lastTitleUiSig = '', lastUiSig = '', lastModalSig = '', lastTutorialSig = '', lastSanctumSig = '';
  let lastWorldMode: 'none' | 'title' | 'realm' = 'none';
  let techHitsForceDirty = true;
  let worldDrawAccum = 0, battleArenaAccum = 0, tutorialPulseAccum = 0, sanctumIdleAccum = 0;
  let pointerDownActive = false, recentZoomTimer = 0, recentSanctumFlipTimer = 0;
  let highMotionHoldUntilSec = 0, lastHighMotion = false, smoothedFps = 60;

  const markAllDirty = (): void => {
    interactionRev += 1;
    lastTitleUiSig = lastUiSig = lastModalSig = lastTutorialSig = lastSanctumSig = '';
    techHitsForceDirty = true;
    worldSurface.markDirty();
    uiSurface.markDirty();
    battleArenaSurface.markDirty();
    sanctumSurface.markDirty();
    modalSurface.markDirty();
    tutorialSurface.markDirty();
    if (activeBundle) activeBundle.app.dirty = true;
  };

  const ensureWar = (triggerArt = true) => {
    const p = (warPromise ??= import('../native/screens/warDrawer')
      .then((m) => { warMod = m; markAllDirty(); return m; })
      .catch((err) => { warPromise = null; console.warn('[HD2D] warDrawer load failed:', err); return null; }));
    if (triggerArt) void p.then(() => { void preloadWarHd2dAssets(() => { syncHd2dAssetsToApp(app); markAllDirty(); }); });
    return p;
  };
  const ensureCouncil = () =>
    (councilPromise ??= import('../native/screens/councilDrawer')
      .then((m) => { councilMod = m; markAllDirty(); return m; })
      .catch((err) => { councilPromise = null; console.warn('[HD2D] councilDrawer load failed:', err); return null; }));
  const ensureTech = () =>
    (techPromise ??= Promise.all([
      import('../native/screens/techDrawer'),
      import('./techGpuScroller'),
    ])
      .then(([tech, scrollerMod]) => {
        techMod = { tech, scroller: new scrollerMod.TechGpuScroller(stage) };
        markAllDirty();
        return techMod;
      })
      .catch((err) => { techPromise = null; console.warn('[HD2D] tech bundle load failed:', err); return null; }));
  const ensureDossier = () =>
    (dossierPromise ??= import('../native/screens/dossierModal')
      .then((m) => { dossierMod = m; markAllDirty(); return m; })
      .catch((err) => { dossierPromise = null; console.warn('[HD2D] dossierModal load failed:', err); return null; }));
  const ensureSanctum = () => (sanctumPromise ??= Promise.all([
    import('../native/screens/packSanctum'),
    import('./hd2dCardFx'),
  ])
    .then(([sanctum, fxMod]) => {
      const cardFx = new fxMod.Hd2dCardFxLayer(stage);
      sanctumMod = { sanctum, cardFx };
      if (activeBundle) activeBundle.cardFx = cardFx;
      markAllDirty();
      return sanctumMod;
    })
    .catch((err) => { sanctumPromise = null; console.warn('[HD2D] sanctum bundle load failed:', err); return null; }));
  const ensureModals = () => (modalsPromise ??= Promise.all([
    import('../native/screens/subModals'),
    import('../native/screens/tutorialSpotlight'),
  ])
    .then(([subModals, tutorial]) => {
      modalsMod = { subModals, tutorial };
      markAllDirty();
      return modalsMod;
    })
    .catch((err) => { modalsPromise = null; console.warn('[HD2D] modals bundle load failed:', err); return null; }));
  // Preload lightweight JS tab modules (~84 KB gzip total) BEFORE multi-MB PNG waves so first tab switch is instant (<16ms)!
  const prefetchTabModules = () =>
    (tabPrefetchPromise ??= Promise.allSettled([
      ensureCouncil(),
      ensureTech(),
      ensureWar(false),
      ensureSanctum(),
      ensureDossier(),
      ensureModals(),
    ]));
  const prefetchRealmAssets = () => {
    void prefetchTabModules().finally(() => {
      void preloadRealmHd2dAssets(() => { syncHd2dAssetsToApp(app); markAllDirty(); }).then(() => {
        void preloadWarHd2dAssets(() => { syncHd2dAssetsToApp(app); markAllDirty(); });
      });
    });
  };

  stage.onResize((w, h, dpr) => {
    worldSurface.resize(w, h, computeWorldDpr(dpr));
    uiSurface.resize(w, h, dpr);
    sanctumSurface.resize(w, h, dpr);
    modalSurface.resize(w, h, dpr);
    tutorialSurface.resize(w, h, dpr);
    techMod?.scroller.invalidate();
    sanctumMod?.cardFx.resize(w, h);
  });

  const engine = new GameEngine();
  const settings = loadSettings();
  settings.lang = normalizeLang(settings.lang);
  setGlobalLang(settings.lang);
  engine.state.lang = settings.lang;
  engine.state.timeScale = settings.timeScale;
  nativeAudio.setBgmMuted(settings.bgmMuted);
  nativeAudio.setSfxMuted(settings.muted);
  nativeAudio.startBgm('title');

  const savedEnvelope = loadGameEnvelope(createInitialState());
  const hits = new LayeredHitManager();
  const scrolls = new LayeredScrollManager();
  const guideCard = buildHeroicCard(HEROIC_SPIRITS.find((h) => h.id === 'herodotus') ?? HEROIC_SPIRITS[0], false, 38);

  let lastAutoSaveAt = Date.now();
  let lastBattleClashTime = 0, lastBattleUltPlayed = false, lastBattleFinishPlayed = false;
  let lastCrisisSoundId = '', prevPackStage: PackModalState['stage'] = 'idle', prevFlippedMask = '';
  let titleBasePacks = engine.state.packsAvailable, titleBaseGold = engine.state.gold;
  let titleDailyPromptedDate: string | null = null, suppressNextTitleAutoFlow = false;

  const app: NativeAppContext = {
    engine, state: engine.state, lang: settings.lang, settings, savedEnvelope,
    assets: getNativeAssetStore(), audio: nativeAudio, hits, scrolls,
    safe: getSafeMetrics(runtime.logicalW, runtime.logicalH),
    viewport: { width: runtime.logicalW, height: runtime.logicalH, dpr: runtime.dpr },
    screenMode: 'title', activeTab: 'realm', councilSubTab: 'seats', selectedFormation: 'phalanx',
    mapCamera: { panX: 0, panY: 0, zoom: settings.mapZoom || 1, seasonPhase: 0 },
    packModal: { open: false, stage: 'idle', stageTimer: 0, burstRarity: 'A', justRevealedIdx: -1, dealAnimTimer: 0, multiMode: false },
    dossierCardId: null, activeModal: null,
    tutorial: { step: -1, cardInspectUid: null, guideCard },
    fx: { timeSec: 0, skyPillars: [], floatTexts: [], particles: [], toast: null, powerSurge: null, screenFlashAlpha: 0, screenFlashColor: '#fffbeb', screenShakeTimer: 0, screenShakeAmp: 0 },
    dirty: true,

    markDirty() {
      app.dirty = true;
      worldSurface.markDirty(); uiSurface.markDirty(); modalSurface.markDirty(); tutorialSurface.markDirty();
    },
    openTab(tab: NativeMainTab) {
      if (tab === 'packs') { app.openPackModal(); return; }
      if (app.packModal.open) app.closePackModal();
      if (tab === 'war') void ensureWar(true);
      else if (tab === 'council') void ensureCouncil();
      else if (tab === 'tech') void ensureTech();
      if (app.activeTab !== tab) {
        app.activeTab = tab;
        app.fx.floatTexts.length = 0;
        app.fx.skyPillars.length = 0;
        app.audio.playTabSwitch();
      }
      markAllDirty();
    },
    openPackModal(initialStage?: PackModalState['stage']) {
      void ensureSanctum();
      app.packModal.open = true;
      app.packModal.stage = initialStage ?? (app.state.lastPull ? 'cards' : 'idle');
      app.packModal.stageTimer = 0;
      app.audio.playTabSwitch();
      markAllDirty();
    },
    closePackModal() {
      app.packModal.open = false;
      app.packModal.stage = 'idle';
      app.tutorial.cardInspectUid = null;
      modalsMod?.tutorial.clearPackCardRects();
      sanctumMod?.cardFx.clear();
      prevPackStage = 'idle';
      prevFlippedMask = '';
      markAllDirty();
    },
    openDossier(cardUid: string | null) {
      if (cardUid) { void ensureDossier(); app.scrolls.reset('dossier'); app.tutorial.cardInspectUid = null; }
      app.dossierCardId = cardUid;
      interactionRev += 1;
      modalSurface.markDirty(); tutorialSurface.markDirty(); app.dirty = true;
    },
    openModal(modal: NativeModalState) {
      void ensureModals();
      app.activeModal = modal;
      app.scrolls.reset(`modal:${modal.kind}`);
      interactionRev += 1;
      modalSurface.markDirty(); tutorialSurface.markDirty(); app.dirty = true;
    },
    closeModal() {
      const closed = app.activeModal?.kind;
      app.activeModal = null;
      if (closed === 'victory' && app.state.victoryBannerId) app.engine.dismissVictoryBanner();
      if (closed === 'techUnlock' && app.state.recentTechUnlock) app.engine.clearRecentTechUnlock();
      interactionRev += 1;
      worldSurface.markDirty(); modalSurface.markDirty(); tutorialSurface.markDirty(); app.dirty = true;
    },
    triggerSkyPillar(settlement: SettlementId, color = '#fde047', label?: string) {
      app.fx.skyPillars.push({ id: nextFxId++, settlement, color, label, elapsed: 0, duration: 2.0 });
      if (label) app.engine.focusConstructionFx(settlement, { en: label, zh: label, es: label });
      worldSurface.markDirty(); app.dirty = true;
    },
    spawnFloatText(x: number, y: number, text: string, color = '#fde047', scale = 1) {
      app.fx.floatTexts.push({ id: nextFxId++, x, y, text, color, scale, elapsed: 0, duration: 1.15 });
      tutorialSurface.markDirty(); app.dirty = true;
    },
    spawnParticles(x: number, y: number, count: number, colors: readonly string[] = ['#fef08a', '#f59e0b', '#ffffff'], spread = 160) {
      for (let i = 0; i < count; i++) {
        const ang = Math.random() * Math.PI * 2, spd = 40 + Math.random() * spread;
        app.fx.particles.push({ x, y, vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd - 40, size: 3 + Math.random() * 4, color: colors[i % colors.length], elapsed: 0, duration: 0.55 + Math.random() * 0.45, gravity: 240, shape: i % 3 === 0 ? 'diamond' : 'circle' });
      }
      tutorialSurface.markDirty(); app.dirty = true;
    },
    showToast(text: string, color = 'rgba(251, 191, 36, 0.7)', durationSec = 2.2) {
      app.fx.toast = { text, color, elapsed: 0, duration: durationSec };
      tutorialSurface.markDirty(); app.dirty = true;
    },
    showPowerSurge(delta: number, label?: string) {
      if (delta === 0 && !label) return;
      app.fx.powerSurge = { delta, label: label ?? app.tr('fx.power_surge', { delta: Math.round(delta) }), elapsed: 0, duration: 1.65 };
      tutorialSurface.markDirty(); app.dirty = true;
    },
    saveNow(showFeedback = false) {
      if (app.screenMode !== 'game') {
        const dp = Math.max(0, app.state.packsAvailable - titleBasePacks), dg = Math.max(0, app.state.gold - titleBaseGold);
        if (dp > 0 || dg > 0) {
          app.state.packsAvailable = titleBasePacks; app.state.gold = titleBaseGold;
          if (app.savedEnvelope?.state) {
            app.savedEnvelope.state.packsAvailable += dp; app.savedEnvelope.state.gold += dg;
            const u = saveGameState(app.savedEnvelope.state, app.savedEnvelope.savedAt);
            if (u) app.savedEnvelope = u;
          } else queuePendingTitleRewards(dp, dg);
        }
        return;
      }
      const env = saveGameState(app.state);
      if (env) {
        app.savedEnvelope = env;
        lastAutoSaveAt = env.savedAt;
        if (showFeedback) {
          const d = new Date(env.savedAt);
          const ts = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}:${String(d.getSeconds()).padStart(2, '0')}`;
          app.showToast(app.tr('settings.saved_at', { time: ts }), 'rgba(74, 222, 128, 0.85)', 1.8);
        }
      }
    },
    persistSettings() { saveSettings(app.settings); },
    setLang(lang: Lang) {
      const norm = normalizeLang(lang);
      app.lang = norm; app.settings.lang = norm; app.state.lang = norm;
      setGlobalLang(norm); app.engine.setLang(norm); app.persistSettings(); markAllDirty();
    },
    startGame(forceNew = false, origin: CivOriginId = 'river_cradle') {
      prefetchRealmAssets();
      let showOffline: { elapsedSec: number; gold: number; science: number; pop: number } | null = null;
      if (!forceNew && app.savedEnvelope) {
        app.engine.state = app.savedEnvelope.state;
        app.state = app.engine.state;
        app.engine.recomputeDerived();
        showOffline = computeOfflineEarnings(app.savedEnvelope.savedAt, app.engine.getRates());
      } else {
        app.engine.state = createInitialState(origin);
        app.state = app.engine.state;
        consumePendingTitleRewards(app);
        app.engine.recomputeDerived();
      }
      if (!app.state.rivalBoard.length) app.state.rivalBoard = generateRivalBoard(app.state.ageIndex, app.engine.getArmyPower(), app.state.dynastyCount ?? 0);
      app.state.lang = app.lang; app.state.timeScale = app.settings.timeScale;
      app.activeTab = 'realm'; app.packModal.open = false; app.dossierCardId = null; app.activeModal = null; app.screenMode = 'game';
      if (forceNew || !app.settings.tutorialDone) app.tutorial.step = 0;
      else if (showOffline) { app.openModal({ kind: 'offline', reward: showOffline }); app.tutorial.step = -1; }
      else app.tutorial.step = -1;
      app.audio.unlock(); app.audio.switchBgm('realm'); app.saveNow(false); markAllDirty();
    },
    triggerRewardedAd(placement: AdPlacement, onReward: () => void, meta?: AdRewardMeta) {
      app.audio.pauseForAd();
      showWebRewardedAd(
        placement,
        () => {
          app.audio.resumeAfterAd(); onReward(); app.audio.playQuestClaim(); app.saveNow(false);
          app.showToast(meta?.title ?? app.tr('ad_result.success_title'), 'rgba(74, 222, 128, 0.9)');
          markAllDirty();
        },
        (status) => {
          if (status !== 'completed') {
            app.audio.resumeAfterAd();
            app.showToast(app.tr(status === 'interrupted' ? 'ad_result.cancelled_title' : 'ad_result.failed_title'), 'rgba(251, 191, 36, 0.88)');
            markAllDirty();
          }
        }
      );
    },
    isWorldTimeFlowing() {
      return app.screenMode === 'game' && app.activeTab === 'realm' && app.tutorial.step < 0 && !app.packModal.open && !app.dossierCardId && !app.activeModal && !app.state.recentTechUnlock;
    },
    t: (bi: BiText | string) => i18nT(bi, app.lang),
    tr: (key: string, params?: Record<string, string | number>) => i18nTr(key, params, app.lang),
    getPortraitCanvas: getUnifiedPortraitCanvas,
  };

  activeBundle = { app, runtime, stage, lightingRig, cardFx: null };
  syncHd2dAssetsToApp(app);

  // Phase 1 priority art preload (Title + core portrait atlases + capitals),
  // plus early JS-first tab module prefetch (~84 KB gzip) so switching tabs never stalls!
  setTimeout(() => { void prefetchTabModules(); }, 150);
  void preloadHd2dAssets(() => { syncHd2dAssetsToApp(app); markAllDirty(); }).then(() => {
    fallbackPortraitCache.clear();
    clearPixelPortraitCache();
    syncHd2dAssetsToApp(app);
    markAllDirty();
    void prefetchTabModules();
  });

  app.engine.subscribe(() => { app.dirty = true; });

  // Input handling
  let draggingMap = false;
  const canManipulateMap = () =>
    app.screenMode === 'game' && app.activeTab === 'realm' && !app.activeModal && !app.packModal.open && !app.dossierCardId;

  bindInputEvents(runtime.canvas, {
    onAnyGesture: () => { app.audio.unlock(); app.audio.startBgm(app.screenMode === 'title' ? 'title' : 'realm'); },
    onPointerDown: (x, y) => {
      pointerDownActive = true;
      app.audio.unlock(); app.audio.startBgm(app.screenMode === 'title' ? 'title' : 'realm');
      draggingMap = !app.scrolls.beginDrag(x, y) && canManipulateMap() && !(modalsMod?.tutorial.isTutorialSpotlightActive(app) ?? false);
    },
    onPointerMove: (_x, _y, dx, dy) => {
      if (app.scrolls.dragBy(dy)) { uiSurface.markDirty(); modalSurface.markDirty(); app.dirty = true; return; }
      if (draggingMap) { handleRealmMapDrag(dx, dy, app); worldSurface.markDirty(); app.dirty = true; }
    },
    onPointerUp: (_x, _y, _id, _w, _vx, vy) => { pointerDownActive = false; app.scrolls.endDrag(vy); draggingMap = false; },
    onTap: (x, y) => { setRealmTapPoint(x, y); hits.syncComposed(); if (app.hits.dispatchTap(x, y)) markAllDirty(); },
    onPinchZoom: (factor, cx, cy) => {
      if (!canManipulateMap()) return;
      recentZoomTimer = 0.35; handleRealmMapZoom(factor, cx, cy, app); worldSurface.markDirty(); app.dirty = true;
    },
    onWheel: (deltaY, x, y) => {
      if (app.scrolls.wheelBy(x, y, deltaY)) { uiSurface.markDirty(); modalSurface.markDirty(); app.dirty = true; }
      else if (canManipulateMap()) {
        recentZoomTimer = 0.35; handleRealmMapZoom(deltaY < 0 ? 1.06 : 0.94, x, y, app); worldSurface.markDirty(); app.dirty = true;
      }
    },
  });

  registerLifecycle(
    () => { app.audio.handleAppHide(); app.saveNow(false); },
    () => { app.audio.handleAppShow(); markAllDirty(); }
  );

  if (typeof window !== 'undefined') {
    const syncWebResize = () => {
      const next = stage.resize();
      app.viewport = { width: next.logicalW, height: next.logicalH, dpr: next.dpr };
      app.safe = getSafeMetrics(next.logicalW, next.logicalH);
      markAllDirty();
    };
    window.addEventListener('resize', syncWebResize);
    if (typeof ResizeObserver !== 'undefined') new ResizeObserver(syncWebResize).observe(runtime.canvas.parentElement ?? runtime.canvas);
    window.addEventListener('pagehide', () => app.saveNow(false));
  }

  const openQaScreen = (screen: QaScreenName): boolean => {
    app.tutorial.step = -1; app.tutorial.cardInspectUid = null; app.dossierCardId = null; app.activeModal = null;
    app.packModal.open = false; app.packModal.stage = 'idle'; app.state.recentTechUnlock = null; app.state.fxBanner = null;
    app.fx.toast = null; app.fx.powerSurge = null; app.fx.floatTexts.length = 0; app.fx.skyPillars.length = 0;

    if (screen === 'title') { app.screenMode = 'title'; app.audio.switchBgm('title'); markAllDirty(); return true; }
    if (screen === 'daily_checkin') {
      app.screenMode = 'title'; app.audio.switchBgm('title'); app.settings.todayCheckedIn = false;
      app.openModal({ kind: 'daily_checkin', day: 2, streak: 1, alreadyClaimed: false }); markAllDirty(); return true;
    }

    prefetchRealmAssets();
    if (app.screenMode !== 'game') { app.screenMode = 'game'; app.audio.switchBgm('realm'); }
    if (!app.state.rivalBoard.length) app.state.rivalBoard = generateRivalBoard(app.state.ageIndex, app.engine.getArmyPower(), app.state.dynastyCount ?? 0);

    switch (screen) {
      case 'realm': app.activeTab = 'realm'; app.state.liveBattle = null; break;
      case 'pack_foil':
        void ensureSanctum();
        app.activeTab = 'realm'; app.state.lastPull = null; app.state.lastPullFlipped = []; app.state.lastPackJackpot = false; app.state.lastMultiPullSummary = null;
        app.packModal.open = true; app.packModal.stage = 'idle'; app.packModal.stageTimer = 0; break;
      case 'pack_reveal':
        void ensureSanctum();
        app.activeTab = 'realm';
        if (!app.state.lastPull?.length) { if (app.state.packsAvailable <= 0) app.state.packsAvailable = 5; app.engine.openPack(); }
        if (app.state.lastPull) { assignPackVisualVariety(app.state.lastPull); app.state.lastPullFlipped = app.state.lastPull.map(() => true); }
        app.packModal.open = true; app.packModal.stage = 'cards'; app.packModal.dealAnimTimer = 5; app.packModal.justRevealedIdx = -1; break;
      case 'dossier': {
        void ensureCouncil();
        void ensureDossier();
        app.activeTab = 'council';
        const target = app.state.livingRoster[0] ?? app.state.heroicSpirits[0] ?? buildHeroicCard(HEROIC_SPIRITS[0], false, 24);
        if (!app.state.livingRoster.includes(target) && !app.state.heroicSpirits.includes(target)) app.state.livingRoster.unshift(target);
        app.openDossier(target.uid); break;
      }
      case 'council_living': void ensureCouncil(); app.activeTab = 'council'; app.councilSubTab = 'seats'; app.scrolls.reset('drawer:council:seats'); break;
      case 'council_spirits': void ensureCouncil(); app.activeTab = 'council'; app.councilSubTab = 'pantheon'; app.scrolls.reset('drawer:council:pantheon'); break;
      case 'council_bonds': void ensureCouncil(); app.activeTab = 'council'; app.councilSubTab = 'bonds'; app.scrolls.reset('drawer:council:bonds'); break;
      case 'tech': void ensureTech(); app.activeTab = 'tech'; app.scrolls.reset('drawer:tech'); break;
      case 'war':
        void ensureWar(true);
        app.activeTab = 'war'; app.state.liveBattle = null; app.engine.syncRivalBoardScale(); app.scrolls.reset('drawer:war'); break;
      case 'war_battle': {
        void ensureWar(true);
        app.activeTab = 'war'; app.engine.syncRivalBoardScale();
        if (!app.state.heroicSpirits.length) {
          const tpl = HEROIC_SPIRITS.find((h) => h.id === 'leonidas') ?? HEROIC_SPIRITS.find((h) => h.rarity === 'SS')!;
          app.state.heroicSpirits.push(buildHeroicCard(tpl, true));
        }
        const rival = app.state.rivalBoard.find((r) => r.isGreatEmpire && !r.conquered) ?? app.state.rivalBoard.find((r) => !r.conquered) ?? app.state.rivalBoard[0];
        if (rival) {
          rival.conquered = false; app.state.warOrders = Math.max(1, app.state.warOrders);
          const b = app.engine.startLiveBattle(rival.id, app.selectedFormation);
          if (b) {
            b.elapsed = 4.2; b.enemyHp = Math.round(b.enemyMaxHp * 0.72); b.yourHp = Math.round(b.yourMaxHp * 0.84);
            b.enemyUltGauge = 88; b.enemyWindupTimer = 1.4; b.skillCharge = 100; b.allySkillVfxType = 'dragon_slash';
            app.engine.triggerBattleActiveSkill(true); b.hitStopTimer = 0; b.skillCutinTimer = 1.42;
          }
        }
        break;
      }
      case 'settings': app.activeTab = 'realm'; app.openModal({ kind: 'settings' }); break;
      case 'policy': app.activeTab = 'council'; app.openModal({ kind: 'policy' }); break;
      case 'settlement': app.activeTab = 'realm'; app.openModal({ kind: 'settlement', settlementId: 'capital' }); break;
      case 'crisis': app.activeTab = 'realm'; app.state.activeCrisis ??= CRISIS_EVENTS[0]; app.openModal({ kind: 'crisis' }); break;
      case 'tech_unlock': case 'tech_discovery': app.activeTab = 'tech'; app.openModal({ kind: 'techUnlock', tech: TECH_NODES[0] }); break;
      case 'tech_focus_map': app.activeTab = 'realm'; app.state.settlementLevels.granary_town = Math.max(1, app.state.settlementLevels.granary_town); focusSettlementOnMap(app, 'granary_town', TECH_NODES[0].mapUnlockLabel); break;
      case 'offline': app.activeTab = 'realm'; app.openModal({ kind: 'offline', reward: { elapsedSec: 7200, gold: 1240, science: 680, pop: 420 } }); break;
      case 'spirit_ascension': {
        app.activeTab = 'realm'; app.state.liveBattle = null;
        let sp = app.state.heroicSpirits.find((c) => c.templateId === 'newton') ?? app.state.heroicSpirits[0] ?? null;
        if (!sp) {
          sp = buildHeroicCard(HEROIC_SPIRITS.find((h) => h.id === 'newton') ?? HEROIC_SPIRITS[0], true);
          app.state.heroicSpirits.push(sp);
          if (sp.templateId && !app.state.everOwnedTemplateIds.includes(sp.templateId)) app.state.everOwnedTemplateIds.push(sp.templateId);
        }
        app.openModal({ kind: 'spirit_ascension', spiritUid: sp.uid }); break;
      }
      case 'tutorial': app.activeTab = 'realm'; app.tutorial.step = 0; break;
      default: return false;
    }
    markAllDirty();
    return true;
  };

  if (typeof window !== 'undefined') {
    (window as unknown as Record<string, unknown>).__nativeTest = {
      getApp: () => app,
      getEngineInfo: (): Hd2dEngineInfo => ({
        renderer: 'pixi-webgl-hd2d', pixiVersion: runtime.pixiVersion,
        pixelPortraitsLoaded: arePixelPortraitsLoaded(), pixelCapitalLoaded: Boolean(getRawImage('pixel_capital_hd2d')),
        dpr: runtime.dpr, logicalW: runtime.logicalW, logicalH: runtime.logicalH, isTikTok: runtime.isTikTok,
        layers: [...HD2D_LAYER_NAMES],
        surfaceVersions: { world: worldSurface.version, ui: uiSurface.version, sanctum: sanctumSurface.version, modal: modalSurface.version, tutorial: tutorialSurface.version },
      }),
      getPerfStats: (): Hd2dPerfStats => ({
        worldUploads: worldSurface.version, uiUploads: uiSurface.version, sanctumUploads: sanctumSurface.version,
        modalUploads: modalSurface.version, tutorialUploads: tutorialSurface.version,
        fps: Math.round(smoothedFps), highMotion: lastHighMotion, hasColorMatrixFilter: lightingRig.hasColorMatrixFilter(),
        preserveDrawingBuffer: runtime.preserveDrawingBuffer, worldDpr: worldSurface.dpr, uiDpr: uiSurface.dpr,
        titleCoverWebGL: titleCoverSprite.visible,
        techBandUploads: techMod?.scroller.bandUploads ?? 0, techBandCount: techMod?.scroller.cachedBandCount ?? 0,
        techScrollerVisible: techMod?.scroller.isVisible ?? false, bgmTrack: app.audio.getCurrentBgmTrack(),
      }),
      getHits: () => { hits.syncComposed(); return app.hits.getHits().map((h) => ({ id: h.id, x: h.x, y: h.y, w: h.w, h: h.h })); },
      tapHit: (id: string) => { hits.syncComposed(); const h = app.hits.getHits().find((r) => r.id === id); if (!h) return false; h.onTap(); markAllDirty(); return true; },
      tapXY: (x: number, y: number) => { setRealmTapPoint(x, y); hits.syncComposed(); const ok = app.hits.dispatchTap(x, y); if (ok) markAllDirty(); return ok; },
      openTab: (tab: NativeMainTab) => app.openTab(tab),
      startGame: (forceNew = false) => app.startGame(forceNew),
      openScreen: (name: QaScreenName) => { suppressNextTitleAutoFlow = true; return openQaScreen(name); },
      getTitleLayout: () => getTitleLayout(app),
      setLang: (lang: Lang) => app.setLang(lang),
      startPackOpen: (multi = 1) => { void ensureSanctum().then((m) => m?.sanctum.startPackOpenSequence(app, multi)); },
    };
  }

  const computeUiSig = (): string => {
    const s = app.state, rates = app.engine.getRates(), army = Math.round(app.engine.getArmyPower());
    let cityHash = 0;
    for (const k in s.settlementLevels) {
      const id = k as SettlementId;
      cityHash = (cityHash * 31 + (s.settlementLevels[id] ?? 0) * 17 + (s.settlementUpgrades?.[id] ?? 1) * 7 + (s.cityFocus?.[id] ?? 'b').charCodeAt(0)) | 0;
    }
    const b = s.liveBattle;
    const battleKey =
      app.activeTab === 'war' && b
        ? `b:${b.finished ? `fin:${Math.floor(app.fx.timeSec * 15)}` : Math.floor(app.fx.timeSec * 30)}:${b.formation}:${b.skillCastCount}:${b.enemyUltTriggerCount}:${b.enemyWindupTimer > 0 ? 1 : 0}`
        : app.activeTab === 'war' && warMod ? `wm:${Math.floor(app.fx.timeSec * 15)}`
        : app.activeTab === 'council' && councilMod && app.councilSubTab === 'seats' && app.engine.getCouncilResonancePairs().length > 0 ? `cr:${Math.floor(app.fx.timeSec * 15)}` : '';
    const scrollPrefix = app.activeTab === 'council' ? 'drawer:council:' : app.activeTab === 'war' ? 'drawer:war' : '';
    return [
      interactionRev, app.viewport.width, app.viewport.height, app.lang, app.activeTab, app.councilSubTab, app.selectedFormation,
      app.isWorldTimeFlowing() ? 0 : 1, s.ageIndex, Math.floor(s.year), s.eraScore, s.timeScale,
      getDominantSeason(getEffectiveSeasonPhase(app)), s.goldenAgeSec > 0 ? Math.floor(s.goldenAgeSec) : 0,
      formatNum(s.population), formatNum(s.gold), formatNum(s.science), formatNum(s.culture), formatNum(army),
      formatNum(rates.goldPerSec), formatNum(rates.sciPerSec), formatNum(rates.culturePerSec),
      s.unlockedCivPolicyIds.length, Math.floor(s.goldenAgeProgress), s.happinessFestivalSec > 0 ? Math.floor(s.happinessFestivalSec) : 0,
      s.victoryClaimedIds.length, s.packsAvailable, s.onlinePacksReady, s.warOrders, s.activeCrisis?.id ?? '',
      s.claimedQuestIds.length, s.unlockedTechIds.length, s.eurekaTechIds.length, s.builtWonderIds.length,
      s.livingRoster.length, s.heroicSpirits.length, s.activeBattleSpiritUid ?? '', s.everOwnedTemplateIds.length, s.totalTrainCount, s.conqueredCount,
      Object.values(s.activePolicies ?? {}).join(','), Object.values(s.council ?? {}).join(','), cityHash,
      s.rivalBoard.map((r) => `${r.conquered ? 1 : 0}${r.diplomacy?.tradeActive ? 1 : 0}${r.diplomacy?.researchPact ? 1 : 0}${r.diplomacy?.attitude?.[0] ?? 'g'}${Math.ceil(r.diplomacy?.tributeCooldownSec ?? 0)}:${Math.floor((r.diplomacy?.threat ?? 0) / 10)}`).join(','),
      s.ideologyId ?? '', s.civOrigin ?? '', s.dynastyCount ?? 0,
      app.tutorial.step, app.activeModal?.kind ?? '', app.dossierCardId ?? '', app.settings.lastCheckInDate ?? '', app.assets.loadedCount,
      battleKey, scrollPrefix ? scrolls.getSignature(scrollPrefix) : '',
    ].join('|');
  };

  const computeModalSig = (): string => {
    const m = app.activeModal, s = app.state;
    let mDetail = m?.kind ?? '';
    if (m?.kind === 'settings') mDetail = `set:${m.confirmResetArmed ? 1 : 0}:${m.feedbackMsg ?? ''}:${app.settings.bgmMuted ? 1 : 0}:${app.settings.muted ? 1 : 0}:${app.settings.timeScale}:${app.settings.seasonMode}:${app.mapCamera.zoom.toFixed(2)}`;
    else if (m?.kind === 'settlement') mDetail = `st:${m.settlementId}:${s.settlementLevels[m.settlementId]}:${s.settlementUpgrades?.[m.settlementId] ?? 1}:${s.cityFocus?.[m.settlementId] ?? 'b'}:${Math.ceil(s.cityProjectCdSec?.festival ?? 0)}:${Math.ceil(s.cityProjectCdSec?.symposium ?? 0)}:${Math.ceil(s.cityProjectCdSec?.muster ?? 0)}:${formatNum(s.gold)}:${formatNum(s.science)}:${s.builtWonderIds.length}`;
    else if (m?.kind === 'daily_checkin') mDetail = `dc:${m.day}:${m.streak}:${m.alreadyClaimed ? 1 : 0}:${m.notice ?? ''}`;
    else if (m?.kind === 'seatPicker') mDetail = `sp:${m.seatId}:${s.livingRoster.length}:${s.heroicSpirits.length}`;
    else if (m?.kind === 'spiritPicker') mDetail = `bs:${s.activeBattleSpiritUid ?? ''}:${s.heroicSpirits.length}`;
    else if (m?.kind === 'originPicker') mDetail = `op:${m.mode}:${m.selectedOrigin ?? 'river_cradle'}:${s.dynastyCount ?? 0}`;
    else if (m?.kind === 'policy') mDetail = `pol:${m.subTab ?? 'trees'}:${s.ideologyId ?? ''}:${Object.values(s.activePolicies ?? {}).join(',')}:${s.unlockedCivPolicyIds.length}:${formatNum(s.culture)}:${s.unlockedTechIds.length}`;
    else if (m?.kind === 'victory') mDetail = `vic:${s.victoryBannerId ?? ''}:${s.victoryClaimedIds.length}:${s.dynastyCount ?? 0}:${s.conqueredCount}:${s.unlockedTechIds.length}:${s.unlockedCivPolicyIds.length}:${s.builtWonderIds.length}:${s.heroicSpirits.length}`;
    else if (m?.kind === 'crisis') mDetail = `cr:${s.activeCrisis?.id ?? ''}:${formatNum(s.gold)}`;
    else if (m?.kind === 'techUnlock') mDetail = `tu:${m.tech.id}`;
    else if (m?.kind === 'spirit_ascension') mDetail = `sa:${m.spiritUid}:${Math.floor(app.fx.timeSec * 15)}`;

    const dc = app.dossierCardId
      ? s.livingRoster.find((c) => c.uid === app.dossierCardId) ?? s.heroicSpirits.find((c) => c.uid === app.dossierCardId) ?? s.lastPull?.find((c) => c.uid === app.dossierCardId)
      : null;
    const dDetail = dc ? `dos:${dc.uid}:lv${dc.level}:sh${dc.shards ?? 0}:ls${dc.lifespan}:ext${s.adExtendReignLeft}:${s.activeBattleSpiritUid ?? ''}:${Math.round(s.gold)}` : (app.dossierCardId ?? '');
    return `${interactionRev}|${app.viewport.width}x${app.viewport.height}|${app.lang}|${app.screenMode}|${app.assets.loadedCount}|${mDetail}|${dDetail}|${scrolls.getSignature('modal:')}${scrolls.getSignature('dossier')}`;
  };

  let lastRenderTs = 0;
  const frame = (tsMs: number) => {
    const nowSec = tsMs / 1000;
    const highMotionNow =
      pointerDownActive || draggingMap || recentZoomTimer > 0 || scrolls.hasActiveMotion() ||
      app.fx.particles.length > 0 || app.fx.floatTexts.length > 0 || app.fx.screenShakeTimer > 0 || app.fx.screenFlashAlpha > 0.01 || Boolean(app.fx.powerSurge) ||
      (app.screenMode === 'game' && (
        (app.packModal.open && (Boolean(sanctumMod?.sanctum.isPackSanctumAnimating(app)) || recentSanctumFlipTimer > 0 || Boolean(sanctumMod?.cardFx.hasActiveBurst()))) ||
        (app.activeTab === 'war' && Boolean(app.state.liveBattle && !app.state.liveBattle.finished)) ||
        (app.activeTab === 'realm' && !app.packModal.open && (app.state.mapPulseTimer > 0 || app.fx.skyPillars.length > 0))
      ));
    if (highMotionNow) highMotionHoldUntilSec = Math.max(highMotionHoldUntilSec, nowSec + 0.25);
    lastHighMotion = highMotionNow || nowSec < highMotionHoldUntilSec;

    const dt = lastRenderTs > 0 ? Math.min(0.05, Math.max(0.001, (tsMs - lastRenderTs) / 1000)) : 0.016;
    lastRenderTs = tsMs;
    smoothedFps = smoothedFps * 0.88 + Math.min(60, 1 / dt) * 0.12;
    if (recentZoomTimer > 0) recentZoomTimer = Math.max(0, recentZoomTimer - dt);
    if (recentSanctumFlipTimer > 0) recentSanctumFlipTimer = Math.max(0, recentSanctumFlipTimer - dt);

    app.state = app.engine.state;
    const flowing = app.isWorldTimeFlowing();
    const battleOnScreen = app.screenMode === 'game' && app.activeTab === 'war' && !app.packModal.open && !app.activeModal && !app.dossierCardId;
    if (app.screenMode === 'game') app.engine.tick(dt, flowing, battleOnScreen);

    if (app.state.recentTechUnlock && app.activeModal?.kind !== 'techUnlock') app.openModal({ kind: 'techUnlock', tech: app.state.recentTechUnlock });
    if (app.screenMode === 'game' && app.state.victoryBannerId && !app.activeModal && !app.packModal.open && !app.state.liveBattle) {
      app.audio.playJackpot(); app.openModal({ kind: 'victory' });
    }
    if (app.screenMode === 'game' && app.state.newlyAscendedSpiritUid && !app.settings.firstSpiritGuideShown && !app.activeModal && !app.packModal.open && !app.dossierCardId && !app.state.liveBattle && app.tutorial.step < 0) {
      const uid = app.state.newlyAscendedSpiritUid;
      if (app.state.heroicSpirits.some((c) => c.uid === uid)) { app.audio.playEraUp(); app.openModal({ kind: 'spirit_ascension', spiritUid: uid }); }
      else app.engine.clearNewlyAscendedSpirit();
    }

    if (flowing && app.settings.seasonMode === 'auto') app.mapCamera.seasonPhase = (app.mapCamera.seasonPhase + (dt * app.state.timeScale) / 38) % 4;
    if (app.screenMode === 'game' && Date.now() - lastAutoSaveAt >= 15_000) app.saveNow(false);

    if (app.state.activeCrisis && app.state.activeCrisis.id !== lastCrisisSoundId) { lastCrisisSoundId = app.state.activeCrisis.id; app.audio.playCrisis(); }
    else if (!app.state.activeCrisis) lastCrisisSoundId = '';

    const battle = app.state.liveBattle;
    if (battle) {
      if (battleOnScreen && !battle.finished && app.fx.timeSec - lastBattleClashTime > 0.42) { lastBattleClashTime = app.fx.timeSec; app.audio.playBattleClash(battle.formation); }
      if (battleOnScreen && battle.skillUsed && !lastBattleUltPlayed) { lastBattleUltPlayed = true; app.audio.playUltCast(); }
      if (battleOnScreen && battle.finished && !lastBattleFinishPlayed) { lastBattleFinishPlayed = true; if (battle.won) app.audio.playVictory(); else app.audio.playDefeat(); }
    } else { lastBattleUltPlayed = false; lastBattleFinishPlayed = false; }

    if (app.packModal.open) sanctumMod?.sanctum.tickPackSanctum(app, dt);
    const hadFxOverlay = tickFx(app, dt);
    if (app.scrolls.tick(dt)) { uiSurface.markDirty(); modalSurface.markDirty(); }

    if (app.fx.screenShakeTimer > 0) stage.root.position.set((Math.random() * 2 - 1) * app.fx.screenShakeAmp, (Math.random() * 2 - 1) * app.fx.screenShakeAmp);
    else if (stage.root.position.x !== 0 || stage.root.position.y !== 0) stage.root.position.set(0, 0);

    const effSeason = getEffectiveSeasonPhase(app);

    // LAYERS 1–5
    if (app.screenMode === 'title') {
      stage.worldLayer.visible = stage.worldLightingLayer.visible = stage.worldParticleLayer.visible = true;
      worldSurface.sprite.visible = false;
      battleArenaSurface.sprite.visible = false;
      const coverReady = syncTitleCover();
      hits.clearLayer('world'); scrolls.clearLayer('world');
      techMod?.scroller.hide(); hits.clearLayer('techScroll'); techHitsForceDirty = true;

      uiSurface.sprite.visible = true;
      const entered = lastWorldMode !== 'title';
      if (entered) {
        titleBasePacks = app.state.packsAvailable; titleBaseGold = app.state.gold;
        if (suppressNextTitleAutoFlow) suppressNextTitleAutoFlow = false;
        else if (!app.activeModal) {
          const ci = getDailyCheckInStatus(app.settings);
          if (!ci.todayCheckedIn && titleDailyPromptedDate !== ci.todayKey) {
            titleDailyPromptedDate = ci.todayKey;
            app.openModal({ kind: 'daily_checkin', day: ci.nextDay, streak: ci.streak, alreadyClaimed: false });
          }
        }
      }
      const tSig = [interactionRev, app.viewport.width, app.viewport.height, uiSurface.dpr, app.lang, app.savedEnvelope?.savedAt ?? 'none', app.assets.loadedCount, app.activeModal?.kind ?? 'none', app.settings.lastCheckInDate ?? '', app.settings.todayCheckedIn ? 1 : 0, coverReady ? 1 : 0].join('|');
      if (entered || tSig !== lastTitleUiSig || uiSurface.version === 0) {
        lastWorldMode = 'title'; lastTitleUiSig = tSig; lastUiSig = '';
        hits.beginLayer('ui'); scrolls.beginLayer('ui');
        renderTitleScreen(uiSurface.beginDraw(true), app, { staticForGpuOverlay: true, skipCoverBackground: coverReady });
        uiSurface.commit();
        hits.endLayer(); scrolls.endLayer();
      }
      lightingRig.update(dt, 'title', effSeason);
      sanctumSurface.sprite.visible = false; hits.clearLayer('sanctum'); scrolls.clearLayer('sanctum'); lastSanctumSig = '';
      sanctumMod?.cardFx.update(dt, { mode: 'hidden' });
    } else {
      lastTitleUiSig = ''; suppressNextTitleAutoFlow = false; titleCoverSprite.visible = false;

      if (app.packModal.open) {
        stage.worldLayer.visible = stage.worldLightingLayer.visible = stage.worldParticleLayer.visible = false;
        worldSurface.sprite.visible = false;
        hits.clearLayer('world'); scrolls.clearLayer('world');
        lightingRig.update(dt, 'hidden', effSeason);
      } else if (app.activeTab !== 'realm') {
        stage.worldLayer.visible = true; stage.worldLightingLayer.visible = stage.worldParticleLayer.visible = false;
        worldSurface.sprite.visible = true;
        if (lastWorldMode !== 'realm' || worldSurface.version === 0) {
          lastWorldMode = 'realm';
          renderRealmWorld(worldSurface.beginDraw(true), app);
          worldSurface.commit();
        }
        hits.clearLayer('world'); scrolls.clearLayer('world');
        lightingRig.update(dt, 'hidden', effSeason);
      } else {
        stage.worldLayer.visible = stage.worldLightingLayer.visible = stage.worldParticleLayer.visible = true;
        worldSurface.sprite.visible = true;
        const covered = Boolean(app.activeModal || app.dossierCardId);
        worldDrawAccum += dt;
        const interval = 0.0145; // Lock cleanly to 60 FPS on both 60Hz and 120Hz displays without beat judder
        if (lastWorldMode !== 'realm' || worldSurface.version === 0 || worldSurface.dirty || (!covered && worldDrawAccum >= interval)) {
          lastWorldMode = 'realm'; worldDrawAccum = 0;
          hits.beginLayer('world'); scrolls.beginLayer('world');
          renderRealmWorld(worldSurface.beginDraw(true), app);
          worldSurface.commit();
          hits.endLayer(); scrolls.endLayer();
        }
        lightingRig.update(dt, 'realm', effSeason, collectCityAnchors(app), collectSkyPillars(app));
      }

      const showTechGpu = app.activeTab === 'tech' && !app.packModal.open;
      const modalCoversTech = Boolean(app.activeModal || app.dossierCardId);
      if (app.packModal.open) {
        uiSurface.sprite.visible = false;
        battleArenaSurface.sprite.visible = false;
        hits.clearLayer('ui'); scrolls.clearLayer('ui'); lastUiSig = '';
      } else {
        uiSurface.sprite.visible = true;
        const uiSig = computeUiSig();
        if (uiSig !== lastUiSig || uiSurface.version === 0) {
          lastUiSig = uiSig;
          hits.beginLayer('ui'); scrolls.beginLayer('ui');
          const uCtx = uiSurface.beginDraw(true);
          if (app.activeTab === 'council') { if (councilMod) councilMod.renderCouncilDrawer(uCtx, app); else { renderDrawerLoadingShell(uCtx, app); void ensureCouncil(); } }
          else if (app.activeTab === 'tech') { if (techMod) techMod.tech.renderTechDrawerChrome(uCtx, app, !showTechGpu); else { renderDrawerLoadingShell(uCtx, app); void ensureTech(); } }
          else if (app.activeTab === 'war') { if (warMod) warMod.renderWarDrawer(uCtx, app); else { renderDrawerLoadingShell(uCtx, app); void ensureWar(true); } }
          renderRealmHud(uCtx, app);
          renderBottomNav(uCtx, app);
          uiSurface.commit();
          hits.endLayer(); scrolls.endLayer();
        }

        // Dedicated full-Retina 60 FPS GPU Battle Arena Surface (stays visible behind modals; freezes redraw when modal covers it)
        const slot = warMod?.getLiveBattleArenaSlot();
        if (app.activeTab === 'war' && app.state.liveBattle && warMod && slot?.visible) {
          battleArenaSurface.sprite.visible = true;
          battleArenaSurface.resize(slot.w, slot.h, runtime.dpr);
          battleArenaSurface.sprite.position.set(slot.x, slot.y);
          battleArenaAccum += dt;
          const battleInterval = app.state.liveBattle.finished ? 0.031 : 0.0145;
          if (battleArenaSurface.version === 0 || battleArenaSurface.dirty || (battleOnScreen && battleArenaAccum >= battleInterval)) {
            battleArenaAccum = 0;
            warMod.renderLiveBattleArenaCanvas(battleArenaSurface.beginDraw(true), app, slot.w, slot.h);
            battleArenaSurface.commit();
          }
        } else {
          battleArenaSurface.sprite.visible = false;
        }
      }

      // GPU Tech Tree Scroller
      if (showTechGpu && techMod) {
        const techScrollState = app.scrolls.getScroll(techMod.tech.TECH_SCROLL_KEY);
        const { hitsDirty } = techMod.scroller.sync(app, techScrollState, techHitsForceDirty);
        if (modalCoversTech) { hits.clearLayer('techScroll'); techHitsForceDirty = true; }
        else {
          techHitsForceDirty = false;
          if (hitsDirty) { hits.beginLayer('techScroll'); techMod.scroller.syncHits(app, techScrollState.offset); hits.endLayer(); }
        }
      } else {
        techMod?.scroller.hide(); hits.clearLayer('techScroll'); techHitsForceDirty = true;
      }

      // Pack Sanctum
      if (app.packModal.open) {
        if (!sanctumMod) {
          void ensureSanctum();
          sanctumSurface.sprite.visible = true;
          const loadKey = `loading|${app.viewport.width}x${app.viewport.height}|${app.lang}`;
          if (lastSanctumSig !== loadKey) {
            lastSanctumSig = loadKey;
            hits.beginLayer('sanctum'); scrolls.beginLayer('sanctum');
            renderSanctumLoadingShell(sanctumSurface.beginDraw(true), app);
            sanctumSurface.commit();
            hits.endLayer(); scrolls.endLayer();
          }
        }
        else {
          sanctumSurface.sprite.visible = true;
          sanctumIdleAccum += dt;
          const flippedArr = app.state.lastPullFlipped ?? [];
          const nextMask = flippedArr.map((f) => (f ? '1' : '0')).join('');
          const pullSig = (app.state.lastPull ?? []).map((c) => `${c.uid}:${c.level}:${c.lifespan}:${c.shards}`).join(',');
          const sKey = `${interactionRev}|${app.packModal.stage}|${nextMask}|${pullSig}|${app.state.packsAvailable}|${app.state.onlinePacksReady}|${Math.floor(app.state.onlinePackChargeSec)}|${app.lang}|${app.assets.loadedCount}`;
          const fast = sanctumMod.sanctum.isPackSanctumAnimating(app) || recentSanctumFlipTimer > 0;
          const needsPulse = app.packModal.stage === 'idle' || (app.packModal.stage === 'cards' && flippedArr.some((f) => !f));
          if (sKey !== lastSanctumSig || sanctumSurface.version === 0 || fast || (needsPulse && sanctumIdleAccum >= 0.1)) {
            lastSanctumSig = sKey; sanctumIdleAccum = 0;
            hits.beginLayer('sanctum'); scrolls.beginLayer('sanctum');
            sanctumMod.sanctum.renderPackSanctum(sanctumSurface.beginDraw(true), app);
            sanctumSurface.commit();
            hits.endLayer(); scrolls.endLayer();
          }

          const rects = sanctumMod.sanctum.getRevealedCardRects();
          modalsMod?.tutorial.clearPackCardRects();
          const fxRects: CardFxRect[] = [];
          let topRarity: Rarity = app.packModal.burstRarity;
          for (const r of rects) {
            modalsMod?.tutorial.registerPackCardRect(r.uid, { x: r.x, y: r.y, w: r.w, h: r.h });
            const up = Boolean(flippedArr[r.idx]);
            fxRects.push({ ...r, revealed: up });
            if (up && RARITY_RANK[r.rarity] > RARITY_RANK[topRarity]) topRarity = r.rarity;
          }
          if (app.packModal.stage === 'burst' && prevPackStage !== 'burst') {
            sanctumMod.cardFx.triggerPackBurst(runtime.logicalW * 0.5, runtime.logicalH * 0.44, app.packModal.burstRarity);
          }
          prevPackStage = app.packModal.stage;
          if (prevFlippedMask && nextMask.length === prevFlippedMask.length && nextMask !== prevFlippedMask) {
            recentSanctumFlipTimer = 0.55;
            fxRects.forEach((cr, i) => {
              const idx = cr.idx ?? i;
              if (nextMask[idx] === '1' && prevFlippedMask[idx] === '0') sanctumMod!.cardFx.burstAt(cr.x + cr.w * 0.5, cr.y + cr.h * 0.5, cr.rarity);
            });
          }
          prevFlippedMask = nextMask;
          const fxMode: CardFxStageMode = app.packModal.stage === 'idle' ? 'foil' : app.packModal.stage === 'tearing' ? 'tearing' : app.packModal.stage === 'burst' ? 'burst' : 'reveal';
          sanctumMod.cardFx.update(dt, {
            mode: fxMode, cardRects: fxRects, focusX: runtime.logicalW * 0.5,
            focusY: fxMode === 'foil' ? runtime.logicalH * 0.42 : runtime.logicalH * 0.44,
            highlightRarity: fxMode === 'foil' ? 'SS' : topRarity,
          });
        }
      } else {
        sanctumSurface.sprite.visible = false; hits.clearLayer('sanctum'); scrolls.clearLayer('sanctum'); lastSanctumSig = '';
        sanctumMod?.cardFx.update(dt, { mode: 'hidden' });
        prevPackStage = 'idle'; prevFlippedMask = '';
      }
    }

    // LAYER 6: Dossier & Sub-Modals
    const hasDossier = Boolean(app.screenMode === 'game' && app.dossierCardId);
    const hasSubModal = Boolean(app.activeModal);
    if (hasDossier || hasSubModal) {
      if (hasDossier && !dossierMod) void ensureDossier();
      if (hasSubModal && !modalsMod) void ensureModals();
      modalSurface.sprite.visible = true;
      const mSig = computeModalSig();
      if (mSig !== lastModalSig || modalSurface.version === 0) {
        lastModalSig = mSig;
        hits.beginLayer('modal'); scrolls.beginLayer('modal');
        const mCtx = modalSurface.beginDraw(true);
        if (hasSubModal && modalsMod) modalsMod.subModals.renderActiveSubModal(mCtx, app);
        if (hasDossier && dossierMod) {
          if (hasSubModal) { scrolls.clearLayer('modal'); scrolls.beginLayer('modal'); }
          dossierMod.renderDossierModal(mCtx, app);
        }
        modalSurface.commit();
        hits.endLayer(); scrolls.endLayer();
      }
    } else {
      modalSurface.sprite.visible = false; hits.clearLayer('modal'); scrolls.clearLayer('modal'); lastModalSig = '';
    }

    // LAYER 7: Tutorials & Floating FX Overlay
    const tutorialActive = modalsMod
      ? modalsMod.tutorial.isTutorialSpotlightActive(app)
      : !app.activeModal && app.screenMode === 'game' && (
          (app.tutorial.step >= 0 && app.tutorial.step < 6) ||
          (app.packModal.open && app.tutorial.cardInspectUid !== null && !app.dossierCardId && app.tutorial.step < 0)
        );
    if (tutorialActive && !modalsMod) void ensureModals();
    const fastFx = Boolean(app.fx.floatTexts.length || app.fx.particles.length || app.fx.screenFlashAlpha > 0.01 || app.fx.powerSurge);
    const fxActive = hadFxOverlay || fastFx || Boolean(app.fx.toast || app.state.fxBanner);
    if (tutorialActive || fxActive) {
      tutorialSurface.sprite.visible = true;
      tutorialPulseAccum += dt;
      const tutSig = `${interactionRev}|${app.screenMode}|${app.tutorial.step}|${app.tutorial.cardInspectUid ?? ''}|${app.activeTab}|${app.packModal.open ? app.packModal.stage : ''}|${app.state.fxBanner?.id ?? 0}|${app.fx.toast?.text ?? ''}`;
      if (fastFx || tutSig !== lastTutorialSig || tutorialSurface.version === 0 || tutorialPulseAccum >= 1 / 30) {
        lastTutorialSig = tutSig; tutorialPulseAccum = 0;
        hits.beginLayer('tutorial'); scrolls.beginLayer('tutorial');
        const tCtx = tutorialSurface.beginDraw(true);
        if (tutorialActive && modalsMod) modalsMod.tutorial.renderTutorialSpotlight(tCtx, app);
        if (fxActive) renderFxOverlay(tCtx, app);
        tutorialSurface.commit();
        hits.endLayer(); scrolls.endLayer();
      }
    } else {
      tutorialSurface.sprite.visible = false; hits.clearLayer('tutorial'); scrolls.clearLayer('tutorial'); lastTutorialSig = '';
    }

    const allowedScrolls: readonly SurfaceLayerKey[] = tutorialActive ? [] : (hasDossier || hasSubModal) ? ['modal'] : app.packModal.open ? ['sanctum'] : SURFACE_LAYERS;
    hits.syncComposed();
    scrolls.syncComposed(allowedScrolls);
    stage.render();
    app.dirty = false;
    requestFrame(frame);
  };

  requestFrame(frame);
  return activeBundle;
}
