/** Rules of the garden: which loops the spirit sings, when a plant is right, and what a hint may say. Pure code. */
import type { Rng } from '../../../music/rng';
import type { NoteEvent } from '../../../types';
import type { Difficulty, Stars } from '../../types';
import type { PlantKind } from './plants';

export type Season = 'spring' | 'summer' | 'autumn' | 'winter';
export const SEASONS: Season[] = ['spring', 'summer', 'autumn', 'winter'];
/** One sound. A step holds 0 for nothing or 1..notes.length for how tall the plant is. */
export interface Voice { kind: PlantKind; name: string; emoji: string; instrument: string; notes: number[]; gain: number; long: number; /** What the spirit hums for it. */ hum: number }
export interface Part { voice: Voice; target: number[]; /** Already growing and right from the start. */ given: boolean[] }
export interface Puzzle { name: string; line: string; parts: Part[] }
export interface SeasonPlan { season: Season; steps: 12 | 16; bpm: number; chords: number[][]; puzzles: Puzzle[] }

const cells = (s: string) => [...s].map((c) => (c === '.' ? 0 : Number(c) || 1));
const count = (row: readonly number[]) => row.filter(Boolean).length;
const byLevel = <T>(d: Difficulty, a: T, b: T, c: T): T => (d === 'chill' ? a : d === 'normal' ? b : c);

const drum = (kind: PlantKind, name: string, emoji: string, kit: string, note: number, hum: number, gain = 0.85): Voice => ({ kind, name, emoji, instrument: 'kit:' + kit, notes: [note], gain, long: 0.4, hum });
const tune = (kind: PlantKind, name: string, emoji: string, synth: string, notes: number[], gain = 0.7, long = 1.6): Voice => ({ kind, name, emoji, instrument: 'synth:' + synth, notes, gain, long, hum: 0 });

/* ---------- pattern banks: each line is a loop that already grooves ---------- */
const BANK = {
  kick: ['x...x...x...x...', 'x...x...x..x....', 'x.....x.x.......', 'x..x....x.......', 'x.....x...x.....', 'x...x.....x.x...', 'x..x..x.....x...', 'x.......x.x.....'],
  snare: ['....x.......x...', '....x..x....x...', '....x.......x.x.', '....x....x..x...', '....x.......x..x', '..x...x.....x...'],
  hat: ['..x...x...x...x.', '..x...x...x.x.x.', '..x.x...x.x...x.', 'x.x...x.x.x...x.', '..x..xx...x...x.', '..x...x.x.x..x..'],
  pod: ['...x..x....x....', 'x..x..x.........', '..x..x....x.....', '.....x..x....x..', '......x..x....x.', '...x......x..x..'],
  bass: ['x.....x...x.....', 'x..x....x.......', 'x.......x..x....', 'x.....x.x.....x.', 'x..x..x.....x...'],
  chord: ['x.....x.........', '..x.......x.....', '....x.....x.....', 'x.........x.....', '......x.......x.'],
  melody4: ['x...x...x...x...', 'x...x.x.....x...', 'x.....x.x...x...', 'x...x.....x.x...'],
  melody5: ['x..x..x...x.x...', 'x.x...x.x...x...', 'x...x.x.x.....x.', 'x..x....x.x...x.'],
  answer: ['..x...x.....x...', '......x.x.....x.', '..x.....x..x....', '....x.x.......x.'],
  // Twelve steps: three against four, and room to breathe.
  threes: ['x..x..x..x..', '.x..x..x..x.', '..x..x..x..x'], fours: ['x...x...x...', '..x...x...x.', '...x...x...x', '.x...x...x..'],
  wBass: ['x.....x..x..', 'x....x......', 'x...x.....x.', 'x......x....'], wHat: ['..x.x....x..', '.x.x..x...x.', '..x..x.x....', '....x.x..x..'],
  wTune: ['x..x.x....x.', '..x.x...x.x.', 'x....x.x..x.', '.x..x..x.x..', 'x.x....x..x.'],
};
/** Rotating or nudging keeps a seed fresh without breaking the groove. */
function vary(rng: Rng, row: number[], chance: number, first = false): number[] {
  if (!rng.chance(chance)) return row;
  const out = [...row], on = out.flatMap((v, i) => (v && !(first && i === 0) ? [i] : [])), i = rng.pick(on.length ? on : [0]), to = i + rng.pick([-1, 1, 2]);
  if (!out[i] || to < 0 || to >= out.length || out[to] || (first && i === 0)) return row;
  out[to] = out[i]; out[i] = 0; return out;
}
/** Heights that sing: small steps, a turn, and not the same note throughout. */
export function sing(rng: Rng, row: number[], levels: number): number[] {
  const n = count(row); let h: number[];
  do { h = [rng.int(1, levels)]; while (h.length < n) { const last = h[h.length - 1]; h.push(Math.min(levels, Math.max(1, last + rng.pick([-2, -1, -1, 0, 1, 1, 2])))); } }
  while (new Set(h).size < Math.min(3, n, levels) || h.some((v, i) => i > 1 && v === h[i - 1] && v === h[i - 2]));
  let i = 0; return row.map((v) => (v ? h[i++] : 0));
}

