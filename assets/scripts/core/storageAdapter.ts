import { AGES, TECH_NODES } from './gameData';
import { DEFAULT_LANG, normalizeLang, tr } from './i18n';
import { GameState, Lang } from './types';

/**
 * Cross-Platform Persistent Storage Adapter
 * Seamlessly abstracts:
 *  - TikTok / Douyin Minis (`TTMinis.game` / `tt.setStorageSync` / `tt.getStorageSync`)
 *  - QQ Mini Games (`qq.setStorageSync` / `qq.getStorageSync`)
 *  - WeChat Mini Games (`wx.setStorageSync` / `wx.getStorageSync`)
 *  - Web Browser (`window.localStorage`)
 * Includes schema versioning, safe field migration, settings + TT Minis reward flags persistence,
 * offline idle reward calculation, and base64 save-code export/import.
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

function migrateTechIdList(ids: unknown, fromVersion: number): string[] {
  if (!Array.isArray(ids)) return [];
  const validIds = new Set(TECH_NODES.map((n) => n.id));
  const out: string[] = [];
  const seen = new Set<string>();
  for (const raw of ids) {
    if (typeof raw !== 'string') continue;
    const mapped = fromVersion < 2 ? (LEGACY_V1_TECH_MAP[raw] ?? raw) : raw;
    if (validIds.has(mapped) && !seen.has(mapped)) {
      seen.add(mapped);
      out.push(mapped);
    }
  }
  return out;
}

function safeNonNegNum(val: unknown, fallback: number, min = 0): number {
  const n = typeof val === 'number' ? val : Number(val);
  return Number.isFinite(n) ? Math.max(min, n) : fallback;
}

function safeNonNegInt(val: unknown, fallback: number, min = 0, max = Number.MAX_SAFE_INTEGER): number {
  const n = typeof val === 'number' ? val : Number(val);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, Math.floor(n))) : fallback;
}

function hydrateSavedState(rawState: Partial<GameState>, freshTemplate: GameState, fromVersion: number): GameState {
  const safeAge = safeNonNegInt(rawState.ageIndex, freshTemplate.ageIndex, 0, AGES.length - 1);
  const livingRoster = Array.isArray(rawState.livingRoster) ? rawState.livingRoster : freshTemplate.livingRoster;
  const heroicSpirits = Array.isArray(rawState.heroicSpirits) ? rawState.heroicSpirits : freshTemplate.heroicSpirits;
  const livingUidSet = new Set(livingRoster.map((c) => c?.uid).filter((u): u is string => typeof u === 'string'));

  // Build council without leaking freshTemplate starter UIDs into an existing save,
  // and null out any stale UID absent from livingRoster.
  const hasRawCouncil = Boolean(rawState.council && typeof rawState.council === 'object');
  const councilSource = hasRawCouncil
    ? (rawState.council as Partial<GameState['council']>)
    : freshTemplate.council;
  const sanitizedCouncil = { ...freshTemplate.council };
  (Object.keys(sanitizedCouncil) as Array<keyof GameState['council']>).forEach((seatId) => {
    const uid = councilSource[seatId];
    sanitizedCouncil[seatId] = typeof uid === 'string' && livingUidSet.has(uid) ? uid : null;
  });

  const mergedSettlementLevels = { ...freshTemplate.settlementLevels, ...(rawState.settlementLevels ?? {}) };
  (Object.keys(mergedSettlementLevels) as Array<keyof GameState['settlementLevels']>).forEach((id) => {
    mergedSettlementLevels[id] = safeNonNegInt(mergedSettlementLevels[id], freshTemplate.settlementLevels[id], 0, 10);
  });

  const mergedSettlementUpgrades = { ...freshTemplate.settlementUpgrades, ...(rawState.settlementUpgrades ?? {}) };
  (Object.keys(mergedSettlementUpgrades) as Array<keyof GameState['settlementUpgrades']>).forEach((id) => {
    mergedSettlementUpgrades[id] = safeNonNegInt(
      mergedSettlementUpgrades[id],
      freshTemplate.settlementUpgrades[id],
      1,
      10
    );
  });

  const safeMaxWarOrders = safeNonNegInt(rawState.maxWarOrders, freshTemplate.maxWarOrders, 1, 20);
  const safePopCap = safeNonNegNum(rawState.popCap, freshTemplate.popCap, 1);

  return {
    ...freshTemplate,
    ...rawState,
    ageIndex: safeAge,
    lang: normalizeLang(rawState.lang ?? freshTemplate.lang),
    year: safeNonNegNum(rawState.year, freshTemplate.year, 0),
    timeScale: rawState.timeScale === 2 ? 2 : 1,
    gold: safeNonNegNum(rawState.gold, freshTemplate.gold, 0),
    science: safeNonNegNum(rawState.science, freshTemplate.science, 0),
    culture: safeNonNegNum(rawState.culture, freshTemplate.culture, 0),
    population: Math.min(safePopCap, safeNonNegNum(rawState.population, freshTemplate.population, 0)),
    popCap: safePopCap,
    soldiers: safeNonNegNum(rawState.soldiers, freshTemplate.soldiers, 0),
    packsAvailable: safeNonNegInt(rawState.packsAvailable, freshTemplate.packsAvailable, 0),
    onlinePackChargeSec: safeNonNegNum(rawState.onlinePackChargeSec, freshTemplate.onlinePackChargeSec, 0),
    onlinePacksReady: safeNonNegInt(rawState.onlinePacksReady, freshTemplate.onlinePacksReady, 0, 20),
    warOrders: safeNonNegInt(rawState.warOrders, freshTemplate.warOrders, 0, safeMaxWarOrders + 99),
    maxWarOrders: safeMaxWarOrders,
    warOrderRegenSec: safeNonNegInt(rawState.warOrderRegenSec, freshTemplate.warOrderRegenSec, 0, 3600),
    eraScore: safeNonNegNum(rawState.eraScore, freshTemplate.eraScore, 0),
    eraScoreTarget: safeNonNegNum(rawState.eraScoreTarget, freshTemplate.eraScoreTarget, 1),
    goldenAgeProgress: safeNonNegNum(rawState.goldenAgeProgress, freshTemplate.goldenAgeProgress, 0),
    goldenAgeTarget: safeNonNegNum(rawState.goldenAgeTarget, freshTemplate.goldenAgeTarget, 50),
    happinessFestivalSec: safeNonNegNum(rawState.happinessFestivalSec, freshTemplate.happinessFestivalSec, 0),
    greatEmpiresDefeated: safeNonNegInt(rawState.greatEmpiresDefeated, freshTemplate.greatEmpiresDefeated, 0),
    unlockedCivPolicyIds: Array.isArray(rawState.unlockedCivPolicyIds)
      ? rawState.unlockedCivPolicyIds.filter((id): id is string => typeof id === 'string')
      : freshTemplate.unlockedCivPolicyIds,
    victoryClaimedIds: Array.isArray(rawState.victoryClaimedIds)
      ? (rawState.victoryClaimedIds.filter((id): id is GameState['victoryClaimedIds'][number] => typeof id === 'string'))
      : freshTemplate.victoryClaimedIds,
    victoryBannerId: null,
    cityFocus: { ...freshTemplate.cityFocus, ...(rawState.cityFocus ?? {}) },
    cityProjectCdSec: { ...freshTemplate.cityProjectCdSec, ...(rawState.cityProjectCdSec ?? {}) },
    sanctumLevel: safeNonNegInt(rawState.sanctumLevel, freshTemplate.sanctumLevel, 1, 15),
    sanctumXp: safeNonNegInt(rawState.sanctumXp, freshTemplate.sanctumXp, 0),
    tributePerSec: safeNonNegNum(rawState.tributePerSec, freshTemplate.tributePerSec, 0),
    goldenAgeSec: safeNonNegNum(rawState.goldenAgeSec, freshTemplate.goldenAgeSec, 0),
    pityCounter: safeNonNegInt(rawState.pityCounter, freshTemplate.pityCounter, 0, 100),
    totalPacksOpened: safeNonNegInt(rawState.totalPacksOpened, freshTemplate.totalPacksOpened, 0),
    totalTrainCount: safeNonNegInt(rawState.totalTrainCount, freshTemplate.totalTrainCount, 0),
    conqueredCount: safeNonNegInt(rawState.conqueredCount, freshTemplate.conqueredCount, 0),
    adPackUsesLeft: safeNonNegInt(rawState.adPackUsesLeft, freshTemplate.adPackUsesLeft, 0, 50),
    adWarOrdersLeft: safeNonNegInt(rawState.adWarOrdersLeft, freshTemplate.adWarOrdersLeft, 0, 50),
    adScoutRefreshLeft: safeNonNegInt(rawState.adScoutRefreshLeft, freshTemplate.adScoutRefreshLeft, 0, 50),
    adExtendReignLeft: safeNonNegInt(rawState.adExtendReignLeft, freshTemplate.adExtendReignLeft, 0, 50),
    adViewsToday: safeNonNegInt(rawState.adViewsToday, freshTemplate.adViewsToday, 0),
    scoutRefreshesFree: safeNonNegInt(rawState.scoutRefreshesFree, freshTemplate.scoutRefreshesFree, 0, 50),
    livingRoster,
    heroicSpirits,
    everOwnedTemplateIds: Array.isArray(rawState.everOwnedTemplateIds)
      ? rawState.everOwnedTemplateIds.filter((id): id is string => typeof id === 'string')
      : freshTemplate.everOwnedTemplateIds,
    claimedQuestIds: Array.isArray(rawState.claimedQuestIds)
      ? rawState.claimedQuestIds.filter((id): id is string => typeof id === 'string')
      : freshTemplate.claimedQuestIds,
    builtWonderIds: Array.isArray(rawState.builtWonderIds)
      ? rawState.builtWonderIds.filter((id): id is string => typeof id === 'string')
      : freshTemplate.builtWonderIds,
    rivalBoard: Array.isArray(rawState.rivalBoard) ? rawState.rivalBoard : freshTemplate.rivalBoard,
    ticker: Array.isArray(rawState.ticker) ? rawState.ticker : freshTemplate.ticker,
    lastPull: Array.isArray(rawState.lastPull) ? rawState.lastPull : null,
    lastPullFlipped: Array.isArray(rawState.lastPullFlipped) ? rawState.lastPullFlipped : [],
    unlockedTechIds: migrateTechIdList(rawState.unlockedTechIds, fromVersion),
    eurekaTechIds: migrateTechIdList(rawState.eurekaTechIds, fromVersion),
    settlementLevels: mergedSettlementLevels,
    settlementUpgrades: mergedSettlementUpgrades,
    council: sanitizedCouncil,
    activePolicies: { ...freshTemplate.activePolicies, ...(rawState.activePolicies ?? {}) },
    archivedShards:
      rawState.archivedShards && typeof rawState.archivedShards === 'object'
        ? { ...rawState.archivedShards }
        : {},
    liveBattle: null,
    fxBanner: null,
    recentTechUnlock: null,
    newlyAscendedSpiritUid:
      typeof rawState.newlyAscendedSpiritUid === 'string' &&
      heroicSpirits.some((c) => c?.uid === rawState.newlyAscendedSpiritUid)
        ? rawState.newlyAscendedSpiritUid
        : null,
    mapPulseTimer: 0,
    mapPulseLabel: null,
  };
}

export type RuntimePlatform = 'tt' | 'qq' | 'wx' | 'web' | 'memory';

export interface UserSettings {
  muted: boolean;
  bgmMuted: boolean;
  timeScale: 1 | 2;
  mapZoom: number;
  seasonMode: 'auto' | 'spring' | 'summer' | 'autumn' | 'winter';
  lang: Lang;
  tutorialDone: boolean;
  cardInspectTutDone: boolean;
  /** Shown once when the player's first SS hero completes mortal life and ascends as an Eternal Spirit */
  firstSpiritGuideShown: boolean;
  /** TikTok Minis retention reward persistence flags */
  desktopClaimed: boolean;
  desktopAdded: boolean;
  desktopClicked: boolean;
  sidebarClaimedDate: string;
  sidebarRewardedDate: string | null;
  sidebarClicked: boolean;
  lastPerkGuideDate: string | null;
  firstLoginDate: string;
  day2Claimed: boolean;
  /** 7-Day Daily Check-In System */
  lastCheckInDate: string | null;
  checkInStreak: number;
  todayCheckedIn: boolean;
  /** Desktop preview toggle for TikTok top-right capsule safe-area guide */
  showCapsuleGuide: boolean;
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

