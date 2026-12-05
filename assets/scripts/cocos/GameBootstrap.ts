import {
  _decorator,
  Component,
  EventTouch,
  Graphics,
  Label,
  Layers,
  Node,
  ResolutionPolicy,
  resources,
  Sprite,
  SpriteFrame,
  Texture2D,
  tween,
  UITransform,
  Vec3,
  view,
} from 'cc';
import {
  DIORAMA_BATTLE_H,
  DIORAMA_BATTLE_W,
  renderDioramaBattlefield,
} from '../core/dioramaBattleRenderer';
import {
  DIORAMA_ANCHORS as CORE_DIORAMA_ANCHORS,
  getDominantSeason,
  getMapScale,
  SeasonKey,
} from '../core/dioramaTerritoryRenderer';
import { AGES, SETTLEMENT_META, WONDERS } from '../core/gameData';
import { createInitialState, GameEngine } from '../core/gameEngine';
import { setGlobalLang, SUPPORTED_LANGS, t, tr } from '../core/i18n';
import {
  clearSavedGame,
  computeOfflineEarnings,
  getPlatformDisplayName,
  loadGameEnvelope,
  loadSettings,
  SaveEnvelope,
  saveGameState,
  saveSettings,
  UserSettings,
} from '../core/storageAdapter';
import {
  BiText,
  CouncilSeatId,
  FormationId,
  Lang,
  PersonCard,
  Rarity,
  SettlementId,
} from '../core/types';
import { renderWarCampaignMap, WAR_MAP_H, WAR_MAP_W } from '../core/warMapRenderer';
import {
  clearArtBridgeCache,
  createLiveCanvasSprite,
  extractDrawableImage,
  getHeadshotSpriteFrame,
  LiveCanvasSprite,
} from './CocosArtBridge';
import { nativeAudio } from './NativeAudioManager';
import {
  AdPlacement,
  checkDesktopShortcutStatus,
  checkSidebarSupportAndStatus,
  diffCalendarDays,
  getLocalDateKey,
  getSafeAreaMetrics,
  hasReturnedFromSidebar,
  initTikTokLifecycleListeners,
  navigateToSidebarEntrance,
  reportDesktopMissionGranted,
  reportSidebarMissionGranted,
  requestAddToDesktop,
  showRewardedAd,
} from './TikTokMinisBridge';
import {
  CouncilSubTab,
  LiveWarHudHandles,
  renderCouncilDrawerView,
  renderTechDrawerView,
  renderWarDrawerView,
} from './ui/drawers';
import { ModalKind, renderActiveModalView, RetentionModalType } from './ui/modals';
import {
  firePackBurstParticles,
  fireRareFlipVfx,
  PackAnimStage,
  renderPackModalView,
} from './ui/packModal';
import {
  renderFirstPullDossierSpotlight,
  renderTutorialStepOverlay,
  SpotlightRect,
  TutorialStepSpec,
} from './ui/tutorialOverlay';
import {
  fmtCompact,
  hex,
  listenTap,
  makeBtn,
  makeLabel,
  makeNode,
  makePanel,
  showPowerSurgeBanner,
  spawnBurstParticles,
  STAGE_W,
} from './ui/uiKit';
import { LiveWeatherAndBeamVfx } from './ui/weatherVfx';

const { ccclass } = _decorator;

type ScreenMode = 'title' | 'game';
type MainTab = 'city' | 'heroes' | 'packs' | 'tech' | 'war';

const SEASON_ICONS: Record<SeasonKey, string> = {
  spring: '🌸',
  summer: '☀️',
  autumn: '🍁',
  winter: '❄️',
};

const SETTLEMENT_SPRITES: Record<SettlementId, { key: string; size: number }> = {
  sanctuary_grove: { key: 'cities/town_sanctuary', size: 124 },
  fortress_north: { key: 'cities/town_fortress', size: 128 },
  granary_town: { key: 'cities/town_granary', size: 128 },
  capital: { key: 'cities/city_age1', size: 174 },
  artisan_foundry: { key: 'cities/town_foundry', size: 124 },
  silk_market: { key: 'cities/town_market', size: 124 },
  academy_hill: { key: 'cities/town_academy', size: 128 },
  port_east: { key: 'cities/town_port', size: 132 },
};

/**
 * Native Cocos Creator 3.8.8 entry component attached to Canvas in Main.scene.
 * Achieves 1:1 visual, layout, VFX, animation, LEGO portrait, 4-season weather,
 * interactive spotlight tutorial, and native MP3 BGM+SFX parity with Web Preview!
 */
@ccclass('GameBootstrap')
export class GameBootstrap extends Component {
  private engine!: GameEngine;
  private userSettings!: UserSettings;
  private savedEnvelope: SaveEnvelope | null = null;

  private warMapLive: LiveCanvasSprite | null = null;
  private battleLive: LiveCanvasSprite | null = null;

  private scrimTex!: Texture2D;
  private scrimSf!: SpriteFrame;

  private artCache = new Map<string, SpriteFrame>();
  private artLoading = new Set<string>();
  private artWaiters = new Map<string, Array<(sf: SpriteFrame) => void>>();

  private weatherVfx = new LiveWeatherAndBeamVfx();
  private weatherGraphics: Graphics | null = null;
  private beamRibbonHost: Node | null = null;
  private titleEmberGraphics: Graphics | null = null;

  private stageH = 1280;
  private safeTop = 96;
  private safeBottom = 20;
  private lastLayoutKey = '';
  private resizing = false;

  private screenMode: ScreenMode = 'title';
  private activeTab: MainTab = 'city';
  private packModalOpen = false;
  private packAnimStage: PackAnimStage = 'idle';
  private packBurstRarity: Rarity = 'A';
  private shouldAnimateDeal = false;
  private justRevealedIdx = -1;
  private packCardRects = new Map<string, SpotlightRect>();

  private councilSub: CouncilSubTab = 'seats';
  private selectedFormation: FormationId = 'phalanx';

  private modalKind: ModalKind = 'none';
  private dossierCardUid: string | null = null;
  private settlementModalId: SettlementId | null = null;
  private seatPickerId: CouncilSeatId | null = null;
  private retentionModalType: RetentionModalType = 'desktop';
  private confirmResetArmed = false;
  private offlineReward: { elapsedSec: number; gold: number; science: number; pop: number } | null = null;
  private scrollOffsets: Record<string, number> = {};

  // Interactive 6-Step Chief Historian Spotlight Tutorial + First-Pull SS Hero Dossier Spotlight
  private tutorialStep = -1;
  private cardInspectGuideUid: string | null = null;

  // Map Pan / Zoom / 4-Season State
  private mapRootNode: Node | null = null;
  private panX = 0;
  private panY = 0;
  private mapZoom = 1.0;
  private seasonPhase = 0;
  private lastSeasonKey: SeasonKey = 'spring';

  // Scene Layers (strictly Layers.Enum.UI_2D)
  private rootLayer!: Node;
  private weatherLayer!: Node;
  private hudLayer!: Node;
  private drawerLayer!: Node;
  private packLayer!: Node;
  private modalLayer!: Node;
  private tutorialLayer!: Node;
  private vfxLayer!: Node;
  private toastLayer!: Node;

  // Live lightweight HUD references
  private hudEraLabel: Label | null = null;
  private hudPopLbl: Label | null = null;
  private hudGoldValLbl: Label | null = null;
  private hudGoldRateLbl: Label | null = null;
  private hudSciValLbl: Label | null = null;
  private hudSciRateLbl: Label | null = null;
  private hudArmyLbl: Label | null = null;
  private packsBadgeLbl: Label | null = null;
  private warHudHandles: LiveWarHudHandles | null = null;

  // Audio & Event trackers
  private elapsed = 0;
  private liveCanvasAccum = 0;
  private saveAccum = 0;
  private uiDirty = false;
  private toastSeq = 0;
  private renderedFxId = 0;
  private lastCrisisSoundId = '';
  private lastBattleClashTime = 0;
  private lastBattleUltPlayed = false;
  private lastBattleFinishPlayed = false;
  private lastBattleFinishedFlag = false;
  private disposeLifecycle: (() => void) | null = null;

  start(): void {
    this.node.layer = Layers.Enum.UI_2D;

    this.userSettings = loadSettings();
    setGlobalLang(this.userSettings.lang);
    this.mapZoom = this.userSettings.mapZoom || 1.0;

    // Initialize Real Native Audio (BGM + 19 SFX) with saved mute preferences
    nativeAudio.init(this.node);
    nativeAudio.setBgmMuted(Boolean(this.userSettings.bgmMuted));
    nativeAudio.setSfxMuted(Boolean(this.userSettings.muted));
    nativeAudio.startBgm();

    this.savedEnvelope = loadGameEnvelope(createInitialState());
    this.engine = new GameEngine(this.savedEnvelope?.state);
    this.engine.setLang(this.userSettings.lang);
    this.engine.state.timeScale = this.userSettings.timeScale || 1;
    this.bindEngineEvents();

    this.initProceduralTextures();
    this.preloadCoreArt();

    this.rootLayer = makeNode(this.node, 'RootLayer', STAGE_W, this.stageH);
    this.weatherLayer = makeNode(this.node, 'WeatherLayer', STAGE_W, this.stageH);
    this.hudLayer = makeNode(this.node, 'HudLayer', STAGE_W, this.stageH);
    this.drawerLayer = makeNode(this.node, 'DrawerLayer', STAGE_W, this.stageH);
    this.packLayer = makeNode(this.node, 'PackLayer', STAGE_W, this.stageH);
    this.modalLayer = makeNode(this.node, 'ModalLayer', STAGE_W, this.stageH);
    this.tutorialLayer = makeNode(this.node, 'TutorialLayer', STAGE_W, this.stageH);
    this.vfxLayer = makeNode(this.node, 'VfxLayer', STAGE_W, this.stageH);
    this.toastLayer = makeNode(this.node, 'ToastLayer', STAGE_W, this.stageH);

    // Ensure first pointer anywhere unlocks native BGM cleanly on TikTok iOS/Android
    this.node.on(
      Node.EventType.TOUCH_START,
      () => {
        nativeAudio.unlock();
      },
      this,
      true
    );

    view.on('canvas-resize', this.syncLayout, this);
    this.syncLayout();

    this.disposeLifecycle = initTikTokLifecycleListeners(() => {
      this.uiDirty = true;
    });
    void checkDesktopShortcutStatus(this.userSettings.desktopClaimed);
    void checkSidebarSupportAndStatus().then(() => {
      this.uiDirty = true;
    });

    this.rebuildScreen();
  }

  onDestroy(): void {
    view.off('canvas-resize', this.syncLayout, this);
    if (this.disposeLifecycle) {
      this.disposeLifecycle();
      this.disposeLifecycle = null;
    }
    if (this.engine) {
      saveGameState(this.engine.state);
    }
    nativeAudio.dispose();
    clearArtBridgeCache();
    this.warMapLive?.dispose();
    this.battleLive?.dispose();
    if (this.scrimSf) this.scrimSf.destroy();
    if (this.scrimTex) this.scrimTex.destroy();
  }

  private bindEngineEvents(): void {
    this.engine.subscribe((kind) => {
      if (kind === 'full') {
        if (this.screenMode === 'game') saveGameState(this.engine.state);
        if (this.engine.state.recentTechUnlock && this.modalKind === 'none') {
          this.modalKind = 'techDiscovery';
        }
        this.uiDirty = true;
      } else {
        this.updateLightweightHud();
        this.checkFxBanner();
      }
    });
  }

