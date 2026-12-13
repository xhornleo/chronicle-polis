import { AGES, BOSS_TRAITS, GREAT_EMPIRES, TECH_NODES } from './gameData';
import { DEFAULT_LANG, normalizeLang, tr } from './i18n';
import { BossTraitId, GameState, Lang, RivalPolisDef } from './types';

const EMPIRE_TRAIT_BY_ID = new Map(GREAT_EMPIRES.map((e) => [e.id, e.bossTrait]));

/**
 * Web Persistent Storage Adapter (`localStorage` with in-memory fallback for tests/SSR).
 * Includes strict schema sanitization, v1->v2 tech migration, 7-day daily check-in,
 * offline idle rewards, and UTF-8 Base64 save export/import.
 */

export const SAVE_KEY = 'chronicle_polis_save_v1';
export const SETTINGS_KEY = 'chronicle_polis_settings_v1';
export const SAVE_SCHEMA_VERSION = 2;

const LEGACY_V1_TECH_MAP: Record<string, string> = {
  guild_harbor: 'silk_highways',
  steam_foundry: 'guild_charters',
  printing_press: 'scholastic_abbey',
  cannon_armada: 'steel_chivalry',
};

const VALID_TECH_IDS = new Set(TECH_NODES.map((n) => n.id));
const memoryFallback = new Map<string, string>();
let localStorageWriteFailed = false;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function getLocalDateKey(now = new Date()): string {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

export const getTodayDateKey = getLocalDateKey;

export function diffCalendarDays(fromKey: string | null | undefined, toKey: string): number | null {
  if (!fromKey || !DATE_RE.test(fromKey) || !DATE_RE.test(toKey)) return null;
  const [fy, fm, fd] = fromKey.split('-').map(Number);
  const [ty, tm, td] = toKey.split('-').map(Number);
  return Math.floor(Date.UTC(ty, tm - 1, td) / 86_400_000) - Math.floor(Date.UTC(fy, fm - 1, fd) / 86_400_000);
}

function migrateTechIdList(ids: unknown, fromVersion: number): string[] {
  if (!Array.isArray(ids)) return [];
  const out: string[] = [];
  const seen = new Set<string>();
  for (const raw of ids) {
    if (typeof raw !== 'string') continue;
    const mapped = fromVersion < 2 ? (LEGACY_V1_TECH_MAP[raw] ?? raw) : raw;
    if (VALID_TECH_IDS.has(mapped) && !seen.has(mapped)) {
      seen.add(mapped);
      out.push(mapped);
    }
  }
  return out;
}

const safeNum = (v: unknown, fb: number, min = 0): number => {
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? Math.max(min, n) : fb;
};

const safeInt = (v: unknown, fb: number, min = 0, max = Number.MAX_SAFE_INTEGER): number => {
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, Math.floor(n))) : fb;
};

const strList = (v: unknown, fb: string[]): string[] =>
  Array.isArray(v) ? Array.from(new Set(v.filter((x): x is string => typeof x === 'string'))) : fb;