interface MiniGameStorageApi {
  getStorageSync: (key: string) => string | undefined | null;
  setStorageSync: (key: string, value: string) => void;
  removeStorageSync: (key: string) => void;
}

const memoryFallback = new Map<string, string>();

export function getTodayDateKey(now = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function todayLocalDateKey(now = new Date()): string {
  return getTodayDateKey(now);
}

function calendarDayDiff(fromKey: string | null | undefined, toKey: string): number | null {
  if (!fromKey || !/^\d{4}-\d{2}-\d{2}$/.test(fromKey)) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(toKey)) return null;
  const [fy, fm, fd] = fromKey.split('-').map(Number);
  const [ty, tm, td] = toKey.split('-').map(Number);
  const a = Math.floor(Date.UTC(fy, fm - 1, fd) / 86_400_000);
  const b = Math.floor(Date.UTC(ty, tm - 1, td) / 86_400_000);
  return b - a;
}

/**
 * Evaluates 7-Day Daily Check-In status for the current local calendar day.
 * Auto-prompts on entering Realm when:
 *  - Player returns on a new calendar day (Day 2+ after first login, or after a previous check-in), OR
 *  - Player enters via TikTok Sidebar (`fromSidebar = true`) and hasn't checked in today.
 */
export function getDailyCheckInStatus(
  settings: UserSettings,
  options: { now?: Date; fromSidebar?: boolean } = {}
): DailyCheckInStatus {
  const todayKey = todayLocalDateKey(options.now);
  const last = settings.lastCheckInDate;
  const todayCheckedIn = last === todayKey;
  const daysSinceLast = calendarDayDiff(last, todayKey);
  const daysSinceFirst = calendarDayDiff(settings.firstLoginDate, todayKey) ?? 0;
  const clampedStreak = Math.max(0, Math.min(7, Math.floor(settings.checkInStreak || 0)));

  let nextDay = 1;
  if (todayCheckedIn) {
    nextDay = Math.max(1, Math.min(7, clampedStreak || 1));
  } else if (last) {
    if (daysSinceLast === 1) {
      nextDay = (clampedStreak % 7) + 1;
    } else {
      nextDay = 1;
    }
  } else if (daysSinceFirst >= 1) {
    nextDay = 2;
  } else {
    nextDay = 1;
  }

  const isNewDay = !todayCheckedIn && (daysSinceLast === null ? daysSinceFirst >= 1 : daysSinceLast >= 1);
  // Every calendar day's first open (Day 1..Day 7) auto-prompts the Daily Pack Claim sheet
  const shouldAutoPrompt = !todayCheckedIn;
  const reward = DAILY_CHECKIN_REWARDS[Math.max(0, Math.min(6, nextDay - 1))] ?? DAILY_CHECKIN_REWARDS[0];

  return {
    todayKey,
    todayCheckedIn,
    nextDay,
    streak: todayCheckedIn ? nextDay : clampedStreak,
    isNewDay,
    daysSinceLast,
    shouldAutoPrompt,
    reward,
  };
}

