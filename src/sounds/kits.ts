/** Ten kits of sixteen pieces. Each kit is its own idea, not one kit with the knobs moved. */
import type { DrumPieceSynth } from '../types';
import { DRUM_PIECES } from './catalog';
import { shotSynth, type Shot } from './core';
import {
  chipEnv, clap, cowbell, cymbal, drop, dusty, fold, gateEnv, hat, head, hiss, kick, knock, lfsr, metal, plateHit, pots, shaker, snap, snare, syll, tambourine,
} from './drums';
import {
  ad, amp, crush, drive, ease, filt, glottis, inRoom, layer, line, mix, modal, noise, osc, peakEq, pick, rng, room, silence, tract, varispeed, xline,
  type Sig, type Stereo,
} from './dsp';

type Piece = Shot & { name?: string };
type Kit = Record<string, Piece>;

/* ---------- 808 ---------- */
const conga808 = (sr: number, dur: number, f: number): Sig => osc(sr, dur, (t) => f * (1 + 0.12 * Math.exp(-t / 0.02)), { amp: ad(0.0008, dur * 0.17) });
const k808: Kit = {
  kick: { dur: 1.3, tail: 0.2, draw: (sr, d) => kick(sr, d, { f: 47, top: 130, sweep: 0.014, tau: 0.3, click: 0.18, clickF: 1800, drive: 1.3 }) },
  rim: { dur: 0.12, draw: (sr, d) => knock(sr, d, [[1667, 0.8, 0.03], [455, 0.7, 0.05]], 0.4) },
  snare: { dur: 0.35, draw: (sr, d) => snare(sr, d, { f: 176, tone: 0.75, toneTau: 0.06, noise: 0.5, noiseTau: 0.06, lo: 1500, hi: 8000, drop: 0.12, crack: 0.2 }) },
  clap: { dur: 0.45, draw: (sr, d) => clap(sr, d, { f: 1050, tau: 0.08 }) },
  snare2: { dur: 0.45, name: 'Snappy Snare', draw: (sr, d) => snare(sr, d, { f: 210, tone: 0.45, toneTau: 0.04, noise: 0.95, noiseTau: 0.1, lo: 2400, hi: 12000, drop: 0.1, crack: 0.3 }) },
  tomlow: { dur: 0.8, draw: (sr, d) => layer(sr, d, [conga808(sr, d, 82)], [filt(noise(sr, d, rng('t'), ad(0.001, 0.06), 'pink'), sr, 'lp', 500), 0.3]) },
  hatclosed: { dur: 0.12, draw: (sr, d) => hat(sr, d, { tau: 0.018, scale: 1, noise: 0, bp: 7600, hp: 5800 }) },
  tommid: { dur: 0.65, draw: (sr, d) => layer(sr, d, [conga808(sr, d, 124)], [filt(noise(sr, d, rng('t'), ad(0.001, 0.05), 'pink'), sr, 'lp', 700), 0.3]) },
  shaker: { dur: 0.1, name: 'Maracas', draw: (sr, d) => filt(noise(sr, d, rng('mar'), ad(0.007, 0.012)), sr, 'bp', 4600, 1.1) },
  tomhigh: { dur: 0.55, draw: (sr, d) => layer(sr, d, [conga808(sr, d, 172)], [filt(noise(sr, d, rng('t'), ad(0.001, 0.04), 'pink'), sr, 'lp', 900), 0.3]) },
  hatopen: { dur: 0.6, draw: (sr, d) => hat(sr, d, { tau: 0.13, scale: 1, noise: 0, bp: 7600, hp: 5800 }) },
  perc1: { dur: 0.32, name: 'Conga', draw: (sr, d) => conga808(sr, d, 305) },
  perc2: { dur: 0.1, name: 'Claves', draw: (sr, d) => knock(sr, d, [[2500, 1, 0.055]], 0.1) },
  crash: { dur: 1.9, tail: 0.3, draw: (sr, d) => layer(sr, d, [filt(metal(sr, d, 1, ad(0.001, 0.32)), sr, 'bp', 3400, 0.8), 0.8], [filt(metal(sr, d, 1, ad(0.001, 0.5)), sr, 'hp', 7000), 0.9]) },
  cowbell: { dur: 0.5, draw: (sr, d) => cowbell(sr, d) },
  ride: { dur: 1.2, tail: 0.2, draw: (sr, d) => layer(sr, d, [filt(metal(sr, d, 1.5, ad(0.001, 0.22)), sr, 'bp', 5200, 1.6), 1], [modal(sr, d, [[3150, 0.2, 0.7]])]) },
};

/* ---------- 909 ---------- */
const tom909 = (sr: number, d: number, f: number): Sig => layer(sr, d,
  [osc(sr, d, (t) => f * (1 + 0.85 * Math.exp(-t / 0.025)), { wave: 'tri', amp: ad(0.0008, d * 0.2) })],
  [osc(sr, d, (t) => f * 1.5 * (1 + 0.7 * Math.exp(-t / 0.02)), { amp: ad(0.0008, d * 0.12) }), 0.4],
  [filt(noise(sr, 0.05, rng('909t'), ad(0.0004, 0.008)), sr, 'lp', 4000), 0.5]);
