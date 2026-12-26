/** Pure note editing helpers. Every function returns new data or edits an immer draft it is given. */
import { uid } from '../../defaults';
import { inScale, snapToScale } from '../../music/theory';
import { TICKS_PER_BAR, TICKS_PER_STEP, type NoteEvent, type Pattern, type ScaleId } from '../../types';

export const STEPS_PER_BAR = TICKS_PER_BAR / TICKS_PER_STEP;
/** Notes a touch early still belong to the step they were aimed at; 1/32 and triplet rolls stay inside their step. */
const EARLY = 5;
export const MAX_LATE = 12;

export const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
export const byTime = (a: NoteEvent, b: NoteEvent) => a.t - b.t || a.n - b.n;
export const patternTicks = (p: Pattern) => p.bars * TICKS_PER_BAR;
export const stepOf = (t: number) => Math.max(0, Math.floor((t + EARLY) / TICKS_PER_STEP));
export const newNote = (t: number, n: number, d = TICKS_PER_STEP, v = 0.85): NoteEvent => ({ id: uid('n'), t, d, n, v });

export interface Cell { step: number; velocity: number; chance: number; count: number; offset: number }

/** The drum notes of one row, gathered into steps. */
export function cellsFor(notes: NoteEvent[], note: number): Map<number, Cell> {
  const out = new Map<number, Cell>();
  for (const e of notes) {
    if (e.n !== note) continue;
    const step = stepOf(e.t), c = out.get(step);
    if (!c) out.set(step, { step, velocity: e.v, chance: e.p ?? 1, count: 1, offset: e.t - step * TICKS_PER_STEP });
    else { c.count++; c.velocity = Math.max(c.velocity, e.v); c.chance = Math.min(c.chance, e.p ?? 1); c.offset = Math.min(c.offset, e.t - step * TICKS_PER_STEP); }
  }
  return out;
}

const inCell = (e: NoteEvent, note: number, step: number) => e.n === note && stepOf(e.t) === step;

export function setStep(notes: NoteEvent[], note: number, step: number, on: boolean, velocity = 0.85): NoteEvent[] {
  const has = notes.some((e) => inCell(e, note, step));
  if (on === has) return notes;
  return on ? [...notes, newNote(step * TICKS_PER_STEP, note, TICKS_PER_STEP, velocity)].sort(byTime) : notes.filter((e) => !inCell(e, note, step));
}

/** Change loudness, chance or timing of everything in a step, keeping the shape of a roll. */
export function patchStep(notes: NoteEvent[], note: number, step: number, patch: { velocity?: number; chance?: number; offset?: number }): NoteEvent[] {
  const cell = cellsFor(notes, note).get(step);
  if (!cell) return notes;
  return notes.map((e) => {
    if (!inCell(e, note, step)) return e;
    const next = { ...e };
    if (patch.velocity !== undefined) next.v = clamp(cell.velocity > 0 ? (e.v / cell.velocity) * patch.velocity : patch.velocity, 0.02, 1);
    if (patch.chance !== undefined) { if (patch.chance >= 1) delete next.p; else next.p = clamp(patch.chance, 0.05, 1); }
    if (patch.offset !== undefined) next.t = Math.max(0, step * TICKS_PER_STEP + clamp(patch.offset, -EARLY, MAX_LATE) + (e.t - step * TICKS_PER_STEP - cell.offset));
    return next;
  });
}

/** Split a step into 1 to 4 quick hits, getting louder. */
export function rollStep(notes: NoteEvent[], note: number, step: number, hits: number): NoteEvent[] {
  const cell = cellsFor(notes, note).get(step);
  if (!cell) return notes;
  const gap = TICKS_PER_STEP / hits;
  const roll = Array.from({ length: hits }, (_, i): NoteEvent => ({
    ...newNote(step * TICKS_PER_STEP + Math.round(i * gap), note, Math.round(gap), clamp(cell.velocity * (hits === 1 ? 1 : 0.65 + (0.35 * i) / (hits - 1)), 0.02, 1)),
    ...(cell.chance < 1 ? { p: cell.chance } : {}),
  }));
  return [...notes.filter((e) => !inCell(e, note, step)), ...roll].sort(byTime);
}

