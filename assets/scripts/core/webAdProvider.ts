/**
 * Web Edition Configuration & Opt-In Rewarded Ad Provider (Google AdSense H5 Games Ads).
 * Disabled by default (`webAdsEnabled: false`).
 */

export type AdPlacement =
  | 'extra_packs'
  | 'daily_double'
  | 'crisis_aid'
  | 'extend_reign'
  | 'war_orders'
  | 'scout_refresh'
  | 'day2_double'
  | 'offline_double'
  | 'battle_surge'
  | 'crisis_relief'
  | 'pity_boost';

export interface WebEditionConfig {
  readonly webAdsEnabled: boolean;
  readonly adsensePublisherId: string;
  readonly onlinePackIntervalSec: number;
  readonly onlinePackMaxStored: number;
}

export const WEB_EDITION_CONFIG: WebEditionConfig = {
  webAdsEnabled: false,
  adsensePublisherId: '',
  onlinePackIntervalSec: 180,
  onlinePackMaxStored: 5,
};

interface GoogleH5AdBreakConfig {
  type: 'reward';
  name: string;
  beforeReward?: (showAdFn: () => void) => void;
  adDismissed?: () => void;
  adViewed?: () => void;
  adBreakDone?: (placementInfo: { breakStatus?: string }) => void;
}

interface WebAdGlobals {
  __CHRONICLE_WEB_ADS_ENABLED__?: boolean;
  adBreak?: (cfg: GoogleH5AdBreakConfig) => void;
}

export function isRewardedAdUiEnabled(): boolean {
  const g = globalThis as unknown as WebAdGlobals;
  return typeof g.__CHRONICLE_WEB_ADS_ENABLED__ === 'boolean'
    ? g.__CHRONICLE_WEB_ADS_ENABLED__
    : WEB_EDITION_CONFIG.webAdsEnabled;
}

export function showWebRewardedAd(
  placement: AdPlacement,
  onReward: () => void,
  onStatus?: (status: 'completed' | 'interrupted' | 'error' | 'busy', reason?: string) => void
): void {
  const g = globalThis as unknown as WebAdGlobals;
  if (!isRewardedAdUiEnabled() || typeof g.adBreak !== 'function') {
    onStatus?.('error', 'web_ads_unavailable');
    return;
  }
  let settled = false;
  const finish = (status: 'completed' | 'interrupted' | 'error', reason?: string) => {
    if (settled) return;
    settled = true;
    onStatus?.(status, reason);
    if (status === 'completed') onReward();
  };
  try {
    g.adBreak({
      type: 'reward',
      name: placement,
      beforeReward: (show) => show(),
      adViewed: () => finish('completed'),
      adDismissed: () => finish('interrupted', 'closed_early'),
      adBreakDone: (info) => {
        if (settled) return;
        const st = info?.breakStatus ?? 'no_fill';
        finish(st === 'viewed' ? 'completed' : st === 'dismissed' ? 'interrupted' : 'error', st);
      },
    });
  } catch (err) {
    finish('error', String(err ?? 'adbreak_failed'));
  }
}
