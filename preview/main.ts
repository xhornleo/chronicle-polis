import battleArenaUrl from '../assets/art/battle_arena.jpg';
import continentDioramaUrl from '../assets/art/continent_diorama.jpg';
import titleCoverUrl from '../assets/art/title_cover.jpg';
import cityAge1Url from '../assets/art/cities/city_age1.png';
import cityAge2Url from '../assets/art/cities/city_age2.png';
import cityAge3Url from '../assets/art/cities/city_age3.png';
import cityAge4Url from '../assets/art/cities/city_age4.png';
import cityAge5Url from '../assets/art/cities/city_age5.png';
import townAcademyUrl from '../assets/art/cities/town_academy.png';
import townAcademyT2Url from '../assets/art/cities/town_academy_t2.png';
import townFortressUrl from '../assets/art/cities/town_fortress.png';
import townFortressT2Url from '../assets/art/cities/town_fortress_t2.png';
import townFoundryUrl from '../assets/art/cities/town_foundry.png';
import townGranaryUrl from '../assets/art/cities/town_granary.png';
import townGranaryT2Url from '../assets/art/cities/town_granary_t2.png';
import townMarketUrl from '../assets/art/cities/town_market.png';
import townPortUrl from '../assets/art/cities/town_port.png';
import townPortT2Url from '../assets/art/cities/town_port_t2.png';
import townSanctuaryUrl from '../assets/art/cities/town_sanctuary.png';
import {
  DIORAMA_BATTLE_H,
  DIORAMA_BATTLE_W,
  renderDioramaBattlefield,
} from '../assets/scripts/core/dioramaBattleRenderer';
import {
  CitySpritePack,
  DIORAMA_ANCHORS,
  DIORAMA_H,
  DIORAMA_W,
  getDioramaSettlementPos,
  getDominantSeason,
  getPanBounds,
  renderDioramaTerritory,
  SeasonKey,
} from '../assets/scripts/core/dioramaTerritoryRenderer';
import { sfx } from '../assets/scripts/core/soundEngine';
import {
  AGES,
  COUNCIL_SEATS,
  CRISIS_EVENTS,
  FORMATIONS,
  formatNum,
  HEROIC_SPIRITS,
  HISTORICAL_BONDS,
  POLICY_CARDS,
  REGION_NAMES,
  SETTLEMENT_META,
  STAT_META,
  TECH_NODES,
  WONDERS,
} from '../assets/scripts/core/gameData';
import { buildHeroicCard, createInitialState, GameEngine, getAgeMultiplier, getLifePhase, shardsNeededForLevel } from '../assets/scripts/core/gameEngine';
import {
  getGlobalLang,
  normalizeLang,
  setGlobalLang,
  t as i18nT,
  tr as i18nTr,
} from '../assets/scripts/core/i18n';
import {
  clearSavedGame,
  computeOfflineEarnings,
  exportSaveCode,
  getPlatformDisplayName,
  importSaveCode,
  loadGameEnvelope,
  loadSettings,
  SaveEnvelope,
  saveGameState,
  saveSettings,
  UserSettings,
} from '../assets/scripts/core/storageAdapter';
import {
  getFullBodyPortraitUrl,
  getHeadshotPortraitUrl,
  getStablePortraitKey,
} from '../assets/scripts/core/portraitRenderer';
import {
  BiText,
  CouncilSeatId,
  FormationId,
  Lang,
  PersonCard,
  PolicySlotType,
  SettlementId,
  StatKey,
  TechLane,
  TechNodeDef,
} from '../assets/scripts/core/types';
import { renderWarCampaignMap, WAR_MAP_H, WAR_MAP_W, WAR_RIVAL_NODES } from '../assets/scripts/core/warMapRenderer';
import {
  AdPlacement,
  checkDesktopShortcutStatus,
  checkSidebarSupportAndStatus,
  diffCalendarDays,
  getLocalDateKey,
  getSafeAreaMetrics,
  hasReturnedFromSidebar,
  initTikTokLifecycleListeners,
  isTikTokMinisRuntime,
  navigateToSidebarEntrance,
  reportDesktopMissionGranted,
  reportSidebarMissionGranted,
  requestAddToDesktop,
  showRewardedAd,
  simulateWebSidebarReturn,
} from '../assets/scripts/cocos/TikTokMinisBridge';

type MainTab = 'realm' | 'council' | 'packs' | 'tech' | 'war';

const NAV_ICONS: Record<MainTab, string> = {
  realm: `<svg viewBox="0 0 24 24"><path d="M3 7l6-3 6 3 6-3v13l-6 3-6-3-6 3V7z"/><path d="M9 4v13M15 7v13"/></svg>`,
  council: `<svg viewBox="0 0 24 24"><path d="M3 10l4 3 5-7 5 7 4-3-2 9H5l-2-9z"/></svg>`,
  packs: `<svg viewBox="0 0 24 24"><rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 8h8M8 12h8M8 16h5"/></svg>`,
  tech: `<svg viewBox="0 0 24 24"><circle cx="12" cy="5" r="2.5"/><circle cx="6" cy="18" r="2.5"/><circle cx="18" cy="18" r="2.5"/><path d="M12 7.5v4.5M12 12l-5 4M12 12l5 4"/></svg>`,
  war: `<svg viewBox="0 0 24 24"><path d="M14.5 17.5L3 6V3h3l11.5 11.5M13 19l6-6M16 16l4 4M19 21l2-2"/></svg>`,
};

const TECH_ICONS: Record<TechNodeDef['icon'], string> = {
  wheat: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 22V4M12 8c3-3 6-2 6-2s1 3-2 6M12 13c-3-3-6-2-6-2s-1 3 2 6"/></svg>`,
  wall: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 20h18V8h-4v3h-3V8h-4v3H7V8H3v12z"/></svg>`,
  book: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 19.5A2.5 2.5 0 016.5 17H20M4 4.5A2.5 2.5 0 016.5 2H20v20H6.5A2.5 2.5 0 014 19.5v-15z"/></svg>`,
  ship: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 17l2 3h14l2-3H3zM12 3v14M12 4l7 9h-7"/></svg>`,
  sword: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14.5 17.5L3 6V3h3l11.5 11.5M13 19l6-6"/></svg>`,
  dome: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 20h16M6 20v-6a6 6 0 0112 0v6M12 8V4"/></svg>`,
  gear: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M2 12h3M19 12h3"/></svg>`,
  cannon: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="9" cy="16" r="4"/><path d="M7 12l11-5 2 4-11 5"/></svg>`,
  aqueduct: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M2 7h20M4 7v13M12 7v13M20 7v13M4 13a4 4 0 018 0M12 13a4 4 0 018 0"/></svg>`,
  lighthouse: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M8 21l2-13h4l2 13M9 8h6M10 4h4l1 4H9l1-4zM4 6h2M18 6h2"/></svg>`,
  scroll: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M7 4h11a2.5 2.5 0 010 5h-1v10H6a2.5 2.5 0 010-5h1V4zM10 9.5h4.5M10 13.5h4.5"/></svg>`,
  spear: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 20L17 7M14 4h6v6l-6-6z"/></svg>`,
  irrigation: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 3.5S6.5 10.5 6.5 14.5a5.5 5.5 0 0011 0c0-4-5.5-11-5.5-11z"/></svg>`,
  archive: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 9l9-5 9 5H3zM4 20h16M6.5 9v11M12 9v11M17.5 9v11"/></svg>`,
  fortress: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 20h18M4 20V6h4v4h8V6h4v14M10 20v-5a2 2 0 014 0v5"/></svg>`,
  citadel: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 20h18M5 20v-9h4V6l3-2.5L15 6v5h4v9M12 20v-5"/></svg>`,
  phalanx: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 3l7 3v6c0 5-3.5 8-7 9-3.5-1-7-4-7-9V6l7-3z"/></svg>`,
  cavalry: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M13 3l7 7-9 9-6 2 2-6 9-9zM14 6l4 4"/></svg>`,
  archer: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 20L20 4M14 4h6v6M4 10c4 0 10 6 10 10"/></svg>`,
  compass: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9"/><path d="M16.2 7.8L14 14l-6.2 2.2L10 10l6.2-2.2z"/></svg>`,
  coin: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="5"/><path d="M12 9v6"/></svg>`,
  crown: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 10l4 3 5-7 5 7 4-3-2 9H5l-2-9z"/></svg>`,
  star: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 3l2.7 5.5 6 .9-4.4 4.2 1 6L12 16.8 6.7 19.6l1-6L3.3 9.4l6-.9L12 3z"/></svg>`,
  sparkle: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 3l2 7 7 2-7 2-2 7-2-7-7-2 7-2 2-7z"/></svg>`,
  sci: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 3.5h6M10 3.5v6L5.2 18.2a1 1 0 001 1.8h11.6a1 1 0 001-1.8L14 9.5v-6M7.5 15h9"/></svg>`,
  army: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M5 5l14 14M19 5L5 19M14.5 17.5l3-3M9.5 17.5l-3-3"/></svg>`,
};

const FORMATION_CREST_SVG: Record<FormationId, string> = {
  phalanx: `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M12 3l7 3v6c0 5-3.5 8-7 9-3.5-1-7-4-7-9V6l7-3z"/></svg>`,
  cavalry: `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M13 3l7 7-9 9-6 2 2-6 9-9zM14 6l4 4"/></svg>`,
  volley: `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M4 20L20 4M14 4h6v6M4 10c4 0 10 6 10 10"/></svg>`,
};

// Preload Blender-style 3D miniature diorama textures & 9 transparent 3D city models
const continentImg = new Image();
continentImg.src = continentDioramaUrl;
const battleArenaImg = new Image();
battleArenaImg.src = battleArenaUrl;

function loadSprite(src: string): HTMLImageElement {
  const img = new Image();
  img.src = src;
  return img;
}
const citySprites: CitySpritePack = {
  age1: loadSprite(cityAge1Url),
  age2: loadSprite(cityAge2Url),
  age3: loadSprite(cityAge3Url),
  age4: loadSprite(cityAge4Url),
  age5: loadSprite(cityAge5Url),
  granary: loadSprite(townGranaryUrl),
  granaryT2: loadSprite(townGranaryT2Url),
  academy: loadSprite(townAcademyUrl),
  academyT2: loadSprite(townAcademyT2Url),
  fortress: loadSprite(townFortressUrl),
  fortressT2: loadSprite(townFortressT2Url),
  port: loadSprite(townPortUrl),
  portT2: loadSprite(townPortT2Url),
  market: loadSprite(townMarketUrl),
  foundry: loadSprite(townFoundryUrl),
  sanctuary: loadSprite(townSanctuaryUrl),
};

const SEASON_ICONS: Record<SeasonKey, string> = {
  spring: '🌸',
  summer: '☀️',
  autumn: '🍁',
  winter: '❄️',
};

// Preload cache for SS Spirit Portrait HTMLImageElements used in Battle Cut-In!
const portraitImgElemCache = new Map<string, HTMLImageElement>();
function getPortraitImgElem(card: PersonCard | null): HTMLImageElement | null {
  if (!card) return null;
  const key = getStablePortraitKey(card);
  const cached = portraitImgElemCache.get(key);
  if (cached) return cached;
  const img = new Image();
  img.src = getHeadshotPortraitUrl(card);
  portraitImgElemCache.set(key, img);
  return img;
}

const engine = new GameEngine();
let userSettings: UserSettings = loadSettings();
userSettings.lang = normalizeLang(userSettings.lang);
setGlobalLang(userSettings.lang);
sfx.setMuted(userSettings.muted);
engine.state.timeScale = userSettings.timeScale;
engine.state.lang = userSettings.lang;

let savedEnvelope: SaveEnvelope | null = loadGameEnvelope(createInitialState());
let screenMode: 'title' | 'game' = 'title';
let settingsModalOpen = false;
let confirmResetArmed = false;
let saveFeedbackMsg = '';
let offlineReward: { elapsedSec: number; gold: number; science: number; pop: number } | null = null;
let ttModalKind: 'desktop' | 'sidebar' | 'day2' | null = null;
let ttModalNotice = '';
let tutorialStep = -1; // -1 = inactive, 0..5 = active 6-step spotlight tutorial!
let cardInspectGuideUid: string | null = null;
let cardInspectTimer: number | null = null;
let lastAutoSaveAt = Date.now();
let saveDebounceTimer: number | null = null;

// Friendly Guide Portrait for the Interactive Spotlight Tutorial (built once with LEGO Portrait Engine!)
const guideTpl = HEROIC_SPIRITS.find((h) => h.id === 'herodotus') ?? HEROIC_SPIRITS.find((h) => h.id === 'aristotle') ?? HEROIC_SPIRITS[0];
const guideCard = buildHeroicCard(guideTpl, false, 38);

let activeTab: MainTab = 'realm';
let packModalOpen = false;
let policyModalOpen = false;
let councilSubTab: 'seats' | 'pantheon' | 'bonds' = 'seats';
let selectedFormation: FormationId = 'phalanx';
let detailCardUid: string | null = null;
let pickingSeat: CouncilSeatId | null = null;
let crisisModalOpen = false;
let settlementModalId: SettlementId | null = null;
let packAnimStage: 'idle' | 'tearing' | 'burst' = 'idle';
let packBurstRarity: 'C' | 'B' | 'A' | 'S' | 'SS' = 'A';
let shouldAnimateDeal = false;
let justRevealedIdx = -1;
let renderedFxId = 0;
let lastBubbleLayerSig = '';
let mockAdState: { placement: AdPlacement; secs: number; done: () => void } | null = null;

let panX = 0;
let panY = 0;
let mapZoom = userSettings.mapZoom;
let seasonPhase = 0;
let seasonTargetDelta = 0;
let lastSeasonKey: SeasonKey = 'spring';
let lastBattleClashTime = 0;
let lastBattleUltPlayed = false;
let lastBattleFinishPlayed = false;
let lastCrisisSoundId = '';
let dragging = false;
let dragStartX = 0;
let dragStartY = 0;
let dragMoved = false;
let elapsed = 0;

function persistSettings(): void {
  saveSettings(userSettings);
}

function persistGameNow(showFeedback = false): void {
  if (screenMode !== 'game') return;
  const env = saveGameState(engine.state);
  if (env) {
    savedEnvelope = env;
    lastAutoSaveAt = env.savedAt;
    if (showFeedback) {
      const d = new Date(env.savedAt);
      const hh = String(d.getHours()).padStart(2, '0');
      const mm = String(d.getMinutes()).padStart(2, '0');
      const ss = String(d.getSeconds()).padStart(2, '0');
      saveFeedbackMsg = ui('settings.saved_at', { time: `${hh}:${mm}:${ss}` });
    }
  }
}

function scheduleAutoSave(): void {
  if (screenMode !== 'game') return;
  if (saveDebounceTimer) window.clearTimeout(saveDebounceTimer);
  saveDebounceTimer = window.setTimeout(() => {
    persistGameNow(false);
  }, 1100);
}

function getEffectiveSeasonPhase(): number {
  if (userSettings.seasonMode === 'spring') return 0;
  if (userSettings.seasonMode === 'summer') return 1;
  if (userSettings.seasonMode === 'autumn') return 2;
  if (userSettings.seasonMode === 'winter') return 3;
  return seasonPhase;
}

function getCurrentSeason(): SeasonKey {
  return getDominantSeason(getEffectiveSeasonPhase());
}

const RARITY_ORDER: Record<PersonCard['rarity'], number> = { SS: 5, S: 4, A: 3, B: 2, C: 1 };
function sortRosterByRarity(cards: PersonCard[]): PersonCard[] {
  return [...cards].sort((a, b) => {
    const rDiff = RARITY_ORDER[b.rarity] - RARITY_ORDER[a.rarity];
    if (rDiff !== 0) return rDiff;
    if (b.level !== a.level) return b.level - a.level;
    const sumA = Object.values(a.peakStats).reduce((s, v) => s + v, 0);
    const sumB = Object.values(b.peakStats).reduce((s, v) => s + v, 0);
    return sumB - sumA;
  });
}

function isWorldTimeFlowing(): boolean {
  return (
    screenMode === 'game' &&
    activeTab === 'realm' &&
    tutorialStep < 0 &&
    !settingsModalOpen &&
    !offlineReward &&
    !ttModalKind &&
    !packModalOpen &&
    !policyModalOpen &&
    !detailCardUid &&
    !pickingSeat &&
    !crisisModalOpen &&
    !settlementModalId &&
    !mockAdState &&
    !engine.state.recentTechUnlock
  );
}

function t(bi: BiText | string): string {
  return i18nT(bi, engine.state.lang);
}

function ui(key: string, params?: Record<string, string | number>): string {
  return i18nTr(key, params, engine.state.lang);
}

function applySafeAreaMetrics(): void {
  const host = document.getElementById('app');
  if (!host) return;
  const rect = host.getBoundingClientRect();
  const metrics = getSafeAreaMetrics(rect.width || 396, rect.height || 736);
  host.style.setProperty('--tt-safe-top', `${metrics.topSafePx}px`);
  host.style.setProperty('--tt-capsule-right', `${metrics.rightCapsuleWidthPx}px`);
  host.style.setProperty('--tt-capsule-bottom', `${metrics.capsuleBottomClearPx}px`);
  host.style.setProperty('--tt-safe-bottom', `${metrics.bottomSafePx}px`);
  if (metrics.capsuleRect) {
    host.style.setProperty('--tt-cap-top', `${metrics.capsuleRect.top}px`);
    host.style.setProperty('--tt-cap-w', `${metrics.capsuleRect.width}px`);
    host.style.setProperty('--tt-cap-h', `${metrics.capsuleRect.height}px`);
  }

  const guide = document.getElementById('tt-capsule-guide');
  if (guide) {
    const showGuide = !isTikTokMinisRuntime() && userSettings.showCapsuleGuide;
    guide.style.display = showGuide ? 'flex' : 'none';
  }
  const devCapBtn = document.getElementById('dev-toggle-capsule');
  if (devCapBtn) {
    devCapBtn.textContent = `TT Capsule Guide: ${userSettings.showCapsuleGuide ? 'ON' : 'OFF'}`;
  }
}

function isDay2Unlocked(): boolean {
  return diffCalendarDays(userSettings.firstLoginDate, getLocalDateKey()) >= 1;
}

function isSidebarClaimedToday(): boolean {
  return userSettings.sidebarClaimedDate === getLocalDateKey();
}

function applyLanguage(lang: Lang): void {
  const next = normalizeLang(lang);
  userSettings.lang = next;
  setGlobalLang(next);
  persistSettings();
  engine.setLang(next);
}

function fmtCompact(n: number): string {
  return formatNum(n);
}

function findCardAnywhere(uid: string): PersonCard | null {
  const s = engine.state;
  return (
    s.livingRoster.find((c) => c.uid === uid) ??
    s.heroicSpirits.find((c) => c.uid === uid) ??
    s.lastPull?.find((c) => c.uid === uid) ??
    null
  );
}

