import { loadSettings, saveSettings } from '../core/storageAdapter';
import { getTTNativeHost, isTikTokNative } from './nativeEnv';

/**
 * Chronicle Polis — Native Audio Pool (1 BGM + 4-Slot Recycled SFX Pool)
 *
 * Strictly uses AT MOST 5 simultaneous audio channels (1 looping BGM + 4 round-robin SFX)
 * so TikTok Minis Native's 10-channel hardware audio limit is NEVER exhausted.
 *
 * Plays all 21 bundled MP3 clips (`audio/bgm_title.mp3`, `audio/bgm_realm.mp3` + 19 SFX):
 *  - TikTok Native: `tt.createInnerAudioContext()` loading `'audio/<name>.mp3'`
 *  - Vite Web Preview: `HTMLAudioElement` loading `'/assets/resources/audio/<name>.mp3'`
 */

export type NativeBgmTrack = 'title' | 'realm';

export const BGM_TRACK_FILES: Record<NativeBgmTrack, string> = {
  title: 'bgm_title',
  realm: 'bgm_realm',
};

export type NativeSfxName =
  | 'click'
  | 'tab'
  | 'coin'
  | 'pack_tear'
  | 'card_deal'
  | 'jackpot'
  | 'reveal_s'
  | 'reveal_ss'
  | 'train_up'
  | 'build'
  | 'era_up'
  | 'quest_claim'
  | 'war_horn'
  | 'formation'
  | 'battle_clash'
  | 'ult_cast'
  | 'victory'
  | 'defeat'
  | 'crisis';

export const BGM_AUDIO_NAME = 'bgm_realm' as const;

export const ALL_NATIVE_SFX: readonly NativeSfxName[] = [
  'click',
  'tab',
  'coin',
  'pack_tear',
  'card_deal',
  'jackpot',
  'reveal_s',
  'reveal_ss',
  'train_up',
  'build',
  'era_up',
  'quest_claim',
  'war_horn',
  'formation',
  'battle_clash',
  'ult_cast',
  'victory',
  'defeat',
  'crisis',
] as const;

const SFX_VOLUME_SCALE: Record<NativeSfxName, number> = {
  click: 0.78,
  tab: 0.72,
  coin: 0.85,
  pack_tear: 0.92,
  card_deal: 0.82,
  jackpot: 0.96,
  reveal_s: 0.94,
  reveal_ss: 1.0,
  train_up: 0.88,
  build: 0.92,
  era_up: 1.0,
  quest_claim: 0.88,
  war_horn: 0.94,
  formation: 0.8,
  battle_clash: 0.86,
  ult_cast: 1.0,
  victory: 0.96,
  defeat: 0.9,
  crisis: 0.9,
};

const SFX_MIN_GAP_MS: Partial<Record<NativeSfxName, number>> = {
  click: 35,
  tab: 40,
  coin: 48,
  card_deal: 35,
  formation: 45,
  battle_clash: 95,
};

const SFX_POOL_SIZE = 4;

interface TTInnerAudioContext {
  src: string;
  loop: boolean;
  volume: number;
  autoplay?: boolean;
  obeyMuteSwitch?: boolean;
  paused?: boolean;
  play: () => void;
  pause: () => void;
  stop: () => void;
  seek?: (pos: number) => void;
  destroy?: () => void;
  onError?: (cb: (err?: unknown) => void) => void;
  onEnded?: (cb: () => void) => void;
}

interface TTAudioFactoryHost {
  createInnerAudioContext?: () => TTInnerAudioContext;
}

interface AudioChannel {
  setSource(src: string): void;
  setLoop(loop: boolean): void;
  setVolume(vol: number): void;
  play(): void;
  pause(): void;
  stop(): void;
  isPlaying(): boolean;
  destroy(): void;
}

function resolveAudioUrl(name: string): string {
  const file = `audio/${name}.mp3`;
  if (isTikTokNative()) {
    return file;
  }
  if (typeof location !== 'undefined' && /^https?:$/i.test(location.protocol)) {
    return `/assets/resources/${file}`;
  }
  return file;
}

function clamp01(v: number): number {
  if (!Number.isFinite(v)) return 1;
  return Math.max(0, Math.min(1, v));
}

