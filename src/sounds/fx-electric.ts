/** Sci-fi, arcade and DJ sounds. */
import type { Shots } from './core';
import { chipEnv, clap, cymbal, head, hiss, kick, lfsr, plateHit, snare } from './drums';
import {
  ad, ahr, amp, clamp, crush, drive, ease, filt, inRoom, layer, line, mix, mtof, noise, osc, peakEq, pick, place, reverse, rng, room, silence, stereo, varispeed, wander, xline,
  type Sig, type Stereo, type Vowel,
} from './dsp';
import { bell, crowd, echo, fades, horn, melody, pulse, say } from './fx-parts';

const TAU = Math.PI * 2;

export const scifi: Shots = {
  laser: { dur: 0.42, draw: (sr, d) => {
    const zap = (len: number): Sig => { const f = (t: number): number => 170 + 3300 * Math.exp(-t / 0.05); return layer(sr, len, [osc(sr, len, f, { wave: 'square', pw: 0.35, amp: ad(0.0008, 0.07) }), 0.5], [osc(sr, len, (t) => f(t) * 1.5, { amp: ad(0.0008, 0.04) }), 0.6]); };
    return echo(filt(zap(0.3), sr, 'lp', 7500), sr, d, 0.1, 0.3, 2);
  } },
  'laser-big': { dur: 2.2, tail: 0.3, draw: (sr, d) => {
    const w = wander(rng('mega'), 40);
    const beam = ease([0, 0], [0.5, 0], [0.53, 1], [1.5, 0.9], [2.1, 0]);
    const f = ease([0.5, 820], [0.62, 240], [1.5, 190], [2.2, 60]);
    const s = layer(sr, d, ...[1, 1.007, 0.5, 1.503].map((m, i): [Sig, number] => [osc(sr, d, (t) => f(t) * m * (1 + 0.012 * w(t + i)), { wave: 'saw' }), 0.4]), [noise(sr, d, rng('beam')), 0.25]);
    return layer(sr, d,
      [osc(sr, 0.52, xline([0, 160], [0.52, 2600]), { wave: 'tri', amp: (t) => (0.12 + 0.88 * (t / 0.52) ** 1.5) * (0.6 + 0.4 * Math.sin(TAU * (18 + 60 * t) * t)) * clamp((0.52 - t) * 60, 0, 1) }), 0.6],
      [drive(amp(filt(s, sr, 'lp', ease([0.5, 9000], [1.5, 3200], [2.2, 300]), 2), sr, beam), 3)], [kick(sr, 0.8, { f: 38, top: 300, sweep: 0.03, tau: 0.2 }), 1, 0.5]);
  } },
  teleport: { dur: 2.1, tail: 0.3, draw: (sr, d) => {
    const bed = stereo(sr, d);
    for (let i = 0; i < 7; i++) {
      const rate = (t: number): number => Math.sin(TAU * (5 + i * 1.3) * t * (1 + t * 0.9));
      const x = osc(sr, d, (t) => 420 * 1.31 ** i * 2 ** (0.9 * (t / d) ** 2) * (1 + 0.012 * rate(t)), { amp: (t) => (0.5 + 0.5 * rate(t + i)) * ease([0, i < 3 ? 0.2 : 0], [0.35 + i * 0.1, 0.5], [1.3, 1], [2.08, 0])(t) });
      place(bed, x, sr, 0, Math.sin(i * 2.1) * 0.8, 0.3);
    }
    const air = filt(noise(sr, d, rng('tele'), ease([0, 0], [1.2, 0.5], [2.05, 0])), sr, 'bp', xline([0, 900], [2, 8500]), 3);
    mix(bed[0], air); mix(bed[1], air, sr, 0.011);
    return bed;
  } },
  ufo: { dur: 2.8, tail: 0.3, draw: (sr, d) => {
    const wob = (t: number): number => Math.sin(TAU * 5.5 * t);
    const f = (t: number): number => (560 + 160 * Math.sin(TAU * 0.36 * t)) * 2 ** (0.38 * wob(t));
    return amp(layer(sr, d, [osc(sr, d, f)], [osc(sr, d, (t) => f(t) * 1.5), 0.35], [osc(sr, d, (t) => f(t) * 2.02), 0.2], [osc(sr, d, 78, { wave: 'saw', amp: (t) => 0.25 + 0.2 * wob(t) }), 0.4]), sr, fades(d, 0.25, 0.5));
  } },
  'robot-talk': { dur: 1.7, draw: (sr, d) => {
    const r = rng('robot');
    const vowels: Vowel[] = ['a', 'i', 'o', 'e', 'u', 'ae'];
    const y = silence(sr, d);
    let t = 0;
    for (let i = 0; t < 1.45; i++) {
      const len = [0.09, 0.14, 0.07, 0.2, 0.1][i % 5];
      const f = mtof([57, 69, 62, 74, 60, 66][Math.floor(r() * 6)]);
      const v1 = vowels[Math.floor(r() * 6)], v2 = vowels[Math.floor(r() * 6)];
      mix(y, amp(say(sr, len, { seed: 'r' + i, f: () => f, path: [[0, v1], [len, v2]], amp: ahr(0.004, len - 0.014, 0.01), breath: 0, jitter: 0, size: 1.1, tight: 1.5 }), sr, (x) => 0.55 + 0.45 * Math.sign(Math.sin(TAU * 62 * x))), sr, t);
      t += len + (i % 4 === 3 ? 0.09 : 0.018);
    }
    return crush(y.map((v) => v * 0.7), sr, 11025, 6);
  } },
  'power-up': { dur: 1.5, tail: 0.15, draw: (sr, d) => {
    const f = xline([0, 70], [1.15, 880]);
    const s = layer(sr, d, [osc(sr, d, f, { wave: 'saw' }), 0.5], [osc(sr, d, (t) => f(t) * 1.505, { wave: 'saw' }), 0.35], [osc(sr, d, (t) => f(t) * 2.01), 0.4]);
    return layer(sr, d, [amp(filt(s, sr, 'lp', xline([0, 220], [1.15, 7500]), 2.5), sr, (t) => ease([0, 0], [0.05, 0.6], [1.1, 1], [1.24, 0])(t) * (0.75 + 0.25 * Math.sin(TAU * (6 + 14 * t) * t)))], [bell(sr, 0.4, 1760, 0.35, [[1, 1, 1], [1.5, 0.7, 1], [2, 0.5, 0.8]]), 0.7, 1.12]);
  } },
  'power-down': { dur: 1.9, tail: 0.2, draw: (sr, d) => {
    const f = xline([0, 780], [0.15, 720], [1.75, 32]);
    const s = layer(sr, d, [osc(sr, d, f, { wave: 'saw' }), 0.5], [osc(sr, d, (t) => f(t) * 1.012, { wave: 'saw' }), 0.4], [osc(sr, d, (t) => f(t) * 0.5, { wave: 'square' }), 0.25]);
    return layer(sr, d, [amp(filt(s, sr, 'lp', xline([0, 6500], [1.7, 260]), 1.8), sr, (t) => ease([0, 0], [0.01, 1], [1.2, 0.8], [1.85, 0])(t) * (0.7 + 0.3 * Math.sin(TAU * (16 * t - 3.8 * t * t))))], [kick(sr, 0.25, { f: 48, top: 95, sweep: 0.03, tau: 0.05, click: 0.6 }), 0.6, 1.62]);
  } },
  'force-field': { dur: 2.6, tail: 0.3, draw: (sr, d) => {
    const w = wander(rng('ff'), 9);
    const hum = layer(sr, d, ...[110, 110.9, 165.2, 220.7].map((f): [Sig, number] => [osc(sr, d, f, { wave: 'saw' }), 0.35]));
    const y = layer(sr, d, [filt(hum, sr, 'bp', (t) => 900 + 650 * Math.sin(TAU * 0.8 * t), 3.5), 2], [filt(hum, sr, 'lp', 350), 0.7]);
    const zaps = silence(sr, d);
    const r = rng('spark');
    for (let i = 0; i < 26; i++) mix(zaps, hiss(sr, 0.02, pick(r, 2500, 7500), 2, ad(0.0004, 0.004), 'sp' + (i % 6)), sr, 0.1 + r() * (d - 0.4), pick(r, 0.2, 1));
    return amp(layer(sr, d, [y], [zaps, 0.8]), sr, (t) => fades(d, 0.12, 0.5)(t) * (0.72 + 0.28 * Math.sin(TAU * 13 * t) + 0.12 * w(t)));
  } },
  warp: { dur: 3.2, tail: 0.6, draw: (sr, d) => {
    const go = 1.35;
    const make = (s: string): Sig => layer(sr, d,
      [filt(noise(sr, d, rng('warp' + s), ease([0, 0.08], [go * 0.5, 0.3], [go - 0.03, 0.9], [go + 0.02, 1], [d, 0])), sr, 'bp', ease([0, 180], [go, 5200], [go + 0.12, 900], [d, 130]), 1.6), 1.8],
      [filt(osc(sr, d, (t) => (t < go ? 45 * 9 ** (t / go) : 1900 * Math.exp(-(t - go) / 0.35) + 40), { wave: 'saw', amp: ease([0, 0.1], [go, 0.7], [go + 0.05, 0.8], [d - 0.4, 0]), phase: s === 'L' ? 0 : 0.4 }), sr, 'lp', 3800, 1), 0.6]);
    const boom = drive(kick(sr, 1.6, { f: 34, top: 210, sweep: 0.05, tau: 0.42, click: 0.6 }), 1.8);
    return [make('L'), make('R')].map((c) => mix(c, boom, sr, go, 0.9)) as Stereo;
  } },
  computer: { dur: 1.55, draw: (sr, d) => {
    const r = rng('calc');
    const notes = Array.from({ length: 19 }, (_, i): [number, number, number] => [i * 0.078, mtof(72 + [0, 3, 5, 7, 10, 12, 15, 17][Math.floor(r() * 8)]), r() < 0.25 ? 0.035 : 0.068]);
    return melody(sr, d, notes, (len, f, i) => osc(sr, len, i % 6 === 5 ? (t) => f * (1 + 6 * t) : f, { wave: i % 4 === 2 ? 'tri' : 'sine', amp: ahr(0.003, len - 0.012, 0.008) }));
  } },
};