  private isWorldTimeFlowing(): boolean {
    return (
      this.screenMode === 'game' &&
      this.activeTab === 'city' &&
      !this.packModalOpen &&
      this.modalKind === 'none' &&
      this.tutorialStep < 0 &&
      !this.cardInspectGuideUid &&
      !this.engine.state.recentTechUnlock
    );
  }

  private getEffectiveSeasonPhase(): number {
    const m = this.userSettings.seasonMode;
    if (m === 'spring') return 0;
    if (m === 'summer') return 1;
    if (m === 'autumn') return 2;
    if (m === 'winter') return 3;
    return this.seasonPhase;
  }

  update(dt: number): void {
    const step = Number.isFinite(dt) && dt > 0 ? Math.min(dt, 0.25) : 0;
    this.elapsed += step;

    if (this.screenMode === 'title') {
      this.weatherVfx.renderTitleEmbers(this.titleEmberGraphics, this.stageH, step, this.elapsed);
      return;
    }

    const flowing = this.isWorldTimeFlowing();
    this.engine.tick(step, flowing);

    // Periodic auto-save every 10s
    this.saveAccum += step;
    if (this.saveAccum >= 10) {
      this.saveAccum = 0;
      saveGameState(this.engine.state);
    }

    // Continuous 4-season atmospheric progression (38s per season at 1x)
    if (flowing && this.userSettings.seasonMode === 'auto') {
      this.seasonPhase = (this.seasonPhase + (step * this.engine.state.timeScale) / 38) % 4;
    }
    const curSeason = getDominantSeason(this.getEffectiveSeasonPhase());
    if (curSeason !== this.lastSeasonKey) {
      this.lastSeasonKey = curSeason;
      this.updateLightweightHud();
    }

    // Crisis alert audio trigger
    if (this.engine.state.activeCrisis && this.engine.state.activeCrisis.id !== this.lastCrisisSoundId) {
      this.lastCrisisSoundId = this.engine.state.activeCrisis.id;
      nativeAudio.playCrisis();
    } else if (!this.engine.state.activeCrisis) {
      this.lastCrisisSoundId = '';
    }

    // Live 4-Season Weather + 4-Second Golden Sky-Pillar Construction Beam
    if (this.weatherGraphics?.isValid) {
      const s = this.engine.state;
      const showMapFx = this.activeTab === 'city' && !this.packModalOpen;
      if (showMapFx) {
        const beamPos = s.mapPulseTimer > 0 ? this.getSettlementScreenPos(s.mapPulseSettlement) : null;
        const beamLbl = s.mapPulseLabel ? t(s.mapPulseLabel, s.lang) : null;
        this.weatherVfx.renderMapWeatherAndBeam(
          this.weatherGraphics,
          this.beamRibbonHost,
          this.stageH,
          step,
          this.elapsed,
          this.getEffectiveSeasonPhase(),
          beamPos,
          s.mapPulseTimer,
          beamLbl
        );
      } else {
        this.weatherGraphics.clear();
        if (this.beamRibbonHost?.isValid && this.beamRibbonHost.children.length > 0) {
          this.beamRibbonHost.removeAllChildren();
        }
      }
    }

    // Live 3D War Tactical Map & 10s 3D Diorama Battlefield updates (~24fps)
    this.liveCanvasAccum += step;
    if (this.liveCanvasAccum >= 0.042) {
      this.liveCanvasAccum = 0;
      if (this.activeTab === 'war' && !this.packModalOpen) {
        const s = this.engine.state;
        if (s.liveBattle && this.battleLive) {
          const b = s.liveBattle;
          if (!b.finished && this.elapsed - this.lastBattleClashTime > 0.44) {
            this.lastBattleClashTime = this.elapsed;
            nativeAudio.playBattleClash(b.formation);
          }
          if (b.skillUsed && !this.lastBattleUltPlayed) {
            this.lastBattleUltPlayed = true;
            nativeAudio.playUltCast();
          }
          if (b.finished && !this.lastBattleFinishPlayed) {
            this.lastBattleFinishPlayed = true;
            if (b.won) nativeAudio.playVictory();
            else nativeAudio.playDefeat();
          }
          const arenaImg = extractDrawableImage(this.artCache.get('battle_arena'));
          const spImg = b.activeSpiritCard ? extractDrawableImage(getHeadshotSpriteFrame(b.activeSpiritCard)) : null;
          renderDioramaBattlefield(this.battleLive.ctx, arenaImg, b, s.ageIndex, this.elapsed, spImg, s.lang);
          this.battleLive.flush();
          this.updateLiveBattleHud();
          if (b.finished && !this.lastBattleFinishedFlag) {
            this.lastBattleFinishedFlag = true;
            this.uiDirty = true;
          }
        } else if (!s.liveBattle && this.warMapLive) {
          this.lastBattleUltPlayed = false;
          this.lastBattleFinishPlayed = false;
          this.lastBattleFinishedFlag = false;
          const contImg = extractDrawableImage(this.artCache.get('continent_diorama'));
          renderWarCampaignMap(this.warMapLive.ctx, contImg, s.rivalBoard, this.selectedFormation, s.lang, this.elapsed);
          this.warMapLive.flush();
        }
      } else if (!this.engine.state.liveBattle) {
        this.lastBattleUltPlayed = false;
        this.lastBattleFinishPlayed = false;
        this.lastBattleFinishedFlag = false;
      }
    }

    this.checkFxBanner();

    if (this.uiDirty) {
      this.uiDirty = false;
      this.rebuildScreen();
    }
  }

  private initProceduralTextures(): void {
    this.warMapLive = createLiveCanvasSprite(WAR_MAP_W, WAR_MAP_H);
    this.battleLive = createLiveCanvasSprite(DIORAMA_BATTLE_W, DIORAMA_BATTLE_H);

    // Smooth vertical dark vignette scrim for Title Cover
    const pixels = new Uint8Array(128 * 4);
    const stops: [number, number][] = [
      [0, 185],
      [0.24, 48],
      [0.52, 24],
      [0.74, 175],
      [1, 244],
    ];
    for (let i = 0; i < 128; i++) {
      const f = i / 127;
      let j = 1;
      while (j < stops.length - 1 && f > stops[j][0]) j++;
      const [a, b] = stops[j - 1];
      const [c, d] = stops[j];
      const alpha = Math.round(b + ((d - b) * (f - a)) / Math.max(0.001, c - a));
      pixels.set([10, 14, 22, alpha], i * 4);
    }
    this.scrimTex = new Texture2D();
    this.scrimTex.reset({ width: 1, height: 128, format: Texture2D.PixelFormat.RGBA8888 });
    this.scrimTex.uploadData(pixels);
    this.scrimSf = new SpriteFrame();
    this.scrimSf.texture = this.scrimTex;
    this.scrimSf.packable = false;
  }

  private preloadCoreArt(): void {
    const keys = [
      'title_cover',
      'continent_diorama',
      'battle_arena',
      'cities/city_age1',
      'cities/city_age2',
      'cities/city_age3',
      'cities/city_age4',
      'cities/city_age5',
      'cities/town_granary',
      'cities/town_academy',
      'cities/town_fortress',
      'cities/town_port',
      'cities/town_market',
      'cities/town_foundry',
      'cities/town_sanctuary',
    ];
    keys.forEach((k) => this.loadArtFrame(k, () => {}));
  }

  private loadArtFrame(key: string, onReady: (sf: SpriteFrame) => void): void {
    const cached = this.artCache.get(key);
    if (cached) {
      onReady(cached);
      return;
    }
    let waiters = this.artWaiters.get(key);
    if (!waiters) {
      waiters = [];
      this.artWaiters.set(key, waiters);
    }
    waiters.push(onReady);
    if (this.artLoading.has(key)) return;
    this.artLoading.add(key);

    resources.load(`art/${key}/spriteFrame`, SpriteFrame, (err, sf) => {
      this.artLoading.delete(key);
      const list = this.artWaiters.get(key) ?? [];
      this.artWaiters.delete(key);
      if (err || !sf) return;
      this.artCache.set(key, sf);
      for (const cb of list) {
        try {
          cb(sf);
        } catch {
          // ignore stale callbacks
        }
      }
    });
  }

  private syncLayout(): void {
    if (this.resizing || !this.isValid) return;
    this.resizing = true;
    try {
      const frame = view.getFrameSize();
      const fw = Math.max(320, frame.width || 390);
      const fh = Math.max(540, frame.height || 844);
      const ratio = STAGE_W / fw;
      const computedH = fh < fw ? 1280 : Math.min(1620, Math.max(1120, Math.round(fh * ratio)));
      const metrics = getSafeAreaMetrics(fw, fh);
      const scaleY = computedH / Math.max(320, metrics.windowHeight);
      const safeTop = Math.min(230, Math.max(88, Math.round(metrics.capsuleBottomClearPx * scaleY)));
      const safeBottom = Math.min(96, Math.max(18, Math.round(metrics.bottomSafePx * scaleY)));

      const key = `${computedH}/${safeTop}/${safeBottom}`;
      if (key === this.lastLayoutKey) return;
      this.lastLayoutKey = key;
      this.stageH = computedH;
      this.safeTop = safeTop;
      this.safeBottom = safeBottom;

      view.setDesignResolutionSize(STAGE_W, this.stageH, ResolutionPolicy.SHOW_ALL);
      this.node.getComponent(UITransform)?.setContentSize(STAGE_W, this.stageH);
      [
        this.rootLayer,
        this.weatherLayer,
        this.hudLayer,
        this.drawerLayer,
        this.packLayer,
        this.modalLayer,
        this.tutorialLayer,
        this.vfxLayer,
        this.toastLayer,
      ].forEach((layer) => {
        layer?.getComponent(UITransform)?.setContentSize(STAGE_W, this.stageH);
      });
      this.rebuildScreen();
    } finally {
      this.resizing = false;
    }
  }

  private txt(bi: BiText | string | null | undefined): string {
    return t(bi, this.engine.state.lang);
  }

  private ui(key: string, params?: Record<string, string | number>): string {
    return tr(key, params, this.engine.state.lang);
  }

  private setLang(lang: Lang): void {
    this.userSettings.lang = lang;
    saveSettings(this.userSettings);
    setGlobalLang(lang);
    this.engine.setLang(lang);
    this.uiDirty = true;
  }

  private cycleLang(): void {
    const idx = SUPPORTED_LANGS.indexOf(this.engine.state.lang);
    this.setLang(SUPPORTED_LANGS[(idx + 1) % SUPPORTED_LANGS.length]);
  }

  private showToast(msg: string, sub?: string): void {
    if (!this.toastLayer?.isValid) return;
    this.toastLayer.removeAllChildren();
    const mySeq = ++this.toastSeq;
    const y = this.stageH / 2 - this.safeTop - 42;
    const h = sub ? 74 : 54;
    const pill = makePanel(this.toastLayer, 'Toast', 0, y, 600, h, '#0F172AF0', 22, '#F59E0BCC', 2);
    makeLabel(pill, 'ToastTxt', 0, sub ? 14 : 0, 560, 34, 21, '#FEF08A', Label.HorizontalAlign.CENTER, true).string = msg;
    if (sub) {
      makeLabel(pill, 'ToastSub', 0, -16, 560, 26, 16, '#E2E8F0', Label.HorizontalAlign.CENTER, false).string = sub;
    }
    this.scheduleOnce(() => {
      if (this.toastSeq === mySeq && this.toastLayer?.isValid) {
        this.toastLayer.removeAllChildren();
      }
    }, 2.8);
  }

