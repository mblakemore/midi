/** Rules of Signal Lost: the band, tones that lock, torn melodies, morse, a switchboard and a radio beam. Pure and seeded. */
import type { Rng } from '../../../music/rng';
import type { Difficulty, Stars } from '../../types';

export type ChapterId = 'shift' | 'box' | 'key' | 'lark' | 'last';
const clamp = (v: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));
export const hard = (d: Difficulty): 0 | 1 | 2 => ({ chill: 0, normal: 1, expert: 2 } as const)[d];

/* ---------- the band ---------- */
export const BAND = { lo: 3, hi: 9 }, FINE = 0.1;
/** Megahertz. The fine knob covers more than one step of the coarse one, so every place can be reached. */
export const freqOf = (k1: number, k2: number): number => BAND.lo + clamp(k1) * (BAND.hi - BAND.lo) + (clamp(k2) - 0.5) * 2 * FINE;
export interface Station { f: number; /** Half width in MHz: how forgiving it is. */ width: number; /** Best place of the filter fader, when it matters. */ cut?: number; /** Weak: needs gain. */ weak?: boolean }
export interface Reading { off: number; /** 0..1, how near the needle is. */ near: number; /** 0..1, how well it can be understood. */ clear: number; /** What still stands in the way. */ need: 'tune' | 'fine' | 'filter' | 'gain' | null }
export function read(s: Station, freq: number, filter: number, gain: number): Reading {
  const off = freq - s.f, tuned = Math.exp(-((off / s.width) ** 2) * 0.7), near = clamp(1 - Math.abs(off) / (s.width * 9 + 0.12));
  const cut = s.cut === undefined ? 1 : clamp(1.25 - Math.max(0, Math.abs(filter - s.cut) - 0.08) * 3.4), loud = !s.weak ? 1 : gain < 0.45 ? 0.35 + gain * 0.9 : gain > 0.88 ? 0.72 : 1;
  const clear = tuned * Math.min(1, cut) * loud;
  return { off, near, clear, need: clear > LOCK ? null : tuned < LOCK + 0.06 ? (Math.abs(off) > FINE ? 'tune' : 'fine') : cut < loud ? 'filter' : 'gain' };
}
export const LOCK = 0.74;
/** Stations with room between them. */
export function scatter(rng: Rng, count: number): number[] {
  const out: number[] = [];
  for (let tries = 0; out.length < count && tries < 4000; tries++) { const f = Math.round(rng.range(3.35, 8.65) * 100) / 100; if (out.every((o) => Math.abs(o - f) > 0.55)) out.push(f); }
  return out;
}

/* ---------- numbers ---------- */
/** Three digits that name a place on the band: 5, 2, 7 is 5.27. No zeros, because a zero cannot be counted. */
export const digits = (rng: Rng): number[] => [rng.int(3, 8), rng.int(1, 9), rng.int(1, 9)];
export const toFreq = (d: number[]): number => d[0] + d[1] / 10 + d[2] / 100;

/* ---------- two tones on the scope ---------- */
export interface Interval { up: number; down: number; name: string }
export const INTERVALS: Interval[] = [{ up: 1, down: 1, name: 'the same note' }, { up: 3, down: 2, name: 'a fifth above' }, { up: 2, down: 1, name: 'an octave above' }, { up: 5, down: 4, name: 'a third above' }];
export const intervals = (rng: Rng, d: Difficulty): Interval[] => [INTERVALS[0], ...(hard(d) === 0 ? [INTERVALS[2]] : hard(d) === 1 ? (rng.chance(0.5) ? [INTERVALS[1], INTERVALS[2]] : [INTERVALS[2], INTERVALS[1]]) : [INTERVALS[1], INTERVALS[3], INTERVALS[2]])];
/** Your oscillator, from just under the reference to over an octave above it. */
export const oscillator = (base: number, k1: number, k2: number): number => base * 2 ** (clamp(k1) * 1.5 - 0.22 + (clamp(k2) - 0.5) * 0.12);
export const cents = (f: number, base: number, i: Interval): number => 1200 * Math.log2(f / ((base * i.up) / i.down));
export const holdCents = (d: Difficulty): number => [26, 16, 9][hard(d)];