/* ---------- arcade ---------- */
export const arcade: Shots = {
  coin: { dur: 0.6, draw: (sr, d) => layer(sr, d, [pulse(sr, 0.075, () => 1109, () => 0.9, 0.5), 1, 0], [pulse(sr, d - 0.075, () => 1661, chipEnv(0.5, 1, 1.3), 0.5), 1, 0.075]) },
  jump: { dur: 0.28, draw: (sr, d) => pulse(sr, d, (t) => (t < 0.03 ? 330 : 190 * 4.4 ** (t / 0.27)), chipEnv(0.27, 1, 0.6), 0.5) },
  'level-up': { dur: 1.3, draw: (sr, d) => {
    const run = [60, 64, 67, 65, 69, 72, 67, 71, 74].map((m, i): [number, number, number] => [i * 0.075, mtof(m + 12), 0.075]);
    return layer(sr, d, [melody(sr, d, [...run, [0.675, mtof(88), 0.6]], (len, f) => pulse(sr, len, (t) => f * (1 + (len > 0.3 ? 0.008 * Math.sin(TAU * 7 * t) : 0)), chipEnv(len * 0.98, 1, len > 0.3 ? 0.8 : 0.3), 0.25))],
      [melody(sr, d, [[0.675, mtof(79), 0.6], [0.675, mtof(84), 0.6]], (len, f) => pulse(sr, len, () => f, chipEnv(len * 0.98), 0.5)), 0.5], [lfsr(sr, 0.35, 30000, chipEnv(0.33, 0.35, 1.5)), 1, 0.675]);
  } },
  'game-over': { dur: 2.2, draw: (sr, d) => {
    const lead: [number, number, number][] = [[0, 72, 0.24], [0.26, 67, 0.24], [0.52, 64, 0.24], [0.78, 69, 0.16], [0.95, 68, 0.16], [1.12, 66, 0.16], [1.32, 60, 0.8]];
    const play = (oct: number, pw: number) => (len: number, f: number): Sig => pulse(sr, len, (t) => mtof(f + oct) * (len > 0.5 ? 1 + 0.018 * Math.sin(TAU * 6 * t) - 0.12 * clamp(t - 0.35, 0, 1) : 1), chipEnv(len * 0.98, 1, 0.6), pw);
    return layer(sr, d, [melody(sr, d, lead, play(0, 0.25))], [melody(sr, d, lead.map(([a, m, l]) => [a, m - 9, l]), play(-3, 0.5)), 0.5]);
  } },
  hit: { dur: 0.26, draw: (sr, d) => layer(sr, d, [lfsr(sr, d, (t) => 11000 * 0.88 ** (t * 60), chipEnv(0.24, 1, 1.2)), 0.8], [pulse(sr, 0.16, (t) => 520 * 0.75 ** (t * 60) + 50, chipEnv(0.15), 0.5), 0.8]) },
  'one-up': { dur: 0.95, draw: (sr, d) => melody(sr, d, [[0, 76, 0.1], [0.1, 81, 0.1], [0.2, 80, 0.1], [0.3, 85, 0.1], [0.4, 83, 0.1], [0.5, 88, 0.42]], (len, m) => layer(sr, len, [pulse(sr, len, () => mtof(m), chipEnv(len * (len > 0.2 ? 0.98 : 1.6), 1, 0.8), 0.125)], [osc(sr, len, mtof(m - 12), { wave: 'tri', amp: chipEnv(len * 0.98) }), 0.6])) },
  'menu-blip': { dur: 0.11, draw: (sr, d) => pulse(sr, d, (t) => (t < 0.032 ? 740 : 988), chipEnv(0.1, 1, 0.8), 0.25) },
  boss: { dur: 2.4, draw: (sr, d) => {
    const y = silence(sr, d);
    for (let i = 0; i < 3; i++) {
      mix(y, pulse(sr, 0.6, (t) => 392 * 2 ** (-0.9 * Math.abs(((t * 1.8) % 1) - 0.1)), (t) => (t < 0.57 ? 0.8 : 0), 0.5), sr, i * 0.78, 0.7);
      mix(y, pulse(sr, 0.6, (t) => 58 + 4 * Math.sin(TAU * 15 * t), chipEnv(0.6, 1, 0.5), 0.25), sr, i * 0.78, 0.9);
      mix(y, lfsr(sr, 0.25, 3800, chipEnv(0.24, 1, 1.3)), sr, i * 0.78, 0.7);
    }
    return y;
  } },
};

