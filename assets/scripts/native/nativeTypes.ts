import { GameEngine } from '../core/gameEngine';
import { SaveEnvelope, UserSettings } from '../core/storageAdapter';
import { AdPlacement } from '../core/ttConfig';
import {
  BiText,
  CouncilSeatId,
  FormationId,
  GameState,
  Lang,
  PersonCard,
  Rarity,
  SettlementId,
  TechNodeDef,
} from '../core/types';
import { NativeAssetStore } from './nativeAssets';
import { NativeAudioPool } from './nativeAudio';
import { SafeMetrics } from './nativeEnv';
import { HitRegionManager, ScrollManager } from './uiPrimitives';

/**
 * Shared Runtime Contract for Chronicle Polis Native Canvas2D.
 * Consumed by `native-world`, `native-cards`, and `native-panels` screen modules.
 */

export type NativeScreenMode = 'title' | 'game';
export type NativeMainTab = 'realm' | 'council' | 'packs' | 'tech' | 'war';
export type NativeCouncilSubTab = 'seats' | 'pantheon' | 'bonds';

export interface NativeViewport {
  width: number;
  height: number;
  dpr: number;
}

export interface NativeMapCamera {
  panX: number;
  panY: number;
  zoom: number;
  seasonPhase: number;
}

export interface PackModalState {
  open: boolean;
  stage: 'idle' | 'tearing' | 'burst' | 'cards';
  stageTimer: number;
  burstRarity: Rarity;
  justRevealedIdx: number;
  dealAnimTimer: number;
  multiMode: boolean;
}

export type AdResultStatus = 'success' | 'cancelled' | 'failed';

export interface AdRewardMeta {
  title?: string;
  subtitle?: string;
  rewardBadges?: string[];
}

export type NativeModalState =
  | { kind: 'settings'; confirmResetArmed?: boolean; feedbackMsg?: string }
  | { kind: 'policy'; subTab?: 'trees' | 'cards' }
  | { kind: 'victory' }
  | { kind: 'settlement'; settlementId: SettlementId }
  | { kind: 'crisis' }
  | { kind: 'seatPicker'; seatId: CouncilSeatId }
  | { kind: 'offline'; reward: { elapsedSec: number; gold: number; science: number; pop: number } }
  | { kind: 'ttRetention'; retentionKind: 'desktop' | 'sidebar' | 'day2'; notice?: string }
  | { kind: 'techUnlock'; tech: TechNodeDef }
  | { kind: 'mockAd'; placement: AdPlacement; secsLeft: number; onComplete: () => void }
  | {
      kind: 'daily_checkin';
      day: number;
      streak: number;
      fromSidebar?: boolean;
      alreadyClaimed?: boolean;
      notice?: string;
    }
  | {
      kind: 'ad_result';
      status: AdResultStatus;
      placement: AdPlacement;
      title?: string;
      subtitle?: string;
      rewardBadges?: string[];
      reason?: string;
      onRetry?: () => void;
    }
  | { kind: 'spirit_ascension'; spiritUid: string };

export type PerkGuideTarget = 'desktop' | 'sidebar';

export interface TutorialState {
  /** -1 = inactive, 0..5 = active 6-step spotlight tutorial */
  step: number;
  cardInspectUid: string | null;
  /** Daily first-launch spotlight gesture guide targeting an unclaimed top-level perk */
  perkGuide: PerkGuideTarget | null;
  guideCard: PersonCard;
}

export interface SkyPillarFx {
  id: number;
  settlement: SettlementId;
  color: string;
  label?: string;
  elapsed: number;
  duration: number;
}

export interface FloatTextFx {
  id: number;
  x: number;
  y: number;
  text: string;
  color: string;
  scale: number;
  elapsed: number;
  duration: number;
}

export interface ParticleFx {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  elapsed: number;
  duration: number;
  gravity: number;
  shape: 'circle' | 'diamond' | 'spark';
}

export interface ToastFx {
  text: string;
  color: string;
  elapsed: number;
  duration: number;
}

export interface PowerSurgeFx {
  delta: number;
  label: string;
  elapsed: number;
  duration: number;
}

