import { describe, expect, it } from 'vitest';
import { getMeta } from '../sounds/catalog';
import { chart, DRUM, drumNotes, noteNumber, tune } from './dsl';
import { COURSES, getLesson, LESSONS, nextLesson } from './lessons';
import { TUNES } from './courses/tunes';

const total = (l: (typeof LESSONS)[number]) => l.bars * (l.barTicks ?? 384);
/** Sounding pitches of a lesson, in order. */
const pitches = (id: string) => {
  const l = getLesson(id)!;
  return l.notes.map((n) => { const a = l.pads[n.pad].action; return a.type === 'note' || a.type === 'sound' ? a.note! : -1; });
};
const intervals = (ns: number[]) => ns.slice(1).map((n, i) => n - ns[i]);
/** Letters to pitches: lower case letters are the octave from middle C, ' raises and , lowers an octave, # sharpens. */
const spell = (s: string) => s.trim().split(/\s+/).map((w) => {
  const base = { c: 60, d: 62, e: 64, f: 65, g: 67, a: 69, b: 71 }[w[0]]!;
  return base + (w.includes('#') ? 1 : 0) + (w.includes("'") ? 12 : 0) - (w.includes(',') ? 12 : 0);
});

describe('lesson data', () => {
  it('has at least 24 lessons, unique ids, and every course filled', () => {
    expect(LESSONS.length).toBeGreaterThanOrEqual(24);
    expect(new Set(LESSONS.map((l) => l.id)).size).toBe(LESSONS.length);
    for (const c of COURSES) expect(LESSONS.filter((l) => l.course === c.id).length).toBeGreaterThanOrEqual(5);
    for (const l of LESSONS) expect(COURSES.some((c) => c.id === l.course)).toBe(true);
    expect(nextLesson(LESSONS[0].id)).toBe(LESSONS[1]);
    expect(nextLesson(LESSONS.at(-1)!.id)).toBeUndefined();
  });
  it.each(LESSONS.map((l) => [l.id, l] as const))('%s is well formed', (_id, l) => {
    expect(l.notes.length).toBeGreaterThan(8);
    expect(l.tips.length).toBeGreaterThan(0);
    const seen = new Set<string>();
    l.notes.forEach((n, i) => {
      expect(Number.isInteger(n.t)).toBe(true);
      expect(n.t).toBeGreaterThanOrEqual(i ? l.notes[i - 1].t : 0);
      expect(n.t + (n.d ?? 0)).toBeLessThanOrEqual(total(l));
      expect(l.pads[n.pad], 'pad ' + n.pad).toBeDefined();
      seen.add(n.t + ':' + n.pad);
    });
    expect(seen.size, 'no doubled notes').toBe(l.notes.length);
    const used = new Set(l.notes.map((n) => n.pad));
    for (const [pad, p] of Object.entries(l.pads)) {
      expect(Number(pad)).toBeLessThan(16);
      expect(used.has(Number(pad)), p.label + ' is used').toBe(true);
      expect(p.color).toMatch(/^#[0-9a-f]{6}$/i);
      expect('instrumentId' in p.action && getMeta(p.action.instrumentId), p.label).toBeTruthy();
    }
    for (const part of l.backingParts ?? []) {
      expect(getMeta(part.instrumentId), part.instrumentId).toBeDefined();
      expect(part.notes.length).toBeGreaterThan(0);
      for (const n of part.notes) {
        expect(n.t).toBeGreaterThanOrEqual(0); expect(n.t).toBeLessThan(total(l)); expect(n.d).toBeGreaterThan(0);
        expect(n.n).toBeGreaterThanOrEqual(24); expect(n.n).toBeLessThanOrEqual(96); expect(n.v).toBeGreaterThan(0); expect(n.v).toBeLessThanOrEqual(1);
      }
    }
  });
  it('gives most lessons a backing', () => {
    expect(LESSONS.filter((l) => l.backingParts?.length).length / LESSONS.length).toBeGreaterThan(0.8);
  });
});

describe('melodies, checked against separately written notes', () => {
  it.each([
    ['tune-hotcross', 'e d c e d c c c c c d d d d e d c'],
    ['tune-mary', 'e d c d e e e d d d e g g e d c d e e e e d d e d c'],
    ['tune-twinkle', 'c c g g a a g f f e e d d c g g f f e e d g g f f e e d c c g g a a g f f e e d d c'],
    ['tune-jacques', 'c d e c c d e c e f g e f g g a g f e c g a g f e c c g, c c g, c'],
    ['tune-ode', 'e e f g g f e d c c d e e d d e e f g g f e d c c d e d c c d d e c d e f e c d e f e d c d g, e e f g g f e d c c d e d c c'],
    ['tune-saints', 'c e f g c e f g c e f g e c e d e e d c c e g g g f e f g e c d c'],
    ['tune-jingle', 'e e e e e e e g c d e f f f f f e e e e e d d e d g e e e e e e e g c d e f f f f f e e e e g g f d c'],
    ['tune-elise', "e' d#' e' d#' e' b d' c' a c e a b e g# b c' e e' d#' e' d#' e' b d' c' a c e a b e c' b a"],
  ])('%s', (id, notes) => expect(pitches(id)).toEqual(spell(notes)));
  it('Mountain King climbs the right steps, twice', () => {
    const phrase = spell('b, c# d e f# d f# f c# f e c e b, c# d e f# d f# b a f# d f# a');
    expect(pitches('tune-mountain')).toEqual([...phrase, ...phrase]);
  });
  it('silly tunes keep the intervals of the real ones', () => {
    expect(intervals(pitches('silly-fart'))).toEqual(intervals(spell('e e f g g f e d c c d e e d d e e f g g f e d c c d e d c c')));
    expect(intervals(pitches('silly-farm'))).toEqual(intervals(spell('g g g d e e d b b a a g d g g g d e e d b b a a g')));
    expect(intervals(pitches('silly-meowzart')).slice(0, 17)).toEqual(intervals(spell("g d g d g d g b d' c' a c' a c' a f# a d")));
  });
  it('keeps the rhythm of the tunes', () => {
    const beats = (id: string, n: number) => getLesson(id)!.notes.slice(0, n).map((x) => x.t / 96);
    expect(beats('tune-twinkle', 8)).toEqual([0, 1, 2, 3, 4, 5, 6, 8]);
    expect(beats('tune-jingle', 11)).toEqual([0, 1, 2, 4, 5, 6, 8, 9, 10, 11.5, 12]);
    expect(beats('tune-saints', 5)).toEqual([1, 2, 3, 4, 9]);
    expect(getLesson('tune-elise')!.notes.slice(0, 9).map((n) => n.t / 24)).toEqual([4, 5, 6, 7, 8, 9, 10, 11, 12]);
  });
  it('writes every tune with full bars', () => {
    for (const [name, text] of Object.entries(TUNES)) {
      const o = name === 'elise' ? { unit: 24, bar: 144 } : name === 'mountainKing' ? { unit: 48 } : {};
      expect(() => tune(text, o), name).not.toThrow();
    }
  });
});

describe('notation', () => {
  it('reads notes, lengths and rests', () => {
    expect(noteNumber('C4')).toBe(60); expect(noteNumber('D#5')).toBe(75); expect(noteNumber('Bb3')).toBe(58);
    expect(tune('C4*1.5 r*.5 D4*2').notes).toEqual([{ t: 0, d: 144, n: 60 }, { t: 192, d: 192, n: 62 }]);
  });
  it('rejects a bar that does not add up', () => {
    expect(() => tune('C4 D4 E4 | C4*4')).toThrow(/Bar line/);
    expect(() => tune('C4 D4 E4')).toThrow(/last bar/);
    expect(() => tune('H4*4')).toThrow(/Bad note/);
  });
  it('swings only the in-between sixteenths', () => {
    const n = drumNotes({ K: 'xx..' }, { swing: 1 });
    expect(n.map((x) => x.t)).toEqual([0, 32]);
    expect(n[0].pad).toBe(DRUM.K);
  });
  it('splits bars between chords', () => {
    expect(chart('C | F Gm7 | -').map((c) => [c.t, c.d, c.root, c.quality])).toEqual([[0, 384, 0, 'maj'], [384, 192, 5, 'maj'], [576, 192, 7, 'min7']]);
  });
});