/* ---------- dj ---------- */
const honk = (sr: number, len: number): Sig => {
  const a = ease([0, 0], [0.012, 1], [len - 0.06, 0.95], [len, 0]);
  const bend = (t: number): number => (1 - 0.1 * Math.exp(-t / 0.025)) * (t > len - 0.09 ? 1 - 0.6 * (t - len + 0.09) : 1);
  const s = layer(sr, len, ...[466, 471, 554, 698].map((f, i): [Sig, number] => [osc(sr, len, (t) => f * bend(t), { wave: 'saw', phase: i * 0.21 }), 0.4]));
  return amp(drive(layer(sr, len, [filt(s, sr, 'bp', 1500, 0.9), 1.5], [filt(s, sr, 'bp', 3000, 1.6), 0.9], [filt(s, sr, 'lp', 700), 0.4]), 2.6), sr, a);
};
/** Something worth scratching: a shouted "aah" with a drum hit under it. */
const vinyl = (sr: number): Sig => layer(sr, 0.9,
  [say(sr, 0.9, { seed: 'fresh', f: ease([0, 210], [0.12, 285], [0.9, 200]), path: [[0, 'e'], [0.3, 'a'], [0.9, 'ae']], amp: ahr(0.01, 0.8, 0.08), breath: 0.35, oq: 0.4 }), 1], [horn(sr, 0.9, 311, ahr(0.01, 0.8, 0.08), 4000), 0.4], [noise(sr, 0.9, rng('vn'), 0.12), 1]);