export interface NativeFxState {
  timeSec: number;
  skyPillars: SkyPillarFx[];
  floatTexts: FloatTextFx[];
  particles: ParticleFx[];
  toast: ToastFx | null;
  powerSurge: PowerSurgeFx | null;
  screenFlashAlpha: number;
  screenFlashColor: string;
  screenShakeTimer: number;
  screenShakeAmp: number;
}

export interface NativeScreenHooks {
  renderTitle?: (ctx: CanvasRenderingContext2D, app: NativeAppContext) => void;
  renderWorld?: (ctx: CanvasRenderingContext2D, app: NativeAppContext) => void;
  renderHud?: (ctx: CanvasRenderingContext2D, app: NativeAppContext) => void;
  renderBottomNav?: (ctx: CanvasRenderingContext2D, app: NativeAppContext) => void;
  renderCouncilTab?: (ctx: CanvasRenderingContext2D, app: NativeAppContext) => void;
  renderPacksTab?: (ctx: CanvasRenderingContext2D, app: NativeAppContext) => void;
  renderTechTab?: (ctx: CanvasRenderingContext2D, app: NativeAppContext) => void;
  renderWarTab?: (ctx: CanvasRenderingContext2D, app: NativeAppContext) => void;
  renderPackModal?: (ctx: CanvasRenderingContext2D, app: NativeAppContext) => void;
  renderDossierModal?: (ctx: CanvasRenderingContext2D, app: NativeAppContext) => void;
  renderActiveModal?: (ctx: CanvasRenderingContext2D, app: NativeAppContext) => void;
  renderTutorial?: (ctx: CanvasRenderingContext2D, app: NativeAppContext) => void;
  renderFxOverlay?: (ctx: CanvasRenderingContext2D, app: NativeAppContext) => void;
  onMapDrag?: (dx: number, dy: number, app: NativeAppContext) => void;
  onMapZoom?: (scaleFactor: number, cx: number, cy: number, app: NativeAppContext) => void;
}

export interface NativeAppContext {
  engine: GameEngine;
  state: GameState;
  lang: Lang;
  settings: UserSettings;
  savedEnvelope: SaveEnvelope | null;
  assets: NativeAssetStore;
  audio: NativeAudioPool;
  hits: HitRegionManager;
  scrolls: ScrollManager;
  safe: SafeMetrics;
  viewport: NativeViewport;

  screenMode: NativeScreenMode;
  activeTab: NativeMainTab;
  councilSubTab: NativeCouncilSubTab;
  selectedFormation: FormationId;
  mapCamera: NativeMapCamera;

  packModal: PackModalState;
  dossierCardId: string | null;
  activeModal: NativeModalState | null;
  tutorial: TutorialState;
  fx: NativeFxState;
  dirty: boolean;

  markDirty(): void;
  openTab(tab: NativeMainTab): void;
  openPackModal(initialStage?: PackModalState['stage']): void;
  closePackModal(): void;
  openDossier(cardUid: string | null): void;
  openModal(modal: NativeModalState): void;
  closeModal(): void;
  triggerSkyPillar(settlement: SettlementId, color?: string, label?: string): void;
  spawnFloatText(x: number, y: number, text: string, color?: string, scale?: number): void;
  spawnParticles(
    x: number,
    y: number,
    count: number,
    colors?: readonly string[],
    spread?: number
  ): void;
  showToast(text: string, color?: string, durationSec?: number): void;
  showPowerSurge(delta: number, label?: string): void;
  saveNow(showFeedback?: boolean): void;
  persistSettings(): void;
  setLang(lang: Lang): void;
  startGame(forceNew?: boolean): void;
  triggerRewardedAd(placement: AdPlacement, onReward: () => void, meta?: AdRewardMeta): void;
  isWorldTimeFlowing(): boolean;
  t(bi: BiText | string): string;
  tr(key: string, params?: Record<string, string | number>): string;
  getPortraitCanvas(card: PersonCard, kind?: 'headshot' | 'fullbody'): HTMLCanvasElement;
}
