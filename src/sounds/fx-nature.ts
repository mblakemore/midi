/** Animals, bells and whistles, real-world objects and ambience. */
import type { Shots } from './core';
import { head, hiss, kick, knock, pots, snare } from './drums';
import {
  ad, ahr, amp, clamp, drive, ease, filt, inRoom, layer, mix, modal, mtof, noise, osc, peakEq, pick, place, rng, silence, stereo, wander, xline,
  type Mode, type Rand, type Sig, type Stereo,
} from './dsp';
import { bell, bubble, debris, fades, pipe, say } from './fx-parts';

const TAU = Math.PI * 2;

export const animals: Shots = {
  quack: { dur: 0.42, draw: (sr, d) => {
    const y = say(sr, d, { seed: 'quack', f: ease([0, 250], [0.05, 340], [0.2, 290], [0.36, 205]), path: [[0, 'e'], [0.06, 'ae'], [0.26, 'ae'], [0.36, 'uh']],
      amp: ease([0, 0], [0.018, 1], [0.2, 0.85], [0.31, 0.25], [0.37, 0]), size: ease([0, 1.25], [0.08, 1.5], [0.36, 1.35]), oq: 0.28, rough: 0.35, jitter: 0.03, breath: 0.12, tight: 1.5 });
    return drive(layer(sr, d, [peakEq(filt(y, sr, 'hp', 450), sr, 1250, 3, 1.6)], [hiss(sr, 0.03, 1900, 2, ad(0.001, 0.006), 'qk'), 0.2]), 2);
  } },
  meow: { dur: 1.05, draw: (sr, d) => say(sr, d, { seed: 'meow',
    f: (t) => ease([0, 430], [0.18, 690], [0.45, 640], [0.8, 470], [1.05, 360])(t) * (1 + 0.012 * Math.sin(TAU * 7 * t)),
    path: [[0, 'm'], [0.12, 'i'], [0.32, 'ae'], [0.55, 'a'], [0.85, 'o'], [1.05, 'u']], amp: ease([0, 0], [0.07, 0.45], [0.3, 1], [0.6, 0.85], [1.03, 0]),
    size: 1.55, oq: 0.5, breath: 0.07, rough: 0.12, jitter: 0.012 }) },
  woof: { dur: 0.42, draw: (sr, d) => {
    const v = say(sr, d, { seed: 'woof', f: ease([0, 140], [0.05, 265], [0.13, 215], [0.3, 105]), path: [[0, 'u'], [0.05, 'a'], [0.14, 'aw'], [0.3, 'u']], amp: ease([0, 0], [0.012, 1], [0.12, 0.85], [0.27, 0]), rough: 0.45, jitter: 0.07, breath: 0.28, oq: 0.42, size: 0.92 });
    return drive(layer(sr, d, [v], [hiss(sr, 0.14, 1300, 0.9, ease([0, 0], [0.02, 1], [0.14, 0]), 'wf'), 0.2], [osc(sr, 0.2, ease([0, 120], [0.05, 190], [0.2, 85]), { amp: ad(0.008, 0.05) }), 0.35], [hiss(sr, 0.12, 900, 0.8, ease([0, 0], [0.03, 0.5], [0.12, 0]), 'ff'), 0.22, 0.26]), 1.8);
  } },
  moo: { dur: 2.1, tail: 0.1, draw: (sr, d) => {
    const w = wander(rng('moo'), 6);
    const y = say(sr, d, { seed: 'moo', f: (t) => ease([0, 98], [0.35, 142], [1.2, 150], [1.7, 128], [2.1, 88])(t) * (1 + 0.02 * w(t)), path: [[0, 'm'], [0.35, 'm'], [0.7, 'u'], [1.3, 'aw'], [1.8, 'u'], [2.1, 'm']],
      amp: ease([0, 0], [0.15, 0.6], [0.8, 1], [1.6, 0.85], [2.08, 0]), rough: (t) => 0.12 + 0.3 * clamp(t - 1.3, 0, 1), jitter: 0.02, breath: 0.06, oq: 0.45, size: 0.72 });
    return peakEq(y, sr, 240, 2, 0.7);
  } },
  oink: { dur: 0.72, draw: (sr, d) => {
    const w = wander(rng('oink'), 22);
    const snort = (len: number, f0: number, f1: number, seed: string): Sig => {
      let p = 0, last = 0;
      const src = noise(sr, len, rng(seed), (t) => { p += (t - last) * (f0 + (f1 - f0) * (t / len)) * (1 + 0.25 * w(t)); last = t; const q = p - Math.floor(p); return 0.1 + Math.exp(-q * 5.5); });
      return layer(sr, len, [filt(src, sr, 'bp', 480, 2.5), 2], [filt(src, sr, 'bp', (t) => 1250 + 500 * t / len, 3.5), 1.8], [filt(src, sr, 'bp', 2700, 3), 0.7]);
    };
    const squeal = say(sr, 0.3, { seed: 'sql', f: ease([0, 240], [0.1, 420], [0.3, 300]), path: [[0, 'o'], [0.1, 'i'], [0.3, 'i']], amp: ahr(0.03, 0.12, 0.13), rough: 0.5, jitter: 0.05, breath: 0.2, size: 1.2, tight: 1.3 });
    return drive(layer(sr, d, [amp(snort(0.24, 34, 62, 'o1'), sr, ahr(0.015, 0.14, 0.08)), 1], [squeal, 0.55, 0.1], [amp(snort(0.34, 58, 36, 'o2'), sr, ahr(0.02, 0.19, 0.12)), 1.1, 0.36]), 1.8);
  } },
  frog: { dur: 0.6, draw: (sr, d) => {
    const croak = (len: number, rate: [number, number], f: [number, number], a: (t: number) => number): Sig => {
      let ph = 0, last = 0;
      const gate = (t: number): number => { ph += (t - last) * (rate[0] + (rate[1] - rate[0]) * (t / len)); last = t; return Math.exp(-(ph - Math.floor(ph)) * 4.2); };
      const c = (t: number): number => f[0] + (f[1] - f[0]) * (t / len);
      const s = layer(sr, len, [osc(sr, len, c, { wave: 'saw' }), 0.6], [osc(sr, len, (t) => c(t) * 2.6), 0.5]);
      return amp(amp(peakEq(filt(s, sr, 'lp', 3600), sr, 1650, 3, 1.6), sr, gate), sr, a);
    };
    return layer(sr, d, [croak(0.19, [68, 58], [430, 520], ahr(0.012, 0.12, 0.05)), 0.8], [croak(0.3, [52, 88], [480, 860], ease([0, 0], [0.05, 0.8], [0.22, 1], [0.3, 0])), 1, 0.24]);
  } },
  chick: { dur: 0.85, draw: (sr, d) => {
    const cheep = (f: number): Sig => { const c = ease([0, f * 0.92], [0.022, f * 1.36], [0.075, f * 0.8]); const a = ahr(0.008, 0.035, 0.035); return layer(sr, 0.09, [osc(sr, 0.09, c, { amp: a })], [osc(sr, 0.09, (t) => c(t) * 2, { amp: a }), 0.18], [osc(sr, 0.09, (t) => c(t) * 1.01 + 60 * Math.sin(TAU * 130 * t), { amp: a }), 0.3]); };
    return layer(sr, d, [cheep(3600), 0.9, 0], [cheep(3750), 1, 0.21], [cheep(3500), 0.7, 0.36], [cheep(3900), 0.95, 0.62]);
  } },
  rooster: { dur: 2.5, tail: 0.1, draw: (sr, d) => {
    // "Cock-a-doodle-DOOOO", cracking on the way up and running out of air at the end.
    const f = ease([0, 420], [0.1, 560], [0.22, 500], [0.3, 640], [0.42, 600], [0.5, 520], [0.6, 690], [0.74, 640], [0.88, 780], [1.1, 930], [1.55, 880], [2, 660], [2.45, 430]);
    const a = ease([0, 0], [0.03, 0.8], [0.18, 0.75], [0.23, 0.05], [0.27, 0.7], [0.38, 0.6], [0.43, 0.05], [0.48, 0.8], [0.72, 0.75], [0.77, 0.08], [0.86, 1], [1.6, 0.95], [2.1, 0.5], [2.45, 0]);
    const w = wander(rng('roo'), 30);
    return drive(say(sr, d, { seed: 'rooster', f: (t) => f(t) * (1 + (0.012 + 0.03 * clamp(t - 1.6, 0, 1)) * w(t)), path: [[0, 'a'], [0.2, 'o'], [0.3, 'uh'], [0.5, 'u'], [0.65, 'o'], [0.9, 'u'], [1.15, 'ae'], [1.7, 'a'], [2.45, 'o']], amp: a, rough: (t) => 0.25 + 0.35 * clamp(t - 1.5, 0, 1), breath: 0.1, oq: 0.33, size: 1.45, jitter: 0.02, tight: 1.3 }), 1.8);
  } },
  owl: { dur: 2.6, tail: 0.2, draw: (sr, d) => {
    const hoot = (len: number, f: number): Sig => pipe(sr, len, (t) => f * (0.9 + 0.1 * Math.sin((Math.PI * clamp(t / len, 0, 1)) ** 0.8)) * (1 + 0.006 * Math.sin(TAU * 6 * t)), ahr(0.06, Math.max(0.02, len - 0.2), 0.13), 0.14, 'owl' + len, 0.09);
    return inRoom(layer(sr, d, [hoot(0.42, 372), 0.9, 0], [hoot(0.19, 385), 0.7, 0.66], [hoot(0.19, 385), 0.75, 0.88], [hoot(0.85, 372), 1, 1.22]), sr, d, 0.35, 1.1, 0.5);
  } },
  elephant: { dur: 1.9, tail: 0.15, draw: (sr, d) => {
    const w = wander(rng('ele'), 34);
    const f = ease([0, 260], [0.12, 430], [0.35, 640], [0.8, 720], [1.2, 610], [1.6, 480], [1.9, 300]);
    const a = ease([0, 0], [0.04, 0.8], [0.4, 1], [1.2, 0.9], [1.6, 0.6], [1.88, 0]);
    const src = layer(sr, d, [osc(sr, d, (t) => f(t) * (1 + 0.035 * w(t)), { wave: 'saw' }), 0.7], [osc(sr, d, (t) => f(t) * 0.5 * (1 + 0.05 * w(t + 4)), { wave: 'saw' }), 0.22], [noise(sr, d, rng('trunk')), 0.35]);
    const y = layer(sr, d, [filt(src, sr, 'bp', (t) => 900 + f(t), 1.6), 1.5], [filt(src, sr, 'bp', 2600, 2), 1.1], [filt(src, sr, 'bp', 420, 1.5), 0.6]);
    return inRoom(drive(amp(amp(y, sr, (t) => 0.7 + 0.3 * w(t * 1.3 + 7)), sr, a), 2.6), sr, d, 0.25, 0.6);
  } },
  bee: { dur: 2.4, tail: 0.2, draw: (sr, d) => {
    const w = wander(rng('bee'), 5);
    const near = (t: number): number => 1 / (1 + ((t - 1.15) * 2.6) ** 2);
    const f = (t: number): number => (222 - 26 * Math.tanh((t - 1.15) * 3)) * (1 + 0.05 * w(t));
    const s = layer(sr, d, [osc(sr, d, f, { wave: 'saw' }), 0.6], [osc(sr, d, (t) => f(t) * 1.013, { wave: 'saw' }), 0.5]);
    const y = amp(layer(sr, d, [filt(s, sr, 'bp', 780, 1.2), 1], [filt(s, sr, 'bp', 2700, 1.5), 0.8], [filt(s, sr, 'lp', 400), 0.5]), sr, (t) => near(t) * (0.8 + 0.2 * w(t * 5)) * fades(d, 0.15, 0.3)(t));
    const pan = (t: number): number => ((Math.tanh((t - 1.15) * 2.2) + 1) * Math.PI) / 4;
    return [amp(y, sr, (t) => Math.cos(pan(t)) + 0.12), amp(y, sr, (t) => Math.sin(pan(t)) + 0.12)];
  } },
  wolf: { dur: 4, tail: 0.6, draw: (sr, d) => {
    const f = ease([0, 215], [0.35, 330], [0.7, 505], [1.1, 540], [2, 525], [2.6, 450], [3.4, 260]);
    const y = say(sr, 3.4, { seed: 'wolf', f: (t) => f(t) * (1 + 0.009 * Math.sin(TAU * 5.2 * t) * clamp(t - 0.8, 0, 1)), path: [[0, 'u'], [0.5, 'aw'], [1, 'o'], [2.4, 'u'], [3.4, 'u']], amp: ease([0, 0], [0.3, 0.5], [0.9, 1], [2.2, 0.85], [3.35, 0]), breath: 0.07, oq: 0.75, size: 0.95, jitter: 0.005 });
    return inRoom(y, sr, d, 0.75, 2.2, 0.4, 1.4);
  } },
};