const V = {
  spring: { cap: drum('cap', 'Mushroom', '🍄', 'lofi', 36, 48, 1), snap: drum('snap', 'Snapdragon', '🌺', 'lofi', 38, 60, 0.85), reed: drum('reed', 'Reeds', '🌾', 'lofi', 42, 76, 0.6) },
  summer: { cap: drum('cap', 'Mushroom', '🍄', '909', 36, 48, 0.95), snap: drum('snap', 'Snapdragon', '🌺', '909', 39, 60, 0.75), reed: drum('reed', 'Reeds', '🌾', '909', 46, 76, 0.42), gourd: tune('gourd', 'Gourd', '🎃', 'finger-bass', [43], 0.85, 1.4), pod: drum('pod', 'Rattle pods', '🫛', '808', 50, 81, 0.5), fern: tune('fern', 'Fern', '🌿', 'electric-piano', [67], 0.5, 1.5) },
  autumn: { bell: tune('bell', 'Bellflower', '🔔', 'marimba', [69, 72, 74, 76, 79], 0.8), star: tune('star', 'Starflower', '⭐', 'kalimba', [76, 79, 81, 84, 86], 0.75), gourd: tune('gourd', 'Gourd', '🎃', 'finger-bass', [33, 40, 43], 0.9, 1.8) },
  winter: { cap: drum('cap', 'Mushroom', '🍄', '808', 36, 48, 0.85), pod: drum('pod', 'Ice pods', '🫛', 'lofi', 37, 72, 0.7), reed: drum('reed', 'Reeds', '🌾', 'lofi', 44, 79, 0.75), gourd: tune('gourd', 'Gourd', '🎃', 'sub-bass', [38, 45], 0.8, 1.8), bell: tune('bell', 'Snowbell', '🔔', 'glockenspiel', [74, 77, 79, 81, 84], 0.6), star: tune('star', 'Frost star', '⭐', 'music-box', [74, 77, 79, 81, 84], 0.65) },
};
export const FREE: Voice[] = [V.spring.cap, V.spring.snap, V.spring.reed, V.summer.pod, tune('gourd', 'Gourd', '🎃', 'finger-bass', [36, 40, 43, 45], 0.9, 1.6), tune('fern', 'Fern', '🌿', 'electric-piano', [60], 0.5, 2), tune('bell', 'Bellflower', '🔔', 'marimba', [67, 69, 72, 74, 76], 0.75), tune('star', 'Starflower', '⭐', 'kalimba', [76, 79, 81, 84, 86], 0.7)];