/** Compact Mini 6-Stat Hexagonal Radar Chart embedded directly on TCG Cards! */
function renderMiniRadarSvg(card: PersonCard): string {
  const keys: StatKey[] = ['leadership', 'might', 'intellect', 'craft', 'commerce', 'vitality'];
  const cx = 30;
  const cy = 27;
  const r = 19;
  const pt = (i: number, frac: number) => {
    const a = -Math.PI / 2 + (i * Math.PI * 2) / 6;
    return [cx + Math.cos(a) * r * frac, cy + Math.sin(a) * r * frac];
  };
  const isDark = card.rarity === 'A' || card.rarity === 'S' || card.rarity === 'SS';
  const gridCol = isDark ? 'rgba(255,255,255,0.22)' : 'rgba(100,116,139,0.26)';
  const fillCol =
    card.rarity === 'SS'
      ? 'rgba(251, 191, 36, 0.55)'
      : card.rarity === 'S'
      ? 'rgba(192, 132, 252, 0.52)'
      : card.rarity === 'A'
      ? 'rgba(34, 211, 238, 0.5)'
      : card.rarity === 'B'
      ? 'rgba(59, 130, 246, 0.42)'
      : 'rgba(180, 120, 40, 0.38)';
  const strokeCol =
    card.rarity === 'SS'
      ? '#fde047'
      : card.rarity === 'S'
      ? '#d8b4fe'
      : card.rarity === 'A'
      ? '#67e8f9'
      : card.rarity === 'B'
      ? '#2563eb'
      : '#b45309';

  const outerHex = keys.map((_, i) => pt(i, 1).map((v) => v.toFixed(1)).join(',')).join(' ');
  const midHex = keys.map((_, i) => pt(i, 0.5).map((v) => v.toFixed(1)).join(',')).join(' ');
  const peakPts = keys.map((k, i) => pt(i, Math.min(1, Math.max(0.18, card.peakStats[k] / 100))).map((v) => v.toFixed(1)).join(',')).join(' ');
  const curPts = keys.map((k, i) => pt(i, Math.min(1, Math.max(0.14, card.stats[k] / 100))).map((v) => v.toFixed(1)).join(',')).join(' ');
  const lblCol = isDark ? 'rgba(255,255,255,0.78)' : '#475569';
  const curStroke = isDark ? 'rgba(203,213,225,0.52)' : 'rgba(100,116,139,0.55)';
  const curFill = isDark ? 'rgba(203,213,225,0.22)' : 'rgba(148,163,184,0.24)';
  const labels = keys
    .map((k, i) => {
      const [lx, ly] = pt(i, 1.32);
      return `<text x="${lx.toFixed(1)}" y="${(ly + 2.5).toFixed(1)}" text-anchor="middle" font-size="6.2" font-weight="800" fill="${lblCol}">${t(STAT_META[k].short)}</text>`;
    })
    .join('');

  return `
    <svg class="tcg-radar-mini" viewBox="0 0 60 54">
      <polygon points="${outerHex}" fill="none" stroke="${gridCol}" stroke-width="0.9"/>
      <polygon points="${midHex}" fill="none" stroke="${gridCol}" stroke-width="0.6"/>
      <polygon points="${peakPts}" fill="${fillCol}" stroke="${strokeCol}" stroke-width="1.4"/>
      <polygon points="${curPts}" fill="${curFill}" stroke="${curStroke}" stroke-dasharray="1.8,1.4" stroke-width="0.9"/>
      ${labels}
    </svg>
  `;
}

/** Full SVG Hexagonal 6-Stat Radar Chart: Bright Solid = Peak Potential, Subtle Gray = Current Age Stat! */
function renderRadarSvg(card: PersonCard): string {
  const keys: StatKey[] = ['leadership', 'might', 'intellect', 'craft', 'commerce', 'vitality'];
  const cx = 128;
  const cy = 94;
  const maxR = 56;
  const pointAt = (i: number, frac: number) => {
    const ang = -Math.PI / 2 + (i * Math.PI * 2) / 6;
    return [cx + Math.cos(ang) * maxR * frac, cy + Math.sin(ang) * maxR * frac];
  };

  const rings = [0.33, 0.66, 1]
    .map((f) => `<polygon points="${keys.map((_, i) => pointAt(i, f).map((v) => v.toFixed(1)).join(',')).join(' ')}" fill="none" stroke="#e4dccb" stroke-width="1"/>`)
    .join('');

  const axes = keys
    .map((_, i) => {
      const [x, y] = pointAt(i, 1);
      return `<line x1="${cx}" y1="${cy}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}" stroke="#ebe4d6" stroke-width="1"/>`;
    })
    .join('');

  const peakPts = keys.map((k, i) => pointAt(i, Math.min(1.06, Math.max(0.12, card.peakStats[k] / 100))).map((v) => v.toFixed(1)).join(',')).join(' ');
  const curPts = keys.map((k, i) => pointAt(i, Math.min(1.06, Math.max(0.1, card.stats[k] / 100))).map((v) => v.toFixed(1)).join(',')).join(' ');

  const fillCol =
    card.rarity === 'SS'
      ? 'rgba(217, 119, 6, 0.34)'
      : card.rarity === 'S'
      ? 'rgba(124, 58, 237, 0.30)'
      : card.rarity === 'A'
      ? 'rgba(8, 145, 178, 0.32)'
      : 'rgba(37, 99, 235, 0.24)';
  const strokeCol =
    card.rarity === 'SS' ? '#d97706' : card.rarity === 'S' ? '#7c3aed' : card.rarity === 'A' ? '#0891b2' : '#2563eb';

  const curDots = keys
    .map((k, i) => {
      const [px, py] = pointAt(i, Math.min(1.06, Math.max(0.1, card.stats[k] / 100)));
      return `<circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="2.2" fill="#94a3b8" fill-opacity="0.72"/>`;
    })
    .join('');

  const labels = keys
    .map((k, i) => {
      const [x, y] = pointAt(i, 1.32);
      const peakVal = card.peakStats[k];
      const curVal = card.stats[k];
      const anchor = i === 1 || i === 2 ? 'start' : i === 4 || i === 5 ? 'end' : 'middle';
      const dx = i === 1 || i === 2 ? -10 : i === 4 || i === 5 ? 10 : 0;
      const curGray = curVal < peakVal ? `<tspan fill="#64748b" fill-opacity="0.52" font-size="8.2" font-weight="700">/${curVal}</tspan>` : '';
      return `<text x="${(x + dx).toFixed(1)}" y="${(y + 3).toFixed(1)}" text-anchor="${anchor}" font-size="9.5" font-weight="800" fill="${peakVal >= 85 ? '#b45309' : '#1e293b'}">${t(STAT_META[k].short)} ${peakVal}${curGray}</text>`;
    })
    .join('');

  return `
    <svg width="256" height="186" viewBox="0 0 256 186">
      ${rings}${axes}
      <polygon points="${peakPts}" fill="${fillCol}" stroke="${strokeCol}" stroke-width="2"/>
      <polygon points="${curPts}" fill="rgba(148,163,184,0.28)" stroke="#94a3b8" stroke-dasharray="3,2.5" stroke-width="1.4"/>
      ${curDots}
      ${labels}
    </svg>
  `;
}

/** SVG Life Peak Curve (PEAK label cleanly above shaded band, zero overlap with lifespan) */
function renderAgeCurveSvg(card: PersonCard): string {
  const w = 290;
  const h = 76;
  const padL = 18;
  const padR = 18;
  const plotW = w - padL - padR;
  const maxAge = Math.max(12, card.lifespan);
  const xFor = (age: number) => padL + (Math.min(maxAge, Math.max(0, age)) / maxAge) * plotW;
  const yFor = (mul: number) => 58 - (mul - 0.3) * 52;

  const samples: string[] = [];
  for (let a = 0; a <= maxAge; a += Math.max(1, Math.floor(maxAge / 28))) {
    const m = getAgeMultiplier({ ...card, currentAge: a, isAscendedSpirit: false });
    samples.push(`${xFor(a).toFixed(1)},${yFor(m).toFixed(1)}`);
  }
  const mEnd = getAgeMultiplier({ ...card, currentAge: maxAge, isAscendedSpirit: false });
  samples.push(`${xFor(maxAge).toFixed(1)},${yFor(mEnd).toFixed(1)}`);

  const pX0 = xFor(card.peakStart);
  const pX1 = xFor(card.peakEnd);
  const peakCenter = Math.max(padL + 42, Math.min(w - padR - 42, (pX0 + pX1) / 2));
  const curX = xFor(card.currentAge);
  const curY = yFor(getAgeMultiplier(card));

  return `
    <svg width="100%" height="${h}" viewBox="0 0 ${w} ${h}">
      <text x="${peakCenter.toFixed(1)}" y="11" text-anchor="middle" font-size="8.5" fill="#b45309" font-weight="800">${ui('card.peak_curve_label', { start: card.peakStart, end: card.peakEnd })}</text>
      <rect x="${pX0.toFixed(1)}" y="16" width="${Math.max(4, pX1 - pX0).toFixed(1)}" height="42" fill="rgba(245,158,11,0.18)" rx="4"/>
      <line x1="${padL}" y1="58" x2="${w - padR}" y2="58" stroke="#cbd5e1" stroke-width="1"/>
      <polyline points="${samples.join(' ')}" fill="none" stroke="#d97706" stroke-width="2.3" stroke-linecap="round"/>
      <circle cx="${curX.toFixed(1)}" cy="${curY.toFixed(1)}" r="4.5" fill="#dc2626" stroke="#ffffff" stroke-width="1.5"/>
      <text x="${padL}" y="70" font-size="8.5" fill="#64748b" font-weight="700">0y</text>
      <text x="${w - padR}" y="70" text-anchor="end" font-size="8.5" fill="#64748b" font-weight="700">${card.lifespan}y</text>
    </svg>
  `;
}

function spawnPixelBurst(x: number, y: number, color: string, floatText?: string, count = 12): void {
  const host = document.getElementById('app')!;
  for (let i = 0; i < count; i++) {
    const p = document.createElement('div');
    p.className = 'px-particle';
    p.style.left = `${x}px`;
    p.style.top = `${y}px`;
    p.style.background = i % 2 === 0 ? color : '#fef08a';
    const ang = (Math.PI * 2 * i) / count + Math.random() * 0.35;
    const dist = 26 + Math.random() * 44;
    p.style.setProperty('--tx', `${Math.round(Math.cos(ang) * dist)}px`);
    p.style.setProperty('--ty', `${Math.round(Math.sin(ang) * dist)}px`);
    host.appendChild(p);
    setTimeout(() => p.remove(), 700);
  }
  if (floatText) {
    const f = document.createElement('div');
    f.className = 'float-pop';
    f.style.left = `${x}px`;
    f.style.top = `${y - 8}px`;
    f.textContent = floatText;
    host.appendChild(f);
    setTimeout(() => f.remove(), 920);
  }
}

function triggerNewPullVfx(rarity: 'S' | 'SS', cardName: string, originX: number, originY: number): void {
  sfx.playRareReveal(rarity);
  const host = document.getElementById('app')!;
  const flash = document.createElement('div');
  flash.className = `new-pull-flash ${rarity}`;
  flash.innerHTML = `<div class="new-pull-banner">✦ NEW ${rarity} · ${cardName} ✦</div>`;
  host.appendChild(flash);
  setTimeout(() => flash.remove(), 1100);
  spawnPixelBurst(originX, originY, rarity === 'SS' ? '#fbbf24' : '#c084fc', `✦ NEW ${rarity} ✦`, rarity === 'SS' ? 30 : 22);
}

function showPowerSurge(delta: number, customText?: string): void {
  if (delta <= 0 && !customText) return;
  const host = document.getElementById('app')!;
  const el = document.createElement('div');
  el.className = 'power-surge-pop';
  el.textContent = customText ?? ui('fx.power_surge', { delta: fmtCompact(delta) });
  host.appendChild(el);
  setTimeout(() => el.remove(), 1550);
}

function focusSettlementOnMap(id: SettlementId, label: BiText): void {
  const a = DIORAMA_ANCHORS.find((item) => item.id === id) ?? DIORAMA_ANCHORS[0];
  const bounds = getPanBounds(mapZoom);
  panX = Math.max(-bounds.maxPanX, Math.min(bounds.maxPanX, (0.5 - a.nx) * bounds.maxPanX * 1.9));
  panY = Math.max(-bounds.maxPanY, Math.min(bounds.maxPanY, (0.5 - a.ny) * bounds.maxPanY * 1.9));
  lastBubbleLayerSig = '';
  activeTab = 'realm';
  packModalOpen = false;
  engine.focusConstructionFx(id, label);
  renderApp();
  const pos = getDioramaSettlementPos(id, panX, panY, mapZoom);
  const mapEl = document.getElementById('map-stage');
  if (mapEl) {
    const sx = (pos.x / DIORAMA_W) * mapEl.clientWidth;
    const sy = (pos.y / DIORAMA_H) * mapEl.clientHeight;
    spawnPixelBurst(sx, sy, '#fde047', `✦ ${t(label)}`, 28);
  }
}

function triggerAd(placement: AdPlacement, onReward: () => void, onUnavailable?: () => void): void {
  showRewardedAd(
    placement,
    onReward,
    (pl, done) => {
      mockAdState = { placement: pl, secs: 2, done };
      renderApp();
      const timer = window.setInterval(() => {
        if (!mockAdState) {
          clearInterval(timer);
          return;
        }
        mockAdState.secs -= 1;
        if (mockAdState.secs <= 0) {
          clearInterval(timer);
          const cb = mockAdState.done;
          mockAdState = null;
          cb();
        } else {
          renderApp();
        }
      }, 600);
    },
    (status) => {
      if (status === 'error') {
        onUnavailable?.();
      }
    }
  );
}

/**
 * REDESIGNED Collectible Trading Card:
 * - Edge-to-edge 100% stable 2D Full-Body Character Art
 * - Embedded 6-Stat Hexagonal Radar Chart + Top 3 Highlighted Stats right on the card!
 */
function renderTcgCardHtml(
  card: PersonCard,
  extraFootHtml = '',
  compact = false,
  justRevealed = false
): string {
  const phase = getLifePhase(card);
  const tagText = card.isAscendedSpirit
    ? `SS ${ui('card.spirit')}`
    : card.isDuplicateShard
    ? `${card.rarity} ${ui('card.shard')}`
    : `${card.rarity}${card.kind === 'hero' ? ` Lv.${card.level}` : ''}`;

  const ageBadge = card.isDuplicateShard
    ? `<span class="tcg-age-pill shard">${ui('card.shard_plus')}</span>`
    : card.isAscendedSpirit
    ? `<span class="tcg-age-pill peak">${ui('card.eternal')}</span>`
    : phase === 'peak'
    ? `<span class="tcg-age-pill peak">${ui('card.peak_age', { age: card.currentAge })}</span>`
    : `<span class="tcg-age-pill">${card.currentAge}/${card.lifespan}y</span>`;

  const statKeys: StatKey[] = ['leadership', 'might', 'intellect', 'craft', 'commerce', 'vitality'];
  const top3 = [...statKeys].sort((a, b) => card.peakStats[b] - card.peakStats[a]).slice(0, 3);

  return `
    <div class="tcg-card ${card.rarity} ${compact ? 'pack-sm' : ''} ${justRevealed ? 'just-revealed' : ''}" data-detail="${card.uid}">
      <div class="tcg-hero-stage">
        <img src="${getHeadshotPortraitUrl(card)}" alt="${card.name.en}" />
        <div class="tcg-hero-overlay-top">
          <span class="rarity-tag ${card.rarity}">${tagText}</span>
          ${ageBadge}
        </div>
        <div class="tcg-hero-overlay-bot">
          <div class="tcg-name">${t(card.name)}</div>
          <div class="tcg-sub">${card.isDuplicateShard ? ui('card.dup_sub') : t(card.title)}</div>
        </div>
      </div>
      <div class="tcg-card-foot">
        <div class="tcg-radar-row">
          ${renderMiniRadarSvg(card)}
          <div class="tcg-top-stats">
            ${top3
              .map((k, idx) => {
                const pk = card.peakStats[k];
                const cur = card.stats[k];
                const curSpan = cur < pk ? `<span class="stat-cur-dim">/${cur}</span>` : '';
                return `<div class="tcg-stat ${idx === 0 ? 'hi' : ''}">${t(STAT_META[k].short)} ${pk}${curSpan}</div>`;
              })
              .join('')}
          </div>
        </div>
        <div class="tcg-trait-strip">${t(card.trait.name)}</div>
        ${extraFootHtml}
      </div>
    </div>
  `;
}

const appRoot = document.getElementById('app')!;
let sandboxCanvas: HTMLCanvasElement | null = null;
let sandboxCtx: CanvasRenderingContext2D | null = null;

function ensureShell(): void {
  if (document.getElementById('sandbox-canvas')) return;
  appRoot.innerHTML = `
    <div class="fullscreen-map" id="map-stage">
      <canvas id="sandbox-canvas" width="${DIORAMA_W}" height="${DIORAMA_H}"></canvas>
      <div class="bubble-layer" id="bubble-layer"></div>
    </div>
    <div class="hud-overlay" id="hud"></div>
    <div id="fx-layer"></div>
    <div class="city-home-dock" id="city-dock"></div>
    <div class="overlay-sheet" id="sheet" style="display:none">
      <div class="body" id="body"></div>
    </div>
    <nav class="nav-5" id="nav"></nav>
    <div id="pack-modal-root"></div>
    <div id="modal-root"></div>
    <div id="tutorial-root"></div>
    <div id="title-root"></div>
    <div class="tt-capsule-guide" id="tt-capsule-guide" aria-hidden="true">
      <span>•••</span>
      <span class="cap-sep"></span>
      <span>✕</span>
      <span class="cap-tag">TT SAFE AREA</span>
    </div>
  `;

  sandboxCanvas = document.getElementById('sandbox-canvas') as HTMLCanvasElement;
  sandboxCtx = sandboxCanvas.getContext('2d')!;

  const mapEl = document.getElementById('map-stage')!;
  mapEl.addEventListener('pointerdown', (e) => {
    if ((e.target as HTMLElement).closest('.map-bubble, .city-pin')) return;
    dragging = true;
    dragMoved = false;
    dragStartX = e.clientX;
    dragStartY = e.clientY;
  });
  window.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    const dx = e.clientX - dragStartX;
    const dy = e.clientY - dragStartY;
    if (Math.abs(dx) > 4 || Math.abs(dy) > 4) dragMoved = true;
    dragStartX = e.clientX;
    dragStartY = e.clientY;
    const bounds = getPanBounds(mapZoom);
    panX = Math.max(-bounds.maxPanX, Math.min(bounds.maxPanX, panX + dx * 0.9));
    panY = Math.max(-bounds.maxPanY, Math.min(bounds.maxPanY, panY + dy * 0.9));
    renderMapBubbles();
  });
  window.addEventListener('pointerup', (e) => {
    if (!dragging) return;
    dragging = false;
    if (!dragMoved && isWorldTimeFlowing()) {
      const rect = mapEl.getBoundingClientRect();
      const bonus = Math.round(8 * AGES[engine.state.ageIndex].popMultiplier);
      engine.state.gold += bonus;
      sfx.playCoin();
      spawnPixelBurst(e.clientX - rect.left, e.clientY - rect.top, '#fbbf24', `+${bonus}G`, 10);
      renderHudAndNav();
    }
  });
  mapEl.addEventListener(
    'wheel',
    (e) => {
      if (!isWorldTimeFlowing()) return;
      e.preventDefault();
      mapZoom = Math.max(0.74, Math.min(1.16, mapZoom - e.deltaY * 0.0008));
      const bounds = getPanBounds(mapZoom);
      panX = Math.max(-bounds.maxPanX, Math.min(bounds.maxPanX, panX));
      panY = Math.max(-bounds.maxPanY, Math.min(bounds.maxPanY, panY));
      renderMapBubbles();
    },
    { passive: false }
  );
}

