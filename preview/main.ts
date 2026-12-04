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
  PersonCard,
  PolicySlotType,
  SettlementId,
  StatKey,
  TechLane,
  TechNodeDef,
} from '../assets/scripts/core/types';
import { renderWarCampaignMap, WAR_MAP_H, WAR_MAP_W, WAR_RIVAL_NODES } from '../assets/scripts/core/warMapRenderer';
import { AdPlacement, showRewardedAd } from '../assets/scripts/cocos/TikTokMinisBridge';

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

const SEASONS: SeasonKey[] = ['spring', 'summer', 'autumn', 'winter'];
const SEASON_META: Record<SeasonKey, { zh: string; en: string; icon: string }> = {
  spring: { zh: '春', en: 'SPR', icon: '🌸' },
  summer: { zh: '夏', en: 'SUM', icon: '☀️' },
  autumn: { zh: '秋', en: 'AUT', icon: '🍁' },
  winter: { zh: '冬', en: 'WIN', icon: '❄️' },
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
sfx.setMuted(userSettings.muted);
engine.state.timeScale = userSettings.timeScale;
engine.state.lang = userSettings.lang;

let savedEnvelope: SaveEnvelope | null = loadGameEnvelope(createInitialState());
let screenMode: 'title' | 'game' = 'title';
let settingsModalOpen = false;
let confirmResetArmed = false;
let saveFeedbackMsg = '';
let offlineReward: { elapsedSec: number; gold: number; science: number; pop: number } | null = null;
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
      saveFeedbackMsg = engine.state.lang === 'zh' ? `✓ 已保存于 ${hh}:${mm}:${ss}` : `✓ Saved at ${hh}:${mm}:${ss}`;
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

function t(bi: BiText): string {
  return engine.state.lang === 'zh' ? bi.zh : bi.en;
}

function fmtCompact(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return String(Math.round(n));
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
      <text x="${peakCenter.toFixed(1)}" y="11" text-anchor="middle" font-size="8.5" fill="#b45309" font-weight="800">PEAK ${card.peakStart}–${card.peakEnd}y</text>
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
  el.textContent = customText ?? (engine.state.lang === 'zh' ? `✦ 战力飙升 ▲ +${fmtCompact(delta)}` : `✦ POWER ▲ +${fmtCompact(delta)}`);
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

function triggerAd(placement: AdPlacement, onReward: () => void): void {
  showRewardedAd(placement, onReward, (pl, done) => {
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
  });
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
  const s = engine.state;
  const phase = getLifePhase(card);
  const tagText = card.isAscendedSpirit
    ? `SS ${s.lang === 'zh' ? '英灵' : 'SPIRIT'}`
    : card.isDuplicateShard
    ? `${card.rarity} ${s.lang === 'zh' ? '碎片' : 'SHARD'}`
    : `${card.rarity}${card.kind === 'hero' ? ` Lv.${card.level}` : ''}`;

  const ageBadge = card.isDuplicateShard
    ? `<span class="tcg-age-pill shard">${s.lang === 'zh' ? '碎片+1' : 'SHARD+1'}</span>`
    : card.isAscendedSpirit
    ? `<span class="tcg-age-pill peak">${s.lang === 'zh' ? '永恒' : 'ETERNAL'}</span>`
    : phase === 'peak'
    ? `<span class="tcg-age-pill peak">${card.currentAge}y 巅峰</span>`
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
          <div class="tcg-sub">${card.isDuplicateShard ? (s.lang === 'zh' ? '自动转化为能力碎片' : 'Empowerment Shard') : t(card.title)}</div>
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
  const sMeta = SEASON_META[curSeason];
  hud.innerHTML = `
    <div class="hud-row">
      <div class="era-chip">
        <span class="era-dot ${paused ? 'paused' : ''}"></span>
        <span>${t(age.name)}</span>
        <span class="era-meta">· ${s.lang === 'zh' ? `${cityCount}城 · ${s.year}年` : `${cityCount}C · Y${s.year}`}</span>
        <span class="era-meta">· ${sMeta.icon}${s.lang === 'zh' ? sMeta.zh : sMeta.en}</span>
        ${paused ? `<span class="pause-pill">⏸</span>` : ''}
      </div>
      <div class="hud-actions">
        <button class="pill-ctrl" id="btn-open-settings" title="设置">⚙ ${s.lang === 'zh' ? '设置' : 'SET'}</button>
      </div>
    </div>
    <div class="res-strip">
      <div class="res-pill pop"><span class="rk">${s.lang === 'zh' ? '人口' : 'POP'}</span><span class="rv">${fmtCompact(s.population)}</span></div>
      <div class="res-pill gold"><span class="rk">${s.lang === 'zh' ? '金币' : 'GOLD'} +${fmtCompact(rates.goldPerSec)}</span><span class="rv">${fmtCompact(s.gold)}</span></div>
      <div class="res-pill sci"><span class="rk">${s.lang === 'zh' ? '科技' : 'SCI'} +${fmtCompact(rates.sciPerSec)}</span><span class="rv">${fmtCompact(s.science)}</span></div>
      <div class="res-pill pwr"><span class="rk">${s.lang === 'zh' ? '军力' : 'ARMY'}</span><span class="rv">${fmtCompact(pwr)}</span></div>
    </div>
  `;
  document.getElementById('btn-open-settings')!.onclick = () => {
    sfx.playClick();
    confirmResetArmed = false;
    saveFeedbackMsg = '';
    settingsModalOpen = true;
    renderModal();
    renderHudAndNav();
  };

  const dock = document.getElementById('city-dock')!;
  if (activeTab === 'realm' && !packModalOpen) {
    dock.style.display = 'flex';
    const isGolden = s.goldenAgeSec > 0;
    const eraScoreTxt = isGolden
      ? `✦ 黄金时代 ${Math.ceil(s.goldenAgeSec)}s`
      : `时代 ${s.eraScore}/${s.eraScoreTarget}`;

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
                  ? `<button class="quest-claim-btn" id="btn-claim-quest">+${q.rewardPacks}包 领奖</button>`
                  : `<button class="dock-pill" id="btn-quest-go" style="padding:3px 8px;font-size:9.5px;">前往</button>`
              }
            </div>`;
        })()
      : '';

    dock.innerHTML = `
      ${qHtml}
      <div class="map-quick-bar">
        <button class="dock-pill ${isGolden ? 'golden-pill' : ''}" id="dock-tech-jump">${eraScoreTxt}</button>
        <button class="dock-pill gold" id="dock-policy-btn">✦ 政体 3 槽</button>
      </div>
    `;
    const claimBtn = document.getElementById('btn-claim-quest');
    if (claimBtn) {
      claimBtn.onclick = () => {
        const res = engine.claimCurrentQuest();
        if (res) {
          sfx.playQuestClaim();
          spawnPixelBurst(198, 560, '#4ade80', `+${res.rewardPacks}包 +${res.rewardGold}G`, 22);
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
  const tabs: { id: MainTab; label: BiText; badge?: string; center?: boolean }[] = [
    { id: 'realm', label: { en: 'Realm', zh: '疆域' }, badge: s.activeCrisis ? '!' : undefined },
    { id: 'council', label: { en: 'Council', zh: '朝堂' } },
    { id: 'packs', label: { en: 'PACKS', zh: '抽卡' }, badge: s.packsAvailable > 0 ? String(s.packsAvailable) : undefined, center: true },
    { id: 'tech', label: { en: 'Tech', zh: '科技' }, badge: s.eurekaTechIds.some((id) => !s.unlockedTechIds.includes(id)) ? '✦' : undefined },
    { id: 'war', label: { en: 'War', zh: '征战' }, badge: s.warOrders > 0 ? `${s.warOrders}` : undefined },
  ];
  nav.innerHTML = tabs
    .map(
      (tb) => `
      <button class="nav-btn ${tb.center ? 'center-cta' : ''} ${(tb.id === 'packs' ? packModalOpen : !packModalOpen && activeTab === tb.id) ? 'active' : ''}" data-tab="${tb.id}">
        ${NAV_ICONS[tb.id]}
        <span>${t(tb.label)}</span>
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
    spawnPixelBurst(198, 360, burstCol, engine.state.lastPackJackpot ? '✦ 金光暴击！' : undefined, engine.state.lastPackJackpot ? 34 : 24);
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
            <span>✦ ${s.lang === 'zh' ? '正在撕开全人类卡包…' : 'OPENING HUMANITY PACK…'}</span>
            <span class="pause-pill">⏸ ${s.lang === 'zh' ? '时间暂停' : 'PAUSED'}</span>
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
                     <div style="font-size:11px;font-weight:900;letter-spacing:1.2px;margin-top:6px;">HUMANITY</div>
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
            <span class="pause-pill">圣坛 Lv.${s.sanctumLevel}</span>
            ${multiSum ? `<span style="font-size:11px;color:#fde68a;">${multiSum.packs}连 · ${multiSum.totalCards}张</span>` : ''}
          </div>
          <button class="sheet-close" id="btn-pack-close">✕</button>
        </div>
        ${
          s.lastPackJackpot || multiSum
            ? `<div class="${s.lastPackJackpot ? 'jackpot-ribbon' : 'multi-summary-bar'}">
                 ${s.lastPackJackpot ? '✦ 金光暴击' : ''}${s.lastPackJackpot && multiSum ? ' · ' : ''}${
                   multiSum ? `其余${multiSum.totalCards - 5}张入籍：人口+${fmtCompact(multiSum.popGain)} 兵+${fmtCompact(multiSum.soldierGain)} 金+${fmtCompact(multiSum.goldGain)}` : '史诗名臣爆率翻倍'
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
                      <div style="font-size:11px;font-weight:900;">${c.rarity === 'SS' ? (s.lang === 'zh' ? '传说 SS · 点击揭晓' : 'NEW SS · TAP!') : s.lang === 'zh' ? '历史名臣 S · 点击揭晓' : 'NEW S · TAP!'}</div>
                      <div style="font-size:8.5px;opacity:0.85;">${s.lang === 'zh' ? '0 岁肉身降世' : 'Born Age 0'}</div>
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
              ? `<button class="btn-primary" id="btn-flip-all">${s.lang === 'zh' ? '一键全部翻开 NEW S / SS' : 'REVEAL ALL NEW S / SS'}</button>`
              : `<div class="pack-btn-row-3">
                   <button class="btn-ghost" id="btn-settle-close">${s.lang === 'zh' ? '收下返回' : 'Close'}</button>
                   <button class="btn-primary btn-green" id="btn-settle-again" ${s.packsAvailable <= 0 ? 'disabled' : ''}>
                     ${s.packsAvailable > 0 ? (s.lang === 'zh' ? `再抽 1 包` : `1 Pack`) : s.lang === 'zh' ? '已用完' : 'Empty'}
                   </button>
                   <button class="btn-primary btn-jackpot" id="btn-settle-multi" ${s.packsAvailable < 2 ? 'disabled' : ''}>
                     ${s.packsAvailable >= 2 ? (s.lang === 'zh' ? `${multiBtnCount}连狂抽 ⚡` : `${multiBtnCount}× RIP ⚡`) : s.lang === 'zh' ? '不足2包' : 'Need 2+'}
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
          <span class="pause-pill">圣坛 Lv.${s.sanctumLevel}</span>
        </div>
        <button class="sheet-close" id="btn-pack-close">✕</button>
      </div>
      <div class="sanctum-box">
        <div style="display:flex;justify-content:space-between;align-items:center;font-size:10.5px;font-weight:800;color:#fef3c7;">
          <span>✦ 抽卡圣坛 Lv.${s.sanctumLevel} · 爆率 ${Math.round(rates.heroChance * 100)}%</span>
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
          <div style="font-size:9.5px;font-weight:800;letter-spacing:1.2px;opacity:0.92;margin-top:2px;">HUMANITY PACK</div>
        </div>
        <div style="width:100%;max-width:300px;display:flex;flex-direction:column;gap:5px;">
          <div style="font-size:11.5px;font-weight:800;color:#fef3c7;">
            ${s.lang === 'zh' ? `收录 ${HEROIC_SPIRITS.length} 位真实历史名臣 · 6 抽必出保底 ${s.pityCounter}/6` : `${HEROIC_SPIRITS.length} Historical Figures · Pity ${s.pityCounter}/6`}
          </div>
          <div class="pity-bar"><div class="pity-fill" style="width:${pityPct}%"></div></div>
        </div>
        <div style="display:grid;grid-template-columns:1fr 1.25fr;gap:8px;width:100%;max-width:320px;">
          <button class="btn-primary" style="padding:11px 8px;" id="btn-open-pack" ${s.packsAvailable <= 0 ? 'disabled' : ''}>
            ${s.packsAvailable > 0 ? (s.lang === 'zh' ? '撕开 1 包 · 5张' : 'OPEN 1 PACK') : s.lang === 'zh' ? '暂无卡包' : 'NO PACKS'}
          </button>
          <button class="btn-primary btn-jackpot" style="padding:11px 8px;" id="btn-open-multi" ${s.packsAvailable < 2 ? 'disabled' : ''}>
            ${s.packsAvailable >= 2 ? (s.lang === 'zh' ? `${multiRipCount}包连撕 · ${multiRipCount * 5}张 ⚡` : `${multiRipCount}× RAPID RIP ⚡`) : s.lang === 'zh' ? '2包起连撕' : 'NEED 2+ PACKS'}
          </button>
        </div>
      </div>
      <div class="pack-footer-actions">
        <button class="btn-ad dark" id="btn-ad-packs" ${s.adPackUsesLeft <= 0 ? 'disabled' : ''}>
          <span>${s.lang === 'zh' ? `TikTok 补给：+4 包全人类卡，剩 ${s.adPackUsesLeft} 次` : `Supply Drop: +4 Packs (${s.adPackUsesLeft} left)`}</span>
          <span class="ad-pill">▶ AD</span>
        </button>
        <button class="btn-ad dark" id="btn-ad-daily" ${s.dailyDoubled ? 'disabled' : ''}>
          <span>${s.dailyDoubled ? (s.lang === 'zh' ? '每日签到翻倍已领' : 'Daily Bonus Claimed') : s.lang === 'zh' ? '每日签到翻倍 · 再领 +5 包卡' : 'Double Daily Check-in → +5 Packs'}</span>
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
        ${s.lang === 'zh' ? `朝堂名臣 (${s.livingRoster.length})` : `Living (${s.livingRoster.length})`}
      </button>
      <button class="seg-btn ${councilSubTab === 'pantheon' ? 'active' : ''}" id="seg-pantheon">
        ${s.lang === 'zh' ? `SS 英灵 (${s.heroicSpirits.length})` : `Spirits (${s.heroicSpirits.length})`}
      </button>
      <button class="seg-btn ${councilSubTab === 'bonds' ? 'active' : ''}" id="seg-bonds">
        ${s.lang === 'zh' ? `羁绊图鉴 (${activeBonds.length}/${HISTORICAL_BONDS.length})` : `Bonds (${activeBonds.length}/${HISTORICAL_BONDS.length})`}
      </button>
    </div>
  `;

  const cardActionFoot = (c: PersonCard): string => {
    const need = shardsNeededForLevel(c.level);
    const trainCost = engine.getTrainCost(c);
    const canTrain = s.gold >= trainCost && c.level < 30;
    const upBtn =
      c.shards >= need
        ? `<button class="mini-btn gold" style="flex:1;" data-up="${c.uid}">${s.lang === 'zh' ? '升星' : 'STAR'}</button>`
        : '';
    const trainBtn = `<button class="mini-btn ${canTrain ? 'green' : ''}" style="flex:1;" data-train="${c.uid}" ${canTrain ? '' : 'disabled'}>${s.lang === 'zh' ? `历练 ${fmtCompact(trainCost)}G` : `Train ${fmtCompact(trainCost)}G`}</button>`;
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
              ${card ? t(card.name) : s.lang === 'zh' ? '点击委任' : 'Tap Seat'}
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
          <div style="font-size:9.5px;font-weight:900;color:#b45309;">✦ 政体政策</div>
          <div style="font-size:11px;font-weight:800;color:#18202f;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${activePolNames}</div>
        </div>
        <button class="mini-btn gold" id="btn-open-policies">换卡</button>
      </div>
      <div class="section-title">
        <span>六大官职</span>
        <button class="mini-btn gold" id="btn-auto-seat">一键委任</button>
      </div>
      <div class="council-grid">${seatsHtml}</div>
      <div class="section-title"><span>在世人物 · 巅峰/当前</span></div>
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
          <span style="color:#fde047;">发展护佑 +${spCity}%</span>
          <span style="color:#fca5a5;">战争护佑 +${spWar}%</span>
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
              ${isDone ? (s.lang === 'zh' ? '✓ 已激活' : '✓ ACTIVE') : `${ownedMembers}/${b.memberIds.length}`}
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
          <span style="font-size:11px;font-weight:900;color:#7dd3fc;">✦ 历史名臣图鉴</span>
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
        showPowerSurge(diff, diff > 0 ? undefined : '✦ 升星突破 · 全属性 +4');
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
        spawnPixelBurst(e.clientX - rect.left, e.clientY - rect.top, '#fbbf24', 'Lv+1 全属性+2', 16);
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
  const laneTitles: Record<TechLane, BiText> = {
    civic: { en: 'Civic & Cities', zh: '民生扩城' },
    science: { en: 'Science', zh: '科文奇观' },
    military: { en: 'Military', zh: '军事要塞' },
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
            ${hasEureka && !done ? `<span class="eureka-pill">✦ 尤里卡减费</span>` : ''}
            <div class="tech-icon-box">${TECH_ICONS[n.icon]}</div>
            <div style="font-size:10px;font-weight:800;line-height:1.2;">${t(n.name)}</div>
            <div style="font-size:8px;color:#2563eb;font-weight:700;line-height:1.2;">${t(n.mapUnlockLabel)}</div>
            ${!done && !hasEureka ? `<div style="font-size:7.5px;color:#b45309;line-height:1.2;">${t(n.eurekaHint)}</div>` : ''}
            <div style="font-size:8.5px;color:${done ? '#15803d' : hasEureka ? '#d97706' : '#64748b'};font-weight:800;white-space:nowrap;">
              ${done ? (s.lang === 'zh' ? '✓ 已建于大陆' : '✓ BUILT') : `${sciCost}S · ${goldCost}G`}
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
          <span>${s.lang === 'zh' ? `需人口 ${fmtCompact(age.reqPop)} · 科技 ${age.reqTechCount}` : `Req ${fmtCompact(age.reqPop)} Pop · ${age.reqTechCount} Tech`}</span>
        </div>
        <div class="tech-3col">${nodesHtml}</div>
      </div>
    `;
  }).join('');

  body.innerHTML = `<div class="tech-lane-headers">${lanes.map((l) => `<div>${t(laneTitles[l])}</div>`).join('')}</div>${bands}`;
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
          <span>${s.lang === 'zh' ? '3D 微缩沙盘战场' : '3D DIORAMA BATTLEFIELD'}</span>
          <span>${t(b.rival.name)}</span>
        </div>
        <canvas class="battle-canvas" id="battle-canvas" width="${DIORAMA_BATTLE_W}" height="${DIORAMA_BATTLE_H}"></canvas>
        <div class="hp-wrap">
          <div>
            <div id="hp-ally-txt" style="font-size:10px;font-weight:800;color:#2563eb;white-space:nowrap;">${s.lang === 'zh' ? '我军' : 'ALLY'} ${Math.round(b.yourHp)}</div>
            <div class="hp-track"><div class="hp-fill-ally" style="width:${allyPct}%"></div></div>
          </div>
          <div style="font-size:11px;font-weight:900;color:#9a5d0a;">VS</div>
          <div>
            <div id="hp-enemy-txt" style="font-size:10px;font-weight:800;color:#dc2626;text-align:right;white-space:nowrap;">${Math.round(b.enemyHp)} ${s.lang === 'zh' ? '敌军' : 'FOE'}</div>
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
                         ? `✦ ${t(b.activeSpiritCard.activeSkill.name)} · ${s.lang === 'zh' ? '已自动释放！' : 'AUTO-CAST!'}`
                         : `✦ ${t(b.activeSpiritCard.activeSkill.name)} · ${s.lang === 'zh' ? '满格自动释放' : 'AUTO AT 100%'}`
                     }
                   </span>
                   <span id="ult-pct-txt">${Math.round(b.skillCharge)}%</span>
                 </div>
                 <div class="ult-energy-track">
                   <div class="ult-energy-fill ${b.skillUsed ? 'fired' : ''}" id="ult-energy-fill" style="width:${Math.round(b.skillCharge)}%"></div>
                 </div>
               </div>`
            : `<div style="font-size:10.5px;text-align:center;color:#64748b;padding:4px;">
                ${s.lang === 'zh' ? '当前由在世大将军率军冲阵！' : 'Living Strategos leads the clash!'}
              </div>`
        }
        ${
          b.finished
            ? `<div style="padding:8px;border-radius:10px;background:${b.won ? '#f0fdf4' : '#fff5f5'};border:1px solid ${b.won ? '#86efac' : '#fca5a5'};">
                <div style="font-size:13px;font-weight:900;color:${b.won ? '#15803d' : '#b91c1c'};margin-bottom:4px;">${b.won ? (s.lang === 'zh' ? '远征大捷！' : 'VICTORY!') : s.lang === 'zh' ? '远征惜败' : 'DEFEAT'}</div>
                ${b.lines.map((l) => `<div style="font-size:11px;color:#334155;">• ${t(l)}</div>`).join('')}
              </div>
              <button class="btn-primary" id="btn-battle-close">${s.lang === 'zh' ? '返回周边战场' : 'RETURN'}</button>`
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
        ? `<span style="color:#15803d;font-weight:900;">▲ 克制 +${counterBonusPct}%</span>`
        : isLoseCounter
        ? `<span style="color:#dc2626;font-weight:900;">▼ 被克 -14%</span>`
        : `<span style="color:#64748b;">• 均势</span>`;
      return `
        <div class="rival-card-rich ${isWinCounter && !r.conquered ? 'counter-win' : ''} ${r.conquered ? 'conquered' : ''}">
          <div class="rival-crest ${r.tier}">${FORMATION_CREST_SVG[r.formation]}</div>
          <div style="min-width:0;flex:1;">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:4px;">
              <span style="font-size:12px;font-weight:900;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${t(r.name)} ${r.conquered ? '<span style="color:#15803d;">✓</span>' : ''}</span>
              <span style="font-size:9.5px;white-space:nowrap;">${counterBadge}</span>
            </div>
            <div style="font-size:10px;color:#64748b;white-space:nowrap;">${t(r.archetype)} · ${s.lang === 'zh' ? '敌方战力' : 'FOE'} <strong style="color:#dc2626">${fmtCompact(r.power)}</strong></div>
            <div class="pwr-vs-bar"><div class="pwr-vs-fill" style="width:${barPct}%"></div></div>
            <div style="font-size:9.5px;color:#b4690e;font-weight:700;margin-top:2px;white-space:nowrap;">+${r.rewardGold}G · +${r.rewardPacks}包 · +${r.rewardTributePerSec}G/s</div>
          </div>
          <button class="mini-btn ${r.conquered ? 'green' : 'red'}" data-attack="${r.id}" ${r.conquered || s.warOrders <= 0 ? 'disabled' : ''}>
            ${r.conquered ? (s.lang === 'zh' ? '已征服' : 'DONE') : s.lang === 'zh' ? '出征' : 'FIGHT'}
          </button>
        </div>`;
    })
    .join('');

  body.innerHTML = `
    <canvas class="war-map-canvas" id="war-map-canvas" width="${WAR_MAP_W}" height="${WAR_MAP_H}"></canvas>

    <div class="panel-box" style="display:flex;justify-content:space-between;align-items:center;padding:8px 10px;">
      <div>
        <div style="font-size:9.5px;color:#64748b;font-weight:700;">${s.lang === 'zh' ? '当前军力 · 主将与自动释放英灵技' : 'POWER · STRATEGOS & AUTO SS SKILL'}</div>
        <div style="font-size:16px;font-weight:900;color:#c93333;white-space:nowrap;">${fmtCompact(myPower)} <span style="font-size:11px;color:#18202f;font-weight:700;">· ${strategos ? `${t(strategos.name)} ${strategos.currentAge}y` : s.lang === 'zh' ? '边防队长' : 'Militia'}</span></div>
        <div style="font-size:9.5px;color:#7c3aed;font-weight:700;margin-top:1px;">
          ${activeSpirit?.activeSkill ? `✦ ${t(activeSpirit.activeSkill.name)} · 自动释放` : s.lang === 'zh' ? '暂无 SS 主动英灵技' : 'Passive SS War Blessing'}
        </div>
      </div>
      <div style="text-align:right;white-space:nowrap;">
        <div style="font-size:11px;font-weight:900;color:#9a5d0a;">${s.lang === 'zh' ? `军令 ${s.warOrders}/${s.maxWarOrders}` : `Orders ${s.warOrders}/${s.maxWarOrders}`}</div>
        <div style="font-size:9.5px;color:#64748b;">${s.warOrders < s.maxWarOrders ? `+1 in ${s.warOrderRegenSec}s` : s.lang === 'zh' ? '已满' : 'Full'}</div>
      </div>
    </div>

    <div class="formation-row">
      ${FORMATIONS.map((f) => `<button class="form-btn ${selectedFormation === f.id ? 'active' : ''}" data-form="${f.id}"><div>${t(f.name)}</div><div style="font-size:8.5px;color:#64748b;font-weight:600;margin-top:2px;">${t(f.desc)}</div></button>`).join('')}
    </div>

    <div class="section-title">
      <span>${s.lang === 'zh' ? '点击上方战区据点或下方敌邦直接出征' : 'TAP MAP STRONGHOLD OR CARD TO ATTACK'}</span>
      <button class="mini-btn" id="btn-scout-free" ${s.scoutRefreshesFree <= 0 ? 'disabled' : ''}>${s.lang === 'zh' ? `侦察 (${s.scoutRefreshesFree})` : `Scout (${s.scoutRefreshesFree})`}</button>
    </div>
    ${rivalsHtml}

    <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;">
      <button class="btn-ad" id="btn-ad-orders" ${s.adWarOrdersLeft <= 0 ? 'disabled' : ''}><span>${s.lang === 'zh' ? '+3 军令' : '+3 Orders'}</span><span class="ad-pill">▶ AD</span></button>
      <button class="btn-ad" id="btn-ad-scout" ${s.adScoutRefreshLeft <= 0 ? 'disabled' : ''}><span>${s.lang === 'zh' ? '刷新敌邦' : 'Refresh'}</span><span class="ad-pill">▶ AD</span></button>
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
    root.innerHTML = `<div class="modal-mask"><div class="modal-card" style="text-align:center;"><div style="font-size:10px;color:#2563eb;font-weight:800;">TIKTOK MINIS REWARDED AD</div><div style="font-size:15px;font-weight:900;margin:8px 0;">${s.lang === 'zh' ? `激励视频播放中 · ${mockAdState.secs}s` : `Playing Ad · ${mockAdState.secs}s`}</div></div></div>`;
    return;
  }

  // Offline Idle Earnings Welcome Back Modal
  if (offlineReward) {
    const rw = offlineReward;
    const mins = Math.max(1, Math.round(rw.elapsedSec / 60));
    const durTxt = mins >= 60 ? `${Math.floor(mins / 60)}小时${mins % 60}分` : `${mins}分钟`;
    root.innerHTML = `
      <div class="modal-mask">
        <div class="modal-card" style="text-align:center;border-color:#f59e0b;">
          <div style="font-size:10px;font-weight:900;color:#b45309;">✦ 欢迎回到文明大陆</div>
          <div style="font-size:18px;font-weight:900;">离线挂机收益已到账</div>
          <div style="font-size:11px;color:#64748b;">离线时长 ${durTxt}，城邦持续发展</div>
          <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin:4px 0;">
            <div class="panel-box" style="padding:8px 4px;"><div style="font-size:9px;color:#64748b;">金币</div><div style="font-size:14px;font-weight:900;color:#d97706;">+${fmtCompact(rw.gold)}</div></div>
            <div class="panel-box" style="padding:8px 4px;"><div style="font-size:9px;color:#64748b;">科技</div><div style="font-size:14px;font-weight:900;color:#2563eb;">+${fmtCompact(rw.science)}</div></div>
            <div class="panel-box" style="padding:8px 4px;"><div style="font-size:9px;color:#64748b;">人口</div><div style="font-size:14px;font-weight:900;color:#15803d;">+${fmtCompact(rw.pop)}</div></div>
          </div>
          <button class="btn-primary" id="btn-claim-offline">收下收益</button>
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

  // Unified Settings Modal (Audio / Speed / Map Zoom / Seasons / Language / Tutorial / Cross-Platform Save!)
  if (settingsModalOpen) {
    const platName = getPlatformDisplayName(s.lang);
    const savedTime = new Date(lastAutoSaveAt);
    const savedStr = `${String(savedTime.getHours()).padStart(2, '0')}:${String(savedTime.getMinutes()).padStart(2, '0')}:${String(savedTime.getSeconds()).padStart(2, '0')}`;
    const sm = userSettings.seasonMode;
    root.innerHTML = `
      <div class="modal-mask">
        <div class="modal-card pinned-head">
          <div class="modal-head-fixed">
            <span style="font-size:14px;font-weight:900;">⚙ ${s.lang === 'zh' ? '游戏设置与存档' : 'SETTINGS & SAVE'}</span>
            <button class="sheet-close" id="btn-close-set">✕</button>
          </div>
          <div class="modal-scroll-body">
            <div class="settings-group">
              <div class="settings-group-title">体验偏好</div>
              <div class="set-row">
                <div><div class="set-label">游戏音效</div><div class="set-sub">抽卡、城建、战争与交互音效</div></div>
                <div class="set-seg">
                  <button class="${!userSettings.muted ? 'active' : ''}" id="set-sfx-on">开启</button>
                  <button class="${userSettings.muted ? 'active' : ''}" id="set-sfx-off">静音</button>
                </div>
              </div>
              <div class="set-row">
                <div><div class="set-label">时间流速</div><div class="set-sub">控制年份与人物成长速度</div></div>
                <div class="set-seg">
                  <button class="${engine.state.timeScale === 1 ? 'active' : ''}" id="set-spd-1">1×</button>
                  <button class="${engine.state.timeScale === 2 ? 'active' : ''}" id="set-spd-2">2×</button>
                </div>
              </div>
              <div class="set-row">
                <div><div class="set-label">大陆视野</div><div class="set-sub">近景细看模型或全景纵览八城</div></div>
                <div class="set-seg">
                  <button class="${mapZoom >= 0.9 ? 'active' : ''}" id="set-zoom-near">近景</button>
                  <button class="${mapZoom < 0.9 ? 'active' : ''}" id="set-zoom-far">全景</button>
                </div>
              </div>
              <div class="set-row" style="flex-direction:column;align-items:stretch;gap:5px;">
                <div class="set-label">四季轮转</div>
                <div class="set-seg" style="display:grid;grid-template-columns:repeat(5,1fr);">
                  <button class="${sm === 'auto' ? 'active' : ''}" data-sm="auto">自动</button>
                  <button class="${sm === 'spring' ? 'active' : ''}" data-sm="spring">🌸春</button>
                  <button class="${sm === 'summer' ? 'active' : ''}" data-sm="summer">☀️夏</button>
                  <button class="${sm === 'autumn' ? 'active' : ''}" data-sm="autumn">🍁秋</button>
                  <button class="${sm === 'winter' ? 'active' : ''}" data-sm="winter">❄️冬</button>
                </div>
              </div>
              <div class="set-row">
                <div><div class="set-label">界面语言</div></div>
                <div class="set-seg">
                  <button class="${s.lang === 'zh' ? 'active' : ''}" id="set-lang-zh">中文</button>
                  <button class="${s.lang === 'en' ? 'active' : ''}" id="set-lang-en">EN</button>
                </div>
              </div>
            </div>

            <div class="settings-group">
              <div class="settings-group-title">数据存档 · ${platName}</div>
              <div class="set-row">
                <div>
                  <div class="set-label">自动持久化存档</div>
                  <div class="set-sub">${saveFeedbackMsg || `最近自动保存 ${savedStr}`}</div>
                </div>
                <button class="mini-btn green" id="set-save-now" ${screenMode !== 'game' ? 'disabled' : ''}>立即保存</button>
              </div>
              ${
                screenMode === 'game'
                  ? `<div style="display:flex;flex-direction:column;gap:5px;padding-top:4px;border-top:1px solid #f2ece0;">
                       <div style="display:flex;gap:6px;">
                         <button class="mini-btn" style="flex:1;" id="set-export-code">导出备份码</button>
                         <button class="mini-btn gold" style="flex:1;" id="set-import-code">导入恢复</button>
                       </div>
                       <input class="save-code-input" id="save-code-box" placeholder="点击导出生成备份码，或粘贴 CP1:... 存档码恢复" />
                     </div>`
                  : ''
              }
            </div>

            <div class="settings-group">
              <div class="settings-group-title">引导与进度</div>
              <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;">
                <button class="mini-btn gold" id="set-replay-tut" ${screenMode !== 'game' ? 'disabled' : ''}>重温新手引导</button>
                <button class="mini-btn" id="set-go-title" ${screenMode !== 'game' ? 'disabled' : ''}>返回启动封面</button>
              </div>
              <button class="mini-btn red" style="width:100%;" id="set-reset-save">
                ${confirmResetArmed ? '再次点击确认清空存档并重启' : '清空存档 · 开启新纪元'}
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
    document.getElementById('set-lang-zh')!.onclick = () => {
      sfx.playClick();
      userSettings.lang = 'zh';
      persistSettings();
      engine.setLang('zh');
    };
    document.getElementById('set-lang-en')!.onclick = () => {
      sfx.playClick();
      userSettings.lang = 'en';
      persistSettings();
      engine.setLang('en');
    };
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
        saveFeedbackMsg = '✓ 存档码已生成并复制';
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
          engine.recomputeDerived();
          savedEnvelope = loadGameEnvelope(createInitialState());
          saveFeedbackMsg = '✓ 存档导入恢复成功！';
          settingsModalOpen = false;
          renderApp();
        } else {
          saveFeedbackMsg = '✕ 存档码无效，请检查完整复制';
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
    const slotMeta: { id: PolicySlotType; title: BiText; color: string }[] = [
      { id: 'military', title: { en: 'Military Policy (Red)', zh: '军事政策槽 · 红卡' }, color: '#dc2626' },
      { id: 'economic', title: { en: 'Economic Policy (Yellow)', zh: '经济政策槽 · 黄卡' }, color: '#ca8a04' },
      { id: 'science', title: { en: 'Science & Spirit Policy (Blue)', zh: '科文政策槽 · 蓝卡' }, color: '#2563eb' },
    ];
    const sections = slotMeta
      .map((sl) => {
        const cards = POLICY_CARDS.filter((p) => p.slot === sl.id);
        return `
          <div style="display:flex;flex-direction:column;gap:5px;">
            <div style="font-size:10.5px;font-weight:900;color:${sl.color};">${t(sl.title)}</div>
            ${cards
              .map((p) => {
                const active = s.activePolicies[sl.id] === p.id;
                const locked = s.ageIndex < p.unlockAge;
                return `
                  <div class="policy-card ${sl.id} ${active ? 'active' : ''} ${locked ? 'locked' : ''}" data-pol-slot="${sl.id}" data-pol-id="${p.id}">
                    <div style="min-width:0;">
                      <div style="font-size:11.5px;font-weight:900;">${t(p.name)} ${active ? '<span style="color:#d97706;">✓ 生效中</span>' : ''}</div>
                      <div style="font-size:10px;color:#475569;">${t(p.desc)}</div>
                    </div>
                    <span style="font-size:9px;font-weight:800;color:${locked ? '#94a3b8' : active ? '#b45309' : '#2563eb'};white-space:nowrap;">
                      ${locked ? `第${p.unlockAge + 1}纪元解锁` : active ? '当前装配' : '点击换上'}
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
            <span style="font-size:14px;font-weight:900;">✦ ${s.lang === 'zh' ? '政体政策卡组 · 自由流派切换' : 'GOVERNMENT POLICY DECK'}</span>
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
          <div style="font-size:10px;color:#15803d;font-weight:900;">✦ ${s.lang === 'zh' ? '科技突破 · 时代分 +4' : 'TECH DISCOVERY · +4 ERA SCORE'}</div>
          <div style="font-size:18px;font-weight:900;">${t(node.name)}</div>
          <div style="font-size:12px;color:#2563eb;font-weight:800;">${t(node.mapUnlockLabel)}</div>
          <div style="font-size:11px;color:#475569;">${t(node.desc)}</div>
          <button class="btn-primary btn-green" id="btn-see-map">${s.lang === 'zh' ? '前往大陆地图观看特效' : 'VIEW ON CONTINENT MAP'}</button>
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
                ${card.isAscendedSpirit ? `SS · ${s.lang === 'zh' ? '永久英灵' : 'ETERNAL SPIRIT'} Lv.${card.level}` : `${card.rarity} · Lv.${card.level} · ${card.currentAge}/${card.lifespan}y (${pctOfPeak}%)`}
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
                    <div class="bio-chip"><span>${s.lang === 'zh' ? '生卒年代' : 'ERA'}</span><strong>${t(card.eraLabel)}</strong></div>
                    <div class="bio-chip"><span>${s.lang === 'zh' ? '真实寿数' : 'LIFESPAN'}</span><strong>${s.lang === 'zh' ? `享年 ${card.lifespan} 岁` : `${card.lifespan}y`}</strong></div>
                    <div class="bio-chip"><span>${s.lang === 'zh' ? '文明圈' : 'ORIGIN'}</span><strong>${t(REGION_NAMES[card.region].label)}</strong></div>
                    <div class="bio-chip"><span>${s.lang === 'zh' ? '成名巅峰' : 'PEAK'}</span><strong>${card.peakStart}–${card.peakEnd}${s.lang === 'zh' ? '岁' : 'y'}</strong></div>
                  </div>
                </div>
              </div>
              ${
                card.milestone
                  ? `<div class="milestone-box">
                       <div style="font-size:9.5px;font-weight:900;color:#b45309;margin-bottom:2px;">✦ ${s.lang === 'zh' ? '人生高光时刻' : 'HISTORICAL MILESTONE'}</div>
                       ${t(card.milestone)}
                     </div>`
                  : ''
              }
              <div class="panel-box" style="font-size:11px;color:#334155;line-height:1.48;">
                <div style="font-size:9.5px;font-weight:900;color:#64748b;margin-bottom:3px;">${s.lang === 'zh' ? '生平列传' : 'BIOGRAPHY'}</div>
                ${t(card.bio)}
                ${card.activeSkill ? `<div style="margin-top:6px;padding-top:6px;border-top:1px solid #e5ded0;color:#b45309;font-weight:800;">✦ ${t(card.activeSkill.name)}：${t(card.activeSkill.desc)}</div>` : ''}
              </div>
              <div class="chart-box">
                <div style="font-size:9.5px;font-weight:800;color:#64748b;margin-bottom:2px;">
                  ${s.lang === 'zh' ? '六维雷达 · 实线为主属性巅峰，灰虚线为当前岁数战力' : '6-STAT RADAR · Bright = Peak · Gray = Current'}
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
                            <div style="font-size:11px;font-weight:900;color:#15803d;">${s.lang === 'zh' ? `金币历练升级 · Lv.${card.level} → Lv.${card.level + 1}` : `Gold Training · Lv.${card.level} → ${card.level + 1}`}</div>
                            <div style="font-size:9.5px;color:#475569;">${s.lang === 'zh' ? '立即提升全部六维上限 +2，战力与产出立涨' : 'Instantly adds +2 to all 6 peak stats!'}</div>
                          </div>
                          <button class="mini-btn green" id="btn-detail-train" ${canTrain ? '' : 'disabled'}>${s.lang === 'zh' ? `历练 ${fmtCompact(trainCost)}G` : `${fmtCompact(trainCost)}G`}</button>
                        </div>
                        <div class="panel-box" style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
                          <div style="flex:1;">
                            <div style="font-size:10.5px;font-weight:800;">${s.lang === 'zh' ? `碎片升星 · 强化碎片 ${card.shards}/${need}` : `Star Up · Shards ${card.shards}/${need}`}</div>
                            <div class="micro-bar"><div class="micro-fill gold" style="width:${Math.min(100, (card.shards / need) * 100)}%"></div></div>
                          </div>
                          <button class="mini-btn gold" id="btn-detail-up" ${canUp ? '' : 'disabled'}>${s.lang === 'zh' ? '升星' : 'STAR UP'}</button>
                        </div>`;
                    })()
                  : ''
              }
              ${
                !card.isAscendedSpirit && card.kind !== 'citizen' && !card.isDuplicateShard
                  ? `<button class="btn-ad" id="btn-extend-life" ${s.adExtendReignLeft <= 0 ? 'disabled' : ''}>
                      <span>${s.lang === 'zh' ? `延年续命：寿命 +15 载，巅峰期 +10 载` : `Extend Lifespan +15y & Peak +10y`}</span>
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
            spawnPixelBurst(198, 280, '#4ade80', `Lv.${card.level} 全属性+2`, 20);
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
                ${s.lang === 'zh' ? `成功率 ${chance}%` : `${chance}% Chance`}
              </span>
            </div>
            <div style="font-size:10px;color:#475569;">
              ${s.lang === 'zh'
                ? `检定岗位：【${seatMeta.name.zh}】的【${STAT_META[seatMeta.stat].label.zh}】 · 当前：${seated ? `${seated.name.zh} ${curScore}` : `空缺 ${curScore}`} / 需达 ${req}`
                : `Check: ${seatMeta.name.en} [${STAT_META[seatMeta.stat].label.en}] · Now ${curScore} / Need ${req}`}
            </div>
            <div class="micro-bar"><div class="micro-fill ${isStrong ? '' : 'warn'}" style="width:${Math.min(100, (curScore / req) * 100)}%"></div></div>
            <div style="font-size:9.5px;color:#64748b;">
              ${s.lang === 'zh'
                ? `成功：+${Math.round(ch.rewardGold * AGES[s.ageIndex].popMultiplier)}G +${ch.rewardPacks}包 ｜ 失败：损失 ${Math.round(ch.failPopLossPct * 100)}% 人口与 ${Math.round(ch.failGoldLossPct * 100)}% 金币`
                : `Win: +${Math.round(ch.rewardGold * AGES[s.ageIndex].popMultiplier)}G +${ch.rewardPacks}P | Fail: -${Math.round(ch.failPopLossPct * 100)}% Pop`}
            </div>
            <div style="display:flex;gap:6px;margin-top:2px;">
              <button class="mini-btn ${isStrong ? 'green' : 'red'}" style="flex:1;" data-crisis-do="${idx}">
                ${isStrong ? (s.lang === 'zh' ? '立即执行' : 'EXECUTE') : s.lang === 'zh' ? '强行执行 · 高风险' : 'RISK IT'}
              </button>
              ${!isStrong ? `<button class="mini-btn gold" data-swap-seat="${ch.seat}">${s.lang === 'zh' ? '先换官员' : 'Swap Official'}</button>` : ''}
            </div>
          </div>
        `;
      })
      .join('');

    root.innerHTML = `
      <div class="modal-mask">
        <div class="modal-card pinned-head" style="border-color:#fca5a5;">
          <div class="modal-head-fixed">
            <span style="font-size:11px;font-weight:900;color:#dc2626;">! ${s.lang === 'zh' ? '重大危机 · 请核对负责官职属性' : 'MAJOR CRISIS · CHECK SEAT'}</span>
            <button class="sheet-close" id="btn-close-crisis">✕</button>
          </div>
          <div class="modal-scroll-body">
            <div style="font-size:15px;font-weight:900;">${t(c.title)}</div>
            <div style="font-size:11px;color:#475569;line-height:1.4;">${t(c.desc)}</div>
            ${optHtml}
            <button class="btn-ad" id="btn-c-ad">
              <span>${s.lang === 'zh' ? '紧急援助：看广告 100% 平息并获赠 1 卡包' : 'Emergency Aid: 100% Resolve +1 Pack'}</span>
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
                <div style="font-size:11px;font-weight:900;color:#b45309;">▲ 重镇扩建 Lv.${upLv}${upLv < 10 ? ` → Lv.${upLv + 1}` : ''}</div>
                <div style="font-size:9.5px;color:#475569;">规模扩大 · 产出跃升</div>
              </div>
              <button class="mini-btn gold" id="btn-expand-city" ${canExpand ? '' : 'disabled'}>
                ${upLv >= 10 ? 'MAX' : `${fmtCompact(upCost)}G`}
              </button>
            </div>
            <div class="panel-box" style="background:${wonderBuilt ? '#fffbeb' : '#ffffff'};border-color:${wonderBuilt ? '#f59e0b' : '#e2d8c5'};display:flex;justify-content:space-between;align-items:center;gap:8px;">
              <div style="min-width:0;">
                <div style="font-size:10px;font-weight:900;color:#b45309;">★ ${s.lang === 'zh' ? '城市专属世界奇观' : 'CITY WORLD WONDER'}</div>
                <div style="font-size:12px;font-weight:900;">${t(wonder.name)}</div>
                <div style="font-size:9.5px;color:#475569;">${t(wonder.desc)}</div>
                ${!wonderBuilt ? `<div style="font-size:9px;color:#64748b;margin-top:2px;">${fmtCompact(wonder.goldCost)}G · ${fmtCompact(wonder.sciCost)}S</div>` : ''}
              </div>
              <button class="mini-btn ${wonderBuilt ? 'green' : 'gold'}" id="btn-build-wonder" ${wonderBuilt || !canBuildWonder ? 'disabled' : ''}>
                ${wonderBuilt ? (s.lang === 'zh' ? '已建成' : 'BUILT') : s.lang === 'zh' ? '建造奇观' : 'BUILD'}
              </button>
            </div>
            <div style="font-size:11px;font-weight:800;color:#9a5d0a;">${t(seat.name)} · ${t(STAT_META[seat.stat].label)} ${engine.getSeatScore(seat.id)}</div>
            ${seated ? `<div style="max-width:170px;margin:0 auto;">${renderTcgCardHtml(seated, '', true)}</div>` : `<div class="panel-box" style="font-size:11px;color:#64748b;">${s.lang === 'zh' ? '该重镇主官空缺，建议委任处于巅峰期的官员。' : 'Seat currently vacant.'}</div>`}
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;">
              <button class="btn-primary" id="btn-st-seat">${s.lang === 'zh' ? '委任主官' : 'Assign Seat'}</button>
              <button class="mini-btn" id="btn-st-tech">${s.lang === 'zh' ? '查看科技树' : 'Tech Tree'}</button>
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
          focusSettlementOnMap(curStId, { en: `${meta.name.en} Expanded to Lv.${newLv}!`, zh: `${meta.name.zh} 扩建至 Lv.${newLv}！` });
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
          focusSettlementOnMap(curStId, { en: `Wonder Built: ${wonder.name.en}!`, zh: `世界奇观落成：${wonder.name.zh}！` });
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
            <span style="font-size:13px;font-weight:900;">${s.lang === 'zh' ? `委任：${seat.name.zh} · 看重 ${STAT_META[seat.stat].label.zh}` : `Seat ${seat.name.en} · ${STAT_META[seat.stat].label.en}`}</span>
            <button class="sheet-close" id="btn-close-pick">✕</button>
          </div>
          <div class="modal-scroll-body">
            <div class="tcg-grid">
              ${sorted
                .map((c) => renderTcgCardHtml(c, `<button class="mini-btn gold" style="width:100%;margin-top:2px;" data-pick="${c.uid}">${s.lang === 'zh' ? '委任' : 'SEAT'}</button>`))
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
  title: string;
  body: string;
  cardPlacement: 'top' | 'bottom';
  ctaLabel?: string;
}

const TUTORIAL_STEPS: TutorialStepDef[] = [
  {
    selector: '#map-stage',
    customRect: { left: 72, top: 215, width: 252, height: 210 },
    title: '欢迎执掌微缩文明大陆',
    body: '拖动屏幕可自由巡游 8 座风貌各异的 3D 城邦，轻点草地或气泡即可收获金币、人口与科技；点击城镇还可扩建规模与建造奇观。',
    cardPlacement: 'bottom',
  },
  {
    selector: '[data-tab="packs"]',
    title: '核心爽点 · 撕开全人类卡包',
    body: '点击金色「抽卡」招募 226 位真实历史名臣与千万种乐高平民。支持 5 包连撕与随机金光暴击，每抽 1 张牌圣坛都会升级永久涨爆率！',
    cardPlacement: 'top',
  },
  {
    selector: '[data-tab="council"]',
    title: '朝堂委任、历练与历史羁绊',
    body: '新抽出的历史人物 0 岁降生、随年份步入巅峰。在「朝堂」委任六大官职、花金币历练升级，点亮名臣羁绊还能永久强化帝国！',
    cardPlacement: 'top',
  },
  {
    selector: '[data-tab="tech"]',
    title: '三轨科技与城镇二阶进化',
    body: '在「科技」点亮民生、科文、军事里程碑，达成尤里卡条件费用立减 40%，让西原风车、观星学城、北隘堡与海港进化为宏伟二阶建筑！',
    cardPlacement: 'top',
  },
  {
    selector: '[data-tab="war"]',
    title: '阵型克制与 3D 沙盘征战',
    body: '在「征战」用重盾、铁骑、弓炮克制周边敌邦赢取卡包与永久贡赋；SS 传奇寿终化灵后，还会在战场满能自动释放全屏英灵大招！',
    cardPlacement: 'top',
  },
  {
    selector: '#btn-open-settings',
    title: '一切设置与跨端自动存档',
    body: '地图下方连环目标随时送卡包；倍速、音效、四季切换、全景视野、重温引导与本地/小游戏存档都在右上角「⚙ 设置」里。',
    cardPlacement: 'bottom',
    ctaLabel: '领取 +2 卡包启程 ✦',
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
  const platName = getPlatformDisplayName(userSettings.lang);

  const embersHtml = Array.from({ length: 14 }, (_, i) => {
    const left = 6 + ((i * 73) % 88);
    const dur = 5.5 + (i % 5) * 1.4;
    const del = (i % 7) * 0.85;
    const dx = ((i % 2 === 0 ? 1 : -1) * (14 + (i % 4) * 9));
    return `<span class="title-ember" style="left:${left}%;--dur:${dur}s;--del:${del}s;--dx:${dx}px;"></span>`;
  }).join('');

  host.innerHTML = `
    <div class="title-screen">
      <img class="title-bg-img" src="${titleCoverUrl}" alt="Chronicle Polis Cover" />
      <div class="title-vignette"></div>
      <div class="title-embers">${embersHtml}</div>

      <div class="title-top-bar">
        <span class="title-ver-pill">v1.0 · 正式版</span>
        <button class="title-gear-btn" id="title-btn-settings">⚙ 设置</button>
      </div>

      <div class="title-crest-wrap">
        <div class="title-kicker">CHRONICLE POLIS</div>
        <div class="title-main">文明群星</div>
        <div class="title-divider">✦</div>
        <div class="title-tagline">微缩大陆史诗 · 人类群星卡池</div>
      </div>

      <div class="title-bottom-dock">
        ${
          hasSave && sum
            ? `<div class="save-preview-pill">
                 <div>
                   <div style="font-size:11.5px;font-weight:900;color:#fde68a;">${savedAge.name.zh} · 第 ${sum.year} 年</div>
                   <div style="font-size:9.5px;color:#cbd5e1;">${sum.cityCount} 座重镇 · 人口 ${fmtCompact(sum.population)} · 图鉴 ${sum.heroCount} 位</div>
                 </div>
                 <span style="font-size:9px;font-weight:800;color:#86efac;">● 存档就绪</span>
               </div>
               <button class="title-cta-primary" id="btn-continue-game">继 续 文 明</button>
               <button class="title-cta-secondary" id="btn-new-game">开启新纪元</button>`
            : `<button class="title-cta-primary" id="btn-start-game">开 启 文 明 之 旅</button>`
        }
        <div class="title-storage-note">${platName} · 自动保存进度</div>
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
      const tr = targetEl.getBoundingClientRect();
      const rect = {
        left: Math.max(4, tr.left - appRect.left - 4),
        top: Math.max(4, tr.top - appRect.top - 4),
        width: tr.width + 8,
        height: tr.height + 8,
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
                <span class="tut-step-badge">✦ 史官秘录 · 发现历史名臣</span>
                <div class="tut-title">轻点查看【${t(targetCard.name)}】生平档案</div>
              </div>
            </div>
            <div class="tut-body">
              每位历史名臣与随机平民都藏有专属全身立绘、真实生卒年代、人生高光列传、六维雷达与成长巅峰曲线，直接点击高亮卡牌即可翻阅！
            </div>
            <div class="tut-foot">
              <button class="tut-skip-btn" id="btn-card-tut-skip">稍后再看</button>
              <button class="mini-btn gold" style="padding:7px 13px;" id="btn-card-tut-open">翻阅档案 →</button>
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
      const tr = targetEl.getBoundingClientRect();
      rect = {
        left: Math.max(4, tr.left - appRect.left - 5),
        top: Math.max(4, tr.top - appRect.top - 5),
        width: tr.width + 10,
        height: tr.height + 10,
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
            <span class="tut-step-badge">首席史官引导 · ${tutorialStep + 1} / ${TUTORIAL_STEPS.length}</span>
            <div class="tut-title">${step.title}</div>
          </div>
        </div>
        <div class="tut-body">${step.body}</div>
        <div class="tut-foot">
          <div class="tut-dots">${dotsHtml}</div>
          <div style="display:flex;align-items:center;gap:6px;">
            <button class="tut-skip-btn" id="btn-tut-skip">跳过</button>
            <button class="mini-btn gold" style="padding:7px 14px;" id="btn-tut-next">
              ${step.ctaLabel ?? (isLast ? '开始征程' : '下一步 →')}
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
      spawnPixelBurst(198, 340, '#fde047', '+2 新手启程卡包！', 28);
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
  engine.triggerFx('era_up', { en: `ERA: ${a.name.en}`, zh: `切换预览：${a.name.zh}` }, a.subtitle, 'capital');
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
      renderDioramaBattlefield(bctx, battleArenaImg, b, engine.state.ageIndex, elapsed, spImg);
    }
    const allyBar = document.querySelector<HTMLElement>('.hp-fill-ally');
    const enemyBar = document.querySelector<HTMLElement>('.hp-fill-enemy');
    const allyTxt = document.getElementById('hp-ally-txt');
    const enemyTxt = document.getElementById('hp-enemy-txt');
    if (allyBar) allyBar.style.width = `${Math.max(0, Math.round((b.yourHp / Math.max(1, b.yourMaxHp)) * 100))}%`;
    if (enemyBar) enemyBar.style.width = `${Math.max(0, Math.round((b.enemyHp / Math.max(1, b.enemyMaxHp)) * 100))}%`;
    if (allyTxt) allyTxt.textContent = `${engine.state.lang === 'zh' ? '我军' : 'ALLY'} ${Math.round(b.yourHp)}`;
    if (enemyTxt) enemyTxt.textContent = `${Math.round(b.enemyHp)} ${engine.state.lang === 'zh' ? '敌军' : 'FOE'}`;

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
        ? `✦ ${t(b.activeSpiritCard.activeSkill.name)} · ${engine.state.lang === 'zh' ? '已自动释放！' : 'AUTO-CAST!'}`
        : `✦ ${t(b.activeSpiritCard.activeSkill.name)} · ${engine.state.lang === 'zh' ? '满格自动释放' : 'AUTO AT 100%'}`;
    }
  } else {
    lastBattleUltPlayed = false;
    lastBattleFinishPlayed = false;
  }

  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);
