import {
  AudioClip,
  AudioSource,
  Game,
  game,
  Input,
  input,
  isValid,
  Node,
  resources,
} from 'cc';

/**
 * Chronicle Polis — Native Audio Manager (Cocos Creator 3.8 + TikTok Minis Native)
 *
 * Plays our studio-synthesized warm civilization BGM loop (`assets/resources/audio/bgm_realm.mp3`)
 * and all 19 tactile SFX clips via Cocos `AudioSource` (`resources.load('audio/<name>', AudioClip)`),
 * with automatic `TTMinis.game` / `tt.createInnerAudioContext()` fallback, iOS/Android first-touch
 * autoplay unlock, app hide/show lifecycle pause/resume, and channel-saturation throttling.
 *
 * IMPORTANT: Ensure `"audio"` is enabled in `settings/v2/packages/engine.json` (`includeModules`)
 * and `scripts/build-tiktok-preview.mjs` (`includedModules`).
 */

export type SfxName =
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

export const BGM_CLIP_NAME = 'bgm_realm' as const;

export const ALL_SFX_NAMES: readonly SfxName[] = [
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

const PRELOAD_SFX_NAMES: readonly SfxName[] = [
  'click',
  'tab',
  'coin',
  'pack_tear',
  'card_deal',
  'quest_claim',
  'build',
  'formation',
];

const SFX_VOLUME_MAP: Record<SfxName, number> = {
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
  formation: 0.80,
  battle_clash: 0.86,
  ult_cast: 1.0,
  victory: 0.96,
  defeat: 0.90,
  crisis: 0.90,
};

/** Per-SFX minimum replay gap (ms) to prevent exhausting TikTok Minis' 10-channel audio pool */
const SFX_MIN_INTERVAL_MS: Partial<Record<SfxName, number>> = {
  click: 35,
  tab: 40,
  coin: 48,
  card_deal: 35,
  formation: 45,
  battle_clash: 90,
};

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
  destroy: () => void;
  onEnded?: (cb: () => void) => void;
  onError?: (cb: (err?: unknown) => void) => void;
  onPlay?: (cb: () => void) => void;
}

interface TTAudioHost {
  createInnerAudioContext?: () => TTInnerAudioContext;
  onTouchStart?: (cb: () => void) => void;
  offTouchStart?: (cb: () => void) => void;
  onShow?: (cb: () => void) => void;
  offShow?: (cb: () => void) => void;
  onHide?: (cb: () => void) => void;
  offHide?: (cb: () => void) => void;
}

function getTTAudioHost(): TTAudioHost | null {
  const g = globalThis as unknown as {
    TTMinis?: { game?: TTAudioHost };
    tt?: TTAudioHost;
  };
  if (g.TTMinis?.game && typeof g.TTMinis.game === 'object') return g.TTMinis.game;
  if (g.tt && typeof g.tt === 'object') return g.tt;
  return null;
}

function clamp01(val: number): number {
  if (!Number.isFinite(val)) return 1;
  return Math.max(0, Math.min(1, val));
}

export class NativeAudioManager {
  private hostNode: Node | null = null;
  private bgmNode: Node | null = null;
  private sfxNode: Node | null = null;
  private bgmSource: AudioSource | null = null;
  private sfxSource: AudioSource | null = null;

  private clipCache = new Map<string, AudioClip>();
  private loadingClips = new Map<string, Promise<AudioClip | null>>();
  private lastPlayedAt = new Map<SfxName, number>();

  private bgmMuted = false;
  private sfxMuted = false;
  private bgmVolume = 0.42;
  private sfxVolume = 0.88;

  private bgmWanted = false;
  private pausedByLifecycle = false;
  private pausedByAd = false;
  private gestureUnlocked = false;
  private unlockListenersBound = false;
  private lifecycleBound = false;

  // Fallback TikTok native InnerAudioContext handles when AudioSource is unavailable
  private ttBgmCtx: TTInnerAudioContext | null = null;
  private ttBgmPlaying = false;
  private activeTtSfx = new Set<TTInnerAudioContext>();

  private readonly onUnlockGesture = (): void => {
    this.unlock();
  };

  private readonly onAppHide = (): void => {
    this.pausedByLifecycle = true;
    this.pauseBgmInternal();
  };

  private readonly onAppShow = (): void => {
    this.pausedByLifecycle = false;
    if (this.bgmWanted && !this.bgmMuted && !this.pausedByAd) {
      this.tryPlayBgm();
    }
  };

