import { loadSettings, saveSettings } from '../core/storageAdapter';

/**
 * 5-Channel Recycled Web HTML5 Audio Pool (1 looping BGM + 4 round-robin SFX).
 */

export type NativeBgmTrack = 'title' | 'realm';

export type NativeSfxName =
  | 'click' | 'tab' | 'coin' | 'pack_tear' | 'card_deal' | 'jackpot'
  | 'reveal_s' | 'reveal_ss' | 'train_up' | 'build' | 'era_up' | 'quest_claim'
  | 'war_horn' | 'formation' | 'battle_clash' | 'ult_cast' | 'victory' | 'defeat' | 'crisis';

const BGM_FILES: Record<NativeBgmTrack, string> = { title: 'bgm_title', realm: 'bgm_realm' };

const SFX_VOL: Record<NativeSfxName, number> = {
  click: 0.78, tab: 0.72, coin: 0.85, pack_tear: 0.92, card_deal: 0.82, jackpot: 0.96,
  reveal_s: 0.94, reveal_ss: 1.0, train_up: 0.88, build: 0.92, era_up: 1.0, quest_claim: 0.88,
  war_horn: 0.94, formation: 0.8, battle_clash: 0.86, ult_cast: 1.0, victory: 0.96, defeat: 0.9, crisis: 0.9,
};

const SFX_MIN_GAP_MS: Partial<Record<NativeSfxName, number>> = {
  click: 35, tab: 40, coin: 48, card_deal: 35, formation: 45, battle_clash: 95,
};

const audioUrl = (name: string) => `/assets/resources/audio/${name}.mp3`;
const clamp01 = (v: number) => (Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 1);

interface Channel {
  el: HTMLAudioElement;
  src: string;
  playing: boolean;
}

function makeChannel(): Channel | null {
  if (typeof Audio === 'undefined') return null;
  const el = new Audio();
  el.preload = 'auto';
  return { el, src: '', playing: false };
}

function playChannel(ch: Channel, url: string, loop: boolean, vol: number): void {
  ch.el.loop = loop;
  ch.el.volume = clamp01(vol);
  if (ch.src !== url) {
    ch.src = url;
    ch.el.src = url;
  }
  try {
    const p = ch.el.play();
    if (p && typeof p.then === 'function') {
      p.then(() => { ch.playing = true; }).catch(() => { ch.playing = false; });
    } else {
      ch.playing = !ch.el.paused;
    }
  } catch {
    ch.playing = false;
  }
}

function stopChannel(ch: Channel | null): void {
  if (!ch) return;
  ch.playing = false;
  try { ch.el.pause(); ch.el.currentTime = 0; } catch { /* ignore */ }
}

export class NativeAudioPool {
  private bgm: Channel | null = null;
  private sfxPool: Channel[] = [];
  private sfxCursor = 0;
  private lastPlayedAt = new Map<NativeSfxName, number>();
  private bgmMuted = false;
  private sfxMuted = false;
  private bgmWanted = false;
  private currentTrack: NativeBgmTrack = 'title';
  private activeTrack: NativeBgmTrack | null = null;
  private pausedByHide = false;
  private pausedByAd = false;

  constructor() {
    this.syncFromSettings();
  }

  public syncFromSettings(): void {
    try {
      const s = loadSettings();
      this.bgmMuted = Boolean(s.bgmMuted);
      this.sfxMuted = Boolean(s.muted);
    } catch {
      this.bgmMuted = false;
      this.sfxMuted = false;
    }
  }

  private persist(): void {
    try {
      const s = loadSettings();
      s.bgmMuted = this.bgmMuted;
      s.muted = this.sfxMuted;
      saveSettings(s);
    } catch { /* ignore */ }
  }

  private tryPlayBgm(restart = false): void {
    if (!this.bgm) this.bgm = makeChannel();
    if (!this.bgm) return;
    if (restart && this.activeTrack !== this.currentTrack) stopChannel(this.bgm);
    this.activeTrack = this.currentTrack;
    playChannel(this.bgm, audioUrl(BGM_FILES[this.currentTrack]), true, this.bgmMuted ? 0 : 0.42);
  }

  public getCurrentBgmTrack(): NativeBgmTrack { return this.currentTrack; }

  public unlock(): void {
    if (this.bgmWanted && !this.bgmMuted && !this.pausedByHide && !this.pausedByAd) {
      if (!this.bgm || !this.bgm.playing || this.bgm.el.paused || this.activeTrack !== this.currentTrack) {
        this.tryPlayBgm(this.activeTrack !== this.currentTrack);
      }
    }
  }

  public startBgm(track?: NativeBgmTrack): void {
    const target = track ?? this.currentTrack;
    const changed = this.currentTrack !== target || this.activeTrack !== target;
    this.currentTrack = target;
    this.bgmWanted = true;
    if (this.bgmMuted || this.pausedByHide || this.pausedByAd) return;
    if (!changed && this.bgm?.playing && !this.bgm.el.paused) return;
    this.tryPlayBgm(changed);
  }