/** Low-bit sampled cymbals, as in the original machine. */
const rom = (x: Sig, sr: number): Sig => filt(crush(x, sr, 30000, 6), sr, 'hp', 3500);
const k909: Kit = {
  kick: { dur: 0.6, draw: (sr, d) => kick(sr, d, { f: 51, top: 290, sweep: 0.02, tau: 0.13, hold: 0.045, click: 0.75, clickF: 3600, drive: 2.1 }) },
  rim: { dur: 0.1, draw: (sr, d) => drive(knock(sr, d, [[500, 0.7, 0.03], [830, 0.8, 0.035], [1120, 0.5, 0.025]], 0.7), 2.5) },
  snare: { dur: 0.4, draw: (sr, d) => snare(sr, d, { f: 188, wave: 'tri', tone: 0.75, toneTau: 0.055, noise: 0.85, noiseTau: 0.085, lo: 700, hi: 9500, drop: 0.7, crack: 0.7, drive: 1.4 }) },
  clap: { dur: 0.5, draw: (sr, d) => clap(sr, d, { f: 1500, q: 0.9, tau: 0.1, hits: [0, 0.009, 0.018, 0.028], tail: 0.7, seed: '909' }) },
  snare2: { dur: 0.55, name: 'Snare Roller', draw: (sr, d) => snare(sr, d, { f: 235, wave: 'tri', tone: 0.6, toneTau: 0.09, noise: 1, noiseTau: 0.13, lo: 1200, hi: 11000, drop: 0.5, crack: 0.9, drive: 2 }) },
  tomlow: { dur: 0.7, draw: (sr, d) => tom909(sr, d, 78) },
  hatclosed: { dur: 0.12, draw: (sr, d) => rom(hat(sr, d, { tau: 0.03, scale: 3.4, noise: 1.8, bp: 11000, hp: 7500, seed: '909h' }), sr) },
  tommid: { dur: 0.6, draw: (sr, d) => tom909(sr, d, 118) },
  shaker: { dur: 0.13, draw: (sr, d) => shaker(sr, d, 8800, 0.03, 0.02, '909s') },
  tomhigh: { dur: 0.5, draw: (sr, d) => tom909(sr, d, 165) },
  hatopen: { dur: 0.55, draw: (sr, d) => rom(hat(sr, d, { tau: 0.17, scale: 3.4, noise: 1.8, bp: 11000, hp: 7500, seed: '909h' }), sr) },
  perc1: { dur: 0.3, name: 'Tambourine', draw: (sr, d) => tambourine(sr, d, '909tb', 0.05) },
  perc2: { dur: 0.35, name: 'Rave Stab', draw: (sr, d) => filt(layer(sr, d,
    ...[220, 261.6, 329.6, 392].map((f): [Sig, number] => [osc(sr, d, f, { wave: 'saw', amp: ad(0.001, 0.09) }), 0.4])), sr, 'lp', drop(6500, 700, 0.3), 1.6) },
  crash: { dur: 1.8, tail: 0.3, draw: (sr, d) => rom(cymbal(sr, d, { lo: 2600, hi: 13000, t60: 1.9, noise: 1.1, noiseTau: 0.4, hp: 5000, seed: '909c' }), sr) },
  cowbell: { dur: 0.35, draw: (sr, d) => cowbell(sr, d, 587, 845, 0.06) },
  ride: { dur: 1.4, tail: 0.3, draw: (sr, d) => rom(cymbal(sr, d, { lo: 3200, hi: 11000, n: 26, t60: 1.7, noise: 0.25, seed: '909r', ping: [[5230, 1.1, 0.8], [3480, 0.8, 1]] }), sr) },
};

/* ---------- acoustic ---------- */
const garage = (x: Sig, sr: number, d: number, wet = 0.35, t = 0.35): Stereo => inRoom(x, sr, d, wet, t, 0.45, 0.55);
const acoustic: Kit = {
  kick: { dur: 0.55, draw: (sr, d) => garage(layer(sr, d,
    [osc(sr, d, (t) => 58 + 62 * Math.exp(-t / 0.018), { amp: ad(0.001, 0.09) }), 1],
    [modal(sr, d, [[98, 0.35, 0.22], [147, 0.2, 0.14], [212, 0.12, 0.1]])],
    [filt(noise(sr, 0.04, rng('beater'), ad(0.0005, 0.005)), sr, 'bp', 2300, 0.8), 1.1],
    [filt(noise(sr, d, rng('shell'), ad(0.001, 0.03)), sr, 'lp', 450), 0.6]), sr, d, 0.22, 0.3) },
  rim: { dur: 0.25, name: 'Cross Stick', draw: (sr, d) => garage(knock(sr, 0.15, [[410, 0.5, 0.05], [1050, 0.9, 0.05], [1730, 0.7, 0.04], [2900, 0.3, 0.025]], 0.6), sr, d) },
  snare: { dur: 0.5, draw: (sr, d) => garage(layer(sr, d,
    [head(sr, d, 192, { tau: 0.055, drop: 0.12, ring: 0.8, stick: 0.8, stickF: 3500 })],
    [peakEq(filt(noise(sr, d, rng('wires'), (t) => ad(0.0015, 0.075)(t) + 0.4 * ad(0.0005, 0.01)(t)), sr, 'hp', 1400), sr, 4600, 1.2, 1), 0.6]), sr, d, 0.4, 0.4) },
  clap: { dur: 0.45, draw: (sr, d) => garage(clap(sr, 0.3, { f: 1350, q: 1, tau: 0.028, hits: [0, 0.007, 0.016, 0.019], seed: 'hands' }), sr, d, 0.5) },
  snare2: { dur: 0.6, name: 'Rimshot', draw: (sr, d) => garage(drive(layer(sr, d,
    [head(sr, d, 236, { tau: 0.09, drop: 0.08, ring: 1.3, stick: 1.3, stickF: 4200 })],
    [modal(sr, d, [[890, 0.7, 0.16], [1420, 0.4, 0.1]])],
    [filt(noise(sr, d, rng('wires2'), ad(0.001, 0.06)), sr, 'hp', 2200), 0.5]), 1.6), sr, d, 0.5, 0.45) },
  tomlow: { dur: 0.95, tail: 0.2, draw: (sr, d) => garage(head(sr, d, 84, { tau: 0.21, drop: 0.16, stick: 0.45 }), sr, d, 0.25) },
  hatclosed: { dur: 0.13, draw: (sr, d) => cymbal(sr, d, { lo: 3300, hi: 14500, n: 40, t60: 0.09, noise: 0.8, noiseTau: 0.014, hp: 6500, seed: 'ahat' }) },
  tommid: { dur: 0.8, tail: 0.15, draw: (sr, d) => garage(head(sr, d, 121, { tau: 0.17, drop: 0.15, stick: 0.45 }), sr, d, 0.25) },
  shaker: { dur: 0.16, draw: (sr, d) => shaker(sr, d, 5200, 0.035, 0.022, 'egg') },
  tomhigh: { dur: 0.65, tail: 0.12, draw: (sr, d) => garage(head(sr, d, 168, { tau: 0.13, drop: 0.14, stick: 0.5 }), sr, d, 0.25) },
  hatopen: { dur: 0.75, draw: (sr, d) => cymbal(sr, d, { lo: 3000, hi: 14500, n: 48, t60: 0.75, noise: 0.8, noiseTau: 0.13, hp: 5500, seed: 'ahat' }) },
  perc1: { dur: 0.4, name: 'Tambourine', draw: (sr, d) => tambourine(sr, d, 'atamb', 0.08) },
  perc2: { dur: 0.2, name: 'Wood Block', draw: (sr, d) => garage(knock(sr, 0.15, [[1020, 1, 0.07], [1570, 0.5, 0.045], [2480, 0.25, 0.03]], 0.3), sr, d) },
  crash: { dur: 2.6, tail: 0.5, draw: (sr, d) => cymbal(sr, d, { lo: 420, hi: 14000, n: 64, t60: 4.5, noise: 0.9, noiseTau: 0.45, hp: 3800, seed: 'acrash', swell: 0.03 }) },
  cowbell: { dur: 0.4, draw: (sr, d) => garage(knock(sr, d, [[587, 1, 0.22], [863, 0.8, 0.18], [1440, 0.35, 0.1], [2230, 0.3, 0.08], [3510, 0.15, 0.05]], 0.6), sr, d, 0.2) },
  ride: { dur: 2, tail: 0.4, draw: (sr, d) => cymbal(sr, d, { lo: 700, hi: 12000, n: 40, t60: 3.4, noise: 0.18, noiseTau: 0.25, seed: 'aride', ping: [[3140, 1, 0.5], [4870, 0.8, 0.4], [860, 0.35, 1.2]] }) },
};

