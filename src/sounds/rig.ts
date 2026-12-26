/** Plumbing for live melodic voices: tracks sources, owns the release envelope, guarantees everything stops. */
import type { MelodicSynth, Voice } from '../types';
import { cached } from './core';
import { clamp, mtof, noise, rng } from './dsp';

type Src = OscillatorNode | AudioBufferSourceNode;
const waves = new WeakMap<BaseAudioContext, Map<string, PeriodicWave>>();

/** Custom waveform from harmonic amplitudes (index 0 = fundamental), built once per context. */
export function wave(ctx: BaseAudioContext, key: string, harmonics: () => number[]): PeriodicWave {
  let m = waves.get(ctx);
  if (!m) waves.set(ctx, (m = new Map()));
  let w = m.get(key);
  if (!w) {
    const h = harmonics();
    w = ctx.createPeriodicWave(new Float32Array(h.length + 1), new Float32Array([0, ...h]));
    m.set(key, w);
  }
  return w;
}
const curves = new Map<number, Float32Array<ArrayBuffer>>();
const tanhCurve = (k: number): Float32Array<ArrayBuffer> => {
  let c = curves.get(k);
  if (!c) {
    c = new Float32Array(1025);
    for (let i = 0; i < 1025; i++) c[i] = Math.tanh(((i - 512) / 512) * k) / Math.tanh(k);
    curves.set(k, c);
  }
  return c;
};

export class Rig implements Voice {
  endTime?: number;
  readonly out: GainNode;
  /** Runs once when the note is let go; lets a sound change character on release. */
  onRelease?: (t: number) => void;
  private readonly sources: Src[] = [];
  private relAt = Infinity;

  constructor(readonly ctx: BaseAudioContext, dest: AudioNode, readonly t: number, private readonly tau: number, level: number) {
    this.out = ctx.createGain();
    this.out.gain.setValueAtTime(1, t);
    const trim = ctx.createGain();
    trim.gain.value = level;
    this.out.connect(trim).connect(dest);
    this.trim = trim;
  }
  private readonly trim: GainNode;