  public switchBgm(track: NativeBgmTrack): void {
    if (this.currentTrack === track && this.activeTrack === track && this.bgmWanted && this.bgm?.playing && !this.bgm.el.paused) return;
    this.currentTrack = track;
    this.bgmWanted = true;
    if (!this.bgmMuted && !this.pausedByHide && !this.pausedByAd) this.tryPlayBgm(true);
  }

  public stopBgm(): void { this.bgmWanted = false; this.activeTrack = null; stopChannel(this.bgm); }
  public pauseForAd(): void { this.pausedByAd = true; this.bgm?.el.pause(); this.sfxPool.forEach(stopChannel); }
  public resumeAfterAd(): void { this.pausedByAd = false; if (this.bgmWanted && !this.bgmMuted && !this.pausedByHide) this.tryPlayBgm(); }
  public handleAppHide(): void { this.pausedByHide = true; this.bgm?.el.pause(); this.sfxPool.forEach(stopChannel); }
  public handleAppShow(): void { this.pausedByHide = false; if (this.bgmWanted && !this.bgmMuted && !this.pausedByAd) this.tryPlayBgm(); }

  public isBgmMuted(): boolean { return this.bgmMuted; }
  public isSfxMuted(): boolean { return this.sfxMuted; }
  public isMuted(): boolean { return this.sfxMuted; }
  public setMuted(val: boolean): void { this.setSfxMuted(val, true); }
  public toggleMute(): boolean { return this.toggleSfxMuted(); }

  public setBgmMuted(muted: boolean, persist = true): void {
    this.bgmMuted = Boolean(muted);
    if (this.bgmMuted) { if (this.bgm) { this.bgm.playing = false; this.bgm.el.pause(); } }
    else if (this.bgmWanted && !this.pausedByHide && !this.pausedByAd) this.tryPlayBgm();
    if (persist) this.persist();
  }

  public setSfxMuted(muted: boolean, persist = true): void {
    this.sfxMuted = Boolean(muted);
    if (this.sfxMuted) this.sfxPool.forEach(stopChannel);
    if (persist) this.persist();
  }

  public toggleBgmMuted(): boolean { this.setBgmMuted(!this.bgmMuted, true); return this.bgmMuted; }
  public toggleSfxMuted(): boolean {
    this.setSfxMuted(!this.sfxMuted, true);
    if (!this.sfxMuted) this.playClick();
    return this.sfxMuted;
  }

  public playSfx(name: NativeSfxName, volumeScale = 1): void {
    if (this.sfxMuted || this.pausedByAd || this.pausedByHide) return;
    const now = Date.now();
    if (now - (this.lastPlayedAt.get(name) ?? 0) < (SFX_MIN_GAP_MS[name] ?? 24)) return;
    this.lastPlayedAt.set(name, now);

    let ch: Channel | null;
    if (this.sfxPool.length < 4) {
      ch = makeChannel();
      if (ch) this.sfxPool.push(ch);
    } else {
      ch = this.sfxPool[this.sfxCursor++ % this.sfxPool.length];
    }
    if (!ch) return;
    stopChannel(ch);
    playChannel(ch, audioUrl(name), false, 0.88 * (SFX_VOL[name] ?? 0.9) * volumeScale);
  }

  public playClick(): void { this.playSfx('click'); }
  public playTabSwitch(): void { this.playSfx('tab'); }
  public playCoin(): void { this.playSfx('coin'); }
  public playPackTear(): void { this.playSfx('pack_tear'); }
  public playCardDeal(_idx = 0): void { this.playSfx('card_deal'); }
  public playJackpot(): void { this.playSfx('jackpot'); }
  public playRareReveal(r: 'S' | 'SS'): void { this.playSfx(r === 'SS' ? 'reveal_ss' : 'reveal_s'); }
  public playTrainUp(): void { this.playSfx('train_up'); }
  public playBuild(): void { this.playSfx('build'); }
  public playEraUp(): void { this.playSfx('era_up'); }
  public playQuestClaim(): void { this.playSfx('quest_claim'); }
  public playWarHorn(): void { this.playSfx('war_horn'); }
  public playFormationSelect(): void { this.playSfx('formation'); }
  public playBattleClash(_f?: 'phalanx' | 'cavalry' | 'volley'): void { this.playSfx('battle_clash'); }
  public playUltCast(): void { this.playSfx('ult_cast'); }
  public playVictory(): void { this.playSfx('victory'); }
  public playDefeat(): void { this.playSfx('defeat'); }
  public playCrisis(): void { this.playSfx('crisis'); }

  public destroy(): void {
    stopChannel(this.bgm);
    this.bgm = null;
    this.sfxPool.forEach(stopChannel);
    this.sfxPool = [];
  }
}

export const nativeAudio = new NativeAudioPool();