/* ---------- trap ---------- */
const trap: Kit = {
  kick: { dur: 1.9, name: 'Long 808', tail: 0.35, draw: (sr, d) => filt(fold(kick(sr, d, { f: 41, top: 220, sweep: 0.011, tau: 0.5, hold: 0.12, click: 0.45, clickF: 4200 }), 1.9), sr, 'lp', 5000) },
  rim: { dur: 0.09, draw: (sr, d) => knock(sr, d, [[1850, 1, 0.022], [2760, 0.8, 0.016]], 1, 'trim') },
  snare: { dur: 0.32, draw: (sr, d) => layer(sr, d,
    [snare(sr, d, { f: 262, tone: 0.6, toneTau: 0.035, noise: 1.1, noiseTau: 0.055, lo: 2200, hi: 15000, drop: 1, crack: 1, drive: 2.4 })],
    [clap(sr, d, { f: 1900, tau: 0.04, hits: [0, 0.008], seed: 'ts' }), 0.5]) },
  clap: { dur: 0.6, name: 'Stacked Clap', draw: (sr, d) => inRoom(layer(sr, d, [clap(sr, d, { f: 1700, q: 0.7, tau: 0.05, hits: [0, 0.006, 0.014, 0.024, 0.036], seed: 'tc' })], [snap(sr, d, 2600), 0.6, 0.012]), sr, d, 0.5, 0.5, 0.2, 0.7) },
  snare2: { dur: 0.3, name: 'Pitched Snare', draw: (sr, d) => snare(sr, d, { f: 410, wave: 'tri', tone: 0.9, toneTau: 0.05, noise: 0.7, noiseTau: 0.035, lo: 3500, hi: 14000, drop: 0.35, crack: 0.8, drive: 1.8 }) },
  tomlow: { dur: 0.9, name: 'Low 808 Tom', draw: (sr, d) => drive(kick(sr, d, { f: 65, top: 170, sweep: 0.03, tau: 0.2, click: 0.2 }), 2.4) },
  hatclosed: { dur: 0.06, draw: (sr, d) => hat(sr, d, { tau: 0.009, scale: 4.1, noise: 0.8, bp: 11500, hp: 8800, seed: 'th' }) },
  tommid: { dur: 0.7, name: 'Mid 808 Tom', draw: (sr, d) => drive(kick(sr, d, { f: 98, top: 250, sweep: 0.03, tau: 0.16, click: 0.2 }), 2.4) },
  shaker: { dur: 0.09, draw: (sr, d) => shaker(sr, d, 10500, 0.012, 0.014, 'ts') },
  tomhigh: { dur: 0.55, name: 'High 808 Tom', draw: (sr, d) => drive(kick(sr, d, { f: 147, top: 380, sweep: 0.03, tau: 0.12, click: 0.2 }), 2.4) },
  hatopen: { dur: 0.42, draw: (sr, d) => amp(hat(sr, d, { tau: 0.2, scale: 4.1, noise: 0.8, bp: 10500, hp: 8000, seed: 'th' }), sr, gateEnv(0.33, 0.06)) },
  perc1: { dur: 0.25, name: 'Finger Snap', draw: (sr, d) => inRoom(snap(sr, 0.12, 2300), sr, d, 0.4, 0.25, 0.3, 0.4) },
  perc2: { dur: 0.4, name: 'Dark Bell', draw: (sr, d) => modal(sr, d, [[622, 1, 0.4], [1319, 0.5, 0.25], [1733, 0.6, 0.2], [2910, 0.3, 0.12]]) },
  crash: { dur: 2, tail: 0.4, draw: (sr, d) => filt(cymbal(sr, d, { lo: 1800, hi: 15000, t60: 1.8, noise: 1.4, noiseTau: 0.5, hp: 6500, seed: 'tcrash' }), sr, 'lp', xline([0, 18000], [2, 2500])) },
  cowbell: { dur: 0.45, name: 'Phonk Bell', draw: (sr, d) => drive(cowbell(sr, d, 740, 1108, 0.13), 3) },
  ride: { dur: 0.9, name: 'Dark Ride', draw: (sr, d) => cymbal(sr, d, { lo: 1500, hi: 6500, n: 18, t60: 0.9, noise: 0.15, seed: 'tride', ping: [[2330, 1, 0.5]] }) },
};