export function sanitizeGameState(raw: Partial<GameState>, fresh: GameState, fromVersion = SAVE_SCHEMA_VERSION): GameState {
  const livingRoster = Array.isArray(raw.livingRoster) ? raw.livingRoster.filter((c) => Boolean(c && typeof c.uid === 'string')) : fresh.livingRoster;
  const heroicSpirits = Array.isArray(raw.heroicSpirits) ? raw.heroicSpirits.filter((c) => Boolean(c && typeof c.uid === 'string')) : fresh.heroicSpirits;
  const livingUids = new Set(livingRoster.map((c) => c.uid));

  const councilSrc = raw.council && typeof raw.council === 'object' ? raw.council : fresh.council;
  const council = { ...fresh.council };
  const usedCouncil = new Set<string>();
  (Object.keys(council) as Array<keyof GameState['council']>).forEach((k) => {
    const uid = councilSrc[k];
    if (typeof uid === 'string' && livingUids.has(uid) && !usedCouncil.has(uid)) {
      council[k] = uid;
      usedCouncil.add(uid);
    } else {
      council[k] = null;
    }
  });

  const settlementLevels = { ...fresh.settlementLevels, ...(raw.settlementLevels ?? {}) };
  (Object.keys(settlementLevels) as Array<keyof GameState['settlementLevels']>).forEach((k) => {
    settlementLevels[k] = safeInt(settlementLevels[k], fresh.settlementLevels[k], 0, 10);
  });

  const settlementUpgrades = { ...fresh.settlementUpgrades, ...(raw.settlementUpgrades ?? {}) };
  (Object.keys(settlementUpgrades) as Array<keyof GameState['settlementUpgrades']>).forEach((k) => {
    settlementUpgrades[k] = safeInt(settlementUpgrades[k], fresh.settlementUpgrades[k], 1, 10);
  });

  const maxWarOrders = safeInt(raw.maxWarOrders, fresh.maxWarOrders, 1, 20);
  const popCap = safeNum(raw.popCap, fresh.popCap, 1);

  return {
    ...fresh,
    ...raw,
    ageIndex: safeInt(raw.ageIndex, fresh.ageIndex, 0, AGES.length - 1),
    lang: normalizeLang(raw.lang ?? fresh.lang),
    year: safeNum(raw.year, fresh.year, 0),
    timeScale: raw.timeScale === 2 ? 2 : 1,
    gold: safeNum(raw.gold, fresh.gold),
    science: safeNum(raw.science, fresh.science),
    culture: safeNum(raw.culture, fresh.culture),
    population: Math.min(popCap, safeNum(raw.population, fresh.population)),
    popCap,
    soldiers: safeNum(raw.soldiers, fresh.soldiers),
    packsAvailable: safeInt(raw.packsAvailable, fresh.packsAvailable),
    onlinePackChargeSec: safeNum(raw.onlinePackChargeSec, fresh.onlinePackChargeSec),
    onlinePacksReady: safeInt(raw.onlinePacksReady, fresh.onlinePacksReady, 0, 20),
    warOrders: safeInt(raw.warOrders, fresh.warOrders, 0, maxWarOrders + 99),
    maxWarOrders,
    warOrderRegenSec: safeInt(raw.warOrderRegenSec, fresh.warOrderRegenSec, 0, 3600),
    eraScore: safeNum(raw.eraScore, fresh.eraScore),
    eraScoreTarget: safeNum(raw.eraScoreTarget, fresh.eraScoreTarget, 1),
    goldenAgeProgress: safeNum(raw.goldenAgeProgress, fresh.goldenAgeProgress),
    goldenAgeTarget: safeNum(raw.goldenAgeTarget, fresh.goldenAgeTarget, 50),
    happinessFestivalSec: safeNum(raw.happinessFestivalSec, fresh.happinessFestivalSec),
    greatEmpiresDefeated: safeInt(raw.greatEmpiresDefeated, fresh.greatEmpiresDefeated),
    unlockedCivPolicyIds: strList(raw.unlockedCivPolicyIds, fresh.unlockedCivPolicyIds),
    victoryClaimedIds: strList(raw.victoryClaimedIds, fresh.victoryClaimedIds) as GameState['victoryClaimedIds'],
    victoryBannerId: null,
    cityFocus: { ...fresh.cityFocus, ...(raw.cityFocus ?? {}) },
    cityProjectCdSec: { ...fresh.cityProjectCdSec, ...(raw.cityProjectCdSec ?? {}) },
    sanctumLevel: safeInt(raw.sanctumLevel, fresh.sanctumLevel, 1, 15),
    sanctumXp: safeInt(raw.sanctumXp, fresh.sanctumXp),
    tributePerSec: safeNum(raw.tributePerSec, fresh.tributePerSec),
    goldenAgeSec: safeNum(raw.goldenAgeSec, fresh.goldenAgeSec),
    pityCounter: safeInt(raw.pityCounter, fresh.pityCounter, 0, 100),
    totalPacksOpened: safeInt(raw.totalPacksOpened, fresh.totalPacksOpened),
    totalTrainCount: safeInt(raw.totalTrainCount, fresh.totalTrainCount),
    conqueredCount: safeInt(raw.conqueredCount, fresh.conqueredCount),
    adPackUsesLeft: safeInt(raw.adPackUsesLeft, fresh.adPackUsesLeft, 0, 50),
    adWarOrdersLeft: safeInt(raw.adWarOrdersLeft, fresh.adWarOrdersLeft, 0, 50),
    adScoutRefreshLeft: safeInt(raw.adScoutRefreshLeft, fresh.adScoutRefreshLeft, 0, 50),
    adExtendReignLeft: safeInt(raw.adExtendReignLeft, fresh.adExtendReignLeft, 0, 50),
    adViewsToday: safeInt(raw.adViewsToday, fresh.adViewsToday),
    scoutRefreshesFree: safeInt(raw.scoutRefreshesFree, fresh.scoutRefreshesFree, 0, 50),
    livingRoster,
    heroicSpirits,
    activeBattleSpiritUid:
      typeof raw.activeBattleSpiritUid === 'string' && heroicSpirits.some((c) => c.uid === raw.activeBattleSpiritUid && c.rarity === 'SS')
        ? raw.activeBattleSpiritUid
        : null,
    everOwnedTemplateIds: strList(raw.everOwnedTemplateIds, fresh.everOwnedTemplateIds),
    claimedQuestIds: strList(raw.claimedQuestIds, fresh.claimedQuestIds),
    builtWonderIds: strList(raw.builtWonderIds, fresh.builtWonderIds),
    rivalBoard: Array.isArray(raw.rivalBoard)
      ? raw.rivalBoard
          .filter((r): r is RivalPolisDef => Boolean(r && typeof r === 'object' && typeof r.id === 'string'))
          .map((r) => {
            const rawTrait = r.bossTrait;
            const validTrait: BossTraitId | undefined =
              typeof rawTrait === 'string' && rawTrait in BOSS_TRAITS
                ? (rawTrait as BossTraitId)
                : r.isGreatEmpire && r.empireId
                  ? EMPIRE_TRAIT_BY_ID.get(r.empireId)
                  : undefined;
            const dip = r.diplomacy
              ? {
                  ...r.diplomacy,
                  tributeCooldownSec: safeNum(r.diplomacy.tributeCooldownSec, 0, 0),
                  threat: Math.min(100, safeNum(r.diplomacy.threat, 0, 0)),
                }
              : undefined;
            return { ...r, bossTrait: validTrait, diplomacy: dip };
          })
      : fresh.rivalBoard,
    ticker: Array.isArray(raw.ticker) ? raw.ticker : fresh.ticker,
    lastPull: Array.isArray(raw.lastPull) ? raw.lastPull : null,
    lastPullFlipped: Array.isArray(raw.lastPullFlipped) ? raw.lastPullFlipped : [],
    unlockedTechIds: migrateTechIdList(raw.unlockedTechIds, fromVersion),
    eurekaTechIds: migrateTechIdList(raw.eurekaTechIds, fromVersion),
    settlementLevels,
    settlementUpgrades,
    council,
    activePolicies: { ...fresh.activePolicies, ...(raw.activePolicies ?? {}) },
    ideologyId:
      raw.ideologyId === 'freedom' || raw.ideologyId === 'order' || raw.ideologyId === 'autocracy'
        ? raw.ideologyId
        : null,
    civOrigin:
      raw.civOrigin === 'river_cradle' ||
      raw.civOrigin === 'steppe_horde' ||
      raw.civOrigin === 'star_academy' ||
      raw.civOrigin === 'maritime_league'
        ? raw.civOrigin
        : 'river_cradle',
    dynastyCount: safeInt(raw.dynastyCount, 0, 0, 99),
    archivedShards: raw.archivedShards && typeof raw.archivedShards === 'object' ? { ...raw.archivedShards } : {},
    liveBattle: null,
    fxBanner: null,
    recentTechUnlock: null,
    newlyAscendedSpiritUid:
      typeof raw.newlyAscendedSpiritUid === 'string' && heroicSpirits.some((c) => c.uid === raw.newlyAscendedSpiritUid)
        ? raw.newlyAscendedSpiritUid
        : null,
    mapPulseTimer: 0,
    mapPulseLabel: null,
  };
}