  private checkFxBanner(): void {
    const fx = this.engine.state.fxBanner;
    if (!fx) {
      this.renderedFxId = 0;
      return;
    }
    if (fx.id === this.renderedFxId) return;
    this.renderedFxId = fx.id;

    if (fx.type === 'era_up' || fx.type === 'golden_age') nativeAudio.playEraUp();
    else if (fx.type === 'tech_unlock' || fx.type === 'wonder') nativeAudio.playBuild();
    else if (fx.type === 'star_up' || fx.type === 'ascend') nativeAudio.playTrainUp();
    else if (fx.type === 'crisis_win') nativeAudio.playQuestClaim();

    const col = fx.type === 'tech_unlock' || fx.type === 'eureka' ? '#38BDF8' : fx.type === 'crisis_fail' ? '#EF4444' : '#FBBF24';
    spawnBurstParticles(this.vfxLayer, 0, this.stageH / 2 - this.safeTop - 130, col, undefined, 18);
    this.showToast(`✦ ${this.txt(fx.title)}`, this.txt(fx.subtitle));
    this.scheduleOnce(() => {
      if (this.engine.state.fxBanner?.id === fx.id) {
        this.engine.clearFxBanner();
      }
    }, 3.5);
  }

  // =========================================================================
  // SCREEN DISPATCHER
  // =========================================================================

  private rebuildScreen(): void {
    if (!this.rootLayer?.isValid) return;
    this.rootLayer.removeAllChildren();
    this.weatherLayer.removeAllChildren();
    this.hudLayer.removeAllChildren();
    this.drawerLayer.removeAllChildren();
    this.packLayer.removeAllChildren();
    this.modalLayer.removeAllChildren();
    this.tutorialLayer.removeAllChildren();

    this.mapRootNode = null;
    this.weatherGraphics = null;
    this.beamRibbonHost = null;
    this.titleEmberGraphics = null;
    this.hudEraLabel = null;
    this.hudPopLbl = null;
    this.hudGoldValLbl = null;
    this.hudGoldRateLbl = null;
    this.hudSciValLbl = null;
    this.hudSciRateLbl = null;
    this.hudArmyLbl = null;
    this.packsBadgeLbl = null;
    this.warHudHandles = null;

    if (this.screenMode === 'title') {
      this.renderTitleScreen();
    } else {
      this.renderGameScreen();
      if (this.packModalOpen) {
        this.renderPackModalLayer();
      }
    }

    if (this.modalKind !== 'none') {
      this.renderModalLayer();
    }

    this.renderTutorialLayer();
  }

  // =========================================================================
  // 1. TITLE COVER SCREEN (BREATHING ART + RISING EMBERS + GILDED CREST)
  // =========================================================================

  private renderTitleScreen(): void {
    const topY = this.stageH / 2;
    const botY = -this.stageH / 2;

    makePanel(this.rootLayer, 'TitleFallbackBg', 0, 0, STAGE_W, this.stageH, '#141C24', 0);

    // Slowly breathing 3D Title Cover artwork (`cc.tween` loop!)
    const coverWrap = makeNode(this.rootLayer, 'TitleCoverWrap', STAGE_W * 1.08, this.stageH * 1.08, 0, 0);
    this.attachArtCover(coverWrap, 'TitleCoverArt', 'title_cover', 0, 0, STAGE_W * 1.08, this.stageH * 1.08);
    tween(coverWrap)
      .repeatForever(
        tween()
          .to(12, { scale: new Vec3(1.055, 1.055, 1), position: new Vec3(0, -14, 0) }, { easing: 'sineInOut' })
          .to(12, { scale: new Vec3(1.0, 1.0, 1), position: new Vec3(0, 0, 0) }, { easing: 'sineInOut' })
      )
      .start();

    this.attachScrim(this.rootLayer, 0, 0, STAGE_W, this.stageH);

    // Rising golden embers Graphics layer
    const emberNode = makeNode(this.weatherLayer, 'TitleEmbers', STAGE_W, this.stageH, 0, 0);
    this.titleEmberGraphics = emberNode.addComponent(Graphics);

    // Top bar cleanly below TikTok top-right capsule
    const ctrlY = topY - this.safeTop - 28;
    const verPill = makePanel(this.hudLayer, 'VerPill', -236, ctrlY, 196, 46, '#0F172AB8', 23, '#FEF08A66', 1.5);
    makeLabel(verPill, 'VerT', 0, 0, 180, 36, 17, '#FDE68A', Label.HorizontalAlign.CENTER, true).string = this.ui('app.version');

    const langTag = this.engine.state.lang === 'zh' ? '中文' : this.engine.state.lang === 'es' ? 'ES' : 'EN';
    makeBtn(
      this.hudLayer,
      'TitleLangBtn',
      68,
      ctrlY,
      138,
      48,
      `🌐 ${langTag}`,
      '#0F172AD8',
      '#FEF3C7',
      () => {
        nativeAudio.playClick();
        this.cycleLang();
      },
      '#F59E0B88',
      18,
      24
    );

    makeBtn(
      this.hudLayer,
      'TitleSetBtn',
      238,
      ctrlY,
      174,
      48,
      `⚙ ${this.ui('title.settings')}`,
      '#0F172AD8',
      '#FFF9EB',
      () => {
        nativeAudio.playClick();
        this.modalKind = 'settings';
        this.confirmResetArmed = false;
        this.rebuildScreen();
      },
      '#FFFFFF44',
      18,
      24
    );

    // Gilded CHRONICLE POLIS Brand Crest
    const emblemY = topY - this.safeTop - 190;
    const pill = makePanel(this.hudLayer, 'KickerPill', 0, emblemY + 80, 310, 40, '#78350FD8', 20, '#FCD34DAA', 2);
    makeLabel(pill, 'KickerLbl', 0, 0, 290, 32, 18, '#FEF3C7', Label.HorizontalAlign.CENTER, true).string = this.ui('app.kicker');

    makeLabel(this.hudLayer, 'MainTitleShadow', 2, emblemY - 3, 660, 88, 60, '#0B101CCC', Label.HorizontalAlign.CENTER, true).string =
      this.ui('app.title');
    makeLabel(this.hudLayer, 'MainTitle', 0, emblemY, 660, 88, 60, '#FFFBEB', Label.HorizontalAlign.CENTER, true).string =
      this.ui('app.title');
    makeLabel(this.hudLayer, 'Divider', 0, emblemY - 52, 240, 30, 22, '#FBBF24', Label.HorizontalAlign.CENTER, true).string = '── ✦ ──';
    makeLabel(this.hudLayer, 'Tagline', 0, emblemY - 90, 620, 44, 21, '#FDE68A', Label.HorizontalAlign.CENTER, false).string =
      this.ui('app.tagline');

    // Bottom CTA Dock
    const footerY = botY + this.safeBottom + 30;
    makeLabel(this.hudLayer, 'StorageNote', 0, footerY, 640, 32, 17, '#CBD5E1', Label.HorizontalAlign.CENTER, false).string =
      this.ui('title.storage_note', { platform: getPlatformDisplayName(this.engine.state.lang) });

    const sum = this.savedEnvelope?.summary;
    const hasSave = Boolean(this.savedEnvelope && sum);
    const savedAge = sum ? AGES[Math.min(AGES.length - 1, sum.ageIndex)] : AGES[0];

    const startFreshEra = () => {
      nativeAudio.playEraUp();
      clearSavedGame();
      this.savedEnvelope = null;
      this.userSettings.cardInspectTutDone = false;
      saveSettings(this.userSettings);
      this.cardInspectGuideUid = null;
      this.engine = new GameEngine(createInitialState());
      this.engine.setLang(this.userSettings.lang);
      this.engine.state.timeScale = this.userSettings.timeScale || 1;
      this.bindEngineEvents();
      saveGameState(this.engine.state);
      this.activeTab = 'city';
      this.packModalOpen = false;
      this.screenMode = 'game';
      this.tutorialStep = 0;
      this.rebuildScreen();
    };

    if (hasSave && sum) {
      const saveCard = makePanel(this.hudLayer, 'SaveCard', 0, footerY + 296, 616, 120, '#0F172AE6', 20, '#F59E0B99', 2);
      makeLabel(saveCard, 'SaveMeta', -94, 24, 396, 32, 21, '#FDE68A', Label.HorizontalAlign.LEFT, true).string = this.ui(
        'title.save_meta',
        { age: this.txt(savedAge.name), year: sum.year }
      );
      makeLabel(saveCard, 'SaveReady', 206, 24, 172, 28, 17, '#86EFAC', Label.HorizontalAlign.RIGHT, true).string =
        this.ui('title.save_ready');
      makeLabel(saveCard, 'SaveDet', 0, -22, 576, 34, 19, '#CBD5E1', Label.HorizontalAlign.LEFT, false).string = this.ui(
        'title.save_detail',
        { cities: sum.cityCount, pop: fmtCompact(sum.population), heroes: sum.heroCount }
      );

      const contBtn = makeBtn(
        this.hudLayer,
        'ContinueBtn',
        0,
        footerY + 172,
        616,
        88,
        this.ui('title.continue'),
        '#D97706',
        '#FFFFFF',
        () => {
          nativeAudio.playEraUp();
          const off = computeOfflineEarnings(this.savedEnvelope!.savedAt, this.engine.getRates());
          this.activeTab = 'city';
          this.packModalOpen = false;
          this.screenMode = 'game';
          if (off) {
            this.offlineReward = off;
            this.modalKind = 'offline';
          } else if (!this.userSettings.tutorialDone) {
            this.tutorialStep = 0;
          }
          saveGameState(this.engine.state);
          this.rebuildScreen();
        },
        '#FEF08A',
        26,
        20
      );
      tween(contBtn.node)
        .repeatForever(
          tween()
            .to(1.2, { scale: new Vec3(1.02, 1.02, 1) }, { easing: 'sineInOut' })
            .to(1.2, { scale: new Vec3(1.0, 1.0, 1) }, { easing: 'sineInOut' })
        )
        .start();

      makeBtn(
        this.hudLayer,
        'NewGameBtn',
        0,
        footerY + 84,
        420,
        58,
        this.ui('title.new_game'),
        '#1E293BE0',
        '#E2E8F0',
        startFreshEra,
        '#64748B99',
        20,
        16
      );
    } else {
      const startBtn = makeBtn(
        this.hudLayer,
        'StartBtn',
        0,
        footerY + 132,
        616,
        94,
        this.ui('title.start'),
        '#D97706',
        '#FFFFFF',
        startFreshEra,
        '#FEF08A',
        26,
        22
      );
      tween(startBtn.node)
        .repeatForever(
          tween()
            .to(1.2, { scale: new Vec3(1.025, 1.025, 1) }, { easing: 'sineInOut' })
            .to(1.2, { scale: new Vec3(1.0, 1.0, 1) }, { easing: 'sineInOut' })
        )
        .start();
    }
  }

  // =========================================================================
  // 2. MAIN GAMEPLAY SCREEN (MAP + 4-SEASON WEATHER + CLEAN HUD + DOCK + NAV)
  // =========================================================================