  /**
   * Bind audio sources to a persistent root Cocos Node (typically the Canvas / GameBootstrap node).
   * Safe to call once at startup or again if the scene root node is recreated.
   */
  public init(hostNode: Node): void {
    if (!hostNode || !isValid(hostNode)) return;
    if (this.hostNode === hostNode && isValid(this.bgmSource) && isValid(this.sfxSource)) {
      return;
    }

    this.unbindHostUnlock();
    this.hostNode = hostNode;

    // Dedicated BGM child node + AudioSource
    let bgmNode = hostNode.getChildByName('__NativeAudioBgm');
    if (!bgmNode || !isValid(bgmNode)) {
      bgmNode = new Node('__NativeAudioBgm');
      hostNode.addChild(bgmNode);
    }
    this.bgmNode = bgmNode;
    const bgmSrc = bgmNode.getComponent(AudioSource) ?? bgmNode.addComponent(AudioSource);
    bgmSrc.playOnAwake = false;
    bgmSrc.loop = true;
    bgmSrc.volume = this.bgmMuted ? 0 : this.bgmVolume;
    this.bgmSource = bgmSrc;

    // Dedicated SFX child node + AudioSource for playOneShot
    let sfxNode = hostNode.getChildByName('__NativeAudioSfx');
    if (!sfxNode || !isValid(sfxNode)) {
      sfxNode = new Node('__NativeAudioSfx');
      hostNode.addChild(sfxNode);
    }
    this.sfxNode = sfxNode;
    const sfxSrc = sfxNode.getComponent(AudioSource) ?? sfxNode.addComponent(AudioSource);
    sfxSrc.playOnAwake = false;
    sfxSrc.loop = false;
    sfxSrc.volume = this.sfxMuted ? 0 : this.sfxVolume;
    this.sfxSource = sfxSrc;

    this.bindUnlockListeners();
    this.bindLifecycleListeners();
    this.preloadCommon();

    if (this.bgmWanted && !this.bgmMuted && !this.pausedByAd && !this.pausedByLifecycle) {
      this.tryPlayBgm();
    }
  }

  /** Pre-warm BGM and the most frequent UI/gameplay SFX asynchronously */
  public preloadCommon(): void {
    void this.loadClip(BGM_CLIP_NAME);
    for (const name of PRELOAD_SFX_NAMES) {
      void this.loadClip(name);
    }
  }

  /** Start (or queue for first-touch unlock) the looping warm realm BGM */
  public startBgm(): void {
    this.bgmWanted = true;
    if (this.bgmMuted || this.pausedByAd || this.pausedByLifecycle) return;
    this.tryPlayBgm();
  }

  /** Stop the BGM loop completely */
  public stopBgm(): void {
    this.bgmWanted = false;
    this.stopBgmInternal();
  }

  /** Mute or unmute BGM independently from SFX */
  public setBgmMuted(muted: boolean): void {
    const next = Boolean(muted);
    if (this.bgmMuted === next) return;
    this.bgmMuted = next;

    if (next) {
      this.pauseBgmInternal();
    } else if (this.bgmWanted && !this.pausedByAd && !this.pausedByLifecycle) {
      this.tryPlayBgm();
    }
  }

  /** Mute or unmute SFX independently from BGM */
  public setSfxMuted(muted: boolean): void {
    this.sfxMuted = Boolean(muted);
    if (this.sfxSource && isValid(this.sfxSource)) {
      this.sfxSource.volume = this.sfxMuted ? 0 : this.sfxVolume;
    }
    if (this.sfxMuted) {
      this.stopAllFallbackSfx();
    }
  }

  public isBgmMuted(): boolean {
    return this.bgmMuted;
  }

  public isSfxMuted(): boolean {
    return this.sfxMuted;
  }

  public toggleBgmMuted(): boolean {
    this.setBgmMuted(!this.bgmMuted);
    return this.bgmMuted;
  }

  public toggleSfxMuted(): boolean {
    this.setSfxMuted(!this.sfxMuted);
    if (!this.sfxMuted) this.playClick();
    return this.sfxMuted;
  }

  public setBgmVolume(volume: number): void {
    this.bgmVolume = clamp01(volume);
    if (!this.bgmMuted) {
      if (this.bgmSource && isValid(this.bgmSource)) {
        this.bgmSource.volume = this.bgmVolume;
      }
      if (this.ttBgmCtx) {
        this.ttBgmCtx.volume = this.bgmVolume;
      }
    }
  }