/* ---------- bells and whistles ---------- */
const steam = (sr: number, len: number, a: (t: number) => number, bend: (t: number) => number): Sig => layer(sr, len,
  ...[311, 370, 415, 494, 622].map((f, i): [Sig, number] => [pipe(sr, len, (t) => f * bend(t), a, 0.55, 'st' + i, 0.3), 0.3]),
  [filt(noise(sr, len, rng('steam'), a), sr, 'hp', 2500), 0.16]);
export const bells: Shots = {
  'bike-bell': { dur: 1.7, tail: 0.2, draw: (sr, d) => {
    const modes: Mode[] = [[2090, 0.8, 0.8], [2118, 0.7, 0.8], [4460, 0.6, 0.5], [4490, 0.4, 0.45], [7350, 0.35, 0.25], [10300, 0.15, 0.12]];
    const y = silence(sr, d);
    for (const start of [0, 0.42]) for (let i = 0; i < 6; i++) mix(y, knock(sr, 0.9, modes, 0.8, 'bk' + i), sr, start + i * 0.042, i % 2 ? 0.6 : 0.9);
    return y;
  } },
  'train-whistle': { dur: 3.2, tail: 0.4, draw: (sr, d) => {
    const bend = (len: number) => ease([0, 0.88], [0.12, 1], [len - 0.3, 1], [len, 0.9]);
    return inRoom(layer(sr, d, [steam(sr, 0.7, ahr(0.07, 0.42, 0.2), bend(0.7)), 0.85, 0], [steam(sr, 1.7, ahr(0.09, 1.15, 0.45), bend(1.7)), 1, 0.85]), sr, d, 0.55, 1.6);
  } },
  referee: { dur: 0.95, draw: (sr, d) => {
    // The pea rattling round the chamber chops both pitch and level.
    const pea = (t: number): number => Math.sin(TAU * (34 * t + 0.4 * Math.sin(TAU * 5 * t)));
    const a = ease([0, 0], [0.012, 1], [0.78, 1], [0.9, 0]);
    const body2 = (f: number): Sig => osc(sr, d, (t) => f * (1 + 0.028 * pea(t)), { amp: (t) => a(t) * (0.62 + 0.38 * pea(t)) });
    return layer(sr, d, [body2(2790), 0.7], [body2(3060), 0.6], [body2(5710), 0.14], [filt(noise(sr, d, rng('ref'), (t) => a(t) * (0.6 + 0.4 * pea(t))), sr, 'bp', 3000, 2.5), 0.7]);
  } },
  'church-bell': { dur: 5.5, tail: 1.2, draw: (sr, d) => {
    const f = 233;
    return layer(sr, d, [modal(sr, d, [[f * 0.5, 0.45, 16], [f * 1, 0.7, 10], [f * 1.003, 0.35, 9], [f * 1.19, 0.75, 9], [f * 1.194, 0.3, 8], [f * 1.5, 0.3, 5], [f * 2, 1, 6.5], [f * 2.006, 0.4, 6], [f * 2.52, 0.4, 1.6], [f * 2.67, 0.3, 1.4], [f * 3.01, 0.45, 1.5], [f * 4.17, 0.4, 1], [f * 5.43, 0.3, 0.6], [f * 6.8, 0.2, 0.4], [f * 8.2, 0.14, 0.25]])],
      [hiss(sr, 0.06, 1700, 0.8, ad(0.0008, 0.01), 'clapper'), 1.6]);
  } },
  doorbell: { dur: 2.8, tail: 0.5, draw: (sr, d) => {
    const chime = (f: number, len: number): Sig => layer(sr, len, [modal(sr, len, [[f, 1, 3.4], [f * 2.756, 0.35, 1.3], [f * 5.4, 0.16, 0.4], [f * 1.002, 0.3, 3]])], [knock(sr, 0.05, [[1850, 0.4, 0.02]], 0.5, 'plunger'), 0.5]);
    return layer(sr, d, [chime(mtof(76), d), 0.9, 0], [chime(mtof(72), d - 0.62), 1, 0.62]);
  } },
  'sleigh-bells': { dur: 1.7, tail: 0.2, draw: (sr, d) => {
    const r = rng('sleigh');
    const bed = stereo(sr, d);
    for (let s = 0; s < 4; s++) for (let i = 0; i < 16; i++) {
      const f = pick(r, 3900, 7800);
      place(bed, modal(sr, 0.3, [[f, 0.6, 0.22], [f * 1.42, 0.4, 0.14], [f * 1.93, 0.25, 0.08]]), sr, s * 0.36 + (s % 2 ? 0 : 0.005) + 0.055 * r() ** 1.5, pick(r, -0.8, 0.8), pick(r, 0.2, 0.7) * (s % 2 ? 0.65 : 1));
    }
    return bed;
  } },
  gong: { dur: 6.5, tail: 1.5, draw: (sr, d) => {
    const r = rng('gong');
    // The shimmer blooms after the hit as energy spreads into the high modes.
    const modes = Array.from({ length: 46 }, (_, i): Mode => { const f = 68 * 1.092 ** i * pick(r, 0.97, 1.03); return [f, (i < 5 ? 1 : 0.55) * pick(r, 0.4, 1), 15 / (1 + f / 900), i < 5 ? 0.004 : clamp(0.05 + f / 5200, 0, 0.7)]; });
    return layer(sr, d, [modal(sr, d, modes, r)], [osc(sr, 1.5, (t) => 68 * (1 + 0.12 * Math.exp(-t / 0.08)), { amp: ad(0.004, 0.4) }), 2], [filt(noise(sr, 0.2, r, ad(0.002, 0.03)), sr, 'lp', 500), 2]);
  } },
  'service-bell': { dur: 2.2, tail: 0.4, draw: (sr, d) => layer(sr, d, [modal(sr, d, [[2637, 1, 3], [2644, 0.5, 2.8], [5420, 0.4, 1.3], [8130, 0.25, 0.4], [11900, 0.1, 0.2]]), 1, 0.012], [knock(sr, 0.05, [[1400, 0.6, 0.015], [3100, 0.5, 0.01]], 0.8, 'plunge'), 0.7]) },
  'wind-chimes': { dur: 4.6, tail: 0.8, draw: (sr, d) => {
    const r = rng('chimes');
    const bed = stereo(sr, d);
    const tubes = [79, 81, 84, 86, 88, 91, 93];
    let t = 0;
    for (let i = 0; t < 3.1; i++) {
      const k = Math.floor(r() * tubes.length);
      place(bed, bell(sr, Math.min(2.6, d - t), mtof(tubes[k]), 2.2, [[1, 1, 1], [2.76, 0.5, 0.5], [5.4, 0.22, 0.22]]), sr, t, (k / 6) * 1.5 - 0.75, pick(r, 0.25, 0.9));
      t += pick(r, 0.05, 0.34) * (i % 5 === 4 ? 1.6 : 1);
    }
    return bed;
  } },
  triangle: { dur: 3.2, tail: 0.7, draw: (sr, d) => layer(sr, d, [modal(sr, d, [[1310, 0.25, 3], [3380, 0.6, 6], [3391, 0.4, 5.6], [4720, 0.7, 5.5], [6140, 0.75, 4.6], [6163, 0.45, 4.4], [7880, 0.6, 3.4], [9920, 0.45, 2.2], [12300, 0.3, 1.3]])], [hiss(sr, 0.02, 9000, 1, ad(0.0003, 0.002), 'beater'), 0.6]) },
  'alarm-clock': { dur: 2.3, tail: 0.3, draw: (sr, d) => {
    const y = silence(sr, d);
    const r = rng('alarm');
    const cups: Mode[][] = [[[2350, 0.8, 0.35], [3890, 0.6, 0.25], [6420, 0.4, 0.15]], [[2620, 0.8, 0.35], [4310, 0.6, 0.25], [7010, 0.4, 0.15]]];
    for (let i = 0; i < 46; i++) mix(y, knock(sr, 0.4, cups[i % 2], 0.6, 'ac' + (i % 3)), sr, i * 0.0375 + r() * 0.003, pick(r, 0.7, 1));
    return mix(y, debris(sr, 1.75, 'acr', 60, 700, 2300, 0.02, 1), 1, 0, 0.35);
  } },
};