/** Records today's daily check-in onto `settings`, persists immediately, and returns the claimed tier. */
export function commitDailyCheckIn(
  settings: UserSettings,
  now = new Date()
): { day: number; todayKey: string; reward: DailyCheckInReward } {
  const status = getDailyCheckInStatus(settings, { now });
  const day = status.nextDay;
  settings.lastCheckInDate = status.todayKey;
  settings.checkInStreak = day;
  settings.todayCheckedIn = true;
  if (day >= 2) {
    settings.day2Claimed = true;
  }
  saveSettings(settings);
  return { day, todayKey: status.todayKey, reward: status.reward };
}

function getPlatformApi(): { platform: RuntimePlatform; api: MiniGameStorageApi | null } {
  const g = globalThis as unknown as {
    TTMinis?: { game?: MiniGameStorageApi };
    tt?: MiniGameStorageApi;
    qq?: MiniGameStorageApi;
    wx?: MiniGameStorageApi;
    localStorage?: Storage;
  };
  const ttApi = g.TTMinis?.game ?? g.tt;
  if (ttApi && typeof ttApi.setStorageSync === 'function') return { platform: 'tt', api: ttApi };
  if (g.qq && typeof g.qq.setStorageSync === 'function') return { platform: 'qq', api: g.qq };
  if (g.wx && typeof g.wx.setStorageSync === 'function') return { platform: 'wx', api: g.wx };
  if (typeof window !== 'undefined' && window.localStorage) {
    return {
      platform: 'web',
      api: {
        getStorageSync: (k) => window.localStorage.getItem(k),
        setStorageSync: (k, v) => window.localStorage.setItem(k, v),
        removeStorageSync: (k) => window.localStorage.removeItem(k),
      },
    };
  }
  return {
    platform: 'memory',
    api: {
      getStorageSync: (k) => memoryFallback.get(k) ?? null,
      setStorageSync: (k, v) => {
        memoryFallback.set(k, v);
      },
      removeStorageSync: (k) => {
        memoryFallback.delete(k);
      },
    },
  };
}