  private track<T extends Src>(s: T): T {
    if (!this.sources.length) s.onended = () => this.trim.disconnect();
    this.sources.push(s);
    s.start(this.t);
    return s;
  }
  osc(type: OscillatorType | PeriodicWave, f: number, cents = 0): OscillatorNode {
    const o = this.ctx.createOscillator();
    if (typeof type === 'object') o.setPeriodicWave(type);
    else o.type = type;
    o.frequency.setValueAtTime(f, this.t);
    o.detune.setValueAtTime(cents, this.t);
    return this.track(o);
  }
  noise(): AudioBufferSourceNode {
    const s = this.ctx.createBufferSource();
    s.buffer = cached(this.ctx, 'noise', (sr) => [noise(sr, 2, rng('bed'))]);
    s.loop = true;
    return this.track(s);
  }
  buffer(b: AudioBuffer, rate: number): AudioBufferSourceNode {
    const s = this.ctx.createBufferSource();
    s.buffer = b;
    s.playbackRate.setValueAtTime(rate, this.t);
    this.track(s);
    this.live(b.duration / rate);
    return s;
  }
  gain(v: number): GainNode {
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(v, this.t);
    return g;
  }
  filter(type: BiquadFilterType, f: number, q = 0.7, db = 0): BiquadFilterNode {
    const b = this.ctx.createBiquadFilter();
    b.type = type;
    b.frequency.setValueAtTime(this.hz(f), this.t);
    b.Q.setValueAtTime(q, this.t);
    b.gain.setValueAtTime(db, this.t);
    return b;
  }
  shaper(k: number): WaveShaperNode {
    const w = this.ctx.createWaveShaper();
    w.curve = tanhCurve(k);
    return w;
  }
  /** Low-frequency wobble into any params, fading in after a delay. */
  lfo(rate: number, depth: number, targets: AudioParam[], delay = 0, type: OscillatorType = 'sine'): void {
    const g = this.gain(delay ? 0 : depth);
    if (delay) {
      g.gain.setValueAtTime(0, this.t + delay);
      g.gain.linearRampToValueAtTime(depth, this.t + delay + 0.35);
    }
    this.osc(type, rate).connect(g);
    for (const p of targets) g.connect(p);
  }
  hz(f: number): number { return clamp(f, 10, this.ctx.sampleRate * 0.46); }
  /** Straight-line automation: [seconds from note start, value]. */
  lines(p: AudioParam, ...pts: [number, number][]): void {
    pts.forEach(([dt, v], i) => (i ? p.linearRampToValueAtTime(v, this.t + dt) : p.setValueAtTime(v, this.t + dt)));
  }
  /** Leaves the current automation at t and settles towards a value. */
  settle(p: AudioParam, t: number, to: number, tau: number): void {
    if ('cancelAndHoldAtTime' in p) p.cancelAndHoldAtTime(t);
    else (p as AudioParam).cancelScheduledValues(t);
    p.setTargetAtTime(to, t, tau);
  }
  /** Parallel resonances summed into dest. */
  formants(input: AudioNode, dest: AudioNode, bands: [f: number, q: number, g: number][]): BiquadFilterNode[] {
    return bands.map(([f, q, g]) => {
      const b = this.filter('bandpass', f, q);
      input.connect(b).connect(this.gain(g)).connect(dest);
      return b;
    });
  }
  /** The sound dies away by itself after this many seconds. */
  live(seconds: number): void {
    this.endTime = Math.min(this.endTime ?? Infinity, this.t + seconds);
    for (const s of this.sources) s.stop(this.endTime);
  }
  release(t: number): void {
    const at = Math.max(t, this.t + 0.02, this.ctx.currentTime);
    if (at >= this.relAt || at >= (this.endTime ?? Infinity)) return;
    this.out.gain.cancelScheduledValues(at);
    this.out.gain.setValueAtTime(1, at);
    this.out.gain.setTargetAtTime(0, at, this.tau);
    if (this.relAt === Infinity) this.onRelease?.(at);
    this.relAt = at;
    this.finishAt(at + this.tau * 7.5);
  }
  stop(t: number): void {
    const at = Math.max(t, this.ctx.currentTime);
    if (at >= (this.endTime ?? Infinity)) return;
    const v = at > this.relAt ? Math.exp(-(at - this.relAt) / this.tau) : 1;
    this.out.gain.cancelScheduledValues(at);
    this.out.gain.setValueAtTime(v, at);
    this.out.gain.linearRampToValueAtTime(0, at + 0.012);
    this.finishAt(at + 0.015);
  }
  private finishAt(t: number): void {
    this.endTime = Math.min(this.endTime ?? Infinity, t);
    for (const s of this.sources) s.stop(this.endTime);
  }
}

export interface Patch {
  /** Release time constant, seconds. */
  tau: number;
  /** Trims at C2, C4 and C6 so one note at full velocity peaks near 0.3 in every register. */
  level: [number, number, number];
  build: (r: Rig, f: number, v: number, note: number) => void;
}
/** Velocity to loudness: soft hits stay audible, hard hits stand out. */
export const loud = (v: number): number => clamp(v, 0, 1) ** 1.3;

const register = ([lo, mid, hi]: Patch['level'], note: number): number => {
  const x = clamp((note - 36) / 24, 0, 2);
  return x < 1 ? lo + (mid - lo) * x : mid + (hi - mid) * (x - 1);
};
export const patchSynth = (p: Patch): MelodicSynth => ({
  play(ctx, out, { note, velocity, time }) {
    const rig = new Rig(ctx, out, Math.max(time, ctx.currentTime), p.tau, register(p.level, note) * loud(velocity));
    p.build(rig, mtof(note), velocity, note);
    return rig;
  },
});