export interface UserSettings {
  muted: boolean;
  bgmMuted: boolean;
  timeScale: 1 | 2;
  mapZoom: number;
  seasonMode: 'auto' | 'spring' | 'summer' | 'autumn' | 'winter';
  lang: Lang;
  tutorialDone: boolean;
  cardInspectTutDone: boolean;
  firstSpiritGuideShown: boolean;
  firstLoginDate: string;
  lastCheckInDate: string | null;
  checkInStreak: number;
  todayCheckedIn: boolean;
}

export interface DailyCheckInReward {
  day: number;
  packs: number;
  gold: number;
  isGrand?: boolean;
}

export const DAILY_CHECKIN_REWARDS: readonly DailyCheckInReward[] = [
  { day: 1, packs: 2, gold: 500 },
  { day: 2, packs: 2, gold: 650 },
  { day: 3, packs: 3, gold: 800 },
  { day: 4, packs: 3, gold: 1000 },
  { day: 5, packs: 4, gold: 1200 },
  { day: 6, packs: 4, gold: 1500 },
  { day: 7, packs: 6, gold: 2400, isGrand: true },
] as const;

export interface DailyCheckInStatus {
  todayKey: string;
  todayCheckedIn: boolean;
  nextDay: number;
  streak: number;
  isNewDay: boolean;
  daysSinceLast: number | null;
  shouldAutoPrompt: boolean;
  reward: DailyCheckInReward;
}