export function detectStoragePlatform(): RuntimePlatform {
  return getPlatformApi().platform;
}

export function getPlatformDisplayName(lang: Lang = DEFAULT_LANG): string {
  const p = detectStoragePlatform();
  if (p === 'tt') return tr('storage.tt', undefined, lang);
  if (p === 'qq') return tr('storage.qq', undefined, lang);
  if (p === 'wx') return tr('storage.wx', undefined, lang);
  return tr('storage.web', undefined, lang);
}

export function defaultSettings(): UserSettings {
  return {
    muted: false,
    bgmMuted: false,
    timeScale: 1,
    mapZoom: 1.0,
    seasonMode: 'auto',
    lang: DEFAULT_LANG,
    tutorialDone: false,
    cardInspectTutDone: false,
    firstSpiritGuideShown: false,
    desktopClaimed: false,
    desktopAdded: false,
    desktopClicked: false,
    sidebarClaimedDate: '',
    sidebarRewardedDate: null,
    sidebarClicked: false,
    lastPerkGuideDate: null,
    firstLoginDate: todayLocalDateKey(),
    day2Claimed: false,
    lastCheckInDate: null,
    checkInStreak: 0,
    todayCheckedIn: false,
    showCapsuleGuide: true,
  };
}

export function loadSettings(): UserSettings {
  const { api } = getPlatformApi();
  const defaults = defaultSettings();
  if (!api) return defaults;
  try {
    const raw = api.getStorageSync(SETTINGS_KEY);
    if (!raw || typeof raw !== 'string') {
      saveSettings(defaults);
      return defaults;
    }
    const parsed = JSON.parse(raw) as Partial<UserSettings>;
    const today = todayLocalDateKey();
    const lastCheckInDate =
      typeof parsed.lastCheckInDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(parsed.lastCheckInDate)
        ? parsed.lastCheckInDate
        : null;
    const rawStreak = Number.isFinite(parsed.checkInStreak) ? Math.floor(Number(parsed.checkInStreak)) : 0;
    const checkInStreak = Math.max(0, Math.min(7, rawStreak));
    const desktopFlag = Boolean(parsed.desktopAdded ?? parsed.desktopClaimed);
    const sidebarDate =
      typeof parsed.sidebarRewardedDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(parsed.sidebarRewardedDate)
        ? parsed.sidebarRewardedDate
        : typeof parsed.sidebarClaimedDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(parsed.sidebarClaimedDate)
        ? parsed.sidebarClaimedDate
        : '';

    const lastPerkGuideDate =
      typeof parsed.lastPerkGuideDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(parsed.lastPerkGuideDate)
        ? parsed.lastPerkGuideDate
        : null;

    const merged: UserSettings = {
      ...defaults,
      ...parsed,
      lang: normalizeLang(parsed.lang ?? DEFAULT_LANG),
      firstLoginDate:
        typeof parsed.firstLoginDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(parsed.firstLoginDate)
          ? parsed.firstLoginDate
          : defaults.firstLoginDate,
      sidebarClaimedDate: sidebarDate,
      sidebarRewardedDate: sidebarDate || null,
      sidebarClicked: Boolean(parsed.sidebarClicked || sidebarDate),
      desktopClaimed: desktopFlag,
      desktopAdded: desktopFlag,
      desktopClicked: Boolean(parsed.desktopClicked || desktopFlag),
      lastPerkGuideDate,
      day2Claimed: Boolean(parsed.day2Claimed),
      firstSpiritGuideShown: Boolean(parsed.firstSpiritGuideShown),
      lastCheckInDate,
      checkInStreak,
      todayCheckedIn: lastCheckInDate === today,
      bgmMuted: Boolean(parsed.bgmMuted),
      showCapsuleGuide: typeof parsed.showCapsuleGuide === 'boolean' ? parsed.showCapsuleGuide : true,
    };
    if (!parsed.firstLoginDate) {
      saveSettings(merged);
    }
    return merged;
  } catch {
    return defaults;
  }
}

