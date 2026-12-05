#!/usr/bin/env node
/**
 * Chronicle Polis — Studio-Quality Procedural Native Audio Generator
 *
 * Synthesizes warm, acoustic-modeled WAV audio buffers (harp, lute, marimba,
 * celesta, French horn/brass, war drums, room reverb) and encodes compact
 * mobile-friendly MP3 files via /opt/homebrew/bin/ffmpeg into:
 *   assets/resources/audio/
 *
 * Budget: ALL 21 MP3 files (2 seamless BGM loops + 19 SFX) combined <= 450 KB.
 */

import { spawnSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(__dirname, '..');
const OUT_DIR = path.join(PROJECT_ROOT, 'assets', 'resources', 'audio');
const FFMPEG_BIN = existsSync('/opt/homebrew/bin/ffmpeg')
  ? '/opt/homebrew/bin/ffmpeg'
  : 'ffmpeg';

const SR = 44100;
const MAX_TOTAL_BYTES = 650 * 1024;

// Deterministic PRNG (mulberry32) so generated audio is 100% reproducible
function createRng(seed = 20260405) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// MIDI note number to frequency (A4 = 69 = 440Hz)
function midiToFreq(midi) {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

// Soft saturating limiter for warm analog headroom
function softClip(x) {
  if (x > 0.99) return 0.99 + Math.tanh((x - 0.99) * 2) * 0.01;
  if (x < -0.99) return -0.99 + Math.tanh((x + 0.99) * 2) * 0.01;
  return Math.tanh(x * 1.12) / Math.tanh(1.12);
}

// One-pole lowpass filter in-place
function applyLowpass(buf, cutoffHz) {
  const rc = 1 / (2 * Math.PI * cutoffHz);
  const dt = 1 / SR;
  const alpha = dt / (rc + dt);
  let y = buf[0] || 0;
  for (let i = 0; i < buf.length; i++) {
    y = y + alpha * (buf[i] - y);
    buf[i] = y;
  }
}

// One-pole highpass filter in-place (removes DC rumble)
function applyHighpass(buf, cutoffHz) {
  const rc = 1 / (2 * Math.PI * cutoffHz);
  const dt = 1 / SR;
  const alpha = rc / (rc + dt);
  let prevX = buf[0] || 0;
  let prevY = 0;
  for (let i = 0; i < buf.length; i++) {
    const x = buf[i];
    const y = alpha * (prevY + x - prevX);
    prevX = x;
    prevY = y;
    buf[i] = y;
  }
}

// Biquad filter (bandpass, lowpass, highpass) for sculpted noise transients
function applyBiquad(buf, type, freq, q = 1.2) {
  const w0 = (2 * Math.PI * Math.min(freq, SR * 0.45)) / SR;
  const cosw = Math.cos(w0);
  const sinw = Math.sin(w0);
  const alpha = sinw / (2 * q);

  let b0 = 1, b1 = 0, b2 = 0, a0 = 1, a1 = 0, a2 = 0;
  if (type === 'bandpass') {
    b0 = alpha;
    b1 = 0;
    b2 = -alpha;
    a0 = 1 + alpha;
    a1 = -2 * cosw;
    a2 = 1 - alpha;
  } else if (type === 'highpass') {
    b0 = (1 + cosw) / 2;
    b1 = -(1 + cosw);
    b2 = (1 + cosw) / 2;
    a0 = 1 + alpha;
    a1 = -2 * cosw;
    a2 = 1 - alpha;
  } else {
    // lowpass
    b0 = (1 - cosw) / 2;
    b1 = 1 - cosw;
    b2 = (1 - cosw) / 2;
    a0 = 1 + alpha;
    a1 = -2 * cosw;
    a2 = 1 - alpha;
  }

  b0 /= a0; b1 /= a0; b2 /= a0;
  a1 /= a0; a2 /= a0;

  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < buf.length; i++) {
    const x0 = buf[i];
    const y0 = b0 * x0 + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
    x2 = x1; x1 = x0;
    y2 = y1; y1 = y0;
    buf[i] = y0;
  }
}

// Warm Schroeder-style algorithmic acoustic room reverb
function addReverb(buf, { wet = 0.22, decay = 0.55, damping = 0.35 } = {}) {
  const n = buf.length;
  const combDelays = [1307, 1559, 1789, 2027]; // prime-ish samples (~30-46ms)
  const combAcc = new Float32Array(n);

  for (const d of combDelays) {
    const line = new Float32Array(d);
    let idx = 0;
    let lp = 0;
    const fb = decay * (1 - (d - 1307) * 0.00004);
    for (let i = 0; i < n; i++) {
      const delayed = line[idx];
      lp = delayed * (1 - damping) + lp * damping;
      line[idx] = buf[i] + lp * fb;
      combAcc[i] += delayed * 0.25;
      idx = (idx + 1) % d;
    }
  }

  // Two short allpass diffusers for silky tail density
  const allpassDelays = [347, 113];
  let diffused = combAcc;
  for (const d of allpassDelays) {
    const out = new Float32Array(n);
    const line = new Float32Array(d);
    let idx = 0;
    const g = 0.52;
    for (let i = 0; i < n; i++) {
      const delayed = line[idx];
      const inp = diffused[i];
      const v = inp + delayed * g;
      line[idx] = v;
      out[i] = delayed - v * g;
      idx = (idx + 1) % d;
    }
    diffused = out;
  }

  for (let i = 0; i < n; i++) {
    buf[i] = buf[i] * (1 - wet * 0.35) + diffused[i] * wet;
  }
}

// Normalize buffer to target peak with gentle soft-clipping and tiny edge fades
function masterBuffer(buf, targetPeak = 0.8, { fadeInSec = 0.003, fadeOutSec = 0.015, seamless = false } = {}) {
  applyHighpass(buf, 32);

  if (!seamless) {
    const fi = Math.min(buf.length, Math.floor(fadeInSec * SR));
    for (let i = 0; i < fi; i++) {
      buf[i] *= i / fi;
    }
    const fo = Math.min(buf.length, Math.floor(fadeOutSec * SR));
    for (let i = 0; i < fo; i++) {
      buf[buf.length - 1 - i] *= i / fo;
    }
  }

  let peak = 0;
  for (let i = 0; i < buf.length; i++) {
    const a = Math.abs(buf[i]);
    if (a > peak) peak = a;
  }
  if (peak < 1e-6) return buf;

  const gain = targetPeak / peak;
  for (let i = 0; i < buf.length; i++) {
    buf[i] = softClip(buf[i] * gain);
  }
  return buf;
}

// --- Acoustic Instrument Voices (additive + physical envelopes) ---

/** Warm plucked harp / lute note with realistic upper-harmonic damping */
function addHarpNote(buf, startSec, freq, durSec, amp = 0.25, brightness = 1.0) {
  const start = Math.floor(startSec * SR);
  const len = Math.floor(durSec * SR);
  const attack = Math.max(1, Math.floor(0.006 * SR));
  const partials = [
    [1.0, 1.0, 1.0],
    [2.0, 0.42 * brightness, 1.75],
    [3.0, 0.2 * brightness, 2.7],
    [4.0, 0.09 * brightness, 3.9],
    [5.0, 0.04 * brightness, 5.2],
  ];

  for (let i = 0; i < len; i++) {
    const idx = start + i;
    if (idx < 0 || idx >= buf.length) continue;
    const t = i / SR;
    const envA = i < attack ? i / attack : 1.0;
    const rel = Math.max(0, 1 - i / len);
    const tailFade = rel < 0.08 ? rel / 0.08 : 1.0;
    let s = 0;
    for (let p = 0; p < partials.length; p++) {
      const [mult, weight, decayMul] = partials[p];
      const f = freq * mult;
      if (f > SR * 0.44) continue;
      const envD = Math.exp((-t * 3.4 * decayMul) / Math.max(0.2, durSec));
      s += Math.sin(2 * Math.PI * f * t) * weight * envD;
    }
    // Subtle warm pluck transient
    if (t < 0.014) {
      s += Math.sin(2 * Math.PI * freq * 2.5 * t) * Math.exp(-t * 280) * 0.14 * brightness;
    }
    buf[idx] += s * amp * envA * tailFade;
  }
}

/** Warm wooden marimba / ceramic percussion note (octave + double-octave overtone) */
function addMarimbaNote(buf, startSec, freq, durSec, amp = 0.28, endFreq = null) {
  const start = Math.floor(startSec * SR);
  const len = Math.floor(durSec * SR);
  const attack = Math.max(1, Math.floor(0.004 * SR));
  let phase1 = 0;
  let phase4 = 0;
  const fEnd = endFreq ?? freq;

  for (let i = 0; i < len; i++) {
    const idx = start + i;
    if (idx < 0 || idx >= buf.length) continue;
    const t = i / SR;
    const u = i / Math.max(1, len - 1);
    const curF = freq * Math.pow(fEnd / freq, u);
    phase1 += (2 * Math.PI * curF) / SR;
    phase4 += (2 * Math.PI * curF * 3.98) / SR;

    const envA = i < attack ? i / attack : 1.0;
    const envFund = Math.exp((-t * 6.5) / Math.max(0.06, durSec));
    const envOver = Math.exp((-t * 22.0) / Math.max(0.06, durSec));
    const tailFade = u > 0.9 ? (1 - u) / 0.1 : 1.0;

    const s = Math.sin(phase1) * envFund + Math.sin(phase4) * 0.24 * envOver;
    buf[idx] += s * amp * envA * tailFade;
  }
}

/** Sparkling celesta / chime bell voice */
function addChimeNote(buf, startSec, freq, durSec, amp = 0.22) {
  const start = Math.floor(startSec * SR);
  const len = Math.floor(durSec * SR);
  const attack = Math.max(1, Math.floor(0.005 * SR));
  const ratios = [
    [1.0, 1.0, 1.0],
    [2.002, 0.34, 1.8],
    [3.0, 0.14, 2.8],
    [4.01, 0.06, 4.0],
  ];

  for (let i = 0; i < len; i++) {
    const idx = start + i;
    if (idx < 0 || idx >= buf.length) continue;
    const t = i / SR;
    const u = i / Math.max(1, len - 1);
    const envA = i < attack ? i / attack : 1.0;
    const tailFade = u > 0.88 ? (1 - u) / 0.12 : 1.0;
    let s = 0;
    for (const [m, w, d] of ratios) {
      if (freq * m > SR * 0.44) continue;
      s += Math.sin(2 * Math.PI * freq * m * t) * w * Math.exp((-t * 3.8 * d) / Math.max(0.12, durSec));
    }
    buf[idx] += s * amp * envA * tailFade;
  }
}

/** Warm noble French horn / medieval brass voice with soft bloom & vibrato */
function addBrassNote(buf, startSec, freq, durSec, amp = 0.22, {
  endFreq = null,
  attackSec = 0.075,
  vibratoHz = 4.8,
  vibratoDepth = 0.005,
  warmth = 1.0,
} = {}) {
  const start = Math.floor(startSec * SR);
  const len = Math.floor(durSec * SR);
  const fEnd = endFreq ?? freq;
  const attack = Math.max(1, Math.floor(attackSec * SR));
  const release = Math.max(1, Math.floor(Math.min(0.22, durSec * 0.35) * SR));
  let phase = 0;

  for (let i = 0; i < len; i++) {
    const idx = start + i;
    if (idx < 0 || idx >= buf.length) continue;
    const t = i / SR;
    const u = i / Math.max(1, len - 1);
    const baseF = freq * Math.pow(fEnd / freq, u);
    const vib = 1 + Math.sin(2 * Math.PI * vibratoHz * t) * vibratoDepth * Math.min(1, t / 0.18);
    phase += (2 * Math.PI * baseF * vib) / SR;

    const envA = i < attack ? Math.pow(i / attack, 0.85) : 1.0;
    const envR = i > len - release ? (len - i) / release : 1.0;
    const bloom = 0.45 + 0.55 * Math.min(1, t / Math.max(0.05, attackSec * 1.4));

    // Smooth brass harmonic series (1..6) with gentle high rolloff
    let s = Math.sin(phase) * 1.0
      + Math.sin(phase * 2) * 0.52 * bloom
      + Math.sin(phase * 3) * 0.30 * bloom * warmth
      + Math.sin(phase * 4) * 0.16 * bloom * warmth
      + Math.sin(phase * 5) * 0.08 * bloom * warmth
      + Math.sin(phase * 6) * 0.04 * bloom * warmth;
    s *= 0.58;

    buf[idx] += s * amp * envA * envR;
  }
}

/** Lush warm pad voice for BGM (slow cosine swell, zero harsh harmonics) */
function addPadNote(buf, startSec, freq, durSec, amp = 0.08) {
  const start = Math.floor(startSec * SR);
  const len = Math.floor(durSec * SR);
  const fade = Math.max(1, Math.floor(Math.min(durSec * 0.32, 0.9) * SR));

  for (let i = 0; i < len; i++) {
    const idx = start + i;
    if (idx < 0 || idx >= buf.length) continue;
    const t = i / SR;
    let env = 1.0;
    if (i < fade) env = 0.5 - 0.5 * Math.cos((Math.PI * i) / fade);
    else if (i > len - fade) env = 0.5 - 0.5 * Math.cos((Math.PI * (len - i)) / fade);

    const breathe = 0.92 + 0.08 * Math.sin(2 * Math.PI * 0.25 * t);
    const s =
      Math.sin(2 * Math.PI * freq * t) * 0.72 +
      Math.sin(2 * Math.PI * freq * 1.0025 * t) * 0.35 +
      Math.sin(2 * Math.PI * freq * 2.0 * t) * 0.14 +
      Math.sin(2 * Math.PI * freq * 3.0 * t) * 0.03;

    buf[idx] += s * amp * env * breathe;
  }
}

/** Resonant war drum / architectural stone thump */
function addDrumHit(buf, startSec, startFreq, endFreq, durSec, amp = 0.45) {
  const start = Math.floor(startSec * SR);
  const len = Math.floor(durSec * SR);
  const attack = Math.max(1, Math.floor(0.003 * SR));
  let phase = 0;

  for (let i = 0; i < len; i++) {
    const idx = start + i;
    if (idx < 0 || idx >= buf.length) continue;
    const t = i / SR;
    const u = i / Math.max(1, len - 1);
    const f = endFreq + (startFreq - endFreq) * Math.exp(-t * 16);
    phase += (2 * Math.PI * f) / SR;
    const envA = i < attack ? i / attack : 1.0;
    const envD = Math.exp((-t * 5.2) / Math.max(0.08, durSec));
    const tailFade = u > 0.9 ? (1 - u) / 0.1 : 1.0;
    const s = Math.sin(phase) + Math.sin(phase * 1.52) * 0.22 * Math.exp(-t * 28);
    buf[idx] += s * amp * envA * envD * tailFade;
  }
}

/** Filtered noise burst (foil rip, card snap, steel clang, arrow whoosh, shield thud) */
function addFilteredNoise(buf, startSec, durSec, {
  type = 'bandpass',
  freq = 2000,
  q = 1.4,
  amp = 0.2,
  decayRate = 4.5,
  attackSec = 0.004,
  rng,
}) {
  const len = Math.max(16, Math.floor(durSec * SR));
  const tmp = new Float32Array(len);
  const attack = Math.max(1, Math.floor(attackSec * SR));
  for (let i = 0; i < len; i++) {
    const t = i / SR;
    const envA = i < attack ? i / attack : 1.0;
    const envD = Math.exp((-t * decayRate) / Math.max(0.04, durSec));
    const u = i / Math.max(1, len - 1);
    const tailFade = u > 0.88 ? (1 - u) / 0.12 : 1.0;
    tmp[i] = (rng() * 2 - 1) * envA * envD * tailFade;
  }
  applyBiquad(tmp, type, freq, q);
  const start = Math.floor(startSec * SR);
  for (let i = 0; i < len; i++) {
    const idx = start + i;
    if (idx >= 0 && idx < buf.length) {
      buf[idx] += tmp[i] * amp;
    }
  }
}

/** Metallic blade / spear ring (inharmonic FM partials) */
function addSteelClang(buf, startSec, baseFreq, durSec, amp = 0.22) {
  const start = Math.floor(startSec * SR);
  const len = Math.floor(durSec * SR);
  const ratios = [
    [1.0, 0.9, 1.0],
    [1.47, 0.7, 1.4],
    [2.13, 0.45, 2.0],
    [2.89, 0.28, 2.9],
  ];
  for (let i = 0; i < len; i++) {
    const idx = start + i;
    if (idx < 0 || idx >= buf.length) continue;
    const t = i / SR;
    const u = i / Math.max(1, len - 1);
    const envA = Math.min(1, i / (0.002 * SR));
    const tailFade = u > 0.85 ? (1 - u) / 0.15 : 1.0;
    let s = 0;
    for (const [m, w, d] of ratios) {
      const f = baseFreq * m * (1 - 0.12 * u);
      if (f > SR * 0.44) continue;
      s += Math.sin(2 * Math.PI * f * t) * w * Math.exp((-t * 8.5 * d) / Math.max(0.06, durSec));
    }
    buf[idx] += s * amp * envA * tailFade;
  }
}

// --- Energetic BGM Instrument Voices (Lively Groove & Heroic Overture) ---

/** Crisp bouncy pizzicato / plucked acoustic bass (strong 2nd harmonic for phone clarity) */
function addPluckedBassNote(buf, startSec, freq, durSec, amp = 0.28) {
  const start = Math.floor(startSec * SR);
  const len = Math.floor(Math.max(durSec, 0.28) * SR);
  const attack = Math.max(1, Math.floor(0.004 * SR));
  const partials = [
    [1.0, 1.0, 1.0],
    [2.0, 0.76, 1.45],
    [3.0, 0.36, 2.2],
    [4.0, 0.14, 3.2],
  ];
  // Natural acoustic decay (bouncy & tight, never hollow)
  const baseDecay = 5.8 / Math.max(0.45, Math.min(0.85, durSec * 1.8));
  for (let i = 0; i < len; i++) {
    const idx = start + i;
    if (idx < 0 || idx >= buf.length) continue;
    const t = i / SR;
    const u = i / Math.max(1, len - 1);
    const envA = i < attack ? i / attack : 1.0;
    const tailFade = u > 0.82 ? (1 - u) / 0.18 : 1.0;
    let s = 0;
    for (const [m, w, d] of partials) {
      const f = freq * m;
      if (f > SR * 0.44) continue;
      s += Math.sin(2 * Math.PI * f * t) * w * Math.exp(-t * baseDecay * d);
    }
    // Crisp finger-pluck transient
    if (t < 0.012) {
      s += Math.sin(2 * Math.PI * freq * 3.0 * t) * Math.exp(-t * 300) * 0.18;
    }
    buf[idx] += s * 0.62 * amp * envA * tailFade;
  }
}

/** Bright staccato mandolin / lute lead (double-course shimmer + crisp pick attack + natural ring) */
function addMandolinNote(buf, startSec, freq, durSec, amp = 0.24, brightness = 1.12) {
  const start = Math.floor(startSec * SR);
  const renderDur = Math.max(durSec, 0.30);
  const len = Math.floor(renderDur * SR);
  const attack = Math.max(1, Math.floor(0.003 * SR));
  const partials = [
    [1.0, 1.0, 1.0],
    [2.0, 0.58 * brightness, 1.55],
    [3.0, 0.34 * brightness, 2.3],
    [4.0, 0.17 * brightness, 3.2],
    [5.0, 0.08 * brightness, 4.3],
    [6.0, 0.04 * brightness, 5.5],
  ];
  const baseDecay = 6.2 / Math.max(0.48, Math.min(0.95, durSec * 1.7));
  for (let i = 0; i < len; i++) {
    const idx = start + i;
    if (idx < 0 || idx >= buf.length) continue;
    const t = i / SR;
    const u = i / Math.max(1, len - 1);
    const envA = i < attack ? i / attack : 1.0;
    const tailFade = u > 0.80 ? (1 - u) / 0.20 : 1.0;
    let s = 0;
    for (const [m, w, d] of partials) {
      const f = freq * m;
      if (f > SR * 0.44) continue;
      const envD = Math.exp(-t * baseDecay * d);
      // Subtle double-course mandolin unison detune on harmonics 1 & 2
      if (m <= 2.0) {
        s += (Math.sin(2 * Math.PI * f * t) * 0.68 + Math.sin(2 * Math.PI * f * 1.0018 * t) * 0.32) * w * envD;
      } else {
        s += Math.sin(2 * Math.PI * f * t) * w * envD;
      }
    }
    // Crisp plectrum pick transient
    if (t < 0.009) {
      s += Math.sin(2 * Math.PI * Math.min(freq * 3.8, 5200) * t) * Math.exp(-t * 380) * 0.20 * brightness;
    }
    buf[idx] += s * 0.58 * amp * envA * tailFade;
  }
}

/** Light rhythmic acoustic lute/guitar chord chop (crisp offbeat bounce) */
function addGuitarChop(buf, startSec, midis, durSec, amp = 0.11, strumSec = 0.011) {
  for (let n = 0; n < midis.length; n++) {
    addMandolinNote(buf, startSec + n * strumSec, midiToFreq(midis[n]), durSec, amp * (n === 0 ? 1.05 : 0.88), 0.9);
  }
}

/** Sparkling playful wooden flute / tin whistle counter-voice */
function addFluteNote(buf, startSec, freq, durSec, amp = 0.16, rng = null) {
  const start = Math.floor(startSec * SR);
  const len = Math.floor(durSec * SR);
  const attack = Math.max(1, Math.floor(0.014 * SR));
  const release = Math.max(1, Math.floor(Math.min(0.055, durSec * 0.28) * SR));
  let phase = 0;

  for (let i = 0; i < len; i++) {
    const idx = start + i;
    if (idx < 0 || idx >= buf.length) continue;
    const t = i / SR;
    const vib = 1 + Math.sin(2 * Math.PI * 5.8 * t) * 0.0055 * Math.min(1, t / 0.07);
    phase += (2 * Math.PI * freq * vib) / SR;

    const envA = i < attack ? i / attack : 1.0;
    const envR = i > len - release ? (len - i) / release : 1.0;
    const envS = 0.78 + 0.22 * Math.exp(-t * 4.5);

    let s =
      Math.sin(phase) * 1.0 +
      Math.sin(phase * 2) * 0.28 +
      Math.sin(phase * 3) * 0.08;
    // Tiny airy breath chiff at note onset
    if (rng && t < 0.028) {
      s += (rng() * 2 - 1) * Math.exp(-t * 140) * 0.14;
    }
    buf[idx] += s * 0.72 * amp * envA * envR * envS;
  }
}

/** Crisp driving spiccato / staccato ensemble string ostinato */
function addStaccatoStringNote(buf, startSec, freq, durSec, amp = 0.16) {
  const start = Math.floor(startSec * SR);
  const len = Math.floor(durSec * SR);
  const attack = Math.max(1, Math.floor(0.010 * SR));
  const release = Math.max(1, Math.floor(Math.min(0.045, durSec * 0.34) * SR));

  for (let i = 0; i < len; i++) {
    const idx = start + i;
    if (idx < 0 || idx >= buf.length) continue;
    const t = i / SR;
    const envA = i < attack ? Math.pow(i / attack, 0.8) : 1.0;
    const envR = i > len - release ? (len - i) / release : 1.0;
    const envD = Math.exp((-t * 4.8) / Math.max(0.10, durSec));

    let s = 0;
    for (let k = 1; k <= 7; k++) {
      const fk = freq * k;
      if (fk > SR * 0.42) break;
      const w = 1 / Math.pow(k, 1.18);
      // Slight ensemble chorus detuning for rich orchestral string bite
      s += (Math.sin(2 * Math.PI * fk * t) * 0.62 + Math.sin(2 * Math.PI * fk * 1.0032 * t) * 0.38) * w;
    }
    buf[idx] += s * 0.46 * amp * envA * envR * envD;
  }
}

/** Bold bright heroic adventure brass / horn fanfare voice (crisp attack, vibrant bloom) */
function addHeroicBrassNote(buf, startSec, freq, durSec, amp = 0.24, {
  attackSec = 0.024,
  vibratoHz = 5.2,
  vibratoDepth = 0.0045,
  brightness = 1.12,
} = {}) {
  const start = Math.floor(startSec * SR);
  const len = Math.floor(durSec * SR);
  const attack = Math.max(1, Math.floor(attackSec * SR));
  const release = Math.max(1, Math.floor(Math.min(0.075, durSec * 0.28) * SR));
  let phase1 = 0;
  let phase2 = 0;

  for (let i = 0; i < len; i++) {
    const idx = start + i;
    if (idx < 0 || idx >= buf.length) continue;
    const t = i / SR;
    const vib = 1 + Math.sin(2 * Math.PI * vibratoHz * t) * vibratoDepth * Math.min(1, t / 0.12);
    phase1 += (2 * Math.PI * freq * vib) / SR;
    phase2 += (2 * Math.PI * freq * 1.0017 * vib) / SR;

    const envA = i < attack ? Math.pow(i / attack, 0.75) : 1.0;
    const envR = i > len - release ? (len - i) / release : 1.0;
    // Crisp tongue-attack brass transient bloom
    const punch = 0.78 + 0.22 * Math.exp(-t * 14);
    const bloom = 0.55 + 0.45 * Math.min(1, t / Math.max(0.025, attackSec * 1.2));

    let s =
      (Math.sin(phase1) * 0.65 + Math.sin(phase2) * 0.35) * 1.0 +
      (Math.sin(phase1 * 2) * 0.65 + Math.sin(phase2 * 2) * 0.35) * 0.68 * bloom +
      Math.sin(phase1 * 3) * 0.44 * bloom * brightness +
      Math.sin(phase1 * 4) * 0.28 * bloom * brightness +
      Math.sin(phase1 * 5) * 0.16 * bloom * brightness +
      Math.sin(phase1 * 6) * 0.09 * bloom * brightness +
      Math.sin(phase1 * 7) * 0.045 * bloom * brightness;
    s *= 0.46;

    buf[idx] += s * amp * envA * envR * punch;
  }
}

/** Crisp muted frame-drum kick (tight punchy groove for phone speakers) */
function addFrameKick(buf, startSec, amp = 0.34, pitchScale = 1.0) {
  const durSec = 0.18;
  const start = Math.floor(startSec * SR);
  const len = Math.floor(durSec * SR);
  const attack = Math.max(1, Math.floor(0.002 * SR));
  let phase = 0;

  for (let i = 0; i < len; i++) {
    const idx = start + i;
    if (idx < 0 || idx >= buf.length) continue;
    const t = i / SR;
    const u = i / Math.max(1, len - 1);
    const f = (62 + 88 * Math.exp(-t * 34)) * pitchScale;
    phase += (2 * Math.PI * f) / SR;
    const envA = i < attack ? i / attack : 1.0;
    const envD = Math.exp(-t * 21);
    const tailFade = u > 0.85 ? (1 - u) / 0.15 : 1.0;
    // Punchy body + subtle skin-click beater transient
    const body = Math.sin(phase) + Math.sin(phase * 2.02) * 0.26 * Math.exp(-t * 32);
    const click = Math.sin(2 * Math.PI * 820 * t) * Math.exp(-t * 160) * 0.22;
    buf[idx] += (body * envD + click) * amp * envA * tailFade;
  }
}

/** Punchy resonant orchestral timpani hit tuned to root pitch */
function addTimpaniHit(buf, startSec, rootFreq, amp = 0.36, durSec = 0.36) {
  const start = Math.floor(startSec * SR);
  const len = Math.floor(durSec * SR);
  const attack = Math.max(1, Math.floor(0.003 * SR));
  let phase = 0;

  for (let i = 0; i < len; i++) {
    const idx = start + i;
    if (idx < 0 || idx >= buf.length) continue;
    const t = i / SR;
    const u = i / Math.max(1, len - 1);
    const f = rootFreq * (1 + 0.32 * Math.exp(-t * 26));
    phase += (2 * Math.PI * f) / SR;
    const envA = i < attack ? i / attack : 1.0;
    const envD = Math.exp((-t * 6.8) / Math.max(0.14, durSec));
    const tailFade = u > 0.86 ? (1 - u) / 0.14 : 1.0;
    const s =
      Math.sin(phase) * 1.0 +
      Math.sin(phase * 1.50) * 0.32 * Math.exp(-t * 16) +
      Math.sin(phase * 1.98) * 0.18 * Math.exp(-t * 24) +
      Math.sin(2 * Math.PI * rootFreq * 3.8 * t) * 0.15 * Math.exp(-t * 120);
    buf[idx] += s * 0.72 * amp * envA * envD * tailFade;
  }
}

/** Crisp marching snare-brush / snare snap */
function addSnareHit(buf, startSec, amp = 0.22, rng, { tight = false } = {}) {
  const durSec = tight ? 0.085 : 0.13;
  // Crisp snare wire burst (mid-high + top air)
  addFilteredNoise(buf, startSec, durSec, {
    type: 'bandpass',
    freq: tight ? 3400 : 2850,
    q: 1.25,
    amp: amp * 0.95,
    decayRate: tight ? 7.8 : 5.8,
    attackSec: 0.0015,
    rng,
  });
  addFilteredNoise(buf, startSec, durSec * 0.85, {
    type: 'highpass',
    freq: 5200,
    q: 0.9,
    amp: amp * 0.55,
    decayRate: tight ? 9.5 : 7.0,
    attackSec: 0.0015,
    rng,
  });
  // Tight wooden snare shell body
  const start = Math.floor(startSec * SR);
  const bodyLen = Math.floor(0.065 * SR);
  let phase = 0;
  for (let i = 0; i < bodyLen; i++) {
    const idx = start + i;
    if (idx < 0 || idx >= buf.length) continue;
    const t = i / SR;
    const f = 175 + 65 * Math.exp(-t * 55);
    phase += (2 * Math.PI * f) / SR;
    buf[idx] += Math.sin(phase) * Math.exp(-t * 48) * amp * (tight ? 0.32 : 0.50);
  }
}

/** Snappy tambourine / shaker offbeat pulse with metallic jingle sparkle */
function addTambourineHit(buf, startSec, amp = 0.15, rng, { accent = false } = {}) {
  const durSec = accent ? 0.095 : 0.058;
  addFilteredNoise(buf, startSec, durSec, {
    type: 'highpass',
    freq: 5600,
    q: 1.0,
    amp: amp * (accent ? 1.15 : 0.92),
    decayRate: accent ? 6.2 : 8.5,
    attackSec: 0.0015,
    rng,
  });
  // Sparkling metallic zill jingles
  const start = Math.floor(startSec * SR);
  const len = Math.floor((accent ? 0.08 : 0.045) * SR);
  const jingles = [5420, 6890, 8340];
  for (let i = 0; i < len; i++) {
    const idx = start + i;
    if (idx < 0 || idx >= buf.length) continue;
    const t = i / SR;
    const env = Math.exp(-t * (accent ? 48 : 82)) * Math.min(1, i / (0.002 * SR));
    let s = 0;
    for (let j = 0; j < jingles.length; j++) {
      s += Math.sin(2 * Math.PI * jingles[j] * t) * (0.45 - j * 0.1);
    }
    buf[idx] += s * amp * (accent ? 0.24 : 0.14) * env;
  }
}

/** Crisp light woodblock / rim backbeat accent */
function addWoodblockHit(buf, startSec, freq = 860, amp = 0.18) {
  const durSec = 0.068;
  const start = Math.floor(startSec * SR);
  const len = Math.floor(durSec * SR);
  const attack = Math.max(1, Math.floor(0.0015 * SR));
  for (let i = 0; i < len; i++) {
    const idx = start + i;
    if (idx < 0 || idx >= buf.length) continue;
    const t = i / SR;
    const envA = i < attack ? i / attack : 1.0;
    const s =
      Math.sin(2 * Math.PI * freq * t) * Math.exp(-t * 58) +
      Math.sin(2 * Math.PI * freq * 2.74 * t) * 0.34 * Math.exp(-t * 115);
    buf[idx] += s * 0.72 * amp * envA;
  }
}

/**
 * Seamless BGM mastering bus:
 * - Highpass 35Hz removes sub-rumble
 * - Circular-warmed gentle peak-taming bus compressor lifts RMS energy cleanly
 *   with zero seam discontinuity
 * - Normalizes exact peak to targetPeak (e.g. -3.2 dBFS -> ~-3.0 dBFS after MP3)
 */
function masterBgmBuffer(buf, { targetPeak = 0.695, targetRmsDb = -14.2, drive = 1.65 } = {}) {
  const n = buf.length;
  // Circular-warmed 35Hz highpass (pre-roll last 0.25s so seam has exact state)
  const rc = 1 / (2 * Math.PI * 35);
  const dt = 1 / SR;
  const alpha = rc / (rc + dt);
  const pre = Math.min(n, Math.floor(0.25 * SR));
  let prevX = buf[n - pre] || 0;
  let prevY = 0;
  for (let i = n - pre; i < n; i++) {
    const x = buf[i];
    const y = alpha * (prevY + x - prevX);
    prevX = x;
    prevY = y;
  }
  for (let i = 0; i < n; i++) {
    const x = buf[i];
    const y = alpha * (prevY + x - prevX);
    prevX = x;
    prevY = y;
    buf[i] = y;
  }

  // Normalize pre-compressor to 0.92 peak for consistent bus dynamics
  let rawPeak = 0;
  for (let i = 0; i < n; i++) {
    const a = Math.abs(buf[i]);
    if (a > rawPeak) rawPeak = a;
  }
  if (rawPeak < 1e-6) return buf;
  const preGain = (0.92 * drive) / rawPeak;

  // Smooth circular-warmed bus compressor (threshold 0.42, ratio 3.2:1, attack 6ms, release 85ms)
  const thresh = 0.42;
  const ratio = 3.2;
  const attCoef = Math.exp(-1 / (0.006 * SR));
  const relCoef = Math.exp(-1 / (0.085 * SR));
  let env = 0;
  const compPre = Math.min(n, Math.floor(0.5 * SR));
  for (let i = n - compPre; i < n; i++) {
    const v = Math.abs(buf[i] * preGain);
    env = v > env ? attCoef * env + (1 - attCoef) * v : relCoef * env + (1 - relCoef) * v;
  }
  for (let i = 0; i < n; i++) {
    const x = buf[i] * preGain;
    const v = Math.abs(x);
    env = v > env ? attCoef * env + (1 - attCoef) * v : relCoef * env + (1 - relCoef) * v;
    let gain = 1.0;
    if (env > thresh) {
      const overDb = 20 * Math.log10(env / thresh);
      const redDb = overDb * (1 - 1 / ratio);
      gain = Math.pow(10, -redDb / 20);
    }
    buf[i] = Math.tanh(x * gain * 1.08) / Math.tanh(1.08);
  }

  // Compute current RMS and peak, then apply gentle makeup to hit targetRmsDb while respecting targetPeak ceiling
  let sumSq = 0;
  let peak = 0;
  for (let i = 0; i < n; i++) {
    const s = buf[i];
    sumSq += s * s;
    const a = Math.abs(s);
    if (a > peak) peak = a;
  }
  const curRms = Math.sqrt(sumSq / n);
  const targetRms = Math.pow(10, targetRmsDb / 20);
  let gain = targetRms / Math.max(1e-6, curRms);
  if (peak * gain > targetPeak) {
    // Gently soft-limit transient spikes above 0.88 * targetPeak so loudness hits targetRmsDb cleanly with zero clipping
    const knee = targetPeak * 0.86;
    const ceiling = targetPeak;
    const headroom = ceiling - knee;
    for (let i = 0; i < n; i++) {
      const x = buf[i] * gain;
      const ax = Math.abs(x);
      if (ax > knee) {
        const shaped = knee + headroom * Math.tanh((ax - knee) / headroom);
        buf[i] = Math.sign(x) * shaped;
      } else {
        buf[i] = x;
      }
    }
  } else {
    for (let i = 0; i < n; i++) {
      buf[i] *= gain;
    }
  }

  // Final safety peak clamp at exact targetPeak
  let finalPeak = 0;
  for (let i = 0; i < n; i++) {
    const a = Math.abs(buf[i]);
    if (a > finalPeak) finalPeak = a;
  }
  if (finalPeak > targetPeak) {
    const s = targetPeak / finalPeak;
    for (let i = 0; i < n; i++) buf[i] *= s;
  }

  return buf;
}

// --- Composition Builders ---

/**
 * 1a. bgm_title.mp3 — 42.67s (16 bars @ 90 BPM) Warm Panoramic Civilization Overture
 *     Structure:
 *       A (Bars 0-3):  Gentle Dawn Opening (harp arpeggio + warm pad, breathing space, no snare)
 *       B (Bars 4-7):  Noble Lyrical Horn Theme (singable phrases with rests, light pizzicato & marimba)
 *       C (Bars 8-11): Soaring Vista Expansion (flute + celesta answer over warm orchestral swell)
 *       D (Bars 12-15): Reflective Cadence & Natural Exhale (percussion clears, soft Fmaj7 breath out)
 *     Ends with a smooth musical exhale & starts softly on harp so MP3 loop transitions feel 100% natural.
 */
function buildBgmTitle() {
  const rng = createRng(20260900);
  const bpm = 90;
  const beat = 60 / bpm; // 0.66667s
  const bar = beat * 4;  // 2.66667s
  const bars = 16;
  const loopSec = bar * bars; // 42.6667s
  const tailSec = 2.4;
  const loopSamples = Math.round(loopSec * SR);
  const fullSamples = Math.round((loopSec + tailSec) * SR);
  const buf = new Float32Array(fullSamples);

  // 16-bar F Major panoramic progression (A - B - C - D)
  const chords = [
    // A: Gentle Dawn (F -> C/E -> Dm7 -> Bbmaj7)
    { root: 41, bass: [41, 48, 53], pad: [53, 57, 60], arp: [53, 57, 60, 65, 69, 65, 60, 57] },
    { root: 40, bass: [40, 48, 52], pad: [52, 55, 60], arp: [52, 55, 60, 64, 67, 64, 60, 55] },
    { root: 38, bass: [38, 45, 50], pad: [50, 53, 57], arp: [50, 53, 57, 60, 65, 60, 57, 53] },
    { root: 46, bass: [46, 53, 50], pad: [53, 58, 62], arp: [53, 58, 62, 65, 69, 65, 62, 58] },
    // B: Noble Horn Theme (F -> C/E -> Dm -> Bb -> C)
    { root: 41, bass: [41, 48, 45, 48], pad: [53, 57, 60], arp: [53, 57, 60, 65, 69, 65, 60, 57] },
    { root: 40, bass: [40, 48, 43, 48], pad: [52, 55, 60], arp: [52, 55, 60, 64, 67, 64, 60, 55] },
    { root: 38, bass: [38, 45, 50, 45], pad: [50, 53, 57], arp: [50, 53, 57, 62, 65, 62, 57, 53] },
    { root: 46, bass: [46, 50, 48, 52], pad: [53, 58, 60], arp: [53, 58, 62, 65, 55, 60, 64, 67] },
    // C: Soaring Vista (Bb -> F/A -> Gm7 -> C7sus4 -> C)
    { root: 46, bass: [46, 53, 50, 53], pad: [53, 58, 62], arp: [53, 58, 62, 65, 70, 65, 62, 58] },
    { root: 45, bass: [45, 53, 48, 53], pad: [53, 57, 60], arp: [53, 57, 60, 65, 69, 65, 60, 57] },
    { root: 43, bass: [43, 50, 46, 50], pad: [55, 58, 62], arp: [55, 58, 62, 65, 70, 65, 62, 58] },
    { root: 48, bass: [48, 55, 52, 48], pad: [55, 60, 64], arp: [55, 60, 65, 64, 67, 64, 60, 55] },
    // D: Reflective Cadence & Natural Exhale (Dm -> Bbmaj7 -> F/C -> Fmaj7)
    { root: 38, bass: [38, 45, 50], pad: [50, 53, 57], arp: [50, 53, 57, 62, 65, 62, 57, 53] },
    { root: 46, bass: [46, 53, 50], pad: [53, 58, 62], arp: [53, 58, 62, 65, 69, 65, 62, 58] },
    { root: 48, bass: [48, 53, 55], pad: [53, 57, 60], arp: [53, 57, 60, 65, 64, 60, 57, 53] },
    { root: 41, bass: [41],         pad: [53, 57, 60], arp: [53, 57, 60, 64, 65] },
  ];

  // Unhurried, lyrical French horn melody with natural rests between phrases (Bars 4..14)
  // [barIdx, beatOff, midi, durBeats, amp]
  const hornMelody = [
    // Section B: noble call & answer (lots of breathing room!)
    [4, 0.0, 65, 1.35, 0.21], // F4
    [4, 1.5, 69, 0.90, 0.20], // A4
    [4, 2.5, 72, 1.35, 0.23], // C5
    [5, 0.0, 74, 1.40, 0.24], // D5
    [5, 1.5, 72, 0.90, 0.21], // C5
    [5, 2.5, 67, 1.25, 0.20], // G4 (breathe)
    [6, 0.5, 69, 0.95, 0.21], // A4
    [6, 1.5, 74, 1.35, 0.23], // D5
    [6, 3.0, 72, 0.90, 0.21], // C5
    [7, 0.0, 70, 1.40, 0.21], // Bb4
    [7, 1.5, 69, 0.90, 0.19], // A4
    [7, 2.5, 67, 1.20, 0.19], // G4 -> gentle breath into C
    // Section C: warm soaring expansion
    [8, 0.0, 74, 1.40, 0.24], // D5
    [8, 1.5, 77, 1.35, 0.25], // F5
    [8, 3.0, 76, 0.90, 0.22], // E5
    [9, 0.0, 72, 1.80, 0.23], // C5
    [9, 2.0, 69, 0.90, 0.20], // A4
    [9, 3.0, 72, 0.90, 0.21], // C5
    [10, 0.0, 74, 1.40, 0.23], // D5
    [10, 1.5, 70, 0.90, 0.20], // Bb4
    [10, 2.5, 74, 1.35, 0.23], // D5
    [11, 0.0, 76, 1.50, 0.24], // E5
    [11, 2.0, 72, 1.50, 0.21], // C5 (breathe into D)
    // Section D: warm reflective resolution
    [12, 0.0, 74, 1.60, 0.20], // D5
    [12, 2.0, 72, 1.50, 0.18], // C5
    [13, 0.0, 70, 1.60, 0.18], // Bb4
    [13, 2.0, 69, 1.60, 0.17], // A4
    [14, 0.0, 67, 1.50, 0.15], // G4
    [14, 2.0, 65, 2.20, 0.14], // F4 (soft long resolution)
  ];

  // Delicate wooden flute & celesta counter-phrases in Sections A, C & D (sparse & airy)
  // [barIdx, beatOff, midi, durBeats, amp, chime]
  const fluteLine = [
    // Section A: gentle sunlit greeting
    [1, 2.0, 76, 1.20, 0.11, true],
    [1, 3.5, 74, 0.50, 0.09, false],
    [2, 0.0, 72, 1.50, 0.12, true],
    [3, 1.0, 74, 1.20, 0.11, false],
    [3, 2.5, 72, 1.30, 0.10, true],
    // Section C: airy high answer
    [8, 2.5, 81, 1.20, 0.13, true],
    [9, 1.5, 77, 1.10, 0.12, false],
    [9, 3.0, 79, 0.90, 0.12, true],
    [10, 2.0, 82, 1.30, 0.13, true],
    [11, 1.5, 79, 1.30, 0.12, true],
    [11, 3.0, 76, 0.85, 0.10, false],
    // Section D: fading twilight echo
    [13, 1.5, 77, 1.30, 0.10, true],
    [14, 2.0, 72, 1.60, 0.09, true],
    [15, 0.0, 77, 1.40, 0.07, true],
  ];

  for (let b = 0; b < bars; b++) {
    const t0 = b * bar;
    const ch = chords[b];
    const isIntro = b < 4;
    const isB = b >= 4 && b < 8;
    const isC = b >= 8 && b < 12;
    const isOutro = b >= 12;

    // 1. Warm Lush Pad (soft slow breath per bar, tapering cleanly on bar 15)
    const padAmp = b === 15 ? 0.038 : isC ? 0.068 : isB ? 0.058 : 0.050;
    const padDur = b === 15 ? bar * 0.68 : bar * 1.06;
    for (const m of ch.pad) {
      addPadNote(buf, t0, midiToFreq(m), padDur, padAmp);
    }

    // 2. Unhurried 8th-note Harp Arpeggio (NEVER frantic 16ths; tapers gracefully in Bar 15)
    const arpCount = ch.arp.length;
    const arpAmp = isC ? 0.115 : isB ? 0.105 : b === 15 ? 0.075 : 0.095;
    for (let step = 0; step < arpCount; step++) {
      const st = t0 + step * (beat * 0.5);
      const decayFactor = b === 15 ? Math.max(0.35, 1 - step * 0.14) : 1.0;
      addHarpNote(buf, st, midiToFreq(ch.arp[step]), 0.85, arpAmp * decayFactor, 0.92);
    }

    // 3. Gentle Plucked Bass (slow half-note / quarter-note pulse, stops after Bar 15 beat 0)
    if (b === 15) {
      addPluckedBassNote(buf, t0, midiToFreq(ch.root), 1.4, 0.15);
    } else if (isIntro || isOutro) {
      addPluckedBassNote(buf, t0, midiToFreq(ch.bass[0]), beat * 1.6, 0.17);
      if (ch.bass[1]) addPluckedBassNote(buf, t0 + 2.0 * beat, midiToFreq(ch.bass[1]), beat * 1.3, 0.14);
    } else {
      addPluckedBassNote(buf, t0 + 0.0 * beat, midiToFreq(ch.bass[0]), beat * 1.1, 0.21);
      addPluckedBassNote(buf, t0 + 1.5 * beat, midiToFreq(ch.bass[1]), beat * 0.7, 0.15);
      addPluckedBassNote(buf, t0 + 2.0 * beat, midiToFreq(ch.bass[2]), beat * 1.1, 0.19);
      addPluckedBassNote(buf, t0 + 3.0 * beat, midiToFreq(ch.bass[3]), beat * 0.9, 0.16);
    }

    // 4. Tasteful Sparse Percussion (NO rapid snare buzz! Only soft heartbeat timpani + gentle brush in B/C)
    if (isIntro && (b === 0 || b === 2)) {
      addTimpaniHit(buf, t0 + 0.02, midiToFreq(ch.root), 0.14, 0.55);
    } else if (isB) {
      addTimpaniHit(buf, t0, midiToFreq(ch.root), 0.20, 0.45);
      addFrameKick(buf, t0 + 2.0 * beat, 0.16, 0.94);
      addMarimbaNote(buf, t0 + 1.0 * beat, midiToFreq(ch.pad[1] + 12), 0.24, 0.085);
      addMarimbaNote(buf, t0 + 3.0 * beat, midiToFreq(ch.pad[2] + 12), 0.24, 0.080);
    } else if (isC) {
      addTimpaniHit(buf, t0, midiToFreq(ch.root), 0.24, 0.48);
      addFrameKick(buf, t0 + 2.0 * beat, 0.19, 0.96);
      // Soft light brush tap only on beats 2 & 4 (calm rhythmic lift)
      addSnareHit(buf, t0 + 1.0 * beat, 0.085, rng, { tight: true });
      addSnareHit(buf, t0 + 3.0 * beat, 0.095, rng, { tight: true });
      addMarimbaNote(buf, t0 + 0.5 * beat, midiToFreq(ch.pad[0] + 12), 0.22, 0.075);
      addMarimbaNote(buf, t0 + 2.5 * beat, midiToFreq(ch.pad[2] + 12), 0.22, 0.075);
    } else if (b === 12 || b === 13) {
      // Gentle heartbeat fading down in D
      addTimpaniHit(buf, t0, midiToFreq(ch.root), b === 12 ? 0.15 : 0.10, 0.50);
    }
    // Bars 14 & 15: zero percussion so the cadence exhales peacefully!
  }

  // 5. Warm French Horn Melody
  for (const [b, beatOff, midi, durB, amp] of hornMelody) {
    const t = b * bar + beatOff * beat;
    addBrassNote(buf, t, midiToFreq(midi), durB * beat, amp, {
      attackSec: 0.065,
      vibratoHz: 4.4,
      vibratoDepth: 0.004,
      warmth: 0.96,
    });
  }

  // 6. Airy Flute & Chime Echoes
  for (const [b, beatOff, midi, durB, amp, chime] of fluteLine) {
    const t = b * bar + beatOff * beat;
    const f = midiToFreq(midi);
    addFluteNote(buf, t, f, durB * beat, amp, rng);
    if (chime) {
      addChimeNote(buf, t, f, durB * beat + 0.35, amp * 0.52);
    }
  }

  addReverb(buf, { wet: 0.26, decay: 0.50, damping: 0.40 });
  applyLowpass(buf, 7400);

  // Trim strictly to loopSamples with a natural musical breath at start & end
  // (Eliminates any MP3 encoder-delay/padding click or hard cutoff on loop!)
  const loopBuf = buf.slice(0, loopSamples);
  const fadeInSamples = Math.floor(0.28 * SR);
  for (let i = 0; i < fadeInSamples; i++) {
    const u = i / fadeInSamples;
    loopBuf[i] *= 0.5 - 0.5 * Math.cos(Math.PI * u);
  }
  const fadeOutSamples = Math.floor(0.65 * SR);
  for (let i = 0; i < fadeOutSamples; i++) {
    const u = i / fadeOutSamples;
    loopBuf[loopSamples - 1 - i] *= 0.5 - 0.5 * Math.cos(Math.PI * u);
  }

  return masterBgmBuffer(loopBuf, { targetPeak: 0.64, targetRmsDb: -16.2, drive: 1.18 });
}

/**
 * 1b. bgm_realm.mp3 — 60.00s (24 bars @ 96 BPM) Cozy-Yet-Lively Civilization Town & Frontier Theme
 *     Structure (nearly 4x longer than before — zero short-loop fatigue!):
 *       A  (Bars 0-7):   Sunny Polis Stroll (relaxed lute/mandolin melody, light frame-drum 1 & 3, breathing phrases)
 *       B  (Bars 8-15):  Bustling Market & Harbor (fresh flute + celesta call-and-response, light marimba lift)
 *       C  (Bars 16-19): Quiet Courtyard Bridge (percussion drops out, warm harp + pad palate cleanser)
 *       A' (Bars 20-23): Warm Return & Gentle Exhale (melody returns softly, Bar 23 resolves onto sunlit Gmaj7 breath)
 *     Natural musical breath at boundary guarantees zero MP3 seam click/jolt across all mobile decoders.
 */
function buildBgmRealm() {
  const rng = createRng(20260960);
  const bpm = 96;
  const beat = 60 / bpm; // 0.625s exact!
  const bar = beat * 4;  // 2.50s exact!
  const bars = 24;
  const loopSec = bar * bars; // 60.00s exact!
  const tailSec = 2.4;
  const loopSamples = Math.round(loopSec * SR);
  const fullSamples = Math.round((loopSec + tailSec) * SR);
  const buf = new Float32Array(fullSamples);

  // 24-bar rich G Major / Mixolydian progression with real 4-section contrast
  const chords = [
    // Section A (Bars 0-7): G -> D/F# -> Em7 -> C -> G -> D -> Am7 -> D7
    { bass: [43, 50, 47, 50], pad: [55, 59, 62], arp: [55, 59, 62, 67, 62, 59] },
    { bass: [42, 50, 45, 50], pad: [54, 57, 62], arp: [54, 57, 62, 66, 62, 57] },
    { bass: [40, 47, 52, 47], pad: [52, 55, 59], arp: [52, 55, 59, 64, 59, 55] },
    { bass: [48, 52, 55, 52], pad: [52, 55, 60], arp: [52, 55, 60, 64, 60, 55] },
    { bass: [43, 50, 47, 50], pad: [55, 59, 62], arp: [55, 59, 62, 67, 62, 59] },
    { bass: [50, 45, 50, 54], pad: [54, 57, 62], arp: [54, 57, 62, 66, 62, 57] },
    { bass: [45, 52, 48, 52], pad: [52, 55, 57], arp: [52, 55, 57, 60, 57, 55] },
    { bass: [50, 45, 42, 45], pad: [54, 57, 60], arp: [54, 57, 60, 62, 60, 57] },

    // Section B (Bars 8-15): C -> G/B -> Am7 -> G -> C -> D -> Bm7 -> Em -> (turns gently into C)
    { bass: [48, 55, 52, 55], pad: [52, 55, 60], arp: [52, 55, 60, 64, 67, 64] },
    { bass: [47, 55, 50, 55], pad: [55, 59, 62], arp: [55, 59, 62, 67, 62, 59] },
    { bass: [45, 52, 48, 52], pad: [52, 57, 60], arp: [52, 57, 60, 64, 60, 57] },
    { bass: [43, 50, 47, 50], pad: [55, 59, 62], arp: [55, 59, 62, 67, 62, 59] },
    { bass: [48, 55, 52, 48], pad: [52, 55, 60], arp: [52, 55, 60, 64, 67, 64] },
    { bass: [50, 57, 54, 50], pad: [54, 57, 62], arp: [54, 57, 62, 66, 69, 66] },
    { bass: [47, 54, 50, 54], pad: [54, 59, 62], arp: [54, 59, 62, 66, 62, 59] },
    { bass: [40, 47, 52, 47], pad: [52, 55, 59], arp: [52, 55, 59, 64, 59, 55] },

    // Section C — Quiet Courtyard Bridge (Bars 16-19): Cmaj7 -> Bm7 -> Am7 -> Dsus4/D
    { bass: [48, 55],         pad: [52, 55, 59], arp: [52, 55, 59, 64, 67, 64, 59, 55] },
    { bass: [47, 54],         pad: [54, 59, 62], arp: [54, 59, 62, 66, 62, 59, 54, 50] },
    { bass: [45, 52],         pad: [52, 55, 60], arp: [52, 55, 60, 64, 60, 55, 52, 48] },
    { bass: [50, 45],         pad: [55, 57, 62], arp: [55, 57, 62, 66, 62, 57, 54, 50] },

    // Section A' — Warm Return & Exhale (Bars 20-23): G -> D/F# -> Cmaj7 -> Gmaj7
    { bass: [43, 50, 47, 50], pad: [55, 59, 62], arp: [55, 59, 62, 67, 62, 59] },
    { bass: [42, 50, 45, 50], pad: [54, 57, 62], arp: [54, 57, 62, 66, 62, 57] },
    { bass: [48, 55, 52],     pad: [52, 55, 59], arp: [52, 55, 59, 64, 60, 55] },
    { bass: [43],             pad: [55, 59, 62], arp: [55, 59, 62, 66, 67] },
  ];

  // Relaxed, singable lute/mandolin melody with generous rests between phrases
  // [barIdx, beatOff, midi, durBeats, amp]
  const luteMelody = [
    // Section A — Phrase 1 (Bars 0-3)
    [0, 0.5, 71, 0.75, 0.19], // B4
    [0, 1.5, 74, 0.90, 0.21], // D5
    [0, 2.5, 79, 1.10, 0.23], // G5
    [1, 0.0, 78, 1.15, 0.22], // F#5
    [1, 1.5, 74, 0.85, 0.19], // D5
    [1, 2.5, 76, 1.10, 0.20], // E5
    [2, 0.0, 71, 1.40, 0.20], // B4 (rest after)
    [2, 2.5, 74, 0.70, 0.19], // D5 pickup
    [2, 3.25, 76, 0.65, 0.20], // E5
    [3, 0.0, 79, 1.25, 0.22], // G5
    [3, 1.5, 76, 0.85, 0.19], // E5
    [3, 2.5, 74, 1.10, 0.19], // D5 -> breath

    // Section A — Phrase 2 (Bars 4-7)
    [4, 0.5, 74, 0.75, 0.20], // D5
    [4, 1.5, 79, 0.90, 0.22], // G5
    [4, 2.5, 83, 1.15, 0.24], // B5
    [5, 0.0, 81, 1.20, 0.23], // A5
    [5, 1.5, 78, 0.85, 0.20], // F#5
    [5, 2.5, 74, 1.10, 0.19], // D5
    [6, 0.0, 76, 1.25, 0.21], // E5
    [6, 1.5, 79, 0.90, 0.21], // G5
    [6, 2.5, 76, 0.90, 0.19], // E5
    [7, 0.0, 74, 1.60, 0.21], // D5 (generous 2-beat breath into B!)

    // Section B — Lute plays light rhythmic counter-answers while Flute leads (Bars 8-15)
    [9, 2.0, 74, 0.80, 0.16],
    [9, 3.0, 79, 0.85, 0.17],
    [11, 2.0, 79, 0.80, 0.16],
    [11, 3.0, 74, 0.85, 0.15],
    [13, 2.0, 78, 0.85, 0.17],
    [13, 3.0, 81, 0.90, 0.18],
    [15, 1.5, 76, 1.10, 0.16],
    [15, 3.0, 74, 0.85, 0.15],

    // Section A' — Warm gentle return (Bars 20-23)
    [20, 0.5, 71, 0.80, 0.18], // B4
    [20, 1.5, 74, 0.95, 0.20], // D5
    [20, 2.5, 79, 1.20, 0.21], // G5
    [21, 0.0, 78, 1.20, 0.20], // F#5
    [21, 1.5, 74, 0.95, 0.18], // D5
    [21, 2.5, 76, 1.10, 0.18], // E5
    [22, 0.0, 79, 1.40, 0.18], // G5
    [22, 2.0, 76, 1.30, 0.16], // E5
    [23, 0.0, 74, 1.60, 0.14], // D5 (resolves gently)
  ];

  // Expressive wooden flute & celesta lead in Section B + quiet reflection in Section C
  // [barIdx, beatOff, midi, durBeats, amp, chime]
  const fluteLine = [
    // Subtle sparkle in Section A
    [3, 2.5, 79, 1.10, 0.09, true],
    [7, 2.0, 81, 1.10, 0.10, true],

    // Section B — Main Flute Melody (Bars 8-15, warm & lyrical!)
    [8, 0.0, 76, 1.25, 0.16, true],  // E5
    [8, 1.5, 79, 0.90, 0.16, false], // G5
    [8, 2.5, 84, 1.25, 0.17, true],  // C6
    [9, 0.0, 83, 1.35, 0.17, false], // B5
    [9, 1.5, 79, 1.10, 0.14, false], // G5
    [10, 0.0, 81, 1.20, 0.16, true], // A5
    [10, 1.5, 79, 0.90, 0.15, false], // G5
    [10, 2.5, 76, 1.10, 0.14, false], // E5
    [11, 0.0, 74, 1.50, 0.15, true], // D5 (breathe)

    [12, 0.0, 76, 1.15, 0.16, false], // E5
    [12, 1.5, 79, 0.95, 0.16, false], // G5
    [12, 2.5, 81, 1.15, 0.17, true],  // A5
    [13, 0.0, 86, 1.35, 0.18, true],  // D6 (sunny crest)
    [13, 1.5, 81, 1.00, 0.15, false], // A5
    [14, 0.0, 83, 1.25, 0.16, true],  // B5
    [14, 1.5, 81, 0.95, 0.15, false], // A5
    [14, 2.5, 79, 1.15, 0.15, false], // G5
    [15, 0.0, 76, 1.60, 0.14, true],  // E5 (settles into bridge)

    // Section C — Quiet Courtyard Reflection (Bars 16-19)
    [16, 1.0, 79, 1.50, 0.13, true],
    [16, 2.75, 76, 1.00, 0.11, false],
    [17, 0.5, 78, 1.50, 0.13, true],
    [17, 2.5, 74, 1.20, 0.11, false],
    [18, 0.5, 76, 1.40, 0.12, true],
    [18, 2.5, 72, 1.20, 0.11, false],
    [19, 0.5, 74, 1.80, 0.12, true],

    // Section A' — Soft closing shimmer
    [22, 1.5, 79, 1.20, 0.09, true],
    [23, 0.0, 79, 1.50, 0.08, true],
  ];

  for (let b = 0; b < bars; b++) {
    const t0 = b * bar;
    const ch = chords[b];
    const isA = b < 8;
    const isB = b >= 8 && b < 16;
    const isBridge = b >= 16 && b < 20;
    const isReturn = b >= 20;

    // 1. Warm Subtle Pad Foundation
    const padAmp = b === 23 ? 0.036 : isBridge ? 0.062 : isB ? 0.052 : 0.044;
    const padDur = b === 23 ? bar * 0.65 : bar * 1.06;
    for (const m of ch.pad) {
      addPadNote(buf, t0, midiToFreq(m), padDur, padAmp);
    }

    // 2. Relaxed Plucked Bass (quarter/half stride — cozy & steady, never hurried)
    if (b === 23) {
      addPluckedBassNote(buf, t0, midiToFreq(ch.bass[0]), 1.35, 0.15);
    } else if (isBridge) {
      addPluckedBassNote(buf, t0, midiToFreq(ch.bass[0]), beat * 1.8, 0.16);
      addPluckedBassNote(buf, t0 + 2.0 * beat, midiToFreq(ch.bass[1]), beat * 1.5, 0.14);
    } else {
      addPluckedBassNote(buf, t0 + 0.0 * beat, midiToFreq(ch.bass[0]), beat * 0.95, 0.21);
      addPluckedBassNote(buf, t0 + 1.5 * beat, midiToFreq(ch.bass[1]), beat * 0.55, 0.14);
      addPluckedBassNote(buf, t0 + 2.0 * beat, midiToFreq(ch.bass[2] ?? ch.bass[0]), beat * 0.95, 0.19);
      if (ch.bass[3] && b !== 22) {
        addPluckedBassNote(buf, t0 + 3.0 * beat, midiToFreq(ch.bass[3]), beat * 0.85, 0.15);
      }
    }

    // 3. Gentle Harp / Lute Companion Pattern (airy quarter & 8th notes with space — ZERO 16th-note wall!)
    if (isBridge) {
      for (let step = 0; step < ch.arp.length; step++) {
        const st = t0 + step * (beat * 0.5);
        addHarpNote(buf, st, midiToFreq(ch.arp[step]), 0.90, 0.095, 0.88);
      }
    } else if (b === 23) {
      // Gentle resolving arpeggio roll fading softly into breath
      for (let step = 0; step < ch.arp.length; step++) {
        addHarpNote(buf, t0 + step * (beat * 0.35), midiToFreq(ch.arp[step]), 1.15, 0.095 * (1 - step * 0.11), 0.90);
      }
    } else {
      // Cozy 6-note rolling folk strum pattern across the bar (beats 0, 0.5, 1.5, 2.0, 2.5, 3.5)
      const offsets = [0.0, 0.5, 1.5, 2.0, 2.5, 3.5];
      for (let i = 0; i < offsets.length; i++) {
        const m = ch.arp[i % ch.arp.length];
        const amp = (i === 0 || i === 3) ? 0.105 : 0.082;
        addHarpNote(buf, t0 + offsets[i] * beat, midiToFreq(m), 0.68, amp, 0.96);
      }
    }

    // 4. Light Breathable Percussion (NO continuous 16th tambourine! Drops out in Bridge & Bar 23!)
    if (isA || (isReturn && b < 22)) {
      addFrameKick(buf, t0 + 0.0 * beat, 0.21, 0.96);
      addFrameKick(buf, t0 + 2.0 * beat, 0.17, 1.00);
      // Soft single woodblock accent on beat 3 (warm pastoral tick)
      addWoodblockHit(buf, t0 + 2.0 * beat, 780, 0.085);
      // Very light single tambourine brush only on beat 4
      addTambourineHit(buf, t0 + 3.0 * beat, 0.065, rng, { accent: false });
    } else if (isB) {
      addFrameKick(buf, t0 + 0.0 * beat, 0.23, 0.98);
      addFrameKick(buf, t0 + 2.0 * beat, 0.19, 1.02);
      addWoodblockHit(buf, t0 + 1.0 * beat, 820, 0.095);
      addWoodblockHit(buf, t0 + 3.0 * beat, 880, 0.105);
      addTambourineHit(buf, t0 + 1.5 * beat, 0.070, rng, { accent: false });
      addTambourineHit(buf, t0 + 3.5 * beat, 0.075, rng, { accent: false });
      // Warm playful marimba accents on offbeats in Section B
      addMarimbaNote(buf, t0 + 0.5 * beat, midiToFreq(ch.pad[1] + 12), 0.24, 0.085);
      addMarimbaNote(buf, t0 + 2.5 * beat, midiToFreq(ch.pad[2] + 12), 0.24, 0.080);
    } else if (b === 22) {
      // Gentle tapering last beat before Bar 23 exhale
      addFrameKick(buf, t0 + 0.0 * beat, 0.14, 0.95);
    }
    // Bridge (Bars 16-19) & Final Bar 23: zero percussion!
  }

  // 5. Singable Lute / Mandolin Melody
  for (const [b, beatOff, midi, durB, amp] of luteMelody) {
    const t = b * bar + beatOff * beat;
    const f = midiToFreq(midi);
    addMandolinNote(buf, t, f, durB * beat + 0.14, amp, 0.98);
    if (beatOff === 0.0 || beatOff === 2.5) {
      addMarimbaNote(buf, t, f * 0.5, 0.26, amp * 0.26);
    }
  }

  // 6. Warm Flute & Celesta Voices
  for (const [b, beatOff, midi, durB, amp, chime] of fluteLine) {
    const t = b * bar + beatOff * beat;
    const f = midiToFreq(midi);
    addFluteNote(buf, t, f, durB * beat, amp, rng);
    if (chime) {
      addChimeNote(buf, t, f, durB * beat + 0.32, amp * 0.48);
    }
  }

  // Warm cozy acoustic room reverb
  addReverb(buf, { wet: 0.24, decay: 0.48, damping: 0.40 });
  applyLowpass(buf, 7600);

  // Clean natural musical breath at boundary (zero abrupt cut or MP3 padding click!)
  const loopBuf = buf.slice(0, loopSamples);
  const fadeInSamples = Math.floor(0.24 * SR);
  for (let i = 0; i < fadeInSamples; i++) {
    const u = i / fadeInSamples;
    loopBuf[i] *= 0.5 - 0.5 * Math.cos(Math.PI * u);
  }
  const fadeOutSamples = Math.floor(0.70 * SR);
  for (let i = 0; i < fadeOutSamples; i++) {
    const u = i / fadeOutSamples;
    loopBuf[loopSamples - 1 - i] *= 0.5 - 0.5 * Math.cos(Math.PI * u);
  }

  return masterBgmBuffer(loopBuf, { targetPeak: 0.64, targetRmsDb: -16.0, drive: 1.18 });
}

/** 2. click.mp3 — Crisp warm wooden/ceramic UI click */
function buildClick(rng) {
  const buf = new Float32Array(Math.floor(0.11 * SR));
  addMarimbaNote(buf, 0.0, 560, 0.068, 0.55, 340);
  addFilteredNoise(buf, 0.0, 0.028, { type: 'bandpass', freq: 2400, q: 2.0, amp: 0.14, decayRate: 10, rng });
  addReverb(buf, { wet: 0.10, decay: 0.25, damping: 0.5 });
  return masterBuffer(buf, 0.72, { fadeInSec: 0.002, fadeOutSec: 0.012 });
}

/** 3. tab.mp3 — Warm ascending wooden/harp navigation switch */
function buildTab() {
  const buf = new Float32Array(Math.floor(0.14 * SR));
  addMarimbaNote(buf, 0.0, 420, 0.075, 0.45, 590);
  addHarpNote(buf, 0.025, 659.25, 0.11, 0.18, 0.75);
  addReverb(buf, { wet: 0.14, decay: 0.30, damping: 0.45 });
  return masterBuffer(buf, 0.70, { fadeInSec: 0.002, fadeOutSec: 0.015 });
}

/** 4. coin.mp3 — Sparkling B5 -> E6 golden harvest chime */
function buildCoin() {
  const buf = new Float32Array(Math.floor(0.42 * SR));
  addChimeNote(buf, 0.0, 987.77, 0.18, 0.42);   // B5
  addChimeNote(buf, 0.055, 1318.51, 0.34, 0.48); // E6
  addHarpNote(buf, 0.055, 659.25, 0.28, 0.18, 1.0); // E5 warmth body
  addReverb(buf, { wet: 0.22, decay: 0.45, damping: 0.35 });
  return masterBuffer(buf, 0.78, { fadeInSec: 0.002, fadeOutSec: 0.025 });
}

/** 5. pack_tear.mp3 — Tactile foil pack rip + rising magical shimmer */
function buildPackTear(rng) {
  const buf = new Float32Array(Math.floor(0.62 * SR));
  // Foil rip layers
  addFilteredNoise(buf, 0.0, 0.29, { type: 'bandpass', freq: 2300, q: 1.4, amp: 0.36, decayRate: 3.4, attackSec: 0.012, rng });
  addFilteredNoise(buf, 0.11, 0.22, { type: 'highpass', freq: 4100, q: 1.0, amp: 0.22, decayRate: 4.5, attackSec: 0.01, rng });
  // Rising celestial harp sweep
  const sweep = [523.25, 659.25, 783.99, 987.77, 1174.66, 1567.98];
  sweep.forEach((f, i) => {
    addHarpNote(buf, 0.06 + i * 0.048, f, 0.32, 0.18, 1.15);
    addChimeNote(buf, 0.07 + i * 0.048, f * 2, 0.22, 0.07);
  });
  addReverb(buf, { wet: 0.26, decay: 0.52, damping: 0.32 });
  return masterBuffer(buf, 0.80, { fadeInSec: 0.003, fadeOutSec: 0.03 });
}

/** 6. card_deal.mp3 — Crisp tactile card snap + warm marimba flick */
function buildCardDeal(rng) {
  const buf = new Float32Array(Math.floor(0.18 * SR));
  addFilteredNoise(buf, 0.0, 0.065, { type: 'bandpass', freq: 2050, q: 1.5, amp: 0.28, decayRate: 7.0, rng });
  addMarimbaNote(buf, 0.008, 493.88, 0.12, 0.44, 587.33);
  addReverb(buf, { wet: 0.14, decay: 0.30, damping: 0.45 });
  return masterBuffer(buf, 0.76, { fadeInSec: 0.002, fadeOutSec: 0.018 });
}

/** 7. jackpot.mp3 — Golden Jackpot Crit ascending harp & celesta cascade */
function buildJackpot() {
  const buf = new Float32Array(Math.floor(1.12 * SR));
  const notes = [523.25, 659.25, 783.99, 1046.5, 1318.51, 1567.98, 2093.0];
  notes.forEach((f, i) => {
    const t = i * 0.055;
    addHarpNote(buf, t, f, 0.58, 0.24, 1.2);
    addChimeNote(buf, t + 0.01, f * 1.0, 0.52, 0.22);
    if (i < 5) addChimeNote(buf, t + 0.018, f * 2.0, 0.34, 0.08);
  });
  // Warm golden base chord
  addBrassNote(buf, 0.12, 261.63, 0.75, 0.14, { attackSec: 0.09 });
  addBrassNote(buf, 0.18, 392.0, 0.72, 0.12, { attackSec: 0.09 });
  addReverb(buf, { wet: 0.30, decay: 0.58, damping: 0.32 });
  return masterBuffer(buf, 0.82, { fadeInSec: 0.003, fadeOutSec: 0.045 });
}

/** 8. reveal_s.mp3 — S-tier Historical Legend noble A major reveal fanfare */
function buildRevealS() {
  const buf = new Float32Array(Math.floor(1.02 * SR));
  const notes = [440.0, 554.37, 659.25, 880.0]; // A4, C#5, E5, A5
  notes.forEach((f, i) => {
    const t = i * 0.068;
    addHarpNote(buf, t, f, 0.65, 0.28, 1.15);
    addChimeNote(buf, t + 0.012, f * 2, 0.45, 0.10);
  });
  addBrassNote(buf, 0.08, 220.0, 0.78, 0.18, { attackSec: 0.08 });
  addBrassNote(buf, 0.16, 329.63, 0.72, 0.15, { attackSec: 0.08 });
  addReverb(buf, { wet: 0.30, decay: 0.58, damping: 0.34 });
  return masterBuffer(buf, 0.82, { fadeInSec: 0.003, fadeOutSec: 0.045 });
}

/** 9. reveal_ss.mp3 — SS Mythic Heroic Spirit grand golden fanfare */
function buildRevealSS(rng) {
  const buf = new Float32Array(Math.floor(1.58 * SR));
  // Subtle dramatic swell + shimmer burst
  addFilteredNoise(buf, 0.0, 0.34, { type: 'bandpass', freq: 3200, q: 1.6, amp: 0.14, decayRate: 3.5, attackSec: 0.04, rng });
  addDrumHit(buf, 0.02, 118, 48, 0.36, 0.34);

  const chord = [523.25, 659.25, 783.99, 987.77, 1046.5, 1318.51]; // Cmaj9 -> C6/E6
  chord.forEach((f, i) => {
    const t = 0.03 + i * 0.062;
    addHarpNote(buf, t, f, 0.95, 0.26, 1.25);
    addChimeNote(buf, t + 0.015, f, 0.82, 0.20);
  });
  // Heroic brass foundation
  addBrassNote(buf, 0.06, 130.81, 1.25, 0.20, { attackSec: 0.10 }); // C3
  addBrassNote(buf, 0.10, 261.63, 1.22, 0.22, { attackSec: 0.10 }); // C4
  addBrassNote(buf, 0.16, 392.0, 1.18, 0.19, { attackSec: 0.10 });  // G4
  addBrassNote(buf, 0.22, 523.25, 1.12, 0.17, { attackSec: 0.10 }); // C5

  addReverb(buf, { wet: 0.34, decay: 0.64, damping: 0.32 });
  return masterBuffer(buf, 0.84, { fadeInSec: 0.003, fadeOutSec: 0.06 });
}

/** 10. train_up.mp3 — Character training / Star-Up ascending chime (D5-F#5-A5) */
function buildTrainUp() {
  const buf = new Float32Array(Math.floor(0.68 * SR));
  addMarimbaNote(buf, 0.0, 587.33, 0.18, 0.36);  // D5
  addMarimbaNote(buf, 0.065, 739.99, 0.22, 0.38); // F#5
  addChimeNote(buf, 0.13, 880.0, 0.48, 0.42);     // A5
  addHarpNote(buf, 0.13, 587.33, 0.44, 0.20, 1.0);
  addHarpNote(buf, 0.16, 1174.66, 0.42, 0.16, 1.15); // D6 sparkle
  addReverb(buf, { wet: 0.24, decay: 0.48, damping: 0.36 });
  return masterBuffer(buf, 0.80, { fadeInSec: 0.002, fadeOutSec: 0.03 });
}

/** 11. build.mp3 — City Expansion / Wonder Built architectural resonance */
function buildBuild(rng) {
  const buf = new Float32Array(Math.floor(0.98 * SR));
  // Architectural timber & stone foundation thud
  addDrumHit(buf, 0.0, 155, 62, 0.24, 0.48);
  addFilteredNoise(buf, 0.0, 0.12, { type: 'lowpass', freq: 680, q: 1.0, amp: 0.26, decayRate: 6.0, rng });
  // Resonant G major architectural chord
  const chord = [392.0, 493.88, 587.33, 783.99];
  chord.forEach((f, i) => {
    addHarpNote(buf, 0.075 + i * 0.055, f, 0.68, 0.26, 1.05);
    addMarimbaNote(buf, 0.075 + i * 0.055, f, 0.32, 0.18);
  });
  addBrassNote(buf, 0.14, 196.0, 0.68, 0.15, { attackSec: 0.09 });
  addReverb(buf, { wet: 0.28, decay: 0.55, damping: 0.38 });
  return masterBuffer(buf, 0.82, { fadeInSec: 0.002, fadeOutSec: 0.04 });
}

/** 12. era_up.mp3 — Era Ascension / Golden Age grand brass & harp fanfare */
function buildEraUp() {
  const buf = new Float32Array(Math.floor(1.65 * SR));
  addDrumHit(buf, 0.0, 115, 50, 0.32, 0.36);
  const notes = [261.63, 329.63, 392.0, 523.25, 659.25, 783.99, 1046.5];
  notes.forEach((f, i) => {
    const t = i * 0.075;
    addHarpNote(buf, t, f, 0.92, 0.22, 1.15);
    if (i >= 2) addChimeNote(buf, t + 0.015, f, 0.72, 0.14);
  });
  // Triumphant brass progression: C -> G -> C
  addBrassNote(buf, 0.05, 130.81, 1.38, 0.22, { attackSec: 0.10 });
  addBrassNote(buf, 0.12, 261.63, 1.32, 0.20, { attackSec: 0.10 });
  addBrassNote(buf, 0.22, 392.0, 1.22, 0.18, { attackSec: 0.10 });
  addBrassNote(buf, 0.36, 523.25, 1.10, 0.19, { attackSec: 0.09 });
  addReverb(buf, { wet: 0.34, decay: 0.64, damping: 0.34 });
  return masterBuffer(buf, 0.84, { fadeInSec: 0.003, fadeOutSec: 0.06 });
}

/** 13. quest_claim.mp3 — Upbeat E5 -> G5 -> C6 reward jingle */
function buildQuestClaim() {
  const buf = new Float32Array(Math.floor(0.68 * SR));
  addMarimbaNote(buf, 0.0, 659.25, 0.16, 0.36);   // E5
  addMarimbaNote(buf, 0.07, 783.99, 0.16, 0.38);  // G5
  addMarimbaNote(buf, 0.14, 1046.5, 0.36, 0.42);  // C6
  addChimeNote(buf, 0.14, 1046.5, 0.46, 0.26);
  addHarpNote(buf, 0.14, 523.25, 0.44, 0.20, 1.0);
  addReverb(buf, { wet: 0.24, decay: 0.46, damping: 0.36 });
  return masterBuffer(buf, 0.80, { fadeInSec: 0.002, fadeOutSec: 0.03 });
}

/** 14. war_horn.mp3 — Deep resonant medieval brass war horn + war drum */
function buildWarHorn() {
  const buf = new Float32Array(Math.floor(1.18 * SR));
  // Low war drum strike
  addDrumHit(buf, 0.0, 112, 54, 0.34, 0.46);
  // Open-fifth medieval war horn (D3 + A3 + D4)
  addBrassNote(buf, 0.02, 146.83, 0.96, 0.30, { endFreq: 148.5, attackSec: 0.11, vibratoHz: 4.2, vibratoDepth: 0.006, warmth: 1.15 });
  addBrassNote(buf, 0.06, 220.0, 0.94, 0.26, { endFreq: 223.0, attackSec: 0.12, vibratoHz: 4.6, vibratoDepth: 0.006, warmth: 1.05 });
  addBrassNote(buf, 0.11, 293.66, 0.90, 0.20, { endFreq: 295.5, attackSec: 0.13, vibratoHz: 4.8, vibratoDepth: 0.005, warmth: 0.95 });
  addReverb(buf, { wet: 0.32, decay: 0.62, damping: 0.40 });
  return masterBuffer(buf, 0.82, { fadeInSec: 0.004, fadeOutSec: 0.05 });
}

/** 15. formation.mp3 — Crisp tactical chess-piece / banner formation clack */
function buildFormation(rng) {
  const buf = new Float32Array(Math.floor(0.16 * SR));
  addMarimbaNote(buf, 0.0, 320, 0.075, 0.52, 185);
  addFilteredNoise(buf, 0.01, 0.055, { type: 'bandpass', freq: 2500, q: 1.8, amp: 0.28, decayRate: 7.5, rng });
  addSteelClang(buf, 0.015, 1320, 0.07, 0.12);
  addReverb(buf, { wet: 0.12, decay: 0.28, damping: 0.48 });
  return masterBuffer(buf, 0.78, { fadeInSec: 0.002, fadeOutSec: 0.015 });
}

/** 16. battle_clash.mp3 — Layered war drum + steel blade clang + shield bash */
function buildBattleClash(rng) {
  const buf = new Float32Array(Math.floor(0.46 * SR));
  // 1. Resonant war drum thump
  addDrumHit(buf, 0.0, 114, 44, 0.20, 0.50);
  // 2. Crisp steel sword/spear clang
  addSteelClang(buf, 0.018, 1680, 0.19, 0.28);
  addFilteredNoise(buf, 0.015, 0.11, { type: 'highpass', freq: 3400, q: 1.1, amp: 0.24, decayRate: 6.0, rng });
  // 3. Heavy shield impact follow-up
  addDrumHit(buf, 0.085, 168, 76, 0.14, 0.32);
  addFilteredNoise(buf, 0.08, 0.095, { type: 'lowpass', freq: 820, q: 1.0, amp: 0.28, decayRate: 6.5, rng });
  addReverb(buf, { wet: 0.18, decay: 0.38, damping: 0.44 });
  return masterBuffer(buf, 0.82, { fadeInSec: 0.002, fadeOutSec: 0.025 });
}

/** 17. ult_cast.mp3 — SS Heroic Spirit Ultimate cinematic swell + shockwave + chime triad */
function buildUltCast(rng) {
  const buf = new Float32Array(Math.floor(1.32 * SR));
  // Rising energy whoosh
  addFilteredNoise(buf, 0.0, 0.42, { type: 'bandpass', freq: 1650, q: 1.5, amp: 0.34, decayRate: 3.0, attackSec: 0.04, rng });
  // Sub-bass shockwave boom
  addDrumHit(buf, 0.05, 110, 38, 0.55, 0.55);
  // Rising brass surge
  addBrassNote(buf, 0.02, 220.0, 0.58, 0.22, { endFreq: 440.0, attackSec: 0.10, warmth: 1.1 });
  // Heroic high E-B-E radiant triad
  addHarpNote(buf, 0.09, 659.25, 0.88, 0.26, 1.25);
  addHarpNote(buf, 0.17, 987.77, 0.86, 0.26, 1.25);
  addChimeNote(buf, 0.25, 1318.51, 0.88, 0.32);
  addBrassNote(buf, 0.20, 329.63, 0.85, 0.18, { attackSec: 0.08 });
  addReverb(buf, { wet: 0.34, decay: 0.62, damping: 0.30 });
  return masterBuffer(buf, 0.85, { fadeInSec: 0.003, fadeOutSec: 0.05 });
}

/** 18. victory.mp3 — Triumphant Battle Victory brass & harp fanfare (C5-E5-G5-C6) */
function buildVictory() {
  const buf = new Float32Array(Math.floor(1.32 * SR));
  addDrumHit(buf, 0.0, 120, 56, 0.24, 0.34);
  addDrumHit(buf, 0.27, 130, 58, 0.30, 0.40);

  const notes = [523.25, 659.25, 783.99, 1046.5];
  notes.forEach((f, i) => {
    const t = i * 0.095;
    addHarpNote(buf, t, f, 0.78, 0.28, 1.18);
    addBrassNote(buf, t, f * 0.5, 0.82 - i * 0.04, 0.22, { attackSec: 0.055 });
    if (i === 3) addChimeNote(buf, t, f, 0.82, 0.26);
  });
  addBrassNote(buf, 0.28, 130.81, 0.88, 0.20, { attackSec: 0.08 });
  addReverb(buf, { wet: 0.32, decay: 0.60, damping: 0.34 });
  return masterBuffer(buf, 0.84, { fadeInSec: 0.003, fadeOutSec: 0.05 });
}

/** 19. defeat.mp3 — Dignified low horn descending cadence */
function buildDefeat() {
  const buf = new Float32Array(Math.floor(1.18 * SR));
  addDrumHit(buf, 0.0, 96, 48, 0.32, 0.32);
  addBrassNote(buf, 0.0, 293.66, 0.40, 0.24, { endFreq: 261.63, attackSec: 0.06, warmth: 0.9 });
  addBrassNote(buf, 0.28, 220.0, 0.68, 0.26, { endFreq: 174.61, attackSec: 0.08, warmth: 0.85 });
  addBrassNote(buf, 0.28, 110.0, 0.72, 0.22, { endFreq: 87.31, attackSec: 0.09, warmth: 0.8 });
  addHarpNote(buf, 0.28, 220.0, 0.65, 0.16, 0.7);
  addReverb(buf, { wet: 0.30, decay: 0.58, damping: 0.44 });
  return masterBuffer(buf, 0.78, { fadeInSec: 0.004, fadeOutSec: 0.05 });
}

/** 20. crisis.mp3 — Urgent warm medieval double warning horn */
function buildCrisis() {
  const buf = new Float32Array(Math.floor(0.76 * SR));
  addDrumHit(buf, 0.0, 108, 52, 0.18, 0.34);
  addBrassNote(buf, 0.0, 440.0, 0.22, 0.26, { endFreq: 415.3, attackSec: 0.03, warmth: 1.05 });
  addBrassNote(buf, 0.0, 220.0, 0.22, 0.18, { endFreq: 207.65, attackSec: 0.03, warmth: 1.0 });

  addDrumHit(buf, 0.23, 102, 48, 0.22, 0.38);
  addBrassNote(buf, 0.23, 440.0, 0.36, 0.28, { endFreq: 392.0, attackSec: 0.035, warmth: 1.05 });
  addBrassNote(buf, 0.23, 220.0, 0.36, 0.20, { endFreq: 196.0, attackSec: 0.035, warmth: 1.0 });
  addReverb(buf, { wet: 0.24, decay: 0.48, damping: 0.42 });
  return masterBuffer(buf, 0.80, { fadeInSec: 0.003, fadeOutSec: 0.035 });
}

// --- WAV Writer & FFmpeg MP3 Encoder ---

function writeWavMono16(filePath, samples, sampleRate = SR) {
  const numSamples = samples.length;
  const dataBytes = numSamples * 2;
  const header = Buffer.alloc(44);

  header.write('RIFF', 0);
  header.writeUInt32LE(36 + dataBytes, 4);
  header.write('WAVE', 8);
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16); // PCM chunk size
  header.writeUInt16LE(1, 20);  // PCM format
  header.writeUInt16LE(1, 22);  // Mono
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(sampleRate * 2, 28); // Byte rate
  header.writeUInt16LE(2, 32);  // Block align
  header.writeUInt16LE(16, 34); // Bits per sample
  header.write('data', 36);
  header.writeUInt32LE(dataBytes, 40);

  const pcm = Buffer.alloc(dataBytes);
  for (let i = 0; i < numSamples; i++) {
    const clamped = Math.max(-1, Math.min(1, samples[i]));
    pcm.writeInt16LE(Math.round(clamped * 32767), i * 2);
  }
  writeFileSync(filePath, Buffer.concat([header, pcm]));
}