/* ---------- the torn melody ---------- */
/** Notes are steps 0..7 of one octave of C major. */
export const SCALE = [60, 62, 64, 65, 67, 69, 71, 72], NAMES = ['C', 'D', 'E', 'F', 'G', 'A', 'B', 'C'];
/** Strips in playing order. Each begins on the note that the one before it ended on, and no other does. */
export function strips(rng: Rng, count: number): number[][] {
  const pool = [1, 2, 3, 4, 5, 6, 7], joints: number[] = [];
  while (joints.length < count) joints.push(pool.splice(rng.int(0, pool.length - 1), 1)[0]);
  joints.push(0);
  return joints.slice(0, -1).map((from, i) => {
    const to = joints[i + 1], all = SCALE.map((_, n) => n), a = rng.pick(all.filter((n) => n !== from && Math.abs(n - from) <= 3)), b = rng.pick(all.filter((n) => n !== a && n !== to && Math.abs(n - (a + to) / 2) <= 2.5));
    return [from, a, b, to];
  });
}
export const shuffled = <T,>(rng: Rng, list: T[]): T[] => { const out = [...list]; for (let i = out.length - 1; i > 0; i--) { const j = rng.int(0, i); [out[i], out[j]] = [out[j], out[i]]; } return out; };
export function shuffledStrips(rng: Rng, right: number[][]): number[][] { let out = shuffled(rng, right); if (out.every((s, i) => s === right[i])) out = [...out.slice(1), out[0]]; return out; }
/** How many strips from the start fit: the first one is the only one nobody leads into. */
export function fits(chosen: number[][], all: number[][]): number {
  for (let i = 0; i < chosen.length; i++) { const s = chosen[i], before = i ? chosen[i - 1][3] === s[0] : !all.some((o) => o !== s && o[3] === s[0]); if (!before) return i; }
  return chosen.length;
}
/** A phrase for eight note pads. */
export function phrase(rng: Rng, length: number): number[] {
  const out = [rng.int(0, 5)];
  while (out.length < length) { const n = clamp(out[out.length - 1] + rng.pick([-3, -2, -1, 1, 2, 3]), 0, 7); if (n !== out[out.length - 1]) out.push(n); }
  return out;
}

/* ---------- morse ---------- */
export const MORSE: Record<string, string> = { A: '.-', B: '-...', C: '-.-.', D: '-..', E: '.', F: '..-.', G: '--.', H: '....', I: '..', J: '.---', K: '-.-', L: '.-..', M: '--', N: '-.', O: '---', P: '.--.', Q: '--.-', R: '.-.', S: '...', T: '-', U: '..-', V: '...-', W: '.--', X: '-..-', Y: '-.--', Z: '--..' };
export const MESSAGES: string[][] = [['STAY', 'ON', 'AIR'], ['KEEP', 'THE', 'LAMP'], ['SNOW', 'HIDES', 'ME'], ['LOOK', 'NORTH'], ['I', 'HEAR', 'YOU'], ['LIGHT', 'IS', 'ON'], ['STILL', 'HERE'], ['WAIT', 'FOR', 'ME']];
export const REPLIES = ['HERE', 'SAFE', 'WARM', 'COME', 'YES'];
/** Twelve letters in order: all that the message needs, and some that look alike. */
export function letterSet(rng: Rng, words: string[]): string[] {
  const set = new Set(words.join('')), rest = shuffled(rng, Object.keys(MORSE).filter((c) => !set.has(c) && MORSE[c].length < 4));
  while (set.size < 12) set.add(rest.pop() as string);
  return [...set].sort();
}
/** Tones as start and length in units. Three units between letters. */
export function keyed(code: string): { at: number; long: number }[] { let t = 0; return [...code].map((c) => { const long = c === '-' ? 3 : 1, at = t; t += long + 1; return { at, long }; }); }
export const codeLength = (code: string): number => keyed(code).reduce((_, k) => k.at + k.long, 0);

/* ---------- the switchboard ---------- */
export const PARTIES = ['Pilot', 'Lighthouse', 'Ship'] as const;
/** Call signs as shapes: three or four notes each, easy to tell apart. */
export const SHAPES: { name: string; notes: number[] }[] = [{ name: 'climbing', notes: [0, 2, 4] }, { name: 'falling', notes: [4, 2, 0] }, { name: 'level', notes: [2, 2, 2] }, { name: 'a hop', notes: [0, 4, 0] }, { name: 'a dip', notes: [4, 0, 4] }];
export const CALLS: { from: number; to: number; text: string }[] = [
  { from: 0, to: 1, text: 'Lark Two. I cannot see the coast.' }, { from: 1, to: 2, text: 'My lamp is lit. Can you hear an engine?' }, { from: 2, to: 0, text: 'Engine to the north. Turn to us, Lark.' }, { from: 0, to: 2, text: 'Ice on my wings. How far is land?' },
  { from: 2, to: 1, text: 'Nine miles. Lighthouse, ring your bell.' }, { from: 1, to: 0, text: 'Follow the tone, Lark. Somebody has you.' }, { from: 0, to: 1, text: 'There is a new voice at Kestrel. Kind hands.' }, { from: 1, to: 2, text: 'Keep the channel clear. Kestrel has the beam.' },
];
export function board(rng: Rng, d: Difficulty): { shapes: number[]; calls: typeof CALLS } { return { shapes: shuffled(rng, SHAPES.map((_, i) => i)).slice(0, 3), calls: CALLS.slice(0, [4, 6, 8][hard(d)]) }; }

