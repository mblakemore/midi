/** Little instruments shared by the one-shot families: horns, whistles, lips, crowds, chip pulses. */
import { chipEnv } from './drums';
import {
  ad, amp, clamp, curve, drive, ease, filt, glottis, layer, mix, modal, noise, osc, peakEq, pick, place, pluck, rng, silence, stereo, tract, varispeed, wander,
  type Ctl, type Mode, type Rand, type Sig, type Stereo, type Vowel,
} from './dsp';

/** Lip-driven brass: the louder it is blown, the brighter it gets. */
export function horn(sr: number, dur: number, f: Ctl, a: (t: number) => number, bright = 3500, detune = 0.004): Sig {
  const fn = typeof f === 'number' ? () => f : f;
  const y = layer(sr, dur, [osc(sr, dur, f, { wave: 'saw' }), 0.5], [osc(sr, dur, (t) => fn(t) * (1 + detune), { wave: 'saw', phase: 0.3 }), 0.5]);
  const lp = filt(filt(y, sr, 'lp', (t) => 250 + fn(t) + bright * a(t) ** 1.6, 1), sr, 'lp', (t) => 900 + bright * 1.4 * a(t));
  return amp(peakEq(lp, sr, 1300, 1, 0.8), sr, a);
}
/** Pipe with breath: slide whistles, cuckoos, steam. */
export function pipe(sr: number, dur: number, f: Ctl, a: (t: number) => number, breath = 0.25, seed = 'pipe', second = 0.12): Sig {
  const fn = typeof f === 'number' ? () => f : f;
  return layer(sr, dur,
    [osc(sr, dur, f, { amp: a })], [osc(sr, dur, (t) => fn(t) * 2, { amp: a }), second], [osc(sr, dur, (t) => fn(t) * 3, { amp: a }), second * 0.6],
    [filt(noise(sr, dur, rng(seed), a), sr, 'bp', f, 4), breath * 2]);
}
export const bell = (sr: number, dur: number, f: number, t60: number, ratios: [number, number, number][] = [[1, 1, 1], [2.76, 0.5, 0.45], [5.4, 0.3, 0.2]]): Sig =>
  modal(sr, dur, ratios.map(([m, a, t]): Mode => [f * m, a, t60 * t]));

export interface FlapOpts { f: Ctl; amp: Ctl; seed: string; wet?: number; res?: number; jitter?: number; bright?: number }
/** Two bits of skin and some air pressure. The comedic core of farts and raspberries. */
export function flap(sr: number, dur: number, o: FlapOpts): Sig {
  const r = rng(o.seed);
  const w = wander(r, 11);
  const fn = typeof o.f === 'number' ? () => o.f as number : o.f;
  const src = glottis(sr, dur, (t) => fn(t) * (1 + 0.13 * w(t)), r, { amp: o.amp, oq: 0.32, jitter: o.jitter ?? 0.09, shimmer: 0.45, rough: (t) => clamp(w(t * 0.6 + 9) * 0.6, 0, 0.5), breath: o.wet ?? 0.15 });
  const k = o.res ?? 1;
  const wob = wander(r, 6);
  const body = layer(sr, dur,
    [filt(src, sr, 'bp', (t) => 270 * k * (1 + 0.25 * wob(t)), 2.2), 1.3],
    [filt(src, sr, 'bp', (t) => 680 * k * (1 + 0.3 * wob(t + 5)), 3), 1.1],
    [filt(src, sr, 'bp', (t) => 1500 * k * (1 + 0.25 * wob(t + 11)), 2.5), 0.7],
    [filt(src, sr, 'hp', 2400), 0.12 + (o.bright ?? 0.2)]);
  return drive(body, 2.4);
}

/** Talks: pitch, mouth path, loudness, creature size. */
export interface SayOpts { f: Ctl; path: [number, Vowel][]; amp: Ctl; size?: Ctl; seed: string; breath?: Ctl; rough?: Ctl; oq?: number; jitter?: number; tight?: number }
export function say(sr: number, dur: number, o: SayOpts): Sig {
  const y = tract(glottis(sr, dur, o.f, rng(o.seed), { breath: o.breath ?? 0.04, rough: o.rough ?? 0, oq: o.oq ?? 0.55, jitter: o.jitter ?? 0.012 }), sr, o.path, o.size ?? 1, o.tight ?? 1);
  // Closed vowels are naturally far quieter than open ones; even that out so the written loudness is what you hear.
  const k = 1 - Math.exp(-1 / (0.012 * sr));
  const env = new Float32Array(y.length);
  let e = 0, top = 1e-9;
  for (let i = 0; i < y.length; i++) { e += k * (y[i] * y[i] - e); env[i] = e; top = Math.max(top, e); }
  const want = curve(o.amp, sr, y.length);
  let peak = 1e-9;
  for (let i = 0; i < y.length; i++) { y[i] *= want[i] / (env[Math.min(y.length - 1, i + Math.round(0.006 * sr))] / top + 0.004) ** 0.4; peak = Math.max(peak, Math.abs(y[i])); }
  return y.map((v) => v / peak);
}