/* ---------- lo-fi ---------- */
const lofi: Kit = {
  kick: { dur: 0.4, draw: (sr, d) => dusty(kick(sr, d, { f: 54, top: 165, sweep: 0.02, tau: 0.075, click: 1.1, clickF: 1100 }), sr, 2300) },
  rim: { dur: 0.12, draw: (sr, d) => dusty(knock(sr, d, [[720, 1, 0.045], [1240, 0.5, 0.03]], 0.5), sr, 3500) },
  snare: { dur: 0.35, draw: (sr, d) => dusty(snare(sr, d, { f: 165, tone: 0.6, toneTau: 0.05, noise: 0.8, noiseTau: 0.055, lo: 500, hi: 4500, drop: 0.2, crack: 0.5 }), sr, 4200) },
  clap: { dur: 0.3, draw: (sr, d) => dusty(clap(sr, d, { f: 850, q: 1.1, tau: 0.04, hits: [0, 0.014, 0.025], seed: 'lc' }), sr, 3600) },
  snare2: { dur: 0.35, name: 'Brush', draw: (sr, d) => dusty(filt(noise(sr, d, rng('brush'), line([0, 0.5], [0.004, 1], [0.05, 0.45], [0.16, 0.5], [0.34, 0])), sr, 'bp', line([0, 2600], [0.3, 1700]), 0.7), sr, 5200) },
  tomlow: { dur: 0.5, draw: (sr, d) => dusty(head(sr, d, 88, { tau: 0.09, drop: 0.12, ring: 0.6 }), sr, 1600) },
  hatclosed: { dur: 0.09, draw: (sr, d) => dusty(hat(sr, d, { tau: 0.016, scale: 1.4, noise: 1, bp: 5200, hp: 3000, seed: 'lh' }), sr, 6200) },
  tommid: { dur: 0.42, draw: (sr, d) => dusty(head(sr, d, 124, { tau: 0.075, drop: 0.12, ring: 0.6 }), sr, 1900) },
  shaker: { dur: 0.18, draw: (sr, d) => dusty(shaker(sr, d, 3800, 0.05, 0.025, 'ls'), sr, 5500) },
  tomhigh: { dur: 0.36, draw: (sr, d) => dusty(head(sr, d, 172, { tau: 0.06, drop: 0.12, ring: 0.6 }), sr, 2300) },
  hatopen: { dur: 0.4, draw: (sr, d) => dusty(hat(sr, d, { tau: 0.09, scale: 1.4, noise: 1, bp: 5200, hp: 3000, seed: 'lh' }), sr, 6200) },
  perc1: { dur: 0.2, name: 'Lazy Snap', draw: (sr, d) => dusty(snap(sr, d, 1500), sr, 4200) },
  perc2: { dur: 0.16, name: 'Desk Knock', draw: (sr, d) => dusty(knock(sr, d, [[215, 1, 0.07], [395, 0.6, 0.05], [610, 0.3, 0.035]], 0.35), sr, 2800) },
  crash: { dur: 1.4, tail: 0.3, draw: (sr, d) => dusty(varispeed(cymbal(sr, d, { lo: 700, hi: 9000, t60: 1.6, noise: 0.8, noiseTau: 0.3, hp: 2500, seed: 'lcr' }), sr, d, (t) => 0.8 + 0.03 * Math.sin(t * 9)), sr, 4600) },
  cowbell: { dur: 0.25, name: 'Bottle', draw: (sr, d) => dusty(layer(sr, d, [modal(sr, d, [[880, 1, 0.13], [2210, 0.3, 0.05]])], [hiss(sr, d, 900, 6, ad(0.01, 0.04)), 1]), sr, 3800) },
  ride: { dur: 1, tail: 0.2, draw: (sr, d) => dusty(cymbal(sr, d, { lo: 900, hi: 6000, n: 22, t60: 1, noise: 0.2, seed: 'lr', ping: [[1980, 1, 0.45], [2870, 0.6, 0.35]] }), sr, 4600) },
};

/* ---------- synthwave ---------- */
const gated = (x: Sig, sr: number, d: number, hold: number, wet = 1.5): Stereo => {
  const [l, r] = room(x, sr, d, 2.4, 0.15, 1.5);
  return [l, r].map((c) => { const y = amp(c, sr, gateEnv(hold)); return mix(y.map((v) => v * wet), x); }) as Stereo;
};
/** Hexagonal electronic tom: long falling sine plus noise. */
const simmons = (sr: number, d: number, f: number): Sig => layer(sr, d,
  [osc(sr, d, (t) => f * (1 + 1.9 * Math.exp(-t / 0.09)), { wave: 'tri', amp: ad(0.0008, d * 0.24) })],
  [filt(noise(sr, 0.12, rng('sim'), ad(0.0005, 0.025)), sr, 'bp', 1800, 0.7), 0.7]);