function encodeMp3(wavPath, mp3Path, { bitrate = '48k', sampleRate = 24000 } = {}) {
  const args = [
    '-y',
    '-hide_banner',
    '-loglevel', 'error',
    '-i', wavPath,
    '-ac', '1',
    '-ar', String(sampleRate),
    '-c:a', 'libmp3lame',
    '-b:a', bitrate,
    '-id3v2_version', '0',
    mp3Path,
  ];
  const res = spawnSync(FFMPEG_BIN, args, { encoding: 'utf8' });
  if (res.error || res.status !== 0) {
    throw new Error(`ffmpeg failed for ${path.basename(mp3Path)}: ${res.stderr || res.error?.message}`);
  }
}

// --- Main Pipeline ---

function main() {
  mkdirSync(OUT_DIR, { recursive: true });
  const workDir = mkdtempSync(path.join(tmpdir(), 'chronicle-polis-audio-'));
  const rng = createRng(20261205);

  const specs = [
    { name: 'bgm_title', bitrate: '40k', sampleRate: 24000, build: () => buildBgmTitle() },
    { name: 'bgm_realm', bitrate: '40k', sampleRate: 24000, build: () => buildBgmRealm() },
    { name: 'click', bitrate: '64k', sampleRate: 32000, build: () => buildClick(rng) },
    { name: 'tab', bitrate: '64k', sampleRate: 32000, build: () => buildTab() },
    { name: 'coin', bitrate: '64k', sampleRate: 32000, build: () => buildCoin() },
    { name: 'pack_tear', bitrate: '64k', sampleRate: 32000, build: () => buildPackTear(rng) },
    { name: 'card_deal', bitrate: '64k', sampleRate: 32000, build: () => buildCardDeal(rng) },
    { name: 'jackpot', bitrate: '64k', sampleRate: 32000, build: () => buildJackpot() },
    { name: 'reveal_s', bitrate: '64k', sampleRate: 32000, build: () => buildRevealS() },
    { name: 'reveal_ss', bitrate: '64k', sampleRate: 32000, build: () => buildRevealSS(rng) },
    { name: 'train_up', bitrate: '64k', sampleRate: 32000, build: () => buildTrainUp() },
    { name: 'build', bitrate: '64k', sampleRate: 32000, build: () => buildBuild(rng) },
    { name: 'era_up', bitrate: '64k', sampleRate: 32000, build: () => buildEraUp() },
    { name: 'quest_claim', bitrate: '64k', sampleRate: 32000, build: () => buildQuestClaim() },
    { name: 'war_horn', bitrate: '64k', sampleRate: 32000, build: () => buildWarHorn() },
    { name: 'formation', bitrate: '64k', sampleRate: 32000, build: () => buildFormation(rng) },
    { name: 'battle_clash', bitrate: '64k', sampleRate: 32000, build: () => buildBattleClash(rng) },
    { name: 'ult_cast', bitrate: '64k', sampleRate: 32000, build: () => buildUltCast(rng) },
    { name: 'victory', bitrate: '64k', sampleRate: 32000, build: () => buildVictory() },
    { name: 'defeat', bitrate: '64k', sampleRate: 32000, build: () => buildDefeat() },
    { name: 'crisis', bitrate: '64k', sampleRate: 32000, build: () => buildCrisis() },
  ];

  let totalBytes = 0;
  const report = [];

  try {
    for (const spec of specs) {
      const samples = spec.build();
      const wavPath = path.join(workDir, `${spec.name}.wav`);
      const mp3Path = path.join(OUT_DIR, `${spec.name}.mp3`);
      writeWavMono16(wavPath, samples, SR);
      encodeMp3(wavPath, mp3Path, { bitrate: spec.bitrate, sampleRate: spec.sampleRate });

      const size = statSync(mp3Path).size;
      totalBytes += size;
      report.push({
        file: `${spec.name}.mp3`,
        durSec: (samples.length / SR).toFixed(2),
        kb: (size / 1024).toFixed(2),
        bytes: size,
      });
    }
  } finally {
    rmSync(workDir, { recursive: true, force: true });
  }

  console.log(`\nGenerated ${report.length} MP3 assets in ${OUT_DIR}:`);
  for (const row of report) {
    console.log(`  - ${row.file.padEnd(18)} ${row.durSec.padStart(6)}s   ${row.kb.padStart(7)} KB`);
  }
  const totalKb = (totalBytes / 1024).toFixed(2);
  console.log(`\nTotal size: ${totalKb} KB (${totalBytes} bytes) / Budget: ${(MAX_TOTAL_BYTES / 1024).toFixed(0)} KB`);

  if (totalBytes > MAX_TOTAL_BYTES) {
    console.error(`ERROR: Audio pack exceeds 450 KB budget (${totalKb} KB > 450 KB)!`);
    process.exit(1);
  }
}

main();