/** Replace a drum row with an on/off pattern that repeats to fill the length. */
export function fillRow(notes: NoteEvent[], note: number, steps: number, on: (step: number) => boolean): NoteEvent[] {
  const row: NoteEvent[] = [];
  for (let s = 0; s < steps; s++) if (on(s)) row.push(newNote(s * TICKS_PER_STEP, note, TICKS_PER_STEP, s % 4 === 0 ? 0.95 : 0.75));
  return [...notes.filter((e) => e.n !== note), ...row].sort(byTime);
}

/** Slide a row around the loop. Anything pushed off the end comes back at the start. */
export function rotateRow(notes: NoteEvent[], note: number, length: number, ticks: number): NoteEvent[] {
  return notes.map((e) => (e.n === note && e.t < length ? { ...e, t: (((e.t + ticks) % length) + length) % length } : e)).sort(byTime);
}

/** Small loudness differences so a row feels played. */
export const humanise = (notes: NoteEvent[], amount = 0.18, pick: (e: NoteEvent) => boolean = () => true, rnd = Math.random): NoteEvent[] =>
  notes.map((e) => (pick(e) ? { ...e, v: clamp(e.v * (1 - amount / 2 + rnd() * amount), 0.1, 1) } : e));

/** Snap starts to the grid. A note pulled past the end wraps to the start of the loop. */
export function quantiseNotes(notes: NoteEvent[], grid: number, length: number, only?: Set<string>): NoteEvent[] {
  return notes.map((e) => {
    if (only && !only.has(e.id)) return e;
    const t = Math.round(e.t / grid) * grid;
    return t === e.t ? e : { ...e, t: t >= length ? 0 : t };
  }).sort(byTime);
}

/** Move by scale steps, so a melody keeps its shape and stays in key. */
export function shiftInScale(n: number, steps: number, key: number, scale: ScaleId): number {
  let cur = snapToScale(n, key, scale);
  const dir = Math.sign(steps);
  for (let left = Math.abs(steps); left > 0;) {
    cur += dir;
    if (cur < 0 || cur > 127) return clamp(cur, 0, 127);
    if (inScale(cur, key, scale)) left--;
  }
  return cur;
}

/** Drop exact duplicates (same sound, same moment), keeping the notes in `keep`. */
export function dedupe(notes: NoteEvent[], keep: Set<string>): NoteEvent[] {
  const key = (e: NoteEvent) => e.t + '|' + e.n + '|' + (e.i ?? '') + '|' + (e.x?.pitch ?? 0) + '|' + (e.x?.reverse ? 1 : 0);
  const kept = new Set(notes.filter((e) => keep.has(e.id)).map(key));
  return notes.filter((e) => keep.has(e.id) || !kept.has(key(e)));
}

/** Copy the visible notes after themselves and double the length. */
export function doublePattern(p: Pattern): void {
  if (p.bars > 4) return;
  const len = patternTicks(p);
  for (const id of Object.keys(p.notes)) {
    const own = p.notes[id].filter((e) => e.t < len);
    p.notes[id] = [...own, ...own.map((e) => ({ ...e, id: uid('n'), t: e.t + len }))];
  }
  p.bars *= 2;
}

export const cloneNotes = (notes: Record<string, NoteEvent[]>): Record<string, NoteEvent[]> =>
  Object.fromEntries(Object.entries(notes).map(([k, list]) => [k, list.map((e) => ({ ...e, id: uid('n') }))]));

/** "Verse" to "Verse 2", "Verse 2" to "Verse 3", skipping names already in use. */
export function nextName(name: string, taken: string[]): string {
  const base = name.replace(/\s+\d+$/, '') || name;
  for (let i = 2; ; i++) if (!taken.includes(base + ' ' + i)) return base + ' ' + i;
}