export interface SaveSummary {
  ageIndex: number;
  year: number;
  population: number;
  cityCount: number;
  heroCount: number;
  savedAt: number;
}

export interface SaveEnvelope {
  version: number;
  savedAt: number;
  state: GameState;
  summary: SaveSummary;
}

function readRaw(key: string): string | null {
  if (localStorageWriteFailed && memoryFallback.has(key)) return memoryFallback.get(key) ?? null;
  try {
    if (typeof window !== 'undefined' && window.localStorage) return window.localStorage.getItem(key);
  } catch { /* ignore */ }
  return memoryFallback.get(key) ?? null;
}

function writeRaw(key: string, val: string): boolean {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(key, val);
      localStorageWriteFailed = false;
      memoryFallback.delete(key);
      return true;
    }
  } catch {
    localStorageWriteFailed = true;
    memoryFallback.set(key, val);
    return false;
  }
  memoryFallback.set(key, val);
  return true;
}

function removeRaw(key: string): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) window.localStorage.removeItem(key);
  } catch { /* ignore */ }
  memoryFallback.delete(key);
}

export function getPlatformDisplayName(lang: Lang = DEFAULT_LANG): string {
  return tr('storage.web', undefined, lang);
}

export function defaultSettings(): UserSettings {
  return {
    muted: false,
    bgmMuted: false,
    timeScale: 1,
    mapZoom: 1,
    seasonMode: 'auto',
    lang: DEFAULT_LANG,
    tutorialDone: false,
    cardInspectTutDone: false,
    firstSpiritGuideShown: false,
    firstLoginDate: getLocalDateKey(),
    lastCheckInDate: null,
    checkInStreak: 0,
    todayCheckedIn: false,
  };
}

export function loadSettings(): UserSettings {
  const defaults = defaultSettings();
  try {
    const raw = readRaw(SETTINGS_KEY);
    if (!raw) {
      saveSettings(defaults);
      return defaults;
    }
    const p = JSON.parse(raw) as Partial<UserSettings>;
    const today = getLocalDateKey();
    const lastCheckInDate = typeof p.lastCheckInDate === 'string' && DATE_RE.test(p.lastCheckInDate) ? p.lastCheckInDate : null;
    const merged: UserSettings = {
      ...defaults,
      ...p,
      lang: normalizeLang(p.lang ?? DEFAULT_LANG),
      firstLoginDate: typeof p.firstLoginDate === 'string' && DATE_RE.test(p.firstLoginDate) ? p.firstLoginDate : defaults.firstLoginDate,
      firstSpiritGuideShown: Boolean(p.firstSpiritGuideShown),
      lastCheckInDate,
      checkInStreak: safeInt(p.checkInStreak, 0, 0, 7),
      todayCheckedIn: lastCheckInDate === today,
      bgmMuted: Boolean(p.bgmMuted),
    };
    if (!p.firstLoginDate) saveSettings(merged);
    return merged;
  } catch {
    return defaults;
  }
}

export function saveSettings(settings: UserSettings): boolean {
  return writeRaw(SETTINGS_KEY, JSON.stringify(settings));
}

export function getDailyCheckInStatus(settings: UserSettings, options: { now?: Date } = {}): DailyCheckInStatus {
  const todayKey = getLocalDateKey(options.now);
  const last = settings.lastCheckInDate;
  const todayCheckedIn = last === todayKey;
  const daysSinceLast = diffCalendarDays(last, todayKey);
  const daysSinceFirst = diffCalendarDays(settings.firstLoginDate, todayKey) ?? 0;
  const streak = safeInt(settings.checkInStreak, 0, 0, 7);

  let nextDay = 1;
  if (todayCheckedIn) nextDay = Math.max(1, Math.min(7, streak || 1));
  else if (last) nextDay = daysSinceLast === 1 ? (streak % 7) + 1 : 1;
  else if (daysSinceFirst >= 1) nextDay = 2;

  const isNewDay = !todayCheckedIn && (daysSinceLast === null ? daysSinceFirst >= 1 : daysSinceLast >= 1);
  return {
    todayKey,
    todayCheckedIn,
    nextDay,
    streak: todayCheckedIn ? nextDay : streak,
    isNewDay,
    daysSinceLast,
    shouldAutoPrompt: !todayCheckedIn,
    reward: DAILY_CHECKIN_REWARDS[nextDay - 1] ?? DAILY_CHECKIN_REWARDS[0],
  };
}

