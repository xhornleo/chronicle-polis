import { GameState } from './types';

/**
 * Cross-Platform Persistent Storage Adapter
 * Seamlessly abstracts:
 *  - TikTok / Douyin Minis (`tt.setStorageSync` / `tt.getStorageSync`)
 *  - QQ Mini Games (`qq.setStorageSync` / `qq.getStorageSync`)
 *  - WeChat Mini Games (`wx.setStorageSync` / `wx.getStorageSync`)
 *  - Web Browser (`window.localStorage`)
 * Includes schema versioning, safe field migration, settings persistence,
 * offline idle reward calculation, and base64 save-code export/import!
 */

export const SAVE_KEY = 'chronicle_polis_save_v1';
export const SETTINGS_KEY = 'chronicle_polis_settings_v1';
export const SAVE_SCHEMA_VERSION = 1;

export type RuntimePlatform = 'tt' | 'qq' | 'wx' | 'web' | 'memory';

export interface UserSettings {
  muted: boolean;
  timeScale: 1 | 2;
  mapZoom: number;
  seasonMode: 'auto' | 'spring' | 'summer' | 'autumn' | 'winter';
  lang: 'zh' | 'en';
  tutorialDone: boolean;
  cardInspectTutDone: boolean;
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

function getPlatformApi(): { platform: RuntimePlatform; api: MiniGameStorageApi | null } {
  const g = globalThis as unknown as {
    tt?: MiniGameStorageApi;
    qq?: MiniGameStorageApi;
    wx?: MiniGameStorageApi;
    localStorage?: Storage;
  };
  if (g.tt && typeof g.tt.setStorageSync === 'function') return { platform: 'tt', api: g.tt };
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

export function getPlatformDisplayName(lang: 'zh' | 'en' = 'zh'): string {
  const p = detectStoragePlatform();
  if (p === 'tt') return lang === 'zh' ? '抖音/TT 小游戏本地缓存' : 'TikTok Minis Storage';
  if (p === 'qq') return lang === 'zh' ? 'QQ 小游戏云/本地缓存' : 'QQ Mini-Game Storage';
  if (p === 'wx') return lang === 'zh' ? '微信小游戏本地缓存' : 'WeChat Mini-Game Storage';
  return lang === 'zh' ? '浏览器本地持久化缓存' : 'Web Local Storage';
}

export function defaultSettings(): UserSettings {
  return {
    muted: false,
    timeScale: 1,
    mapZoom: 1.0,
    seasonMode: 'auto',
    lang: 'zh',
    tutorialDone: false,
    cardInspectTutDone: false,
  };
}

export function loadSettings(): UserSettings {
  const { api } = getPlatformApi();
  if (!api) return defaultSettings();
  try {
    const raw = api.getStorageSync(SETTINGS_KEY);
    if (!raw || typeof raw !== 'string') return defaultSettings();
    const parsed = JSON.parse(raw) as Partial<UserSettings>;
    return { ...defaultSettings(), ...parsed };
  } catch {
    return defaultSettings();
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
    // Strip transient live battle / unclosed pack pull objects cleanly while keeping full progression!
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
 * guaranteeing forward-compatibility whenever new cities/fields are introduced!
 */
export function loadGameEnvelope(freshTemplate: GameState): SaveEnvelope | null {
  const { api } = getPlatformApi();
  if (!api) return null;
  try {
    const raw = api.getStorageSync(SAVE_KEY);
    if (!raw || typeof raw !== 'string') return null;
    const parsed = JSON.parse(raw) as Partial<SaveEnvelope>;
    if (!parsed || !parsed.state || typeof parsed.state !== 'object') return null;

    const merged: GameState = {
      ...freshTemplate,
      ...parsed.state,
      settlementLevels: { ...freshTemplate.settlementLevels, ...(parsed.state.settlementLevels ?? {}) },
      settlementUpgrades: { ...freshTemplate.settlementUpgrades, ...(parsed.state.settlementUpgrades ?? {}) },
      council: { ...freshTemplate.council, ...(parsed.state.council ?? {}) },
      activePolicies: { ...freshTemplate.activePolicies, ...(parsed.state.activePolicies ?? {}) },
      archivedShards: { ...(parsed.state.archivedShards ?? {}) },
      liveBattle: null,
      fxBanner: null,
      recentTechUnlock: null,
      mapPulseTimer: 0,
      mapPulseLabel: null,
    };

    return {
      version: parsed.version ?? SAVE_SCHEMA_VERSION,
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
  // 55% idle efficiency encourages active check-ins while giving a gratifying welcome gift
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
    const merged: GameState = {
      ...freshTemplate,
      ...parsed.state,
      settlementLevels: { ...freshTemplate.settlementLevels, ...(parsed.state.settlementLevels ?? {}) },
      settlementUpgrades: { ...freshTemplate.settlementUpgrades, ...(parsed.state.settlementUpgrades ?? {}) },
      council: { ...freshTemplate.council, ...(parsed.state.council ?? {}) },
      activePolicies: { ...freshTemplate.activePolicies, ...(parsed.state.activePolicies ?? {}) },
      liveBattle: null,
      fxBanner: null,
      recentTechUnlock: null,
    };
    saveGameState(merged);
    return merged;
  } catch {
    return null;
  }
}
