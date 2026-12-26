/** Pure audio maths shared by the live and offline graphs. */
import type { RepeatRate } from '../types';

export const clamp = (v: number, lo: number, hi: number): number => (Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : lo);

const BEATS: Record<RepeatRate, number> = { '1/4': 1, '1/8': 1 / 2, '1/8T': 1 / 3, '1/16': 1 / 4, '1/16T': 1 / 6, '1/32': 1 / 8 };
export const beatSeconds = (bpm: number): number => 60 / clamp(bpm, 20, 400);
export const rateSeconds = (rate: RepeatRate, bpm: number): number => (BEATS[rate] ?? 0.5) * beatSeconds(bpm);

/** DJ filter knob to cutoffs. A low-pass at Nyquist and a high-pass at 0 Hz are exact pass-throughs in the Web Audio spec. */
export function djFilter(value: number, nyquist: number): { low: number; high: number } {
  const v = clamp(value, 0, 1) - 0.5;
  if (Math.abs(v) < 0.02) return { low: nyquist, high: 0 };
  const amount = (Math.abs(v) - 0.02) / 0.48;
  return v < 0
    ? { low: Math.min(nyquist, 20000 * Math.pow(90 / 20000, amount)), high: 0 }
    : { low: nyquist, high: 20 * Math.pow(9000 / 20, amount) };
}

/** Live synth filter knobs, 0..1. Cutoff 1 is wide open. */
export const synthCutoff = (v: number, nyquist: number): number => (v >= 0.995 ? nyquist : Math.min(nyquist, 60 * Math.pow(300, clamp(v, 0, 1))));
export const synthResonance = (v: number): number => clamp(v, 0, 1) * 22;

/** Velocity to amplitude for buffer voices: a little steeper than linear so soft hits feel soft. */
export const velocityGain = (v: number): number => Math.pow(clamp(v, 0, 1), 1.4);
/** Our voices are centred stereo, so panning folds one side into the other. This keeps the result equal-power. */
export const panCompensation = (pan: number): number => 1 / (1 + (Math.SQRT2 - 1) * Math.abs(clamp(pan, -1, 1)));

export function random(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Decay time of the room in seconds for a size of 0..1. */
export const reverbSeconds = (size: number): number => 0.35 * Math.pow(14, clamp(size, 0, 1));

/** Stereo room: a few early reflections, then noise whose top end dies first. Seeded, so exports repeat exactly. */
export function makeImpulse(ctx: BaseAudioContext, size: number): AudioBuffer {
  const sr = ctx.sampleRate, t60 = reverbSeconds(size), length = Math.ceil(sr * (t60 * 1.05 + 0.03));
  const buffer = ctx.createBuffer(2, length, sr);
  for (let ch = 0; ch < 2; ch++) {
    const out = buffer.getChannelData(ch), rnd = random(977 + ch * 131);
    const pre = Math.floor(sr * (0.006 + 0.014 * size)), fade = sr * 0.012;
    const decay = Math.exp(-6.9 / (t60 * sr));
    const open = 1 - Math.exp((-2 * Math.PI * 9000) / sr), closed = 1 - Math.exp((-2 * Math.PI * 1400) / sr);
    let env = 1, low = 0;
    for (let i = pre; i < length; i++) {
      const k = (i - pre) / (length - pre);
      low += (open + (closed - open) * Math.sqrt(k)) * (rnd() * 2 - 1 - low);
      out[i] = low * env * Math.min(1, (i - pre) / fade);
      env *= decay;
    }
    for (let r = 0; r < 7; r++) {
      const at = pre + Math.floor(sr * (0.004 + rnd() * (0.02 + 0.05 * size)));
      if (at < length) out[at] += (rnd() < 0.5 ? -1 : 1) * (0.9 - r * 0.09);
    }
    for (let i = 0, n = Math.min(length, 512); i < n; i++) out[length - 1 - i] *= i / n;
  }
  return buffer;
}

/** Tanh curve that accepts inputs up to +-range before the shaper clamps. */
export function tanhCurve(range: number): Float32Array<ArrayBuffer> {
  const n = 4097, c = new Float32Array(n);
  for (let i = 0; i < n; i++) c[i] = Math.tanh(((i / (n - 1)) * 2 - 1) * range);
  return c;
}

/** Linear up to 80 % of the ceiling, then bends and never passes it. Input is expected divided by range. */
export function ceilingCurve(ceiling: number, range: number): Float32Array<ArrayBuffer> {
  const n = 8193, c = new Float32Array(n), knee = ceiling * 0.8, room = ceiling - knee;
  for (let i = 0; i < n; i++) {
    const x = ((i / (n - 1)) * 2 - 1) * range, a = Math.abs(x);
    c[i] = a <= knee ? x : Math.sign(x) * (knee + room * Math.tanh((a - knee) / room));
  }
  return c;
}

export function stepCurve(amount: number): Float32Array<ArrayBuffer> {
  const n = 4097, c = new Float32Array(n), levels = Math.pow(2, 11 - 8.5 * Math.sqrt(clamp(amount, 0, 1)));
  for (let i = 0; i < n; i++) c[i] = Math.round(((i / (n - 1)) * 2 - 1) * levels) / levels;
  return c;
}