function renderMapBubbles(): void {
  const layer = document.getElementById('bubble-layer');
  if (!layer) return;
  if (activeTab !== 'realm' || packModalOpen) {
    if (lastBubbleLayerSig !== 'HIDDEN') {
      lastBubbleLayerSig = 'HIDDEN';
      layer.innerHTML = '';
    }
    return;
  }

  const s = engine.state;
  // Build deterministic signature so 1-second resource ticks NEVER wipe DOM & snap CSS bounce animation!
  const sig = [
    s.lang,
    Math.round(panX * 2),
    Math.round(panY * 2),
    Math.round(mapZoom * 100),
    Object.entries(s.settlementLevels).map(([k, v]) => `${k}:${v}:${s.settlementUpgrades[k as SettlementId] ?? 1}`).join(','),
    s.builtWonderIds.join(','),
    s.bubbles.map((b) => `${b.id}:${b.amount}`).join(','),
    s.activeCrisis ? s.activeCrisis.id : 'none',
  ].join('|');

  if (sig === lastBubbleLayerSig) return;
  lastBubbleLayerSig = sig;

  const items: string[] = [];

  for (const a of DIORAMA_ANCHORS) {
    if (s.settlementLevels[a.id] <= 0) continue;
    const pos = getDioramaSettlementPos(a.id, panX, panY, mapZoom);
    const leftPct = (pos.x / DIORAMA_W) * 100;
    const topPct = ((pos.y + 46) / DIORAMA_H) * 100;
    const hasWonder = WONDERS.some((w) => w.settlement === a.id && s.builtWonderIds.includes(w.id));
    const upLv = s.settlementUpgrades[a.id] ?? 1;
    items.push(
      `<button class="city-pin" data-settlement="${a.id}" style="left:${leftPct.toFixed(1)}%;top:${topPct.toFixed(1)}%;">${hasWonder ? '★ ' : ''}${t(SETTLEMENT_META[a.id].name)} Lv.${upLv}</button>`
    );
  }

  for (const b of s.bubbles) {
    if (s.settlementLevels[b.settlement] <= 0) continue;
    const pos = getDioramaSettlementPos(b.settlement, panX, panY, mapZoom);
    const leftPct = (pos.x / DIORAMA_W) * 100;
    const topPct = ((pos.y - 46) / DIORAMA_H) * 100;
    const label = b.kind === 'gold' ? `+${fmtCompact(b.amount)}G` : b.kind === 'science' ? `+${fmtCompact(b.amount)} SCI` : `+${fmtCompact(b.amount)} POP`;
    items.push(
      `<button class="map-bubble ${b.kind}" data-bub="${b.id}" style="left:${leftPct.toFixed(1)}%;top:${topPct.toFixed(1)}%;">${label}</button>`
    );
  }

  if (s.activeCrisis) {
    const targetSt = s.settlementLevels[s.activeCrisis.settlement] > 0 ? s.activeCrisis.settlement : 'capital';
    const pos = getDioramaSettlementPos(targetSt, panX, panY, mapZoom);
    const leftPct = (pos.x / DIORAMA_W) * 100;
    const topPct = ((pos.y - 78) / DIORAMA_H) * 100;
    const isGood = s.activeCrisis.type === 'opportunity' || s.activeCrisis.type === 'discovery' || s.activeCrisis.type === 'festival';
    items.push(
      `<button class="map-bubble ${isGood ? 'opportunity' : 'crisis'}" id="btn-map-crisis" style="left:${leftPct.toFixed(1)}%;top:${topPct.toFixed(1)}%;">${isGood ? '✦' : '!'} ${t(s.activeCrisis.title)}</button>`
    );
  }

  layer.innerHTML = items.join('');
  layer.querySelectorAll<HTMLButtonElement>('[data-settlement]').forEach((btn) => {
    btn.onclick = (e) => {
      e.stopPropagation();
      sfx.playClick();
      settlementModalId = btn.dataset.settlement as SettlementId;
      renderModal();
      renderHudAndNav();
    };
  });
  layer.querySelectorAll<HTMLButtonElement>('[data-bub]').forEach((btn) => {
    btn.onclick = (e) => {
      e.stopPropagation();
      const rect = document.getElementById('app')!.getBoundingClientRect();
      const res = engine.collectBubble(btn.dataset.bub!);
      if (res) {
        sfx.playCoin();
        const col = res.kind === 'gold' ? '#fbbf24' : res.kind === 'science' ? '#3b82f6' : '#22c55e';
        const txt = res.kind === 'gold' ? `+${res.amount}G` : res.kind === 'science' ? `+${res.amount} SCI` : `+${res.amount} POP`;
        spawnPixelBurst(e.clientX - rect.left, e.clientY - rect.top, col, txt, 12);
      }
    };
  });
  const crisisBtn = document.getElementById('btn-map-crisis');
  if (crisisBtn) {
    crisisBtn.onclick = (e) => {
      e.stopPropagation();
      sfx.playClick();
      crisisModalOpen = true;
      renderModal();
      renderHudAndNav();
    };
  }
}

function renderFxBanner(): void {
  const host = document.getElementById('fx-layer');
  if (!host) return;
  const fx = engine.state.fxBanner;
  if (!fx) {
    if (renderedFxId !== 0) {
      renderedFxId = 0;
      host.innerHTML = '';
    }
    return;
  }
  if (fx.id === renderedFxId) return;

  renderedFxId = fx.id;
  if (fx.type === 'era_up' || fx.type === 'golden_age') sfx.playEraUp();
  else if (fx.type === 'tech_unlock' || fx.type === 'wonder') sfx.playBuild();
  else if (fx.type === 'star_up' || fx.type === 'ascend') sfx.playTrainUp();
  else if (fx.type === 'crisis_win') sfx.playQuestClaim();
  const col = fx.type === 'tech_unlock' || fx.type === 'eureka' ? '#38bdf8' : fx.type === 'crisis_fail' ? '#ef4444' : '#fbbf24';
  spawnPixelBurst(198, 175, col, undefined, 20);
  setTimeout(() => {
    if (engine.state.fxBanner?.id === fx.id) engine.clearFxBanner();
  }, 3600);

  host.innerHTML = `
    <div class="fx-toast">
      <div>
        <div style="font-size:12px;font-weight:900;color:#fef08a;">✦ ${t(fx.title)}</div>
        <div style="font-size:10.5px;color:#e2e8f0;margin-top:2px;">${t(fx.subtitle)}</div>
      </div>
      <button class="sheet-close" id="btn-fx-close">✕</button>
    </div>
  `;
  document.getElementById('btn-fx-close')!.onclick = () => engine.clearFxBanner();
}

function renderHudAndNav(): void {
  const s = engine.state;
  const age = AGES[s.ageIndex];
  const rates = engine.getRates();
  const pwr = engine.getArmyPower();
  const cityCount = Object.values(s.settlementLevels).filter((v) => v > 0).length;
  const paused = !isWorldTimeFlowing();

  const hud = document.getElementById('hud')!;
  const curSeason = getCurrentSeason();
  const seasonIcon = SEASON_ICONS[curSeason];
  const seasonShort = ui(`season.${curSeason}`);
  const showTtRail = activeTab === 'realm' && !packModalOpen;
  const sideClaimed = isSidebarClaimedToday();
  const sideReady = !sideClaimed && hasReturnedFromSidebar();
  const day2Ready = !userSettings.day2Claimed && isDay2Unlocked();

  const ttRailHtml = showTtRail
    ? `<div class="tt-rewards-rail">
         <button class="tt-reward-pill ${userSettings.desktopClaimed ? 'claimed' : 'ready'}" id="pill-tt-desktop">
           ${userSettings.desktopClaimed ? '' : '<span class="tt-reward-dot"></span>'}
           <span>${userSettings.desktopClaimed ? ui('tt.desktop_done') : ui('tt.desktop_pill', { packs: 2 })}</span>
         </button>
         <button class="tt-reward-pill ${sideClaimed ? 'claimed' : sideReady ? 'ready' : ''}" id="pill-tt-sidebar">
           ${sideReady ? '<span class="tt-reward-dot"></span>' : ''}
           <span>${sideClaimed ? ui('tt.sidebar_done') : sideReady ? ui('tt.sidebar_ready') : ui('tt.sidebar_pill', { packs: 2 })}</span>
         </button>
         <button class="tt-reward-pill ${userSettings.day2Claimed ? 'claimed' : day2Ready ? 'ready' : ''}" id="pill-tt-day2">
           ${day2Ready ? '<span class="tt-reward-dot"></span>' : ''}
           <span>${userSettings.day2Claimed ? ui('tt.day2_done') : day2Ready ? ui('tt.day2_ready') : ui('tt.day2_pill')}</span>
         </button>
       </div>`
    : '';

  hud.innerHTML = `
    <div class="hud-row">
      <div class="era-chip">
        <span class="era-dot ${paused ? 'paused' : ''}"></span>
        <span>${t(age.name)}</span>
        <span class="era-meta">· ${ui('hud.city_year', { cities: cityCount, year: s.year })}</span>
        <span class="era-meta">· ${seasonIcon}${seasonShort}</span>
        ${paused ? `<span class="pause-pill">⏸</span>` : ''}
      </div>
      <div class="hud-actions">
        <button class="pill-ctrl" id="btn-open-settings" title="${ui('hud.settings_title')}">⚙ ${ui('hud.settings_short')}</button>
      </div>
    </div>
    <div class="res-strip">
      <div class="res-pill pop"><span class="rk">${ui('hud.pop')}</span><span class="rv">${fmtCompact(s.population)}</span></div>
      <div class="res-pill gold"><span class="rk">${ui('hud.gold')} +${fmtCompact(rates.goldPerSec)}</span><span class="rv">${fmtCompact(s.gold)}</span></div>
      <div class="res-pill sci"><span class="rk">${ui('hud.sci')} +${fmtCompact(rates.sciPerSec)}</span><span class="rv">${fmtCompact(s.science)}</span></div>
      <div class="res-pill pwr"><span class="rk">${ui('hud.army')}</span><span class="rv">${fmtCompact(pwr)}</span></div>
    </div>
    ${ttRailHtml}
  `;
  document.getElementById('btn-open-settings')!.onclick = () => {
    sfx.playClick();
    confirmResetArmed = false;
    saveFeedbackMsg = '';
    settingsModalOpen = true;
    renderModal();
    renderHudAndNav();
  };
  const deskPill = document.getElementById('pill-tt-desktop');
  if (deskPill) {
    deskPill.onclick = () => {
      sfx.playClick();
      ttModalNotice = '';
      ttModalKind = 'desktop';
      renderModal();
      renderHudAndNav();
    };
  }
  const sidePill = document.getElementById('pill-tt-sidebar');
  if (sidePill) {
    sidePill.onclick = () => {
      sfx.playClick();
      ttModalNotice = '';
      ttModalKind = 'sidebar';
      renderModal();
      renderHudAndNav();
    };
  }
  const day2Pill = document.getElementById('pill-tt-day2');
  if (day2Pill) {
    day2Pill.onclick = () => {
      sfx.playClick();
      ttModalNotice = '';
      ttModalKind = 'day2';
      renderModal();
      renderHudAndNav();
    };
  }

  const dock = document.getElementById('city-dock')!;
  if (activeTab === 'realm' && !packModalOpen) {
    dock.style.display = 'flex';
    const isGolden = s.goldenAgeSec > 0;
    const eraScoreTxt = isGolden
      ? ui('dock.golden_age', { sec: Math.ceil(s.goldenAgeSec) })
      : ui('dock.era_score', { score: s.eraScore, target: s.eraScoreTarget });

    const q = engine.getCurrentQuest();
    const qHtml = q
      ? (() => {
          const prog = engine.getQuestProgress(q);
          return `
            <div class="quest-strip ${prog.done ? 'ready' : ''}">
              <div style="min-width:0;flex:1;display:flex;align-items:center;gap:5px;">
                <span style="font-size:10px;font-weight:900;color:${prog.done ? '#86efac' : '#fde68a'};white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">
                  ${prog.done ? '✓' : '▸'} ${t(q.title)}
                </span>
                <span style="font-size:9.5px;color:#94a3b8;font-weight:800;white-space:nowrap;">${Math.min(prog.current, prog.target)}/${prog.target}</span>
              </div>
              ${
                prog.done
                  ? `<button class="quest-claim-btn" id="btn-claim-quest">${ui('dock.claim_quest', { packs: q.rewardPacks })}</button>`
                  : `<button class="dock-pill" id="btn-quest-go" style="padding:3px 8px;font-size:9.5px;">${ui('dock.quest_go')}</button>`
              }
            </div>`;
        })()
      : '';

    dock.innerHTML = `
      ${qHtml}
      <div class="map-quick-bar">
        <button class="dock-pill ${isGolden ? 'golden-pill' : ''}" id="dock-tech-jump">${eraScoreTxt}</button>
        <button class="dock-pill gold" id="dock-policy-btn">${ui('dock.policy_btn')}</button>
      </div>
    `;
    const claimBtn = document.getElementById('btn-claim-quest');
    if (claimBtn) {
      claimBtn.onclick = () => {
        const res = engine.claimCurrentQuest();
        if (res) {
          sfx.playQuestClaim();
          spawnPixelBurst(198, 560, '#4ade80', ui('dock.quest_reward_pop', { packs: res.rewardPacks, gold: res.rewardGold }), 22);
        }
      };
    }
    const goBtn = document.getElementById('btn-quest-go');
    if (goBtn && q) {
      goBtn.onclick = () => {
        sfx.playClick();
        if (q.checkType === 'packs' || q.checkType === 'codex') {
          packModalOpen = true;
        } else if (q.checkType === 'train') {
          activeTab = 'council';
        } else if (q.checkType === 'city_up' || q.checkType === 'wonder') {
          settlementModalId = 'capital';
        } else if (q.checkType === 'battle') {
          activeTab = 'war';
        } else {
          activeTab = 'tech';
        }
        renderApp();
      };
    }
    document.getElementById('dock-tech-jump')!.onclick = () => {
      sfx.playTabSwitch();
      activeTab = 'tech';
      renderApp();
    };
    document.getElementById('dock-policy-btn')!.onclick = () => {
      sfx.playClick();
      policyModalOpen = true;
      renderModal();
      renderHudAndNav();
    };
  } else {
    dock.style.display = 'none';
  }

  const nav = document.getElementById('nav')!;
  const tabs: { id: MainTab; labelKey: string; badge?: string; center?: boolean }[] = [
    { id: 'realm', labelKey: 'nav.realm', badge: s.activeCrisis ? '!' : undefined },
    { id: 'council', labelKey: 'nav.council' },
    { id: 'packs', labelKey: 'nav.packs', badge: s.packsAvailable > 0 ? String(s.packsAvailable) : undefined, center: true },
    { id: 'tech', labelKey: 'nav.tech', badge: s.eurekaTechIds.some((id) => !s.unlockedTechIds.includes(id)) ? '✦' : undefined },
    { id: 'war', labelKey: 'nav.war', badge: s.warOrders > 0 ? `${s.warOrders}` : undefined },
  ];
  nav.innerHTML = tabs
    .map(
      (tb) => `
      <button class="nav-btn ${tb.center ? 'center-cta' : ''} ${(tb.id === 'packs' ? packModalOpen : !packModalOpen && activeTab === tb.id) ? 'active' : ''}" data-tab="${tb.id}">
        ${NAV_ICONS[tb.id]}
        <span>${ui(tb.labelKey)}</span>
        ${tb.badge ? `<span class="nav-badge">${tb.badge}</span>` : ''}
      </button>`
    )
    .join('');

  nav.querySelectorAll<HTMLButtonElement>('.nav-btn').forEach((btn) => {
    btn.onclick = () => {
      sfx.playTabSwitch();
      const target = btn.dataset.tab as MainTab;
      if (target === 'packs') {
        packModalOpen = true;
      } else {
        packModalOpen = false;
        activeTab = target;
      }
      renderApp();
    };
  });

  const devLbl = document.getElementById('dev-age-label');
  if (devLbl) devLbl.textContent = `${age.index + 1}/5 ${age.gridLabel}`;
}

function wireDetailClicks(container: HTMLElement): void {
  container.querySelectorAll<HTMLElement>('[data-detail]').forEach((el) => {
    el.onclick = (e) => {
      if ((e.target as HTMLElement).closest('button')) return;
      detailCardUid = el.dataset.detail!;
      renderModal();
      renderHudAndNav();
    };
  });
}

function startPackOpenSequence(multiCount = 1): void {
  if (engine.state.packsAvailable <= 0 || packAnimStage !== 'idle') return;
  const prevPower = engine.getArmyPower();
  sfx.playPackTear();
  packAnimStage = 'tearing';
  renderPackModal();
  setTimeout(() => {
    const cards = multiCount > 1 ? engine.openMultiPack(multiCount) : engine.openPack();
    if (!cards) {
      packAnimStage = 'idle';
      renderPackModal();
      return;
    }
    const rank: Record<string, number> = { C: 1, B: 2, A: 3, S: 4, SS: 5 };
    const topCard = [...cards].sort((a, b) => rank[b.rarity] - rank[a.rarity])[0];
    packBurstRarity = engine.state.lastPackJackpot ? 'SS' : topCard.rarity;
    packAnimStage = 'burst';
    renderPackModal();
    if (engine.state.lastPackJackpot) sfx.playJackpot();
    const burstCol =
      packBurstRarity === 'SS'
        ? '#fde047'
        : packBurstRarity === 'S'
        ? '#c084fc'
        : packBurstRarity === 'A'
        ? '#22d3ee'
        : '#bae6fd';
    spawnPixelBurst(198, 360, burstCol, engine.state.lastPackJackpot ? ui('pack.jackpot') : undefined, engine.state.lastPackJackpot ? 34 : 24);
    const delta = engine.getArmyPower() - prevPower;
    if (delta > 0) setTimeout(() => showPowerSurge(delta), 350);
    setTimeout(() => {
      packAnimStage = 'idle';
      shouldAnimateDeal = true;
      renderPackModal();
      shouldAnimateDeal = false;
      for (let i = 0; i < 5; i++) {
        setTimeout(() => sfx.playCardDeal(i), i * 110);
      }
    }, 300);
  }, 420);
}