export function saveSettings(settings: UserSettings): boolean {
  const { api } = getPlatformApi();
  if (!api) return false;
  try {
    api.setStorageSync(SETTINGS_KEY, JSON.stringify(settings));
    return true;
  } catch {
    return false;
  }
}

export function buildSaveSummary(state: GameState, savedAt = Date.now()): SaveSummary {
  const cityCount = Object.values(state.settlementLevels).filter((v) => v > 0).length;
  return {
    ageIndex: state.ageIndex,
    year: state.year,
    population: state.population,
    cityCount,
    heroCount: state.everOwnedTemplateIds.length,
    savedAt,
  };
}

export function saveGameState(state: GameState): SaveEnvelope | null {
  const { api } = getPlatformApi();
  if (!api) return null;
  try {
    const cleanState: GameState = {
      ...state,
      liveBattle: null,
      fxBanner: null,
      recentTechUnlock: null,
      mapPulseTimer: 0,
      mapPulseLabel: null,
    };
    const now = Date.now();
    const env: SaveEnvelope = {
      version: SAVE_SCHEMA_VERSION,
      savedAt: now,
      state: cleanState,
      summary: buildSaveSummary(cleanState, now),
    };
    api.setStorageSync(SAVE_KEY, JSON.stringify(env));
    return env;
  } catch {
    return null;
  }
}