const scratch = (sr: number, d: number, speed: (t: number) => number, gate: (t: number) => number, start: number): Sig => {
  const x = amp(varispeed(vinyl(sr), sr, d, speed, start), sr, (t) => gate(t) * clamp(Math.abs(speed(t)) * 1.6, 0, 1));
  const rub = filt(noise(sr, d, rng('rub'), (t) => clamp(Math.abs(speed(t)) * 0.4, 0, 1) * gate(t)), sr, 'bp', (t) => 700 + 1500 * Math.abs(speed(t)), 1.4);
  return layer(sr, d, [peakEq(filt(x, sr, 'hp', 250), sr, 1800, 1, 1)], [rub, 0.9]);
};
const shout = (sr: number, f: number, i: number, path: [number, Vowel][], len: number, size: number): Sig => layer(sr, len,
  [hiss(sr, 0.1, 1500, 0.8, ahr(0.02, 0.03, 0.05), 'h' + i), 0.35],
  [say(sr, len - 0.05, { seed: 'sh' + i, f: ease([0, f * 0.9], [0.08, f * 1.12], [len * 0.6, f], [len, f * 0.72]), path, amp: ease([0, 0], [0.035, 1], [len * 0.55, 0.85], [len - 0.06, 0]), rough: 0.25, breath: 0.12, oq: 0.4, size, jitter: 0.02 }), 1, 0.045]);
