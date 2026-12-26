/** Cartoon, comedy and body noises. */
import type { Shots } from './core';
import { cymbal, head, hiss, kick, snare } from './drums';
import {
  ad, ahr, amp, clamp, drive, ease, filt, inRoom, layer, line, mix, modal, mtof, noise, osc, peakEq, pick, place, rng, room, silence, stereo, wander, xline,
  type Sig, type Vowel,
} from './dsp';
import { bell, bowed, bubble, crowd, flap, horn, melody, pipe, pizz, say } from './fx-parts';

const TAU = Math.PI * 2;

export const cartoon: Shots = {
  boing: { dur: 1.25, tail: 0.2, draw: (sr, d) => {
    // A coiled spring: the wobble starts wide and slow, then tightens and speeds up.
    const swing = (t: number): number => Math.sin(TAU * (6.5 * t + 5 * t * t));
    const f = (t: number): number => (125 + 95 * (1 - Math.exp(-t / 0.05))) * 2 ** (0.55 * swing(t) * Math.exp(-t / 0.5));
    const src = layer(sr, d, [osc(sr, d, f, { wave: 'saw' }), 0.6], [osc(sr, d, (t) => f(t) * 2.76, { amp: ad(0.001, 0.25) }), 0.5]);
    const y = layer(sr, d, [filt(src, sr, 'bp', (t) => 850 + 650 * swing(t), 4), 1.6], [filt(src, sr, 'lp', 420), 0.7]);
    return amp(y, sr, ad(0.002, 0.3));
  } },
  'slide-up': { dur: 0.95, draw: (sr, d) => pipe(sr, d, (t) => 480 * (2150 / 480) ** (t / d) ** 1.15 * (1 + 0.012 * Math.sin(TAU * 7 * t)), ahr(0.04, 0.8, 0.1), 0.2, 'su') },
  'slide-down': { dur: 1.35, draw: (sr, d) => {
    const f = ease([0, 1950], [0.12, 2050], [1.05, 420], [1.35, 330]);
    return pipe(sr, d, (t) => f(t) * (1 + (0.012 + 0.05 * clamp(t - 0.5, 0, 0.6)) * Math.sin(TAU * 7.5 * t)), ahr(0.04, 1.05, 0.25), 0.2, 'sd');
  } },
  pop: { dur: 0.16, draw: (sr, d) => layer(sr, d,
    [osc(sr, d, (t) => 320 + 1300 * clamp(t / 0.045, 0, 1) ** 1.4, { amp: ad(0.0015, 0.016) })],
    [hiss(sr, 0.03, 1700, 1, ad(0.0004, 0.004), 'pop'), 0.7]) },
  bonk: { dur: 0.6, tail: 0.1, draw: (sr, d) => layer(sr, d,
    [osc(sr, d, (t) => 330 * (1 + 0.45 * Math.exp(-t / 0.018)), { amp: ad(0.0008, 0.055) })],
    [modal(sr, d, [[812, 0.6, 0.16], [1390, 0.4, 0.1], [2240, 0.2, 0.06]])],
    // The little bump springing up on the head.
    [osc(sr, 0.4, (t) => 380 + 620 * t + 40 * Math.sin(TAU * 17 * t), { amp: ease([0, 0], [0.06, 0.32], [0.38, 0]) }), 0.7, 0.13],
    [hiss(sr, 0.03, 1300, 0.8, ad(0.0003, 0.004), 'bonk'), 1]) },
  splat: { dur: 0.95, tail: 0.1, draw: (sr, d) => {
    const r = rng('splat');
    const y = layer(sr, d,
      [filt(noise(sr, d, r, ad(0.0008, 0.05)), sr, 'lp', xline([0, 6500], [0.1, 500]), 1.4), 1.1],
      [kick(sr, 0.2, { f: 60, top: 230, sweep: 0.02, tau: 0.04, click: 0 }), 0.7],
      [filt(noise(sr, 0.5, r, (t) => ease([0, 0], [0.03, 0.9], [0.45, 0])(t) * (0.45 + 0.55 * Math.sin(TAU * (31 - 24 * t) * t))), sr, 'bp', (t) => 900 + 600 * Math.sin(TAU * 9 * t), 3.5), 1.7, 0.03]);
    for (let i = 0; i < 9; i++) mix(y, bubble(sr, pick(r, 280, 950), pick(r, 0.4, 1.4), pick(r, 0.007, 0.018)), sr, 0.16 + r() * 0.62, pick(r, 0.12, 0.4));
    return y;
  } },
  zip: { dur: 1.25, draw: (sr, d) => {
    // Feet spinning on the spot, then gone.
    const y = silence(sr, d);
    let t = 0;
    for (let i = 0; t < 0.52; i++) { mix(y, head(sr, 0.12, i % 2 ? 330 : 415, { tau: 0.022, ring: 0.4, stick: 0.5 }), sr, t, 0.45 + 0.04 * i); t += 0.085 * 0.88 ** i + 0.022; }
    const f = xline([0, 260], [0.16, 3400], [0.62, 900]);
    const a = ease([0, 0], [0.09, 1], [0.24, 0.55], [0.65, 0]);
    mix(y, layer(sr, 0.66, [filt(noise(sr, 0.66, rng('zip'), a), sr, 'bp', f, 2.2), 2], [osc(sr, 0.66, (x) => f(x) * 0.8, { wave: 'tri', amp: a }), 0.55]), sr, 0.54);
    return y;
  } },
  tiptoe: { dur: 1.5, tail: 0.15, draw: (sr, d) => {
    const notes = [57, 64, 56, 63].map((m, i): [number, number, number] => [i * 0.26, mtof(m), 0.45]);
    const y = melody(sr, d, notes, (len, f) => layer(sr, len, [pizz(sr, len, f), 1], [modal(sr, len, [[f * 2, 0.5, 0.16], [f * 7.9, 0.12, 0.04]]), 0.8]));
    return mix(y, modal(sr, 0.3, [[mtof(88), 0.5, 0.25], [mtof(88) * 2.76, 0.2, 0.1]]), sr, 1.08, 0.5);
  } },
  twang: { dur: 1.3, tail: 0.1, draw: (sr, d) => {
    // Ruler over a desk edge, being pulled in: faster and higher until it buzzes out.
    const f = xline([0, 58], [0.35, 74], [1.3, 240]);
    const src = osc(sr, d, f, { wave: 'saw' }).map((v) => Math.sign(v) * Math.abs(v) ** 3);
    const y = layer(sr, d, [filt(src, sr, 'bp', (t) => 620 + 7 * f(t), 2.4), 2.2], [filt(src, sr, 'bp', 2100, 3), 1], [osc(sr, d, f), 0.55]);
    return amp(layer(sr, d, [y], [hiss(sr, 0.03, 1900, 1, ad(0.0004, 0.005), 'desk'), 1.6]), sr, ad(0.001, 0.38));
  } },
  'squeaky-toy': { dur: 0.62, draw: (sr, d) => {
    const reed = (len: number, f: (t: number) => number, a: (t: number) => number): Sig => {
      const s = osc(sr, len, (t) => f(t) * (1 + 0.012 * Math.sin(TAU * 47 * t)), { wave: 'square', pw: 0.3, amp: a });
      return layer(sr, len, [filt(s, sr, 'bp', (t) => f(t) * 2.4, 2.5), 1.4], [filt(s, sr, 'hp', 1500), 0.4], [hiss(sr, len, 4200, 1, a, 'air'), 0.12]);
    };
    return layer(sr, d,
      [reed(0.22, ease([0, 780], [0.05, 1480], [0.16, 1330], [0.22, 900]), ahr(0.012, 0.13, 0.07))],
      [reed(0.3, ease([0, 700], [0.08, 1080], [0.3, 560]), ahr(0.03, 0.12, 0.14)), 0.65, 0.29]);
  } },
  cuckoo: { dur: 2.1, tail: 0.1, draw: (sr, d) => {
    const call = (f: number, len: number): Sig => pipe(sr, len, (t) => f * (1 - 0.03 * Math.exp(-t / 0.02)), ahr(0.025, len - 0.13, 0.1), 0.3, 'ck' + f, 0.06);
    const y = layer(sr, d, ...[0.08, 1.06].flatMap((at): [Sig, number, number][] => [[call(mtof(79), 0.27), 1, at], [call(mtof(75), 0.42), 0.95, at + 0.36]]));
    // Little wooden door.
    mix(y, modal(sr, 0.12, [[620, 0.7, 0.05], [1480, 0.5, 0.03]]), sr, 0, 0.7);
    return inRoom(mix(y, modal(sr, 0.12, [[540, 0.7, 0.05], [1250, 0.5, 0.03]]), sr, 1.97, 0.7), sr, d, 0.3, 0.5);
  } },
  'magic-wand': { dur: 2.3, tail: 0.3, draw: (sr, d) => {
    const r = rng('wand');
    const bed = stereo(sr, d);
    const scale = [0, 2, 4, 7, 9];
    for (let i = 0; i < 26; i++) {
      const f = mtof(74 + scale[i % 5] + 12 * Math.floor(i / 5) * 0.55 + (i > 18 ? 7 : 0));
      const at = 0.034 * i + (i > 20 ? (i - 20) * 0.05 : 0);
      place(bed, bell(sr, Math.min(1.1, d - at), f, 0.9, [[1, 1, 1], [2.76, 0.35, 0.3], [4.1, 0.18, 0.2]]), sr, at, Math.sin(i * 1.3) * 0.8, pick(r, 0.4, 0.9) * (0.5 + i / 40));
    }
    const dust = filt(noise(sr, d, r, ease([0, 0], [0.8, 0.12], [2.3, 0])), sr, 'hp', 7500);
    mix(bed[0], dust); mix(bed[1], dust);
    return bed;
  } },
};