export function makeSeason(rng: Rng, season: Season, d: Difficulty): SeasonPlan {
  const take = (bank: keyof typeof BANK, wild = 0.35, first = false) => vary(rng, cells(rng.pick(BANK[bank])), d === 'chill' ? 0 : d === 'normal' ? wild : wild * 1.8, first);
  const part = (voice: Voice, target: number[], help = 0): Part => { const on = target.flatMap((v, i) => (v ? [i] : [])), n = Math.min(on.length - 2, byLevel(d, help + 1, help, 0)); return { voice, target, given: target.map((v, i) => !!v && on.indexOf(i) < n) }; };
  const heights = (row: number[], voice: Voice, levels: number) => sing(rng, row, Math.min(levels, voice.notes.length));
  if (season === 'spring') { const v = V.spring; return { season, steps: 16, bpm: 92, chords: [[48, 55, 64, 67], [45, 52, 60, 64], [41, 53, 57, 60], [43, 50, 59, 62]], puzzles: [
    { name: 'First shoots', line: 'One sound. Where does it fall?', parts: [part(v.cap, take('kick', 0, true), 1)] }, { name: 'Snap!', line: 'The mushrooms stay. Now the snapdragons', parts: [part(v.snap, take('snare'))] }, { name: 'Whispering reeds', line: 'Quick and quiet, between the beats', parts: [part(v.reed, take('hat'), 1)] }] }; }
  if (season === 'summer') { const v = V.summer; return { season, steps: 16, bpm: 104, chords: [[43, 55, 59, 62], [40, 55, 59, 64], [48, 55, 60, 64], [50, 57, 62, 66]], puzzles: [
    { name: 'Two voices', line: 'Low and high. A changes the seed', parts: [part(v.cap, take('kick', 0.3, true), 1), part(v.snap, take('snare'))] }, { name: 'Roots and reeds', line: 'One walks, one skips', parts: [part(v.gourd, take('bass', 0.3, true)), part(v.reed, take('hat'), 1)] }, { name: 'Midsummer band', line: 'The off beats join in', parts: [part(v.pod, take('pod')), part(v.fern, take('chord'))] }] }; }
  if (season === 'autumn') { const v = V.autumn; return { season, steps: 16, bpm: 88, chords: [[45, 57, 60, 64], [41, 57, 60, 65], [48, 55, 60, 64], [43, 55, 59, 62]], puzzles: [
    { name: 'A tune in the wind', line: 'Tap again to grow higher', parts: [part(v.bell, heights(take('melody4', 0.2, true), v.bell, byLevel(d, 3, 3, 4)), 1)] }, { name: 'The answer', line: 'A second flower sings back', parts: [part(v.star, heights(take(d === 'chill' ? 'answer' : 'melody5', 0.2), v.star, byLevel(d, 3, 4, 5)))] }, { name: 'Deep roots', line: 'Low notes carry the high ones', parts: [part(v.gourd, heights(take('bass', 0.2, true), v.gourd, 3)), part(v.bell, heights(take('answer', 0.2), v.bell, byLevel(d, 3, 4, 5)))] }] }; }
  const v = V.winter; const threes = rng.pick(BANK.threes), fours = rng.pick(BANK.fours);
  return { season, steps: 12, bpm: 84, chords: [[50, 57, 62, 65], [46, 53, 62, 65], [41, 57, 60, 65], [48, 55, 60, 64]], puzzles: [
    { name: 'Three against four', line: 'The top row sleeps under ice', parts: [part(v.cap, cells(fours), 0), part(v.pod, cells(threes), 1)] }, { name: 'Long shadows', line: 'Listen to the gaps', parts: [part(v.gourd, heights(take('wBass', 0.3, true), v.gourd, 2)), part(v.reed, take('wHat'))] }, { name: 'Snow song', line: 'A tune with holes in it', parts: [part(v.bell, heights(take('wTune'), v.bell, byLevel(d, 3, 4, 5)), 1), part(v.star, heights(take('wBass', 0.4), v.star, byLevel(d, 3, 3, 4)))] }] };
}