const synthwave: Kit = {
  kick: { dur: 0.5, draw: (sr, d) => gated(kick(sr, d, { f: 56, top: 340, sweep: 0.013, tau: 0.1, click: 0.9, clickF: 2600, drive: 1.6 }), sr, d, 0.16, 0.45) },
  rim: { dur: 0.3, draw: (sr, d) => gated(knock(sr, 0.1, [[960, 1, 0.03], [1920, 0.6, 0.02]], 0.8), sr, d, 0.2, 1.4) },
  snare: { dur: 0.5, name: 'Gated Snare', draw: (sr, d) => gated(snare(sr, d, { f: 172, wave: 'tri', tone: 0.9, toneTau: 0.08, noise: 0.9, noiseTau: 0.07, lo: 500, hi: 9500, drop: 0.4, crack: 0.8, drive: 1.6 }), sr, d, 0.32, 2.2) },
  clap: { dur: 0.5, draw: (sr, d) => gated(clap(sr, 0.2, { f: 1250, tau: 0.04, hits: [0, 0.012, 0.024], seed: 'swc' }), sr, d, 0.3, 2) },
  snare2: { dur: 0.7, name: 'Stadium Snare', draw: (sr, d) => gated(snare(sr, d, { f: 142, wave: 'tri', tone: 1, toneTau: 0.12, noise: 1.1, noiseTau: 0.14, lo: 350, hi: 7000, drop: 0.7, crack: 0.5, drive: 2.2 }), sr, d, 0.52, 2.6) },
  tomlow: { dur: 1, tail: 0.1, draw: (sr, d) => gated(simmons(sr, d, 58), sr, d, 0.55, 0.8) },
  hatclosed: { dur: 0.1, draw: (sr, d) => hat(sr, d, { tau: 0.026, scale: 1.18, noise: 0.15, bp: 5600, hp: 4200, seed: 'swh' }) },
  tommid: { dur: 0.85, tail: 0.1, draw: (sr, d) => gated(simmons(sr, d, 88), sr, d, 0.48, 0.8) },
  shaker: { dur: 0.14, name: 'Cabasa', draw: (sr, d) => layer(sr, d, [shaker(sr, d, 7200, 0.008, 0.012, 'cab')], [shaker(sr, 0.09, 8200, 0.02, 0.018, 'cab2'), 0.8, 0.045]) },
  tomhigh: { dur: 0.7, tail: 0.1, draw: (sr, d) => gated(simmons(sr, d, 131), sr, d, 0.42, 0.8) },
  hatopen: { dur: 0.45, draw: (sr, d) => hat(sr, d, { tau: 0.12, scale: 1.18, noise: 0.15, bp: 5600, hp: 4200, seed: 'swh' }) },
  perc1: { dur: 0.45, name: 'Laser Tom', draw: (sr, d) => osc(sr, d, (t) => 90 + 2100 * Math.exp(-t / 0.055), { wave: 'tri', amp: ad(0.0008, 0.12) }) },
  perc2: { dur: 0.6, name: 'FM Block', draw: (sr, d) => gated(osc(sr, 0.2, 523, { amp: ad(0.0006, 0.035), pm: osc(sr, 0.2, 1831, { amp: ad(0.0005, 0.02, 0.5) }) }), sr, d, 0.4, 0.9) },
  crash: { dur: 1.9, tail: 0.3, draw: (sr, d) => inRoom(cymbal(sr, d, { lo: 700, hi: 9500, t60: 3, noise: 0.9, noiseTau: 0.36, hp: 2500, seed: 'swcr' }), sr, d, 0.5, 1.6, 0.2, 1.3) },
  cowbell: { dur: 0.35, name: 'Agogo', draw: (sr, d) => modal(sr, d, [[932, 1, 0.3], [2480, 0.45, 0.18], [1405, 0.3, 0.2], [4120, 0.2, 0.1]]) },
  ride: { dur: 1.3, tail: 0.25, draw: (sr, d) => osc(sr, d, 3520, { amp: ad(0.001, 0.25), pm: layer(sr, d, [osc(sr, d, 4983, { amp: ad(0.001, 0.3, 0.45) })], [osc(sr, d, 2217, { amp: ad(0.001, 0.12, 0.3) })]) }) },
};

/* ---------- 8-bit ---------- */
/** Triangle channel with its audible 4-bit staircase. */
const tri4 = (sr: number, d: number, f: (t: number) => number, a: (t: number) => number): Sig =>
  amp(osc(sr, d, (t) => f(Math.floor(t * 60) / 60), { wave: 'tri' }).map((v) => Math.round(v * 7.5) / 7.5), sr, a);
const pulse = (sr: number, d: number, f: (t: number) => number, a: (t: number) => number, pw = 0.25): Sig =>
  osc(sr, d, (t) => f(Math.floor(t * 60) / 60), { wave: 'square', pw, amp: a });
const chip: Kit = {
  kick: { dur: 0.24, draw: (sr, d) => layer(sr, d, [tri4(sr, d, (t) => 48 + 230 * 0.45 ** (t * 60), chipEnv(0.22, 1, 0.5))], [lfsr(sr, 0.02, 5000, 0.35)]) },
  rim: { dur: 0.05, draw: (sr, d) => pulse(sr, d, () => 1760, chipEnv(0.045), 0.125) },
  snare: { dur: 0.2, draw: (sr, d) => layer(sr, d, [lfsr(sr, d, 14000, chipEnv(0.19, 0.8, 1.4))], [tri4(sr, 0.07, (t) => 240 - 1200 * t, chipEnv(0.07)), 0.8]) },
  clap: { dur: 0.17, draw: (sr, d) => lfsr(sr, d, 9000, (t) => (t < 0.05 ? (Math.floor(t * 60) % 2 ? 0.15 : 1) : chipEnv(0.16, 1)(t))) },
  snare2: { dur: 0.3, draw: (sr, d) => lfsr(sr, d, (t) => 19000 - 45000 * t, chipEnv(0.29, 0.9, 1.2)) },
  tomlow: { dur: 0.28, draw: (sr, d) => tri4(sr, d, (t) => 160 * 0.93 ** (t * 60), chipEnv(0.27, 1, 0.6)) },
  hatclosed: { dur: 0.05, draw: (sr, d) => filt(lfsr(sr, d, 44000, chipEnv(0.045)), sr, 'hp', 4000) },
  tommid: { dur: 0.24, draw: (sr, d) => tri4(sr, d, (t) => 260 * 0.93 ** (t * 60), chipEnv(0.23, 1, 0.6)) },
  shaker: { dur: 0.09, draw: (sr, d) => filt(lfsr(sr, d, 30000, (t) => (t < 0.034 ? 0.35 : 0.8 * chipEnv(0.085)(t))), sr, 'hp', 5500) },
  tomhigh: { dur: 0.2, draw: (sr, d) => tri4(sr, d, (t) => 400 * 0.93 ** (t * 60), chipEnv(0.19, 1, 0.6)) },
  hatopen: { dur: 0.24, draw: (sr, d) => filt(lfsr(sr, d, 44000, chipEnv(0.23)), sr, 'hp', 4000) },
  perc1: { dur: 0.2, name: 'Blip', draw: (sr, d) => pulse(sr, d, (t) => (t < 0.05 ? 988 : 1319), chipEnv(0.19), 0.5) },
  perc2: { dur: 0.2, name: 'Zap', draw: (sr, d) => pulse(sr, d, (t) => 2600 * 0.72 ** (t * 60) + 90, chipEnv(0.19), 0.25) },
  crash: { dur: 0.9, draw: (sr, d) => lfsr(sr, d, (t) => 22000 - 14000 * t, chipEnv(0.88, 1, 1.6)) },
  cowbell: { dur: 0.16, draw: (sr, d) => layer(sr, d, [pulse(sr, d, () => 554, chipEnv(0.15), 0.5)], [pulse(sr, d, () => 831, chipEnv(0.15), 0.5)]) },
  ride: { dur: 0.35, draw: (sr, d) => lfsr(sr, d, 28000, chipEnv(0.34, 1, 1.4), true) },
};

