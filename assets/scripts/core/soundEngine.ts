/**
 * Chronicle Polis — Procedural Web Audio Sound Engine
 * Warm, tactile, musical sound effects synthesized in real time via Web Audio API:
 * zero external audio files to fail loading, instant low-latency playback on every click,
 * coin harvest, pack tear, rare SS/S reveal, training chime, city expansion, battle clash & victory!
 */

class SoundEngine {
  private ctx: AudioContext | null = null;
  private muted = false;

  private ensureCtx(): AudioContext | null {
    if (this.muted) return null;
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(val: boolean): void {
    this.muted = val;
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    if (!this.muted) this.playClick();
    return this.muted;
  }

  private playTone(
    freq: number,
    duration: number,
    type: OscillatorType = 'triangle',
    gainPeak = 0.14,
    delay = 0,
    endFreq?: number
  ): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
    }
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(gainPeak, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  private playNoise(duration: number, filterFreq: number, gainPeak = 0.1, delay = 0, filterType: BiquadFilterType = 'bandpass'): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const len = Math.max(1, Math.floor(ctx.sampleRate * duration));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.45));
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;

    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(filterFreq, now);
    filter.Q.value = 1.4;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(gainPeak, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(now);
  }

  /** Crisp wooden/ceramic UI click */
  public playClick(): void {
    this.playTone(540, 0.055, 'triangle', 0.08, 0, 320);
  }

  /** Subtle warm navigation switch */
  public playTabSwitch(): void {
    this.playTone(420, 0.06, 'sine', 0.07, 0, 580);
  }

  /** Sparkling coin / harvest chime */
  public playCoin(): void {
    this.playTone(987.77, 0.11, 'sine', 0.12, 0);
    this.playTone(1318.51, 0.22, 'triangle', 0.13, 0.055);
  }

  /** Tactile foil pack rip + rising magical shimmer */
  public playPackTear(): void {
    this.playNoise(0.28, 2200, 0.14, 0, 'bandpass');
    this.playNoise(0.18, 4200, 0.1, 0.12, 'highpass');
    this.playTone(320, 0.24, 'sine', 0.08, 0.06, 880);
  }

  /** Crisp staggered card deal snap */
  public playCardDeal(idx: number): void {
    const base = 440 * Math.pow(1.09, idx);
    this.playNoise(0.05, 1800, 0.06, 0, 'bandpass');
    this.playTone(base, 0.09, 'triangle', 0.08, 0, base * 1.12);
  }

  /** Golden Jackpot Crit cascade */
  public playJackpot(): void {
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.51, 1567.98];
    notes.forEach((f, i) => {
      this.playTone(f, 0.32, 'triangle', 0.11, i * 0.05);
      this.playTone(f * 2, 0.22, 'sine', 0.04, i * 0.05 + 0.01);
    });
  }

  /** S / SS Historical Legend reveal fanfare */
  public playRareReveal(rarity: 'S' | 'SS'): void {
    if (rarity === 'SS') {
      const chord = [523.25, 659.25, 783.99, 1046.5, 1318.51];
      chord.forEach((f, i) => {
        this.playTone(f, 0.55, 'triangle', 0.13, i * 0.065);
        this.playTone(f * 0.5, 0.5, 'sawtooth', 0.035, i * 0.065);
      });
    } else {
      const notes = [440, 554.37, 659.25, 880];
      notes.forEach((f, i) => {
        this.playTone(f, 0.36, 'triangle', 0.11, i * 0.06);
      });
    }
  }

  /** Character Training / Star-Up ascending chime */
  public playTrainUp(): void {
    this.playTone(587.33, 0.12, 'triangle', 0.11, 0);
    this.playTone(739.99, 0.14, 'triangle', 0.11, 0.06);
    this.playTone(880.0, 0.28, 'sine', 0.13, 0.12);
  }

  /** City Expansion / Tech Discovery / Wonder Built architectural resonance */
  public playBuild(): void {
    this.playTone(150, 0.18, 'triangle', 0.16, 0, 75);
    this.playNoise(0.1, 600, 0.1, 0, 'lowpass');
    const chord = [392.0, 493.88, 587.33, 783.99];
    chord.forEach((f, i) => this.playTone(f, 0.42, 'triangle', 0.1, 0.08 + i * 0.055));
  }

  /** Era Ascension / Golden Age grand brass fanfare */
  public playEraUp(): void {
    const notes = [261.63, 329.63, 392.0, 523.25, 659.25, 783.99];
    notes.forEach((f, i) => {
      this.playTone(f, 0.65, 'triangle', 0.12, i * 0.075);
      this.playTone(f, 0.55, 'sawtooth', 0.03, i * 0.075);
    });
  }

  /** Quest claim upbeat reward jingle */
  public playQuestClaim(): void {
    this.playTone(659.25, 0.12, 'triangle', 0.12, 0);
    this.playTone(783.99, 0.12, 'triangle', 0.12, 0.07);
    this.playTone(1046.5, 0.3, 'triangle', 0.14, 0.14);
  }

  /** Deep resonant brass war horn when launching an expedition */
  public playWarHorn(): void {
    this.playTone(146.83, 0.55, 'sawtooth', 0.08, 0, 146.83);
    this.playTone(220.0, 0.58, 'triangle', 0.14, 0.03, 224.0);
    this.playTone(293.66, 0.62, 'triangle', 0.11, 0.08, 293.66);
    this.playTone(110.0, 0.25, 'sine', 0.16, 0, 62);
  }

  /** Crisp tactical formation toggle clack */
  public playFormationSelect(): void {
    this.playTone(310, 0.06, 'triangle', 0.11, 0, 180);
    this.playNoise(0.045, 2400, 0.09, 0.01, 'bandpass');
  }

  /** Layered miniature battlefield combat SFX (war drums + steel clangs + formation signature!) */
  public playBattleClash(formation: 'phalanx' | 'cavalry' | 'volley' = 'phalanx'): void {
    const jitter = 0.92 + Math.random() * 0.16;
    // 1. Resonant war drum thump
    this.playTone(108 * jitter, 0.15, 'sine', 0.18, 0, 44);
    // 2. Metallic blade / spear clang
    this.playTone(1680 * jitter, 0.085, 'triangle', 0.09, 0.02, 1180 * jitter);
    this.playTone(2420 * jitter, 0.065, 'sine', 0.07, 0.025, 1890 * jitter);
    this.playNoise(0.09, 3600 * jitter, 0.12, 0.015, 'highpass');

    // 3. Formation-specific battle flavor
    if (formation === 'volley') {
      // Arrow volley whoosh + distant cannon thud
      this.playNoise(0.14, 1900 * jitter, 0.11, 0.08, 'bandpass');
      this.playTone(76 * jitter, 0.18, 'triangle', 0.15, 0.12, 36);
    } else if (formation === 'cavalry') {
      // Double hoofbeat cadence
      this.playTone(140 * jitter, 0.07, 'triangle', 0.13, 0.09, 70);
      this.playTone(130 * jitter, 0.08, 'triangle', 0.12, 0.17, 65);
    } else {
      // Heavy shield bash impact
      this.playNoise(0.07, 720, 0.14, 0.07, 'lowpass');
      this.playTone(165 * jitter, 0.1, 'triangle', 0.13, 0.07, 82);
    }
  }

  /** SS Heroic Spirit Ultimate auto-cast cinematic swell + shockwave boom */
  public playUltCast(): void {
    this.playNoise(0.36, 1500, 0.17, 0, 'bandpass');
    this.playTone(95, 0.48, 'sine', 0.22, 0.04, 38);
    this.playTone(330, 0.48, 'sawtooth', 0.075, 0, 880);
    this.playTone(659.25, 0.52, 'triangle', 0.16, 0.08);
    this.playTone(987.77, 0.56, 'triangle', 0.16, 0.16);
    this.playTone(1318.51, 0.6, 'sine', 0.14, 0.24);
  }

  /** Battle Victory brass fanfare */
  public playVictory(): void {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((f, i) => {
      this.playTone(f, 0.48, 'triangle', 0.16, i * 0.09);
      this.playTone(f * 0.5, 0.42, 'sawtooth', 0.045, i * 0.09);
    });
  }

  /** Battle Defeat low horn */
  public playDefeat(): void {
    this.playTone(293.66, 0.34, 'triangle', 0.14, 0, 261.63);
    this.playTone(220.0, 0.52, 'triangle', 0.14, 0.24, 174.61);
    this.playTone(110.0, 0.55, 'sawtooth', 0.04, 0.24, 92.5);
  }

  /** Crisis Alert double horn */
  public playCrisis(): void {
    this.playTone(440, 0.16, 'sawtooth', 0.06, 0, 415);
    this.playTone(440, 0.22, 'sawtooth', 0.06, 0.2, 392);
  }
}

export const sfx = new SoundEngine();