/* ---------- the beam ---------- */
/** Where the beam lies, -1..1, one place for each leg, never close to the last one. */
export function legs(rng: Rng, d: Difficulty): number[] {
  const out: number[] = []; let last = 0;
  while (out.length < 3) { const v = Math.round(rng.range(-0.75, 0.75) * 100) / 100; if (Math.abs(v - last) > 0.35 && Math.abs(v - last) < 1.1) { out.push(v); last = v; } }
  return out.map((v) => v * [0.8, 1, 1][hard(d)]);
}
export const beamWidth = (d: Difficulty): number => [0.17, 0.115, 0.075][hard(d)];
/** Wind pushes harder on every leg. */
export const gust = (leg: number, t: number, d: Difficulty): number => Math.sin(t * 0.55 + leg * 2) * 0.05 * leg * [0.5, 1, 1.5][hard(d)];
/** Too far left you hear N (long short), too far right you hear A (short long), on the beam they melt into one tone. */
export const beamSide = (error: number, width: number): 'A' | 'N' | 'on' => (Math.abs(error) <= width ? 'on' : error > 0 ? 'A' : 'N');
/** Is A's tone sounding at this moment of its cycle? N fills every gap that A leaves. t in units, 8 to a turn. */
export const letterA = (t: number): boolean => { const u = ((t % 8) + 8) % 8; return u < 1.6 || (u >= 3.2 && u < 7.2); };

/* ---------- the wrong note ---------- */
/** Her tune, always the same nine notes. */
export const TUNE = [0, 2, 4, 5, 4, 2, 3, 1, 0];
/** The tune with one note moved far enough to hear. place is 1..9. */
export function spoil(rng: Rng, place: number): number[] {
  const out = [...TUNE], was = out[place - 1], around = [TUNE[place - 2], TUNE[place]], ways = [was + 3, was - 3, was + 4, was - 4, was + 2].filter((n) => n >= 0 && n <= 7 && !around.includes(n));
  out[place - 1] = ways.slice(0, 2)[rng.int(0, Math.min(1, ways.length - 1))]; return out;
}

/* ---------- the night's plan ---------- */
export interface Night { stations: Station[]; code: number[]; ivs: Interval[]; right: number[][]; torn: number[][]; answer: number[]; words: string[]; letters: string[]; reply: string; shapes: number[]; calls: typeof CALLS; legs: number[]; spoiled: number[][]; echoes: number[][] }
export function makeNight(id: ChapterId, d: Difficulty, rng: Rng): Night {
  const h = hard(d), f = scatter(rng, 3), code = digits(rng), right = strips(rng, 3 + h), words = rng.pick(MESSAGES), b = board(rng, d);
  // The place that the numbers lead to is not on top of another station.
  while (f.slice(0, 3).some((x) => Math.abs(x - toFreq(code)) < 0.4)) f.splice(0, 3, ...scatter(rng, 3));
  const width = [0.05, 0.03, 0.019][h], found: Station = { f: toFreq(code), width: width * 0.9 };
  const stations: Station[] = id === 'shift' ? [{ f: f[0], width: 0.085 }, { f: f[1], width }, { f: f[2], width, cut: rng.range(0.25, 0.42), weak: true }, found] : id === 'last' ? [{ f: f[0], width }, { ...found, cut: rng.range(0.22, 0.4), weak: true }] : [{ f: f[0], width, cut: h ? rng.range(0.25, 0.6) : undefined, weak: h > 0 }];
  return { stations, code, ivs: intervals(rng, d), right, torn: shuffledStrips(rng, right), answer: phrase(rng, 4 + h), words, letters: letterSet(rng, words), reply: rng.pick(REPLIES), shapes: b.shapes, calls: b.calls, legs: legs(rng, d), spoiled: code.map((p) => spoil(rng, p)), echoes: [0, 1, 2].map((i) => phrase(rng, 2 + h + i)) };
}
export const starsFor = (slips: number, hints: number, d: Difficulty): Stars => (slips + hints * 2 <= [5, 2, 1][hard(d)] ? 3 : slips + hints * 2 <= [14, 7, 5][hard(d)] ? 2 : 1);