  private renderGameScreen(): void {
    const topY = this.stageH / 2;
    const botY = -this.stageH / 2;

    // 2a. Pannable & Zoomable Sunlit 3D Continental Diorama Map
    this.renderContinentDioramaMap();

    // 2b. Live 4-Season Weather + 4-Second Golden Sky-Pillar Graphics Layer
    const wNode = makeNode(this.weatherLayer, 'WeatherAndBeam', STAGE_W, this.stageH, 0, 0);
    this.weatherGraphics = wNode.addComponent(Graphics);
    this.beamRibbonHost = makeNode(this.weatherLayer, 'BeamRibbonHost', STAGE_W, this.stageH, 0, 0);

    // 2c. Clean Top HUD strictly below TikTok top-right capsule safe area
    const row1Y = topY - this.safeTop - 24;
    const paused = !this.isWorldTimeFlowing();

    // Compact Era / Cities / Year / Season Pill + Settings button
    const eraChip = makePanel(this.hudLayer, 'EraChip', -86, row1Y, 516, 48, '#0F172AE0', 24, '#FBBF2488', 1.5);
    makePanel(eraChip, 'EraDot', -236, 0, 14, 14, paused ? '#FBBF24' : '#22C55E', 7);
    this.hudEraLabel = makeLabel(eraChip, 'EraLbl', 12, 0, 464, 38, 19, '#FFF9EB', Label.HorizontalAlign.LEFT, true);

    makeBtn(
      this.hudLayer,
      'HudSetBtn',
      264,
      row1Y,
      154,
      48,
      `⚙ ${this.ui('hud.settings_short')}`,
      '#0F172AE0',
      '#F8FAFC',
      () => {
        nativeAudio.playClick();
        this.modalKind = 'settings';
        this.confirmResetArmed = false;
        this.rebuildScreen();
      },
      '#FFFFFF44',
      18,
      24
    );

    // 4 Distinct Color-Coded Dark Glass Resource Pills (POP emerald, GOLD amber, SCI azure, ARMY rose)
    const row2Y = row1Y - 64;
    const pillW = 166;
    const pillH = 66;
    const pillXs = [-258, -86, 86, 258];

    const popPill = makePanel(this.hudLayer, 'ResPop', pillXs[0], row2Y, pillW, pillH, '#0D1523CC', 14, '#6EE7B744', 1.5);
    makeLabel(popPill, 'PK', 0, 15, pillW - 12, 22, 14, '#B7C6DC', Label.HorizontalAlign.CENTER, true).string = this.ui('hud.pop');
    this.hudPopLbl = makeLabel(popPill, 'PV', 0, -13, pillW - 12, 32, 22, '#6EE7B7', Label.HorizontalAlign.CENTER, true);

    const goldPill = makePanel(this.hudLayer, 'ResGold', pillXs[1], row2Y, pillW, pillH, '#0D1523CC', 14, '#FCD34D44', 1.5);
    this.hudGoldRateLbl = makeLabel(goldPill, 'GK', 0, 15, pillW - 12, 22, 14, '#B7C6DC', Label.HorizontalAlign.CENTER, true);
    this.hudGoldValLbl = makeLabel(goldPill, 'GV', 0, -13, pillW - 12, 32, 22, '#FCD34D', Label.HorizontalAlign.CENTER, true);

    const sciPill = makePanel(this.hudLayer, 'ResSci', pillXs[2], row2Y, pillW, pillH, '#0D1523CC', 14, '#93C5FD44', 1.5);
    this.hudSciRateLbl = makeLabel(sciPill, 'SK', 0, 15, pillW - 12, 22, 14, '#B7C6DC', Label.HorizontalAlign.CENTER, true);
    this.hudSciValLbl = makeLabel(sciPill, 'SV', 0, -13, pillW - 12, 32, 22, '#93C5FD', Label.HorizontalAlign.CENTER, true);

    const armyPill = makePanel(this.hudLayer, 'ResArmy', pillXs[3], row2Y, pillW, pillH, '#0D1523CC', 14, '#FCA5A544', 1.5);
    makeLabel(armyPill, 'AK', 0, 15, pillW - 12, 22, 14, '#B7C6DC', Label.HorizontalAlign.CENTER, true).string = this.ui('hud.army');
    this.hudArmyLbl = makeLabel(armyPill, 'AV', 0, -13, pillW - 12, 32, 22, '#FCA5A5', Label.HorizontalAlign.CENTER, true);

    this.updateLightweightHud();

    // 2d. Realm-only overlays: TikTok Retention Pills + Crisis Alert + Floating Quest & Policy Dock ABOVE Nav Bar!
    const navH = 104;
    const navY = botY + this.safeBottom + navH / 2;
    const navVisualTop = botY + this.safeBottom + navH + 24; // cleanly clears raised center PACKS CTA!

    if (this.activeTab === 'city' && !this.packModalOpen) {
      const pillsY = row2Y - 58;
      this.renderTikTokRetentionPills(pillsY);

      if (this.engine.state.activeCrisis) {
        const crisisY = pillsY - 58;
        const crisis = this.engine.state.activeCrisis;
        const isGood = crisis.type === 'opportunity' || crisis.type === 'discovery' || crisis.type === 'festival';
        const alertBtn = makeBtn(
          this.hudLayer,
          'CrisisAlert',
          0,
          crisisY,
          656,
          56,
          `${isGood ? '✦' : '!'} ${this.txt(crisis.title)}`,
          isGood ? '#D97706F2' : '#DC2626F2',
          '#FFFFFF',
          () => {
            nativeAudio.playClick();
            this.modalKind = 'crisis';
            this.rebuildScreen();
          },
          '#FEF08A',
          19,
          28
        );
        tween(alertBtn.node)
          .repeatForever(
            tween()
              .to(0.55, { scale: new Vec3(1.025, 1.025, 1) }, { easing: 'sineInOut' })
              .to(0.55, { scale: new Vec3(1, 1, 1) }, { easing: 'sineInOut' })
          )
          .start();
      }

      // 100% Fixed Bottom Dock cleanly above Nav Bar (ZERO overlap!)
      this.renderRealmBottomDock(navVisualTop);
    }

    // 2e. Active Tab Drawer Sheet (Council / Tech / War)
    if (this.activeTab !== 'city' && this.activeTab !== 'packs') {
      const sheetTop = row2Y - pillH / 2 - 12;
      const sheetBot = navVisualTop + 6;
      const sheetH = Math.max(600, sheetTop - sheetBot);
      const sheetCy = (sheetTop + sheetBot) / 2;
      const sheet = makePanel(this.drawerLayer, 'DrawerSheet', 0, sheetCy, 696, sheetH, '#F6F2E9FA', 22, '#D9770688', 2);
      sheet.on(Node.EventType.TOUCH_START, (e: EventTouch) => {
        e.propagationStopped = true;
      });

      if (this.activeTab === 'heroes') {
        renderCouncilDrawerView(sheet, sheetH, this.engine, this.councilSub, this.scrollOffsets, {
          onSelectSubTab: (tab) => {
            nativeAudio.playClick();
            this.councilSub = tab;
            this.rebuildScreen();
          },
          onOpenPolicies: () => {
            nativeAudio.playClick();
            this.modalKind = 'policies';
            this.rebuildScreen();
          },
          onAutoSeat: () => {
            nativeAudio.playClick();
            this.engine.autoAssignBestCouncil();
            this.showToast(`✓ ${this.ui('council.auto_seat')}`);
          },
          onTapSeat: (seatId) => {
            nativeAudio.playClick();
            this.seatPickerId = seatId;
            this.modalKind = 'seatPicker';
            this.rebuildScreen();
          },
          onInspectCard: (card) => this.openDossier(card),
          onTrainCard: (card) => this.handleTrainCard(card),
          onStarUpCard: (card) => this.handleStarUpCard(card),
        });
      } else if (this.activeTab === 'tech') {
        renderTechDrawerView(sheet, sheetH, this.engine, this.scrollOffsets, (techId) => {
          if (this.engine.unlockTech(techId)) {
            nativeAudio.playBuild();
            this.modalKind = 'techDiscovery';
            this.rebuildScreen();
          }
        });
      } else if (this.activeTab === 'war' && this.warMapLive && this.battleLive) {
        this.warHudHandles = renderWarDrawerView(
          sheet,
          sheetH,
          this.engine,
          this.selectedFormation,
          this.warMapLive.spriteFrame,
          this.battleLive.spriteFrame,
          this.scrollOffsets,
          {
            onSelectFormation: (f) => {
              nativeAudio.playFormationSelect();
              this.selectedFormation = f;
              this.rebuildScreen();
            },
            onAttackRival: (rivalId) => {
              this.lastBattleFinishedFlag = false;
              this.lastBattleUltPlayed = false;
              this.lastBattleFinishPlayed = false;
              if (this.engine.startLiveBattle(rivalId, this.selectedFormation)) {
                nativeAudio.playWarHorn();
                this.rebuildScreen();
              }
            },
            onCloseBattle: () => {
              nativeAudio.playClick();
              this.engine.closeLiveBattle();
              this.rebuildScreen();
            },
            onScoutFree: () => {
              nativeAudio.playClick();
              this.engine.scoutRefreshRivals(false);
            },
            onAdOrders: () => {
              this.triggerAd('war_orders', () => {
                this.engine.rewardAdWarOrders();
                nativeAudio.playQuestClaim();
                this.showToast('+3 War Orders!');
              });
            },
            onAdScout: () => {
              this.triggerAd('scout_refresh', () => {
                this.engine.scoutRefreshRivals(true);
                nativeAudio.playQuestClaim();
              });
            },
          }
        );
      }
    }

    // 2f. 5-Button Bottom Navigation Bar (raised golden center PACKS CTA + live badges!)
    makePanel(this.hudLayer, 'NavBar', 0, navY, STAGE_W, navH + this.safeBottom * 2, '#FFFDF9FC', 0, '#E2D9C8', 2);

    const s = this.engine.state;
    const hasEureka = s.eurekaTechIds.some((id) => !s.unlockedTechIds.includes(id));
    const tabs: { id: MainTab; key: string; icon: string; x: number; w: number; h: number; y: number; badge?: string }[] = [
      { id: 'city', key: 'nav.realm', icon: '🗺', x: -280, w: 124, h: 76, y: navY, badge: s.activeCrisis ? '!' : undefined },
      { id: 'heroes', key: 'nav.council', icon: '♛', x: -146, w: 124, h: 76, y: navY },
      {
        id: 'packs',
        key: 'nav.packs',
        icon: '✦',
        x: 0,
        w: 148,
        h: 102,
        y: navY + 16,
        badge: s.packsAvailable > 0 ? String(s.packsAvailable) : undefined,
      },
      { id: 'tech', key: 'nav.tech', icon: '⚙', x: 146, w: 124, h: 76, y: navY, badge: hasEureka ? '✦' : undefined },
      { id: 'war', key: 'nav.war', icon: '⚔', x: 280, w: 124, h: 76, y: navY, badge: s.warOrders > 0 ? String(s.warOrders) : undefined },
    ];

    for (const tb of tabs) {
      const isPack = tb.id === 'packs';
      const isSelected = isPack ? this.packModalOpen : !this.packModalOpen && this.activeTab === tb.id;
      const fill = isPack ? '#D97706' : isSelected ? '#1E293B' : '#EFE9DC';
      const ink = isPack || isSelected ? '#FFFFFF' : '#1E293B';
      const border = isPack ? '#FFF5D6' : isSelected ? '#F59E0B' : '#D6CEBC';
      const created = makeBtn(
        this.hudLayer,
        `Nav_${tb.id}`,
        tb.x,
        tb.y,
        tb.w,
        tb.h,
        `${tb.icon}\n${this.ui(tb.key)}`,
        fill,
        ink,
        () => {
          nativeAudio.playTabSwitch();
          if (tb.id === 'packs') {
            this.packModalOpen = true;
          } else {
            this.packModalOpen = false;
            this.activeTab = tb.id;
          }
          this.rebuildScreen();
        },
        border,
        isPack ? 20 : 18,
        isPack ? 22 : 15
      );
      if (tb.badge) {
        const bdg = makePanel(
          created.node,
          'Badge',
          tb.w / 2 - 12,
          tb.h / 2 - 6,
          36,
          28,
          isPack ? '#18202F' : '#DC2626',
          14,
          isPack ? '#FDE047' : '#FFFFFF',
          1.5
        );
        const bLbl = makeLabel(bdg, 'BL', 0, 0, 32, 24, 15, isPack ? '#FDE047' : '#FFFFFF', Label.HorizontalAlign.CENTER, true);
        bLbl.string = tb.badge;
        if (isPack) this.packsBadgeLbl = bLbl;
      }
    }
  }

