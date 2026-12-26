/** Hit judgement and scoring. Pure functions: times are seconds, positive offsets are late. */
import type { LessonNote } from '../types';

export type Verdict = 'perfect' | 'good' | 'early' | 'late' | 'miss';
export interface RunNote extends LessonNote { index: number; verdict: Verdict | null; offset: number }
export interface Tally { perfect: number; good: number; early: number; late: number; miss: number; stray: number; combo: number; best: number; points: number }

/** Half-widths in seconds, for an ease of 1. */
export const WINDOWS = { perfect: 0.045, good: 0.09, ok: 0.15 } as const;
/** Beginners get wider windows; experts get the strict ones. */
export const easeFor = (level: number): number => [1.6, 1.6, 1.35, 1.15, 1, 1][level] ?? 1;

export const emptyTally = (): Tally => ({ perfect: 0, good: 0, early: 0, late: 0, miss: 0, stray: 0, combo: 0, best: 0, points: 0 });

export function judge(offset: number, ease = 1): Verdict | null {
  const a = Math.abs(offset);
  if (a <= WINDOWS.perfect * ease) return 'perfect';
  if (a <= WINDOWS.good * ease) return 'good';
  if (a <= WINDOWS.ok * ease) return offset < 0 ? 'early' : 'late';
  return null;
}

/** The unplayed note on this pad closest in time to the hit, if any is within reach. */
export function matchHit(notes: RunNote[], pad: number, tick: number, secondsPerTick: number, ease = 1): { note: RunNote; offset: number } | null {
  let best: { note: RunNote; offset: number } | null = null;
  for (const note of notes) {
    if (note.pad !== pad || note.verdict) continue;
    const offset = (tick - note.t) * secondsPerTick;
    if (offset < -WINDOWS.ok * ease) break; // sorted: everything after is further away
    if (offset > WINDOWS.ok * ease) continue;
    if (!best || Math.abs(offset) < Math.abs(best.offset)) best = { note, offset };
  }
  return best;
}

const WORTH: Record<Verdict, number> = { perfect: 1, good: 0.75, early: 0.45, late: 0.45, miss: 0 };
const POINTS: Record<Verdict, number> = { perfect: 100, good: 70, early: 40, late: 40, miss: 0 };
/** 1x, then half a step more for every ten in a row, up to 3x. */
export const multiplier = (combo: number): number => Math.min(3, 1 + Math.floor(combo / 10) * 0.5);

export function addVerdict(t: Tally, v: Verdict): void {
  t[v]++;
  if (v === 'miss') { t.combo = 0; return; }
  t.points += Math.round(POINTS[v] * multiplier(t.combo));
  t.combo++;
  t.best = Math.max(t.best, t.combo);
}
/** A hit on a lesson pad with no note near it: gentle, but enough that mashing does not pay. */
export function addStray(t: Tally): void { t.stray++; t.combo = 0; }

/** 0..1 over all notes of the lesson. */
export function accuracy(t: Tally, total: number): number {
  if (!total) return 0;
  const sum = (['perfect', 'good', 'early', 'late'] as const).reduce((s, v) => s + t[v] * WORTH[v], 0);
  return Math.max(0, Math.min(1, (sum - t.stray * 0.2) / total));
}

export type LessonMode = 'watch' | 'practice' | 'play';
/** Below this speed a run earns two stars at most. */
export const FULL_SPEED = 0.8;
/**
 * Playing in time earns up to three stars. Practice waits for you, so it earns one for finishing
 * and a second for hardly ever touching a wrong pad.
 */
export function starsFor(mode: LessonMode, t: Tally, total: number, speed: number): 0 | 1 | 2 | 3 {
  if (mode === 'watch' || !total) return 0;
  if (mode === 'practice') return t.miss ? 0 : t.stray <= total * 0.1 ? 2 : 1;
  const a = accuracy(t, total);
  const stars = a >= 0.88 ? 3 : a >= 0.65 ? 2 : a >= 0.35 ? 1 : 0;
  return speed < FULL_SPEED ? (Math.min(2, stars) as 0 | 1 | 2) : stars;
}

/** Median offset of the hits, in seconds; null when there are too few to say anything. */
export function tendency(notes: RunNote[]): number | null {
  const o = notes.filter((n) => n.verdict && n.verdict !== 'miss').map((n) => n.offset).sort((a, b) => a - b);
  return o.length < 6 ? null : o[Math.floor(o.length / 2)];
}