function renderPackModal(): void {
  const host = document.getElementById('pack-modal-root')!;
  if (!packModalOpen) {
    host.innerHTML = '';
    return;
  }
  const s = engine.state;

  // Stage 1 & 2: Full-modal Pack-Tear -> Rarity Light Burst Animation!
  if (packAnimStage === 'tearing' || packAnimStage === 'burst') {
    host.innerHTML = `
      <div class="pack-modal-mask">
        <div class="pack-modal-head">
          <div class="pack-modal-title">
            <span>✦ ${ui('pack.opening')}</span>
            <span class="pause-pill">⏸ ${ui('pack.paused')}</span>
          </div>
        </div>
        <div class="pack-anim-stage">
          ${
            packAnimStage === 'tearing'
              ? `<div class="pack-tear-wrap">
                   <div class="pack-tear-top"></div>
                   <div class="pack-tear-body">
                     <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="#fffbeb" stroke-width="2">
                       <path d="M3 10l4 3 5-7 5 7 4-3-2 9H5l-2-9z"/>
                     </svg>
                     <div style="font-size:11px;font-weight:900;letter-spacing:1.2px;margin-top:6px;">${ui('pack.foil_label')}</div>
                   </div>
                   <div class="pack-slit-beam"></div>
                 </div>`
              : `<div class="pack-burst-orb ${packBurstRarity}"></div>`
          }
        </div>
      </div>
    `;
    return;
  }

  if (s.lastPull) {
    const hasUnflipped = s.lastPullFlipped.some((v) => !v);
    const animateNow = shouldAnimateDeal;
    const multiSum = s.lastMultiPullSummary;
    const multiBtnCount = Math.min(5, s.packsAvailable);
    host.innerHTML = `
      <div class="pack-modal-mask">
        <div class="pack-modal-head">
          <div class="pack-modal-title">
            <span class="pause-pill">${ui('pack.sanctum_lv', { level: s.sanctumLevel })}</span>
            ${multiSum ? `<span style="font-size:11px;color:#fde68a;">${ui('pack.multi_badge', { packs: multiSum.packs, cards: multiSum.totalCards })}</span>` : ''}
          </div>
          <button class="sheet-close" id="btn-pack-close">✕</button>
        </div>
        ${
          s.lastPackJackpot || multiSum
            ? `<div class="${s.lastPackJackpot ? 'jackpot-ribbon' : 'multi-summary-bar'}">
                 ${s.lastPackJackpot ? ui('pack.jackpot_short') : ''}${s.lastPackJackpot && multiSum ? ' · ' : ''}${
                   multiSum
                     ? ui('pack.multi_settled', {
                         count: multiSum.totalCards - 5,
                         pop: fmtCompact(multiSum.popGain),
                         soldiers: fmtCompact(multiSum.soldierGain),
                         gold: fmtCompact(multiSum.goldGain),
                       })
                     : ui('pack.jackpot_sub')
                 }
               </div>`
            : ''
        }
        <div class="pack-grid-5">
          ${s.lastPull
            .map((c, idx) => {
              const wrapCls = animateNow ? 'pack-slot-wrap deal-in' : 'pack-slot-wrap';
              const wrapStyle = animateNow ? `style="--deal-delay:${idx * 110}ms;"` : '';
              if (!s.lastPullFlipped[idx]) {
                return `
                  <div class="${wrapCls}" ${wrapStyle}>
                    <div class="tcg-mystery ${c.rarity}" data-flip="${idx}">
                      <span class="rarity-tag ${c.rarity}">NEW ${c.rarity}</span>
                      <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                        <path d="M12 2l2.9 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l7.1-1.01L12 2z"/>
                      </svg>
                      <div style="font-size:11px;font-weight:900;">${c.rarity === 'SS' ? ui('pack.new_ss_tap') : ui('pack.new_s_tap')}</div>
                      <div style="font-size:8.5px;opacity:0.85;">${ui('pack.born_age0')}</div>
                    </div>
                  </div>`;
              }
              return `<div class="${wrapCls}" ${wrapStyle}>${renderTcgCardHtml(c, '', true, idx === justRevealedIdx)}</div>`;
            })
            .join('')}
        </div>
        <div class="pack-footer-actions">
          ${
            hasUnflipped
              ? `<button class="btn-primary" id="btn-flip-all">${ui('pack.reveal_all')}</button>`
              : `<div class="pack-btn-row-3">
                   <button class="btn-ghost" id="btn-settle-close">${ui('pack.close')}</button>
                   <button class="btn-primary btn-green" id="btn-settle-again" ${s.packsAvailable <= 0 ? 'disabled' : ''}>
                     ${s.packsAvailable > 0 ? ui('pack.again_1') : ui('pack.empty')}
                   </button>
                   <button class="btn-primary btn-jackpot" id="btn-settle-multi" ${s.packsAvailable < 2 ? 'disabled' : ''}>
                     ${s.packsAvailable >= 2 ? ui('pack.multi_rip', { count: multiBtnCount }) : ui('pack.need_2')}
                   </button>
                 </div>`
          }
        </div>
      </div>
    `;

    justRevealedIdx = -1;

    const settleAndPop = () => {
      const before = engine.getArmyPower();
      engine.settleLastPull();
      const diff = engine.getArmyPower() - before;
      if (diff > 0) showPowerSurge(diff);
    };

    document.getElementById('btn-pack-close')!.onclick = () => {
      cardInspectGuideUid = null;
      settleAndPop();
      packModalOpen = false;
      renderApp();
    };

    const flipAll = document.getElementById('btn-flip-all');
    if (flipAll) {
      flipAll.onclick = () => {
        const bestNew = s.lastPull?.find((c, i) => !s.lastPullFlipped[i] && (c.rarity === 'SS' || c.rarity === 'S'));
        engine.flipAllPullCards();
        if (bestNew && (bestNew.rarity === 'SS' || bestNew.rarity === 'S')) {
          triggerNewPullVfx(bestNew.rarity, t(bestNew.name), 198, 340);
        }
      };
    }

    host.querySelectorAll<HTMLElement>('[data-flip]').forEach((el) => {
      el.onclick = (e) => {
        const idx = Number(el.dataset.flip);
        const rect = document.getElementById('app')!.getBoundingClientRect();
        const ox = e.clientX - rect.left;
        const oy = e.clientY - rect.top;
        justRevealedIdx = idx;
        const card = engine.flipPullCard(idx);
        if (card && (card.rarity === 'S' || card.rarity === 'SS')) {
          triggerNewPullVfx(card.rarity, t(card.name), ox, oy);
        }
      };
    });

    const settleClose = document.getElementById('btn-settle-close');
    if (settleClose) {
      settleClose.onclick = () => {
        cardInspectGuideUid = null;
        settleAndPop();
        packModalOpen = false;
        renderApp();
      };
    }

    const settleAgain = document.getElementById('btn-settle-again');
    if (settleAgain) {
      settleAgain.onclick = () => {
        settleAndPop();
        if (engine.state.packsAvailable > 0) {
          startPackOpenSequence(1);
        }
      };
    }

    const settleMulti = document.getElementById('btn-settle-multi');
    if (settleMulti) {
      settleMulti.onclick = () => {
        settleAndPop();
        if (engine.state.packsAvailable >= 2) {
          startPackOpenSequence(5);
        }
      };
    }

    wireDetailClicks(host);

    // Contextual First-Pull Hero Dossier Guide: once all cards in the pack are flipped & not yet taught,
    // spotlight the newly revealed SS/S legend so the player discovers the rich Historical Biography panel!
    if (!hasUnflipped && !userSettings.cardInspectTutDone && !cardInspectGuideUid && !detailCardUid) {
      const rank: Record<string, number> = { SS: 5, S: 4, A: 3, B: 2, C: 1 };
      const best = [...s.lastPull].sort((a, b) => rank[b.rarity] - rank[a.rarity])[0];
      if (best && (best.rarity === 'SS' || best.rarity === 'S' || best.rarity === 'A')) {
        if (cardInspectTimer) window.clearTimeout(cardInspectTimer);
        cardInspectTimer = window.setTimeout(() => {
          cardInspectTimer = null;
          if (packModalOpen && engine.state.lastPull && !detailCardUid && !userSettings.cardInspectTutDone) {
            cardInspectGuideUid = best.uid;
            renderTutorialOverlay();
          }
        }, 720);
      }
    }
    return;
  }

  const pityPct = Math.min(100, (s.pityCounter / 6) * 100);
  const xpNeed = engine.getSanctumXpNeeded();
  const xpPct = s.sanctumLevel >= 15 ? 100 : Math.min(100, Math.round((s.sanctumXp / xpNeed) * 100));
  const rates = engine.getSanctumHeroRates();
  const multiRipCount = Math.min(5, s.packsAvailable);
  host.innerHTML = `
    <div class="pack-modal-mask">
      <div class="pack-modal-head">
        <div class="pack-modal-title">
          <span class="pause-pill">${ui('pack.sanctum_lv', { level: s.sanctumLevel })}</span>
        </div>
        <button class="sheet-close" id="btn-pack-close">✕</button>
      </div>
      <div class="sanctum-box">
        <div style="display:flex;justify-content:space-between;align-items:center;font-size:10.5px;font-weight:800;color:#fef3c7;">
          <span>${ui('pack.sanctum_rate', { level: s.sanctumLevel, rate: Math.round(rates.heroChance * 100) })}</span>
          <span style="color:#fde047;">${s.sanctumLevel >= 15 ? 'MAX' : `${s.sanctumXp}/${xpNeed} XP`}</span>
        </div>
        <div class="pity-bar"><div class="pity-fill" style="width:${xpPct}%"></div></div>
      </div>
      <div class="pack-stage-dark">
        <div class="pack-foil-big" id="pack-tear-btn">
          <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="#fffbeb" stroke-width="2">
            <path d="M3 10l4 3 5-7 5 7 4-3-2 9H5l-2-9z"/>
          </svg>
          <div style="font-size:24px;font-weight:900;margin-top:6px;">×${s.packsAvailable}</div>
          <div style="font-size:9.5px;font-weight:800;letter-spacing:1.2px;opacity:0.92;margin-top:2px;">${ui('pack.foil_label')}</div>
        </div>
        <div style="width:100%;max-width:300px;display:flex;flex-direction:column;gap:5px;">
          <div style="font-size:11.5px;font-weight:800;color:#fef3c7;">
            ${ui('pack.roster_pity', { count: HEROIC_SPIRITS.length, pity: s.pityCounter })}
          </div>
          <div class="pity-bar"><div class="pity-fill" style="width:${pityPct}%"></div></div>
        </div>
        <div style="display:grid;grid-template-columns:1fr 1.25fr;gap:8px;width:100%;max-width:320px;">
          <button class="btn-primary" style="padding:11px 8px;" id="btn-open-pack" ${s.packsAvailable <= 0 ? 'disabled' : ''}>
            ${s.packsAvailable > 0 ? ui('pack.open_1') : ui('pack.no_packs')}
          </button>
          <button class="btn-primary btn-jackpot" style="padding:11px 8px;" id="btn-open-multi" ${s.packsAvailable < 2 ? 'disabled' : ''}>
            ${s.packsAvailable >= 2 ? ui('pack.open_multi', { count: multiRipCount, cards: multiRipCount * 5 }) : ui('pack.need_2_multi')}
          </button>
        </div>
      </div>
      <div class="pack-footer-actions">
        <button class="btn-ad dark" id="btn-ad-packs" ${s.adPackUsesLeft <= 0 ? 'disabled' : ''}>
          <span>${ui('pack.ad_supply', { left: s.adPackUsesLeft })}</span>
          <span class="ad-pill">▶ AD</span>
        </button>
        <button class="btn-ad dark" id="btn-ad-daily" ${s.dailyDoubled ? 'disabled' : ''}>
          <span>${s.dailyDoubled ? ui('pack.ad_daily_done') : ui('pack.ad_daily')}</span>
          <span class="ad-pill">2× AD</span>
        </button>
      </div>
    </div>
  `;

  document.getElementById('btn-pack-close')!.onclick = () => {
    packModalOpen = false;
    renderApp();
  };
  document.getElementById('pack-tear-btn')!.onclick = () => startPackOpenSequence(1);
  document.getElementById('btn-open-pack')!.onclick = () => startPackOpenSequence(1);
  document.getElementById('btn-open-multi')!.onclick = () => startPackOpenSequence(5);
  document.getElementById('btn-ad-packs')!.onclick = () => triggerAd('extra_packs', () => engine.rewardAdPacks());
  document.getElementById('btn-ad-daily')!.onclick = () => triggerAd('daily_double', () => engine.rewardAdDoubleDaily());
}

function renderCouncilTab(body: HTMLElement): void {
  const s = engine.state;
  const activeBonds = engine.getActiveBonds();
  const segHtml = `
    <div class="seg-bar">
      <button class="seg-btn ${councilSubTab === 'seats' ? 'active' : ''}" id="seg-seats">
        ${ui('council.tab_living', { count: s.livingRoster.length })}
      </button>
      <button class="seg-btn ${councilSubTab === 'pantheon' ? 'active' : ''}" id="seg-pantheon">
        ${ui('council.tab_spirits', { count: s.heroicSpirits.length })}
      </button>
      <button class="seg-btn ${councilSubTab === 'bonds' ? 'active' : ''}" id="seg-bonds">
        ${ui('council.tab_bonds', { active: activeBonds.length, total: HISTORICAL_BONDS.length })}
      </button>
    </div>
  `;

  const cardActionFoot = (c: PersonCard): string => {
    const need = shardsNeededForLevel(c.level);
    const trainCost = engine.getTrainCost(c);
    const canTrain = s.gold >= trainCost && c.level < 30;
    const upBtn =
      c.shards >= need
        ? `<button class="mini-btn gold" style="flex:1;" data-up="${c.uid}">${ui('card.star_short')}</button>`
        : '';
    const trainBtn = `<button class="mini-btn ${canTrain ? 'green' : ''}" style="flex:1;" data-train="${c.uid}" ${canTrain ? '' : 'disabled'}>${ui('card.train_btn', { cost: fmtCompact(trainCost) })}</button>`;
    return `<div style="display:flex;gap:3px;width:100%;margin-top:2px;">${upBtn}${trainBtn}</div>`;
  };

  if (councilSubTab === 'seats') {
    const seatsHtml = COUNCIL_SEATS.map((seat) => {
      const card = engine.getCouncilCard(seat.id);
      const score = engine.getSeatScore(seat.id);
      return `
        <div class="seat-card" data-seat="${seat.id}">
          ${card ? `<img class="avatar-canvas sm" src="${getHeadshotPortraitUrl(card)}" alt="${card.name.en}" />` : `<div class="seat-empty">+</div>`}
          <div style="min-width:0;flex:1;">
            <div style="font-size:9.5px;font-weight:800;color:#b4690e;">${t(seat.name)}</div>
            <div style="font-size:11px;font-weight:800;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">
              ${card ? t(card.name) : ui('council.tap_seat')}
            </div>
            <div style="font-size:9.5px;color:#64748b;white-space:nowrap;">
              ${t(STAT_META[seat.stat].short)} <strong>${score}</strong>${card ? ` · ${card.currentAge}/${card.lifespan}y` : ''}
            </div>
          </div>
        </div>
      `;
    }).join('');

    const activePolNames = (['military', 'economic', 'science'] as PolicySlotType[])
      .map((sl) => POLICY_CARDS.find((p) => p.id === s.activePolicies[sl])!)
      .map((p) => t(p.name))
      .join(' · ');

    body.innerHTML = `
      ${segHtml}
      <div class="panel-box" style="display:flex;justify-content:space-between;align-items:center;gap:8px;background:linear-gradient(135deg,#fffbeb,#f6efe0);border-color:#e5c37a;padding:8px 10px;">
        <div style="min-width:0;">
          <div style="font-size:9.5px;font-weight:900;color:#b45309;">${ui('council.policy_label')}</div>
          <div style="font-size:11px;font-weight:800;color:#18202f;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${activePolNames}</div>
        </div>
        <button class="mini-btn gold" id="btn-open-policies">${ui('council.policy_swap')}</button>
      </div>
      <div class="section-title">
        <span>${ui('council.six_seats')}</span>
        <button class="mini-btn gold" id="btn-auto-seat">${ui('council.auto_seat')}</button>
      </div>
      <div class="council-grid">${seatsHtml}</div>
      <div class="section-title"><span>${ui('council.living_roster')}</span></div>
      <div class="tcg-grid">
        ${sortRosterByRarity(s.livingRoster).map((c) => renderTcgCardHtml(c, cardActionFoot(c))).join('')}
      </div>
    `;
    document.getElementById('btn-open-policies')!.onclick = () => {
      policyModalOpen = true;
      renderModal();
      renderHudAndNav();
    };
    document.getElementById('btn-auto-seat')!.onclick = () => engine.autoAssignBestCouncil();
    body.querySelectorAll<HTMLElement>('.seat-card').forEach((el) => {
      el.onclick = () => {
        pickingSeat = el.dataset.seat as CouncilSeatId;
        renderModal();
        renderHudAndNav();
      };
    });
  } else if (councilSubTab === 'pantheon') {
    const spCity = engine.getTotalSpiritCityPct();
    const spWar = engine.getTotalSpiritWarPct();
    body.innerHTML = `
      ${segHtml}
      <div class="panel-box" style="background:linear-gradient(135deg,#2b1e10,#181526);color:#fff8eb;border-color:#e5ab3c;padding:9px 11px;">
        <div style="display:flex;justify-content:space-between;align-items:center;font-size:11.5px;font-weight:900;">
          <span style="color:#fde047;">${ui('council.spirit_city', { pct: spCity })}</span>
          <span style="color:#fca5a5;">${ui('council.spirit_war', { pct: spWar })}</span>
        </div>
      </div>
      <div class="tcg-grid">
        ${sortRosterByRarity(s.heroicSpirits).map((sp) => renderTcgCardHtml(sp, cardActionFoot(sp))).join('')}
      </div>
    `;
  } else {
    const ownedSet = new Set(s.everOwnedTemplateIds);
    const codexCount = ownedSet.size;
    const codexTotal = HEROIC_SPIRITS.length;
    const codexPct = Math.round((codexCount / Math.max(1, codexTotal)) * 100);
    const bondsHtml = HISTORICAL_BONDS.map((b) => {
      const ownedMembers = b.memberIds.filter((id) => ownedSet.has(id)).length;
      const isDone = ownedMembers === b.memberIds.length;
      const chips = b.memberIds
        .map((id) => {
          const hero = HEROIC_SPIRITS.find((h) => h.id === id);
          const lbl = hero ? t(hero.name) : id;
          return `<span class="bond-chip ${ownedSet.has(id) ? 'owned' : ''}">${ownedSet.has(id) ? '✓ ' : ''}${lbl}</span>`;
        })
        .join('');
      return `
        <div class="bond-card ${isDone ? 'active' : ''}">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <strong style="font-size:12px;color:#18202f;">${t(b.name)}</strong>
            <span style="font-size:10px;font-weight:900;color:${isDone ? '#15803d' : '#b45309'};">
              ${isDone ? ui('council.bond_active') : `${ownedMembers}/${b.memberIds.length}`}
            </span>
          </div>
          <div style="font-size:10px;font-weight:800;color:#b45309;">✦ ${t(b.desc)}</div>
          <div class="bond-members">${chips}</div>
        </div>
      `;
    }).join('');

    body.innerHTML = `
      ${segHtml}
      <div class="panel-box" style="background:linear-gradient(135deg,#1e293b,#0f172a);color:#f8fafc;border-color:#38bdf8;padding:9px 11px;">
        <div style="display:flex;justify-content:space-between;align-items:center;">
          <span style="font-size:11px;font-weight:900;color:#7dd3fc;">${ui('council.codex_title')}</span>
          <strong style="font-size:12px;color:#fde047;">${codexCount} / ${codexTotal} (${codexPct}%)</strong>
        </div>
        <div class="micro-bar" style="margin-top:6px;"><div class="micro-fill gold" style="width:${codexPct}%"></div></div>
      </div>
      ${bondsHtml}
    `;
  }

  document.getElementById('seg-seats')!.onclick = () => {
    sfx.playClick();
    councilSubTab = 'seats';
    renderApp();
  };
  document.getElementById('seg-pantheon')!.onclick = () => {
    sfx.playClick();
    councilSubTab = 'pantheon';
    renderApp();
  };
  document.getElementById('seg-bonds')!.onclick = () => {
    sfx.playClick();
    councilSubTab = 'bonds';
    renderApp();
  };
  body.querySelectorAll<HTMLButtonElement>('[data-up]').forEach((btn) => {
    btn.onclick = (e) => {
      e.stopPropagation();
      const before = engine.getArmyPower();
      if (engine.upgradeCard(btn.dataset.up!)) {
        sfx.playTrainUp();
        const diff = engine.getArmyPower() - before;
        showPowerSurge(diff, diff > 0 ? undefined : ui('fx.star_breakthrough'));
      }
    };
  });
  body.querySelectorAll<HTMLButtonElement>('[data-train]').forEach((btn) => {
    btn.onclick = (e) => {
      e.stopPropagation();
      const before = engine.getArmyPower();
      const rect = document.getElementById('app')!.getBoundingClientRect();
      if (engine.trainCard(btn.dataset.train!)) {
        sfx.playTrainUp();
        spawnPixelBurst(e.clientX - rect.left, e.clientY - rect.top, '#fbbf24', ui('fx.train_pop'), 16);
        const diff = engine.getArmyPower() - before;
        if (diff > 0) showPowerSurge(diff);
      }
    };
  });
  wireDetailClicks(body);
}

