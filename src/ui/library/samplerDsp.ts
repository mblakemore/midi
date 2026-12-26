/** Sample editing on plain arrays. The original is never changed, so every setting can be turned back. */
import type { SampleData } from '../../persist/samples';

/** Times in seconds. */
export interface SampleEdit { start: number; end: number; fadeIn: number; fadeOut: number; reverse: boolean; normalize: boolean }
export const seconds = (d: SampleData): number => d.channels[0].length / d.sampleRate;
export const freshEdit = (d: SampleData): SampleEdit => ({ start: 0, end: seconds(d), fadeIn: 0, fadeOut: 0, reverse: false, normalize: true });
const TARGET_PEAK = 0.9;
/** Never boosts more than 30 dB, so a silent take does not turn into roaring noise. */
const MAX_GAIN = 32;

export function processSample(d: SampleData, e: SampleEdit): SampleData {
  const total = d.channels[0].length;
  const from = Math.min(total - 1, Math.max(0, Math.round(e.start * d.sampleRate)));
  const to = Math.min(total, Math.max(from + 1, Math.round(e.end * d.sampleRate)));
  const channels = d.channels.map((c) => c.slice(from, to));
  const n = to - from;
  let peak = 0;
  for (const c of channels) for (const v of c) peak = Math.max(peak, Math.abs(v));
  const gain = e.normalize && peak > 0 ? Math.min(MAX_GAIN, TARGET_PEAK / peak) : 1;
  // A cut in the middle of a wave clicks, so the edges always get 2 ms.
  const edge = Math.min(n / 2, d.sampleRate * 0.002);
  const fin = Math.min(n, Math.max(edge, e.fadeIn * d.sampleRate)), fout = Math.min(n, Math.max(edge, e.fadeOut * d.sampleRate));
  for (const c of channels) {
    if (e.reverse) c.reverse();
    for (let i = 0; i < n; i++) c[i] *= gain * Math.min(1, i / fin) * Math.min(1, (n - 1 - i) / fout);
  }
  return { sampleRate: d.sampleRate, channels };
}

/** Finds where the sound starts and stops, with a little room around it. */
export function findSound(d: SampleData): { start: number; end: number } {
  const win = Math.max(1, Math.round(d.sampleRate * 0.005)), n = d.channels[0].length;
  const loud: number[] = [];
  let peak = 0;
  for (let i = 0; i < n; i += win) {
    let m = 0;
    for (const c of d.channels) for (let k = i; k < Math.min(n, i + win); k++) m = Math.max(m, Math.abs(c[k]));
    loud.push(m); peak = Math.max(peak, m);
  }
  const floor = Math.max(0.004, peak * 0.06);
  const first = loud.findIndex((v) => v > floor), last = loud.findLastIndex((v) => v > floor);
  if (first < 0) return { start: 0, end: seconds(d) };
  return { start: Math.max(0, first * win / d.sampleRate - 0.01), end: Math.min(seconds(d), (last + 1) * win / d.sampleRate + 0.06) };
}

/** Lowest and highest value per column, for drawing. */
export function peaks(d: SampleData, columns: number): Float32Array {
  const out = new Float32Array(columns * 2), n = d.channels[0].length;
  for (let x = 0; x < columns; x++) {
    const a = Math.floor((x / columns) * n), b = Math.max(a + 1, Math.floor(((x + 1) / columns) * n));
    const step = Math.max(1, Math.floor((b - a) / 400));
    let lo = 0, hi = 0;
    for (const c of d.channels) for (let i = a; i < b && i < n; i += step) { if (c[i] < lo) lo = c[i]; if (c[i] > hi) hi = c[i]; }
    out[x * 2] = lo; out[x * 2 + 1] = hi;
  }
  return out;
}
