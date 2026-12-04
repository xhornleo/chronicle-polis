export type AdPlacement =
  | 'daily_double'
  | 'extra_packs'
  | 'war_orders'
  | 'scout_refresh'
  | 'extend_reign'
  | 'crisis_aid';

interface TTRewardedAd {
  load(): Promise<void>;
  show(): Promise<void>;
  onClose(cb: (res: { isEnded?: boolean }) => void): void;
}

interface TTMinisGlobal {
  game?: {
    createRewardedVideoAd(opts: { adUnitId: string }): TTRewardedAd;
  };
}

const AD_UNIT_IDS: Record<AdPlacement, string> = {
  daily_double: 'tt_reward_daily_double',
  extra_packs: 'tt_reward_extra_packs',
  war_orders: 'tt_reward_war_orders',
  scout_refresh: 'tt_reward_scout_refresh',
  extend_reign: 'tt_reward_extend_reign',
  crisis_aid: 'tt_reward_crisis_aid',
};

export function showRewardedAd(
  placement: AdPlacement,
  onReward: () => void,
  onMockStart?: (placement: AdPlacement, done: () => void) => void
): void {
  const g = globalThis as unknown as { TTMinis?: TTMinisGlobal };
  if (g.TTMinis?.game?.createRewardedVideoAd) {
    const ad = g.TTMinis.game.createRewardedVideoAd({ adUnitId: AD_UNIT_IDS[placement] });
    ad.onClose((res) => {
      if (res && res.isEnded) onReward();
    });
    ad.load().then(() => ad.show()).catch(() => onReward());
    return;
  }
  if (onMockStart) onMockStart(placement, onReward);
  else onReward();
}