function renderTechTab(body: HTMLElement): void {
  const s = engine.state;
  const lanes: TechLane[] = ['civic', 'science', 'military'];
  const laneKeys: Record<TechLane, string> = {
    civic: 'tech.lane_civic',
    science: 'tech.lane_science',
    military: 'tech.lane_military',
  };

  const bands = AGES.map((age, ageIdx) => {
    const nodes = lanes.map((lane) => TECH_NODES.find((n) => n.ageIndex === ageIdx && n.lane === lane)!);
    const connHtml =
      ageIdx > 0
        ? `<div class="tech-connector-row">${nodes
            .map((n) => `<div class="tech-connector ${n.prereqId && s.unlockedTechIds.includes(n.prereqId) ? 'lit' : ''}"></div>`)
            .join('')}</div>`
        : '';

    const nodesHtml = nodes
      .map((n) => {
        const done = s.unlockedTechIds.includes(n.id);
        const prereqMet = !n.prereqId || s.unlockedTechIds.includes(n.prereqId);
        const { sciCost, goldCost, hasEureka } = engine.getTechEffectiveCost(n);
        const canBuy = !done && prereqMet && s.science >= sciCost && s.gold >= goldCost;
        const cls = done ? 'unlocked' : canBuy ? 'available' : 'locked';
        return `
          <div class="tech-node ${cls}" data-tech="${n.id}">
            ${hasEureka && !done ? `<span class="eureka-pill">${ui('tech.eureka_badge')}</span>` : ''}
            <div class="tech-icon-box">${TECH_ICONS[n.icon]}</div>
            <div style="font-size:10px;font-weight:800;line-height:1.2;">${t(n.name)}</div>
            <div style="font-size:8px;color:#2563eb;font-weight:700;line-height:1.2;">${t(n.mapUnlockLabel)}</div>
            ${!done && !hasEureka ? `<div style="font-size:7.5px;color:#b45309;line-height:1.2;">${t(n.eurekaHint)}</div>` : ''}
            <div style="font-size:8.5px;color:${done ? '#15803d' : hasEureka ? '#d97706' : '#64748b'};font-weight:800;white-space:nowrap;">
              ${done ? ui('tech.built') : `${fmtCompact(sciCost)}S · ${fmtCompact(goldCost)}G`}
            </div>
          </div>
        `;
      })
      .join('');

    return `
      ${connHtml}
      <div class="tech-age-band">
        <div class="tech-age-label">
          <span>${t(age.name)} · ${age.gridLabel}</span>
          <span>${ui('tech.age_req', { pop: fmtCompact(age.reqPop), tech: age.reqTechCount })}</span>
        </div>
        <div class="tech-3col">${nodesHtml}</div>
      </div>
    `;
  }).join('');

  body.innerHTML = `<div class="tech-lane-headers">${lanes.map((l) => `<div>${ui(laneKeys[l])}</div>`).join('')}</div>${bands}`;
  body.querySelectorAll<HTMLElement>('[data-tech]').forEach((el) => {
    el.onclick = () => {
      if (engine.unlockTech(el.dataset.tech!)) renderModal();
    };
  });
}

function renderWarTab(body: HTMLElement): void {
  const s = engine.state;
  const myPower = engine.getArmyPower();
  const strategos = engine.getCouncilCard('general');
  const activeSpirit = engine.getAvailableActiveSpirit();

  if (s.liveBattle) {
    const b = s.liveBattle;
    const allyPct = Math.max(0, Math.round((b.yourHp / Math.max(1, b.yourMaxHp)) * 100));
    const enemyPct = Math.max(0, Math.round((b.enemyHp / Math.max(1, b.enemyMaxHp)) * 100));

    body.innerHTML = `
      <div class="panel-box" style="display:flex;flex-direction:column;gap:8px;">
        <div class="section-title">
          <span>${ui('war.battlefield_title')}</span>
          <span>${t(b.rival.name)}</span>
        </div>
        <canvas class="battle-canvas" id="battle-canvas" width="${DIORAMA_BATTLE_W}" height="${DIORAMA_BATTLE_H}"></canvas>
        <div class="hp-wrap">
          <div>
            <div id="hp-ally-txt" style="font-size:10px;font-weight:800;color:#2563eb;white-space:nowrap;">${ui('war.ally')} ${Math.round(b.yourHp)}</div>
            <div class="hp-track"><div class="hp-fill-ally" style="width:${allyPct}%"></div></div>
          </div>
          <div style="font-size:11px;font-weight:900;color:#9a5d0a;">VS</div>
          <div>
            <div id="hp-enemy-txt" style="font-size:10px;font-weight:800;color:#dc2626;text-align:right;white-space:nowrap;">${Math.round(b.enemyHp)} ${ui('war.foe')}</div>
            <div class="hp-track"><div class="hp-fill-enemy" style="width:${enemyPct}%"></div></div>
          </div>
        </div>
        ${
          b.activeSpiritCard?.activeSkill
            ? `<div class="ult-energy-box">
                 <div style="display:flex;justify-content:space-between;align-items:center;font-size:10.5px;font-weight:800;">
                   <span id="ult-status-txt">
                     ${
                       b.skillUsed
                         ? `✦ ${t(b.activeSpiritCard.activeSkill.name)} · ${ui('war.ult_fired')}`
                         : `✦ ${t(b.activeSpiritCard.activeSkill.name)} · ${ui('war.ult_charging')}`
                     }
                   </span>
                   <span id="ult-pct-txt">${Math.round(b.skillCharge)}%</span>
                 </div>
                 <div class="ult-energy-track">
                   <div class="ult-energy-fill ${b.skillUsed ? 'fired' : ''}" id="ult-energy-fill" style="width:${Math.round(b.skillCharge)}%"></div>
                 </div>
               </div>`
            : `<div style="font-size:10.5px;text-align:center;color:#64748b;padding:4px;">
                ${ui('war.living_leads')}
              </div>`
        }
        ${
          b.finished
            ? `<div style="padding:8px;border-radius:10px;background:${b.won ? '#f0fdf4' : '#fff5f5'};border:1px solid ${b.won ? '#86efac' : '#fca5a5'};">
                <div style="font-size:13px;font-weight:900;color:${b.won ? '#15803d' : '#b91c1c'};margin-bottom:4px;">${b.won ? ui('war.victory') : ui('war.defeat')}</div>
                ${b.lines.map((l) => `<div style="font-size:11px;color:#334155;">• ${t(l)}</div>`).join('')}
              </div>
              <button class="btn-primary" id="btn-battle-close">${ui('war.return')}</button>`
            : ''
        }
      </div>
    `;
    const closeBtn = document.getElementById('btn-battle-close');
    if (closeBtn) closeBtn.onclick = () => engine.closeLiveBattle();
    return;
  }

  const selFormDef = FORMATIONS.find((f) => f.id === selectedFormation)!;
  const counterBonusPct = engine.getPolicyBonus('counter_double') > 0 ? 36 : 18;
  const rivalsHtml = s.rivalBoard
    .map((r) => {
      const enemyForm = FORMATIONS.find((f) => f.id === r.formation)!;
      const isWinCounter = selFormDef.beats === r.formation;
      const isLoseCounter = enemyForm.beats === selectedFormation;
      const effectiveMy = Math.round(myPower * (isWinCounter ? 1 + counterBonusPct / 100 : isLoseCounter ? 0.86 : 1));
      const barPct = Math.max(12, Math.min(92, Math.round((effectiveMy / Math.max(1, effectiveMy + r.power)) * 100)));
      const counterBadge = isWinCounter
        ? `<span style="color:#15803d;font-weight:900;">${ui('war.counter_win', { pct: counterBonusPct })}</span>`
        : isLoseCounter
        ? `<span style="color:#dc2626;font-weight:900;">${ui('war.counter_lose')}</span>`
        : `<span style="color:#64748b;">${ui('war.counter_even')}</span>`;
      return `
        <div class="rival-card-rich ${isWinCounter && !r.conquered ? 'counter-win' : ''} ${r.conquered ? 'conquered' : ''}">
          <div class="rival-crest ${r.tier}">${FORMATION_CREST_SVG[r.formation]}</div>
          <div style="min-width:0;flex:1;">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:4px;">
              <span style="font-size:12px;font-weight:900;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${t(r.name)} ${r.conquered ? '<span style="color:#15803d;">✓</span>' : ''}</span>
              <span style="font-size:9.5px;white-space:nowrap;">${counterBadge}</span>
            </div>
            <div style="font-size:10px;color:#64748b;white-space:nowrap;">${t(r.archetype)} · ${ui('war.foe_power')} <strong style="color:#dc2626">${fmtCompact(r.power)}</strong></div>
            <div class="pwr-vs-bar"><div class="pwr-vs-fill" style="width:${barPct}%"></div></div>
            <div style="font-size:9.5px;color:#b4690e;font-weight:700;margin-top:2px;white-space:nowrap;">${ui('war.reward_line', { gold: r.rewardGold, packs: r.rewardPacks, tribute: r.rewardTributePerSec })}</div>
          </div>
          <button class="mini-btn ${r.conquered ? 'green' : 'red'}" data-attack="${r.id}" ${r.conquered || s.warOrders <= 0 ? 'disabled' : ''}>
            ${r.conquered ? ui('war.conquered') : ui('war.fight')}
          </button>
        </div>`;
    })
    .join('');

  body.innerHTML = `
    <canvas class="war-map-canvas" id="war-map-canvas" width="${WAR_MAP_W}" height="${WAR_MAP_H}"></canvas>

    <div class="panel-box" style="display:flex;justify-content:space-between;align-items:center;padding:8px 10px;">
      <div>
        <div style="font-size:9.5px;color:#64748b;font-weight:700;">${ui('war.power_head')}</div>
        <div style="font-size:16px;font-weight:900;color:#c93333;white-space:nowrap;">${fmtCompact(myPower)} <span style="font-size:11px;color:#18202f;font-weight:700;">· ${strategos ? `${t(strategos.name)} ${strategos.currentAge}y` : ui('war.militia')}</span></div>
        <div style="font-size:9.5px;color:#7c3aed;font-weight:700;margin-top:1px;">
          ${activeSpirit?.activeSkill ? `✦ ${t(activeSpirit.activeSkill.name)} · ${ui('war.auto_cast_tag')}` : ui('war.passive_blessing')}
        </div>
      </div>
      <div style="text-align:right;white-space:nowrap;">
        <div style="font-size:11px;font-weight:900;color:#9a5d0a;">${ui('war.orders', { cur: s.warOrders, max: s.maxWarOrders })}</div>
        <div style="font-size:9.5px;color:#64748b;">${s.warOrders < s.maxWarOrders ? ui('war.orders_regen', { sec: s.warOrderRegenSec }) : ui('war.orders_full')}</div>
      </div>
    </div>

    <div class="formation-row">
      ${FORMATIONS.map((f) => `<button class="form-btn ${selectedFormation === f.id ? 'active' : ''}" data-form="${f.id}"><div>${t(f.name)}</div><div style="font-size:8.5px;color:#64748b;font-weight:600;margin-top:2px;">${t(f.desc)}</div></button>`).join('')}
    </div>

    <div class="section-title">
      <span>${ui('war.map_hint')}</span>
      <button class="mini-btn" id="btn-scout-free" ${s.scoutRefreshesFree <= 0 ? 'disabled' : ''}>${ui('war.scout', { left: s.scoutRefreshesFree })}</button>
    </div>
    ${rivalsHtml}

    <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;">
      <button class="btn-ad" id="btn-ad-orders" ${s.adWarOrdersLeft <= 0 ? 'disabled' : ''}><span>${ui('war.ad_orders')}</span><span class="ad-pill">▶ AD</span></button>
      <button class="btn-ad" id="btn-ad-scout" ${s.adScoutRefreshLeft <= 0 ? 'disabled' : ''}><span>${ui('war.ad_refresh')}</span><span class="ad-pill">▶ AD</span></button>
    </div>
  `;

  // Click directly on a frontier stronghold on the 3D War Campaign Map to attack!
  const warMapEl = document.getElementById('war-map-canvas') as HTMLCanvasElement | null;
  if (warMapEl) {
    warMapEl.onclick = (e) => {
      const rect = warMapEl.getBoundingClientRect();
      const mx = ((e.clientX - rect.left) / rect.width) * WAR_MAP_W;
      const my = ((e.clientY - rect.top) / rect.height) * WAR_MAP_H;
      WAR_RIVAL_NODES.forEach((node, idx) => {
        const rival = engine.state.rivalBoard[idx];
        if (!rival || rival.conquered) return;
        if (Math.hypot(mx - node.x, my - node.y) <= 44) {
          if (engine.startLiveBattle(rival.id, selectedFormation)) sfx.playWarHorn();
        }
      });
    };
  }

  body.querySelectorAll<HTMLButtonElement>('[data-form]').forEach((btn) => {
    btn.onclick = () => {
      sfx.playFormationSelect();
      selectedFormation = btn.dataset.form as FormationId;
      renderApp();
    };
  });
  body.querySelectorAll<HTMLButtonElement>('[data-attack]').forEach((btn) => {
    btn.onclick = () => {
      if (engine.startLiveBattle(btn.dataset.attack!, selectedFormation)) sfx.playWarHorn();
    };
  });
  document.getElementById('btn-scout-free')!.onclick = () => engine.scoutRefreshRivals(false);
  document.getElementById('btn-ad-orders')!.onclick = () => triggerAd('war_orders', () => engine.rewardAdWarOrders());
  document.getElementById('btn-ad-scout')!.onclick = () => triggerAd('scout_refresh', () => engine.scoutRefreshRivals(true));
}