/* ---------- industrial ---------- */
const industrial: Kit = {
  kick: { dur: 0.6, name: 'Piledriver', draw: (sr, d) => drive(layer(sr, d, [kick(sr, d, { f: 44, top: 380, sweep: 0.016, tau: 0.13, click: 1.2, clickF: 1700 })], [plateHit(sr, d, 'pd', 190, 9, 0.3), 0.18]), 3.6) },
  rim: { dur: 0.2, name: 'Bolt', draw: (sr, d) => plateHit(sr, d, 'bolt', 2100, 7, 0.14) },
  snare: { dur: 0.5, name: 'Sheet Snare', draw: (sr, d) => drive(layer(sr, d, [plateHit(sr, d, 'sheet', 310, 16, 0.35), 0.35], [noise(sr, d, rng('ish'), ad(0.0008, 0.06)), 0.7], [osc(sr, d, drop(420, 160, 0.05), { amp: ad(0.0008, 0.04) }), 0.7]), 2.6) },
  clap: { dur: 0.4, name: 'Staple Gun', draw: (sr, d) => layer(sr, d, [knock(sr, d, pots(rng('stap'), 1300, 8, 0.09), 2, 'st1')], [knock(sr, 0.2, pots(rng('stap2'), 1750, 8, 0.07), 1.5, 'st2'), 0.8, 0.042]) },
  snare2: { dur: 0.7, name: 'Pneumatic Snare', draw: (sr, d) => drive(layer(sr, d, [filt(noise(sr, d, rng('pn'), (t) => ad(0.0008, 0.03)(t) + 0.45 * ad(0.02, 0.14)(t)), sr, 'bp', xline([0, 5200], [0.5, 1500]), 0.8), 1.8], [plateHit(sr, d, 'pn', 240, 9, 0.25), 0.3]), 2) },
  tomlow: { dur: 1.1, name: 'Oil Drum', tail: 0.2, draw: (sr, d) => layer(sr, d, [head(sr, d, 71, { tau: 0.16, drop: 0.1, ring: 0.6, stick: 0.8 })], [plateHit(sr, d, 'oil', 228, 11, 0.9), 0.3]) },
  hatclosed: { dur: 0.09, name: 'Hiss Valve', draw: (sr, d) => crush(filt(noise(sr, d, rng('valve'), ad(0.0008, 0.016)), sr, 'bp', 6200, 1.6), sr, 19000, 5) },
  tommid: { dur: 0.9, name: 'Barrel', tail: 0.2, draw: (sr, d) => layer(sr, d, [head(sr, d, 108, { tau: 0.12, drop: 0.1, ring: 0.6, stick: 0.8 })], [plateHit(sr, d, 'bar', 341, 11, 0.7), 0.35]) },
  shaker: { dur: 0.25, name: 'Ratchet', draw: (sr, d) => { const y = silence(sr, d); for (let i = 0; i < 7; i++) mix(y, knock(sr, 0.03, pots(rng('ra' + i), 2700, 5, 0.03), 1, 'r' + i), sr, i * 0.026, 0.5 + 0.08 * i); return y; } },
  tomhigh: { dur: 0.7, name: 'Fire Bucket', draw: (sr, d) => layer(sr, d, [head(sr, d, 163, { tau: 0.08, drop: 0.1, ring: 0.6, stick: 0.8 })], [plateHit(sr, d, 'buck', 517, 11, 0.5), 0.4]) },
  hatopen: { dur: 0.55, name: 'Steam', draw: (sr, d) => crush(filt(noise(sr, d, rng('valve'), ease([0, 0.6], [0.01, 1], [0.3, 0.5], [0.55, 0])), sr, 'bp', line([0, 7000], [0.55, 4200]), 1.3), sr, 19000, 6) },
  perc1: { dur: 1.1, name: 'Anvil', tail: 0.2, draw: (sr, d) => knock(sr, d, [[1180, 0.8, 1.9], [2790, 1, 1.8], [3870, 0.8, 1.5], [5320, 0.6, 1], [7140, 0.5, 0.4], [9210, 0.3, 0.3]], 1.2, 'anvil') },
  perc2: { dur: 0.7, name: 'Chain Drop', draw: (sr, d) => { const r = rng('chain'); const y = silence(sr, d); for (let i = 0; i < 26; i++) mix(y, modal(sr, 0.08, pots(r, pick(r, 2200, 4800), 4, 0.06)), sr, r() ** 1.4 * 0.55, pick(r, 0.3, 1)); return y; } },
  crash: { dur: 2.2, name: 'Thunder Sheet', tail: 0.4, draw: (sr, d) => { const w = 7.3; return drive(layer(sr, d, [amp(plateHit(sr, d, 'tsheet', 90, 26, 2.2), sr, (t) => 1 + 0.45 * Math.sin(2 * Math.PI * w * t)), 0.4], [filt(noise(sr, d, rng('ts'), ad(0.002, 0.4)), sr, 'bp', 2400, 0.5), 0.8]), 1.7); } },
  cowbell: { dur: 0.7, name: 'Scaffold Pipe', draw: (sr, d) => knock(sr, d, [[412, 1, 0.6], [1136, 0.8, 0.45], [2227, 0.6, 0.3], [3682, 0.35, 0.2]], 0.7, 'pipe') },
  ride: { dur: 1.3, name: 'Brake Drum', tail: 0.25, draw: (sr, d) => knock(sr, d, [[873, 0.7, 1], [1493, 1, 2], [2267, 0.8, 1.4], [3311, 0.6, 0.6], [4483, 0.5, 0.5]], 0.9, 'brake') },
};