  public setSfxVolume(volume: number): void {
    this.sfxVolume = clamp01(volume);
    if (!this.sfxMuted && this.sfxSource && isValid(this.sfxSource)) {
      this.sfxSource.volume = this.sfxVolume;
    }
  }

  /** Pause BGM cleanly before showing a TikTok Rewarded Video Ad */
  public pauseForAd(): void {
    this.pausedByAd = true;
    this.pauseBgmInternal();
  }

  /** Resume BGM after closing a TikTok Rewarded Video Ad */
  public resumeAfterAd(): void {
    this.pausedByAd = false;
    if (this.bgmWanted && !this.bgmMuted && !this.pausedByLifecycle) {
      this.tryPlayBgm();
    }
  }

  /**
   * Called automatically on the first pointer/touch event (and safe to call from any UI handler)
   * to unlock iOS/Android/Web autoplay restrictions and begin BGM if queued.
   */
  public unlock(): void {
    const firstUnlock = !this.gestureUnlocked;
    this.gestureUnlocked = true;

    if (this.bgmWanted && !this.bgmMuted && !this.pausedByAd && !this.pausedByLifecycle) {
      if (!this.isBgmPlaying()) {
        this.tryPlayBgm();
      }
    }

    // Keep listeners unbound once unlocked AND BGM has actually started (or isn't wanted)
    if (firstUnlock && (!this.bgmWanted || this.bgmMuted || this.isBgmPlaying())) {
      this.unbindUnlockListeners();
    }
  }

  /** Play any of the 19 bundled SFX clips by name */
  public play(name: SfxName, volumeScale = 1): void {
    // Any user-triggered SFX can also rescue initially blocked BGM on iOS/Android
    if (this.bgmWanted && !this.bgmMuted && !this.pausedByAd && !this.pausedByLifecycle && !this.isBgmPlaying()) {
      this.tryPlayBgm();
    }

    if (this.sfxMuted) return;

    const minGap = SFX_MIN_INTERVAL_MS[name] ?? 20;
    const now = Date.now();
    const prev = this.lastPlayedAt.get(name) ?? 0;
    if (now - prev < minGap) return;
    this.lastPlayedAt.set(name, now);

    const effectiveVol = clamp01(this.sfxVolume * (SFX_VOLUME_MAP[name] ?? 0.85) * volumeScale);
    if (effectiveVol <= 0.001) return;

    const cached = this.clipCache.get(name);
    if (cached) {
      this.playSfxClip(cached, effectiveVol);
      return;
    }

    void this.loadClip(name).then((clip) => {
      if (clip && !this.sfxMuted) {
        this.playSfxClip(clip, effectiveVol);
      }
    });
  }

  // --- Convenience helpers matching assets/scripts/core/soundEngine.ts ---

  public playClick(): void {
    this.play('click');
  }

  public playTabSwitch(): void {
    this.play('tab');
  }

  public playCoin(): void {
    this.play('coin');
  }

  public playPackTear(): void {
    this.play('pack_tear');
  }

  public playCardDeal(idx = 0): void {
    const scale = clamp01(0.88 + Math.min(4, Math.max(0, idx)) * 0.03);
    this.play('card_deal', scale);
  }

  public playJackpot(): void {
    this.play('jackpot');
  }

  public playRareReveal(rarity: 'S' | 'SS'): void {
    this.play(rarity === 'SS' ? 'reveal_ss' : 'reveal_s');
  }

  public playTrainUp(): void {
    this.play('train_up');
  }

  public playBuild(): void {
    this.play('build');
  }

  public playEraUp(): void {
    this.play('era_up');
  }

  public playQuestClaim(): void {
    this.play('quest_claim');
  }

  public playWarHorn(): void {
    this.play('war_horn');
  }

  public playFormationSelect(): void {
    this.play('formation');
  }

  public playBattleClash(_formation?: 'phalanx' | 'cavalry' | 'volley'): void {
    this.play('battle_clash');
  }

  public playUltCast(): void {
    this.play('ult_cast');
  }

  public playVictory(): void {
    this.play('victory');
  }

  public playDefeat(): void {
    this.play('defeat');
  }

  public playCrisis(): void {
    this.play('crisis');
  }

  /** Clean up listeners and fallback contexts */
  public dispose(): void {
    this.stopBgm();
    this.stopAllFallbackSfx();
    this.unbindUnlockListeners();
    this.unbindLifecycleListeners();
    if (this.ttBgmCtx) {
      try {
        this.ttBgmCtx.stop();
        this.ttBgmCtx.destroy();
      } catch {
        // Ignore host teardown errors
      }
      this.ttBgmCtx = null;
      this.ttBgmPlaying = false;
    }
    this.hostNode = null;
    this.bgmNode = null;
    this.sfxNode = null;
    this.bgmSource = null;
    this.sfxSource = null;
  }