/* ---------- real world ---------- */
const doubleBell = (sr: number, len: number, rings: number): Sig => {
  const y = silence(sr, len);
  for (let i = 0; i < rings; i++) mix(y, modal(sr, Math.min(0.7, len - i * 0.05), i % 2 ? [[1405, 0.8, 0.55], [3510, 0.45, 0.3], [6100, 0.2, 0.15]] : [[1180, 0.8, 0.55], [2960, 0.45, 0.3], [5200, 0.2, 0.15]]), sr, i * 0.05, i === 0 ? 1 : 0.7);
  return y;
};
const water = (sr: number, dur: number, seed: string, rate: number, lo: number, hi: number, a: (t: number) => number): Sig => {
  const r: Rand = rng(seed);
  const y = silence(sr, dur);
  for (let t = 0; t < dur - 0.12; t += -Math.log(1 - r() * 0.999) / rate) mix(y, bubble(sr, lo * (hi / lo) ** r(), pick(r, 0.2, 1.5), pick(r, 0.004, 0.016)), sr, t, pick(r, 0.1, 0.8) * a(t));
  return y;
};
export const world: Shots = {
  explosion: { dur: 3.6, tail: 0.8, draw: (sr, d) => {
    const r = rng('boom');
    const roar = noise(sr, d, r, (t) => ad(0.002, 0.85)(t) + 0.5 * ad(0.001, 0.07)(t), 'pink');
    return layer(sr, d, [drive(filt(roar, sr, 'lp', xline([0, 9000], [0.25, 1300], [2.5, 160]), 0.8)  , 3), 1],
      [drive(kick(sr, 1.6, { f: 31, top: 150, sweep: 0.05, tau: 0.4, click: 1 }), 2), 0.8], [filt(noise(sr, d, r, ad(0.15, 1), 'brown'), sr, 'lp', 220), 1.2], [debris(sr, 2.6, 'rubble', 60, 250, 2200, 0.03, 1.3, 0.3), 0.3]);
  } },
  glass: { dur: 1.9, tail: 0.3, draw: (sr, d) => layer(sr, d,
    [filt(noise(sr, 0.4, rng('gl'), (t) => ad(0.0005, 0.03)(t) + 0.3 * ad(0.02, 0.07)(t)), sr, 'hp', 2800), 1.4], [knock(sr, 0.2, [[740, 0.8, 0.05], [1330, 0.6, 0.04]], 1, 'pane'), 0.8],
    [debris(sr, d, 'shards', 90, 2300, 11500, 0.22, 2.2), 0.9], [debris(sr, d, 'tinkle', 16, 3200, 8000, 0.4, 0.9, 0.35), 0.5]) },
  'car-horn': { dur: 1.15, draw: (sr, d) => {
    const honk = (len: number): Sig => {
      const a = ease([0, 0], [0.012, 1], [len - 0.05, 0.95], [len, 0]);
      const s = layer(sr, len, ...[349, 440].flatMap((f): [Sig, number][] => [[osc(sr, len, (t) => f * (1 - 0.02 * Math.exp(-t / 0.015)), { wave: 'square', pw: 0.3, amp: a }), 0.5]]));
      return drive(layer(sr, len, [filt(s, sr, 'bp', 1150, 1), 1], [filt(s, sr, 'bp', 2500, 1.5), 0.8], [filt(s, sr, 'lp', 600), 0.35]), 1.7);
    };
    return layer(sr, d, [honk(0.17), 0.9, 0], [honk(0.72), 1, 0.29]);
  } },
  thunder: { dur: 5.5, tail: 1.2, draw: (sr, d) => {
    const r = rng('thunder');
    const peaks = [[0.04, 1, 0.1], [0.3, 0.6, 0.2], [0.75, 0.9, 0.35], [1.6, 0.6, 0.5], [2.5, 0.45, 0.6], [3.5, 0.25, 0.7]];
    const roll = (t: number): number => peaks.reduce((s, [at, g, w]) => s + g * (t < at ? Math.exp(-(((t - at) / (w * 0.3)) ** 2)) : Math.exp(-(t - at) / w)), 0);
    const crack = silence(sr, 0.7);
    for (let i = 0; i < 22; i++) mix(crack, noise(sr, 0.05, r, ad(0.0005, 0.007)), sr, 0.32 * r() ** 1.5, pick(r, 0.2, 1));
    const grit = wander(r, 23);
    const bed = (color: 'brown' | 'pink', cut: number): Sig => filt(noise(sr, d, r, (t) => roll(t) * (0.65 + 0.35 * grit(t)), color), sr, 'lp', xline([0, cut], [1.2, cut * 0.4], [5, cut * 0.18]));
    const wide: Stereo = [bed('brown', 900), bed('brown', 900)];
    const mid = layer(sr, d, [filt(crack, sr, 'hp', 700), 0.9], [bed('pink', 2200), 0.8]);
    return wide.map((c) => drive(layer(sr, d, [c, 1.5], [mid]), 1.4)) as Stereo;
  } },
  'door-creak': { dur: 2.6, tail: 0.1, draw: (sr, d) => {
    // Stick-slip friction: a pulse train that speeds up into a groan, ringing through the wood.
    const w = wander(rng('creak'), 7);
    const f = (t: number): number => ease([0, 26], [0.5, 70], [0.95, 190], [1.25, 120], [1.7, 290], [2.05, 380], [2.4, 90], [2.6, 40])(t) * (1 + 0.16 * w(t));
    const src = osc(sr, d, f, { wave: 'saw' }).map((v) => (v > 0.7 ? (v - 0.7) * 3.3 : 0));
    const a = ease([0, 0], [0.05, 0.7], [1, 1], [1.3, 0.6], [1.9, 1], [2.55, 0]);
    const y = layer(sr, d, [filt(src, sr, 'bp', (t) => 640 + 1.1 * f(t), 7), 1.6], [filt(src, sr, 'bp', (t) => 1370 + f(t), 8), 1.4], [filt(src, sr, 'bp', 2650, 7), 1], [filt(src, sr, 'bp', 340, 4), 0.8]);
    return inRoom(amp(y, sr, a), sr, d, 0.35, 0.9);
  } },
  camera: { dur: 0.42, draw: (sr, d) => layer(sr, d, [knock(sr, 0.05, pots(rng('sh1'), 1900, 6, 0.018), 1.5, 'c1'), 0.9, 0], [knock(sr, 0.05, pots(rng('sh2'), 2700, 6, 0.014), 1.2, 'c2'), 0.6, 0.022],
    [amp(hiss(sr, 0.13, 3300, 1.2, ahr(0.01, 0.08, 0.04), 'mirror'), sr, (t) => 0.5 + 0.5 * Math.sin(TAU * 95 * t)), 0.35, 0.03], [knock(sr, 0.06, pots(rng('sh3'), 1250, 7, 0.024), 1.7, 'c3'), 1, 0.15], [knock(sr, 0.05, pots(rng('sh4'), 3300, 5, 0.012), 0.9, 'c4'), 0.4, 0.172]) },
  typewriter: { dur: 2.4, tail: 0.3, draw: (sr, d) => {
    const y = silence(sr, d);
    [0, 0.13, 0.22, 0.38, 0.47, 0.6, 0.69, 0.84].forEach((t, i) => {
      mix(y, knock(sr, 0.07, pots(rng('key' + i), 1050 + 90 * (i % 3), 7, 0.03), 1.6, 'k' + i), sr, t, 0.75 + 0.25 * ((i * 7) % 3) / 2);
      mix(y, knock(sr, 0.04, pots(rng('up' + i), 2600, 4, 0.012), 0.7, 'u' + i), sr, t + 0.05, 0.3);
    });
    mix(y, bell(sr, 1.2, 2350, 1, [[1, 1, 1], [2.4, 0.35, 0.5], [4.1, 0.15, 0.2]]), sr, 1, 0.55);
    for (let i = 0; i < 22; i++) mix(y, knock(sr, 0.02, [[2300 + i * 45, 0.7, 0.01]], 0.7, 'zipr'), sr, 1.4 + i * 0.021, 0.35);
    return mix(y, knock(sr, 0.15, [[330, 1, 0.07], [810, 0.7, 0.05], [1700, 0.4, 0.03]], 1.5, 'stopper'), sr, 1.88);
  } },
  cash: { dur: 1.7, tail: 0.3, draw: (sr, d) => layer(sr, d, [knock(sr, 0.1, pots(rng('lever'), 900, 8, 0.04), 1.6, 'ka'), 0.9, 0], [knock(sr, 0.08, pots(rng('lever2'), 1500, 6, 0.03), 1.2, 'ka2'), 0.6, 0.07],
    [bell(sr, 1.4, 2093, 1.1, [[1, 1, 1], [1.005, 0.5, 0.9], [2.71, 0.6, 0.5], [5.1, 0.3, 0.25]]), 0.95, 0.17], [filt(knock(sr, 0.2, [[210, 1, 0.08], [460, 0.6, 0.05]], 1.2, 'drawer'), sr, 'lp', 1800), 0.9, 0.3], [debris(sr, 0.75, 'coins', 26, 3100, 8200, 0.16, 1.1), 0.5, 0.34]) },
  phone: { dur: 3.1, tail: 0.4, draw: (sr, d) => layer(sr, d, [doubleBell(sr, 1.5, 18), 1, 0], [doubleBell(sr, 1.6, 18), 1, 1.4], [knock(sr, 0.1, [[420, 0.6, 0.05]], 0.4, 'body'), 0.4]) },
  toilet: { dur: 5, tail: 0.5, draw: (sr, d) => {
    const w = wander(rng('swirl'), 7);
    const rush = ease([0, 0], [0.12, 0.7], [0.7, 1], [2.3, 0.85], [3.2, 0.25], [4.8, 0]);
    const src = noise(sr, d, rng('flush'), rush, 'pink');
    const y = layer(sr, d, [knock(sr, 0.12, [[540, 0.8, 0.05], [1210, 0.5, 0.03]], 1, 'handle'), 0.7],
      [filt(src, sr, 'bp', (t) => 750 + 320 * w(t) - 90 * t, 1), 3], [filt(src, sr, 'bp', (t) => 2100 + 500 * w(t + 7) - 250 * t, 1.2), 1.7], [filt(src, sr, 'lp', 300), 1]);
    mix(y, water(sr, d, 'bowl', 55, 260, 1300, rush), 1, 0, 0.8);
    // The final swallow.
    mix(y, water(sr, 1.6, 'glug', 15, 110, 260, ease([0, 0], [0.3, 1], [1.1, 0.9], [1.5, 0])), sr, 2.75, 1.8);
    for (let i = 0; i < 7; i++) mix(y, osc(sr, 0.2, ease([0, 240 - 12 * i], [0.08, 115], [0.2, 185]), { amp: ahr(0.02, 0.07, 0.1) }), sr, 2.8 + i * (0.13 + 0.012 * i), 0.9 - 0.08 * i);
    return y;
  } },
  'water-drop': { dur: 0.95, tail: 0.2, draw: (sr, d) => inRoom(layer(sr, d, [hiss(sr, 0.015, 3500, 1, ad(0.0004, 0.002), 'plip'), 0.3], [osc(sr, 0.3, (t) => 720 + 1500 * clamp(t / 0.1, 0, 1) ** 1.6, { amp: ad(0.002, 0.032) }), 1, 0.012], [osc(sr, 0.2, (t) => 1500 + 1300 * clamp(t / 0.06, 0, 1), { amp: ad(0.001, 0.014) }), 0.35, 0.16]), sr, d, 0.5, 1, 0.2) },
  whip: { dur: 0.85, tail: 0.1, draw: (sr, d) => inRoom(layer(sr, d, [filt(noise(sr, 0.34, rng('wh'), ease([0, 0], [0.24, 0.4], [0.325, 0.75], [0.335, 0])), sr, 'bp', xline([0, 420], [0.33, 4200]), 2.2), 1.3],
    [noise(sr, 0.1, rng('crack'), ad(0.0002, 0.0035)), 1.6, 0.335], [filt(noise(sr, 0.2, rng('crack2'), ad(0.0005, 0.018)), sr, 'bp', 2700, 0.8), 1, 0.336]), sr, d, 0.35, 0.45, 0.2, 0.8) },
  drumroll: { dur: 3, tail: 0.3, draw: (sr, d) => {
    const y = silence(sr, d);
    const r = rng('roll');
    const hits = [0, 1, 2, 3].map((i) => layer(sr, 0.16, [head(sr, 0.16, 187 + i * 2, { tau: 0.028, drop: 0.08, ring: 0.8, stick: 0.5, stickF: 3000 }), 0.6], [filt(noise(sr, 0.16, rng('rw' + i), ad(0.001, 0.035)), sr, 'hp', 1600), 0.7]));
    let t = 0;
    for (let i = 0; t < 2.28; i++) { mix(y, hits[(i * 7) % 4], sr, t, (0.28 + 0.6 * (t / 2.3) ** 1.5) * pick(r, 0.8, 1.05) * (i % 2 ? 0.85 : 1)); t += 0.041 * pick(r, 0.92, 1.08); }
    mix(y, snare(sr, 0.5, { f: 190, noiseTau: 0.1, lo: 900, crack: 1 }), sr, 2.38, 1.3);
    mix(y, kick(sr, 0.5, { f: 55, top: 140, sweep: 0.02, tau: 0.1 }), sr, 2.38, 1.1);
    return inRoom(y, sr, d, 0.3, 0.45);
  } },
  'clock-tick': { dur: 2, draw: (sr, d) => { const tick = (f: number): Sig => layer(sr, 0.12, [knock(sr, 0.1, [[f, 1, 0.022], [f * 1.71, 0.7, 0.016], [f * 2.9, 0.4, 0.01], [430, 0.35, 0.05]], 0.9, 't' + f)]); return layer(sr, d, [tick(2450), 1, 0], [tick(1720), 0.9, 0.5], [tick(2450), 1, 1], [tick(1720), 0.9, 1.5]); } },
};