/* ---------- kitchen ---------- */
const cutlery = (sr: number, d: number, seed: string, count: number, spread: number, lo = 2400, hi = 7500): Sig => {
  const r = rng(seed);
  const y = silence(sr, d);
  for (let i = 0; i < count; i++) {
    const at = i === 0 ? 0 : spread * r() ** 1.5;
    const f = pick(r, lo, hi);
    mix(y, modal(sr, Math.min(0.5, d - at), [[f, 0.6, 0.28], [f * 1.83, 0.4, 0.18], [f * 2.71, 0.2, 0.1]]), sr, at, pick(r, 0.3, 1));
  }
  return y;
};
/** A knock on a vessel of water: the pitch sloshes. */
const waterPot = (sr: number, d: number, f: number): Sig => layer(sr, d,
  [osc(sr, d, (t) => f * (1 + 0.09 * Math.sin(38 * t) * Math.exp(-t / 0.25)), { amp: ad(0.0008, d * 0.2) })],
  [osc(sr, d, (t) => f * 2.42 * (1 + 0.06 * Math.sin(38 * t)), { amp: ad(0.0008, d * 0.11) }), 0.5],
  [osc(sr, d, (t) => f * 4.3 * (1 + 0.05 * Math.sin(38 * t)), { amp: ad(0.0008, d * 0.07) }), 0.35],
  [hiss(sr, 0.02, 2500, 0.8, ad(0.0003, 0.003), 'wp'), 0.8]);
const kitchen: Kit = {
  kick: { dur: 0.45, name: 'Fridge Door', draw: (sr, d) => layer(sr, d, [kick(sr, d, { f: 64, top: 120, sweep: 0.02, tau: 0.07, click: 0.3, clickF: 900 })], [cutlery(sr, 0.4, 'bottles', 5, 0.09, 1800, 3600), 0.13, 0.02], [filt(noise(sr, 0.1, rng('seal'), ad(0.001, 0.02)), sr, 'lp', 700), 0.7]) },
  rim: { dur: 0.09, name: 'Chopsticks', draw: (sr, d) => knock(sr, d, [[2150, 1, 0.026], [3420, 0.5, 0.018]], 0.4, 'chop') },
  snare: { dur: 0.42, name: 'Colander Smack', draw: (sr, d) => layer(sr, d, [modal(sr, d, pots(rng('col'), 480, 14, 0.24, 1.2), rng('colp')), 0.45], [filt(noise(sr, d, rng('colan'), ad(0.0008, 0.035)), sr, 'hp', 1500), 0.8]) },
  clap: { dur: 0.25, name: 'Oven Mitts', draw: (sr, d) => filt(clap(sr, d, { f: 520, q: 0.8, tau: 0.03, hits: [0, 0.009], seed: 'mitt' }), sr, 'lp', 1700) },
  snare2: { dur: 0.5, name: 'Baking Tray', draw: (sr, d) => amp(layer(sr, d, [modal(sr, d, pots(rng('tray'), 205, 18, 0.45, 1.21), rng('trayp')), 0.5], [noise(sr, 0.05, rng('tr'), ad(0.0005, 0.006)), 0.8]), sr, (t) => 1 + 0.5 * Math.sin(2 * Math.PI * 23 * t) * Math.exp(-t / 0.2)) },
  tomlow: { dur: 0.7, name: 'Stock Pot', draw: (sr, d) => waterPot(sr, d, 112) },
  hatclosed: { dur: 0.1, name: 'Fork Tick', draw: (sr, d) => knock(sr, d, [[6100, 1, 0.05], [8350, 0.7, 0.04], [10900, 0.4, 0.03]], 0.5, 'fork') },
  tommid: { dur: 0.6, name: 'Saucepan', draw: (sr, d) => waterPot(sr, d, 187) },
  shaker: { dur: 0.22, name: 'Cereal Box', draw: (sr, d) => { const r = rng('cereal'); const y = silence(sr, d); for (let i = 0; i < 60; i++) { const at = 0.19 * (0.5 + 0.5 * (r() - r())); mix(y, modal(sr, 0.012, [[pick(r, 1700, 5200), 1, 0.008]]), sr, at, r()); } return y; } },
  tomhigh: { dur: 0.5, name: 'Milk Pan', draw: (sr, d) => waterPot(sr, d, 290) },
  hatopen: { dur: 0.7, name: 'Sizzle', draw: (sr, d) => { const r = rng('siz'); const y = filt(noise(sr, d, r, ease([0, 1], [0.08, 0.5], [0.5, 0.3], [0.7, 0])), sr, 'hp', 4800); for (let i = 0; i < 40; i++) mix(y, modal(sr, 0.01, [[pick(r, 3500, 9000), 1, 0.006]]), sr, r() * 0.6, r() * 0.9); return y; } },
  perc1: { dur: 1, name: 'Spoon on Glass', draw: (sr, d) => knock(sr, d, [[1975, 1, 0.8], [4620, 0.45, 0.4], [7900, 0.2, 0.2]], 0.3, 'glass') },
  perc2: { dur: 0.25, name: 'Cork Pop', draw: (sr, d) => layer(sr, d, [osc(sr, d, (t) => 330 + 520 * (1 - Math.exp(-t / 0.02)), { amp: ad(0.0006, 0.022) })], [filt(noise(sr, d, rng('cork'), ad(0.001, 0.03)), sr, 'hp', 3000), 0.12]) },
  crash: { dur: 1.7, name: 'Cutlery Drawer', tail: 0.2, draw: (sr, d) => layer(sr, d, [cutlery(sr, d, 'drawer', 42, 0.95)], [cymbal(sr, d, { lo: 600, hi: 9000, n: 24, t60: 0.6, noise: 0.3, seed: 'lid' }), 0.5]) },
  cowbell: { dur: 0.35, name: 'Coffee Mug', draw: (sr, d) => knock(sr, d, [[1370, 1, 0.16], [3260, 0.6, 0.1], [1530, 0.5, 0.13], [5400, 0.3, 0.06]], 0.3, 'mug') },
  ride: { dur: 1.7, name: 'Pan Lid', tail: 0.3, draw: (sr, d) => amp(modal(sr, d, [[623, 1, 2.8], [627, 0.8, 2.6], [1490, 0.8, 2.1], [2540, 0.6, 1.5], [3790, 0.5, 0.6], [5230, 0.3, 0.4]], rng('lidp')), sr, (t) => 1 + 0.3 * Math.sin(2 * Math.PI * 6 * t)) },
};

/* ---------- beatbox ---------- */
const sing = (sr: number, d: number, f: number, tau: number): Sig => layer(sr, d,
  [syll(sr, d, (t) => f * (1 + 0.35 * Math.exp(-t / 0.03)), [[0, 'm'], [0.03, 'o'], [0.12, 'u'], [d, 'm']], ad(0.004, tau), 1, 'bom' + f)],
  [kick(sr, 0.1, { f: 90, top: 260, sweep: 0.01, tau: 0.02, click: 0.4, clickF: 1200 }), 0.6]);
