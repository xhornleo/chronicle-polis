import {
  checkDesktopShortcutStatus,
  checkSidebarSupportAndStatus,
  initTikTokLifecycleListeners,
  navigateToSidebarEntrance,
  requestAddToDesktop,
  showRewardedAd,
  signalFirstFrameReady,
} from '../cocos/TikTokMinisBridge';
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
  loadGameEnvelope,
  loadSettings,
  saveGameState,
  saveSettings,
} from '../core/storageAdapter';
import { AdPlacement } from '../core/ttConfig';
import { BiText, Lang, PersonCard, SettlementId } from '../core/types';
import { getNativeAssetStore, preloadAllAssets } from './nativeAssets';
import { nativeAudio } from './nativeAudio';
import {
  bindInputEvents,
  createMainCanvas,
  getSafeMetrics,
  isTikTokNative,
  MainCanvasHandle,
  registerLifecycle,
  requestFrame,
} from './nativeEnv';
import {
  AdRewardMeta,
  NativeAppContext,
  NativeMainTab,
  NativeModalState,
  NativeScreenHooks,
  PackModalState,
} from './nativeTypes';
import { renderCouncilDrawer } from './screens/councilDrawer';
import { renderDossierModal } from './screens/dossierModal';
import {
  getRevealedCardRects,
  renderPackSanctum,
  startPackOpenSequence,
  tickPackSanctum,
} from './screens/packSanctum';
import {
  consumePendingTitleRewards,
  handleRealmMapDrag,
  handleRealmMapZoom,
  renderBottomNav,
  renderFxOverlay,
  renderRealmHud,
  renderRealmWorld,
  setRealmTapPoint,
} from './screens/realmHud';
import { renderActiveSubModal } from './screens/subModals';
import { renderTechDrawer } from './screens/techDrawer';
import { renderTitleScreen } from './screens/titleScreen';
import {
  clearPackCardRects,
  isTutorialSpotlightActive,
  registerPackCardRect,
  renderTutorialSpotlight,
} from './screens/tutorialSpotlight';
import { renderWarDrawer } from './screens/warDrawer';
import { HitRegionManager, ScrollManager } from './uiPrimitives';

/**
 * Chronicle Polis — Pure TikTok Native 2× Retina Canvas2D Entry (`game.js` / `native-preview.html`).
 * Wires ALL screens (`titleScreen`, `realmHud`, `packSanctum`, `dossierModal`,
 * `councilDrawer`, `techDrawer`, `warDrawer`, `subModals`, `tutorialSpotlight`),
 * runs the locked 60fps simulation + render + audio + auto-save loop,
 * and exposes `window.__nativeTest` on Web Preview for automated 10-screen 390×844 parity QA.
 */

const portraitCanvasCache = new Map<string, HTMLCanvasElement>();
let nextFxId = 1;
let registeredScreens: NativeScreenHooks = {};
let activeApp: NativeAppContext | null = null;
let started = false;

export function registerNativeScreens(hooks: NativeScreenHooks): void {
  registeredScreens = { ...registeredScreens, ...hooks };
  if (activeApp) activeApp.markDirty();
}

export function getNativeApp(): NativeAppContext | null {
  return activeApp;
}

function getCachedPortraitCanvas(
  card: PersonCard,
  kind: 'headshot' | 'fullbody' = 'headshot'
): HTMLCanvasElement {
  const key = `${kind}:${getStablePortraitKey(card)}`;
  const existing = portraitCanvasCache.get(key);
  if (existing) return existing;
  const canvas =
    kind === 'fullbody'
      ? renderFullBodyCanvas(card, 220, 300)
      : renderHeadshotCanvas(card, 180);
  portraitCanvasCache.set(key, canvas);
  return canvas;
}