/**
 * Safely hydrates a saved GameState by deep-merging with a fresh template state,
 * guaranteeing forward-compatibility whenever new cities/fields are introduced.
 */
export function loadGameEnvelope(freshTemplate: GameState): SaveEnvelope | null {
  const { api } = getPlatformApi();
  if (!api) return null;
  try {
    const raw = api.getStorageSync(SAVE_KEY);
    if (!raw || typeof raw !== 'string') return null;
    const parsed = JSON.parse(raw) as Partial<SaveEnvelope>;
    if (!parsed || !parsed.state || typeof parsed.state !== 'object') return null;

    const fromVersion = parsed.version ?? 1;
    const merged = hydrateSavedState(parsed.state, freshTemplate, fromVersion);

    return {
      version: SAVE_SCHEMA_VERSION,
      savedAt: parsed.savedAt ?? Date.now(),
      state: merged,
      summary: parsed.summary ?? buildSaveSummary(merged, parsed.savedAt ?? Date.now()),
    };
  } catch {
    return null;
  }
}

export function clearSavedGame(): void {
  const { api } = getPlatformApi();
  try {
    api?.removeStorageSync(SAVE_KEY);
  } catch {
    // ignore
  }
}

/** Computes offline idle earnings (activates when away >= 60s, capped at 8 hours) */
export function computeOfflineEarnings(
  savedAt: number,
  rates: { goldPerSec: number; sciPerSec: number; popPerSec: number },
  now = Date.now()
): { elapsedSec: number; gold: number; science: number; pop: number } | null {
  const diffSec = Math.floor((now - savedAt) / 1000);
  if (diffSec < 60) return null;
  const capped = Math.min(8 * 3600, diffSec);
  const eff = capped * 0.55;
  return {
    elapsedSec: capped,
    gold: Math.max(15, Math.round(rates.goldPerSec * eff)),
    science: Math.max(10, Math.round(rates.sciPerSec * eff)),
    pop: Math.max(20, Math.round(rates.popPerSec * eff * 0.5)),
  };
}

/** Exports a compact shareable/backup save string (UTF-8 safe Base64) */
export function exportSaveCode(state: GameState): string {
  const env: SaveEnvelope = {
    version: SAVE_SCHEMA_VERSION,
    savedAt: Date.now(),
    state: { ...state, liveBattle: null, fxBanner: null, recentTechUnlock: null },
    summary: buildSaveSummary(state),
  };
  const json = JSON.stringify(env);
  const bytes = new TextEncoder().encode(json);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return `CP1:${btoa(bin)}`;
}

/** Imports a previously exported save string safely */
export function importSaveCode(code: string, freshTemplate: GameState): GameState | null {
  try {
    const trimmed = code.trim();
    const b64 = trimmed.startsWith('CP1:') ? trimmed.slice(4) : trimmed;
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const json = new TextDecoder().decode(bytes);
    const parsed = JSON.parse(json) as Partial<SaveEnvelope>;
    if (!parsed?.state || typeof parsed.state.year !== 'number') return null;
    const merged = hydrateSavedState(parsed.state, freshTemplate, parsed.version ?? 1);
    saveGameState(merged);
    return merged;
  } catch {
    return null;
  }
}