  // =========================================================================
  // INTERACTIVE SUNLIT 3D CONTINENTAL MAP (PAN + ZOOM + TAP GOLD + BOBBING BUBBLES)
  // =========================================================================

  private getMapPanBounds(): { maxPanX: number; maxPanY: number; mapW: number; mapH: number } {
    const scale = getMapScale(this.mapZoom);
    const mapW = Math.round(STAGE_W * scale);
    const mapH = Math.round(this.stageH * scale);
    return {
      mapW,
      mapH,
      maxPanX: Math.max(0, Math.round((mapW - STAGE_W) / 2)),
      maxPanY: Math.max(0, Math.round((mapH - this.stageH) / 2)),
    };
  }

  private clampPan(): void {
    const { maxPanX, maxPanY } = this.getMapPanBounds();
    this.panX = Math.max(-maxPanX, Math.min(maxPanX, this.panX));
    this.panY = Math.max(-maxPanY, Math.min(maxPanY, this.panY));
  }

  private getSettlementLocalPos(id: SettlementId): { x: number; y: number } {
    const a = CORE_DIORAMA_ANCHORS.find((it) => it.id === id) ?? CORE_DIORAMA_ANCHORS[3];
    const { mapW, mapH } = this.getMapPanBounds();
    const usableTop = mapH / 2 - 140;
    const usableBot = -mapH / 2 + 160;
    const spanH = Math.max(600, usableTop - usableBot);
    return {
      x: (a.nx - 0.5) * (mapW - 40),
      y: usableTop - a.ny * spanH,
    };
  }

  private getSettlementScreenPos(id: SettlementId): { x: number; y: number } {
    const p = this.getSettlementLocalPos(id);
    return { x: p.x + this.panX, y: p.y + this.panY };
  }

  private renderContinentDioramaMap(): void {
    makePanel(this.rootLayer, 'MapSkyFallback', 0, 0, STAGE_W, this.stageH, '#4D7C45', 0);

    this.clampPan();
    const { mapW, mapH } = this.getMapPanBounds();
    const mapNode = makeNode(this.rootLayer, 'ContinentMapRoot', mapW, mapH, this.panX, this.panY);
    this.mapRootNode = mapNode;

    this.attachArtCover(mapNode, 'ContinentArt', 'continent_diorama', 0, 0, mapW, mapH);

    // Touch Drag Panning + Tap Ground for Gold (+particles + floating +XG + coin chime!)
    let dragging = false;
    let moved = false;
    let lastX = 0;
    let lastY = 0;
    mapNode.on(Node.EventType.TOUCH_START, (e: EventTouch) => {
      if (!this.isWorldTimeFlowing()) return;
      dragging = true;
      moved = false;
      const p = e.getUILocation();
      lastX = p.x;
      lastY = p.y;
    });
    mapNode.on(Node.EventType.TOUCH_MOVE, (e: EventTouch) => {
      if (!dragging || !this.isWorldTimeFlowing()) return;
      const p = e.getUILocation();
      const dx = p.x - lastX;
      const dy = p.y - lastY;
      if (Math.hypot(dx, dy) > 4) moved = true;
      lastX = p.x;
      lastY = p.y;
      const bounds = this.getMapPanBounds();
      this.panX = Math.max(-bounds.maxPanX, Math.min(bounds.maxPanX, this.panX + dx));
      this.panY = Math.max(-bounds.maxPanY, Math.min(bounds.maxPanY, this.panY + dy));
      mapNode.setPosition(this.panX, this.panY, 0);
    });
    const endMapTouch = (e: EventTouch) => {
      if (!dragging) return;
      dragging = false;
      if (!moved && this.isWorldTimeFlowing()) {
        const bonus = Math.max(8, Math.round(8 * AGES[this.engine.state.ageIndex].popMultiplier));
        this.engine.state.gold += bonus;
        nativeAudio.playCoin();
        const rootTransform = this.vfxLayer.getComponent(UITransform);
        const local = rootTransform ? rootTransform.convertToNodeSpaceAR(e.getUILocation().toVec3()) : new Vec3(0, 0, 0);
        spawnBurstParticles(this.vfxLayer, local.x, local.y, '#FBBF24', `+${bonus}G`, 10);
        this.engine.emit('tick');
      }
    };
    mapNode.on(Node.EventType.TOUCH_END, endMapTouch);
    mapNode.on(Node.EventType.TOUCH_CANCEL, () => {
      dragging = false;
    });

    const s = this.engine.state;
    const zoomScale = Math.max(0.84, Math.min(1.16, this.mapZoom));

    // Render all 8 Blender 3D settlements cleanly at their continental anchors
    for (const anchor of CORE_DIORAMA_ANCHORS) {
      const unlocked = s.settlementLevels[anchor.id] > 0;
      const pos = this.getSettlementLocalPos(anchor.id);
      const meta = SETTLEMENT_META[anchor.id];
      const spCfg = SETTLEMENT_SPRITES[anchor.id];
      const upLv = this.engine.getSettlementUpgradeLevel(anchor.id);
      const sz = Math.round(spCfg.size * zoomScale * (1 + (upLv - 1) * 0.025));
      const spriteKey = anchor.id === 'capital' ? `cities/city_age${Math.min(5, s.ageIndex + 1)}` : spCfg.key;

      const cityNode = makeNode(mapNode, `City_${anchor.id}`, sz, sz, pos.x, pos.y);
      if (unlocked) {
        const shadow = makeNode(cityNode, 'Shadow', sz * 0.9, sz * 0.36, 0, -sz * 0.24);
        const sg = shadow.addComponent(Graphics);
        sg.fillColor = hex('#0F172A66');
        sg.ellipse(0, 0, sz * 0.44, sz * 0.16);
        sg.fill();

        this.attachArtContain(cityNode, 'Sprite', spriteKey, 0, 8, sz, sz);

        const hasWonder = WONDERS.some((w) => w.settlement === anchor.id && s.builtWonderIds.includes(w.id));
        const tag = makePanel(cityNode, 'Tag', 0, -sz * 0.44, 184, 34, '#0F172AE0', 17, '#FBBF24AA', 1.5);
        makeLabel(tag, 'TagLbl', 0, 0, 170, 28, 16, '#FFF8E7', Label.HorizontalAlign.CENTER, true).string =
          `${hasWonder ? '★ ' : ''}${this.txt(meta.name)} Lv.${upLv}`;

        listenTap(cityNode, () => {
          nativeAudio.playClick();
          this.settlementModalId = anchor.id;
          this.modalKind = 'settlement';
          this.rebuildScreen();
        });
      } else {
        const lockBadge = makePanel(cityNode, 'LockBadge', 0, 0, 154, 42, '#0F172AA8', 18, '#CBD5E188', 1.5);
        makeLabel(lockBadge, 'LockLbl', 0, 0, 140, 34, 15, '#E2E8F0', Label.HorizontalAlign.CENTER, false).string =
          `🔒 ${this.txt(meta.name)}`;
        listenTap(lockBadge, () => {
          nativeAudio.playTabSwitch();
          this.activeTab = 'tech';
          this.rebuildScreen();
        });
      }
    }

    // Smooth Bobbing Harvest Bubbles (`cc.tween` sine alternate) -> burst 14 particles + floating +XX + coin chime!
    const bubbles = s.bubbles.slice(0, 6);
    bubbles.forEach((b, idx) => {
      if (s.settlementLevels[b.settlement] <= 0) return;
      const pos = this.getSettlementLocalPos(b.settlement);
      const bx = pos.x + (idx % 2 === 0 ? -48 : 48);
      const by = pos.y + 72 + (idx % 3) * 14;
      const border = b.kind === 'gold' ? '#F5B942' : b.kind === 'science' ? '#3B82F6' : '#22C55E';
      const ink = b.kind === 'gold' ? '#92400E' : b.kind === 'science' ? '#1D4ED8' : '#15803D';
      const label =
        b.kind === 'gold'
          ? `+${fmtCompact(b.amount)}G`
          : b.kind === 'science'
          ? `+${fmtCompact(b.amount)} SCI`
          : `+${fmtCompact(b.amount)} POP`;

      const bub = makeBtn(
        mapNode,
        `Bub_${b.id}`,
        bx,
        by,
        142,
        46,
        label,
        '#FFFDF6F8',
        ink,
        () => {
          const res = this.engine.collectBubble(b.id);
          if (res) {
            nativeAudio.playCoin();
            const col = res.kind === 'gold' ? '#FBBF24' : res.kind === 'science' ? '#3B82F6' : '#22C55E';
            const popTxt =
              res.kind === 'gold'
                ? `+${fmtCompact(res.amount)}G`
                : res.kind === 'science'
                ? `+${fmtCompact(res.amount)} SCI`
                : `+${fmtCompact(res.amount)} POP`;
            spawnBurstParticles(this.vfxLayer, bx + this.panX, by + this.panY, col, popTxt, 14);
          }
        },
        border,
        18,
        23
      );

      // Smooth sine bobbing animation
      tween(bub.node)
        .delay((idx % 3) * 0.25)
        .repeatForever(
          tween()
            .to(1.05, { position: new Vec3(bx, by + 12, 0) }, { easing: 'sineInOut' })
            .to(1.05, { position: new Vec3(bx, by - 2, 0) }, { easing: 'sineInOut' })
        )
        .start();
    });
  }

