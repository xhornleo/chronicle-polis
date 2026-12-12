import { isTikTokMinisRuntime } from '../cocos/TikTokMinisBridge';
import { AdPlacement } from './ttConfig';

/**
 * Web Edition Configuration & Pluggable Rewarded Ad Provider.
 *
 * Designed for standalone Web deployment (Cloudflare Workers at polis.xhorn.win):
 *  - Hides TikTok-specific platform retention tasks (Add to Desktop / Pin to Sidebar) on Web.
 *  - Disables fake 2.2s mock ad popups on Web.
 *  - Provides a drop-in adapter for Google AdSense H5 Games Ads (`window.adBreak`),
 *    disabled by default (`webAdsEnabled: false`) until the domain is approved and configured.
 */

export interface WebEditionConfig {
  /**
   * Toggle optional rewarded ad boost buttons on Web.
   * Keep `false` until Google AdSense H5 Games Ads (`adBreak`) is approved and loaded.
   */
  readonly webAdsEnabled: boolean;
  /** Future Google AdSense publisher ID, e.g. `ca-pub-xxxxxxxxxxxxxxxx`. */
  readonly adsensePublisherId: string;
  /** Online playtime seconds needed to charge 1 free Humanity Pack. */
  readonly onlinePackIntervalSec: number;
  /** Maximum online-charged packs banked ready to claim in Pack Sanctum. */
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
  beforeAd?: () => void;
  afterAd?: () => void;
  beforeReward?: (showAdFn: () => void) => void;
  adDismissed?: () => void;
  adViewed?: () => void;
  adBreakDone?: (placementInfo: { breakStatus?: string }) => void;
}

interface WebAdGlobals {
  __CHRONICLE_WEB_ADS_ENABLED__?: boolean;
  adBreak?: (cfg: GoogleH5AdBreakConfig) => void;
}

function getWebAdGlobals(): WebAdGlobals {
  return globalThis as unknown as WebAdGlobals;
}

/**
 * TikTok-only retention UI (Add to Desktop shortcut & Pin to Sidebar mission)
 * is only shown when running inside the TikTok Minis host.
 */
export function isTikTokRetentionUiVisible(): boolean {
  return isTikTokMinisRuntime();
}

/**
 * Returns `true` when optional rewarded ad buttons should be displayed.
 * Always `true` inside TikTok Minis; on Web, controlled by `WEB_EDITION_CONFIG.webAdsEnabled`
 * or runtime override `window.__CHRONICLE_WEB_ADS_ENABLED__`.
 */
export function isRewardedAdUiEnabled(): boolean {
  if (isTikTokMinisRuntime()) return true;
  const g = getWebAdGlobals();
  if (typeof g.__CHRONICLE_WEB_ADS_ENABLED__ === 'boolean') {
    return g.__CHRONICLE_WEB_ADS_ENABLED__;
  }
  return WEB_EDITION_CONFIG.webAdsEnabled;
}

/**
 * Triggers a Web rewarded ad via Google AdSense H5 Games Ads (`window.adBreak`).
 * Never displays a fake simulated countdown modal on Web.
 */
export function showWebRewardedAd(
  placement: AdPlacement,
  onReward: () => void,
  onStatus?: (status: 'completed' | 'interrupted' | 'error' | 'busy', reason?: string) => void
): void {
  const g = getWebAdGlobals();
  if (!isRewardedAdUiEnabled() || typeof g.adBreak !== 'function') {
    onStatus?.('error', 'web_ads_unavailable');
    return;
  }

  let settled = false;
  const finish = (status: 'completed' | 'interrupted' | 'error', reason?: string) => {
    if (settled) return;
    settled = true;
    onStatus?.(status, reason);
    if (status === 'completed') {
      onReward();
    }
  };

  try {
    g.adBreak({
      type: 'reward',
      name: placement,
      beforeReward(showAdFn) {
        showAdFn();
      },
      adViewed() {
        finish('completed');
      },
      adDismissed() {
        finish('interrupted', 'closed_early');
      },
      adBreakDone(info) {
        if (!settled) {
          const st = info?.breakStatus ?? 'no_fill';
          if (st === 'viewed') {
            finish('completed');
          } else if (st === 'dismissed') {
            finish('interrupted', 'closed_early');
          } else {
            finish('error', st);
          }
        }
      },
    });
  } catch (err) {
    finish('error', String(err ?? 'adbreak_failed'));
  }
}