function createAudioChannel(): AudioChannel | null {
  const host = getTTNativeHost() as TTAudioFactoryHost | null;
  if (host && typeof host.createInnerAudioContext === 'function') {
    const ctx = host.createInnerAudioContext();
    try {
      ctx.obeyMuteSwitch = true;
    } catch {
      // ignore
    }
    ctx.onError?.(() => {
      // prevent unhandled runtime error logs on missing/interrupted audio
    });
    let currentSrc = '';
    let playing = false;
    ctx.onEnded?.(() => {
      if (!ctx.loop) playing = false;
    });
    return {
      setSource(src: string) {
        if (currentSrc !== src) {
          currentSrc = src;
          ctx.src = src;
        }
      },
      setLoop(loop: boolean) {
        ctx.loop = loop;
      },
      setVolume(vol: number) {
        ctx.volume = clamp01(vol);
      },
      play() {
        try {
          ctx.play();
          playing = true;
        } catch {
          playing = false;
        }
      },
      pause() {
        playing = false;
        try {
          ctx.pause();
        } catch {
          // ignore
        }
      },
      stop() {
        playing = false;
        try {
          ctx.stop();
        } catch {
          try {
            ctx.pause();
            ctx.seek?.(0);
          } catch {
            // ignore
          }
        }
      },
      isPlaying() {
        if (typeof ctx.paused === 'boolean') {
          return !ctx.paused && playing;
        }
        return playing;
      },
      destroy() {
        playing = false;
        try {
          ctx.stop();
        } catch {
          // ignore
        }
        try {
          ctx.destroy?.();
        } catch {
          // ignore
        }
      },
    };
  }

  if (typeof Audio !== 'undefined') {
    const el = new Audio();
    el.preload = 'auto';
    let currentSrc = '';
    let playing = false;
    return {
      setSource(src: string) {
        if (currentSrc !== src) {
          currentSrc = src;
          el.src = src;
        }
      },
      setLoop(loop: boolean) {
        el.loop = loop;
      },
      setVolume(vol: number) {
        el.volume = clamp01(vol);
      },
      play() {
        try {
          const p = el.play();
          if (p && typeof p.then === 'function') {
            p.then(() => {
              playing = true;
            }).catch(() => {
              playing = false;
            });
          } else {
            playing = !el.paused;
          }
        } catch {
          playing = false;
        }
      },
      pause() {
        playing = false;
        try {
          el.pause();
        } catch {
          // ignore
        }
      },
      stop() {
        playing = false;
        try {
          el.pause();
          el.currentTime = 0;
        } catch {
          // ignore
        }
      },
      isPlaying() {
        return playing && !el.paused;
      },
      destroy() {
        playing = false;
        try {
          el.pause();
          el.src = '';
        } catch {
          // ignore
        }
      },
    };
  }

  return null;
}

export class NativeAudioPool {
  private bgmChannel: AudioChannel | null = null;
  private sfxPool: AudioChannel[] = [];
  private sfxCursor = 0;
  private lastPlayedAt = new Map<NativeSfxName, number>();

  private bgmMuted = false;
  private sfxMuted = false;
  private bgmVolume = 0.42;
  private sfxVolume = 0.88;

  private bgmWanted = false;
  private currentBgmTrack: NativeBgmTrack = 'title';
  private activeBgmTrack: NativeBgmTrack | null = null;
  private unlocked = false;
  private pausedByHide = false;
  private pausedByAd = false;

  constructor() {
    this.syncFromSettings();
  }

  public syncFromSettings(): void {
    try {
      const settings = loadSettings();
      this.bgmMuted = Boolean(settings.bgmMuted);
      this.sfxMuted = Boolean(settings.muted);
    } catch {
      this.bgmMuted = false;
      this.sfxMuted = false;
    }
  }

  private persistMuteFlags(): void {
    try {
      const settings = loadSettings();
      settings.bgmMuted = this.bgmMuted;
      settings.muted = this.sfxMuted;
      saveSettings(settings);
    } catch {
      // ignore storage failure
    }
  }