/* ---------- comedy ---------- */

/** Plunger-muted trombone: the "wah" is the mute opening. */
const wah = (sr: number, len: number, f: (t: number) => number, open: (t: number) => number, a: (t: number) => number): Sig => {
  const y = horn(sr, len, f, a, 3000);
  return layer(sr, len, [filt(y, sr, 'bp', (t) => 380 + 1050 * open(t), 2.2), 1.8], [filt(y, sr, 'lp', (t) => 350 + 1500 * open(t)), 0.6]);
};
const LAUGH: Vowel[] = ['a', 'ae', 'uh', 'a', 'e', 'o'];
export const comedy: Shots = {
  'rimshot-joke': { dur: 2.1, tail: 0.4, draw: (sr, d) => inRoom(layer(sr, d,
    [head(sr, 0.5, 168, { tau: 0.09, stick: 0.8 }), 0.8, 0], [snare(sr, 0.3, { f: 205, noiseTau: 0.05, lo: 1500, crack: 1 }), 0.55, 0],
    [head(sr, 0.5, 98, { tau: 0.13, stick: 0.7 }), 1, 0.17],
    [kick(sr, 0.5, { f: 56, top: 130, sweep: 0.02, tau: 0.09, click: 0.6 }), 0.8, 0.47],
    [cymbal(sr, 1.6, { lo: 520, hi: 14000, n: 46, t60: 1.7, noise: 1, noiseTau: 0.3, seed: 'tss' }), 0.75, 0.47]), sr, d, 0.25, 0.4) },
  'sad-trombone': { dur: 3.1, tail: 0.2, draw: (sr, d) => {
    const y = silence(sr, d);
    [62, 61, 60].forEach((m, i) => {
      const f = mtof(m);
      mix(y, wah(sr, 0.44, (t) => f * (1 - 0.05 * Math.exp(-t / 0.03)) * (1 - 0.02 * clamp((t - 0.25) / 0.15, 0, 1)), ease([0, 0.1], [0.12, 0.95], [0.4, 0.1]), ahr(0.03, 0.26, 0.13)), sr, i * 0.46);
    });
    const f = mtof(59);
    const wob = (t: number): number => Math.sin(TAU * 4.6 * t);
    mix(y, wah(sr, 1.65, (t) => f * (1 + 0.028 * clamp(t * 2, 0, 1) * wob(t)) * 2 ** (-clamp(t - 0.9, 0, 1) * 0.35), (t) => 0.5 + 0.45 * wob(t) * clamp(t * 3, 0, 1), ahr(0.04, 1.05, 0.55)), sr, 1.38, 1.1);
    return inRoom(y, sr, d, 0.3, 0.7);
  } },
  'ta-da': { dur: 2.2, tail: 0.3, draw: (sr, d) => {
    const chord = (ms: number[], len: number, a: (t: number) => number): Sig => layer(sr, len, ...ms.map((m): [Sig, number] => [horn(sr, len, (t) => mtof(m) * (1 - 0.03 * Math.exp(-t / 0.02)) * (1 + 0.004 * Math.sin(TAU * 5.5 * t)), a, 4600), 0.35]));
    return inRoom(layer(sr, d,
      [chord([55, 62, 67, 71], 0.17, ahr(0.012, 0.09, 0.06)), 0.9, 0],
      [chord([48, 60, 64, 67, 72, 76], 1.5, ease([0, 0], [0.018, 1], [0.12, 0.72], [0.9, 0.95], [1.5, 0])), 1, 0.23],
      [head(sr, 1, 65.4, { tau: 0.25, drop: 0.05, stick: 0.3 }), 0.7, 0.23],
      [cymbal(sr, 1.7, { lo: 600, hi: 13000, t60: 1.6, noise: 1, noiseTau: 0.35, seed: 'tada' }), 0.35, 0.23]), sr, d, 0.4, 0.9);
  } },
  crickets: { dur: 4, loud: 0.1, tail: 0.1, draw: (sr, d) => {
    const bed = stereo(sr, d);
    const r = rng('crickets');
    ([[4350, 0.72, 0, -0.5, 1], [4720, 0.93, 0.42, 0.65, 0.5], [3980, 1.21, 0.3, 0.1, 0.28]] as const).forEach(([f, every, from, pan, g]) => {
      for (let t = from; t < d - 0.2; t += every * pick(r, 0.93, 1.07)) {
        const chirp = osc(sr, 0.13, (x) => f * (1 + 0.012 * Math.sin(TAU * 26 * x)), { amp: (x) => Math.max(0, Math.sin(TAU * 26 * x)) ** 1.5 * ease([0, 0.4], [0.06, 1], [0.13, 0.5])(x) });
        place(bed, layer(sr, 0.13, [chirp], [osc(sr, 0.13, f * 2, { amp: (x) => Math.max(0, Math.sin(TAU * 26 * x)) ** 2 }), 0.12]), sr, t, pan, g);
      }
    });
    const air = filt(noise(sr, d, r, 0.02, 'pink'), sr, 'lp', 900);
    mix(bed[0], air); mix(bed[1], air);
    return bed;
  } },
  'laugh-track': { dur: 3.4, tail: 0.5, draw: (sr, d) => {
    const r = rng('laugh');
    const voices = LAUGH.map((v, i) => {
      const base = [118, 210, 145, 245, 185, 100][i];
      const rate = pick(r, 4.6, 6.2);
      const len = 2.5;
      const gate = (t: number): number => { const p = (t * rate) % 1; return p < 0.55 ? Math.sin((Math.PI * p) / 0.55) ** 0.7 : 0; };
      const puff = (t: number): number => { const p = (t * rate + 0.2) % 1; return p < 0.4 ? 0.22 : 0.03; };
      const fall = (t: number): number => ease([0, 0.6], [0.35, 1], [1.4, 0.65], [2.5, 0])(t);
      return say(sr / 2, len, { f: (t) => base * (1.45 - 0.22 * t) * (1 + 0.18 * gate(t)), path: [[0, v], [len, i % 2 ? 'e' : 'uh']], amp: (t) => (gate(t) + 0.12) * fall(t), breath: puff, size: 1 + 0.12 * (i % 3), seed: 'l' + i });
    });
    const bed = crowd(sr, d, voices, 4, r, 0.75);
    const [l, rr] = room(filt(bed[0], sr, 'hp', 200), sr, d, 0.7);
    mix(bed[0], l, 1, 0, 0.5); mix(bed[1], rr, 1, 0, 0.5);
    return bed;
  } },
  'wrong-buzzer': { dur: 0.95, draw: (sr, d) => {
    const y = layer(sr, d, [osc(sr, d, 98, { wave: 'saw' }), 0.6], [osc(sr, d, 103.5, { wave: 'square' }), 0.45], [osc(sr, d, 146, { wave: 'saw' }), 0.35]);
    return amp(drive(peakEq(filt(y, sr, 'lp', 3400), sr, 950, 1.4, 1.1), 2.2), sr, line([0, 0], [0.006, 1], [0.86, 1], [0.93, 0]));
  } },
  'right-ding': { dur: 1.5, tail: 0.3, draw: (sr, d) => layer(sr, d, [bell(sr, 1, mtof(83), 1), 0.75, 0], [bell(sr, d - 0.13, mtof(88), 1.4), 1, 0.13], [bell(sr, d - 0.13, mtof(76), 1), 0.35, 0.13]) },
  'dun-dun-dun': { dur: 3.3, tail: 0.5, draw: (sr, d) => {
    const hit = (ms: number[], len: number, long: boolean): Sig => {
      const a = long ? ease([0, 0], [0.015, 1], [0.2, 0.6], [1.1, 0.95], [len, 0]) : ahr(0.01, 0.13, 0.12);
      return layer(sr, len,
        ...ms.flatMap((m): [Sig, number][] => [[horn(sr, len, mtof(m), a, 3200), 0.32], [bowed(sr, len, mtof(m + 12), a, long ? 11 : 0, 3400), 0.3]]),
        [head(sr, len, mtof(ms[0]) * (ms[0] < 45 ? 1 : 0.5), { tau: long ? 0.5 : 0.12, drop: 0.06, stick: 0.4 }), 0.9]);
    };
    return inRoom(layer(sr, d, [hit([51, 54, 57], 0.3, false), 0.85, 0], [hit([48, 51, 54], 0.3, false), 0.9, 0.33], [hit([42, 48, 51, 57], 2.2, true), 1.15, 0.72],
      [cymbal(sr, 2, { lo: 400, hi: 9000, t60: 2, noise: 0.8, noiseTau: 0.4, seed: 'dun' }), 0.35, 0.72]), sr, d, 0.55, 1.3);
  } },
  suspense: { dur: 4.4, tail: 0.6, loud: 0.13, draw: (sr, d) => {
    const swell = ease([0, 0.08], [3.7, 1], [4.4, 0]);
    const y = layer(sr, d,
      [bowed(sr, d, mtof(76), swell, 12.5, 4200), 0.5], [bowed(sr, d, mtof(77), swell, 13.3, 4200), 0.5], [bowed(sr, d, mtof(70), swell, 11.7, 3600), 0.4],
      [bowed(sr, d, mtof(34), ease([0, 0.5], [3.7, 1], [4.4, 0]), 0, 500), 0.7]);
    // Two-note heartbeat in the basses, getting closer.
    let t = 0.1;
    for (let i = 0; t < 3.8; i++) { mix(y, bowed(sr, 0.28, mtof(i % 2 ? 41 : 40), ahr(0.02, 0.09, 0.15), 0, 900), sr, t, 0.9 + 0.06 * i); t += Math.max(0.24, 0.52 - i * 0.03); }
    return inRoom(y, sr, d, 0.4, 1.2);
  } },
  'party-horn': { dur: 0.95, draw: (sr, d) => {
    const f = ease([0, 260], [0.07, 415], [0.6, 440], [0.8, 330], [0.95, 210]);
    const a = ease([0, 0], [0.03, 0.9], [0.55, 1], [0.8, 0.5], [0.93, 0]);
    const w = wander(rng('ph'), 28);
    const reed = osc(sr, d, (t) => f(t) * (1 + 0.02 * w(t)), { wave: 'square', pw: 0.17, amp: a });
    return layer(sr, d, [filt(reed, sr, 'bp', 1450, 1.6), 1.4], [filt(reed, sr, 'bp', 3100, 2.5), 0.9], [filt(reed, sr, 'lp', 700), 0.5],
      // Paper tongue unrolling, then curling back.
      [amp(hiss(sr, 0.35, 3000, 0.7, ease([0, 1], [0.35, 0]), 'paper'), sr, (t) => 0.5 + 0.5 * Math.sin(TAU * 55 * t)), 0.5], [hiss(sr, 0.12, 2400, 1, ease([0, 0], [0.04, 0.6], [0.12, 0]), 'curl'), 0.7, 0.82]);
  } },
};