const beatbox: Kit = {
  kick: { dur: 0.3, name: '"Buh"', draw: (sr, d) => layer(sr, d, [kick(sr, d, { f: 66, top: 210, sweep: 0.014, tau: 0.045, click: 0 }), 1], [syll(sr, d, drop(130, 70, 0.1), [[0, 'uh'], [0.1, 'u']], ad(0.001, 0.03), 1, 'buh'), 0.25], [hiss(sr, 0.07, 900, 0.6, ad(0.0005, 0.012), 'puff'), 1.2]) },
  rim: { dur: 0.09, name: '"K"', draw: (sr, d) => layer(sr, d, [hiss(sr, d, 1900, 2.2, ad(0.0004, 0.01), 'k'), 2], [hiss(sr, d, 4200, 1.5, ad(0.0004, 0.006), 'k2')]) },
  snare: { dur: 0.3, name: '"Pff"', draw: (sr, d) => layer(sr, d, [kick(sr, 0.12, { f: 150, top: 330, sweep: 0.01, tau: 0.02, click: 0.4 }), 0.6], [hiss(sr, d, 2600, 0.5, line([0, 0], [0.001, 1], [0.03, 0.6], [0.11, 0.35], [0.24, 0]), 'pf'), 1.7]) },
  clap: { dur: 0.3, name: '"Kch"', draw: (sr, d) => layer(sr, d, [hiss(sr, 0.05, 1700, 1.8, ad(0.0004, 0.009), 'kc'), 2], [hiss(sr, d, 3100, 1.2, line([0, 0], [0.012, 0.2], [0.03, 1], [0.12, 0.5], [0.26, 0]), 'ch'), 1.3]) },
  snare2: { dur: 0.32, name: '"Psh"', draw: (sr, d) => layer(sr, d, [hiss(sr, 0.03, 700, 0.8, ad(0.0004, 0.006), 'p'), 1.6], [hiss(sr, d, 2300, 1.5, line([0, 0], [0.01, 1], [0.12, 0.7], [0.3, 0]), 'sh'), 1.8], [syll(sr, 0.1, 210, [[0, 'uh']], ad(0.001, 0.02), 1, 'pv'), 0.3]) },
  tomlow: { dur: 0.5, name: '"Doom"', draw: (sr, d) => sing(sr, d, 82, 0.13) },
  hatclosed: { dur: 0.08, name: '"T"', draw: (sr, d) => layer(sr, d, [hiss(sr, d, 6800, 1.3, ad(0.0005, 0.013), 't'), 1.5], [hiss(sr, 0.01, 3600, 2, ad(0.0003, 0.002), 't2')]) },
  tommid: { dur: 0.42, name: '"Bom"', draw: (sr, d) => sing(sr, d, 123, 0.11) },
  shaker: { dur: 0.17, name: '"Chika"', draw: (sr, d) => layer(sr, d, [hiss(sr, 0.07, 3400, 1.4, ad(0.004, 0.016), 'c1'), 1.2], [hiss(sr, 0.06, 1800, 2.4, ad(0.0006, 0.011), 'c2'), 1.6, 0.085]) },
  tomhigh: { dur: 0.36, name: '"Bim"', draw: (sr, d) => sing(sr, d, 185, 0.09) },
  hatopen: { dur: 0.42, name: '"Tss"', draw: (sr, d) => layer(sr, d, [hiss(sr, d, 7600, 1.7, line([0, 0], [0.002, 1], [0.2, 0.55], [0.4, 0]), 'tss'), 1.7], [hiss(sr, 0.01, 3600, 2, ad(0.0003, 0.002), 't2')]) },
  perc1: { dur: 0.6, name: '"Wub"', draw: (sr, d) => tract(glottis(sr, d, 92, rng('wub'), { amp: ease([0, 0], [0.03, 1], [0.45, 0.9], [0.6, 0]), oq: 0.45 }), sr, [[0, 'u'], [0.12, 'a'], [0.24, 'u'], [0.36, 'a'], [0.52, 'm']], 0.95) },
  perc2: { dur: 0.12, name: 'Tongue Click', draw: (sr, d) => layer(sr, d, [osc(sr, d, (t) => 1150 + 900 * Math.exp(-t / 0.006), { amp: ad(0.0004, 0.012) })], [hiss(sr, 0.02, 2400, 2, ad(0.0003, 0.002), 'cl')]) },
  crash: { dur: 1.2, name: '"Kshhh"', draw: (sr, d) => layer(sr, d, [hiss(sr, 0.05, 1900, 1.8, ad(0.0004, 0.01), 'k'), 1.6], [hiss(sr, d, 3600, 0.8, line([0, 0], [0.012, 1], [0.3, 0.55], [1.18, 0]), 'kshh'), 1.6]) },
  cowbell: { dur: 0.18, name: '"Tok"', draw: (sr, d) => layer(sr, d, [osc(sr, d, (t) => 620 + 480 * Math.exp(-t / 0.012), { amp: ad(0.0004, 0.024) })], [hiss(sr, 0.02, 1500, 2, ad(0.0003, 0.003), 'tok'), 0.8]) },
  ride: { dur: 0.6, name: '"Ting"', draw: (sr, d) => layer(sr, d, [hiss(sr, 0.04, 6500, 1.4, ad(0.0005, 0.008), 'ti')], [syll(sr, d, 494, [[0, 'i'], [0.12, 'i'], [0.3, 'm']], ad(0.006, 0.12), 1.15, 'ting'), 0.9]) },
};

const RECIPES: Record<string, Kit> = { '808': k808, '909': k909, acoustic, trap, lofi, synthwave, chip, industrial, kitchen, beatbox };

export const kitPieces = new Map<string, DrumPieceSynth>();
for (const [kit, pieces] of Object.entries(RECIPES)) {
  for (const p of DRUM_PIECES) {
    const s = pieces[p.key];
    const id = 'kit:' + kit + ':' + p.note;
    kitPieces.set(id, { ...shotSynth(id, s), name: s.name ?? p.name, ...(p.choke ? { choke: p.choke } : {}) });
  }
}