  private ensureBgmChannel(): AudioChannel | null {
    if (!this.bgmChannel) {
      this.bgmChannel = createAudioChannel();
      if (this.bgmChannel) {
        this.bgmChannel.setLoop(true);
        this.bgmChannel.setVolume(this.bgmMuted ? 0 : this.bgmVolume);
        this.bgmChannel.setSource(resolveAudioUrl(BGM_TRACK_FILES[this.currentBgmTrack]));
      }
    }
    return this.bgmChannel;
  }

  private nextSfxChannel(): AudioChannel | null {
    if (this.sfxPool.length < SFX_POOL_SIZE) {
      const ch = createAudioChannel();
      if (ch) {
        ch.setLoop(false);
        this.sfxPool.push(ch);
        return ch;
      }
      return null;
    }
    const ch = this.sfxPool[this.sfxCursor % this.sfxPool.length];
    this.sfxCursor = (this.sfxCursor + 1) % this.sfxPool.length;
    return ch;
  }

  public getCurrentBgmTrack(): NativeBgmTrack {
    return this.currentBgmTrack;
  }

  /** Call on first user touch/pointer gesture to satisfy iOS/Android autoplay rules. */
  public unlock(): void {
    const needsResume =
      this.bgmWanted &&
      !this.bgmMuted &&
      !this.pausedByHide &&
      !this.pausedByAd &&
      (!this.bgmChannel || !this.bgmChannel.isPlaying() || this.activeBgmTrack !== this.currentBgmTrack);
    this.unlocked = true;
    if (needsResume) {
      this.tryPlayBgm(this.activeBgmTrack !== this.currentBgmTrack);
    }
  }

  public startBgm(track?: NativeBgmTrack): void {
    const target: NativeBgmTrack = track ?? this.currentBgmTrack;
    const trackChanged = this.currentBgmTrack !== target || this.activeBgmTrack !== target;
    this.currentBgmTrack = target;
    this.bgmWanted = true;
    if (this.bgmMuted || this.pausedByHide || this.pausedByAd) return;
    if (!trackChanged && this.bgmChannel?.isPlaying()) return;
    this.tryPlayBgm(trackChanged);
  }

  /**
   * Switches between `'title'` (`bgm_title.mp3`) and `'realm'` (`bgm_realm.mp3`)
   * using the single shared BGM channel (stays strictly inside TikTok's <=5 channel budget).
   * Clean no-op if already actively playing the requested track.
   */
  public switchBgm(track: NativeBgmTrack): void {
    if (
      this.currentBgmTrack === track &&
      this.activeBgmTrack === track &&
      this.bgmWanted &&
      this.bgmChannel?.isPlaying()
    ) {
      return;
    }
    this.currentBgmTrack = track;
    this.bgmWanted = true;
    if (this.bgmMuted || this.pausedByHide || this.pausedByAd) return;
    this.tryPlayBgm(true);
  }

  public stopBgm(): void {
    this.bgmWanted = false;
    this.activeBgmTrack = null;
    this.bgmChannel?.stop();
  }

  private tryPlayBgm(restartForTrackSwitch = false): void {
    const ch = this.ensureBgmChannel();
    if (!ch) return;
    const nextUrl = resolveAudioUrl(BGM_TRACK_FILES[this.currentBgmTrack]);
    if (restartForTrackSwitch && this.activeBgmTrack !== this.currentBgmTrack) {
      ch.stop();
    }
    ch.setLoop(true);
    ch.setVolume(this.bgmMuted ? 0 : this.bgmVolume);
    ch.setSource(nextUrl);
    this.activeBgmTrack = this.currentBgmTrack;
    ch.play();
  }

  public pauseForAd(): void {
    this.pausedByAd = true;
    this.bgmChannel?.pause();
    for (const ch of this.sfxPool) ch.stop();
  }

  public resumeAfterAd(): void {
    this.pausedByAd = false;
    if (this.bgmWanted && !this.bgmMuted && !this.pausedByHide) {
      this.tryPlayBgm();
    }
  }

  public handleAppHide(): void {
    this.pausedByHide = true;
    this.bgmChannel?.pause();
    for (const ch of this.sfxPool) ch.stop();
  }