export const dj: Shots = {
  airhorn: { dur: 2.1, tail: 0.2, draw: (sr, d) => inRoom(layer(sr, d, [honk(sr, 0.13), 0.95, 0], [honk(sr, 0.13), 0.95, 0.19], [honk(sr, 0.13), 0.95, 0.38], [honk(sr, 1.15), 1, 0.57]), sr, d, 0.25, 0.7) },
  'record-scratch': { dur: 0.85, draw: (sr, d) => scratch(sr, d, ease([0, 0], [0.06, 2.6], [0.16, 0.1], [0.22, -3.2], [0.36, -0.1], [0.42, 3.6], [0.56, 0.2], [0.62, -1.6], [0.84, 0]), () => 1, 0.12) },
  'scratch-2': { dur: 0.62, draw: (sr, d) => {
    // Fader closes at the ends of each stroke, so every move is a chirp.
    const p = (t: number): number => t / 0.155;
    return scratch(sr, d, (t) => 4.4 * Math.cos(Math.PI * p(t)) * (t < 0.6 ? 1 : 0), (t) => { const q = p(t) % 1; return t > 0.6 ? 0 : clamp((0.42 - Math.abs(q - 0.5 + (Math.floor(p(t)) % 2 ? 0.12 : -0.12))) * 9, 0, 1); }, 0.1);
  } },
  riser: { dur: 4, tail: 0.02, draw: (sr, d) => {
    const make = (s: string): Sig => layer(sr, d, [filt(noise(sr, d, rng('rise' + s), (t) => (t / d) ** 1.4), sr, 'bp', xline([0, 350], [d, 9500]), 1.8), 1.5],
      [filt(layer(sr, d, ...[1, 1.006, 1.498].map((m): [Sig, number] => [osc(sr, d, (t) => 110 * m * 8 ** (t / d), { wave: 'saw' }), 0.3])), sr, 'lp', xline([0, 300], [d, 9000]), 1.5), 0.8]);
    return [make('L'), make('R')].map((c) => amp(c, sr, (t) => (0.12 + 0.88 * (t / d) ** 1.5) * (1 - (0.35 + 0.35 * t / d) * (0.5 + 0.5 * Math.sin(TAU * (2 * t + 1.25 * t * t)))))) as Stereo;
  } },
  downlifter: { dur: 3.6, tail: 0.8, draw: (sr, d) => {
    const make = (s: string): Sig => layer(sr, d, [filt(noise(sr, d, rng('fall' + s), (t) => Math.exp(-t / 1.4)), sr, 'bp', xline([0, 9500], [d, 180]), 1.4), 1.6], [filt(osc(sr, d, xline([0, 1500], [d, 55]), { wave: 'saw', amp: (t) => Math.exp(-t / 1.1) }), sr, 'lp', xline([0, 7000], [d, 250])), 0.35]);
    return [make('L'), make('R')];
  } },
  'sub-drop': { dur: 3, tail: 0.6, draw: (sr, d) => drive(osc(sr, d, xline([0, 145], [0.25, 105], [2.6, 27]), { amp: ease([0, 0], [0.01, 1], [1.7, 0.9], [2.95, 0]) }), 2.4) },
  impact: { dur: 4, tail: 1, draw: (sr, d) => {
    const hit = layer(sr, d, [drive(kick(sr, 2.2, { f: 36, top: 170, sweep: 0.04, tau: 0.55, click: 1, clickF: 1800 }), 2.4), 1], [plateHit(sr, 1.4, 'imp', 130, 14, 1.1), 0.4], [filt(noise(sr, 0.6, rng('imp'), ad(0.001, 0.08)), sr, 'lp', 5000), 0.9]);
    return inRoom(hit, sr, d, 2.4, 4, 0.45, 1.7);
  } },
  'reverse-cymbal': { dur: 2.2, tail: 0.01, draw: (sr, d) => amp(reverse(cymbal(sr, d, { lo: 450, hi: 13500, n: 56, t60: 4.5, noise: 1, noiseTau: 0.75, hp: 3500, seed: 'rev' })), sr, line([0, 0], [0.4, 0.6], [d, 1])) },
  siren: { dur: 3.4, tail: 0.4, draw: (sr, d) => {
    const f = (t: number): number => 620 * 2 ** (0.62 * Math.sin(TAU * (1.1 * t + 0.75 * t * t) - Math.PI / 2));
    const src = filt(osc(sr, 1.9, f, { wave: 'square', amp: ahr(0.02, 1.8, 0.06) }), sr, 'lp', 2600, 1.5);
    return echo(src, sr, d, 0.33, 0.52, 5, 1700);
  } },
  'crowd-cheer': { dur: 4.2, tail: 0.9, draw: (sr, d) => {
    const r = rng('cheer');
    const voices = [140, 230, 175, 290, 205, 330].map((f, i) => say(sr / 2, 2.6, { seed: 'c' + i, f: ease([0, f], [0.35, f * 1.75], [1.4, f * 1.6], [2.6, f * 0.9]), path: i % 2 ? [[0, 'u'], [2.6, 'u']] : [[0, 'i'], [0.25, 'ae'], [2.6, 'a']], amp: ease([0, 0], [0.12, 0.9], [1.5, 0.8], [2.55, 0]), breath: 0.25, rough: 0.2, jitter: 0.02, oq: 0.42, size: 1 + 0.1 * (i % 3) }));
    const bed = crowd(sr, d, voices, 5, r, 1.4);
    const roar = (s: string): Sig => layer(sr, d, [filt(noise(sr, d, rng('roar' + s), ease([0, 0.1], [0.5, 1], [2.4, 0.8], [d, 0]), 'pink'), sr, 'bp', 1250, 0.6), 1.7]);
    const whistle = (f: number): Sig => osc(sr, 0.55, ease([0, f], [0.18, f * 1.45], [0.3, f * 1.1], [0.55, f * 1.7]), { amp: ahr(0.03, 0.4, 0.1) });
    mix(bed[0], roar('L')); mix(bed[1], roar('R'));
    place(bed, whistle(1750), sr, 0.75, -0.6, 0.35); place(bed, whistle(2050), sr, 1.7, 0.7, 0.3);
    return bed;
  } },
  applause: { dur: 4.4, tail: 0.6, draw: (sr, d) => {
    const r = rng('applause');
    const bed = stereo(sr, d);
    const kinds = Array.from({ length: 12 }, (_, i) => clap(sr, 0.05, { f: pick(r, 750, 2300), q: 1.6, tau: 0.006, hits: [0, 0.002], seed: 'p' + i }));
    // Thirty-odd people, each keeping their own rough time.
    for (let p = 0; p < 34; p++) {
      const every = pick(r, 0.17, 0.29);
      const pan = pick(r, -0.95, 0.95);
      const g = pick(r, 0.25, 1);
      const quit = pick(r, 2.6, d - 0.1);
      for (let t = p === 0 ? 0 : r() * 0.45; t < quit; t += every * pick(r, 0.9, 1.1)) place(bed, kinds[Math.floor(r() * 12)], sr, t, pan, g * pick(r, 0.7, 1) * clamp((quit - t) * 1.5, 0.15, 1));
    }
    const [l, rr] = room(bed[0], sr, d, 0.8);
    mix(bed[0], l, 1, 0, 0.35); mix(bed[1], rr, 1, 0, 0.35);
    return bed;
  } },
  hey: { dur: 0.85, tail: 0.15, draw: (sr, d) => {
    const bed = stereo(sr, d);
    const r = rng('hey');
    [128, 146, 165, 196, 247, 294].forEach((f, i) => place(bed, shout(sr, f * 1.15, i, [[0, 'ae'], [0.12, 'e'], [0.45, 'i']], 0.55, 1 + 0.05 * i), sr, i ? r() * 0.028 : 0, (i % 2 ? 1 : -1) * (0.2 + i * 0.12), 0.8));
    const [l, rr] = room(bed[0], sr, d, 0.5, 0.3, 0.7);
    mix(bed[0], l, 1, 0, 0.4); mix(bed[1], rr, 1, 0, 0.4);
    return bed;
  } },
  'vinyl-stop': { dur: 1.6, tail: 0.1, draw: (sr, d) => {
    const len = 1.2;
    const loop = layer(sr, len, ...[50, 57, 60, 65, 69].map((m): [Sig, number] => [filt(osc(sr, len, mtof(m), { wave: 'saw' }), sr, 'lp', 2400), 0.22]), [osc(sr, len, mtof(38)), 0.4],
      [kick(sr, 0.4, { f: 52, top: 180, sweep: 0.02, tau: 0.1 }), 0.8, 0], [snare(sr, 0.3, { f: 190 }), 0.6, 0.3], [head(sr, 0.2, 260, { tau: 0.04 }), 0.4, 0.45], [kick(sr, 0.4, { f: 52, top: 180, sweep: 0.02, tau: 0.1 }), 0.8, 0.6]);
    const speed = (t: number): number => (t < 0.22 ? 1 : Math.max(0, 1 - (t - 0.22) / 1.25) ** 1.5);
    return amp(varispeed(loop, sr, d, speed), sr, (t) => clamp(speed(t) * 7, 0, 1));
  } },
};