function renderModal(): void {
  const root = document.getElementById('modal-root')!;
  const s = engine.state;

  if (mockAdState) {
    root.innerHTML = `<div class="modal-mask"><div class="modal-card" style="text-align:center;"><div style="font-size:10px;color:#2563eb;font-weight:800;">${ui('tt.ad_title')}</div><div style="font-size:15px;font-weight:900;margin:8px 0;">${ui('tt.ad_playing', { secs: mockAdState.secs })}</div></div></div>`;
    return;
  }

  // TikTok Minis Retention Modals: Desktop Shortcut / Sidebar Revisit / Day-2 Return (with 2x Ad)
  if (ttModalKind) {
    const ageMul = AGES[s.ageIndex].popMultiplier;
    if (ttModalKind === 'desktop') {
      const packs = 2;
      const gold = Math.round(250 * ageMul);
      root.innerHTML = `
        <div class="modal-mask">
          <div class="modal-card" style="text-align:center;border-color:#f59e0b;">
            <div style="display:flex;justify-content:space-between;align-items:center;">
              <span class="tt-modal-badge">✦ TIKTOK MINIS</span>
              <button class="sheet-close" id="btn-close-tt">✕</button>
            </div>
            <div style="font-size:16px;font-weight:900;margin-top:4px;">${ui('tt.desktop_title')}</div>
            <div style="font-size:11px;color:#475569;line-height:1.45;">${ui('tt.desktop_desc', { packs, gold })}</div>
            <div class="tt-reward-box">
              <div class="tt-reward-item"><strong>+${packs}</strong><span>${ui('nav.packs')}</span></div>
              <div class="tt-reward-item"><strong>+${fmtCompact(gold)}</strong><span>${ui('offline.gold')}</span></div>
            </div>
            ${ttModalNotice ? `<div style="font-size:10.5px;font-weight:800;color:#b45309;">${ttModalNotice}</div>` : ''}
            <button class="btn-primary" id="btn-tt-desktop-action" ${userSettings.desktopClaimed ? 'disabled' : ''}>
              ${userSettings.desktopClaimed ? ui('tt.desktop_done') : ui('tt.desktop_cta')}
            </button>
          </div>
        </div>`;
      document.getElementById('btn-close-tt')!.onclick = () => {
        ttModalKind = null;
        renderApp();
      };
      document.getElementById('btn-tt-desktop-action')!.onclick = () => {
        if (userSettings.desktopClaimed) return;
        sfx.playClick();
        void requestAddToDesktop().then((res) => {
          if (res.ok) {
            userSettings.desktopClaimed = true;
            persistSettings();
            engine.claimDesktopReward();
            reportDesktopMissionGranted();
            sfx.playQuestClaim();
            ttModalKind = null;
            spawnPixelBurst(198, 320, '#fbbf24', ui('tt.desktop_claimed_toast'), 26);
            renderApp();
          } else {
            ttModalNotice = res.cancelled ? ui('tt.desktop_cancel') : ui('tt.desktop_unsupported');
            renderModal();
          }
        });
      };
      return;
    }

    if (ttModalKind === 'sidebar') {
      const packs = 2;
      const gold = Math.round(200 * ageMul);
      const claimedToday = isSidebarClaimedToday();
      const canClaimNow = !claimedToday && hasReturnedFromSidebar();
      root.innerHTML = `
        <div class="modal-mask">
          <div class="modal-card" style="text-align:center;border-color:#f59e0b;">
            <div style="display:flex;justify-content:space-between;align-items:center;">
              <span class="tt-modal-badge">✦ TIKTOK SIDEBAR</span>
              <button class="sheet-close" id="btn-close-tt">✕</button>
            </div>
            <div style="font-size:16px;font-weight:900;margin-top:4px;">${ui('tt.sidebar_title')}</div>
            <div style="font-size:11px;color:#475569;line-height:1.45;">${ui('tt.sidebar_desc', { packs, gold })}</div>
            <div class="tt-reward-box">
              <div class="tt-reward-item"><strong>+${packs}</strong><span>${ui('nav.packs')}</span></div>
              <div class="tt-reward-item"><strong>+${fmtCompact(gold)}</strong><span>${ui('offline.gold')}</span></div>
            </div>
            ${ttModalNotice ? `<div style="font-size:10.5px;font-weight:800;color:#b45309;">${ttModalNotice}</div>` : ''}
            ${
              claimedToday
                ? `<button class="btn-primary" disabled>${ui('tt.sidebar_done')}</button>`
                : canClaimNow
                ? `<button class="btn-primary btn-green" id="btn-tt-sidebar-claim">${ui('tt.sidebar_claim')}</button>`
                : `<button class="btn-primary" id="btn-tt-sidebar-go">${ui('tt.sidebar_go')}</button>`
            }
          </div>
        </div>`;
      document.getElementById('btn-close-tt')!.onclick = () => {
        ttModalKind = null;
        renderApp();
      };
      const goBtn = document.getElementById('btn-tt-sidebar-go');
      if (goBtn) {
        goBtn.onclick = () => {
          sfx.playClick();
          void navigateToSidebarEntrance().then((res) => {
            if (res.ok) {
              ttModalNotice = hasReturnedFromSidebar() ? '' : ui('tt.sidebar_hint');
              renderApp();
            } else {
              ttModalNotice = ui('tt.sidebar_hint');
              renderModal();
            }
          });
        };
      }
      const claimBtn = document.getElementById('btn-tt-sidebar-claim');
      if (claimBtn) {
        claimBtn.onclick = () => {
          userSettings.sidebarClaimedDate = getLocalDateKey();
          persistSettings();
          engine.claimSidebarReward();
          reportSidebarMissionGranted();
          sfx.playQuestClaim();
          ttModalKind = null;
          spawnPixelBurst(198, 320, '#4ade80', ui('tt.sidebar_claimed_toast'), 26);
          renderApp();
        };
      }
      return;
    }

    if (ttModalKind === 'day2') {
      const packs = 3;
      const gold = Math.round(350 * ageMul);
      const unlocked = isDay2Unlocked();
      root.innerHTML = `
        <div class="modal-mask">
          <div class="modal-card" style="text-align:center;border-color:#f59e0b;">
            <div style="display:flex;justify-content:space-between;align-items:center;">
              <span class="tt-modal-badge">✦ DAY-2 MILESTONE</span>
              <button class="sheet-close" id="btn-close-tt">✕</button>
            </div>
            <div style="font-size:16px;font-weight:900;margin-top:4px;">${ui('tt.day2_title')}</div>
            <div style="font-size:11px;color:#475569;line-height:1.45;">
              ${unlocked ? ui('tt.day2_desc_ready', { packs, gold }) : ui('tt.day2_desc_locked', { packs, gold })}
            </div>
            <div class="tt-reward-box">
              <div class="tt-reward-item"><strong>+${packs} / +${packs * 2}</strong><span>${ui('nav.packs')}</span></div>
              <div class="tt-reward-item"><strong>+${fmtCompact(gold)} / +${fmtCompact(gold * 2)}</strong><span>${ui('offline.gold')}</span></div>
            </div>
            ${ttModalNotice ? `<div style="font-size:10.5px;font-weight:800;color:#b45309;">${ttModalNotice}</div>` : ''}
            ${
              userSettings.day2Claimed
                ? `<button class="btn-primary" disabled>${ui('tt.day2_done')}</button>`
                : unlocked
                ? `<div style="display:flex;flex-direction:column;gap:6px;">
                     <button class="btn-ad" id="btn-tt-day2-2x">
                       <span>${ui('tt.day2_claim_2x', { packs: packs * 2 })}</span>
                       <span class="ad-pill">2× AD</span>
                     </button>
                     <button class="btn-primary btn-green" id="btn-tt-day2-1x">
                       ${ui('tt.day2_claim', { packs, gold: fmtCompact(gold) })}
                     </button>
                   </div>`
                : `<button class="btn-primary" disabled>${ui('tt.day2_tomorrow')}</button>`
            }
          </div>
        </div>`;
      document.getElementById('btn-close-tt')!.onclick = () => {
        ttModalKind = null;
        renderApp();
      };
      const btn1x = document.getElementById('btn-tt-day2-1x');
      if (btn1x) {
        btn1x.onclick = () => {
          userSettings.day2Claimed = true;
          persistSettings();
          engine.claimDay2Reward(false);
          sfx.playQuestClaim();
          ttModalKind = null;
          spawnPixelBurst(198, 320, '#fbbf24', ui('tt.day2_claimed_toast'), 28);
          renderApp();
        };
      }
      const btn2x = document.getElementById('btn-tt-day2-2x');
      if (btn2x) {
        btn2x.onclick = () => {
          triggerAd(
            'day2_double',
            () => {
              userSettings.day2Claimed = true;
              persistSettings();
              engine.claimDay2Reward(true);
              sfx.playEraUp();
              ttModalKind = null;
              spawnPixelBurst(198, 320, '#fde047', ui('tt.day2_claimed_toast'), 34);
              renderApp();
            },
            () => {
              ttModalNotice = ui('tt.ad_unavailable');
              renderModal();
            }
          );
        };
      }
      return;
    }
  }

  // Offline Idle Earnings Welcome Back Modal
  if (offlineReward) {
    const rw = offlineReward;
    const mins = Math.max(1, Math.round(rw.elapsedSec / 60));
    const durTxt = mins >= 60 ? ui('offline.dur_hm', { h: Math.floor(mins / 60), m: mins % 60 }) : ui('offline.dur_m', { m: mins });
    root.innerHTML = `
      <div class="modal-mask">
        <div class="modal-card" style="text-align:center;border-color:#f59e0b;">
          <div style="font-size:10px;font-weight:900;color:#b45309;">${ui('offline.kicker')}</div>
          <div style="font-size:18px;font-weight:900;">${ui('offline.title')}</div>
          <div style="font-size:11px;color:#64748b;">${ui('offline.desc', { duration: durTxt })}</div>
          <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin:4px 0;">
            <div class="panel-box" style="padding:8px 4px;"><div style="font-size:9px;color:#64748b;">${ui('offline.gold')}</div><div style="font-size:14px;font-weight:900;color:#d97706;">+${fmtCompact(rw.gold)}</div></div>
            <div class="panel-box" style="padding:8px 4px;"><div style="font-size:9px;color:#64748b;">${ui('offline.science')}</div><div style="font-size:14px;font-weight:900;color:#2563eb;">+${fmtCompact(rw.science)}</div></div>
            <div class="panel-box" style="padding:8px 4px;"><div style="font-size:9px;color:#64748b;">${ui('offline.pop')}</div><div style="font-size:14px;font-weight:900;color:#15803d;">+${fmtCompact(rw.pop)}</div></div>
          </div>
          <button class="btn-primary" id="btn-claim-offline">${ui('offline.claim')}</button>
        </div>
      </div>`;
    document.getElementById('btn-claim-offline')!.onclick = () => {
      sfx.playQuestClaim();
      engine.state.gold += rw.gold;
      engine.state.science += rw.science;
      engine.state.population = Math.min(engine.state.popCap, engine.state.population + rw.pop);
      offlineReward = null;
      persistGameNow(false);
      spawnPixelBurst(198, 320, '#fbbf24', `+${fmtCompact(rw.gold)}G`, 22);
      renderApp();
    };
    return;
  }

  // Unified Settings Modal (Audio / Speed / Map Zoom / Seasons / 3-Way Language EN-中文-ES / Capsule Guide / Save!)
  if (settingsModalOpen) {
    const platName = getPlatformDisplayName(s.lang);
    const savedTime = new Date(lastAutoSaveAt);
    const savedStr = `${String(savedTime.getHours()).padStart(2, '0')}:${String(savedTime.getMinutes()).padStart(2, '0')}:${String(savedTime.getSeconds()).padStart(2, '0')}`;
    const sm = userSettings.seasonMode;
    root.innerHTML = `
      <div class="modal-mask">
        <div class="modal-card pinned-head">
          <div class="modal-head-fixed">
            <span style="font-size:14px;font-weight:900;">⚙ ${ui('settings.title')}</span>
            <button class="sheet-close" id="btn-close-set">✕</button>
          </div>
          <div class="modal-scroll-body">
            <div class="settings-group">
              <div class="settings-group-title">${ui('settings.group_pref')}</div>
              <div class="set-row">
                <div><div class="set-label">${ui('settings.sfx')}</div><div class="set-sub">${ui('settings.sfx_sub')}</div></div>
                <div class="set-seg">
                  <button class="${!userSettings.muted ? 'active' : ''}" id="set-sfx-on">${ui('settings.on')}</button>
                  <button class="${userSettings.muted ? 'active' : ''}" id="set-sfx-off">${ui('settings.off')}</button>
                </div>
              </div>
              <div class="set-row">
                <div><div class="set-label">${ui('settings.speed')}</div><div class="set-sub">${ui('settings.speed_sub')}</div></div>
                <div class="set-seg">
                  <button class="${engine.state.timeScale === 1 ? 'active' : ''}" id="set-spd-1">1×</button>
                  <button class="${engine.state.timeScale === 2 ? 'active' : ''}" id="set-spd-2">2×</button>
                </div>
              </div>
              <div class="set-row">
                <div><div class="set-label">${ui('settings.zoom')}</div><div class="set-sub">${ui('settings.zoom_sub')}</div></div>
                <div class="set-seg">
                  <button class="${mapZoom >= 0.9 ? 'active' : ''}" id="set-zoom-near">${ui('settings.zoom_near')}</button>
                  <button class="${mapZoom < 0.9 ? 'active' : ''}" id="set-zoom-far">${ui('settings.zoom_far')}</button>
                </div>
              </div>
              <div class="set-row" style="flex-direction:column;align-items:stretch;gap:5px;">
                <div class="set-label">${ui('settings.seasons')}</div>
                <div class="set-seg" style="display:grid;grid-template-columns:repeat(5,1fr);">
                  <button class="${sm === 'auto' ? 'active' : ''}" data-sm="auto">${ui('settings.season_auto')}</button>
                  <button class="${sm === 'spring' ? 'active' : ''}" data-sm="spring">🌸${ui('season.spring')}</button>
                  <button class="${sm === 'summer' ? 'active' : ''}" data-sm="summer">☀️${ui('season.summer')}</button>
                  <button class="${sm === 'autumn' ? 'active' : ''}" data-sm="autumn">🍁${ui('season.autumn')}</button>
                  <button class="${sm === 'winter' ? 'active' : ''}" data-sm="winter">❄️${ui('season.winter')}</button>
                </div>
              </div>
              <div class="set-row">
                <div><div class="set-label">${ui('settings.language')}</div></div>
                <div class="set-seg">
                  <button class="${s.lang === 'en' ? 'active' : ''}" id="set-lang-en">EN</button>
                  <button class="${s.lang === 'zh' ? 'active' : ''}" id="set-lang-zh">中文</button>
                  <button class="${s.lang === 'es' ? 'active' : ''}" id="set-lang-es">ES</button>
                </div>
              </div>
              ${
                !isTikTokMinisRuntime()
                  ? `<div class="set-row">
                       <div><div class="set-label">${ui('tt.capsule_guide_label')}</div><div class="set-sub">${ui('tt.capsule_guide_sub')}</div></div>
                       <div class="set-seg">
                         <button class="${userSettings.showCapsuleGuide ? 'active' : ''}" id="set-cap-on">${ui('settings.on')}</button>
                         <button class="${!userSettings.showCapsuleGuide ? 'active' : ''}" id="set-cap-off">${ui('settings.off')}</button>
                       </div>
                     </div>`
                  : ''
              }
            </div>

            <div class="settings-group">
              <div class="settings-group-title">${ui('settings.group_save', { platform: platName })}</div>
              <div class="set-row">
                <div>
                  <div class="set-label">${ui('settings.autosave')}</div>
                  <div class="set-sub">${saveFeedbackMsg || ui('settings.last_saved', { time: savedStr })}</div>
                </div>
                <button class="mini-btn green" id="set-save-now" ${screenMode !== 'game' ? 'disabled' : ''}>${ui('settings.save_now')}</button>
              </div>
              ${
                screenMode === 'game'
                  ? `<div style="display:flex;flex-direction:column;gap:5px;padding-top:4px;border-top:1px solid #f2ece0;">
                       <div style="display:flex;gap:6px;">
                         <button class="mini-btn" style="flex:1;" id="set-export-code">${ui('settings.export_code')}</button>
                         <button class="mini-btn gold" style="flex:1;" id="set-import-code">${ui('settings.import_code')}</button>
                       </div>
                       <input class="save-code-input" id="save-code-box" placeholder="${ui('settings.code_placeholder')}" />
                     </div>`
                  : ''
              }
            </div>

            <div class="settings-group">
              <div class="settings-group-title">${ui('settings.group_progress')}</div>
              <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;">
                <button class="mini-btn gold" id="set-replay-tut" ${screenMode !== 'game' ? 'disabled' : ''}>${ui('settings.replay_tut')}</button>
                <button class="mini-btn" id="set-go-title" ${screenMode !== 'game' ? 'disabled' : ''}>${ui('settings.go_title')}</button>
              </div>
              <button class="mini-btn red" style="width:100%;" id="set-reset-save">
                ${confirmResetArmed ? ui('settings.reset_confirm') : ui('settings.reset_save')}
              </button>
            </div>
          </div>
        </div>
      </div>`;

    document.getElementById('btn-close-set')!.onclick = () => {
      sfx.playClick();
      settingsModalOpen = false;
      confirmResetArmed = false;
      renderApp();
    };
    document.getElementById('set-sfx-on')!.onclick = () => {
      userSettings.muted = false;
      sfx.setMuted(false);
      sfx.playClick();
      persistSettings();
      renderModal();
    };
    document.getElementById('set-sfx-off')!.onclick = () => {
      userSettings.muted = true;
      sfx.setMuted(true);
      persistSettings();
      renderModal();
    };
    document.getElementById('set-spd-1')!.onclick = () => {
      sfx.playClick();
      engine.state.timeScale = 1;
      userSettings.timeScale = 1;
      persistSettings();
      renderModal();
    };
    document.getElementById('set-spd-2')!.onclick = () => {
      sfx.playClick();
      engine.state.timeScale = 2;
      userSettings.timeScale = 2;
      persistSettings();
      renderModal();
    };
    document.getElementById('set-zoom-near')!.onclick = () => {
      sfx.playClick();
      mapZoom = 1.0;
      userSettings.mapZoom = 1.0;
      persistSettings();
      renderMapBubbles();
      renderModal();
    };
    document.getElementById('set-zoom-far')!.onclick = () => {
      sfx.playClick();
      mapZoom = 0.74;
      userSettings.mapZoom = 0.74;
      const b = getPanBounds(mapZoom);
      panX = Math.max(-b.maxPanX, Math.min(b.maxPanX, panX));
      panY = Math.max(-b.maxPanY, Math.min(b.maxPanY, panY));
      persistSettings();
      renderMapBubbles();
      renderModal();
    };
    root.querySelectorAll<HTMLButtonElement>('[data-sm]').forEach((btn) => {
      btn.onclick = () => {
        sfx.playClick();
        userSettings.seasonMode = btn.dataset.sm as UserSettings['seasonMode'];
        persistSettings();
        renderHudAndNav();
        renderModal();
      };
    });
    document.getElementById('set-lang-en')!.onclick = () => {
      sfx.playClick();
      applyLanguage('en');
    };
    document.getElementById('set-lang-zh')!.onclick = () => {
      sfx.playClick();
      applyLanguage('zh');
    };
    document.getElementById('set-lang-es')!.onclick = () => {
      sfx.playClick();
      applyLanguage('es');
    };
    const capOn = document.getElementById('set-cap-on');
    const capOff = document.getElementById('set-cap-off');
    if (capOn) {
      capOn.onclick = () => {
        sfx.playClick();
        userSettings.showCapsuleGuide = true;
        persistSettings();
        applySafeAreaMetrics();
        renderModal();
      };
    }
    if (capOff) {
      capOff.onclick = () => {
        sfx.playClick();
        userSettings.showCapsuleGuide = false;
        persistSettings();
        applySafeAreaMetrics();
        renderModal();
      };
    }
    const saveNowBtn = document.getElementById('set-save-now');
    if (saveNowBtn) {
      saveNowBtn.onclick = () => {
        sfx.playQuestClaim();
        persistGameNow(true);
        renderModal();
      };
    }
    const expBtn = document.getElementById('set-export-code');
    const impBtn = document.getElementById('set-import-code');
    const codeBox = document.getElementById('save-code-box') as HTMLInputElement | null;
    if (expBtn && codeBox) {
      expBtn.onclick = () => {
        sfx.playClick();
        const code = exportSaveCode(engine.state);
        codeBox.value = code;
        codeBox.select();
        navigator.clipboard?.writeText(code).catch(() => {});
        saveFeedbackMsg = ui('settings.code_copied');
        renderModal();
        const freshBox = document.getElementById('save-code-box') as HTMLInputElement | null;
        if (freshBox) freshBox.value = code;
      };
    }
    if (impBtn && codeBox) {
      impBtn.onclick = () => {
        const imported = importSaveCode(codeBox.value, createInitialState());
        if (imported) {
          sfx.playEraUp();
          engine.state = imported;
          engine.state.lang = userSettings.lang;
          setGlobalLang(userSettings.lang);
          engine.recomputeDerived();
          savedEnvelope = loadGameEnvelope(createInitialState());
          saveFeedbackMsg = ui('settings.code_imported');
          settingsModalOpen = false;
          renderApp();
        } else {
          saveFeedbackMsg = ui('settings.code_invalid');
          renderModal();
        }
      };
    }
    const tutBtn = document.getElementById('set-replay-tut');
    if (tutBtn) {
      tutBtn.onclick = () => {
        sfx.playClick();
        settingsModalOpen = false;
        activeTab = 'realm';
        packModalOpen = false;
        userSettings.cardInspectTutDone = false;
        persistSettings();
        cardInspectGuideUid = null;
        tutorialStep = 0;
        renderApp();
      };
    }
    const goTitleBtn = document.getElementById('set-go-title');
    if (goTitleBtn) {
      goTitleBtn.onclick = () => {
        sfx.playClick();
        persistGameNow(false);
        settingsModalOpen = false;
        screenMode = 'title';
        renderApp();
      };
    }
    document.getElementById('set-reset-save')!.onclick = () => {
      if (!confirmResetArmed) {
        sfx.playClick();
        confirmResetArmed = true;
        renderModal();
        return;
      }
      sfx.playBuild();
      clearSavedGame();
      savedEnvelope = null;
      confirmResetArmed = false;
      settingsModalOpen = false;
      userSettings.tutorialDone = false;
      userSettings.cardInspectTutDone = false;
      persistSettings();
      cardInspectGuideUid = null;
      engine.state = createInitialState();
      engine.state.timeScale = userSettings.timeScale;
      engine.state.lang = userSettings.lang;
      setGlobalLang(userSettings.lang);
      engine.recomputeDerived();
      activeTab = 'realm';
      packModalOpen = false;
      screenMode = 'game';
      tutorialStep = 0;
      persistGameNow(false);
      renderApp();
    };
    return;
  }

  // Civ VI Government 3-Slot Policy Card Loadout Modal
  if (policyModalOpen) {
    const slotMeta: { id: PolicySlotType; titleKey: string; color: string }[] = [
      { id: 'military', titleKey: 'policy.slot_military', color: '#dc2626' },
      { id: 'economic', titleKey: 'policy.slot_economic', color: '#ca8a04' },
      { id: 'science', titleKey: 'policy.slot_science', color: '#2563eb' },
    ];
    const sections = slotMeta
      .map((sl) => {
        const cards = POLICY_CARDS.filter((p) => p.slot === sl.id);
        return `
          <div style="display:flex;flex-direction:column;gap:5px;">
            <div style="font-size:10.5px;font-weight:900;color:${sl.color};">${ui(sl.titleKey)}</div>
            ${cards
              .map((p) => {
                const active = s.activePolicies[sl.id] === p.id;
                const locked = s.ageIndex < p.unlockAge;
                return `
                  <div class="policy-card ${sl.id} ${active ? 'active' : ''} ${locked ? 'locked' : ''}" data-pol-slot="${sl.id}" data-pol-id="${p.id}">
                    <div style="min-width:0;">
                      <div style="font-size:11.5px;font-weight:900;">${t(p.name)} ${active ? `<span style="color:#d97706;">${ui('policy.active_tag')}</span>` : ''}</div>
                      <div style="font-size:10px;color:#475569;">${t(p.desc)}</div>
                    </div>
                    <span style="font-size:9px;font-weight:800;color:${locked ? '#94a3b8' : active ? '#b45309' : '#2563eb'};white-space:nowrap;">
                      ${locked ? ui('policy.unlock_age', { age: p.unlockAge + 1 }) : active ? ui('policy.equipped') : ui('policy.equip')}
                    </span>
                  </div>`;
              })
              .join('')}
          </div>`;
      })
      .join('');

    root.innerHTML = `
      <div class="modal-mask">
        <div class="modal-card pinned-head">
          <div class="modal-head-fixed">
            <span style="font-size:14px;font-weight:900;">✦ ${ui('policy.modal_title')}</span>
            <button class="sheet-close" id="btn-close-pol">✕</button>
          </div>
          <div class="modal-scroll-body">
            ${sections}
          </div>
        </div>
      </div>`;
    document.getElementById('btn-close-pol')!.onclick = () => {
      policyModalOpen = false;
      renderModal();
      renderHudAndNav();
    };
    root.querySelectorAll<HTMLElement>('[data-pol-id]').forEach((el) => {
      el.onclick = () => {
        engine.setPolicy(el.dataset.polSlot as PolicySlotType, el.dataset.polId!);
      };
    });
    return;
  }

  if (s.recentTechUnlock) {
    const node = s.recentTechUnlock;
    root.innerHTML = `
      <div class="modal-mask">
        <div class="modal-card" style="text-align:center;border-color:#22c55e;">
          <div style="font-size:10px;color:#15803d;font-weight:900;">✦ ${ui('tech.discovery_kicker')}</div>
          <div style="font-size:18px;font-weight:900;">${t(node.name)}</div>
          <div style="font-size:12px;color:#2563eb;font-weight:800;">${t(node.mapUnlockLabel)}</div>
          <div style="font-size:11px;color:#475569;">${t(node.desc)}</div>
          <button class="btn-primary btn-green" id="btn-see-map">${ui('tech.view_map')}</button>
        </div>
      </div>`;
    document.getElementById('btn-see-map')!.onclick = () => {
      const targetSettlement: SettlementId =
        node.id === 'irrigation' || node.id === 'steam_foundry'
          ? 'granary_town'
          : node.id === 'lighthouse' || node.id === 'observatory' || node.id === 'stone_circle' || node.id === 'clay_script'
          ? 'academy_hill'
          : node.id === 'marble_ramparts' || node.id === 'flint_spears'
          ? 'fortress_north'
          : node.id === 'guild_harbor' || node.id === 'cannon_armada'
          ? 'port_east'
          : 'capital';
      const label = node.mapUnlockLabel;
      engine.clearRecentTechUnlock();
      focusSettlementOnMap(targetSettlement, label);
    };
    return;
  }

  if (detailCardUid) {
    const card = findCardAnywhere(detailCardUid);
    if (card) {
      const need = shardsNeededForLevel(card.level);
      const canUp = card.shards >= need;
      const pctOfPeak = Math.round(getAgeMultiplier(card) * 100);
      root.innerHTML = `
        <div class="modal-mask">
          <div class="modal-card pinned-head">
            <div class="modal-head-fixed">
              <span class="rarity-tag ${card.rarity}">
                ${card.isAscendedSpirit ? `SS · ${ui('card.eternal_spirit')} Lv.${card.level}` : `${card.rarity} · Lv.${card.level} · ${card.currentAge}/${card.lifespan}y (${pctOfPeak}%)`}
              </span>
              <button class="sheet-close" id="btn-close-detail">✕</button>
            </div>
            <div class="modal-scroll-body">
              <div style="display:flex;gap:11px;align-items:flex-start;">
                <img class="fullbody-showcase" src="${getFullBodyPortraitUrl(card)}" alt="${card.name.en}" />
                <div style="min-width:0;flex:1;display:flex;flex-direction:column;gap:4px;">
                  <div style="font-size:15px;font-weight:900;line-height:1.2;">${t(card.name)}</div>
                  <div style="font-size:10.5px;color:#64748b;font-weight:700;">${t(card.title)}</div>
                  ${
                    card.tags && card.tags.length > 0
                      ? `<div class="lego-tag-row">${card.tags.map((tg) => `<span class="lego-tag">#${t(tg)}</span>`).join('')}</div>`
                      : ''
                  }
                  <div style="font-size:10.5px;color:#9a5d0a;font-weight:800;margin-top:2px;">${t(card.trait.name)}</div>
                  <div style="font-size:9.5px;color:#475569;line-height:1.35;">${t(card.trait.desc)}</div>
                  <div class="bio-meta-grid" style="margin-top:3px;">
                    <div class="bio-chip"><span>${ui('card.era')}</span><strong>${t(card.eraLabel)}</strong></div>
                    <div class="bio-chip"><span>${ui('card.lifespan')}</span><strong>${ui('card.lifespan_val', { years: card.lifespan })}</strong></div>
                    <div class="bio-chip"><span>${ui('card.origin')}</span><strong>${t(REGION_NAMES[card.region].label)}</strong></div>
                    <div class="bio-chip"><span>${ui('card.peak')}</span><strong>${ui('card.peak_range', { start: card.peakStart, end: card.peakEnd })}</strong></div>
                  </div>
                </div>
              </div>
              ${
                card.milestone
                  ? `<div class="milestone-box">
                       <div style="font-size:9.5px;font-weight:900;color:#b45309;margin-bottom:2px;">✦ ${ui('card.milestone')}</div>
                       ${t(card.milestone)}
                     </div>`
                  : ''
              }
              <div class="panel-box" style="font-size:11px;color:#334155;line-height:1.48;">
                <div style="font-size:9.5px;font-weight:900;color:#64748b;margin-bottom:3px;">${ui('card.biography')}</div>
                ${t(card.bio)}
                ${card.activeSkill ? `<div style="margin-top:6px;padding-top:6px;border-top:1px solid #e5ded0;color:#b45309;font-weight:800;">✦ ${t(card.activeSkill.name)}: ${t(card.activeSkill.desc)}</div>` : ''}
              </div>
              <div class="chart-box">
                <div style="font-size:9.5px;font-weight:800;color:#64748b;margin-bottom:2px;">
                  ${ui('card.radar_legend')}
                </div>
                ${renderRadarSvg(card)}
              </div>
              <div class="chart-box">
                <div style="font-size:9.5px;font-weight:800;color:#9a5d0a;margin-bottom:2px;">${t(card.peakNote)}</div>
                ${renderAgeCurveSvg(card)}
              </div>
              ${
                card.kind !== 'citizen' && !card.isDuplicateShard
                  ? (() => {
                      const trainCost = engine.getTrainCost(card);
                      const canTrain = s.gold >= trainCost && card.level < 30;
                      return `
                        <div class="panel-box" style="display:flex;justify-content:space-between;align-items:center;gap:8px;background:#f0fdf4;border-color:#86efac;">
                          <div style="flex:1;">
                            <div style="font-size:11px;font-weight:900;color:#15803d;">${ui('card.train_title', { cur: card.level, next: card.level + 1 })}</div>
                            <div style="font-size:9.5px;color:#475569;">${ui('card.train_sub')}</div>
                          </div>
                          <button class="mini-btn green" id="btn-detail-train" ${canTrain ? '' : 'disabled'}>${ui('card.train_btn', { cost: fmtCompact(trainCost) })}</button>
                        </div>
                        <div class="panel-box" style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
                          <div style="flex:1;">
                            <div style="font-size:10.5px;font-weight:800;">${ui('card.star_title', { cur: card.shards, need })}</div>
                            <div class="micro-bar"><div class="micro-fill gold" style="width:${Math.min(100, (card.shards / need) * 100)}%"></div></div>
                          </div>
                          <button class="mini-btn gold" id="btn-detail-up" ${canUp ? '' : 'disabled'}>${ui('card.star_btn')}</button>
                        </div>`;
                    })()
                  : ''
              }
              ${
                !card.isAscendedSpirit && card.kind !== 'citizen' && !card.isDuplicateShard
                  ? `<button class="btn-ad" id="btn-extend-life" ${s.adExtendReignLeft <= 0 ? 'disabled' : ''}>
                      <span>${ui('card.extend_life')}</span>
                      <span class="ad-pill">▶ AD</span>
                    </button>`
                  : ''
              }
            </div>
          </div>
        </div>
      `;
      document.getElementById('btn-close-detail')!.onclick = () => {
        detailCardUid = null;
        renderModal();
        renderHudAndNav();
      };
      const trainBtn = document.getElementById('btn-detail-train');
      if (trainBtn) {
        trainBtn.onclick = () => {
          const before = engine.getArmyPower();
          if (engine.trainCard(card.uid)) {
            sfx.playTrainUp();
            spawnPixelBurst(198, 280, '#4ade80', ui('fx.train_lv_pop', { level: card.level }), 20);
            const diff = engine.getArmyPower() - before;
            if (diff > 0) showPowerSurge(diff);
          }
        };
      }
      const upBtn = document.getElementById('btn-detail-up');
      if (upBtn) {
        upBtn.onclick = () => {
          if (engine.upgradeCard(card.uid)) sfx.playTrainUp();
        };
      }
      const extBtn = document.getElementById('btn-extend-life');
      if (extBtn) extBtn.onclick = () => triggerAd('extend_reign', () => engine.rewardAdExtendReign(card.uid));
      return;
    }
  }

  if (crisisModalOpen && s.activeCrisis) {
    const c = s.activeCrisis;
    const isGood = c.type === 'opportunity' || c.type === 'discovery' || c.type === 'festival';
    const optHtml = c.choices
      .map((ch, idx) => {
        const seatMeta = COUNCIL_SEATS.find((x) => x.id === ch.seat)!;
        const seated = engine.getCouncilCard(ch.seat);
        const curScore = engine.getSeatScore(ch.seat);
        const req = engine.getCrisisThreshold(ch.baseThreshold);
        const chance = engine.getCrisisWinChance(ch.seat, ch.baseThreshold);
        const isStrong = curScore >= req;
        return `
          <div class="crisis-opt ${isStrong ? 'strong' : 'weak'}">
            <div style="display:flex;justify-content:space-between;align-items:center;">
              <strong style="font-size:12px;">${idx + 1}. ${t(ch.label)}</strong>
              <span style="font-size:10.5px;font-weight:900;color:${isStrong ? '#15803d' : '#dc2626'};">
                ${ui('crisis.chance', { chance })}
              </span>
            </div>
            <div style="font-size:10px;color:#475569;">
              ${ui('crisis.check_line', {
                seat: t(seatMeta.name),
                stat: t(STAT_META[seatMeta.stat].label),
                holder: seated ? t(seated.name) : ui('crisis.vacant'),
                score: curScore,
                req,
              })}
            </div>
            <div class="micro-bar"><div class="micro-fill ${isStrong ? '' : 'warn'}" style="width:${Math.min(100, (curScore / req) * 100)}%"></div></div>
            <div style="font-size:9.5px;color:#64748b;">
              ${ui('crisis.outcome_line', {
                gold: Math.round(ch.rewardGold * AGES[s.ageIndex].popMultiplier),
                packs: ch.rewardPacks,
                pop: Math.round(ch.failPopLossPct * 100),
                goldLoss: Math.round(ch.failGoldLossPct * 100),
              })}
            </div>
            <div style="display:flex;gap:6px;margin-top:2px;">
              <button class="mini-btn ${isStrong ? 'green' : 'red'}" style="flex:1;" data-crisis-do="${idx}">
                ${isStrong ? ui('crisis.execute') : ui('crisis.risk_it')}
              </button>
              ${!isStrong ? `<button class="mini-btn gold" data-swap-seat="${ch.seat}">${ui('crisis.swap_official')}</button>` : ''}
            </div>
          </div>
        `;
      })
      .join('');

    root.innerHTML = `
      <div class="modal-mask">
        <div class="modal-card pinned-head" style="border-color:${isGood ? '#f59e0b' : '#fca5a5'};">
          <div class="modal-head-fixed">
            <span style="font-size:11px;font-weight:900;color:${isGood ? '#b45309' : '#dc2626'};">${isGood ? '✦' : '!'} ${ui(isGood ? 'crisis.header_good' : 'crisis.header')}</span>
            <button class="sheet-close" id="btn-close-crisis">✕</button>
          </div>
          <div class="modal-scroll-body">
            <div style="font-size:15px;font-weight:900;">${t(c.title)}</div>
            <div style="font-size:11px;color:#475569;line-height:1.4;">${t(c.desc)}</div>
            ${optHtml}
            <button class="btn-ad" id="btn-c-ad">
              <span>${ui('crisis.ad_aid')}</span>
              <span class="ad-pill">▶ AD</span>
            </button>
          </div>
        </div>
      </div>`;
    document.getElementById('btn-close-crisis')!.onclick = () => {
      crisisModalOpen = false;
      renderModal();
      renderHudAndNav();
    };
    root.querySelectorAll<HTMLButtonElement>('[data-crisis-do]').forEach((btn) => {
      btn.onclick = () => {
        crisisModalOpen = false;
        engine.resolveCrisis(Number(btn.dataset.crisisDo) as 0 | 1);
      };
    });
    root.querySelectorAll<HTMLButtonElement>('[data-swap-seat]').forEach((btn) => {
      btn.onclick = () => {
        crisisModalOpen = false;
        pickingSeat = btn.dataset.swapSeat as CouncilSeatId;
        renderModal();
      };
    });
    document.getElementById('btn-c-ad')!.onclick = () =>
      triggerAd('crisis_aid', () => {
        crisisModalOpen = false;
        engine.rewardAdCrisisAid();
      });
    return;
  }

  // Settlement Inspect Modal with Direct City Expansion (Lv.1..10), Civ VI Adjacency & World Wonder!
  if (settlementModalId) {
    const curStId = settlementModalId;
    const meta = SETTLEMENT_META[curStId];
    const seat = COUNCIL_SEATS.find((x) => x.settlement === curStId) ?? COUNCIL_SEATS[0];
    const seated = engine.getCouncilCard(seat.id);
    const wonder = WONDERS.find((w) => w.settlement === curStId)!;
    const wonderBuilt = s.builtWonderIds.includes(wonder.id);
    const canBuildWonder = !wonderBuilt && s.ageIndex >= wonder.unlockAge && s.gold >= wonder.goldCost && s.science >= wonder.sciCost;
    const upLv = engine.getSettlementUpgradeLevel(curStId);
    const upCost = engine.getSettlementUpgradeCost(curStId);
    const canExpand = upLv < 10 && s.gold >= upCost;

    root.innerHTML = `
      <div class="modal-mask">
        <div class="modal-card pinned-head">
          <div class="modal-head-fixed">
            <span style="font-size:14px;font-weight:900;">${t(meta.name)} · Lv.${upLv}</span>
            <button class="sheet-close" id="btn-close-st">✕</button>
          </div>
          <div class="modal-scroll-body">
            <div style="font-size:11px;color:#475569;">${t(meta.desc)}</div>
            <div class="panel-box" style="background:#f0fdf4;border-color:#86efac;padding:7px 9px;">
              <div style="font-size:10px;font-weight:900;color:#15803d;">✦ ${t(meta.adjacency)}</div>
            </div>
            <div class="panel-box" style="background:linear-gradient(135deg,#fffbeb,#fef3c7);border-color:#f59e0b;display:flex;justify-content:space-between;align-items:center;gap:8px;padding:8px 10px;">
              <div style="min-width:0;">
                <div style="font-size:11px;font-weight:900;color:#b45309;">${ui('settlement.expand_title', { cur: upLv, arrow: upLv < 10 ? ` → Lv.${upLv + 1}` : '' })}</div>
                <div style="font-size:9.5px;color:#475569;">${ui('settlement.expand_sub')}</div>
              </div>
              <button class="mini-btn gold" id="btn-expand-city" ${canExpand ? '' : 'disabled'}>
                ${upLv >= 10 ? 'MAX' : `${fmtCompact(upCost)}G`}
              </button>
            </div>
            <div class="panel-box" style="background:${wonderBuilt ? '#fffbeb' : '#ffffff'};border-color:${wonderBuilt ? '#f59e0b' : '#e2d8c5'};display:flex;justify-content:space-between;align-items:center;gap:8px;">
              <div style="min-width:0;">
                <div style="font-size:10px;font-weight:900;color:#b45309;">★ ${ui('settlement.wonder_kicker')}</div>
                <div style="font-size:12px;font-weight:900;">${t(wonder.name)}</div>
                <div style="font-size:9.5px;color:#475569;">${t(wonder.desc)}</div>
                ${!wonderBuilt ? `<div style="font-size:9px;color:#64748b;margin-top:2px;">${fmtCompact(wonder.goldCost)}G · ${fmtCompact(wonder.sciCost)}S</div>` : ''}
              </div>
              <button class="mini-btn ${wonderBuilt ? 'green' : 'gold'}" id="btn-build-wonder" ${wonderBuilt || !canBuildWonder ? 'disabled' : ''}>
                ${wonderBuilt ? ui('settlement.wonder_built') : ui('settlement.wonder_build')}
              </button>
            </div>
            <div style="font-size:11px;font-weight:800;color:#9a5d0a;">${t(seat.name)} · ${t(STAT_META[seat.stat].label)} ${engine.getSeatScore(seat.id)}</div>
            ${seated ? `<div style="max-width:170px;margin:0 auto;">${renderTcgCardHtml(seated, '', true)}</div>` : `<div class="panel-box" style="font-size:11px;color:#64748b;">${ui('settlement.seat_vacant')}</div>`}
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;">
              <button class="btn-primary" id="btn-st-seat">${ui('settlement.assign_seat')}</button>
              <button class="mini-btn" id="btn-st-tech">${ui('settlement.tech_tree')}</button>
            </div>
          </div>
        </div>
      </div>`;
    document.getElementById('btn-close-st')!.onclick = () => {
      settlementModalId = null;
      renderModal();
      renderHudAndNav();
    };
    const expandBtn = document.getElementById('btn-expand-city');
    if (expandBtn) {
      expandBtn.onclick = () => {
        const before = engine.getArmyPower();
        if (engine.upgradeSettlement(curStId)) {
          sfx.playBuild();
          const newLv = engine.getSettlementUpgradeLevel(curStId);
          settlementModalId = null;
          focusSettlementOnMap(curStId, {
            en: `${meta.name.en} Expanded to Lv.${newLv}!`,
            zh: `${meta.name.zh} 扩建至 Lv.${newLv}！`,
            es: `¡${i18nT(meta.name, 'es')} expandida a Nv.${newLv}!`,
          });
          const diff = engine.getArmyPower() - before;
          if (diff > 0) showPowerSurge(diff);
        }
      };
    }
    const wBtn = document.getElementById('btn-build-wonder');
    if (wBtn) {
      wBtn.onclick = () => {
        if (engine.buildWonder(wonder.id)) {
          settlementModalId = null;
          focusSettlementOnMap(curStId, {
            en: `Wonder Built: ${wonder.name.en}!`,
            zh: `世界奇观落成：${wonder.name.zh}！`,
            es: `¡Maravilla construida: ${i18nT(wonder.name, 'es')}!`,
          });
        }
      };
    }
    document.getElementById('btn-st-seat')!.onclick = () => {
      settlementModalId = null;
      pickingSeat = seat.id;
      renderModal();
    };
    document.getElementById('btn-st-tech')!.onclick = () => {
      settlementModalId = null;
      activeTab = 'tech';
      renderApp();
    };
    wireDetailClicks(root);
    return;
  }

  if (pickingSeat) {
    const seat = COUNCIL_SEATS.find((x) => x.id === pickingSeat)!;
    const sorted = [...s.livingRoster].sort((a, b) => b.stats[seat.stat] - a.stats[seat.stat]);
    root.innerHTML = `
      <div class="modal-mask">
        <div class="modal-card pinned-head">
          <div class="modal-head-fixed">
            <span style="font-size:13px;font-weight:900;">${ui('council.pick_seat_title', { seat: t(seat.name), stat: t(STAT_META[seat.stat].label) })}</span>
            <button class="sheet-close" id="btn-close-pick">✕</button>
          </div>
          <div class="modal-scroll-body">
            <div class="tcg-grid">
              ${sorted
                .map((c) => renderTcgCardHtml(c, `<button class="mini-btn gold" style="width:100%;margin-top:2px;" data-pick="${c.uid}">${ui('council.seat_btn')}</button>`))
                .join('')}
            </div>
          </div>
        </div>
      </div>`;
    document.getElementById('btn-close-pick')!.onclick = () => {
      pickingSeat = null;
      renderModal();
      renderHudAndNav();
    };
    root.querySelectorAll<HTMLButtonElement>('[data-pick]').forEach((btn) => {
      btn.onclick = (e) => {
        e.stopPropagation();
        if (pickingSeat) engine.assignCouncil(pickingSeat, btn.dataset.pick!);
        pickingSeat = null;
        renderApp();
      };
    });
    wireDetailClicks(root);
    return;
  }

  root.innerHTML = '';
}