/* ---------- body ---------- */
export const body: Shots = {
  fart: { dur: 0.75, draw: (sr, d) => flap(sr, d, {
    seed: 'toot3', f: ease([0, 95], [0.08, 135], [0.3, 112], [0.5, 128], [0.75, 62]),
    amp: (t) => ease([0, 0], [0.012, 1], [0.4, 0.8], [0.62, 0.5], [0.74, 0])(t) * (t > 0.52 ? 0.45 + 0.55 * Math.sign(Math.sin(TAU * 17 * t)) : 1) }) },
  'fart-long': { dur: 3.4, draw: (sr, d) => {
    const w = wander(rng('epic'), 5);
    // Act one: confident. Act two: doubt. Act three: a rally, then small aftershocks.
    const f = ease([0, 70], [0.15, 105], [0.9, 82], [1.3, 150], [1.6, 92], [2.1, 210], [2.35, 120], [2.8, 58], [3.4, 44]);
    const a = ease([0, 0], [0.02, 1], [1, 0.75], [1.15, 0.3], [1.3, 1], [2.05, 0.9], [2.25, 0.35], [2.4, 0.9], [2.75, 0.6], [2.8, 0]);
    const y = flap(sr, d, { seed: 'epic2', f: (t) => f(t) * (1 + 0.08 * w(t)), amp: (t) => a(t) * (0.72 + 0.28 * Math.sin(TAU * (7 + 3 * w(t * 0.3)) * t)), wet: 0.22, res: 0.85 });
    for (const [at, pitch, g] of [[2.88, 90, 0.7], [3.06, 118, 0.5], [3.24, 160, 0.4]]) mix(y, flap(sr, 0.11, { seed: 'after' + at, f: pitch, amp: ahr(0.006, 0.04, 0.06) }), sr, at, g);
    return inRoom(y, sr, d, 0.18, 0.4);
  } },
  'fart-squeak': { dur: 1.25, draw: (sr, d) => {
    const f = ease([0, 230], [0.2, 420], [0.38, 330], [0.75, 780], [0.95, 690], [1.1, 1150], [1.25, 1350]);
    const w = wander(rng('sq'), 19);
    const a = (t: number): number => ease([0, 0], [0.02, 0.8], [0.7, 1], [1.05, 0.7], [1.24, 0])(t) * (0.7 + 0.3 * w(t + 3));
    const y = flap(sr, d, { seed: 'squeak', f: (t) => f(t) * (1 + 0.05 * w(t)), amp: a, jitter: 0.03, wet: 0.08, res: 1.7, bright: 0.3 });
    return layer(sr, d, [y], [filt(osc(sr, d, (t) => f(t) * (1 + 0.05 * w(t)), { wave: 'square', pw: 0.2, amp: a }), sr, 'bp', (t) => f(t) * 2.2, 3), 0.6]);
  } },
  burp: { dur: 1, draw: (sr, d) => {
    const w = wander(rng('brp'), 24);
    const y = say(sr, d, { seed: 'burp', f: (t) => ease([0, 70], [0.1, 118], [0.5, 96], [1, 58])(t) * (1 + 0.16 * w(t)), path: [[0, 'uh'], [0.15, 'a'], [0.5, 'aw'], [0.85, 'o'], [1, 'u']], amp: (t) => ease([0, 0], [0.02, 1], [0.6, 0.8], [0.98, 0])(t) * (0.75 + 0.25 * w(t * 1.7)), rough: 0.55, jitter: 0.12, breath: 0.16, oq: 0.38, size: 0.88 });
    return layer(sr, d, [drive(y.map((v) => v * 0.8), 2)], [bubble(sr, 190, 1.2, 0.02), 0.25]);
  } },
  sneeze: { dur: 1.75, draw: (sr, d) => {
    const inhale = (len: number, f0: number, f1: number): Sig => layer(sr, len,
      [say(sr, len, { seed: 'ah' + f0, f: ease([0, f0], [len, f1]), path: [[0, 'uh'], [len, 'ae']], amp: ahr(0.08, len - 0.16, 0.06), breath: 0.35, oq: 0.75, size: 1.08 }), 0.7],
      [hiss(sr, len, 1700, 1, ahr(0.08, len - 0.16, 0.07), 'inh'), 0.35]);
    return layer(sr, d, [inhale(0.3, 190, 235), 0.6, 0], [inhale(0.42, 200, 330), 0.8, 0.42],
      // "...CHOO!"
      [hiss(sr, 0.35, 3000, 0.8, line([0, 0], [0.008, 1], [0.09, 0.8], [0.34, 0]), 'ch'), 2.4, 0.98],
      [say(sr, 0.6, { seed: 'choo', f: ease([0, 420], [0.12, 330], [0.6, 150]), path: [[0, 'i'], [0.1, 'u'], [0.6, 'u']], amp: ahr(0.03, 0.2, 0.35), breath: 0.2, size: 1.05 }), 1.3, 1.05],
      [filt(noise(sr, 0.3, rng('spray'), ad(0.004, 0.06)), sr, 'hp', 4500), 0.7, 0.99]);
  } },
  snore: { dur: 3.2, tail: 0.1, draw: (sr, d) => {
    const w = wander(rng('sn'), 9);
    const flutter = (t: number): number => { const p = (t * (24 + 9 * clamp(t, 0, 1.3)) + 0.12 * w(t)) % 1; return Math.exp(-p * 5); };
    const inh = noise(sr, 1.45, rng('snore'), (t) => ease([0, 0], [0.35, 0.6], [1.1, 1], [1.42, 0])(t) * (0.12 + flutter(t)));
    const gurgle = layer(sr, 1.45, [filt(inh, sr, 'bp', (t) => 260 + 130 * t, 2.2), 2.4], [filt(inh, sr, 'bp', (t) => 850 + 260 * t, 3), 1.6], [filt(inh, sr, 'bp', 2100, 2), 0.5]);
    // Breath out through loose lips, with a tiny whistle.
    const out = layer(sr, 1.3, [filt(noise(sr, 1.3, rng('ex'), ease([0, 0], [0.12, 0.5], [1.25, 0]), 'pink'), sr, 'bp', line([0, 1100], [1.3, 600]), 1), 1.4],
      [osc(sr, 1.3, ease([0, 1250], [0.3, 1420], [1.3, 820]), { amp: ease([0, 0], [0.25, 0.16], [0.9, 0.1], [1.25, 0]) })]);
    return layer(sr, d, [drive(gurgle, 1.5)], [out, 0.6, 1.75]);
  } },
  gulp: { dur: 0.5, draw: (sr, d) => layer(sr, d,
    [osc(sr, 0.16, ease([0, 520], [0.07, 190], [0.16, 150]), { amp: ahr(0.006, 0.06, 0.09) }), 1, 0],
    [hiss(sr, 0.04, 1200, 1.5, ad(0.001, 0.007), 'gl'), 0.8, 0],
    [osc(sr, 0.18, ease([0, 170], [0.06, 260], [0.18, 720]), { amp: ahr(0.02, 0.07, 0.08) }), 0.85, 0.17],
    [bubble(sr, 640, 0.9, 0.012), 0.5, 0.33]) },
  kiss: { dur: 0.75, draw: (sr, d) => {
    const suck = (t: number): number => ease([0, 0], [0.12, 0.7], [0.19, 1], [0.215, 0])(t);
    const chirp = layer(sr, 0.22, [hiss(sr, 0.22, 2600, 2, suck, 'lips'), 0.7], [osc(sr, 0.22, (t) => 1500 + 1500 * (t / 0.2) ** 2 + 260 * Math.sin(TAU * 60 * t), { amp: suck }), 0.55]);
    return layer(sr, d, [chirp],
      [osc(sr, 0.07, (t) => 700 + 900 * t / 0.05, { amp: ad(0.001, 0.012) }), 1.2, 0.21],
      [say(sr, 0.45, { seed: 'mwah', f: ease([0, 270], [0.1, 300], [0.45, 200]), path: [[0, 'm'], [0.06, 'u'], [0.18, 'a'], [0.45, 'uh']], amp: ahr(0.03, 0.12, 0.27), breath: 0.2, oq: 0.75, size: 1.15 }), 0.55, 0.23]);
  } },
  raspberry: { dur: 1.35, draw: (sr, d) => {
    const w = wander(rng('rasp'), 13);
    const f = (t: number): number => (34 + 9 * Math.sin(TAU * 1.6 * t) + 14 * t) * (1 + 0.18 * w(t));
    const a = ease([0, 0], [0.02, 1], [1.05, 0.9], [1.32, 0]);
    let p = 0;
    const flutter = osc(sr, d, f, { wave: 'saw' }).map((v) => { p = v; return Math.max(0, 0.5 - 0.5 * p) ** 2; });
    const air = noise(sr, d, rng('spit'));
    for (let i = 0; i < air.length; i++) air[i] *= flutter[i];
    const y = layer(sr, d, [filt(air, sr, 'bp', (t) => 1100 + 350 * w(t + 2), 1.2), 2.2], [filt(air, sr, 'bp', 3300, 1.2), 1.2], [filt(flutter, sr, 'bp', 240, 1.5), 1.1]);
    return amp(drive(y, 1.8), sr, a);
  } },
  heartbeat: { dur: 1.72, draw: (sr, d) => {
    const beat = (f: number, tau: number): Sig => layer(sr, 0.35, [osc(sr, 0.35, (t) => f * (1 + 0.9 * Math.exp(-t / 0.018)), { amp: ad(0.004, tau) })], [filt(noise(sr, 0.15, rng('hb'), ad(0.003, 0.022)), sr, 'lp', 420), 2.4]);
    return drive(layer(sr, d, ...[0, 0.86].flatMap((at): [Sig, number, number][] => [[beat(62, 0.06), 1, at], [beat(81, 0.042), 0.75, at + 0.27]])), 3.5);
  } },
};