  // --- Internal Loading & Playback ---

  private loadClip(name: string): Promise<AudioClip | null> {
    const existing = this.clipCache.get(name);
    if (existing) return Promise.resolve(existing);

    const inFlight = this.loadingClips.get(name);
    if (inFlight) return inFlight;

    const promise = new Promise<AudioClip | null>((resolve) => {
      try {
        resources.load(`audio/${name}`, AudioClip, (err, clip) => {
          this.loadingClips.delete(name);
          if (err || !clip) {
            resolve(null);
            return;
          }
          this.clipCache.set(name, clip);
          resolve(clip);
        });
      } catch {
        this.loadingClips.delete(name);
        resolve(null);
      }
    });

    this.loadingClips.set(name, promise);
    return promise;
  }

  private isBgmPlaying(): boolean {
    if (this.bgmSource && isValid(this.bgmSource)) {
      if (this.bgmSource.playing) return true;
      if (this.bgmSource.state === AudioSource.AudioState.PLAYING) return true;
    }
    return this.ttBgmPlaying;
  }

  private tryPlayBgm(): void {
    const cached = this.clipCache.get(BGM_CLIP_NAME);
    if (cached) {
      this.playBgmClip(cached);
      return;
    }

    void this.loadClip(BGM_CLIP_NAME).then((clip) => {
      if (clip && this.bgmWanted && !this.bgmMuted && !this.pausedByAd && !this.pausedByLifecycle) {
        this.playBgmClip(clip);
      }
    });
  }

  private playBgmClip(clip: AudioClip): void {
    if (this.bgmSource && isValid(this.bgmSource)) {
      try {
        const src = this.bgmSource;
        src.loop = true;
        src.volume = this.bgmVolume;
        if (src.clip !== clip) {
          src.clip = clip;
        }
        if (!src.playing) {
          src.play();
        }
        return;
      } catch {
        // Fall through to TikTok InnerAudioContext fallback
      }
    }

    this.playBgmFallback(clip);
  }

  private playBgmFallback(clip: AudioClip): void {
    const ttHost = getTTAudioHost();
    const url = clip.nativeUrl;
    if (!ttHost?.createInnerAudioContext || !url) return;

    try {
      if (!this.ttBgmCtx) {
        const ctx = ttHost.createInnerAudioContext();
        ctx.src = url;
        ctx.loop = true;
        ctx.volume = this.bgmVolume;
        ctx.onPlay?.(() => {
          this.ttBgmPlaying = true;
        });
        ctx.onError?.(() => {
          this.ttBgmPlaying = false;
        });
        this.ttBgmCtx = ctx;
      }
      this.ttBgmCtx.loop = true;
      this.ttBgmCtx.volume = this.bgmVolume;
      this.ttBgmCtx.play();
      this.ttBgmPlaying = true;
    } catch {
      this.ttBgmPlaying = false;
    }
  }

  private pauseBgmInternal(): void {
    if (this.bgmSource && isValid(this.bgmSource)) {
      try {
        if (this.bgmSource.playing) {
          this.bgmSource.pause();
        }
      } catch {
        // Ignore pause errors
      }
    }
    if (this.ttBgmCtx) {
      try {
        this.ttBgmCtx.pause();
      } catch {
        // Ignore pause errors
      }
      this.ttBgmPlaying = false;
    }
  }

  private stopBgmInternal(): void {
    if (this.bgmSource && isValid(this.bgmSource)) {
      try {
        this.bgmSource.stop();
      } catch {
        // Ignore stop errors
      }
    }
    if (this.ttBgmCtx) {
      try {
        this.ttBgmCtx.stop();
      } catch {
        // Ignore stop errors
      }
      this.ttBgmPlaying = false;
    }
  }

  private playSfxClip(clip: AudioClip, volumeScale: number): void {
    if (this.sfxSource && isValid(this.sfxSource)) {
      try {
        this.sfxSource.volume = 1;
        this.sfxSource.playOneShot(clip, volumeScale);
        return;
      } catch {
        // Fall through to TikTok InnerAudioContext fallback
      }
    }

    this.playSfxFallback(clip, volumeScale);
  }