/** Turns a few distinct voices (made at half the sample rate, to save time) into a room full of people by re-pitching and scattering them. */
export function crowd(sr: number, dur: number, voices: Sig[], copies: number, r: Rand, spread: number): Stereo {
  const bed = stereo(sr, dur);
  for (const v of voices) {
    for (let c = 0; c < copies; c++) {
      const at = c === 0 && v === voices[0] ? 0 : r() * spread;
      const near = pick(r, 0.35, 1);
      const x = varispeed(v, sr, Math.min(dur - at, (v.length * 2) / sr / 0.85), pick(r, 0.43, 0.59));
      place(bed, near < 0.6 ? filt(x, sr, 'lp', 2600) : x, sr, at, pick(r, -0.95, 0.95), near);
    }
  }
  return bed;
}
export function echo(x: Sig, sr: number, dur: number, time: number, fb: number, n = 5, cut = 2500): Sig {
  const y = silence(sr, dur);
  let tap = x;
  for (let i = 0; i <= n; i++) {
    mix(y, tap, sr, i * time, fb ** i);
    if (i < n) tap = filt(tap, sr, 'lp', cut, 0.6);
  }
  return y;
}
/** A run of notes: [time, midi or Hz, length]. */
export function melody(sr: number, dur: number, notes: [at: number, f: number, len: number][], play: (len: number, f: number, i: number) => Sig): Sig {
  const y = silence(sr, dur);
  notes.forEach(([at, f, len], i) => mix(y, play(len, f, i), sr, at));
  return y;
}
/** Console pulse channel; pitch moves in 60 Hz frames like the real thing. */
export const pulse = (sr: number, dur: number, f: (t: number) => number, a: (t: number) => number = chipEnv(dur * 0.97), pw = 0.25): Sig =>
  osc(sr, dur, (t) => f(Math.floor(t * 60 + 1e-6) / 60), { wave: 'square', pw, amp: a });

/** Bubble: a sine whose pitch rises as the air pocket shrinks. */
export const bubble = (sr: number, f: number, rise: number, tau: number): Sig =>
  osc(sr, tau * 6, (t) => f * (1 + rise * (t / (tau * 6))), { amp: ad(0.0015, tau) });
export const debris = (sr: number, dur: number, seed: string, count: number, lo: number, hi: number, t60: number, power = 1.6, late = 0): Sig => {
  const r = rng(seed);
  const y = silence(sr, dur);
  for (let i = 0; i < count; i++) {
    const at = late + r() ** power * (dur - late - 0.05);
    const f = lo * (hi / lo) ** r();
    mix(y, modal(sr, Math.min(t60 * 1.3, dur - at), [[f, 0.6, t60 * pick(r, 0.4, 1)], [f * 1.57, 0.4, t60 * 0.5], [f * 2.41, 0.25, t60 * 0.3]]), sr, at, pick(r, 0.15, 1) * (1 - 0.6 * (at / dur)));
  }
  return y;
};
export const pizz = (sr: number, dur: number, f: number, seed = 'pizz'): Sig => {
  const s = pluck(sr, dur, f, rng(seed + f), { t60: dur * 0.9, damp: 0.46, bright: 0.5, pos: 0.3 });
  return layer(sr, dur, [s], [filt(s, sr, 'bp', 290, 2.5), 0.9]);
};
/** Section of bowed strings with a shared envelope. */
export function bowed(sr: number, dur: number, f: number, a: Ctl, trem = 0, bright = 2600): Sig {
  const r = rng('bow' + f);
  const w = wander(r, 5);
  const y = silence(sr, dur);
  for (const c of [-0.005, 0.001, 0.006]) mix(y, osc(sr, dur, (t) => f * (1 + c + 0.004 * w(t + c * 900)), { wave: 'saw', phase: r() }), 1, 0, 0.33);
  const shaky = trem ? amp(y, sr, (t) => 0.55 + 0.45 * Math.sin(2 * Math.PI * trem * t + w(t) * 2)) : y;
  return amp(peakEq(filt(shaky, sr, 'lp', bright, 0.7), sr, 520, 1.2, 0.7), sr, a);
}
export const fades = (dur: number, a: number, b = a) => ease([0, 0], [a, 1], [dur - b, 1], [dur, 0]);