/* ---------- the bed ---------- */
export interface Plot { level: number; /** Heard by the garden yet. */ judged: boolean; given: boolean }
export class Bed {
  plots: Plot[][]; wilts = 0; hints = 0;
  constructor(readonly puzzle: Puzzle) { this.plots = puzzle.parts.map((p) => p.target.map((level, i) => ({ level: p.given[i] ? level : 0, judged: p.given[i], given: p.given[i] }))); }
  /** One tap: seed, taller, taller, gone. Returns the new height. */
  tap(part: number, step: number): number {
    const p = this.plots[part]?.[step]; if (!p || p.given) return p?.level ?? 0;
    p.level = (p.level + 1) % (this.puzzle.parts[part].voice.notes.length + 1); p.judged = false; return p.level;
  }
  pull(part: number, step: number): boolean { const p = this.plots[part]?.[step]; if (!p || p.given || !p.level) return false; p.level = 0; p.judged = false; return true; }
  right(part: number, step: number): boolean { return this.plots[part][step].level > 0 && this.plots[part][step].level === this.puzzle.parts[part].target[step]; }
  /** The loop has reached this step: every new plant finds out whether it belongs. */
  judge(step: number): { part: number; right: boolean }[] {
    return this.plots.flatMap((row, part) => { const p = row[step]; if (!p?.level || p.judged) return []; p.judged = true; const right = this.right(part, step); if (!right) this.wilts++; return [{ part, right }]; });
  }
  get solved(): boolean { return this.puzzle.parts.every((p, i) => p.target.every((v, s) => this.plots[i][s].level === v)); }
  counts(part: number): { right: number; planted: number; want: number } { return { right: this.plots[part].filter((_, s) => this.right(part, s)).length, planted: this.plots[part].filter((p) => p.level).length, want: count(this.puzzle.parts[part].target) }; }
  /** A plot to look at: first something missing, then something wrong. */
  hint(prefer = 0): { part: number; step: number; level: number } | null {
    const order = [...(prefer < this.plots.length ? [prefer] : []), ...this.plots.map((_, i) => i).filter((i) => i !== prefer)];
    for (const part of order) { const t = this.puzzle.parts[part].target; let step = t.findIndex((v, s) => v && this.plots[part][s].level !== v); if (step < 0) step = this.plots[part].findIndex((p, s) => p.level && !t[s]); if (step >= 0) return { part, step, level: t[step] }; }
    return null;
  }
}
/** Hints cost nothing but a star. Wrong plants cost one only when there are many. */
export function starsFor(hints: number, wilts: number, d: Difficulty): Stars {
  const free = byLevel(d, 99, 4, 3), most = byLevel(d, 99, 12, 8);
  return Math.max(1, 3 - (d === 'chill' ? 0 : hints) - (wilts > most ? 2 : wilts > free ? 1 : 0)) as Stars;
}
const STEP = 24;
let made = 0;
export const event = (step: number, voice: Voice, level: number, gain = 1): NoteEvent => ({ id: 'g' + made++, t: step * STEP, d: Math.round(voice.long * STEP), n: voice.notes[Math.min(level, voice.notes.length) - 1], v: Math.min(1, 0.85 + (step % 4 === 0 ? 0.1 : 0)), i: voice.instrument, x: { gain: voice.gain * gain } });
/** Loops one after the other as one pattern: every new voice joins those before it. A twelve-step bed runs four times over three bars. A pattern holds eight bars, so the first rounds go when there are too many. */
export function toJam(steps: number, rounds: { voice: Voice; row: number[] }[][]): { bars: number; notes: NoteEvent[] } {
  const block = steps === 12 ? 48 : 32, notes: NoteEvent[] = [], keep = Math.min(rounds.length, Math.floor(128 / block)), skip = rounds.length - keep;
  rounds.forEach((_, r) => { if (r < skip) return; const all = rounds.slice(0, r + 1).flat(); for (let at = 0; at < block; at += steps) for (const { voice, row } of all) row.forEach((level, s) => { if (level) notes.push({ ...event(at + s, voice, level), t: ((r - skip) * block + at + s) * STEP }); }); });
  return { bars: (keep * block) / 16, notes: notes.sort((a, b) => a.t - b.t) };
}