  private playSfxFallback(clip: AudioClip, volume: number): void {
    const ttHost = getTTAudioHost();
    const url = clip.nativeUrl;
    if (!ttHost?.createInnerAudioContext || !url) return;

    // Cap concurrent fallback contexts well below TikTok's 10-channel limit
    if (this.activeTtSfx.size >= 6) {
      const oldest = this.activeTtSfx.values().next().value as TTInnerAudioContext | undefined;
      if (oldest) {
        this.activeTtSfx.delete(oldest);
        try {
          oldest.stop();
          oldest.destroy();
        } catch {
          // Ignore
        }
      }
    }

    try {
      const ctx = ttHost.createInnerAudioContext();
      ctx.src = url;
      ctx.loop = false;
      ctx.volume = clamp01(volume);
      const cleanup = () => {
        if (!this.activeTtSfx.has(ctx)) return;
        this.activeTtSfx.delete(ctx);
        try {
          ctx.destroy();
        } catch {
          // Ignore
        }
      };
      ctx.onEnded?.(cleanup);
      ctx.onError?.(cleanup);
      this.activeTtSfx.add(ctx);
      ctx.play();
    } catch {
      // Ignore host audio failure
    }
  }

  private stopAllFallbackSfx(): void {
    for (const ctx of this.activeTtSfx) {
      try {
        ctx.stop();
        ctx.destroy();
      } catch {
        // Ignore
      }
    }
    this.activeTtSfx.clear();
  }

  private bindUnlockListeners(): void {
    if (this.hostNode && isValid(this.hostNode)) {
      this.hostNode.on(Node.EventType.TOUCH_START, this.onUnlockGesture, this, true);
    }
    if (this.unlockListenersBound) return;
    this.unlockListenersBound = true;

    try {
      input.on(Input.EventType.TOUCH_START, this.onUnlockGesture, this);
      input.on(Input.EventType.MOUSE_DOWN, this.onUnlockGesture, this);
    } catch {
      // Ignore if input system not ready
    }

    const ttHost = getTTAudioHost();
    try {
      ttHost?.onTouchStart?.(this.onUnlockGesture);
    } catch {
      // Ignore
    }

    if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
      window.addEventListener('pointerdown', this.onUnlockGesture, { passive: true });
      window.addEventListener('touchstart', this.onUnlockGesture, { passive: true });
    }
  }

  private unbindHostUnlock(): void {
    if (this.hostNode && isValid(this.hostNode)) {
      try {
        this.hostNode.off(Node.EventType.TOUCH_START, this.onUnlockGesture, this, true);
      } catch {
        // Ignore
      }
    }
  }

  private unbindUnlockListeners(): void {
    this.unbindHostUnlock();
    if (!this.unlockListenersBound) return;
    this.unlockListenersBound = false;

    try {
      input.off(Input.EventType.TOUCH_START, this.onUnlockGesture, this);
      input.off(Input.EventType.MOUSE_DOWN, this.onUnlockGesture, this);
    } catch {
      // Ignore
    }

    const ttHost = getTTAudioHost();
    try {
      ttHost?.offTouchStart?.(this.onUnlockGesture);
    } catch {
      // Ignore
    }

    if (typeof window !== 'undefined' && typeof window.removeEventListener === 'function') {
      window.removeEventListener('pointerdown', this.onUnlockGesture);
      window.removeEventListener('touchstart', this.onUnlockGesture);
    }
  }

  private bindLifecycleListeners(): void {
    if (this.lifecycleBound) return;
    this.lifecycleBound = true;

    try {
      game.on(Game.EVENT_HIDE, this.onAppHide, this);
      game.on(Game.EVENT_SHOW, this.onAppShow, this);
    } catch {
      // Ignore
    }

    const ttHost = getTTAudioHost();
    try {
      ttHost?.onHide?.(this.onAppHide);
      ttHost?.onShow?.(this.onAppShow);
    } catch {
      // Ignore
    }
  }

  private unbindLifecycleListeners(): void {
    if (!this.lifecycleBound) return;
    this.lifecycleBound = false;

    try {
      game.off(Game.EVENT_HIDE, this.onAppHide, this);
      game.off(Game.EVENT_SHOW, this.onAppShow, this);
    } catch {
      // Ignore
    }

    const ttHost = getTTAudioHost();
    try {
      ttHost?.offHide?.(this.onAppHide);
      ttHost?.offShow?.(this.onAppShow);
    } catch {
      // Ignore
    }
  }
}

export const nativeAudio = new NativeAudioManager();