  public handleAppShow(): void {
    this.pausedByHide = false;
    if (this.bgmWanted && !this.bgmMuted && !this.pausedByAd) {
      this.tryPlayBgm();
    }
  }

  public isBgmMuted(): boolean {
    return this.bgmMuted;
  }

  public isSfxMuted(): boolean {
    return this.sfxMuted;
  }

  public setBgmMuted(muted: boolean, persist = true): void {
    this.bgmMuted = Boolean(muted);
    if (this.bgmMuted) {
      this.bgmChannel?.pause();
    } else if (this.bgmWanted && !this.pausedByHide && !this.pausedByAd) {
      this.tryPlayBgm();
    }
    if (persist) this.persistMuteFlags();
  }

  public setSfxMuted(muted: boolean, persist = true): void {
    this.sfxMuted = Boolean(muted);
    if (this.sfxMuted) {
      for (const ch of this.sfxPool) ch.stop();
    }
    if (persist) this.persistMuteFlags();
  }

  public toggleBgmMuted(): boolean {
    this.setBgmMuted(!this.bgmMuted, true);
    return this.bgmMuted;
  }

  public toggleSfxMuted(): boolean {
    this.setSfxMuted(!this.sfxMuted, true);
    if (!this.sfxMuted) this.playClick();
    return this.sfxMuted;
  }

  // Compatibility aliases with `core/soundEngine.ts`
  public isMuted(): boolean {
    return this.sfxMuted;
  }

  public setMuted(val: boolean): void {
    this.setSfxMuted(val, true);
  }

  public toggleMute(): boolean {
    return this.toggleSfxMuted();
  }

  public playSfx(name: NativeSfxName, volumeScale = 1): void {
    if (this.sfxMuted || this.pausedByAd || this.pausedByHide) return;

    const now = Date.now();
    const minGap = SFX_MIN_GAP_MS[name] ?? 24;
    const prev = this.lastPlayedAt.get(name) ?? 0;
    if (now - prev < minGap) return;
    this.lastPlayedAt.set(name, now);

    const ch = this.nextSfxChannel();
    if (!ch) return;
    ch.stop();
    ch.setLoop(false);
    ch.setVolume(this.sfxVolume * (SFX_VOLUME_SCALE[name] ?? 0.9) * volumeScale);
    ch.setSource(resolveAudioUrl(name));
    ch.play();
  }

  // --- Full `soundEngine.ts`-compatible helper methods ---
  public playClick(): void {
    this.playSfx('click');
  }

  public playTabSwitch(): void {
    this.playSfx('tab');
  }

  public playCoin(): void {
    this.playSfx('coin');
  }

  public playPackTear(): void {
    this.playSfx('pack_tear');
  }

  public playCardDeal(_idx = 0): void {
    this.playSfx('card_deal');
  }

  public playJackpot(): void {
    this.playSfx('jackpot');
  }

  public playRareReveal(rarity: 'S' | 'SS'): void {
    this.playSfx(rarity === 'SS' ? 'reveal_ss' : 'reveal_s');
  }

  public playTrainUp(): void {
    this.playSfx('train_up');
  }

  public playBuild(): void {
    this.playSfx('build');
  }

  public playEraUp(): void {
    this.playSfx('era_up');
  }

  public playQuestClaim(): void {
    this.playSfx('quest_claim');
  }

  public playWarHorn(): void {
    this.playSfx('war_horn');
  }

  public playFormationSelect(): void {
    this.playSfx('formation');
  }

  public playBattleClash(_formation: 'phalanx' | 'cavalry' | 'volley' = 'phalanx'): void {
    this.playSfx('battle_clash');
  }

  public playUltCast(): void {
    this.playSfx('ult_cast');
  }

  public playVictory(): void {
    this.playSfx('victory');
  }

  public playDefeat(): void {
    this.playSfx('defeat');
  }

  public playCrisis(): void {
    this.playSfx('crisis');
  }

  public destroy(): void {
    this.bgmChannel?.destroy();
    this.bgmChannel = null;
    for (const ch of this.sfxPool) ch.destroy();
    this.sfxPool = [];
  }
}

export const nativeAudio = new NativeAudioPool();
