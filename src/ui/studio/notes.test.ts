import { describe, expect, it } from 'vitest';
import type { NoteEvent, Pattern } from '../../types';
import { cellsFor, dedupe, doublePattern, fillRow, newNote, nextName, patchStep, quantiseNotes, rollStep, rotateRow, setStep, shiftInScale, stepOf } from './notes';

const at = (t: number, n = 36, v = 0.8): NoteEvent => newNote(t, n, 24, v);

describe('steps', () => {
  it('gathers early hits and rolls into the right step', () => {
    expect([stepOf(0), stepOf(20), stepOf(18), stepOf(12), stepOf(24)]).toEqual([0, 1, 0, 0, 1]);
  });
  it('toggles one cell and leaves the rest alone', () => {
    const one = setStep([at(0)], 36, 4, true);
    expect(one.map((e) => e.t)).toEqual([0, 96]);
    expect(setStep(one, 36, 0, false).map((e) => e.t)).toEqual([96]);
    expect(setStep(one, 36, 4, true)).toBe(one);
  });
  it('rolls into even hits that stay in the cell, and back again', () => {
    for (const hits of [2, 3, 4]) {
      const r = rollStep([at(48)], 36, 2, hits);
      expect(cellsFor(r, 36).get(2)?.count).toBe(hits);
      expect(cellsFor(r, 36).size).toBe(1);
      expect(rollStep(r, 36, 2, 1)).toHaveLength(1);
    }
  });
  it('edits loudness, chance and timing', () => {
    let n = patchStep([at(24)], 36, 1, { velocity: 0.4, chance: 0.5, offset: 6 });
    expect(n[0]).toMatchObject({ t: 30, p: 0.5 });
    expect(n[0].v).toBeCloseTo(0.4);
    n = patchStep(n, 36, 1, { chance: 1 });
    expect(n[0].p).toBeUndefined();
    expect(cellsFor(patchStep(n, 36, 1, { offset: 99 }), 36).has(1)).toBe(true);
  });
});

describe('rows', () => {
  it('fills only its own row', () => {
    const r = fillRow([at(0, 38), at(3, 36)], 36, 32, (s) => s % 8 === 0);
    expect(r.filter((e) => e.n === 36).map((e) => e.t)).toEqual([0, 192, 384, 576]);
    expect(r.filter((e) => e.n === 38)).toHaveLength(1);
  });
  it('rotates around the loop both ways', () => {
    expect(rotateRow([at(0), at(360)], 36, 384, 24).map((e) => e.t)).toEqual([0, 24]);
    expect(rotateRow([at(0)], 36, 384, -24)[0].t).toBe(360);
  });
});

describe('notes', () => {
  it('quantises, wrapping the last moment to the first', () => {
    expect(quantiseNotes([at(10), at(380)], 24, 384).map((e) => e.t)).toEqual([0, 0]);
    const a = at(10), b = at(35);
    expect(quantiseNotes([a, b], 24, 384, new Set([b.id])).map((e) => e.t)).toEqual([10, 24]);
  });
  it('shifts by scale steps', () => {
    expect(shiftInScale(60, 1, 0, 'major')).toBe(62);
    expect(shiftInScale(64, 1, 0, 'major')).toBe(65);
    expect(shiftInScale(60, -1, 0, 'minorPentatonic')).toBe(58);
    expect(shiftInScale(60, 5, 0, 'minorPentatonic')).toBe(72);
  });
  it('drops duplicates in favour of the moved note', () => {
    const a = at(0), b = at(0);
    expect(dedupe([a, b], new Set([b.id]))).toEqual([b]);
  });
  it('doubles without copying hidden notes', () => {
    const p: Pattern = { id: 'p', name: 'x', color: '#fff', bars: 1, notes: { a: [at(0), at(500)] } };
    doublePattern(p);
    expect(p.bars).toBe(2);
    expect(p.notes.a.map((e) => e.t)).toEqual([0, 384]);
    expect(new Set(p.notes.a.map((e) => e.id)).size).toBe(2);
  });
  it('names copies', () => {
    expect(nextName('Verse', ['Verse'])).toBe('Verse 2');
    expect(nextName('Verse 2', ['Verse', 'Verse 2'])).toBe('Verse 3');
  });
});
