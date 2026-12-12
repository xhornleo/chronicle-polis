/**
 * Central TikTok Minis (TT Game) runtime configuration for Chronicle Polis.
 * Monetization mode: IAA ONLY (Rewarded Video Ads). Zero IAP, zero analytics/tracking.
 *
 * NOTE: Never store upload secrets, OAuth tokens, or private keys in this file!
 * Upload credentials belong strictly in gitignored `.env.local` / local deploy scripts.
 */

export type AdPlacement =
  | 'daily_double'
  | 'extra_packs'
  | 'war_orders'
  | 'scout_refresh'
  | 'extend_reign'
  | 'crisis_aid'
  | 'day2_double';

export interface TikTokRuntimeConfig {
  readonly projectName: string;
  readonly appId: string;
  readonly numericAppId: string;
  readonly defaultLang: 'en' | 'zh' | 'es';
  readonly monetization: 'IAA_ONLY';
  readonly analyticsEnabled: false;
  readonly iapEnabled: false;
  readonly defaultRewardedAdUnitId: string;
  readonly rewardedAdUnitIds: Record<AdPlacement, string>;
  readonly simulateCapsuleOnWeb: boolean;
  readonly rewardedAdLoadTimeoutMs: number;
  readonly rewardedAdPlayTimeoutMs: number;
  readonly shortcutTimeoutMs: number;
}

const REWARDED_MAIN_AD_UNIT = 'ad7715394030145685524';

/**
 * Runtime values for the Chronicle Polis TikTok Minis project.
 * Provisioned in TikTok Minis Console (TAURUSX GLOBAL, IAA ONLY).
 */
export const TT_CONFIG: TikTokRuntimeConfig = {
  projectName: 'Chronicle Polis',
  appId: 'mg26i6plfdzf63es',
  numericAppId: '7715430536029833236',
  defaultLang: 'en',
  monetization: 'IAA_ONLY',
  analyticsEnabled: false,
  iapEnabled: false,
  defaultRewardedAdUnitId: REWARDED_MAIN_AD_UNIT,
  rewardedAdUnitIds: {
    daily_double: REWARDED_MAIN_AD_UNIT,
    extra_packs: REWARDED_MAIN_AD_UNIT,
    war_orders: REWARDED_MAIN_AD_UNIT,
    scout_refresh: REWARDED_MAIN_AD_UNIT,
    extend_reign: REWARDED_MAIN_AD_UNIT,
    crisis_aid: REWARDED_MAIN_AD_UNIT,
    day2_double: REWARDED_MAIN_AD_UNIT,
  },
  simulateCapsuleOnWeb: false,
  rewardedAdLoadTimeoutMs: 12000,
  rewardedAdPlayTimeoutMs: 120000,
  shortcutTimeoutMs: 15000,
};

export function getActiveAppId(): string {
  const g = globalThis as unknown as { __CHRONICLE_TT_APP_ID__?: string };
  if (typeof g.__CHRONICLE_TT_APP_ID__ === 'string' && g.__CHRONICLE_TT_APP_ID__.trim()) {
    return g.__CHRONICLE_TT_APP_ID__.trim();
  }
  return TT_CONFIG.appId;
}

export function resolveRewardedAdUnitId(placement: AdPlacement): string {
  const g = globalThis as unknown as { __CHRONICLE_TT_AD_UNITS__?: Partial<Record<AdPlacement | 'default', string>> };
  const override = g.__CHRONICLE_TT_AD_UNITS__?.[placement] ?? g.__CHRONICLE_TT_AD_UNITS__?.default;
  if (typeof override === 'string' && override.trim()) return override.trim();
  return TT_CONFIG.rewardedAdUnitIds[placement] || TT_CONFIG.defaultRewardedAdUnitId;
}
