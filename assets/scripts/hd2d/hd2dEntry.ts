import { initPixiRuntime, PIXI, PixiRuntimeHandle } from './ttPixiAdapter';
import {
  addDesktopShortcut,
  checkShortcutStatus,
  checkSidebarStatus,
  checkSidebarSupportAndStatus,
  getLocalDateKey,
  hasReturnedFromSidebar,
  initTikTokLifecycleListeners,
  isTikTokMinisRuntime,
  navigateToSidebarEntrance,
  onSidebarReturn,
  openSidebarMission,
  requestAddToDesktop,
  resolveDailyPerkGuideTarget,
  showRewardedAd,
  signalFirstFrameReady,
} from '../cocos/TikTokMinisBridge';
import {
  CitySpritePack,
  DIORAMA_ANCHORS,
  getDioramaSettlementPos,
  getDominantSeason,
} from '../core/dioramaTerritoryRenderer';
import { CRISIS_EVENTS, HEROIC_SPIRITS, TECH_NODES } from '../core/gameData';
import {
  buildHeroicCard,
  createInitialState,
  GameEngine,
  generateRivalBoard,
} from '../core/gameEngine';
import { normalizeLang, setGlobalLang, t as i18nT, tr as i18nTr } from '../core/i18n';
import {
  getStablePortraitKey,
  renderFullBodyCanvas,
  renderHeadshotCanvas,
} from '../core/portraitRenderer';
import {
  computeOfflineEarnings,
  getDailyCheckInStatus,
  loadGameEnvelope,
  loadSettings,
  saveGameState,
  saveSettings,
} from '../core/storageAdapter';
import { AdPlacement } from '../core/ttConfig';
import { isTikTokRetentionUiVisible, showWebRewardedAd } from '../core/webAdProvider';
import { BiText, Lang, PersonCard, Rarity, SettlementId } from '../core/types';
import { getAllAssets, getNativeAssetStore } from '../native/nativeAssets';
import { nativeAudio } from '../native/nativeAudio';
import {
  bindInputEvents,
  getSafeMetrics,
  isTikTokNative,
  registerLifecycle,
  requestFrame,
} from '../native/nativeEnv';
import {
  AdRewardMeta,
  NativeAppContext,
  NativeMainTab,
  NativeModalState,
  NativeScreenHooks,
  PackModalState,
} from '../native/nativeTypes';
import { renderCouncilDrawer } from '../native/screens/councilDrawer';
import { renderDossierModal } from '../native/screens/dossierModal';
import {
  getRevealedCardRects,
  renderPackSanctum,
  startPackOpenSequence,
  tickPackSanctum,
} from '../native/screens/packSanctum';
import {
  consumePendingTitleRewards,
  dioramaToScreen,
  focusSettlementOnMap,
  getBottomNavHeight,
  getDioramaViewportTransform,
  getEffectiveSeasonPhase,
  handleRealmMapDrag,
  handleRealmMapZoom,
  isHudCounterTweening,
  queuePendingTitleRewards,
  renderBottomNav,
  renderFxOverlay,
  renderRealmHud,
  renderRealmWorld,
  setRealmTapPoint,
} from '../native/screens/realmHud';
import { renderActiveSubModal } from '../native/screens/subModals';
import {
  renderTechDrawer,
  renderTechDrawerChrome,
  TECH_SCROLL_KEY,
} from '../native/screens/techDrawer';
import { getTitleLayout, renderTitleScreen } from '../native/screens/titleScreen';
import {
  clearPackCardRects,
  isTutorialSpotlightActive,
  registerPackCardRect,
  renderTutorialSpotlight,
} from '../native/screens/tutorialSpotlight';
import { renderWarDrawer } from '../native/screens/warDrawer';
import {
  HitRegion,
  HitRegionManager,
  ScrollManager,
  ScrollRect,
  ScrollState,
} from '../native/uiPrimitives';
import { CanvasTextureSurface } from './canvasTextureBridge';
import {
  arePixelPortraitsLoaded,
  getHd2dAssetStore,
  getPixiTexture,
  getRawImage,
  preloadHd2dAssets,
} from './hd2dAssetLoader';
import { CardFxRect, CardFxStageMode, Hd2dCardFxLayer } from './hd2dCardFx';
import {
  Hd2dCityAnchor,
  Hd2dLightingMode,
  Hd2dLightingRig,
  Hd2dSkyPillarInput,
} from './hd2dLighting';
import { createHd2dStage, HD2D_LAYER_NAMES, Hd2dStage } from './hd2dStage';
import { TechGpuScroller } from './techGpuScroller';
import {
  assignPackVisualVariety,
  clearPixelPortraitCache,
  hasPixelArchetypeImage,
  renderPixelFullBodyCanvas,
  renderPixelHeadshotCanvas,
} from './pixelPortraitEngine';

/**
 * Chronicle Polis — Unified PixiJS v7 WebGL + Offscreen Canvas2D HD-2D Entrypoint.
 *
 * Single runtime for BOTH Web (`index.html`, `native-preview.html`) AND TikTok Minis Native (`game.js`):
 *  - Boots `@pixi/unsafe-eval` + `initPixiRuntime()` + 7-layer `Hd2dStage`
 *  - Mounts dirty-tracked `CanvasTextureSurface` bridges across `worldLayer`, `uiLayer`,
 *    `sanctumLayer`, `modalLayer`, and `tutorialLayer` (zero wasted GPU uploads on static frames!)
 *  - Layers Octopath HD-2D WebGL atmospheric lighting (`Hd2dLightingRig`: sunbeams, city hearth glows,
 *    4-season `ColorMatrixFilter`, tilt-shift vignette, GPU embers/weather/sky-pillars) and
 *    real-time Pack Sanctum GPU effects (`Hd2dCardFxLayer`: sunbursts, SS/S bloom halos, clipped
 *    holographic diagonal foil sweeps, burst particles)
 *  - Uses Octopath HD-2D pixel portraits (`pixelPortraitEngine`) and flagship `pixel_capital_hd2d.png`
 *  - Exposes `window.__nativeTest` with deterministic 10-screen QA hooks + `getEngineInfo()`
 */

type SurfaceLayerKey = 'world' | 'ui' | 'sanctum' | 'modal' | 'tutorial';
type HitLayerKey = 'world' | 'techScroll' | 'ui' | 'sanctum' | 'modal' | 'tutorial';

const SURFACE_LAYER_ORDER: readonly SurfaceLayerKey[] = [
  'world',
  'ui',
  'sanctum',
  'modal',
  'tutorial',
];

const HIT_LAYER_ORDER: readonly HitLayerKey[] = [
  'world',
  'techScroll',
  'ui',
  'sanctum',
  'modal',
  'tutorial',
];

const RARITY_RANK: Record<Rarity, number> = { C: 1, B: 2, A: 3, S: 4, SS: 5 };

class LayeredHitManager extends HitRegionManager {
  private readonly layerBuckets: Record<HitLayerKey, HitRegion[]> = {
    world: [],
    techScroll: [],
    ui: [],
    sanctum: [],
    modal: [],
    tutorial: [],
  };
  private activeLayer: HitLayerKey | null = null;
  private needsCompose = false;

  public beginLayer(layer: HitLayerKey): void {
    this.activeLayer = layer;
    this.layerBuckets[layer].length = 0;
    this.needsCompose = true;
  }

  public endLayer(): void {
    this.activeLayer = null;
  }

  public clearLayer(layer: HitLayerKey): void {
    if (this.layerBuckets[layer].length > 0) {
      this.layerBuckets[layer].length = 0;
      this.needsCompose = true;
    }
  }

  public override addHit(
    id: string,
    x: number,
    y: number,
    w: number,
    h: number,
    onTap: () => void,
    meta?: Record<string, unknown>
  ): void {
    if (w <= 0 || h <= 0) return;
    if (this.activeLayer) {
      this.layerBuckets[this.activeLayer].push({ id, x, y, w, h, onTap, meta });
      this.needsCompose = true;
      return;
    }
    super.addHit(id, x, y, w, h, onTap, meta);
  }

  public syncComposed(): void {
    if (!this.needsCompose) return;
    this.needsCompose = false;
    super.clearHits();
    for (const layer of HIT_LAYER_ORDER) {
      const bucket = this.layerBuckets[layer];
      for (let i = 0; i < bucket.length; i++) {
        const r = bucket[i];
        super.addHit(r.id, r.x, r.y, r.w, r.h, r.onTap, r.meta);
      }
    }
  }
}

interface RecordedScrollEntry {
  key: string;
  rect: ScrollRect;
  contentHeight: number;
}

class LayeredScrollManager extends ScrollManager {
  private readonly layerBuckets: Record<SurfaceLayerKey, RecordedScrollEntry[]> = {
    world: [],
    ui: [],
    sanctum: [],
    modal: [],
    tutorial: [],
  };
  private activeLayer: SurfaceLayerKey | null = null;
  private needsCompose = false;
  private lastAllowedKey = '';

  public beginLayer(layer: SurfaceLayerKey): void {
    this.activeLayer = layer;
    this.layerBuckets[layer].length = 0;
    this.needsCompose = true;
  }

  public endLayer(): void {
    this.activeLayer = null;
  }

  public clearLayer(layer: SurfaceLayerKey): void {
    if (this.layerBuckets[layer].length > 0) {
      this.layerBuckets[layer].length = 0;
      this.needsCompose = true;
    }
  }

  public override configure(key: string, rect: ScrollRect, contentHeight: number): ScrollState {
    if (this.activeLayer) {
      this.layerBuckets[this.activeLayer].push({
        key,
        rect: { x: rect.x, y: rect.y, w: rect.w, h: rect.h },
        contentHeight,
      });
      this.needsCompose = true;
    }
    return super.configure(key, rect, contentHeight);
  }

  public syncComposed(allowedLayers: readonly SurfaceLayerKey[] = SURFACE_LAYER_ORDER): void {
    const allowedKey = allowedLayers.join(',');
    if (!this.needsCompose && allowedKey === this.lastAllowedKey) return;
    this.needsCompose = false;
    this.lastAllowedKey = allowedKey;
    super.beginFrame();
    for (const layer of allowedLayers) {
      const bucket = this.layerBuckets[layer];
      for (let i = 0; i < bucket.length; i++) {
        const e = bucket[i];
        super.configure(e.key, e.rect, e.contentHeight);
      }
    }
  }
}

export type QaScreenName =
  | 'title'
  | 'realm'
  | 'pack_foil'
  | 'pack_reveal'
  | 'dossier'
  | 'council_living'
  | 'council_spirits'
  | 'council_bonds'
  | 'tech'
  | 'war'
  | 'war_battle'
  | 'settings'
  | 'policy'
  | 'settlement'
  | 'crisis'
  | 'tech_unlock'
  | 'tech_discovery'
  | 'tech_focus_map'
  | 'offline'
  | 'daily_checkin'
  | 'perk_guide_desktop'
  | 'perk_guide_sidebar'
  | 'ad_result'
  | 'ad_result_success'
  | 'ad_result_cancelled'
  | 'ad_result_failed'
  | 'spirit_ascension'
  | 'tutorial';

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
  cardFx: Hd2dCardFxLayer;
}

const fallbackPortraitCache = new Map<string, HTMLCanvasElement>();
const varietyAssignedPulls = new WeakSet<PersonCard[]>();
let nextFxId = 1;
let activeBundle: Hd2dRuntimeBundle | null = null;
let started = false;

export function getHd2dApp(): NativeAppContext | null {
  return activeBundle?.app ?? null;
}

export function getHd2dRuntimeBundle(): Hd2dRuntimeBundle | null {
  return activeBundle;
}

/**
 * Prefers authentic V6 Octopath HD-2D modular 24-Face × 24-Outfit pixel portraits (`pixelPortraitEngine`)
 * whenever `faces_atlas.png` + `bodies_atlas.png` are loaded, falling back cleanly during initial load.
 * Also automatically enforces `assignPackVisualVariety()` on every active pack pull so 5 cards NEVER
 * share the same face OR the same outfit!
 */