  private renderTikTokRetentionPills(y: number): void {
    const today = getLocalDateKey();
    const sidebarClaimedToday = this.userSettings.sidebarClaimedDate === today;
    const sidebarReady = !sidebarClaimedToday && hasReturnedFromSidebar();
    const day2Unlocked = diffCalendarDays(this.userSettings.firstLoginDate, today) >= 1;

    const deskLabel = this.userSettings.desktopClaimed ? this.ui('tt.desktop_done') : this.ui('tt.desktop_pill', { packs: 2 });
    makeBtn(
      this.hudLayer,
      'PillDesktop',
      -230,
      y,
      218,
      44,
      deskLabel,
      this.userSettings.desktopClaimed ? '#334155D0' : '#B45309EE',
      '#FFFFFF',
      () => {
        nativeAudio.playClick();
        this.retentionModalType = 'desktop';
        this.modalKind = 'ttRetention';
        this.rebuildScreen();
      },
      '#FDE68A88',
      17,
      22
    );

    const sideLabel = sidebarClaimedToday
      ? this.ui('tt.sidebar_done')
      : sidebarReady
      ? this.ui('tt.sidebar_ready')
      : this.ui('tt.sidebar_pill', { packs: 2 });
    makeBtn(
      this.hudLayer,
      'PillSidebar',
      0,
      y,
      218,
      44,
      sideLabel,
      sidebarClaimedToday ? '#334155D0' : sidebarReady ? '#15803DF5' : '#2563EBEE',
      '#FFFFFF',
      () => {
        nativeAudio.playClick();
        this.retentionModalType = 'sidebar';
        this.modalKind = 'ttRetention';
        this.rebuildScreen();
      },
      '#BFDBFE88',
      17,
      22
    );

    const day2Label = this.userSettings.day2Claimed
      ? this.ui('tt.day2_done')
      : day2Unlocked
      ? this.ui('tt.day2_ready')
      : this.ui('tt.day2_pill');
    makeBtn(
      this.hudLayer,
      'PillDay2',
      230,
      y,
      218,
      44,
      day2Label,
      this.userSettings.day2Claimed ? '#334155D0' : day2Unlocked ? '#D97706F5' : '#1E293BD8',
      '#FFFFFF',
      () => {
        nativeAudio.playClick();
        this.retentionModalType = 'day2';
        this.modalKind = 'ttRetention';
        this.rebuildScreen();
      },
      '#FCD34D88',
      17,
      22
    );
  }

  /**
   * Floating Quest Strip + Era/Policy Row cleanly positioned ABOVE the bottom nav bar (ZERO overlap!).
   */
  private renderRealmBottomDock(navVisualTop: number): void {
    const s = this.engine.state;

    // Row 2: Era Score / Golden Age pill + 3 Policies button
    const quickY = navVisualTop + 34;
    const isGolden = s.goldenAgeSec > 0;
    const eraTxt = isGolden
      ? this.ui('dock.golden_age', { sec: Math.ceil(s.goldenAgeSec) })
      : this.ui('dock.era_score', { score: s.eraScore, target: s.eraScoreTarget });

    makeBtn(
      this.hudLayer,
      'DockEraBtn',
      -172,
      quickY,
      336,
      50,
      eraTxt,
      isGolden ? '#D97706F5' : '#0F172AE0',
      isGolden ? '#1C1306' : '#FEF3C7',
      () => {
        nativeAudio.playTabSwitch();
        this.activeTab = 'tech';
        this.rebuildScreen();
      },
      isGolden ? '#FFFBEB' : '#F59E0B88',
      18,
      25
    );

    makeBtn(
      this.hudLayer,
      'DockPolicyBtn',
      172,
      quickY,
      336,
      50,
      this.ui('dock.policy_btn'),
      '#0F172AE0',
      '#FDE68A',
      () => {
        nativeAudio.playClick();
        this.modalKind = 'policies';
        this.rebuildScreen();
      },
      '#F59E0B99',
      18,
      25
    );

    // Row 1: Floating Quest Strip cleanly above quick bar
    const quest = this.engine.getCurrentQuest();
    if (quest) {
      const prog = this.engine.getQuestProgress(quest);
      const qY = quickY + 62;
      const strip = makePanel(
        this.hudLayer,
        'QuestStrip',
        0,
        qY,
        684,
        62,
        prog.done ? '#103C24F2' : '#0F1828E6',
        18,
        prog.done ? '#4ADE80' : '#FBBF2488',
        2
      );
      makeLabel(strip, 'QT', -86, 0, 480, 40, 19, prog.done ? '#86EFAC' : '#FDE68A', Label.HorizontalAlign.LEFT, true).string =
        `${prog.done ? '✓' : '▸'} ${this.txt(quest.title)}  (${Math.min(prog.current, prog.target)}/${prog.target})`;

      if (prog.done) {
        const claim = makeBtn(
          strip,
          'ClaimQBtn',
          246,
          0,
          168,
          44,
          this.ui('dock.claim_quest', { packs: quest.rewardPacks }),
          '#15803D',
          '#FFFFFF',
          () => {
            const res = this.engine.claimCurrentQuest();
            if (res) {
              nativeAudio.playQuestClaim();
              spawnBurstParticles(
                this.vfxLayer,
                0,
                qY + 40,
                '#4ADE80',
                this.ui('dock.quest_reward_pop', { packs: res.rewardPacks, gold: res.rewardGold }),
                22
              );
            }
          },
          '#BBF7D0',
          17,
          22
        );
        tween(claim.node)
          .repeatForever(
            tween()
              .to(0.65, { scale: new Vec3(1.06, 1.06, 1) }, { easing: 'sineInOut' })
              .to(0.65, { scale: new Vec3(1, 1, 1) }, { easing: 'sineInOut' })
          )
          .start();
      } else {
        makeBtn(
          strip,
          'GoQBtn',
          262,
          0,
          132,
          42,
          this.ui('dock.quest_go'),
          '#D97706',
          '#FFFFFF',
          () => {
            nativeAudio.playClick();
            if (quest.checkType === 'packs' || quest.checkType === 'codex') {
              this.packModalOpen = true;
            } else if (quest.checkType === 'train') {
              this.activeTab = 'heroes';
            } else if (quest.checkType === 'city_up' || quest.checkType === 'wonder') {
              this.settlementModalId = 'capital';
              this.modalKind = 'settlement';
            } else if (quest.checkType === 'battle') {
              this.activeTab = 'war';
            } else {
              this.activeTab = 'tech';
            }
            this.rebuildScreen();
          },
          '#FDE68A',
          17,
          21
        );
      }
    }
  }

  private updateLightweightHud(): void {
    const s = this.engine.state;
    const age = AGES[s.ageIndex] ?? AGES[0];
    const rates = this.engine.getRates();
    const unlockedCities = Object.values(s.settlementLevels).filter((lv) => lv > 0).length;
    const curSeason = getDominantSeason(this.getEffectiveSeasonPhase());

    if (this.hudEraLabel?.isValid) {
      this.hudEraLabel.string =
        `${this.txt(age.name)} · ${this.ui('hud.city_year', { cities: unlockedCities, year: s.year })} · ${SEASON_ICONS[curSeason]}${this.ui(`season.${curSeason}`)}`;
    }
    if (this.hudPopLbl?.isValid) this.hudPopLbl.string = fmtCompact(s.population);
    if (this.hudGoldRateLbl?.isValid) this.hudGoldRateLbl.string = `${this.ui('hud.gold')} +${fmtCompact(rates.goldPerSec)}`;
    if (this.hudGoldValLbl?.isValid) this.hudGoldValLbl.string = fmtCompact(s.gold);
    if (this.hudSciRateLbl?.isValid) this.hudSciRateLbl.string = `${this.ui('hud.sci')} +${fmtCompact(rates.sciPerSec)}`;
    if (this.hudSciValLbl?.isValid) this.hudSciValLbl.string = fmtCompact(s.science);
    if (this.hudArmyLbl?.isValid) this.hudArmyLbl.string = fmtCompact(this.engine.getArmyPower());
    if (this.packsBadgeLbl?.isValid) this.packsBadgeLbl.string = String(s.packsAvailable);
  }

  private updateLiveBattleHud(): void {
    const b = this.engine.state.liveBattle;
    const h = this.warHudHandles;
    if (!b || !h) return;
    const lang = this.engine.state.lang;
    const allyPct = Math.max(0, Math.round((b.yourHp / Math.max(1, b.yourMaxHp)) * 100));
    const foePct = Math.max(0, Math.round((b.enemyHp / Math.max(1, b.enemyMaxHp)) * 100));
    if (h.allyHpLbl?.isValid) h.allyHpLbl.string = `${tr('war.ally', undefined, lang)} ${Math.round(b.yourHp)}`;
    if (h.foeHpLbl?.isValid) h.foeHpLbl.string = `${Math.round(b.enemyHp)} ${tr('war.foe', undefined, lang)}`;
    h.setAllyPct?.(allyPct);
    h.setFoePct?.(foePct);
    if (h.ultPctLbl?.isValid) h.ultPctLbl.string = `${Math.round(b.skillCharge)}%`;
    if (h.ultStatusLbl?.isValid && b.activeSpiritCard?.activeSkill) {
      h.ultStatusLbl.string = b.skillUsed
        ? `✦ ${t(b.activeSpiritCard.activeSkill.name, lang)} · ${tr('war.ult_fired', undefined, lang)}`
        : `✦ ${t(b.activeSpiritCard.activeSkill.name, lang)} · ${tr('war.ult_charging', undefined, lang)}`;
    }
    h.setUltPct?.(Math.round(b.skillCharge), b.skillUsed ? '#22C55E' : '#FBBF24');
  }

  // =========================================================================
  // 3. FULL-SCREEN DARK VELVET 3+2 COLLECTIBLE TCG PACK MODAL
  // =========================================================================

  private startPackOpenSequence(multiCount: number): void {
    if (this.engine.state.packsAvailable <= 0 || this.packAnimStage !== 'idle') return;
    const prevPower = this.engine.getArmyPower();
    nativeAudio.playPackTear();
    this.packAnimStage = 'tearing';
    this.rebuildScreen();

    this.scheduleOnce(() => {
      const cards = multiCount > 1 ? this.engine.openMultiPack(multiCount) : this.engine.openPack();
      if (!cards) {
        this.packAnimStage = 'idle';
        this.rebuildScreen();
        return;
      }
      const rank: Record<string, number> = { C: 1, B: 2, A: 3, S: 4, SS: 5 };
      const topCard = [...cards].sort((a, b) => rank[b.rarity] - rank[a.rarity])[0];
      this.packBurstRarity = this.engine.state.lastPackJackpot ? 'SS' : topCard.rarity;
      this.packAnimStage = 'burst';
      this.rebuildScreen();

      if (this.engine.state.lastPackJackpot) nativeAudio.playJackpot();
      firePackBurstParticles(
        this.vfxLayer,
        this.packBurstRarity,
        this.engine.state.lastPackJackpot,
        this.engine.state.lastPackJackpot ? this.ui('pack.jackpot') : undefined
      );

      const delta = this.engine.getArmyPower() - prevPower;
      if (delta > 0) {
        this.scheduleOnce(() => {
          showPowerSurgeBanner(this.vfxLayer, this.ui('fx.power_surge', { delta: fmtCompact(delta) }));
        }, 0.35);
      }

      this.scheduleOnce(() => {
        this.packAnimStage = 'idle';
        this.shouldAnimateDeal = true;
        this.rebuildScreen();
        this.shouldAnimateDeal = false;
      }, 0.3);
    }, 0.42);
  }

  private settlePackWithSurge(): void {
    const before = this.engine.getArmyPower();
    this.engine.settleLastPull();
    const diff = this.engine.getArmyPower() - before;
    if (diff > 0) {
      showPowerSurgeBanner(this.vfxLayer, this.ui('fx.power_surge', { delta: fmtCompact(diff) }));
    }
  }