interface TutorialStepDef {
  selector: string;
  customRect?: { left: number; top: number; width: number; height: number };
  titleKey: string;
  bodyKey: string;
  cardPlacement: 'top' | 'bottom';
  ctaKey?: string;
}

const TUTORIAL_STEPS: TutorialStepDef[] = [
  {
    selector: '#map-stage',
    customRect: { left: 72, top: 215, width: 252, height: 210 },
    titleKey: 'tut.step1_title',
    bodyKey: 'tut.step1_body',
    cardPlacement: 'bottom',
  },
  {
    selector: '[data-tab="packs"]',
    titleKey: 'tut.step2_title',
    bodyKey: 'tut.step2_body',
    cardPlacement: 'top',
  },
  {
    selector: '[data-tab="council"]',
    titleKey: 'tut.step3_title',
    bodyKey: 'tut.step3_body',
    cardPlacement: 'top',
  },
  {
    selector: '[data-tab="tech"]',
    titleKey: 'tut.step4_title',
    bodyKey: 'tut.step4_body',
    cardPlacement: 'top',
  },
  {
    selector: '[data-tab="war"]',
    titleKey: 'tut.step5_title',
    bodyKey: 'tut.step5_body',
    cardPlacement: 'top',
  },
  {
    selector: '#btn-open-settings',
    titleKey: 'tut.step6_title',
    bodyKey: 'tut.step6_body',
    cardPlacement: 'bottom',
    ctaKey: 'tut.step6_cta',
  },
];