function getUnifiedPortraitCanvas(
  card: PersonCard,
  kind: 'headshot' | 'fullbody' = 'headshot'
): HTMLCanvasElement {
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

  const key = `${kind}:${getStablePortraitKey(card)}`;
  const existing = fallbackPortraitCache.get(key);
  if (existing) return existing;

  const canvas =
    kind === 'fullbody'
      ? renderFullBodyCanvas(card, 220, 300)
      : renderHeadshotCanvas(card, 180);
  fallbackPortraitCache.set(key, canvas);
  return canvas;
}

/**
 * Wires ALL 7 distinct HD-2D Pixel Capital tiers (`capital_lv1..7.png`), ALL 7 HD-2D Pixel Towns,
 * Pixel Metropolis Annex, and Pixel World Wonders (`wonder_library.png`, `wonder_gardens.png`)
 * into `CitySpritePack` with ZERO smooth 3D city renders remaining.
 */
function buildHd2dCitySprites(basePack: CitySpritePack): CitySpritePack {
  const lv1 = getRawImage('pixel_capital_lv1') ?? basePack.age1;
  const lv2 = getRawImage('pixel_capital_lv2') ?? basePack.age2;
  const lv3 = getRawImage('pixel_capital_lv3') ?? basePack.age3;
  const lv4 = getRawImage('pixel_capital_lv4') ?? basePack.age4;
  const lv5 = getRawImage('pixel_capital_lv5') ?? basePack.age5;
  const lv6 = getRawImage('pixel_capital_lv6') ?? getRawImage('pixel_capital_hd2d') ?? lv5;
  const lv7 = getRawImage('pixel_capital_lv7') ?? lv6;

  const granary = getRawImage('pixel_town_granary') ?? basePack.granary;
  const academy = getRawImage('pixel_town_academy') ?? basePack.academy;
  const fortress = getRawImage('pixel_town_fortress') ?? basePack.fortress;
  const port = getRawImage('pixel_town_port') ?? basePack.port;
  const market = getRawImage('pixel_town_market') ?? basePack.market;
  const foundry = getRawImage('pixel_town_foundry') ?? basePack.foundry;
  const sanctuary = getRawImage('pixel_town_sanctuary') ?? basePack.sanctuary;
  const metropolis = getRawImage('pixel_town_metropolis') ?? basePack.metropolis;
  const wonderLibrary = getRawImage('pixel_wonder_library') ?? basePack.wonderLibrary;
  const wonderGardens = getRawImage('pixel_wonder_gardens') ?? basePack.wonderGardens;

  return {
    ...basePack,
    age1: lv1,
    age2: lv2,
    age3: lv3,
    age4: lv4,
    age5: lv5,
    capitalLv1: lv1,
    capitalLv2: lv2,
    capitalLv3: lv3,
    capitalLv4: lv4,
    capitalLv5: lv5,
    capitalLv6: lv6,
    capitalLv7: lv7,
    granary,
    granaryT2: granary,
    academy,
    academyT2: academy,
    fortress,
    fortressT2: fortress,
    port,
    portT2: port,
    market,
    foundry,
    sanctuary,
    metropolis,
    wonderLibrary,
    wonderGardens,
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
  let hadVisibleOverlay = false;

  for (let i = fx.skyPillars.length - 1; i >= 0; i--) {
    fx.skyPillars[i].elapsed += dt;
    if (fx.skyPillars[i].elapsed >= fx.skyPillars[i].duration) {
      fx.skyPillars.splice(i, 1);
    }
  }

  for (let i = fx.floatTexts.length - 1; i >= 0; i--) {
    hadVisibleOverlay = true;
    fx.floatTexts[i].elapsed += dt;
    fx.floatTexts[i].y -= 36 * dt;
    if (fx.floatTexts[i].elapsed >= fx.floatTexts[i].duration) {
      fx.floatTexts.splice(i, 1);
    }
  }

  for (let i = fx.particles.length - 1; i >= 0; i--) {
    hadVisibleOverlay = true;
    const p = fx.particles[i];
    p.elapsed += dt;
    p.vy += p.gravity * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    if (p.elapsed >= p.duration) {
      fx.particles.splice(i, 1);
    }
  }

  if (fx.toast) {
    hadVisibleOverlay = true;
    fx.toast.elapsed += dt;
    if (fx.toast.elapsed >= fx.toast.duration) {
      fx.toast = null;
    }
  }

  if (fx.powerSurge) {
    hadVisibleOverlay = true;
    fx.powerSurge.elapsed += dt;
    if (fx.powerSurge.elapsed >= fx.powerSurge.duration) {
      fx.powerSurge = null;
    }
  }

  if (fx.screenFlashAlpha > 0) {
    hadVisibleOverlay = true;
    fx.screenFlashAlpha = Math.max(0, fx.screenFlashAlpha - dt * 2.4);
  }
  if (fx.screenShakeTimer > 0) {
    fx.screenShakeTimer = Math.max(0, fx.screenShakeTimer - dt);
  }

  return hadVisibleOverlay;
}

function collectCityAnchors(app: NativeAppContext): Hd2dCityAnchor[] {
  const tf = getDioramaViewportTransform(app);
  const navY = app.viewport.height - getBottomNavHeight(app);
  const w = app.viewport.width;
  const anchors: Hd2dCityAnchor[] = [];
  const levels = app.state.settlementLevels;
  const zoomFactor = 0.8 + app.mapCamera.zoom * 0.2;

  for (let i = 0; i < DIORAMA_ANCHORS.length; i++) {
    const a = DIORAMA_ANCHORS[i];
    const isCapital = a.id === 'capital';
    if (!isCapital && (levels[a.id] ?? 0) <= 0) continue;

    const dPos = getDioramaSettlementPos(
      a.id,
      app.mapCamera.panX,
      app.mapCamera.panY,
      app.mapCamera.zoom
    );
    const sPos = dioramaToScreen(dPos.x, dPos.y, tf);
    if (sPos.x < -72 || sPos.x > w + 72 || sPos.y < -72 || sPos.y > navY + 48) {
      continue;
    }

    anchors.push({
      id: a.id,
      x: sPos.x,
      y: sPos.y - (isCapital ? 10 : 4) * app.mapCamera.zoom,
      isCapital,
      radius: (isCapital ? 78 : 48) * zoomFactor,
      intensity: isCapital ? 1.15 : 0.85,
    });
  }

  return anchors;
}

function collectSkyPillars(app: NativeAppContext): Hd2dSkyPillarInput[] {
  const pillars: Hd2dSkyPillarInput[] = [];
  const tf = getDioramaViewportTransform(app);

  if (app.state.mapPulseTimer > 0 && app.state.mapPulseSettlement) {
    const dPos = getDioramaSettlementPos(
      app.state.mapPulseSettlement,
      app.mapCamera.panX,
      app.mapCamera.panY,
      app.mapCamera.zoom
    );
    const sPos = dioramaToScreen(dPos.x, dPos.y, tf);
    pillars.push({
      x: sPos.x,
      y: sPos.y,
      elapsed: Math.max(0, 2.0 - app.state.mapPulseTimer),
      duration: 2.0,
      color: '#fde047',
    });
  }

  for (let i = 0; i < app.fx.skyPillars.length; i++) {
    const p = app.fx.skyPillars[i];
    const dPos = getDioramaSettlementPos(
      p.settlement,
      app.mapCamera.panX,
      app.mapCamera.panY,
      app.mapCamera.zoom
    );
    const sPos = dioramaToScreen(dPos.x, dPos.y, tf);
    pillars.push({
      x: sPos.x,
      y: sPos.y,
      elapsed: p.elapsed,
      duration: p.duration,
      color: p.color,
    });
  }

  return pillars;
}

function openQaScreen(
  app: NativeAppContext,
  screen: QaScreenName,
  markAllDirty: () => void
): boolean {
  app.tutorial.step = -1;
  app.tutorial.cardInspectUid = null;
  app.tutorial.perkGuide = null;
  app.dossierCardId = null;
  app.activeModal = null;
  app.packModal.open = false;
  app.packModal.stage = 'idle';
  app.state.recentTechUnlock = null;
  app.state.fxBanner = null;
  app.fx.toast = null;
  app.fx.powerSurge = null;
  app.fx.floatTexts.length = 0;
  app.fx.skyPillars.length = 0;

  if (screen === 'title') {
    app.screenMode = 'title';
    app.audio.switchBgm('title');
    markAllDirty();
    return true;
  }

  if (screen === 'daily_checkin') {
    app.screenMode = 'title';
    app.audio.switchBgm('title');
    app.settings.todayCheckedIn = false;
    app.openModal({
      kind: 'daily_checkin',
      day: 2,
      streak: 1,
      fromSidebar: false,
      alreadyClaimed: false,
    });
    markAllDirty();
    return true;
  }

  if (screen === 'perk_guide_desktop') {
    app.screenMode = 'title';
    app.audio.switchBgm('title');
    app.settings.desktopAdded = false;
    app.settings.desktopClaimed = false;
    app.settings.desktopClicked = false;
    app.tutorial.perkGuide = 'desktop';
    markAllDirty();
    return true;
  }

  if (screen === 'perk_guide_sidebar') {
    app.screenMode = 'title';
    app.audio.switchBgm('title');
    app.settings.sidebarClicked = false;
    app.settings.sidebarClaimedDate = '';
    app.settings.sidebarRewardedDate = null;
    app.tutorial.perkGuide = 'sidebar';
    markAllDirty();
    return true;
  }

  if (app.screenMode !== 'game') {
    app.screenMode = 'game';
    app.audio.switchBgm('realm');
  }
  if (app.state.rivalBoard.length === 0) {
    app.state.rivalBoard = generateRivalBoard(app.state.ageIndex, app.engine.getArmyPower());
  }

  switch (screen) {
    case 'realm': {
      app.activeTab = 'realm';
      app.state.liveBattle = null;
      markAllDirty();
      return true;
    }

    case 'pack_foil': {
      app.activeTab = 'realm';
      app.state.lastPull = null;
      app.state.lastPullFlipped = [];
      app.state.lastPackJackpot = false;
      app.state.lastMultiPullSummary = null;
      app.packModal.open = true;
      app.packModal.stage = 'idle';
      app.packModal.stageTimer = 0;
      markAllDirty();
      return true;
    }

    case 'pack_reveal': {
      app.activeTab = 'realm';
      if (!app.state.lastPull || app.state.lastPull.length === 0) {
        if (app.state.packsAvailable <= 0) app.state.packsAvailable = 5;
        app.engine.openPack();
      }
      if (app.state.lastPull) {
        assignPackVisualVariety(app.state.lastPull);
        app.state.lastPullFlipped = app.state.lastPull.map(() => true);
      }
      app.packModal.open = true;
      app.packModal.stage = 'cards';
      app.packModal.dealAnimTimer = 5;
      app.packModal.justRevealedIdx = -1;
      markAllDirty();
      return true;
    }

    case 'dossier': {
      app.activeTab = 'council';
      const target =
        app.state.livingRoster[0] ??
        app.state.heroicSpirits[0] ??
        buildHeroicCard(HEROIC_SPIRITS[0], false, 24);
      if (
        !app.state.livingRoster.includes(target) &&
        !app.state.heroicSpirits.includes(target)
      ) {
        app.state.livingRoster.unshift(target);
      }
      app.openDossier(target.uid);
      markAllDirty();
      return true;
    }

    case 'council_living': {
      app.activeTab = 'council';
      app.councilSubTab = 'seats';
      app.scrolls.reset('drawer:council:seats');
      markAllDirty();
      return true;
    }

    case 'council_spirits': {
      app.activeTab = 'council';
      app.councilSubTab = 'pantheon';
      app.scrolls.reset('drawer:council:pantheon');
      markAllDirty();
      return true;
    }

    case 'council_bonds': {
      app.activeTab = 'council';
      app.councilSubTab = 'bonds';
      app.scrolls.reset('drawer:council:bonds');
      markAllDirty();
      return true;
    }

    case 'tech': {
      app.activeTab = 'tech';
      app.scrolls.reset('drawer:tech');
      markAllDirty();
      return true;
    }

    case 'war': {
      app.activeTab = 'war';
      app.state.liveBattle = null;
      if (app.state.rivalBoard.length === 0) {
        app.state.rivalBoard = generateRivalBoard(app.state.ageIndex, app.engine.getArmyPower());
      } else {
        app.engine.syncRivalBoardScale();
      }
      app.scrolls.reset('drawer:war');
      markAllDirty();
      return true;
    }

    case 'war_battle': {
      app.activeTab = 'war';
      if (app.state.rivalBoard.length === 0) {
        app.state.rivalBoard = generateRivalBoard(app.state.ageIndex, app.engine.getArmyPower());
      } else {
        app.engine.syncRivalBoardScale();
      }
      // Guarantee an ascended SS Eternal Spirit for the QA battle VFX showcase if fresh start has none yet
      if (app.state.heroicSpirits.length === 0) {
        const qaTpl = HEROIC_SPIRITS.find((h) => h.id === 'leonidas') ?? HEROIC_SPIRITS.find((h) => h.rarity === 'SS')!;
        app.state.heroicSpirits.push(buildHeroicCard(qaTpl, true));
      }
      const rival =
        app.state.rivalBoard.find((r) => r.isGreatEmpire && !r.conquered) ??
        app.state.rivalBoard.find((r) => r.isGreatEmpire) ??
        app.state.rivalBoard.find((r) => !r.conquered) ??
        app.state.rivalBoard[0];
      if (rival) {
        rival.conquered = false;
        app.state.warOrders = Math.max(1, app.state.warOrders);
        const battle = app.engine.startLiveBattle(rival.id, app.selectedFormation);
        if (battle) {
          battle.elapsed = 4.2;
          battle.enemyHp = Math.round(battle.enemyMaxHp * 0.72);
          battle.yourHp = Math.round(battle.yourMaxHp * 0.84);
          battle.enemyUltGauge = 88;
          battle.enemyWindupTimer = 1.4;
          battle.skillCharge = 100;
          battle.allySkillVfxType = 'dragon_slash';
          app.engine.triggerBattleActiveSkill(true);
          // Skip hit-stop freeze and position right at peak multi-element VFX + full Cut-In banner
          battle.hitStopTimer = 0;
          battle.skillCutinTimer = 1.42;
        }
      }
      markAllDirty();
      return true;
    }

    case 'settings': {
      app.activeTab = 'realm';
      app.openModal({ kind: 'settings' });
      markAllDirty();
      return true;
    }

    case 'policy': {
      app.activeTab = 'council';
      app.openModal({ kind: 'policy' });
      markAllDirty();
      return true;
    }

    case 'settlement': {
      app.activeTab = 'realm';
      app.openModal({ kind: 'settlement', settlementId: 'capital' });
      markAllDirty();
      return true;
    }

    case 'crisis': {
      app.activeTab = 'realm';
      if (!app.state.activeCrisis) {
        app.state.activeCrisis = CRISIS_EVENTS[0];
      }
      app.openModal({ kind: 'crisis' });
      markAllDirty();
      return true;
    }

    case 'tech_unlock':
    case 'tech_discovery': {
      app.activeTab = 'tech';
      app.openModal({ kind: 'techUnlock', tech: TECH_NODES[0] });
      markAllDirty();
      return true;
    }

    case 'tech_focus_map': {
      app.activeTab = 'realm';
      app.state.settlementLevels.granary_town = Math.max(1, app.state.settlementLevels.granary_town);
      focusSettlementOnMap(app, 'granary_town', TECH_NODES[0].mapUnlockLabel);
      markAllDirty();
      return true;
    }

    case 'offline': {
      app.activeTab = 'realm';
      app.openModal({
        kind: 'offline',
        reward: { elapsedSec: 7200, gold: 1240, science: 680, pop: 420 },
      });
      markAllDirty();
      return true;
    }

    case 'ad_result':
    case 'ad_result_success': {
      app.activeTab = 'realm';
      app.openModal({
        kind: 'ad_result',
        status: 'success',
        placement: 'extra_packs',
        rewardBadges: [app.tr('ad_reward.extra_packs'), '+250G'],
      });
      markAllDirty();
      return true;
    }

    case 'ad_result_cancelled': {
      app.activeTab = 'realm';
      app.openModal({
        kind: 'ad_result',
        status: 'cancelled',
        placement: 'extra_packs',
        onRetry: () => {},
      });
      markAllDirty();
      return true;
    }

    case 'ad_result_failed': {
      app.activeTab = 'realm';
      app.openModal({
        kind: 'ad_result',
        status: 'failed',
        placement: 'extra_packs',
        reason: 'network_timeout',
        onRetry: () => {},
      });
      markAllDirty();
      return true;
    }

    case 'spirit_ascension': {
      app.activeTab = 'realm';
      app.state.liveBattle = null;
      let spirit =
        app.state.heroicSpirits.find((c) => c.templateId === 'newton') ??
        app.state.heroicSpirits[0] ??
        null;
      if (!spirit) {
        const newtonTpl =
          HEROIC_SPIRITS.find((h) => h.id === 'newton') ??
          HEROIC_SPIRITS.find((h) => h.rarity === 'SS') ??
          HEROIC_SPIRITS[0];
        spirit = buildHeroicCard(newtonTpl, true);
        app.state.heroicSpirits.push(spirit);
        if (spirit.templateId && !app.state.everOwnedTemplateIds.includes(spirit.templateId)) {
          app.state.everOwnedTemplateIds.push(spirit.templateId);
        }
      }
      app.openModal({ kind: 'spirit_ascension', spiritUid: spirit.uid });
      markAllDirty();
      return true;
    }

    case 'tutorial': {
      app.activeTab = 'realm';
      app.tutorial.step = 0;
      markAllDirty();
      return true;
    }

    default:
      return false;
  }
}

export function bootstrapHd2dGame(containerOrCanvasId?: string): Hd2dRuntimeBundle {
  if (started && activeBundle) return activeBundle;
  started = true;

  // 1. Boot Unified PixiJS v7 WebGL Runtime (@pixi/unsafe-eval already active!) + 7-layer Scene Graph
  const runtime = initPixiRuntime(containerOrCanvasId);
  const stage = createHd2dStage(runtime);

  // 2. Mount 5 Offscreen Canvas2D <-> WebGL Texture Surfaces onto the 7-layer stage
  // On TikTok Native phones, cap `worldSurface` DPR to 1.5x (-44% texImage2D upload bandwidth while keeping pixel cities razor-sharp!)
  const computeWorldDpr = (dpr: number): number => (runtime.isTikTok ? Math.min(dpr, 1.5) : dpr);
  const worldSurface = new CanvasTextureSurface(runtime.logicalW, runtime.logicalH, {
    dpr: computeWorldDpr(runtime.dpr),
    pixelArt: false,
    label: 'worldSurface',
  });
  const uiSurface = new CanvasTextureSurface(runtime.logicalW, runtime.logicalH, {
    dpr: runtime.dpr,
    pixelArt: false,
    label: 'uiSurface',
  });
  const sanctumSurface = new CanvasTextureSurface(runtime.logicalW, runtime.logicalH, {
    dpr: runtime.dpr,
    pixelArt: false,
    label: 'sanctumSurface',
  });
  const modalSurface = new CanvasTextureSurface(runtime.logicalW, runtime.logicalH, {
    dpr: runtime.dpr,
    pixelArt: false,
    label: 'modalSurface',
  });
  const tutorialSurface = new CanvasTextureSurface(runtime.logicalW, runtime.logicalH, {
    dpr: runtime.dpr,
    pixelArt: false,
    label: 'tutorialSurface',
  });

  // Native WebGL Title Cover sprite (`title_cover.jpg` rendered directly by GPU with ZERO Canvas2D resample!)
  const titleCoverSprite = new PIXI.Sprite(PIXI.Texture.EMPTY);
  titleCoverSprite.name = 'titleCoverSprite';
  titleCoverSprite.anchor.set(0.5, 0.5);
  titleCoverSprite.visible = false;

  const syncTitleCoverSprite = (): boolean => {
    const tex = getPixiTexture('title_cover');
    if (!tex || !tex.baseTexture || tex.baseTexture.destroyed) {
      titleCoverSprite.visible = false;
      return false;
    }
    if (titleCoverSprite.texture !== tex) {
      tex.baseTexture.scaleMode = PIXI.SCALE_MODES.LINEAR;
      titleCoverSprite.texture = tex;
    }
    const iw = tex.width || 768;
    const ih = tex.height || 1376;
    const w = runtime.logicalW;
    const h = runtime.logicalH;
    const scale = Math.max(w / iw, h / ih) * 1.02;
    titleCoverSprite.scale.set(scale, scale);
    titleCoverSprite.position.set(w * 0.5, h * 0.5 - 4);
    titleCoverSprite.visible = true;
    return true;
  };

  stage.worldLayer.addChild(worldSurface.sprite);
  stage.worldLayer.addChild(titleCoverSprite);
  // `stage.techScrollLayer` is already the first child of `stage.uiLayer`, so `uiSurface.sprite`
  // composites cleanly ON TOP of the GPU-scrolled Tech Tree bands (sticky header, HUD & raised PACKS btn!).
  stage.uiLayer.addChild(uiSurface.sprite);
  const techScroller = new TechGpuScroller(stage);
  // IMPORTANT: sanctumSurface MUST be added BEFORE Hd2dCardFxLayer so ADD-blended
  // sunbursts, rarity halos, foil sweeps, and bursts render on top of the cards!
  stage.sanctumLayer.addChild(sanctumSurface.sprite);
  stage.modalLayer.addChild(modalSurface.sprite);
  stage.tutorialLayer.addChild(tutorialSurface.sprite);

  // 3. Boot Octopath HD-2D GPU Atmospheric Lighting Rig & Pack Sanctum Card FX Layer
  const lightingRig = new Hd2dLightingRig(stage, {
    colorGrading: true,
    seasonsEnabled: true,
  });
  const cardFx = new Hd2dCardFxLayer(stage);

  // Sync all offscreen surfaces on viewport resize
  stage.onResize((w, h, dpr) => {
    worldSurface.resize(w, h, computeWorldDpr(dpr));
    uiSurface.resize(w, h, dpr);
    sanctumSurface.resize(w, h, dpr);
    modalSurface.resize(w, h, dpr);
    tutorialSurface.resize(w, h, dpr);
    techScroller.invalidate();
    cardFx.resize(w, h);
  });

  // Dirty-flag & thermal telemetry state
  let interactionRev = 0;
  let lastTitleUiSig = '';
  let lastUiSig = '';
  let lastModalSig = '';
  let lastTutorialSig = '';
  let lastSanctumSig = '';
  let lastWorldMode: 'none' | 'title' | 'realm' = 'none';
  let techHitsForceDirty = true;
  let worldDrawAccum = 0;
  let tutorialPulseAccum = 0;
  let sanctumIdleAccum = 0;
  let pointerDownActive = false;
  let recentZoomTimer = 0;
  let recentSanctumFlipTimer = 0;
  let highMotionHoldUntilSec = 0;
  let lastHighMotion = false;
  let smoothedFps = runtime.isTikTok ? 30 : 60;

  const markAllSurfacesDirty = (): void => {
    interactionRev += 1;
    lastTitleUiSig = '';
    lastUiSig = '';
    lastModalSig = '';
    lastTutorialSig = '';
    lastSanctumSig = '';
    techHitsForceDirty = true;
    worldSurface.markDirty();
    uiSurface.markDirty();
    sanctumSurface.markDirty();
    modalSurface.markDirty();
    tutorialSurface.markDirty();
    if (activeBundle) {
      activeBundle.app.dirty = true;
    }
  };

  // 4. Keep TikTok Minis retention & ad SDK bindings active (IAA-only, zero analytics)
  initTikTokLifecycleListeners();
  void checkSidebarStatus();
  void checkSidebarSupportAndStatus;
  void checkShortcutStatus;
  void addDesktopShortcut;
  void openSidebarMission;
  void requestAddToDesktop;
  void navigateToSidebarEntrance;

  // 5. Boot Simulation Engine, Settings, Audio Pool & Save State
  const engine = new GameEngine();
  const settings = loadSettings();
  settings.lang = normalizeLang(settings.lang);
  setGlobalLang(settings.lang);
  engine.state.lang = settings.lang;
  engine.state.timeScale = settings.timeScale;

  nativeAudio.setBgmMuted(settings.bgmMuted);
  nativeAudio.setSfxMuted(settings.muted);
  // Immediately start warm regal Title Screen Overture BGM on boot (TikTok Native plays right away; Web/iOS unlocks on first touch!)
  nativeAudio.startBgm('title');
  void checkShortcutStatus(settings.desktopAdded || settings.desktopClaimed).then((st) => {
    if (st.exists && !settings.desktopAdded) {
      settings.desktopAdded = true;
      saveSettings(settings);
      markAllSurfacesDirty();
    }
  });

  const savedEnvelope = loadGameEnvelope(createInitialState());
  const hits = new LayeredHitManager();
  const scrolls = new LayeredScrollManager();

  const screens: Required<
    Pick<
      NativeScreenHooks,
      | 'renderTitle'
      | 'renderWorld'
      | 'renderHud'
      | 'renderBottomNav'
      | 'renderCouncilTab'
      | 'renderTechTab'
      | 'renderWarTab'
      | 'renderPackModal'
      | 'renderDossierModal'
      | 'renderActiveModal'
      | 'renderTutorial'
      | 'renderFxOverlay'
      | 'onMapDrag'
      | 'onMapZoom'
    >
  > = {
    renderTitle: renderTitleScreen,
    renderWorld: renderRealmWorld,
    renderHud: renderRealmHud,
    renderBottomNav: renderBottomNav,
    renderCouncilTab: renderCouncilDrawer,
    renderTechTab: renderTechDrawer,
    renderWarTab: renderWarDrawer,
    renderPackModal: renderPackSanctum,
    renderDossierModal: renderDossierModal,
    renderActiveModal: renderActiveSubModal,
    renderTutorial: renderTutorialSpotlight,
    renderFxOverlay: renderFxOverlay,
    onMapDrag: handleRealmMapDrag,
    onMapZoom: handleRealmMapZoom,
  };

  const guideTpl =
    HEROIC_SPIRITS.find((h) => h.id === 'herodotus') ??
    HEROIC_SPIRITS.find((h) => h.id === 'aristotle') ??
    HEROIC_SPIRITS[0];
  const guideCard = buildHeroicCard(guideTpl, false, 38);

  let lastAutoSaveAt = Date.now();
  let lastBattleClashTime = 0;
  let lastBattleUltPlayed = false;
  let lastBattleFinishPlayed = false;
  let lastCrisisSoundId = '';
  let firstFrameSignaled = false;
  let prevPackStage: PackModalState['stage'] = 'idle';
  let prevFlippedMask = '';
  let titleBasePacks = engine.state.packsAvailable;
  let titleBaseGold = engine.state.gold;

  const app: NativeAppContext = {
    engine,
    state: engine.state,
    lang: settings.lang,
    settings,
    savedEnvelope,
    assets: getNativeAssetStore(),
    audio: nativeAudio,
    hits,
    scrolls,
    safe: getSafeMetrics(runtime.logicalW, runtime.logicalH),
    viewport: { width: runtime.logicalW, height: runtime.logicalH, dpr: runtime.dpr },

    screenMode: 'title',
    activeTab: 'realm',
    councilSubTab: 'seats',
    selectedFormation: 'phalanx',
    mapCamera: {
      panX: 0,
      panY: 0,
      zoom: settings.mapZoom || 1,
      seasonPhase: 0,
    },

    packModal: {
      open: false,
      stage: 'idle',
      stageTimer: 0,
      burstRarity: 'A',
      justRevealedIdx: -1,
      dealAnimTimer: 0,
      multiMode: false,
    },
    dossierCardId: null,
    activeModal: null,
    tutorial: {
      step: -1,
      cardInspectUid: null,
      perkGuide: null,
      guideCard,
    },
    fx: {
      timeSec: 0,
      skyPillars: [],
      floatTexts: [],
      particles: [],
      toast: null,
      powerSurge: null,
      screenFlashAlpha: 0,
      screenFlashColor: '#fffbeb',
      screenShakeTimer: 0,
      screenShakeAmp: 0,
    },
    dirty: true,

    markDirty() {
      app.dirty = true;
      worldSurface.markDirty();
      uiSurface.markDirty();
      modalSurface.markDirty();
      tutorialSurface.markDirty();
    },

    openTab(tab: NativeMainTab) {
      if (tab === 'packs') {
        app.openPackModal();
        return;
      }
      if (app.packModal.open) {
        app.closePackModal();
      }
      if (app.activeTab !== tab) {
        app.activeTab = tab;
        app.fx.floatTexts.length = 0;
        app.fx.skyPillars.length = 0;
        app.audio.playTabSwitch();
      }
      markAllSurfacesDirty();
    },

    openPackModal(initialStage?: PackModalState['stage']) {
      app.packModal.open = true;
      app.packModal.stage = initialStage ?? (app.state.lastPull ? 'cards' : 'idle');
      app.packModal.stageTimer = 0;
      app.audio.playTabSwitch();
      markAllSurfacesDirty();
    },

    closePackModal() {
      app.packModal.open = false;
      app.packModal.stage = 'idle';
      app.tutorial.cardInspectUid = null;
      clearPackCardRects();
      cardFx.clear();
      prevPackStage = 'idle';
      prevFlippedMask = '';
      markAllSurfacesDirty();
    },

    openDossier(cardUid: string | null) {
      app.dossierCardId = cardUid;
      if (cardUid) {
        app.scrolls.reset('dossier');
        app.tutorial.cardInspectUid = null;
      }
      interactionRev += 1;
      modalSurface.markDirty();
      tutorialSurface.markDirty();
      app.dirty = true;
    },

    openModal(modal: NativeModalState) {
      app.activeModal = modal;
      app.scrolls.reset(`modal:${modal.kind}`);
      interactionRev += 1;
      modalSurface.markDirty();
      tutorialSurface.markDirty();
      app.dirty = true;
    },

    closeModal() {
      const closedKind = app.activeModal?.kind;
      app.activeModal = null;
      if (closedKind === 'victory' && app.state.victoryBannerId) {
        app.engine.dismissVictoryBanner();
      }
      if (closedKind === 'techUnlock' && app.state.recentTechUnlock) {
        app.engine.clearRecentTechUnlock();
      }
      interactionRev += 1;
      worldSurface.markDirty();
      modalSurface.markDirty();
      tutorialSurface.markDirty();
      app.dirty = true;
      if (closedKind === 'daily_checkin' && app.screenMode === 'title') {
        maybeTriggerDailyPerkGuide();
      }
    },

    triggerSkyPillar(settlement: SettlementId, color = '#fde047', label?: string) {
      app.fx.skyPillars.push({
        id: nextFxId++,
        settlement,
        color,
        label,
        elapsed: 0,
        duration: 2.0,
      });
      if (label) {
        app.engine.focusConstructionFx(settlement, { en: label, zh: label, es: label });
      }
      worldSurface.markDirty();
      app.dirty = true;
    },

    spawnFloatText(x: number, y: number, text: string, color = '#fde047', scale = 1) {
      app.fx.floatTexts.push({
        id: nextFxId++,
        x,
        y,
        text,
        color,
        scale,
        elapsed: 0,
        duration: 1.15,
      });
      tutorialSurface.markDirty();
      app.dirty = true;
    },

    spawnParticles(
      x: number,
      y: number,
      count: number,
      colors: readonly string[] = ['#fef08a', '#f59e0b', '#ffffff'],
      spread = 160
    ) {
      for (let i = 0; i < count; i++) {
        const ang = Math.random() * Math.PI * 2;
        const spd = 40 + Math.random() * spread;
        app.fx.particles.push({
          x,
          y,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - 40,
          size: 3 + Math.random() * 4,
          color: colors[i % colors.length],
          elapsed: 0,
          duration: 0.55 + Math.random() * 0.45,
          gravity: 240,
          shape: i % 3 === 0 ? 'diamond' : 'circle',
        });
      }
      tutorialSurface.markDirty();
      app.dirty = true;
    },

    showToast(text: string, color = 'rgba(251, 191, 36, 0.7)', durationSec = 2.2) {
      app.fx.toast = { text, color, elapsed: 0, duration: durationSec };
      tutorialSurface.markDirty();
      app.dirty = true;
    },

    showPowerSurge(delta: number, label?: string) {
      if (delta === 0 && !label) return;
      app.fx.powerSurge = {
        delta,
        label: label ?? app.tr('fx.power_surge', { delta: Math.round(delta) }),
        elapsed: 0,
        duration: 1.65,
      };
      tutorialSurface.markDirty();
      app.dirty = true;
    },

    saveNow(showFeedback = false) {
      if (app.screenMode !== 'game') {
        // Persist Title Screen Daily Check-In rewards cleanly onto existing save or pending starter balance
        const deltaPacks = Math.max(0, app.state.packsAvailable - titleBasePacks);
        const deltaGold = Math.max(0, app.state.gold - titleBaseGold);
        if (deltaPacks > 0 || deltaGold > 0) {
          app.state.packsAvailable = titleBasePacks;
          app.state.gold = titleBaseGold;
          if (app.savedEnvelope?.state) {
            app.savedEnvelope.state.packsAvailable += deltaPacks;
            app.savedEnvelope.state.gold += deltaGold;
            const updated = saveGameState(app.savedEnvelope.state);
            if (updated) app.savedEnvelope = updated;
          } else {
            queuePendingTitleRewards(deltaPacks, deltaGold);
          }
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

    persistSettings() {
      saveSettings(app.settings);
    },

    setLang(lang: Lang) {
      const norm = normalizeLang(lang);
      app.lang = norm;
      app.settings.lang = norm;
      app.state.lang = norm;
      setGlobalLang(norm);
      app.engine.setLang(norm);
      app.persistSettings();
      markAllSurfacesDirty();
    },

    startGame(forceNew = false) {
      let showOffline: { elapsedSec: number; gold: number; science: number; pop: number } | null =
        null;
      if (!forceNew && app.savedEnvelope) {
        app.engine.state = app.savedEnvelope.state;
        app.state = app.engine.state;
        app.engine.recomputeDerived();
        showOffline = computeOfflineEarnings(app.savedEnvelope.savedAt, app.engine.getRates());
      } else {
        app.engine.state = createInitialState();
        app.state = app.engine.state;
        consumePendingTitleRewards(app);
        app.engine.recomputeDerived();
      }

      if (app.state.rivalBoard.length === 0) {
        app.state.rivalBoard = generateRivalBoard(app.state.ageIndex, app.engine.getArmyPower());
      }

      app.state.lang = app.lang;
      app.state.timeScale = app.settings.timeScale;
      app.activeTab = 'realm';
      app.packModal.open = false;
      app.dossierCardId = null;
      app.activeModal = null;
      app.tutorial.perkGuide = null;
      app.screenMode = 'game';

      if (forceNew || !app.settings.tutorialDone) {
        app.tutorial.step = 0;
      } else if (showOffline) {
        app.openModal({ kind: 'offline', reward: showOffline });
        app.tutorial.step = -1;
      } else {
        app.tutorial.step = -1;
      }

      app.audio.unlock();
      app.audio.switchBgm('realm');
      app.saveNow(false);
      markAllSurfacesDirty();
    },

    triggerRewardedAd(placement: AdPlacement, onReward: () => void, meta?: AdRewardMeta) {
      app.audio.pauseForAd();
      const retry = () => app.triggerRewardedAd(placement, onReward, meta);
      const handleRewardComplete = () => {
        app.audio.resumeAfterAd();
        onReward();
        app.audio.playQuestClaim();
        app.saveNow(false);
        app.openModal({
          kind: 'ad_result',
          status: 'success',
          placement,
          title: meta?.title,
          subtitle: meta?.subtitle,
          rewardBadges:
            meta?.rewardBadges && meta.rewardBadges.length > 0
              ? meta.rewardBadges
              : getDefaultAdRewardBadges(placement),
        });
        markAllSurfacesDirty();
      };
      const handleStatus = (status: 'completed' | 'interrupted' | 'error' | 'busy', reason?: string) => {
        if (status === 'interrupted') {
          app.audio.resumeAfterAd();
          app.openModal({
            kind: 'ad_result',
            status: 'cancelled',
            placement,
            reason,
            onRetry: retry,
          });
          markAllSurfacesDirty();
        } else if (status === 'error' || status === 'busy') {
          if (status === 'error') {
            app.audio.resumeAfterAd();
          }
          app.openModal({
            kind: 'ad_result',
            status: 'failed',
            placement,
            reason: status === 'busy' ? 'busy' : reason,
            onRetry: retry,
          });
          markAllSurfacesDirty();
        }
      };

      if (!isTikTokMinisRuntime()) {
        showWebRewardedAd(placement, handleRewardComplete, handleStatus);
        return;
      }

      showRewardedAd(
        placement,
        handleRewardComplete,
        (adPlacement, done) => {
          app.openModal({
            kind: 'mockAd',
            placement: adPlacement,
            secsLeft: 2.2,
            onComplete: () => {
              app.closeModal();
              done();
            },
          });
        },
        handleStatus
      );
    },

    isWorldTimeFlowing() {
      return (
        app.screenMode === 'game' &&
        app.activeTab === 'realm' &&
        app.tutorial.step < 0 &&
        app.tutorial.perkGuide === null &&
        !app.packModal.open &&
        !app.dossierCardId &&
        !app.activeModal &&
        !app.state.recentTechUnlock
      );
    },

    t(bi: BiText | string) {
      return i18nT(bi, app.lang);
    },

    tr(key: string, params?: Record<string, string | number>) {
      return i18nTr(key, params, app.lang);
    },

    getPortraitCanvas: getUnifiedPortraitCanvas,
  };

  activeBundle = { app, runtime, stage, lightingRig, cardFx };
  syncHd2dAssetsToApp(app);

  const getDefaultAdRewardBadges = (placement: AdPlacement): string[] => {
    switch (placement) {
      case 'extra_packs':
        return [app.tr('ad_reward.extra_packs')];
      case 'daily_double':
        return [app.tr('ad_reward.daily_double')];
      case 'crisis_aid':
        return [app.tr('ad_reward.crisis_resolved'), app.tr('ad_reward.plus_1_pack')];
      case 'extend_reign':
        return [app.tr('ad_reward.extend_reign')];
      case 'war_orders':
        return [app.tr('ad_reward.war_orders')];
      case 'scout_refresh':
        return [app.tr('ad_reward.scout_refresh')];
      case 'day2_double':
        return [app.tr('ad_reward.checkin_2x')];
      default:
        return [app.tr('ad_reward.extra_packs')];
    }
  };

  let perkGuideCheckInFlight = false;
  let titleDailyPromptedDate: string | null = null;
  let suppressNextTitleAutoFlow = false;

  const maybeTriggerDailyPerkGuide = (): void => {
    if (!isTikTokRetentionUiVisible()) return;
    if (perkGuideCheckInFlight) return;
    if (
      app.screenMode !== 'title' ||
      app.tutorial.perkGuide !== null ||
      app.activeModal
    ) {
      return;
    }
    perkGuideCheckInFlight = true;
    const prevDeskAdded = app.settings.desktopAdded;
    const prevDeskClicked = app.settings.desktopClicked;
    void resolveDailyPerkGuideTarget(app.settings)
      .then((target) => {
        if (
          app.settings.desktopAdded !== prevDeskAdded ||
          app.settings.desktopClicked !== prevDeskClicked
        ) {
          app.persistSettings();
        }
        if (
          target &&
          app.screenMode === 'title' &&
          app.tutorial.perkGuide === null &&
          !app.activeModal
        ) {
          app.tutorial.perkGuide = target;
          markAllSurfacesDirty();
        }
      })
      .finally(() => {
        perkGuideCheckInFlight = false;
      });
  };

  const maybePromptDailyCheckIn = (fromSidebar: boolean): boolean => {
    const status = getDailyCheckInStatus(app.settings, { fromSidebar });
    if (!status.shouldAutoPrompt) return false;
    titleDailyPromptedDate = status.todayKey;
    app.openModal({
      kind: 'daily_checkin',
      day: status.nextDay,
      streak: status.streak,
      fromSidebar,
      alreadyClaimed: false,
    });
    return true;
  };

  const maybeRunTitleDailyFlow = (): void => {
    if (app.screenMode !== 'title' || app.activeModal || app.tutorial.perkGuide !== null) {
      return;
    }
    const fromSidebar = hasReturnedFromSidebar();
    const checkIn = getDailyCheckInStatus(app.settings, { fromSidebar });
    if (!checkIn.todayCheckedIn && titleDailyPromptedDate !== checkIn.todayKey) {
      maybePromptDailyCheckIn(fromSidebar);
      return;
    }
    maybeTriggerDailyPerkGuide();
  };

  onSidebarReturn(() => {
    const today = getLocalDateKey();
    const sideClaimed =
      app.settings.sidebarClaimedDate === today || app.settings.sidebarRewardedDate === today;
    if (!sideClaimed) {
      if (app.activeModal?.kind === 'ttRetention' && app.activeModal.retentionKind === 'sidebar') {
        app.activeModal.notice = '';
      } else if (
        !app.activeModal &&
        !app.packModal.open &&
        !app.dossierCardId &&
        app.tutorial.step < 0
      ) {
        app.tutorial.perkGuide = null;
        app.openModal({ kind: 'ttRetention', retentionKind: 'sidebar' });
      }
    } else if (app.screenMode === 'title' && !app.activeModal) {
      maybePromptDailyCheckIn(true);
    }
    markAllSurfacesDirty();
  });

  // 6. Preload all 19 core textures + 9 Octopath HD-2D pixel PNGs (zero fetch/XHR)
  void preloadHd2dAssets(() => {
    syncHd2dAssetsToApp(app);
    markAllSurfacesDirty();
  }).then(() => {
    fallbackPortraitCache.clear();
    clearPixelPortraitCache();
    syncHd2dAssetsToApp(app);
    markAllSurfacesDirty();
  });

  // 7. Subscribe to engine state mutations so UI stays reactive (true state-signature check filters no-op redraws)
  app.engine.subscribe(() => {
    app.dirty = true;
  });

  // 8. Bind unified Web + TikTok Minis Native touch/pointer/pinch/wheel input
  let draggingMap = false;
  bindInputEvents(runtime.canvas, {
    onAnyGesture: () => {
      app.audio.unlock();
      app.audio.startBgm(app.screenMode === 'title' ? 'title' : 'realm');
    },
    onPointerDown: (x, y) => {
      pointerDownActive = true;
      app.audio.unlock();
      app.audio.startBgm(app.screenMode === 'title' ? 'title' : 'realm');
      const scrollKey = app.scrolls.beginDrag(x, y);
      draggingMap =
        !scrollKey &&
        app.screenMode === 'game' &&
        app.activeTab === 'realm' &&
        !app.activeModal &&
        !app.packModal.open &&
        !app.dossierCardId &&
        !isTutorialSpotlightActive(app);
    },
    onPointerMove: (_x, _y, dx, dy) => {
      if (app.scrolls.dragBy(dy)) {
        uiSurface.markDirty();
        modalSurface.markDirty();
        app.dirty = true;
        return;
      }
      if (draggingMap) {
        screens.onMapDrag(dx, dy, app);
        worldSurface.markDirty();
        app.dirty = true;
      }
    },
    onPointerUp: (_x, _y, _id, _wasDrag, _vx, vy) => {
      pointerDownActive = false;
      app.scrolls.endDrag(vy);
      draggingMap = false;
    },
    onTap: (x, y) => {
      setRealmTapPoint(x, y);
      hits.syncComposed();
      if (app.hits.dispatchTap(x, y)) {
        markAllSurfacesDirty();
      }
    },
    onPinchZoom: (factor, cx, cy) => {
      if (
        app.screenMode !== 'game' ||
        app.activeTab !== 'realm' ||
        app.activeModal ||
        app.packModal.open ||
        app.dossierCardId
      ) {
        return;
      }
      recentZoomTimer = 0.35;
      screens.onMapZoom(factor, cx, cy, app);
      worldSurface.markDirty();
      app.dirty = true;
    },
    onWheel: (deltaY, x, y) => {
      if (app.scrolls.wheelBy(x, y, deltaY)) {
        uiSurface.markDirty();
        modalSurface.markDirty();
        app.dirty = true;
      } else if (
        app.screenMode === 'game' &&
        app.activeTab === 'realm' &&
        !app.activeModal &&
        !app.packModal.open &&
        !app.dossierCardId
      ) {
        recentZoomTimer = 0.35;
        const factor = deltaY < 0 ? 1.06 : 0.94;
        screens.onMapZoom(factor, x, y, app);
        worldSurface.markDirty();
        app.dirty = true;
      }
    },
  });

  // 9. Lifecycle pause/resume & auto-save on hide
  registerLifecycle(
    () => {
      app.audio.handleAppHide();
      app.saveNow(false);
    },
    () => {
      app.audio.handleAppShow();
      markAllSurfacesDirty();
    }
  );

  // Window & container ResizeObserver sync on Web (prevents canvas/hit-target coordinate drift on pane resize!)
  if (!isTikTokNative() && typeof window !== 'undefined') {
    const syncWebResize = () => {
      const next = stage.resize();
      app.viewport = { width: next.logicalW, height: next.logicalH, dpr: next.dpr };
      app.safe = getSafeMetrics(next.logicalW, next.logicalH);
      markAllSurfacesDirty();
    };
    window.addEventListener('resize', syncWebResize);
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(() => syncWebResize());
      ro.observe(runtime.canvas.parentElement ?? runtime.canvas);
    }
    window.addEventListener('pagehide', () => app.saveNow(false));
  }

  // 10. Expose deterministic QA automation API on `window.__nativeTest`
  if (typeof window !== 'undefined') {
    const win = window as unknown as Record<string, unknown>;
    win.__nativeTest = {
      getApp: () => app,
      getEngineInfo: (): Hd2dEngineInfo => ({
        renderer: 'pixi-webgl-hd2d',
        pixiVersion: runtime.pixiVersion,
        pixelPortraitsLoaded: arePixelPortraitsLoaded(),
        pixelCapitalLoaded: Boolean(getRawImage('pixel_capital_hd2d')),
        dpr: runtime.dpr,
        logicalW: runtime.logicalW,
        logicalH: runtime.logicalH,
        isTikTok: runtime.isTikTok,
        layers: [...HD2D_LAYER_NAMES],
        surfaceVersions: {
          world: worldSurface.version,
          ui: uiSurface.version,
          sanctum: sanctumSurface.version,
          modal: modalSurface.version,
          tutorial: tutorialSurface.version,
        },
      }),
      getPerfStats: (): Hd2dPerfStats => ({
        worldUploads: worldSurface.version,
        uiUploads: uiSurface.version,
        sanctumUploads: sanctumSurface.version,
        modalUploads: modalSurface.version,
        tutorialUploads: tutorialSurface.version,
        fps: Math.round(smoothedFps),
        highMotion: lastHighMotion,
        hasColorMatrixFilter: lightingRig.hasColorMatrixFilter(),
        preserveDrawingBuffer: runtime.preserveDrawingBuffer,
        worldDpr: worldSurface.dpr,
        uiDpr: uiSurface.dpr,
        titleCoverWebGL: titleCoverSprite.visible,
        techBandUploads: techScroller.bandUploads,
        techBandCount: techScroller.cachedBandCount,
        techScrollerVisible: techScroller.isVisible,
        bgmTrack: app.audio.getCurrentBgmTrack(),
      }),
      getHits: () => {
        hits.syncComposed();
        return app.hits.getHits().map((h) => ({ id: h.id, x: h.x, y: h.y, w: h.w, h: h.h }));
      },
      tapHit: (id: string) => {
        hits.syncComposed();
        const h = app.hits.getHits().find((r) => r.id === id);
        if (!h) return false;
        h.onTap();
        markAllSurfacesDirty();
        return true;
      },
      tapXY: (x: number, y: number) => {
        setRealmTapPoint(x, y);
        hits.syncComposed();
        const handled = app.hits.dispatchTap(x, y);
        if (handled) markAllSurfacesDirty();
        return handled;
      },
      openTab: (tab: NativeMainTab) => app.openTab(tab),
      startGame: (forceNew = false) => app.startGame(forceNew),
      openScreen: (name: QaScreenName) => {
        suppressNextTitleAutoFlow = true;
        return openQaScreen(app, name, markAllSurfacesDirty);
      },
      getTitleLayout: () => getTitleLayout(app),
      setLang: (lang: Lang) => app.setLang(lang),
      startPackOpen: (multi = 1) => startPackOpenSequence(app, multi),
    };
  }

  // Fast deterministic state-signature builders (eliminate redundant full-screen gl.texImage2D uploads!)
  const computeTitleUiSignature = (coverReady: boolean): string => {
    return [
      interactionRev,
      app.viewport.width,
      app.viewport.height,
      uiSurface.dpr,
      app.lang,
      app.savedEnvelope ? app.savedEnvelope.savedAt : 'none',
      app.assets.loadedCount,
      app.activeModal ? app.activeModal.kind : 'none',
      app.tutorial.perkGuide ?? '',
      app.settings.desktopAdded ? 1 : 0,
      app.settings.desktopClaimed ? 1 : 0,
      app.settings.desktopClicked ? 1 : 0,
      app.settings.sidebarClaimedDate ?? '',
      app.settings.sidebarRewardedDate ?? '',
      app.settings.sidebarClicked ? 1 : 0,
      hasReturnedFromSidebar() ? 1 : 0,
      app.settings.lastCheckInDate ?? '',
      app.settings.todayCheckedIn ? 1 : 0,
      coverReady ? 1 : 0,
    ].join('|');
  };

  const computeUiSignature = (): string => {
    const s = app.state;
    const rates = app.engine.getRates();
    const army = Math.round(app.engine.getArmyPower());
    const curSeason = getDominantSeason(getEffectiveSeasonPhase(app));
    const paused = !app.isWorldTimeFlowing() ? 1 : 0;
    const tweeningBucket = isHudCounterTweening(app) ? Math.floor(app.fx.timeSec * 20) : 0;
    let cityHash = 0;
    const lv = s.settlementLevels;
    const up = s.settlementUpgrades;
    const cf = s.cityFocus;
    for (const k in lv) {
      const id = k as SettlementId;
      const fCode = (cf?.[id] ?? 'b').charCodeAt(0);
      cityHash = (cityHash * 31 + (lv[id] ?? 0) * 17 + (up?.[id] ?? 1) * 7 + fCode) | 0;
    }
    const seatHash = Object.values(s.council ?? {}).join(',');
    const policyHash = Object.values(s.activePolicies ?? {}).join(',');
    const battleKey =
      app.activeTab === 'war' && s.liveBattle
        ? `b:${s.liveBattle.finished ? `fin:${Math.floor(app.fx.timeSec * 10)}` : Math.floor(app.fx.timeSec * 45)}:${s.liveBattle.formation}:${s.liveBattle.skillUsed ? 1 : 0}`
        : app.activeTab === 'war'
        ? `wm:${Math.floor(app.fx.timeSec * 10)}`
        : app.activeTab === 'council' && app.councilSubTab === 'seats' && app.engine.getCouncilResonancePairs().length > 0
        ? `cr:${Math.floor(app.fx.timeSec * 12)}`
        : '';
    // IMPORTANT: `tech` scroll is handled 100% by `TechGpuScroller` on GPU -> NEVER include `drawer:tech`
    // scroll offset in `uiSig` so `uiSurface` stays completely frozen (0 uploads during Tech Tree scrolling!)
    const scrollPrefix =
      app.activeTab === 'council'
        ? 'drawer:council:'
        : app.activeTab === 'war'
        ? 'drawer:war'
        : '';
    const scrollSig = scrollPrefix ? scrolls.getSignature(scrollPrefix) : '';

    return [
      interactionRev,
      app.viewport.width,
      app.viewport.height,
      app.lang,
      app.activeTab,
      app.councilSubTab,
      app.selectedFormation,
      paused,
      s.ageIndex,
      Math.floor(s.year),
      s.eraScore,
      s.timeScale,
      curSeason,
      s.goldenAgeSec > 0 ? Math.floor(s.goldenAgeSec) : 0,
      Math.round(s.population),
      Math.round(s.gold),
      Math.round(s.science),
      Math.round(s.culture),
      army,
      Math.round(rates.goldPerSec),
      Math.round(rates.sciPerSec),
      Math.round(rates.culturePerSec),
      s.unlockedCivPolicyIds.length,
      Math.floor(s.goldenAgeProgress),
      s.happinessFestivalSec > 0 ? Math.floor(s.happinessFestivalSec) : 0,
      s.victoryClaimedIds.length,
      s.packsAvailable,
      s.onlinePacksReady,
      s.warOrders,
      s.activeCrisis?.id ?? '',
      s.claimedQuestIds.length,
      s.unlockedTechIds.length,
      s.eurekaTechIds.length,
      s.builtWonderIds.length,
      s.livingRoster.length,
      s.heroicSpirits.length,
      s.everOwnedTemplateIds.length,
      s.totalTrainCount,
      s.conqueredCount,
      policyHash,
      seatHash,
      cityHash,
      s.rivalBoard
        .map(
          (r) =>
            `${r.conquered ? 1 : 0}${r.diplomacy?.tradeActive ? 1 : 0}${r.diplomacy?.researchPact ? 1 : 0}${r.diplomacy?.attitude?.[0] ?? 'g'}${Math.ceil(r.diplomacy?.tributeCooldownSec ?? 0)}`
        )
        .join(','),
      app.tutorial.step,
      app.tutorial.perkGuide ?? '',
      app.activeModal?.kind ?? '',
      app.dossierCardId ?? '',
      app.settings.desktopClaimed ? 1 : 0,
      app.settings.desktopClicked ? 1 : 0,
      app.settings.sidebarClaimedDate ?? '',
      app.settings.sidebarClicked ? 1 : 0,
      hasReturnedFromSidebar() ? 1 : 0,
      app.settings.lastCheckInDate ?? '',
      app.assets.loadedCount,
      tweeningBucket,
      battleKey,
      scrollSig,
    ].join('|');
  };

  const computeModalSignature = (): string => {
    const m = app.activeModal;
    const s = app.state;
    let mDetail = '';
    if (m) {
      if (m.kind === 'mockAd') {
        // Cap mockAd countdown redraws to 10Hz max
        mDetail = `mockAd:${Math.ceil(Math.max(0, m.secsLeft) * 10)}`;
      } else if (m.kind === 'settings') {
        mDetail = `set:${m.confirmResetArmed ? 1 : 0}:${m.feedbackMsg ?? ''}:${app.settings.bgmMuted ? 1 : 0}:${app.settings.muted ? 1 : 0}:${app.settings.timeScale}:${app.settings.seasonMode}:${app.mapCamera.zoom.toFixed(2)}:${app.settings.desktopClaimed ? 1 : 0}:${app.settings.sidebarClaimedDate ?? ''}:${hasReturnedFromSidebar() ? 1 : 0}`;
      } else if (m.kind === 'settlement') {
        mDetail = `st:${m.settlementId}:${s.settlementLevels[m.settlementId]}:${s.settlementUpgrades?.[m.settlementId] ?? 1}:${s.cityFocus?.[m.settlementId] ?? 'b'}:${Math.ceil(s.cityProjectCdSec?.festival ?? 0)}:${Math.ceil(s.cityProjectCdSec?.symposium ?? 0)}:${Math.ceil(s.cityProjectCdSec?.muster ?? 0)}:${Math.round(s.gold)}:${Math.round(s.science)}:${s.builtWonderIds.length}`;
      } else if (m.kind === 'daily_checkin') {
        mDetail = `dc:${m.day}:${m.streak}:${m.alreadyClaimed ? 1 : 0}:${m.notice ?? ''}`;
      } else if (m.kind === 'ttRetention') {
        mDetail = `tt:${m.retentionKind}:${m.notice ?? ''}:${app.settings.sidebarClaimedDate ?? ''}:${hasReturnedFromSidebar() ? 1 : 0}:${app.settings.desktopClaimed ? 1 : 0}`;
      } else if (m.kind === 'seatPicker') {
        mDetail = `sp:${m.seatId}:${s.livingRoster.length}:${s.heroicSpirits.length}`;
      } else if (m.kind === 'policy') {
        mDetail = `pol:${m.subTab ?? 'trees'}:${Object.values(s.activePolicies ?? {}).join(',')}:${s.unlockedCivPolicyIds.length}:${Math.round(s.culture)}:${s.unlockedTechIds.length}`;
      } else if (m.kind === 'victory') {
        mDetail = `vic:${s.victoryBannerId ?? ''}:${s.victoryClaimedIds.length}:${s.conqueredCount}:${s.unlockedTechIds.length}:${s.unlockedCivPolicyIds.length}:${s.builtWonderIds.length}:${s.heroicSpirits.length}`;
      } else if (m.kind === 'crisis') {
        mDetail = `cr:${s.activeCrisis?.id ?? ''}:${Math.round(s.gold)}`;
      } else if (m.kind === 'techUnlock') {
        mDetail = `tu:${m.tech.id}`;
      } else if (m.kind === 'ad_result') {
        mDetail = `ad:${m.status}:${m.placement}`;
      } else if (m.kind === 'spirit_ascension') {
        mDetail = `sa:${m.spiritUid}:${Math.floor(app.fx.timeSec * 12)}`;
      } else {
        mDetail = m.kind;
      }
    }
    const dossierCard = app.dossierCardId
      ? s.livingRoster.find((c) => c.uid === app.dossierCardId) ??
        s.heroicSpirits.find((c) => c.uid === app.dossierCardId) ??
        s.lastPull?.find((c) => c.uid === app.dossierCardId)
      : null;
    const dDetail = dossierCard
      ? `dos:${dossierCard.uid}:lv${dossierCard.level}:sh${dossierCard.shards ?? 0}:ls${dossierCard.lifespan}:ext${s.adExtendReignLeft}:${Math.round(s.gold)}`
      : app.dossierCardId ?? '';
    const scrollSig = `${scrolls.getSignature('modal:')}${scrolls.getSignature('dossier')}`;
    return `${interactionRev}|${app.viewport.width}x${app.viewport.height}|${app.lang}|${app.screenMode}|${app.assets.loadedCount}|${mDetail}|${dDetail}|${scrollSig}`;
  };

  const computeIsHighMotion = (): boolean => {
    if (pointerDownActive || draggingMap || recentZoomTimer > 0) return true;
    if (scrolls.hasActiveMotion()) return true;
    if (
      app.fx.particles.length > 0 ||
      app.fx.floatTexts.length > 0 ||
      app.fx.screenShakeTimer > 0 ||
      app.fx.screenFlashAlpha > 0.01 ||
      Boolean(app.fx.powerSurge)
    ) {
      return true;
    }
    if (app.screenMode === 'game') {
      if (
        app.packModal.open &&
        (app.packModal.stage === 'tearing' ||
          app.packModal.stage === 'burst' ||
          app.packModal.dealAnimTimer < 2.2 ||
          recentSanctumFlipTimer > 0 ||
          cardFx.hasActiveBurst())
      ) {
        return true;
      }
      if (app.activeTab === 'war' && app.state.liveBattle && !app.state.liveBattle.finished) {
        return true;
      }
      if (
        app.activeTab === 'realm' &&
        !app.packModal.open &&
        (app.state.mapPulseTimer > 0 || app.fx.skyPillars.length > 0)
      ) {
        return true;
      }
    }
    return false;
  };

  // 11. Adaptive Thermal-Safe Unified Simulation + Dirty-Hashed Layered WebGL Render Loop
  let lastRenderTs = 0;

  const frame = (tsMs: number) => {
    const nowSec = tsMs / 1000;
    const highMotionNow = computeIsHighMotion();
    if (highMotionNow) {
      highMotionHoldUntilSec = Math.max(highMotionHoldUntilSec, nowSec + 0.25);
    }
    const isHighMotion = highMotionNow || nowSec < highMotionHoldUntilSec;
    lastHighMotion = isHighMotion;

    // On TikTok Native phones: Calm Mode targets 30fps, High-Motion Mode boosts seamlessly to 60fps!
    if (runtime.isTikTok && !isHighMotion && lastRenderTs > 0 && tsMs - lastRenderTs < 31.5) {
      requestFrame(frame);
      return;
    }

    const dt =
      lastRenderTs > 0 ? Math.min(0.05, Math.max(0.001, (tsMs - lastRenderTs) / 1000)) : 0.016;
    lastRenderTs = tsMs;
    const instantFps = dt > 0 ? Math.min(60, 1 / dt) : 60;
    smoothedFps = smoothedFps * 0.88 + instantFps * 0.12;

    if (recentZoomTimer > 0) recentZoomTimer = Math.max(0, recentZoomTimer - dt);
    if (recentSanctumFlipTimer > 0) recentSanctumFlipTimer = Math.max(0, recentSanctumFlipTimer - dt);

    app.state = app.engine.state;
    const flowing = app.isWorldTimeFlowing();

    // Only advance liveBattle while War tab is actively visible (never off-screen or behind modals/packs!)
    const battleActiveOnScreen =
      app.screenMode === 'game' &&
      app.activeTab === 'war' &&
      !app.packModal.open &&
      !app.activeModal &&
      !app.dossierCardId;

    // Always invoke engine.tick(dt, flowing, battleActiveOnScreen) so world/battle pause cleanly off-screen
    if (app.screenMode === 'game') {
      app.engine.tick(dt, flowing, battleActiveOnScreen);
    }

    // Auto-surface tech unlock celebration modal
    if (app.state.recentTechUnlock && (!app.activeModal || app.activeModal.kind !== 'techUnlock')) {
      app.openModal({ kind: 'techUnlock', tech: app.state.recentTechUnlock });
    }

    // Auto-surface Civ V Victory celebration modal when any of the 4 victories is newly achieved!
    if (
      app.screenMode === 'game' &&
      app.state.victoryBannerId &&
      !app.activeModal &&
      !app.packModal.open &&
      !app.state.liveBattle
    ) {
      app.audio.playJackpot();
      app.openModal({ kind: 'victory' });
    }

    // Auto-surface First Eternal Spirit Ascension Guidance modal once per player (deferred during Live Battle / Pack Rip)
    if (
      app.screenMode === 'game' &&
      app.state.newlyAscendedSpiritUid &&
      !app.settings.firstSpiritGuideShown &&
      !app.activeModal &&
      !app.packModal.open &&
      !app.dossierCardId &&
      !app.state.liveBattle &&
      app.tutorial.step < 0
    ) {
      const spUid = app.state.newlyAscendedSpiritUid;
      if (app.state.heroicSpirits.some((c) => c.uid === spUid)) {
        app.audio.playEraUp();
        app.openModal({ kind: 'spirit_ascension', spiritUid: spUid });
      } else {
        app.engine.clearNewlyAscendedSpirit();
      }
    }

    // Smooth 4-season cycle (~38s per season at 1x) when flowing in auto mode
    if (flowing && app.settings.seasonMode === 'auto') {
      app.mapCamera.seasonPhase =
        (app.mapCamera.seasonPhase + (dt * app.state.timeScale) / 38) % 4;
    }

    // Auto-save every 15s during active play
    if (app.screenMode === 'game' && Date.now() - lastAutoSaveAt >= 15_000) {
      app.saveNow(false);
    }

    // Crisis alert sound cue
    if (app.state.activeCrisis && app.state.activeCrisis.id !== lastCrisisSoundId) {
      lastCrisisSoundId = app.state.activeCrisis.id;
      app.audio.playCrisis();
    } else if (!app.state.activeCrisis) {
      lastCrisisSoundId = '';
    }

    // Live Battle layered SFX cues (strictly muted while battle is off-screen / paused behind modals or packs)
    const battle = app.state.liveBattle;
    if (battle) {
      if (battleActiveOnScreen && !battle.finished && app.fx.timeSec - lastBattleClashTime > 0.42) {
        lastBattleClashTime = app.fx.timeSec;
        app.audio.playBattleClash(battle.formation);
      }
      if (battleActiveOnScreen && battle.skillUsed && !lastBattleUltPlayed) {
        lastBattleUltPlayed = true;
        app.audio.playUltCast();
      }
      if (battleActiveOnScreen && battle.finished && !lastBattleFinishPlayed) {
        lastBattleFinishPlayed = true;
        if (battle.won) app.audio.playVictory();
        else app.audio.playDefeat();
      }
    } else {
      lastBattleUltPlayed = false;
      lastBattleFinishPlayed = false;
    }

    // Tick Pack Sanctum animations
    if (app.packModal.open) {
      tickPackSanctum(app, dt);
    }

    // Tick Web Mock Rewarded Ad countdown (modalSurface signature caps redraws at <=10Hz)
    if (app.activeModal?.kind === 'mockAd') {
      app.activeModal.secsLeft -= dt;
      if (app.activeModal.secsLeft <= 0) {
        const complete = app.activeModal.onComplete;
        complete();
      }
    }

    const hadFxOverlay = tickFx(app, dt);
    const scrollMoved = app.scrolls.tick(dt);
    if (scrollMoved) {
      uiSurface.markDirty();
      modalSurface.markDirty();
    }

    // Apply GPU screen shake on the root stage (zero Canvas2D overhead)
    if (app.fx.screenShakeTimer > 0) {
      const sx = (Math.random() * 2 - 1) * app.fx.screenShakeAmp;
      const sy = (Math.random() * 2 - 1) * app.fx.screenShakeAmp;
      stage.root.position.set(sx, sy);
    } else if (stage.root.position.x !== 0 || stage.root.position.y !== 0) {
      stage.root.position.set(0, 0);
    }

    const effSeasonPhase = getEffectiveSeasonPhase(app);

    // ── LAYER 1-3: World Base (`worldLayer`) + HD-2D Lighting (`worldLightingLayer`) + GPU Particles (`worldParticleLayer`) ──
    if (app.screenMode === 'title') {
      stage.worldLayer.visible = true;
      stage.worldLightingLayer.visible = true;
      stage.worldParticleLayer.visible = true;
      // Render `title_cover.jpg` directly as a native WebGL `PIXI.Sprite` (ZERO Canvas2D resample!)
      // and keep 1.5x `worldSurface` hidden on Title Screen!
      worldSurface.sprite.visible = false;
      const coverReady = syncTitleCoverSprite();
      hits.clearLayer('world');
      scrolls.clearLayer('world');

      // Ensure GPU Tech Scroller is cleanly hidden on Title Screen
      techScroller.hide();
      hits.clearLayer('techScroll');
      techHitsForceDirty = true;

      // Render ALL Title Screen chrome (vignettes, gold title, diamond divider, subtitle, Settings, 3 Perks, CTA)
      // on `uiSurface` at FULL crisp `Math.min(dpr, 2)` resolution (static-cached: 0 uploads/sec at idle!)
      uiSurface.sprite.visible = true;
      const enteredTitleScreen = lastWorldMode !== 'title';
      if (enteredTitleScreen) {
        titleBasePacks = app.state.packsAvailable;
        titleBaseGold = app.state.gold;
        if (suppressNextTitleAutoFlow) {
          suppressNextTitleAutoFlow = false;
        } else {
          maybeRunTitleDailyFlow();
        }
      }
      const titleUiSig = computeTitleUiSignature(coverReady);
      if (enteredTitleScreen || titleUiSig !== lastTitleUiSig || uiSurface.version === 0) {
        lastWorldMode = 'title';
        lastTitleUiSig = titleUiSig;
        lastUiSig = '';
        hits.beginLayer('ui');
        scrolls.beginLayer('ui');
        const uCtx = uiSurface.beginDraw(true);
        renderTitleScreen(uCtx, app, {
          staticForGpuOverlay: true,
          skipCoverBackground: coverReady,
        });
        uiSurface.commit();
        hits.endLayer();
        scrolls.endLayer();
      }

      // GPU sunbeams & 34 rising golden embers animate effortlessly over the native WebGL cover art
      lightingRig.update(dt, 'title', effSeasonPhase);

      // Hide Pack Sanctum layer on Title screen
      sanctumSurface.sprite.visible = false;
      hits.clearLayer('sanctum');
      scrolls.clearLayer('sanctum');
      lastSanctumSig = '';
      cardFx.update(dt, { mode: 'hidden' });
    } else {
      lastTitleUiSig = '';
      suppressNextTitleAutoFlow = false;
      titleCoverSprite.visible = false;

      if (app.packModal.open) {
        // Pack Sanctum is 100% full-screen opaque: hide ALL world layers completely!
        stage.worldLayer.visible = false;
        stage.worldLightingLayer.visible = false;
        stage.worldParticleLayer.visible = false;
        worldSurface.sprite.visible = false;
        hits.clearLayer('world');
        scrolls.clearLayer('world');
        lightingRig.update(dt, 'hidden', effSeasonPhase);
      } else if (app.activeTab !== 'realm') {
        // Opaque Council/Tech/War drawer covers below `drawerTopY`:
        // Freeze `worldSurface` completely (0 redraws/sec!) while keeping the frozen top HUD backdrop crisp,
        // and hide `worldLightingLayer` & `worldParticleLayer` to eliminate wasted GPU fill!
        stage.worldLayer.visible = true;
        stage.worldLightingLayer.visible = false;
        stage.worldParticleLayer.visible = false;
        worldSurface.sprite.visible = true;

        if (lastWorldMode !== 'realm' || worldSurface.version === 0) {
          lastWorldMode = 'realm';
          const wCtx = worldSurface.beginDraw(true);
          screens.renderWorld(wCtx, app);
          worldSurface.commit();
        }
        hits.clearLayer('world');
        scrolls.clearLayer('world');
        lightingRig.update(dt, 'hidden', effSeasonPhase);
      } else {
        // Live Realm tab: throttle diorama redraws to 20fps (30fps while panning/zooming), freeze behind modals!
        stage.worldLayer.visible = true;
        stage.worldLightingLayer.visible = true;
        stage.worldParticleLayer.visible = true;
        worldSurface.sprite.visible = true;

        const coveredByModal = Boolean(app.activeModal || app.dossierCardId);
        worldDrawAccum += dt;
        const worldInterval = draggingMap || recentZoomTimer > 0 ? 0.033 : 0.05;
        const needWorldDraw =
          lastWorldMode !== 'realm' ||
          worldSurface.version === 0 ||
          worldSurface.dirty ||
          (!coveredByModal && worldDrawAccum >= worldInterval);

        if (needWorldDraw) {
          lastWorldMode = 'realm';
          worldDrawAccum = 0;
          hits.beginLayer('world');
          scrolls.beginLayer('world');
          const wCtx = worldSurface.beginDraw(true);
          screens.renderWorld(wCtx, app);
          worldSurface.commit();
          hits.endLayer();
          scrolls.endLayer();
        }

        const cityAnchors = collectCityAnchors(app);
        const skyPillars = collectSkyPillars(app);
        const lightingMode: Hd2dLightingMode = 'realm';
        lightingRig.update(dt, lightingMode, effSeasonPhase, cityAnchors, skyPillars);
      }

      // ── LAYER 4: UI & Drawers (`uiLayer` — true state-signature dirty check: 0 uploads/sec at rest!) ──
      // Keep TechGpuScroller VISIBLE behind modalLayer (e.g. TECH DISCOVERY / Dossier) so Tech Tree is NEVER blank!
      const showTechGpuScroller = app.activeTab === 'tech' && !app.packModal.open;
      const modalCoversTech = Boolean(app.activeModal || app.dossierCardId);

      if (app.packModal.open) {
        uiSurface.sprite.visible = false;
        hits.clearLayer('ui');
        scrolls.clearLayer('ui');
        lastUiSig = '';
      } else {
        uiSurface.sprite.visible = true;
        const uiSig = computeUiSignature();
        if (uiSig !== lastUiSig || uiSurface.version === 0) {
          lastUiSig = uiSig;
          hits.beginLayer('ui');
          scrolls.beginLayer('ui');
          const uCtx = uiSurface.beginDraw(true);

          if (app.activeTab === 'council') screens.renderCouncilTab(uCtx, app);
          else if (app.activeTab === 'tech') renderTechDrawerChrome(uCtx, app, !showTechGpuScroller);
          else if (app.activeTab === 'war') screens.renderWarTab(uCtx, app);

          screens.renderHud(uCtx, app);
          screens.renderBottomNav(uCtx, app);

          uiSurface.commit();
          hits.endLayer();
          scrolls.endLayer();
        }
      }

      // ── LAYER 4B: GPU-Accelerated 60fps Tech Tree Scroller (`TechGpuScroller` — 0 uiUploads during scroll!) ──
      if (showTechGpuScroller) {
        const techScrollState = app.scrolls.getScroll(TECH_SCROLL_KEY);
        const { hitsDirty } = techScroller.sync(app, techScrollState, techHitsForceDirty);
        if (modalCoversTech) {
          // Stay crisply visible & freshly synced behind modalLayer, but block all Tech Tree hit regions
          hits.clearLayer('techScroll');
          techHitsForceDirty = true;
        } else {
          techHitsForceDirty = false;
          if (hitsDirty) {
            hits.beginLayer('techScroll');
            techScroller.syncHits(app, techScrollState.offset);
            hits.endLayer();
          }
        }
      } else {
        techScroller.hide();
        hits.clearLayer('techScroll');
        techHitsForceDirty = true;
      }

      // ── LAYER 5: Pack Sanctum (`sanctumLayer` + real-time WebGL `Hd2dCardFxLayer`) ──
      if (app.packModal.open) {
        sanctumSurface.sprite.visible = true;
        sanctumIdleAccum += dt;
        const flippedArr = app.state.lastPullFlipped ?? [];
        const nextMask = flippedArr.map((f) => (f ? '1' : '0')).join('');
        const pullStatsSig = (app.state.lastPull ?? [])
          .map((c) => `${c.uid}:${c.level}:${c.lifespan}:${c.shards}`)
          .join(',');
        const sanctumKey = `${interactionRev}|${app.packModal.stage}|${nextMask}|${pullStatsSig}|${app.state.packsAvailable}|${app.state.onlinePacksReady}|${Math.floor(app.state.onlinePackChargeSec)}|${app.lang}|${app.assets.loadedCount}`;
        const fastSanctum =
          app.packModal.stage === 'tearing' ||
          app.packModal.stage === 'burst' ||
          app.packModal.dealAnimTimer < 2.2 ||
          recentSanctumFlipTimer > 0;
        const shouldDrawSanctum =
          sanctumKey !== lastSanctumSig ||
          sanctumSurface.version === 0 ||
          fastSanctum ||
          sanctumIdleAccum >= 0.1;

        if (shouldDrawSanctum) {
          lastSanctumSig = sanctumKey;
          sanctumIdleAccum = 0;
          hits.beginLayer('sanctum');
          scrolls.beginLayer('sanctum');
          const sCtx = sanctumSurface.beginDraw(true);
          screens.renderPackModal(sCtx, app);
          sanctumSurface.commit();
          hits.endLayer();
          scrolls.endLayer();
        }

        // Sync revealed card rects into Tutorial Spotlight & Hd2dCardFxLayer
        const revealedRects = getRevealedCardRects();
        clearPackCardRects();
        const fxCardRects: CardFxRect[] = [];
        let topRarity: Rarity = app.packModal.burstRarity;

        for (let i = 0; i < revealedRects.length; i++) {
          const r = revealedRects[i];
          registerPackCardRect(r.uid, { x: r.x, y: r.y, w: r.w, h: r.h });
          const isFaceUp = Boolean(flippedArr[r.idx]);
          fxCardRects.push({
            uid: r.uid,
            idx: r.idx,
            rarity: r.rarity,
            x: r.x,
            y: r.y,
            w: r.w,
            h: r.h,
            revealed: isFaceUp,
          });
          if (isFaceUp && RARITY_RANK[r.rarity] > RARITY_RANK[topRarity]) {
            topRarity = r.rarity;
          }
        }

        // Fire GPU burst when entering pack burst stage
        if (app.packModal.stage === 'burst' && prevPackStage !== 'burst') {
          cardFx.triggerPackBurst(
            runtime.logicalW * 0.5,
            runtime.logicalH * 0.44,
            app.packModal.burstRarity
          );
        }
        prevPackStage = app.packModal.stage;

        // Fire GPU card flip burst when a card transitions face-down -> face-up
        if (prevFlippedMask && nextMask.length === prevFlippedMask.length && nextMask !== prevFlippedMask) {
          recentSanctumFlipTimer = 0.55;
          for (let i = 0; i < fxCardRects.length; i++) {
            const cr = fxCardRects[i];
            const idx = cr.idx ?? i;
            if (nextMask[idx] === '1' && prevFlippedMask[idx] === '0') {
              cardFx.burstAt(cr.x + cr.w * 0.5, cr.y + cr.h * 0.5, cr.rarity);
            }
          }
        }
        prevFlippedMask = nextMask;

        const fxMode: CardFxStageMode =
          app.packModal.stage === 'idle'
            ? 'foil'
            : app.packModal.stage === 'tearing'
            ? 'tearing'
            : app.packModal.stage === 'burst'
            ? 'burst'
            : 'reveal';

        cardFx.update(dt, {
          mode: fxMode,
          cardRects: fxCardRects,
          focusX: runtime.logicalW * 0.5,
          focusY: fxMode === 'foil' ? runtime.logicalH * 0.42 : runtime.logicalH * 0.44,
          highlightRarity: fxMode === 'foil' ? 'SS' : topRarity,
        });
      } else {
        sanctumSurface.sprite.visible = false;
        hits.clearLayer('sanctum');
        scrolls.clearLayer('sanctum');
        lastSanctumSig = '';
        cardFx.update(dt, { mode: 'hidden' });
        prevPackStage = 'idle';
        prevFlippedMask = '';
      }
    }

    // ── LAYER 6: Hero Dossier & Sub-Modals (`modalLayer` — state-signature dirty check: 0 uploads/sec at rest!) ──
    const hasDossier = Boolean(app.screenMode === 'game' && app.dossierCardId);
    const hasSubModal = Boolean(app.activeModal);
    if (hasDossier || hasSubModal) {
      modalSurface.sprite.visible = true;
      const modalSig = computeModalSignature();
      if (modalSig !== lastModalSig || modalSurface.version === 0) {
        lastModalSig = modalSig;
        hits.beginLayer('modal');
        scrolls.beginLayer('modal');
        const mCtx = modalSurface.beginDraw(true);
        if (hasDossier) {
          screens.renderDossierModal(mCtx, app);
        }
        if (hasSubModal) {
          if (hasDossier) {
            scrolls.clearLayer('modal');
            scrolls.beginLayer('modal');
          }
          screens.renderActiveModal(mCtx, app);
        }
        modalSurface.commit();
        hits.endLayer();
        scrolls.endLayer();
      }
    } else {
      modalSurface.sprite.visible = false;
      hits.clearLayer('modal');
      scrolls.clearLayer('modal');
      lastModalSig = '';
    }

    // ── LAYER 7: Spotlight Tutorials & Floating FX Overlay (`tutorialLayer` — 15Hz max for spotlight pulse!) ──
    const tutorialActive = isTutorialSpotlightActive(app);
    const fastFxActive = Boolean(
      app.fx.floatTexts.length > 0 ||
        app.fx.particles.length > 0 ||
        app.fx.screenFlashAlpha > 0.01 ||
        app.fx.powerSurge
    );
    const fxOverlayActive =
      hadFxOverlay ||
      fastFxActive ||
      Boolean(app.fx.toast || app.state.fxBanner);

    if (tutorialActive || fxOverlayActive) {
      tutorialSurface.sprite.visible = true;
      tutorialPulseAccum += dt;
      const tutSig = `${interactionRev}|${app.screenMode}|${app.tutorial.step}|${app.tutorial.cardInspectUid ?? ''}|${app.tutorial.perkGuide ?? ''}|${app.activeTab}|${app.packModal.open ? app.packModal.stage : ''}|${app.state.fxBanner?.id ?? 0}|${app.fx.toast?.text ?? ''}`;
      const shouldDrawTutorial =
        fastFxActive ||
        tutSig !== lastTutorialSig ||
        tutorialSurface.version === 0 ||
        tutorialPulseAccum >= 1 / 15;

      if (shouldDrawTutorial) {
        lastTutorialSig = tutSig;
        tutorialPulseAccum = 0;
        hits.beginLayer('tutorial');
        scrolls.beginLayer('tutorial');
        const tCtx = tutorialSurface.beginDraw(true);
        if (tutorialActive) {
          screens.renderTutorial(tCtx, app);
        }
        if (fxOverlayActive) {
          screens.renderFxOverlay(tCtx, app);
        }
        tutorialSurface.commit();
        hits.endLayer();
        scrolls.endLayer();
      }
    } else {
      tutorialSurface.sprite.visible = false;
      hits.clearLayer('tutorial');
      scrolls.clearLayer('tutorial');
      lastTutorialSig = '';
    }

    // Compose ordered bottom-to-top hit & scroll registries if any layer updated.
    // Restrict active scroll layers so modals / Dossier scrim / Spotlight Tutorials NEVER leak drags to drawers behind!
    const allowedScrollLayers: readonly SurfaceLayerKey[] = tutorialActive
      ? []
      : hasDossier || hasSubModal
      ? ['modal']
      : app.packModal.open
      ? ['sanctum']
      : SURFACE_LAYER_ORDER;
    hits.syncComposed();
    scrolls.syncComposed(allowedScrollLayers);

    // Render all 7 WebGL layers in a single PixiJS pass!
    stage.render();

    if (!firstFrameSignaled) {
      firstFrameSignaled = true;
      signalFirstFrameReady();
    }

    app.dirty = false;
    requestFrame(frame);
  };

  requestFrame(frame);
  return activeBundle;
}

// Re-export PIXI for diagnostics/inspection
export { PIXI };

// Auto-boot immediately on TikTok Minis Native (`game.js`) OR Web Browser (`index.html` / `native-preview.html`)
if (isTikTokNative()) {
  bootstrapHd2dGame();
} else if (typeof document !== 'undefined') {
  const bootWeb = () => {
    const targetId = document.getElementById('hd2d-canvas')
      ? 'hd2d-canvas'
      : document.getElementById('native-canvas')
      ? 'native-canvas'
      : undefined;
    bootstrapHd2dGame(targetId);
  };

  if (document.readyState === 'loading') {
    window.addEventListener('DOMContentLoaded', bootWeb, { once: true });
  } else {
    bootWeb();
  }
}