  private renderPackModalLayer(): void {
    const res = renderPackModalView(
      this.packLayer,
      this.vfxLayer,
      this.engine,
      this.stageH,
      this.safeTop,
      this.safeBottom,
      this.packAnimStage,
      this.packBurstRarity,
      this.shouldAnimateDeal,
      this.justRevealedIdx,
      {
        onClose: () => {
          nativeAudio.playClick();
          this.cardInspectGuideUid = null;
          this.packModalOpen = false;
          this.rebuildScreen();
        },
        onStartOpen: (cnt) => this.startPackOpenSequence(cnt),
        onFlipCard: (idx, ox, oy) => {
          this.justRevealedIdx = idx;
          const card = this.engine.flipPullCard(idx);
          if (card && (card.rarity === 'S' || card.rarity === 'SS')) {
            fireRareFlipVfx(this.vfxLayer, this.stageH, card, ox, oy);
          } else {
            nativeAudio.playClick();
          }
        },
        onFlipAll: () => {
          const s = this.engine.state;
          const bestNew = s.lastPull?.find((c, i) => !s.lastPullFlipped[i] && (c.rarity === 'SS' || c.rarity === 'S'));
          this.engine.flipAllPullCards();
          if (bestNew && (bestNew.rarity === 'SS' || bestNew.rarity === 'S')) {
            fireRareFlipVfx(this.vfxLayer, this.stageH, bestNew, 0, 40);
          }
        },
        onSettleAndClose: () => {
          nativeAudio.playClick();
          this.cardInspectGuideUid = null;
          this.settlePackWithSurge();
          this.packModalOpen = false;
          this.rebuildScreen();
        },
        onSettleAndAgain: (cnt) => {
          this.cardInspectGuideUid = null;
          this.settlePackWithSurge();
          if (this.engine.state.packsAvailable > 0) {
            this.startPackOpenSequence(cnt);
          }
        },
        onInspectCard: (card) => this.openDossier(card),
        onAdSupply: () => {
          this.triggerAd('extra_packs', () => {
            this.engine.rewardAdPacks();
            nativeAudio.playQuestClaim();
            this.showToast('+4 Packs!');
          });
        },
        onAdDaily: () => {
          this.triggerAd('daily_double', () => {
            this.engine.rewardAdDoubleDaily();
            nativeAudio.playQuestClaim();
            this.showToast('+5 Packs!');
          });
        },
      }
    );
    this.packCardRects = res.cardRects;
    this.justRevealedIdx = -1;

    // Contextual First-Pull Hero Dossier Spotlight once all 5 cards in the player's first pack are flipped!
    const s = this.engine.state;
    if (
      s.lastPull &&
      s.lastPull.length > 0 &&
      !s.lastPullFlipped.some((f) => !f) &&
      !this.userSettings.cardInspectTutDone &&
      !this.cardInspectGuideUid &&
      this.modalKind === 'none' &&
      this.tutorialStep < 0
    ) {
      const rank: Record<string, number> = { SS: 5, S: 4, A: 3, B: 2, C: 1 };
      const best = [...s.lastPull].sort((a, b) => rank[b.rarity] - rank[a.rarity])[0];
      if (best && (best.rarity === 'SS' || best.rarity === 'S' || best.rarity === 'A')) {
        this.scheduleOnce(() => {
          if (
            this.packModalOpen &&
            this.engine.state.lastPull &&
            this.modalKind === 'none' &&
            !this.userSettings.cardInspectTutDone
          ) {
            this.cardInspectGuideUid = best.uid;
            this.renderTutorialLayer();
          }
        }, 0.65);
      }
    }
  }

  // =========================================================================
  // 4. MODAL DISPATCHER + MAP SKY-PILLAR FOCUS
  // =========================================================================

  private openDossier(card: PersonCard): void {
    nativeAudio.playClick();
    this.dossierCardUid = card.uid;
    this.scrollOffsets.dossier = 0;
    this.modalKind = 'dossier';
    this.rebuildScreen();
  }

  private handleTrainCard(card: PersonCard): void {
    const before = this.engine.getArmyPower();
    if (this.engine.trainCard(card.uid)) {
      nativeAudio.playTrainUp();
      spawnBurstParticles(this.vfxLayer, 0, 80, '#4ADE80', this.ui('fx.train_lv_pop', { level: card.level }), 18);
      const diff = this.engine.getArmyPower() - before;
      if (diff > 0) showPowerSurgeBanner(this.vfxLayer, this.ui('fx.power_surge', { delta: fmtCompact(diff) }));
    }
  }

  private handleStarUpCard(card: PersonCard): void {
    const before = this.engine.getArmyPower();
    if (this.engine.upgradeCard(card.uid)) {
      nativeAudio.playTrainUp();
      const diff = this.engine.getArmyPower() - before;
      showPowerSurgeBanner(
        this.vfxLayer,
        diff > 0 ? this.ui('fx.power_surge', { delta: fmtCompact(diff) }) : this.ui('fx.star_breakthrough')
      );
    }
  }

  private focusSettlementOnMap(id: SettlementId, label: BiText): void {
    const local = this.getSettlementLocalPos(id);
    const bounds = this.getMapPanBounds();
    this.panX = Math.max(-bounds.maxPanX, Math.min(bounds.maxPanX, -local.x));
    this.panY = Math.max(-bounds.maxPanY, Math.min(bounds.maxPanY, -local.y));
    this.activeTab = 'city';
    this.packModalOpen = false;
    this.modalKind = 'none';
    this.engine.focusConstructionFx(id, label);
    this.rebuildScreen();
    const screenPos = this.getSettlementScreenPos(id);
    spawnBurstParticles(this.vfxLayer, screenPos.x, screenPos.y, '#FDE047', `✦ ${this.txt(label)}`, 28);
  }

  private renderModalLayer(): void {
    renderActiveModalView(this.modalLayer, {
      engine: this.engine,
      settings: this.userSettings,
      stageH: this.stageH,
      screenMode: this.screenMode,
      modalKind: this.modalKind,
      dossierCardUid: this.dossierCardUid,
      settlementModalId: this.settlementModalId,
      seatPickerId: this.seatPickerId,
      retentionType: this.retentionModalType,
      confirmResetArmed: this.confirmResetArmed,
      offlineReward: this.offlineReward,
      scrollOffsets: this.scrollOffsets,

      onClose: () => {
        nativeAudio.playClick();
        if (this.modalKind === 'techDiscovery') {
          this.engine.clearRecentTechUnlock();
        }
        this.modalKind = 'none';
        this.confirmResetArmed = false;
        this.rebuildScreen();
      },
      onSetBgmMuted: (muted) => {
        this.userSettings.bgmMuted = muted;
        saveSettings(this.userSettings);
        nativeAudio.setBgmMuted(muted);
        if (!muted) nativeAudio.playClick();
        this.rebuildScreen();
      },
      onSetSfxMuted: (muted) => {
        this.userSettings.muted = muted;
        saveSettings(this.userSettings);
        nativeAudio.setSfxMuted(muted);
        if (!muted) nativeAudio.playClick();
        this.rebuildScreen();
      },
      onSetSpeed: (spd) => {
        nativeAudio.playClick();
        this.engine.state.timeScale = spd;
        this.userSettings.timeScale = spd;
        saveSettings(this.userSettings);
        this.rebuildScreen();
      },
      onSetZoom: (zoom) => {
        nativeAudio.playClick();
        this.mapZoom = zoom;
        this.userSettings.mapZoom = zoom;
        saveSettings(this.userSettings);
        this.clampPan();
        this.rebuildScreen();
      },
      onSetSeason: (mode) => {
        nativeAudio.playClick();
        this.userSettings.seasonMode = mode;
        saveSettings(this.userSettings);
        this.rebuildScreen();
      },
      onSetLang: (lang) => {
        nativeAudio.playClick();
        this.setLang(lang);
      },
      onSaveNow: () => {
        nativeAudio.playQuestClaim();
        saveGameState(this.engine.state);
        saveSettings(this.userSettings);
        this.savedEnvelope = loadGameEnvelope(createInitialState());
        this.showToast(this.ui('settings.saved_at', { time: new Date().toTimeString().slice(0, 5) }));
      },
      onReplayTutorial: () => {
        nativeAudio.playClick();
        this.modalKind = 'none';
        this.activeTab = 'city';
        this.packModalOpen = false;
        this.userSettings.cardInspectTutDone = false;
        saveSettings(this.userSettings);
        this.cardInspectGuideUid = null;
        this.tutorialStep = 0;
        this.rebuildScreen();
      },
      onGoTitle: () => {
        nativeAudio.playClick();
        saveGameState(this.engine.state);
        this.savedEnvelope = loadGameEnvelope(createInitialState());
        this.modalKind = 'none';
        this.packModalOpen = false;
        this.screenMode = 'title';
        this.rebuildScreen();
      },
      onResetSaveTap: () => {
        if (!this.confirmResetArmed) {
          nativeAudio.playClick();
          this.confirmResetArmed = true;
          this.rebuildScreen();
          return;
        }
        nativeAudio.playBuild();
        clearSavedGame();
        this.savedEnvelope = null;
        this.userSettings.tutorialDone = false;
        this.userSettings.cardInspectTutDone = false;
        saveSettings(this.userSettings);
        this.cardInspectGuideUid = null;
        this.engine = new GameEngine(createInitialState());
        this.engine.setLang(this.userSettings.lang);
        this.engine.state.timeScale = this.userSettings.timeScale || 1;
        this.bindEngineEvents();
        saveGameState(this.engine.state);
        this.confirmResetArmed = false;
        this.modalKind = 'none';
        this.packModalOpen = false;
        this.activeTab = 'city';
        this.screenMode = 'game';
        this.tutorialStep = 0;
        this.rebuildScreen();
      },

      onTrainCard: (c) => this.handleTrainCard(c),
      onStarUpCard: (c) => this.handleStarUpCard(c),
      onExtendReignAd: (c) => {
        this.triggerAd('extend_reign', () => {
          this.engine.rewardAdExtendReign(c.uid);
          nativeAudio.playQuestClaim();
          this.showToast('+15y Lifespan!');
        });
      },
      onInspectCard: (c) => this.openDossier(c),

      onExpandCity: (id) => {
        const before = this.engine.getArmyPower();
        if (this.engine.upgradeSettlement(id)) {
          nativeAudio.playBuild();
          const newLv = this.engine.getSettlementUpgradeLevel(id);
          const meta = SETTLEMENT_META[id];
          this.focusSettlementOnMap(id, {
            en: `${meta.name.en} Expanded to Lv.${newLv}!`,
            zh: `${meta.name.zh} 扩建至 Lv.${newLv}！`,
            es: `¡${t(meta.name, 'es')} expandida a Nv.${newLv}!`,
          });
          const diff = this.engine.getArmyPower() - before;
          if (diff > 0) showPowerSurgeBanner(this.vfxLayer, this.ui('fx.power_surge', { delta: fmtCompact(diff) }));
        }
      },
      onBuildWonder: (wonderId, settlementId) => {
        const w = WONDERS.find((x) => x.id === wonderId);
        if (w && this.engine.buildWonder(wonderId)) {
          nativeAudio.playEraUp();
          this.focusSettlementOnMap(settlementId, {
            en: `Wonder Built: ${w.name.en}!`,
            zh: `世界奇观落成：${w.name.zh}！`,
            es: `¡Maravilla construida: ${t(w.name, 'es')}!`,
          });
        }
      },
      onOpenSeatPicker: (seatId) => {
        nativeAudio.playClick();
        this.seatPickerId = seatId;
        this.scrollOffsets.seatPicker = 0;
        this.modalKind = 'seatPicker';
        this.rebuildScreen();
      },
      onAssignSeat: (seatId, uid) => {
        nativeAudio.playClick();
        this.engine.assignCouncil(seatId, uid);
        this.modalKind = 'none';
        this.rebuildScreen();
      },
      onJumpTech: () => {
        nativeAudio.playTabSwitch();
        this.modalKind = 'none';
        this.activeTab = 'tech';
        this.rebuildScreen();
      },
      onSetPolicy: (slot, id) => {
        nativeAudio.playClick();
        this.engine.setPolicy(slot, id);
        this.rebuildScreen();
      },

      onResolveCrisis: (choiceIdx) => {
        nativeAudio.playClick();
        this.modalKind = 'none';
        this.engine.resolveCrisis(choiceIdx);
        this.rebuildScreen();
      },
      onCrisisAdAid: () => {
        this.triggerAd('crisis_aid', () => {
          this.engine.rewardAdCrisisAid();
          nativeAudio.playQuestClaim();
          this.modalKind = 'none';
          this.rebuildScreen();
        });
      },
      onViewTechOnMap: () => {
        const node = this.engine.state.recentTechUnlock;
        if (!node) {
          this.modalKind = 'none';
          this.rebuildScreen();
          return;
        }
        const target: SettlementId =
          node.id === 'irrigation' || node.id === 'steam_foundry'
            ? 'granary_town'
            : node.id === 'lighthouse' || node.id === 'observatory' || node.id === 'stone_circle' || node.id === 'clay_script'
            ? 'academy_hill'
            : node.id === 'marble_ramparts' || node.id === 'flint_spears'
            ? 'fortress_north'
            : node.id === 'guild_harbor' || node.id === 'cannon_armada'
            ? 'port_east'
            : 'capital';
        const lbl = node.mapUnlockLabel;
        this.engine.clearRecentTechUnlock();
        nativeAudio.playBuild();
        this.focusSettlementOnMap(target, lbl);
      },
      onClaimOffline: () => {
        if (!this.offlineReward) return;
        const rw = this.offlineReward;
        nativeAudio.playQuestClaim();
        this.engine.state.gold += rw.gold;
        this.engine.state.science += rw.science;
        this.engine.state.population = Math.min(this.engine.state.popCap, this.engine.state.population + rw.pop);
        this.offlineReward = null;
        this.modalKind = 'none';
        saveGameState(this.engine.state);
        spawnBurstParticles(this.vfxLayer, 0, 40, '#FBBF24', `+${fmtCompact(rw.gold)}G`, 22);
        if (!this.userSettings.tutorialDone) this.tutorialStep = 0;
        this.rebuildScreen();
      },

      onDesktopAction: () => {
        nativeAudio.playClick();
        void requestAddToDesktop().then((res) => {
          if (res.ok) {
            this.userSettings.desktopClaimed = true;
            saveSettings(this.userSettings);
            this.engine.claimDesktopReward();
            reportDesktopMissionGranted();
            nativeAudio.playQuestClaim();
            this.modalKind = 'none';
            spawnBurstParticles(this.vfxLayer, 0, 40, '#FBBF24', this.ui('tt.desktop_claimed_toast'), 24);
            this.rebuildScreen();
          } else {
            this.showToast(res.cancelled ? this.ui('tt.desktop_cancel') : this.ui('tt.desktop_unsupported'));
          }
        });
      },
      onSidebarAction: () => {
        nativeAudio.playClick();
        if (hasReturnedFromSidebar()) {
          this.userSettings.sidebarClaimedDate = getLocalDateKey();
          saveSettings(this.userSettings);
          this.engine.claimSidebarReward();
          reportSidebarMissionGranted();
          nativeAudio.playQuestClaim();
          this.modalKind = 'none';
          spawnBurstParticles(this.vfxLayer, 0, 40, '#4ADE80', this.ui('tt.sidebar_claimed_toast'), 24);
          this.rebuildScreen();
        } else {
          void navigateToSidebarEntrance().then(() => {
            this.showToast(this.ui('tt.sidebar_hint'));
            this.rebuildScreen();
          });
        }
      },
      onDay2Claim: (doubled) => {
        const grant = () => {
          this.userSettings.day2Claimed = true;
          saveSettings(this.userSettings);
          this.engine.claimDay2Reward(doubled);
          if (doubled) nativeAudio.playEraUp();
          else nativeAudio.playQuestClaim();
          this.modalKind = 'none';
          spawnBurstParticles(this.vfxLayer, 0, 40, '#FDE047', this.ui('tt.day2_claimed_toast'), 28);
          this.rebuildScreen();
        };
        if (doubled) {
          this.triggerAd('day2_double', grant);
        } else {
          grant();
        }
      },
    });
  }