export function commitDailyCheckIn(settings: UserSettings, now = new Date()): { day: number; todayKey: string; reward: DailyCheckInReward } {
  const st = getDailyCheckInStatus(settings, { now });
  settings.lastCheckInDate = st.todayKey;
  settings.checkInStreak = st.nextDay;
  settings.todayCheckedIn = true;
  saveSettings(settings);
  return { day: st.nextDay, todayKey: st.todayKey, reward: st.reward };
}

export function buildSaveSummary(state: GameState, savedAt = Date.now()): SaveSummary {
  return {
    ageIndex: state.ageIndex,
    year: state.year,
    population: state.population,
    cityCount: Object.values(state.settlementLevels).filter((v) => v > 0).length,
    heroCount: state.everOwnedTemplateIds.length,
    savedAt,
  };
}

export function saveGameState(state: GameState, preserveSavedAt?: number): SaveEnvelope | null {
  try {
    const clean: GameState = { ...state, liveBattle: null, fxBanner: null, recentTechUnlock: null, mapPulseTimer: 0, mapPulseLabel: null };
    const savedAt = typeof preserveSavedAt === 'number' && Number.isFinite(preserveSavedAt) ? preserveSavedAt : Date.now();
    const env: SaveEnvelope = { version: SAVE_SCHEMA_VERSION, savedAt, state: clean, summary: buildSaveSummary(clean, savedAt) };
    if (!writeRaw(SAVE_KEY, JSON.stringify(env))) return null;
    return env;
  } catch {
    return null;
  }
}

export function loadGameEnvelope(freshTemplate: GameState): SaveEnvelope | null {
  try {
    const raw = readRaw(SAVE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SaveEnvelope>;
    if (!parsed?.state || typeof parsed.state !== 'object') return null;
    const merged = sanitizeGameState(parsed.state, freshTemplate, parsed.version ?? 1);
    const savedAt = Number.isFinite(parsed.savedAt) ? Number(parsed.savedAt) : Date.now();
    return { version: SAVE_SCHEMA_VERSION, savedAt, state: merged, summary: parsed.summary ?? buildSaveSummary(merged, savedAt) };
  } catch {
    return null;
  }
}

export function clearSavedGame(): void {
  removeRaw(SAVE_KEY);
}

export function computeOfflineEarnings(
  savedAt: number,
  rates: { goldPerSec: number; sciPerSec: number; popPerSec: number },
  now = Date.now()
): { elapsedSec: number; gold: number; science: number; pop: number } | null {
  const diffSec = Math.floor((now - savedAt) / 1000);
  if (!Number.isFinite(diffSec) || diffSec < 60) return null;
  const capped = Math.min(8 * 3600, diffSec);
  const eff = capped * 0.24;
  return {
    elapsedSec: capped,
    gold: Math.max(15, Math.round(safeNum(rates.goldPerSec, 0) * eff)),
    science: Math.max(10, Math.round(safeNum(rates.sciPerSec, 0) * eff)),
    pop: Math.max(20, Math.round(safeNum(rates.popPerSec, 0) * eff * 0.42)),
  };
}

export function exportSaveCode(state: GameState): string {
  const env: SaveEnvelope = {
    version: SAVE_SCHEMA_VERSION,
    savedAt: Date.now(),
    state: { ...state, liveBattle: null, fxBanner: null, recentTechUnlock: null },
    summary: buildSaveSummary(state),
  };
  const bytes = new TextEncoder().encode(JSON.stringify(env));
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return `CP1:${btoa(bin)}`;
}

export function importSaveCode(code: string, freshTemplate: GameState): GameState | null {
  try {
    const trimmed = code.trim();
    const b64 = trimmed.startsWith('CP1:') ? trimmed.slice(4) : trimmed;
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const parsed = JSON.parse(new TextDecoder().decode(bytes)) as Partial<SaveEnvelope>;
    if (!parsed?.state || typeof parsed.state.year !== 'number') return null;
    const merged = sanitizeGameState(parsed.state, freshTemplate, parsed.version ?? 1);
    saveGameState(merged);
    return merged;
  } catch {
    return null;
  }
}
