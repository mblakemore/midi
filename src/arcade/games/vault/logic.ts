/** Rules of the heist. No screen, no sound, no clock: only what the rooms need to know. */
import type { Rng } from '../../../music/rng';
import type { Difficulty, Stars } from '../../types';

export const byLevel = <T>(d: Difficulty, chill: T, normal: T, expert: T): T => (d === 'chill' ? chill : d === 'normal' ? normal : expert);
export function shuffled<T>(rng: Rng, items: readonly T[]): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) { const j = rng.int(0, i); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

/* ---------- how loud you are ---------- */
/** Suspicion rises with mistakes and cools with time. At 1 the alarm goes, except on chill. */
export class Heist {
  noise = 0; peak = 0; mistakes = 0; time = 0; caught = false; score = 0; combo = 0; best = 0;
  constructor(readonly difficulty: Difficulty, readonly par: number) {}
  slip(amount: number, mistake = true): void {
    if (mistake) { this.mistakes++; this.combo = 0; }
    this.noise = Math.min(1, this.noise + amount * byLevel(this.difficulty, 0.5, 1, 1.25));
    if (this.difficulty === 'chill') this.noise = Math.min(0.85, this.noise);
    this.peak = Math.max(this.peak, this.noise);
    if (this.noise >= 1) this.caught = true;
  }
  good(points: number): void { this.combo++; this.best = Math.max(this.best, this.combo); this.score += Math.round(points * (1 + Math.min(1, (this.combo - 1) * 0.1))); }
  pass(dt: number): void { this.time += dt; this.noise = Math.max(0, this.noise - dt * 0.007); }
  get quiet(): boolean { return this.peak < 0.4; }
  get quick(): boolean { return this.time <= this.par; }
  get clean(): boolean { return this.mistakes === 0; }
  /** One star each for quiet, quick and clean. Getting out with the goods is always worth one. */
  get stars(): Stars { return this.caught ? 0 : (Math.max(1, Number(this.quiet) + Number(this.quick) + Number(this.clean)) as Stars); }
}

/* ---------- 1. combination ---------- */
export const NOTCHES = 40;
/** lead: pitch climbs, and the side you hear it on is the way to go. warm: pitch only. decoy: two gates lie. deep: pitch sinks instead. */
export type TumblerKind = 'lead' | 'warm' | 'decoy' | 'deep';
export interface Tumbler { kind: TumblerKind; target: number; decoys: number[] }
export interface Click { /** Steps of the scale above the lowest click, 0..STEPS. */ step: number; /** -1 left, 0 middle or unknown, 1 right. */ side: number; gate: 'true' | 'false' | null }
export const STEPS = 12;
const REACH = 24;

export function makeTumblers(rng: Rng, d: Difficulty): Tumbler[] {
  const kinds: TumblerKind[] = byLevel(d, ['lead', 'lead', 'warm', 'warm'], ['lead', 'warm', 'decoy', 'deep', 'decoy'], ['lead', 'warm', 'decoy', 'deep', 'decoy', 'warm']);
  let last = NOTCHES / 2;
  return kinds.map((kind) => {
    const target = rng.pick(Array.from({ length: NOTCHES - 6 }, (_, i) => i + 3).filter((n) => Math.abs(n - last) >= 9));
    last = target;
    const decoys: number[] = [];
    if (kind === 'decoy') for (let i = 0; i < 2; i++) decoys.push(rng.pick(Array.from({ length: NOTCHES - 4 }, (_, k) => k + 2).filter((n) => Math.abs(n - target) >= 6 && decoys.every((x) => Math.abs(n - x) >= 6))));
    return { kind, target, decoys };
  });
}
export const notchAt = (axis: number): number => Math.min(NOTCHES - 1, Math.max(0, Math.round(axis * (NOTCHES - 1))));
export const axisAt = (notch: number): number => notch / (NOTCHES - 1);
export const tolerance = (d: Difficulty): number => byLevel(d, 1, 1, 0);
/** What the lock says when the dial passes a notch. */
export function clickAt(t: Tumbler, notch: number, tol: number): Click {
  const off = t.target - notch, d = Math.abs(off), near = Math.max(0, 1 - Math.max(0, d - tol) / REACH), climb = Math.round(near * near * STEPS);
  return { step: t.kind === 'deep' ? STEPS - climb : climb, side: t.kind === 'lead' && d > tol ? Math.sign(off) : 0, gate: d <= tol ? 'true' : t.decoys.some((x) => Math.abs(x - notch) <= tol) ? 'false' : null };
}

/* ---------- 2. laser hall ---------- */
/** low beam: jump. high beam: slide. clear: step. scan: do not move. */
export type Beam = 'low' | 'high' | 'clear' | 'scan';
export type Move = 'jump' | 'slide' | 'step' | 'still';
export const ANSWER: Record<Beam, Move> = { low: 'jump', high: 'slide', clear: 'step', scan: 'still' };
export interface Phrase { beats: number; gates: { at: number; beam: Beam }[] }
export function makeHall(rng: Rng, d: Difficulty): Phrase[] {
  const count = byLevel(d, 10, 15, 17), out: Phrase[] = [];
  for (let i = 0; i < count; i++) {
    // Meet one thing at a time, then mix.
    const pool: Beam[] = i === 0 ? ['clear', 'low'] : i === 1 ? ['clear', 'high'] : i === 2 ? ['low', 'high', 'clear'] : ['low', 'high', 'low', 'high', 'clear', 'scan'];
    const long = i >= count - byLevel(d, 2, 5, 6), beats = long ? 8 : 4, halves = d === 'expert' ? i >= 4 : d === 'normal' && i >= 6;
    const at: number[] = [];
    for (let b = 0; b < beats; b++) { at.push(b); if (halves && !long && b % 2 === 1 && b < beats - 1 && rng.chance(0.5)) at.push(b + 0.5); }
    let gates: Phrase['gates'];
    do {
      gates = at.map((x) => ({ at: x, beam: rng.pick(pool) }));
      // A scan needs a whole beat of stillness around it, and never opens a phrase.
      gates = gates.map((g, k) => (g.beam === 'scan' && (k === 0 || !Number.isInteger(g.at) || gates[k + 1]?.at === g.at + 0.5 || gates[k - 1].beam === 'scan') ? { ...g, beam: 'clear' as Beam } : g));
    } while (new Set(gates.map((g) => g.beam)).size < Math.min(2, new Set(pool).size) || gates.filter((g) => g.beam === 'scan').length > beats / 4 || (i === 3 && !gates.some((g) => g.beam === 'scan')));
    out.push({ beats, gates });
  }
  return out;
}

/* ---------- 3. the guard ---------- */
/** Scale steps of the whistle, or boots. Times in beats inside the phrase. */
export interface Call { kind: 'whistle' | 'boots'; notes: { at: number; step: number }[] }
export interface Round { calls: Call[]; /** How many whistle notes are in play. */ range: number }
const BOOTS: Record<1 | 2 | 3, number[][]> = {
  1: [[0, 1, 2, 3], [0, 1, 2, 2.5, 3], [0, 0.5, 1, 2, 3], [0, 1, 1.5, 2, 3], [0, 2, 2.5, 3]],
  2: [[0, 0.5, 1, 2, 2.5, 3], [0, 1, 1.5, 2.5, 3], [0, 0.5, 1.5, 2, 3], [0, 1.5, 2, 3, 3.5], [0, 0.5, 1, 2.5, 3]],
  3: [[0, 0.75, 1.5, 2, 3], [0, 0.5, 1.5, 2.5, 3, 3.5], [0, 0.75, 1.5, 2.5, 3], [0, 1, 1.5, 2.25, 3], [0, 0.5, 0.75, 1.5, 2, 3]],
};
const TIMES: Record<number, number[][]> = { 3: [[0, 1, 2], [0, 1.5, 2], [0, 0.5, 2]], 4: [[0, 1, 2, 3], [0, 0.5, 1, 2], [0, 1, 1.5, 2]], 5: [[0, 0.5, 1, 2, 3], [0, 1, 1.5, 2, 3], [0, 0.5, 1, 1.5, 2]], 6: [[0, 0.5, 1, 1.5, 2, 3], [0, 0.5, 1, 2, 2.5, 3]] };
function makeWhistle(rng: Rng, notes: number, range: number): Call {
  let steps: number[];
  // A tune: mostly small moves, at least three different notes when there is room, no trill of one note.
  do {
    steps = [rng.int(0, range - 1)];
    while (steps.length < notes) { const last = steps[steps.length - 1], leap = rng.chance(0.25) ? 3 : 2; steps.push(Math.min(range - 1, Math.max(0, last + rng.int(-leap, leap)))); }
  } while (new Set(steps).size < Math.min(3, notes) || steps.some((s, i) => i > 1 && s === steps[i - 1] && s === steps[i - 2]));
  const at = rng.pick(TIMES[notes]);
  return { kind: 'whistle', notes: steps.map((step, i) => ({ at: at[i], step })) };
}
export function makeRounds(rng: Rng, d: Difficulty): Round[] {
  const boots = (level: 1 | 2 | 3): Call => ({ kind: 'boots', notes: rng.pick(BOOTS[level]).map((at) => ({ at, step: 0 })) });
  const plan: [number, 0 | 1 | 2 | 3, number][] = byLevel<[number, 0 | 1 | 2 | 3, number][]>(d,
    [[0, 1, 4], [3, 0, 4], [0, 1, 4], [4, 0, 4], [3, 1, 4], [4, 1, 5]],
    [[0, 1, 4], [3, 0, 4], [0, 2, 4], [4, 0, 4], [3, 1, 4], [5, 0, 5], [4, 2, 5], [5, 2, 6]],
    [[4, 0, 5], [0, 2, 5], [5, 0, 5], [4, 2, 6], [0, 3, 6], [6, 0, 7], [5, 3, 7], [6, 3, 8]]);
  return plan.map(([whistle, level, range]) => ({ range, calls: [...(whistle ? [makeWhistle(rng, whistle, range)] : []), ...(level ? [boots(level)] : [])] }));
}
export const bootWindow = (d: Difficulty): number => byLevel(d, 0.24, 0.15, 0.11);

/* ---------- 4. harp ---------- */
export interface Harp { /** Pitches in the order they hang now. */ strings: number[]; par: number }
const MINOR = [0, 2, 3, 5, 7, 8, 10], ROOT = 50;
const inKey = (i: number) => ROOT + 12 * Math.floor(i / 7) + MINOR[i % 7];
export const isSorted = (s: readonly number[]): boolean => s.every((n, i) => i === 0 || s[i - 1] <= n);
/** The fewest swaps that sort it: the strings minus the loops in the order. */
export function fewestSwaps(s: readonly number[]): number {
  const goal = [...s].sort((a, b) => a - b), seen = new Set<number>();
  let loops = 0;
  for (let i = 0; i < s.length; i++) { if (seen.has(i)) continue; loops++; for (let k = i; !seen.has(k); k = goal.indexOf(s[k])) seen.add(k); }
  return s.length - loops;
}
export const swap = (s: readonly number[], a: number, b: number): number[] => s.map((n, i) => (i === a ? s[b] : i === b ? s[a] : n));
/** gap: wide leaps, scale steps, or half steps as well. */
function pitches(rng: Rng, count: number, gap: 'wide' | 'scale' | 'close'): number[] {
  if (gap === 'close') { const from = rng.int(52, 58); return shuffled(rng, Array.from({ length: 14 }, (_, i) => from + i)).slice(0, count); }
  const jump = gap === 'wide' ? 2 : 1, from = rng.int(0, gap === 'wide' ? 2 : 4);
  return Array.from({ length: count }, (_, i) => inKey(from + i * jump));
}
export function makeHarp(rng: Rng, count: number, gap: 'wide' | 'scale' | 'close'): Harp {
  const set = pitches(rng, count, gap);
  let strings: number[];
  do strings = shuffled(rng, set); while (fewestSwaps(strings) < Math.max(2, Math.floor(count * 0.6)));
  return { strings, par: fewestSwaps(strings) };
}
export function makeHarps(rng: Rng, d: Difficulty): Harp[] {
  return byLevel<[number, 'wide' | 'scale' | 'close'][]>(d, [[4, 'wide'], [5, 'wide'], [8, 'wide']], [[4, 'wide'], [6, 'scale'], [8, 'scale']], [[6, 'scale'], [8, 'scale'], [8, 'close']]).map(([n, gap]) => makeHarp(rng, n, gap));
}
/** A helpful pair: one swap that puts a string where it belongs for good. */
export function helpfulSwap(s: readonly number[]): [number, number] | null {
  const goal = [...s].sort((a, b) => a - b), i = s.findIndex((n, k) => n !== goal[k]);
  return i < 0 ? null : [i, s.indexOf(goal[i])];
}

/* ---------- 5. the big one ---------- */
export interface BigOne { dial: Tumbler[]; /** Two rounds of each. */ harps: Harp[]; codes: number[][]; alarms: number[][] }
export function makeBigOne(rng: Rng, d: Difficulty): BigOne {
  let last = NOTCHES / 2;
  const dial = byLevel<TumblerKind[]>(d, ['lead', 'lead'], ['lead', 'warm', 'deep'], ['lead', 'warm', 'deep', 'warm']).map((kind) => { const target = rng.pick(Array.from({ length: NOTCHES - 6 }, (_, i) => i + 3).filter((n) => Math.abs(n - last) >= 9)); last = target; return { kind, target, decoys: [] }; });
  const code = (n: number) => makeWhistle(rng, n, 4).notes.map((x) => x.step);
  return { dial, harps: [makeHarp(rng, 4, 'wide'), makeHarp(rng, 4, byLevel(d, 'wide', 'scale', 'close'))], codes: [code(byLevel(d, 3, 4, 5)), code(byLevel(d, 4, 5, 6))], alarms: Array.from({ length: 24 }, (_, i) => rng.pick(BOOTS[i < 3 || d === 'chill' ? 1 : i < 8 && d === 'normal' ? 1 : 2])) };
}

/* ---------- the goods ---------- */
export interface Loot { id: string; name: string; line: string }
export const LOOT: Loot[] = [
  { id: 'diamond', name: 'The Moon Diamond', line: 'It hums when the tide is high.' }, { id: 'violin', name: 'The Silent Stradella', line: 'Nobody living has heard it.' },
  { id: 'egg', name: 'The Winter Egg', line: 'Something inside it ticks.' }, { id: 'crown', name: 'The Paper King’s Crown', line: 'Two sizes too big. For anyone.' },
  { id: 'mask', name: 'The Laughing Mask', line: 'It was not smiling yesterday.' }, { id: 'cat', name: 'The Obsidian Cat', line: 'Purrs at midnight. Do not feed.' },
  { id: 'music', name: 'The Lost Ninth Page', line: 'Four bars nobody has ever played.' }, { id: 'clock', name: 'The Thirteen Hour Clock', line: 'Always one hour richer.' },
  { id: 'vase', name: 'The Whispering Vase', line: 'Hold it to your ear.' }, { id: 'key', name: 'The Key to the City', line: 'It fits the back door, too.' },
];
/** Something new when there is something new to find. */
export function pickLoot(rng: Rng, owned: readonly string[]): Loot {
  const fresh = LOOT.filter((l) => !owned.includes(l.id));
  return rng.pick(fresh.length ? fresh : LOOT);
}