  // =========================================================================
  // 5. 6-STEP INTERACTIVE SPOTLIGHT TUTORIAL + FIRST-PULL SS DOSSIER SPOTLIGHT
  // =========================================================================

  private renderTutorialLayer(): void {
    this.tutorialLayer.removeAllChildren();
    const lang = this.engine.state.lang;

    // A. First-Pull Hero Dossier Spotlight right over the 3+2 Pack Grid!
    if (
      this.screenMode === 'game' &&
      this.packModalOpen &&
      this.cardInspectGuideUid &&
      this.modalKind === 'none' &&
      this.tutorialStep < 0
    ) {
      const targetCard = this.engine.state.lastPull?.find((c) => c.uid === this.cardInspectGuideUid);
      const rect = this.packCardRects.get(this.cardInspectGuideUid);
      if (targetCard && rect) {
        renderFirstPullDossierSpotlight(
          this.tutorialLayer,
          this.stageH,
          targetCard,
          rect,
          lang,
          () => {
            nativeAudio.playRareReveal(targetCard.rarity === 'SS' ? 'SS' : 'S');
            this.cardInspectGuideUid = null;
            this.userSettings.cardInspectTutDone = true;
            saveSettings(this.userSettings);
            this.openDossier(targetCard);
          },
          () => {
            nativeAudio.playClick();
            this.cardInspectGuideUid = null;
            this.userSettings.cardInspectTutDone = true;
            saveSettings(this.userSettings);
            this.renderTutorialLayer();
          }
        );
        return;
      }
    }

    // B. 6-Step Chief Historian Interactive Spotlight Tutorial
    if (this.screenMode !== 'game' || this.tutorialStep < 0 || this.modalKind !== 'none' || this.packModalOpen) {
      return;
    }

    const topY = this.stageH / 2;
    const botY = -this.stageH / 2;
    const navY = botY + this.safeBottom + 52;
    const settingsY = topY - this.safeTop - 24;

    const steps: TutorialStepSpec[] = [
      {
        rect: { cx: 0, cy: 40, w: 380, h: 310 },
        titleKey: 'tut.step1_title',
        bodyKey: 'tut.step1_body',
        cardAbove: false,
      },
      {
        rect: { cx: 0, cy: navY + 16, w: 162, h: 114 },
        titleKey: 'tut.step2_title',
        bodyKey: 'tut.step2_body',
        cardAbove: true,
      },
      {
        rect: { cx: -146, cy: navY, w: 136, h: 88 },
        titleKey: 'tut.step3_title',
        bodyKey: 'tut.step3_body',
        cardAbove: true,
      },
      {
        rect: { cx: 146, cy: navY, w: 136, h: 88 },
        titleKey: 'tut.step4_title',
        bodyKey: 'tut.step4_body',
        cardAbove: true,
      },
      {
        rect: { cx: 280, cy: navY, w: 136, h: 88 },
        titleKey: 'tut.step5_title',
        bodyKey: 'tut.step5_body',
        cardAbove: true,
      },
      {
        rect: { cx: 264, cy: settingsY, w: 166, h: 60 },
        titleKey: 'tut.step6_title',
        bodyKey: 'tut.step6_body',
        cardAbove: false,
        ctaKey: 'tut.step6_cta',
      },
    ];

    const finishTutorial = (grantGift: boolean) => {
      const firstTime = !this.userSettings.tutorialDone;
      this.tutorialStep = -1;
      this.userSettings.tutorialDone = true;
      saveSettings(this.userSettings);
      if (grantGift && firstTime) {
        nativeAudio.playEraUp();
        this.engine.state.packsAvailable += 2;
        spawnBurstParticles(this.vfxLayer, 0, 40, '#FDE047', this.ui('tut.gift_pop'), 28);
      } else {
        nativeAudio.playClick();
      }
      saveGameState(this.engine.state);
      this.rebuildScreen();
    };

    renderTutorialStepOverlay(
      this.tutorialLayer,
      this.stageH,
      this.tutorialStep,
      steps,
      lang,
      () => finishTutorial(false),
      () => {
        if (this.tutorialStep >= steps.length - 1) {
          finishTutorial(true);
        } else {
          nativeAudio.playClick();
          this.tutorialStep += 1;
          this.renderTutorialLayer();
        }
      }
    );
  }

  // =========================================================================
  // ART & REWARDED AD HELPERS
  // =========================================================================

  private attachArtCover(parent: Node, name: string, key: string, x: number, y: number, w: number, h: number): void {
    const n = makeNode(parent, name, w, h, x, y);
    const sp = n.addComponent(Sprite);
    sp.sizeMode = Sprite.SizeMode.CUSTOM;
    this.loadArtFrame(key, (sf) => {
      if (!n.isValid || !sp.isValid) return;
      const rect = sf.rect;
      const ratio = Math.max(w / Math.max(1, rect.width), h / Math.max(1, rect.height));
      sp.spriteFrame = sf;
      n.getComponent(UITransform)?.setContentSize(rect.width * ratio, rect.height * ratio);
    });
  }

  private attachArtContain(parent: Node, name: string, key: string, x: number, y: number, w: number, h: number): void {
    const n = makeNode(parent, name, w, h, x, y);
    const sp = n.addComponent(Sprite);
    sp.sizeMode = Sprite.SizeMode.CUSTOM;
    this.loadArtFrame(key, (sf) => {
      if (!n.isValid || !sp.isValid) return;
      const rect = sf.rect;
      const ratio = Math.min(w / Math.max(1, rect.width), h / Math.max(1, rect.height));
      sp.spriteFrame = sf;
      n.getComponent(UITransform)?.setContentSize(rect.width * ratio, rect.height * ratio);
    });
  }

  private attachScrim(parent: Node, x: number, y: number, w: number, h: number): void {
    const n = makeNode(parent, 'Scrim', w, h, x, y);
    const sp = n.addComponent(Sprite);
    sp.sizeMode = Sprite.SizeMode.CUSTOM;
    sp.spriteFrame = this.scrimSf;
  }

  private triggerAd(placement: AdPlacement, onReward: () => void): void {
    nativeAudio.pauseForAd();
    showRewardedAd(
      placement,
      () => {
        nativeAudio.resumeAfterAd();
        onReward();
      },
      undefined,
      (status) => {
        nativeAudio.resumeAfterAd();
        if (status === 'error') {
          this.showToast(this.ui('tt.ad_unavailable'));
        }
      }
    );
  }
}