function tickFx(app: NativeAppContext, dt: number): void {
  const fx = app.fx;
  fx.timeSec += dt;

  for (let i = fx.skyPillars.length - 1; i >= 0; i--) {
    fx.skyPillars[i].elapsed += dt;
    if (fx.skyPillars[i].elapsed >= fx.skyPillars[i].duration) {
      fx.skyPillars.splice(i, 1);
    }
  }

  for (let i = fx.floatTexts.length - 1; i >= 0; i--) {
    fx.floatTexts[i].elapsed += dt;
    fx.floatTexts[i].y -= 36 * dt;
    if (fx.floatTexts[i].elapsed >= fx.floatTexts[i].duration) {
      fx.floatTexts.splice(i, 1);
    }
  }

  for (let i = fx.particles.length - 1; i >= 0; i--) {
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
    fx.toast.elapsed += dt;
    if (fx.toast.elapsed >= fx.toast.duration) {
      fx.toast = null;
    }
  }

  if (fx.powerSurge) {
    fx.powerSurge.elapsed += dt;
    if (fx.powerSurge.elapsed >= fx.powerSurge.duration) {
      fx.powerSurge = null;
    }
  }

  if (fx.screenFlashAlpha > 0) {
    fx.screenFlashAlpha = Math.max(0, fx.screenFlashAlpha - dt * 2.4);
  }
  if (fx.screenShakeTimer > 0) {
    fx.screenShakeTimer = Math.max(0, fx.screenShakeTimer - dt);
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
  | 'offline'
  | 'tutorial';

function openQaScreen(app: NativeAppContext, screen: QaScreenName): boolean {
  // Reset overlays cleanly before switching to target screen
  app.tutorial.step = -1;
  app.tutorial.cardInspectUid = null;
  app.dossierCardId = null;
  app.activeModal = null;
  app.packModal.open = false;
  app.packModal.stage = 'idle';
  app.state.recentTechUnlock = null;
  app.state.fxBanner = null;
  app.fx.toast = null;
  app.fx.powerSurge = null;

  if (screen === 'title') {
    app.screenMode = 'title';
    app.dirty = true;
    return true;
  }

  // Ensure we are inside game state with a clean deterministic starter realm if needed
  if (app.screenMode !== 'game') {
    app.screenMode = 'game';
  }
  if (app.state.rivalBoard.length === 0) {
    app.state.rivalBoard = generateRivalBoard(app.state.ageIndex, app.engine.getArmyPower());
  }

  switch (screen) {
    case 'realm': {
      app.activeTab = 'realm';
      app.state.liveBattle = null;
      app.dirty = true;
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
      app.dirty = true;
      return true;
    }

    case 'pack_reveal': {
      app.activeTab = 'realm';
      if (!app.state.lastPull || app.state.lastPull.length === 0) {
        if (app.state.packsAvailable <= 0) app.state.packsAvailable = 5;
        app.engine.openPack();
      }
      if (app.state.lastPull) {
        // Reveal all cards cleanly for 3+2 TCG parity screenshot unless testing mystery backs
        app.state.lastPullFlipped = app.state.lastPull.map(() => true);
      }
      app.packModal.open = true;
      app.packModal.stage = 'cards';
      app.packModal.dealAnimTimer = 5;
      app.packModal.justRevealedIdx = -1;
      app.dirty = true;
      return true;
    }

    case 'dossier': {
      app.activeTab = 'council';
      const target =
        app.state.livingRoster[0] ??
        app.state.heroicSpirits[0] ??
        buildHeroicCard(HEROIC_SPIRITS[0], false, 24);
      if (!app.state.livingRoster.includes(target) && !app.state.heroicSpirits.includes(target)) {
        app.state.livingRoster.unshift(target);
      }
      app.openDossier(target.uid);
      return true;
    }

    case 'council_living': {
      app.activeTab = 'council';
      app.councilSubTab = 'seats';
      app.scrolls.reset('drawer:council:seats');
      app.dirty = true;
      return true;
    }

    case 'council_spirits': {
      app.activeTab = 'council';
      app.councilSubTab = 'pantheon';
      app.scrolls.reset('drawer:council:pantheon');
      app.dirty = true;
      return true;
    }

    case 'council_bonds': {
      app.activeTab = 'council';
      app.councilSubTab = 'bonds';
      app.scrolls.reset('drawer:council:bonds');
      app.dirty = true;
      return true;
    }

    case 'tech': {
      app.activeTab = 'tech';
      app.scrolls.reset('drawer:tech');
      app.dirty = true;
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
      app.dirty = true;
      return true;
    }

    case 'war_battle': {
      app.activeTab = 'war';
      if (app.state.rivalBoard.length === 0) {
        app.state.rivalBoard = generateRivalBoard(app.state.ageIndex, app.engine.getArmyPower());
      } else {
        app.engine.syncRivalBoardScale();
      }
      const rival =
        app.state.rivalBoard.find((r) => r.isGreatEmpire && !r.conquered) ??
        app.state.rivalBoard.find((r) => r.isGreatEmpire) ??
        app.state.rivalBoard.find((r) => !r.conquered) ??
        app.state.rivalBoard[0];
      if (rival) {
        rival.conquered = false;
        app.state.warOrders = Math.max(1, app.state.warOrders);
        app.engine.startLiveBattle(rival.id, app.selectedFormation);
      }
      app.dirty = true;
      return true;
    }

    case 'settings': {
      app.activeTab = 'realm';
      app.openModal({ kind: 'settings' });
      return true;
    }

    case 'policy': {
      app.activeTab = 'council';
      app.openModal({ kind: 'policy' });
      return true;
    }

    case 'settlement': {
      app.activeTab = 'realm';
      app.openModal({ kind: 'settlement', settlementId: 'capital' });
      return true;
    }

    case 'crisis': {
      app.activeTab = 'realm';
      if (!app.state.activeCrisis) {
        app.state.activeCrisis = CRISIS_EVENTS[0];
      }
      app.openModal({ kind: 'crisis' });
      return true;
    }

    case 'tech_unlock': {
      app.activeTab = 'tech';
      app.openModal({ kind: 'techUnlock', tech: TECH_NODES[0] });
      return true;
    }

    case 'offline': {
      app.activeTab = 'realm';
      app.openModal({
        kind: 'offline',
        reward: { elapsedSec: 7200, gold: 1240, science: 680, pop: 420 },
      });
      return true;
    }

    case 'tutorial': {
      app.activeTab = 'realm';
      app.tutorial.step = 0;
      app.dirty = true;
      return true;
    }

    default:
      return false;
  }
}

export function bootstrapNativeGame(): NativeAppContext {
  if (started && activeApp) return activeApp;
  started = true;

  // Register ALL full-fidelity 1:1 screens
  registerNativeScreens({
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
  });

  // Keep TikTok Minis retention & ad SDK bindings active (IAA-only, zero analytics)
  initTikTokLifecycleListeners(() => {
    activeApp?.markDirty();
  });
  void checkSidebarSupportAndStatus();
  void requestAddToDesktop;
  void navigateToSidebarEntrance;

  const main: MainCanvasHandle = createMainCanvas();
  const engine = new GameEngine();
  const settings = loadSettings();
  settings.lang = normalizeLang(settings.lang);
  setGlobalLang(settings.lang);
  engine.state.lang = settings.lang;
  engine.state.timeScale = settings.timeScale;

  // Sync audio mute flags from persisted settings
  nativeAudio.setBgmMuted(settings.bgmMuted);
  nativeAudio.setSfxMuted(settings.muted);
  void checkDesktopShortcutStatus(settings.desktopClaimed);

  const savedEnvelope = loadGameEnvelope(createInitialState());
  const hits = new HitRegionManager();
  const scrolls = new ScrollManager();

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
    safe: getSafeMetrics(main.width, main.height),
    viewport: { width: main.width, height: main.height, dpr: main.dpr },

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
      app.dirty = true;
    },

    openPackModal(initialStage?: PackModalState['stage']) {
      app.packModal.open = true;
      app.packModal.stage = initialStage ?? (app.state.lastPull ? 'cards' : 'idle');
      app.packModal.stageTimer = 0;
      app.audio.playTabSwitch();
      app.dirty = true;
    },

    closePackModal() {
      app.packModal.open = false;
      app.packModal.stage = 'idle';
      app.tutorial.cardInspectUid = null;
      clearPackCardRects();
      app.dirty = true;
    },

    openDossier(cardUid: string | null) {
      app.dossierCardId = cardUid;
      if (cardUid) {
        app.scrolls.reset('dossier');
        app.tutorial.cardInspectUid = null;
      }
      app.dirty = true;
    },

    openModal(modal: NativeModalState) {
      app.activeModal = modal;
      app.scrolls.reset(`modal:${modal.kind}`);
      app.dirty = true;
    },

    closeModal() {
      app.activeModal = null;
      app.dirty = true;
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
      app.dirty = true;
    },

    showToast(text: string, color = 'rgba(251, 191, 36, 0.7)', durationSec = 2.2) {
      app.fx.toast = { text, color, elapsed: 0, duration: durationSec };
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
      app.dirty = true;
    },

    saveNow(showFeedback = false) {
      if (app.screenMode !== 'game') return;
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
      app.dirty = true;
    },

    startGame(forceNew = false) {
      let showOffline: { elapsedSec: number; gold: number; science: number; pop: number } | null = null;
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
      app.screenMode = 'game';

      if (showOffline) {
        app.openModal({ kind: 'offline', reward: showOffline });
      } else if (forceNew || !app.settings.tutorialDone) {
        app.tutorial.step = 0;
      } else {
        app.tutorial.step = -1;
      }

      app.audio.unlock();
      app.audio.startBgm();
      app.saveNow(false);
      app.dirty = true;
    },

    triggerRewardedAd(placement: AdPlacement, onReward: () => void, meta?: AdRewardMeta) {
      app.audio.pauseForAd();
      const retry = () => app.triggerRewardedAd(placement, onReward, meta);
      const defaultBadges = (): string[] => {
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
      showRewardedAd(
        placement,
        () => {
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
                : defaultBadges(),
          });
          app.dirty = true;
        },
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
        (status, reason) => {
          if (status === 'interrupted') {
            app.audio.resumeAfterAd();
            app.openModal({
              kind: 'ad_result',
              status: 'cancelled',
              placement,
              reason,
              onRetry: retry,
            });
            app.dirty = true;
          } else if (status === 'error' || status === 'busy') {
            app.audio.resumeAfterAd();
            app.openModal({
              kind: 'ad_result',
              status: 'failed',
              placement,
              reason: status === 'busy' ? 'busy' : reason,
              onRetry: retry,
            });
            app.dirty = true;
          }
        }
      );
    },

    isWorldTimeFlowing() {
      return (
        app.screenMode === 'game' &&
        app.activeTab === 'realm' &&
        app.tutorial.step < 0 &&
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

    getPortraitCanvas: getCachedPortraitCanvas,
  };

  activeApp = app;

  // Preload all 19 art textures asynchronously
  void preloadAllAssets(() => {
    app.assets = getNativeAssetStore();
    app.markDirty();
  }).then((store) => {
    app.assets = store;
    app.markDirty();
  });

  // Subscribe to engine state mutations so UI stays dirty & reactive
  app.engine.subscribe(() => {
    app.dirty = true;
  });

  // Bind dual-target touch/pointer/wheel/pinch input
  let draggingMap = false;
  bindInputEvents(main.canvas, {
    onAnyGesture: () => {
      app.audio.unlock();
    },
    onPointerDown: (x, y) => {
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
        app.dirty = true;
        return;
      }
      if (draggingMap && registeredScreens.onMapDrag) {
        registeredScreens.onMapDrag(dx, dy, app);
        app.dirty = true;
      }
    },
    onPointerUp: (_x, _y, _id, _wasDrag, _vx, vy) => {
      app.scrolls.endDrag(vy);
      draggingMap = false;
    },
    onTap: (x, y) => {
      setRealmTapPoint(x, y);
      if (app.hits.dispatchTap(x, y)) {
        app.dirty = true;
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
      registeredScreens.onMapZoom?.(factor, cx, cy, app);
      app.dirty = true;
    },
    onWheel: (deltaY, x, y) => {
      if (app.scrolls.wheelBy(x, y, deltaY)) {
        app.dirty = true;
      } else if (
        app.screenMode === 'game' &&
        app.activeTab === 'realm' &&
        !app.activeModal &&
        !app.packModal.open &&
        !app.dossierCardId
      ) {
        const factor = deltaY < 0 ? 1.06 : 0.94;
        registeredScreens.onMapZoom?.(factor, x, y, app);
        app.dirty = true;
      }
    },
  });

  // Register app lifecycle pause/resume & auto-save on hide
  registerLifecycle(
    () => {
      app.audio.handleAppHide();
      app.saveNow(false);
    },
    () => {
      app.audio.handleAppShow();
      app.dirty = true;
    }
  );

  // Window resize & pagehide sync on Web Preview
  if (!isTikTokNative() && typeof window !== 'undefined') {
    window.addEventListener('resize', () => {
      main.resize();
      app.viewport = { width: main.width, height: main.height, dpr: main.dpr };
      app.safe = getSafeMetrics(main.width, main.height);
      app.dirty = true;
    });
    window.addEventListener('pagehide', () => app.saveNow(false));
  }

  // Expose deterministic QA automation helper on Web Preview (harmless no-op on TT Native)
  if (typeof window !== 'undefined') {
    const win = window as unknown as Record<string, unknown>;
    win.__nativeTest = {
      getApp: () => app,
      getHits: () => app.hits.getHits().map((h) => ({ id: h.id, x: h.x, y: h.y, w: h.w, h: h.h })),
      tapHit: (id: string) => {
        const h = app.hits.getHits().find((r) => r.id === id);
        if (!h) return false;
        h.onTap();
        app.dirty = true;
        return true;
      },
      tapXY: (x: number, y: number) => {
        setRealmTapPoint(x, y);
        return app.hits.dispatchTap(x, y);
      },
      openTab: (tab: NativeMainTab) => app.openTab(tab),
      startGame: (forceNew = false) => app.startGame(forceNew),
      openScreen: (name: QaScreenName) => openQaScreen(app, name),
      setLang: (lang: Lang) => app.setLang(lang),
      startPackOpen: (multi = 1) => startPackOpenSequence(app, multi),
    };
  }

  // Locked 60fps simulation + render loop
  let lastTs = 0;
  const frame = (tsMs: number) => {
    const dt = lastTs > 0 ? Math.min(0.05, Math.max(0.001, (tsMs - lastTs) / 1000)) : 0.016;
    lastTs = tsMs;

    app.state = app.engine.state;
    const flowing = app.isWorldTimeFlowing();

    // Always invoke engine.tick(dt, flowing) so liveBattle ticks on War tab while world time stays paused!
    if (app.screenMode === 'game') {
      app.engine.tick(dt, flowing);
    }

    // Auto-surface tech unlock celebration modal if triggered externally
    if (app.state.recentTechUnlock && (!app.activeModal || app.activeModal.kind !== 'techUnlock')) {
      app.openModal({ kind: 'techUnlock', tech: app.state.recentTechUnlock });
    }

    // Smooth seasonal progression (~38s per season at 1x) when flowing in auto mode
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

    // Live Battle layered SFX cues
    const battle = app.state.liveBattle;
    if (battle) {
      if (!battle.finished && app.fx.timeSec - lastBattleClashTime > 0.42) {
        lastBattleClashTime = app.fx.timeSec;
        app.audio.playBattleClash(battle.formation);
      }
      if (battle.skillUsed && !lastBattleUltPlayed) {
        lastBattleUltPlayed = true;
        app.audio.playUltCast();
      }
      if (battle.finished && !lastBattleFinishPlayed) {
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

    // Tick Web Mock Rewarded Ad countdown
    if (app.activeModal?.kind === 'mockAd') {
      app.activeModal.secsLeft -= dt;
      if (app.activeModal.secsLeft <= 0) {
        const complete = app.activeModal.onComplete;
        complete();
      }
    }

    tickFx(app, dt);
    app.scrolls.tick(dt);

    // Reset logical 2× Retina transform & per-frame hit/scroll registries
    const ctx = main.ctx;
    ctx.setTransform(main.dpr, 0, 0, main.dpr, 0, 0);
    app.hits.clearHits();
    app.scrolls.beginFrame();

    ctx.save();
    if (app.fx.screenShakeTimer > 0) {
      const sx = (Math.random() * 2 - 1) * app.fx.screenShakeAmp;
      const sy = (Math.random() * 2 - 1) * app.fx.screenShakeAmp;
      ctx.translate(sx, sy);
    }

    if (app.screenMode === 'title') {
      registeredScreens.renderTitle?.(ctx, app);
      if (app.activeModal) {
        registeredScreens.renderActiveModal?.(ctx, app);
      }
      if (isTutorialSpotlightActive(app)) {
        registeredScreens.renderTutorial?.(ctx, app);
      }
    } else {
      // Layer 1: Live 3D Continental Diorama World
      registeredScreens.renderWorld?.(ctx, app);

      // Layer 2: Active Edge-to-Edge Drawer (Council / Tech / War)
      if (app.activeTab === 'council') registeredScreens.renderCouncilTab?.(ctx, app);
      else if (app.activeTab === 'tech') registeredScreens.renderTechTab?.(ctx, app);
      else if (app.activeTab === 'war') registeredScreens.renderWarTab?.(ctx, app);

      // Layer 3: Top HUD & White Bottom Navigation Bar
      registeredScreens.renderHud?.(ctx, app);
      registeredScreens.renderBottomNav?.(ctx, app);

      // Layer 4: Full-Screen Dark Velvet Pack Sanctum (covers HUD & Nav 100%)
      if (app.packModal.open) {
        registeredScreens.renderPackModal?.(ctx, app);
        // Sync revealed card rects into tutorialSpotlight for First-Pull Hero Dossier spotlight
        clearPackCardRects();
        for (const r of getRevealedCardRects()) {
          registerPackCardRect(r.uid, { x: r.x, y: r.y, w: r.w, h: r.h });
        }
      }

      // Layer 5: Hero Dossier Modal
      if (app.dossierCardId) {
        registeredScreens.renderDossierModal?.(ctx, app);
      }

      // Layer 6: Secondary Modals (Settings, Settlement, Seat Picker, Policies, Crisis, Tech Unlock, Offline, Retention, MockAd)
      if (app.activeModal) {
        registeredScreens.renderActiveModal?.(ctx, app);
      }

      // Layer 7: 6-Step Chief Chronicler & First-Pull Hero Dossier Spotlight Tutorials
      if (isTutorialSpotlightActive(app)) {
        registeredScreens.renderTutorial?.(ctx, app);
      }
    }

    // Layer 8: Floating Toasts, Eureka Banner, Power Surge, Float Texts & Particles
    registeredScreens.renderFxOverlay?.(ctx, app);
    ctx.restore();

    if (!firstFrameSignaled) {
      firstFrameSignaled = true;
      signalFirstFrameReady();
    }

    app.dirty = false;
    requestFrame(frame);
  };

  requestFrame(frame);
  return app;
}

// Auto-boot immediately on TikTok Native (`game.js`) or when `<canvas id="native-canvas">` exists
if (
  isTikTokNative() ||
  (typeof document !== 'undefined' && document.getElementById('native-canvas'))
) {
  bootstrapNativeGame();
} else if (typeof window !== 'undefined') {
  window.addEventListener('DOMContentLoaded', () => {
    if (document.getElementById('native-canvas')) {
      bootstrapNativeGame();
    }
  });
}