function renderTitleScreen(): void {
  const host = document.getElementById('title-root');
  if (!host) return;
  if (screenMode !== 'title') {
    host.innerHTML = '';
    return;
  }

  const hasSave = !!savedEnvelope;
  const sum = savedEnvelope?.summary;
  const savedAge = sum ? AGES[Math.min(AGES.length - 1, sum.ageIndex)] : AGES[0];
  const platName = getPlatformDisplayName(getGlobalLang());

  const embersHtml = Array.from({ length: 14 }, (_, i) => {
    const left = 6 + ((i * 73) % 88);
    const dur = 5.5 + (i % 5) * 1.4;
    const del = (i % 7) * 0.85;
    const dx = (i % 2 === 0 ? 1 : -1) * (14 + (i % 4) * 9);
    return `<span class="title-ember" style="left:${left}%;--dur:${dur}s;--del:${del}s;--dx:${dx}px;"></span>`;
  }).join('');

  host.innerHTML = `
    <div class="title-screen">
      <img class="title-bg-img" src="${titleCoverUrl}" alt="Chronicle Polis Cover" />
      <div class="title-vignette"></div>
      <div class="title-embers">${embersHtml}</div>

      <div class="title-top-bar">
        <span class="title-ver-pill">${ui('app.version')}</span>
        <button class="title-gear-btn" id="title-btn-settings">⚙ ${ui('title.settings')}</button>
      </div>

      <div class="title-crest-wrap">
        <div class="title-kicker">${ui('app.kicker')}</div>
        <div class="title-main">${ui('app.title')}</div>
        <div class="title-divider">✦</div>
        <div class="title-tagline">${ui('app.tagline')}</div>
      </div>

      <div class="title-bottom-dock">
        ${
          hasSave && sum
            ? `<div class="save-preview-pill">
                 <div>
                   <div style="font-size:11.5px;font-weight:900;color:#fde68a;">${ui('title.save_meta', { age: t(savedAge.name), year: sum.year })}</div>
                   <div style="font-size:9.5px;color:#cbd5e1;">${ui('title.save_detail', { cities: sum.cityCount, pop: fmtCompact(sum.population), heroes: sum.heroCount })}</div>
                 </div>
                 <span style="font-size:9px;font-weight:800;color:#86efac;">${ui('title.save_ready')}</span>
               </div>
               <button class="title-cta-primary" id="btn-continue-game">${ui('title.continue')}</button>
               <button class="title-cta-secondary" id="btn-new-game">${ui('title.new_game')}</button>`
            : `<button class="title-cta-primary" id="btn-start-game">${ui('title.start')}</button>`
        }
        <div class="title-storage-note">${ui('title.storage_note', { platform: platName })}</div>
      </div>
    </div>
  `;

  document.getElementById('title-btn-settings')!.onclick = () => {
    sfx.playClick();
    settingsModalOpen = true;
    renderModal();
  };

  const enterFreshGame = () => {
    sfx.playEraUp();
    clearSavedGame();
    userSettings.cardInspectTutDone = false;
    persistSettings();
    cardInspectGuideUid = null;
    engine.state = createInitialState();
    engine.state.timeScale = userSettings.timeScale;
    engine.state.lang = userSettings.lang;
    setGlobalLang(userSettings.lang);
    engine.recomputeDerived();
    activeTab = 'realm';
    packModalOpen = false;
    screenMode = 'game';
    tutorialStep = 0;
    persistGameNow(false);
    renderApp();
  };

  const startBtn = document.getElementById('btn-start-game');
  if (startBtn) startBtn.onclick = enterFreshGame;

  const newBtn = document.getElementById('btn-new-game');
  if (newBtn) newBtn.onclick = enterFreshGame;

  const contBtn = document.getElementById('btn-continue-game');
  if (contBtn && savedEnvelope) {
    contBtn.onclick = () => {
      sfx.playEraUp();
      engine.state = savedEnvelope!.state;
      engine.state.timeScale = userSettings.timeScale;
      engine.state.lang = userSettings.lang;
      setGlobalLang(userSettings.lang);
      engine.recomputeDerived();
      const off = computeOfflineEarnings(savedEnvelope!.savedAt, engine.getRates());
      activeTab = 'realm';
      packModalOpen = false;
      screenMode = 'game';
      if (off) {
        offlineReward = off;
      } else if (!userSettings.tutorialDone) {
        tutorialStep = 0;
      }
      persistGameNow(false);
      renderApp();
    };
  }
}

function renderTutorialOverlay(): void {
  const host = document.getElementById('tutorial-root');
  if (!host) return;

  // Contextual Spotlight: First-Pull Hero Card Dossier Guide!
  if (
    screenMode === 'game' &&
    packModalOpen &&
    cardInspectGuideUid &&
    !detailCardUid &&
    !settingsModalOpen &&
    tutorialStep < 0
  ) {
    const targetCard = findCardAnywhere(cardInspectGuideUid);
    const targetEl = document.querySelector<HTMLElement>(`#pack-modal-root [data-detail="${cardInspectGuideUid}"]`);
    if (targetCard && targetEl) {
      const appRect = document.getElementById('app')!.getBoundingClientRect();
      const trRect = targetEl.getBoundingClientRect();
      const rect = {
        left: Math.max(4, trRect.left - appRect.left - 4),
        top: Math.max(4, trRect.top - appRect.top - 4),
        width: trRect.width + 8,
        height: trRect.height + 8,
      };
      const isLowerRow = rect.top > appRect.height * 0.42;
      const cardTop = isLowerRow ? Math.max(44, rect.top - 196) : Math.min(appRect.height - 220, rect.top + rect.height + 16);
      const pointerLeft = Math.max(24, Math.min(appRect.width - 42, rect.left + rect.width / 2 - 7));
      const pointerHtml = isLowerRow
        ? `<div class="tut-pointer down" style="left:${pointerLeft - 14}px;bottom:-8px;"></div>`
        : `<div class="tut-pointer" style="left:${pointerLeft - 14}px;top:-8px;"></div>`;

      host.innerHTML = `
        <div class="tut-layer">
          <div class="tut-spotlight" style="left:${rect.left}px;top:${rect.top}px;width:${rect.width}px;height:${rect.height}px;"></div>
          <div id="tut-card-hit" style="position:absolute;left:${rect.left}px;top:${rect.top}px;width:${rect.width}px;height:${rect.height}px;cursor:pointer;z-index:3;"></div>
          <div class="tut-card" style="top:${cardTop}px;z-index:4;">
            ${pointerHtml}
            <div class="tut-head-row">
              <img class="tut-guide-avatar" src="${getHeadshotPortraitUrl(guideCard)}" alt="Guide" />
              <div style="min-width:0;flex:1;">
                <span class="tut-step-badge">${ui('tut.dossier_badge')}</span>
                <div class="tut-title">${ui('tut.dossier_title', { name: t(targetCard.name) })}</div>
              </div>
            </div>
            <div class="tut-body">
              ${ui('tut.dossier_body')}
            </div>
            <div class="tut-foot">
              <button class="tut-skip-btn" id="btn-card-tut-skip">${ui('tut.dossier_skip')}</button>
              <button class="mini-btn gold" style="padding:7px 13px;" id="btn-card-tut-open">${ui('tut.dossier_open')}</button>
            </div>
          </div>
        </div>
      `;

      const openHeroDossier = () => {
        sfx.playRareReveal(targetCard.rarity === 'SS' ? 'SS' : 'S');
        const uid = targetCard.uid;
        cardInspectGuideUid = null;
        userSettings.cardInspectTutDone = true;
        persistSettings();
        detailCardUid = uid;
        renderModal();
        renderTutorialOverlay();
      };

      document.getElementById('tut-card-hit')!.onclick = openHeroDossier;
      document.getElementById('btn-card-tut-open')!.onclick = openHeroDossier;
      document.getElementById('btn-card-tut-skip')!.onclick = () => {
        sfx.playClick();
        cardInspectGuideUid = null;
        userSettings.cardInspectTutDone = true;
        persistSettings();
        renderTutorialOverlay();
      };
      return;
    }
  }

  if (screenMode !== 'game' || tutorialStep < 0 || tutorialStep >= TUTORIAL_STEPS.length || settingsModalOpen || offlineReward) {
    host.innerHTML = '';
    return;
  }

  const step = TUTORIAL_STEPS[tutorialStep];
  const appRect = document.getElementById('app')!.getBoundingClientRect();
  let rect = step.customRect;
  if (!rect) {
    const targetEl = document.querySelector<HTMLElement>(step.selector);
    if (targetEl) {
      const trRect = targetEl.getBoundingClientRect();
      rect = {
        left: Math.max(4, trRect.left - appRect.left - 5),
        top: Math.max(4, trRect.top - appRect.top - 5),
        width: trRect.width + 10,
        height: trRect.height + 10,
      };
    } else {
      rect = { left: 100, top: 260, width: 196, height: 120 };
    }
  }

  const isLast = tutorialStep === TUTORIAL_STEPS.length - 1;
  const cardTop = step.cardPlacement === 'top' ? Math.max(88, rect.top - 208) : Math.min(appRect.height - 236, rect.top + rect.height + 18);
  const pointerLeft = Math.max(24, Math.min(appRect.width - 42, rect.left + rect.width / 2 - 7));
  const pointerHtml =
    step.cardPlacement === 'top'
      ? `<div class="tut-pointer down" style="left:${pointerLeft - 14}px;bottom:-8px;"></div>`
      : `<div class="tut-pointer" style="left:${pointerLeft - 14}px;top:-8px;"></div>`;

  const dotsHtml = TUTORIAL_STEPS.map((_, idx) => `<span class="tut-dot ${idx === tutorialStep ? 'active' : idx < tutorialStep ? 'done' : ''}"></span>`).join('');

  host.innerHTML = `
    <div class="tut-layer">
      <div class="tut-spotlight" style="left:${rect.left}px;top:${rect.top}px;width:${rect.width}px;height:${rect.height}px;"></div>
      <div class="tut-card" style="top:${cardTop}px;">
        ${pointerHtml}
        <div class="tut-head-row">
          <img class="tut-guide-avatar" src="${getHeadshotPortraitUrl(guideCard)}" alt="Guide" />
          <div style="min-width:0;flex:1;">
            <span class="tut-step-badge">${ui('tut.badge', { step: tutorialStep + 1, total: TUTORIAL_STEPS.length })}</span>
            <div class="tut-title">${ui(step.titleKey)}</div>
          </div>
        </div>
        <div class="tut-body">${ui(step.bodyKey)}</div>
        <div class="tut-foot">
          <div class="tut-dots">${dotsHtml}</div>
          <div style="display:flex;align-items:center;gap:6px;">
            <button class="tut-skip-btn" id="btn-tut-skip">${ui('tut.skip')}</button>
            <button class="mini-btn gold" style="padding:7px 14px;" id="btn-tut-next">
              ${step.ctaKey ? ui(step.ctaKey) : isLast ? ui('tut.finish') : ui('tut.next')}
            </button>
          </div>
        </div>
      </div>
    </div>
  `;

  const finishTutorial = (grantGift: boolean) => {
    const firstTime = !userSettings.tutorialDone;
    tutorialStep = -1;
    userSettings.tutorialDone = true;
    persistSettings();
    if (grantGift && firstTime) {
      sfx.playEraUp();
      engine.state.packsAvailable += 2;
      spawnPixelBurst(198, 340, '#fde047', ui('tut.gift_pop'), 28);
    } else {
      sfx.playClick();
    }
    persistGameNow(false);
    renderApp();
  };

  document.getElementById('btn-tut-skip')!.onclick = () => finishTutorial(false);
  document.getElementById('btn-tut-next')!.onclick = () => {
    if (isLast) {
      finishTutorial(true);
    } else {
      sfx.playClick();
      tutorialStep += 1;
      renderTutorialOverlay();
    }
  };
}

function renderApp(): void {
  ensureShell();
  applySafeAreaMetrics();
  renderTitleScreen();
  renderHudAndNav();
  renderMapBubbles();
  renderFxBanner();
  renderPackModal();

  const sheet = document.getElementById('sheet')!;
  const body = document.getElementById('body')!;

  if (activeTab === 'realm' || activeTab === 'packs') {
    sheet.style.display = 'none';
  } else {
    sheet.style.display = 'flex';
    if (activeTab === 'council') renderCouncilTab(body);
    else if (activeTab === 'tech') renderTechTab(body);
    else renderWarTab(body);
  }

  renderModal();
  renderTutorialOverlay();
}

// Dev bar hooks
document.getElementById('dev-age-prev')!.onclick = () => {
  engine.state.ageIndex = Math.max(0, engine.state.ageIndex - 1);
  engine.state.territoryRadius = AGES[engine.state.ageIndex].territoryRadius;
  engine.emit('full');
};
document.getElementById('dev-age-next')!.onclick = () => {
  engine.state.ageIndex = Math.min(AGES.length - 1, engine.state.ageIndex + 1);
  const a = AGES[engine.state.ageIndex];
  engine.state.population = Math.max(engine.state.population, a.reqPop + 200);
  engine.state.territoryRadius = a.territoryRadius;
  TECH_NODES.filter((n) => n.ageIndex <= engine.state.ageIndex).forEach((n) => {
    if (!engine.state.unlockedTechIds.includes(n.id)) engine.state.unlockedTechIds.push(n.id);
  });
  engine.scoutRefreshRivals(false);
  engine.state.scoutRefreshesFree = 3;
  engine.triggerFx(
    'era_up',
    { en: `ERA: ${a.name.en}`, zh: `切换预览：${a.name.zh}`, es: `ERA: ${i18nT(a.name, 'es')}` },
    a.subtitle,
    'capital'
  );
  engine.emit('full');
};
document.getElementById('dev-add-packs')!.onclick = () => {
  engine.state.packsAvailable += 10;
  engine.emit('full');
};
document.getElementById('dev-trigger-crisis')!.onclick = () => {
  engine.state.activeCrisis = CRISIS_EVENTS[Math.floor(Math.random() * CRISIS_EVENTS.length)];
  crisisModalOpen = true;
  engine.emit('full');
};
document.getElementById('dev-add-res')!.onclick = () => {
  engine.state.gold += 4000;
  engine.state.science += 4000;
  engine.state.population += 3000;
  engine.state.soldiers += 500;
  engine.addEraScore(10);
  engine.advanceAllLivingAges(10);
  engine.emit('full');
};
const devCapBtn = document.getElementById('dev-toggle-capsule');
if (devCapBtn) {
  devCapBtn.onclick = () => {
    userSettings.showCapsuleGuide = !userSettings.showCapsuleGuide;
    persistSettings();
    applySafeAreaMetrics();
  };
}
const devDay2Btn = document.getElementById('dev-sim-day2');
if (devDay2Btn) {
  devDay2Btn.onclick = () => {
    const yesterday = new Date(Date.now() - 86_400_000);
    userSettings.firstLoginDate = getLocalDateKey(yesterday);
    userSettings.day2Claimed = false;
    persistSettings();
    renderApp();
  };
}
const devSideBtn = document.getElementById('dev-sim-sidebar');
if (devSideBtn) {
  devSideBtn.onclick = () => {
    simulateWebSidebarReturn(true);
    userSettings.sidebarClaimedDate = '';
    persistSettings();
    renderApp();
  };
}

initTikTokLifecycleListeners(() => {
  renderApp();
});
void checkDesktopShortcutStatus(userSettings.desktopClaimed);
void checkSidebarSupportAndStatus().then(() => renderHudAndNav());
window.addEventListener('resize', () => applySafeAreaMetrics());

engine.subscribe((kind) => {
  if (kind === 'tick') {
    renderHudAndNav();
    renderMapBubbles();
    renderFxBanner();
    return;
  }
  scheduleAutoSave();
  renderApp();
});
window.addEventListener('pagehide', () => persistGameNow(false));
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') persistGameNow(false);
});
renderApp();

let lastTime = performance.now();
function loop(now: number): void {
  const dt = Math.min(0.1, (now - lastTime) / 1000);
  lastTime = now;
  elapsed += dt;

  const flowing = isWorldTimeFlowing();
  engine.tick(dt, flowing);

  // Periodic background auto-save every 8 seconds while playing!
  if (screenMode === 'game' && Date.now() - lastAutoSaveAt > 8000) {
    persistGameNow(false);
  }

  // Slow, organic continuous seasonal progression (~38s per season at 1x) + smooth glide on manual toggle!
  if (flowing && userSettings.seasonMode === 'auto') {
    seasonPhase = (seasonPhase + (dt * engine.state.timeScale) / 38) % 4;
  }
  if (seasonTargetDelta > 0.0005) {
    const step = Math.min(seasonTargetDelta, Math.max(dt * 0.55, seasonTargetDelta * dt * 2.2));
    seasonPhase = (seasonPhase + step) % 4;
    seasonTargetDelta -= step;
  }

  const curSeason = getCurrentSeason();
  if (curSeason !== lastSeasonKey) {
    lastSeasonKey = curSeason;
    renderHudAndNav();
  }

  if (engine.state.activeCrisis && engine.state.activeCrisis.id !== lastCrisisSoundId) {
    lastCrisisSoundId = engine.state.activeCrisis.id;
    sfx.playCrisis();
  } else if (!engine.state.activeCrisis) {
    lastCrisisSoundId = '';
  }

  if (sandboxCtx) {
    renderDioramaTerritory(sandboxCtx, continentImg, citySprites, engine.state, elapsed, panX, panY, mapZoom, getEffectiveSeasonPhase());
  }

  // Render interactive 3D Strategic Campaign War Map when browsing War tab
  if (activeTab === 'war' && !engine.state.liveBattle) {
    const wm = document.getElementById('war-map-canvas') as HTMLCanvasElement | null;
    if (wm) {
      const wctx = wm.getContext('2d')!;
      renderWarCampaignMap(wctx, continentImg, engine.state.rivalBoard, selectedFormation, engine.state.lang, elapsed);
    }
  }

  // Render live 3D Diorama Battlefield + Auto-Charging SS Spirit Ultimate Energy Bar + Layered War SFX!
  if (engine.state.liveBattle) {
    const b = engine.state.liveBattle;
    if (!b.finished && elapsed - lastBattleClashTime > 0.42) {
      lastBattleClashTime = elapsed;
      sfx.playBattleClash(b.formation);
    }
    if (b.skillUsed && !lastBattleUltPlayed) {
      lastBattleUltPlayed = true;
      sfx.playUltCast();
    }
    if (b.finished && !lastBattleFinishPlayed) {
      lastBattleFinishPlayed = true;
      if (b.won) sfx.playVictory();
      else sfx.playDefeat();
    }
    const bc = document.getElementById('battle-canvas') as HTMLCanvasElement | null;
    if (bc) {
      const bctx = bc.getContext('2d')!;
      const spImg = getPortraitImgElem(b.activeSpiritCard);
      renderDioramaBattlefield(bctx, battleArenaImg, b, engine.state.ageIndex, elapsed, spImg, engine.state.lang);
    }
    const allyBar = document.querySelector<HTMLElement>('.hp-fill-ally');
    const enemyBar = document.querySelector<HTMLElement>('.hp-fill-enemy');
    const allyTxt = document.getElementById('hp-ally-txt');
    const enemyTxt = document.getElementById('hp-enemy-txt');
    if (allyBar) allyBar.style.width = `${Math.max(0, Math.round((b.yourHp / Math.max(1, b.yourMaxHp)) * 100))}%`;
    if (enemyBar) enemyBar.style.width = `${Math.max(0, Math.round((b.enemyHp / Math.max(1, b.enemyMaxHp)) * 100))}%`;
    if (allyTxt) allyTxt.textContent = `${ui('war.ally')} ${Math.round(b.yourHp)}`;
    if (enemyTxt) enemyTxt.textContent = `${Math.round(b.enemyHp)} ${ui('war.foe')}`;

    const fill = document.getElementById('ult-energy-fill');
    const pctTxt = document.getElementById('ult-pct-txt');
    const statusTxt = document.getElementById('ult-status-txt');
    if (fill) {
      fill.style.width = `${Math.round(b.skillCharge)}%`;
      fill.className = `ult-energy-fill ${b.skillUsed ? 'fired' : ''}`;
    }
    if (pctTxt) pctTxt.textContent = `${Math.round(b.skillCharge)}%`;
    if (statusTxt && b.activeSpiritCard?.activeSkill) {
      statusTxt.textContent = b.skillUsed
        ? `✦ ${t(b.activeSpiritCard.activeSkill.name)} · ${ui('war.ult_fired')}`
        : `✦ ${t(b.activeSpiritCard.activeSkill.name)} · ${ui('war.ult_charging')}`;
    }
  } else {
    lastBattleUltPlayed = false;
    lastBattleFinishPlayed = false;
  }

  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);