/* ---------- ambience ---------- */
const twin = (fn: (side: string) => Sig): Stereo => [fn('L'), fn('R')];
export const ambience: Shots = {
  rain: { dur: 8, loud: 0.085, draw: (sr, d) => twin((s) => {
    const w = wander(rng('rain' + s), 0.8);
    const env = fades(d, 0.5, 0.7);
    const y = layer(sr, d, [filt(noise(sr, d, rng('rb' + s), (t) => env(t) * (0.85 + 0.15 * w(t))), sr, 'bp', 5200, 0.4), 0.5], [filt(noise(sr, d, rng('rl' + s), env, 'pink'), sr, 'bp', 700, 0.5), 0.5]);
    return mix(y, water(sr, d, 'drops' + s, 42, 900, 4800, env), 1, 0, 0.5);
  }) },
  ocean: { dur: 8, loud: 0.11, tail: 0.6, draw: (sr, d) => twin((s) => {
    const off = s === 'L' ? 0 : 0.22;
    // Swell, break, then a long hiss up the sand.
    const swell = ease([0, 0.1], [1.5 + off, 0.6], [2.4 + off, 1], [3.5, 0.6], [6.4, 0.18], [8, 0]);
    const y = layer(sr, d, [filt(noise(sr, d, rng('oc' + s), swell, 'pink'), sr, 'lp', ease([0, 420], [1.5 + off, 1100], [2.4 + off, 6200], [4.4, 3200], [8, 900]), 0.6), 1.6],
      [filt(noise(sr, d, rng('foam' + s), ease([0, 0.02], [2.1, 0.03], [2.9 + off, 0.4], [4.9, 0.22], [7.8, 0])), sr, 'hp', 3800), 0.4], [filt(noise(sr, d, rng('deep' + s), ease([0, 0.1], [1.7, 0.8], [2.5, 1], [4.4, 0.2], [8, 0]), 'brown'), sr, 'lp', 170), 1.3]);
    return mix(y, water(sr, d, 'fizz' + s, 45, 2200, 7000, ease([0, 0], [2.9, 0.1], [3.9, 0.7], [7.5, 0])), 1, 0, 0.12);
  }) },
  wind: { dur: 8, loud: 0.12, draw: (sr, d) => twin((s) => {
    const w = wander(rng('wind'), 0.55);
    const w2 = wander(rng('gust' + s), 1.3);
    const gust = (t: number): number => fades(d, 0.8, 1.1)(t) * (0.5 + 0.35 * w(t) + 0.15 * w2(t));
    const src = noise(sr, d, rng('wn' + s), gust, 'pink');
    return layer(sr, d, [filt(src, sr, 'bp', (t) => 480 + 260 * w(t), 5), 3], [filt(src, sr, 'bp', (t) => 1050 + 520 * w(t + 0.1), 11), 2.4], [filt(src, sr, 'lp', 260), 1.1]);
  }) },
  'vinyl-crackle': { dur: 8, loud: 0.05, draw: (sr, d) => twin((s) => {
    const r = rng('vinyl' + s);
    const y = layer(sr, d, [filt(noise(sr, d, r, 0.03, 'pink'), sr, 'hp', 300)], [filt(noise(sr, d, r, 0.1, 'brown'), sr, 'lp', 90), 0.5]);
    for (let i = 0; i < 230; i++) mix(y, hiss(sr, 0.004, pick(r, 1500, 7000), 1.5, ad(0.0002, 0.0006), 'c' + (i % 9)), sr, r() * (d - 0.02), 0.35 * r() ** 3);
    // One stubborn scratch that comes round every turn of the record.
    for (let t = 0.35; t < d - 0.1; t += 1.8) mix(y, hiss(sr, 0.008, 2300, 1, ad(0.0003, 0.0012), 'scr'), sr, t, 0.55);
    return amp(y, sr, fades(d, 0.25));
  }) },
  campfire: { dur: 8, loud: 0.11, draw: (sr, d) => twin((s) => {
    const r = rng('fire' + s);
    const w = wander(r, 6);
    const y = layer(sr, d, [filt(noise(sr, d, r, (t) => 0.6 + 0.4 * w(t), 'brown'), sr, 'lp', 420), 0.7], [filt(noise(sr, d, r, (t) => 0.07 + 0.05 * w(t + 3)), sr, 'bp', 1700, 0.5), 0.8]);
    for (let t = 0.1; t < d - 0.3; t += -Math.log(1 - r() * 0.99) * 0.1) {
      // Wood pops arrive in little clusters.
      const n = r() < 0.18 ? 5 : 1;
      for (let i = 0; i < n; i++) mix(y, knock(sr, 0.03, [[pick(r, 900, 3800), 1, pick(r, 0.004, 0.016)]], 1, 'pop' + (i % 5)), sr, t + i * pick(r, 0.008, 0.03), 0.9 * r() ** 2.2 + 0.05);
    }
    return amp(y, sr, fades(d, 0.5, 0.7));
  }) },
  spooky: { dur: 8, loud: 0.13, tail: 0.6, draw: (sr, d) => {
    const w = wander(rng('spook'), 0.7);
    const env = fades(d, 1.2, 1.8);
    const low = layer(sr, d, ...[41.2, 41.9, 61.4, 87.8].map((f, i): [Sig, number] => [osc(sr, d, (t) => f * (1 + 0.004 * w(t + i * 9)), { wave: 'saw' }), 0.35]));
    const y = layer(sr, d, [amp(filt(low, sr, 'lp', (t) => 330 + 200 * w(t), 2.5), sr, env), 1.2],
      // A far-off voice that is not quite a voice.
      [say(sr, 3, { seed: 'ghost', f: (t) => ease([0, 330], [1.2, 415], [3, 245])(t) * (1 + 0.02 * Math.sin(TAU * 5.4 * t)), path: [[0, 'u'], [1.4, 'o'], [3, 'u']], amp: ease([0, 0], [1.1, 0.5], [2.95, 0]), breath: 0.3, oq: 0.8 }), 0.3, 2.3],
      [modal(sr, 3, [[1187, 0.5, 2.4], [1263, 0.4, 2.2], [1791, 0.3, 1.6]]), 0.16, 1.1], [modal(sr, 2.5, [[932, 0.5, 2], [989, 0.4, 2]]), 0.16, 5.2],
      [amp(hiss(sr, d, 620, 8, (t) => 0.5 + 0.5 * w(t + 3), 'draft'), sr, env), 0.7]);
    return inRoom(y, sr, d, 0.8, 3, 0.4, 1.6);
  } },
};
