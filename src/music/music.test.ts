import { describe, expect, it } from 'vitest';
import { createProject } from '../defaults';
import { CATALOG, getMeta } from '../sounds/catalog';
import { TICKS_PER_BAR, type NoteEvent, type Project, type ScaleId } from '../types';
import { BACKING_TRACKS, importBacking } from './backing';
import { DEMOS } from './demos';
import { euclid, GENRES, genBass, genBeat, genChords, genMelody, mutate, surpriseMe, type GenOptions } from './generate';
import { backingTranspose, detectChord, readHarmony, voiceLead } from './harmony';
import { beat, comp, parseChord, parseNote, progression, tune } from './notation';
import { chordNotes, diatonicChords, inScale, parentScale, SCALES, snapToScale } from './theory';

const music = (n: NoteEvent[]) => n.map(({ id: _id, ...rest }) => rest);
const scales = Object.keys(SCALES) as ScaleId[];
const ids = new Set(CATALOG.map((m) => m.id));
const opts = (o: Partial<GenOptions> = {}): GenOptions => ({ genre: 'house', bars: 4, key: 0, scale: 'minor', density: 0.5, complexity: 0.5, seed: 1, ...o });
const sweep = (fn: (o: GenOptions) => void) => {
  for (const g of GENRES) for (const [i, scale] of scales.entries()) for (const bars of [1, 2, 4, 7, 8]) for (const level of [0, 0.5, 1]) {
    fn(opts({ genre: g.id, scale, bars, key: (i * 5) % 12, density: level, complexity: 1 - level, seed: i * 31 + bars }));
  }
};
const checkShape = (notes: NoteEvent[], bars: number, lo: number, hi: number) => {
  const end = bars * TICKS_PER_BAR;
  for (const e of notes) if (!(Number.isInteger(e.t) && e.t >= 0 && e.d > 0 && e.t + e.d <= end && e.n >= lo && e.n <= hi && e.v > 0 && e.v <= 1)) throw new Error('bad note ' + JSON.stringify(e));
  if (new Set(notes.map((e) => e.id)).size !== notes.length) throw new Error('duplicate ids');
};

describe('theory', () => {
  it('builds the usual chords in major and minor', () => {
    expect(diatonicChords(0, 'major', 60).map((c) => [c.root, c.quality, c.roman])).toEqual([[60, 'maj', 'I'], [62, 'min', 'ii'], [64, 'min', 'iii'], [65, 'maj', 'IV'], [67, 'maj', 'V'], [69, 'min', 'vi'], [71, 'dim', 'vii°']]);
    expect(diatonicChords(9, 'minor', 48).map((c) => c.quality)).toEqual(['min', 'dim', 'maj', 'min', 'min', 'maj', 'maj']);
    expect(diatonicChords(9, 'minor', 48)[0].root).toBe(57);
    expect(diatonicChords(0, 'major', 60, true).map((c) => c.quality)).toEqual(['maj7', 'min7', 'min7', 'maj7', '7', 'min7', 'm7b5']);
    expect(diatonicChords(0, 'harmonicMinor', 60, true).map((c) => c.roman)[6]).toBe('vii°7');
    expect(diatonicChords(2, 'minorPentatonic', 60).map((c) => c.quality)).toEqual(diatonicChords(2, 'minor', 60).map((c) => c.quality));
  });
  it('stays in the scale for every common mode', () => {
    for (const scale of ['major', 'minor', 'dorian', 'mixolydian', 'phrygian', 'lydian', 'harmonicMinor'] as ScaleId[]) for (let key = 0; key < 12; key++) for (const c of diatonicChords(key, scale, 48)) for (const n of chordNotes(c.root, c.quality)) expect(inScale(n, key, scale)).toBe(true);
  });
  it('gives seven chords for every scale', () => { for (const s of scales) expect(diatonicChords(3, s, 48)).toHaveLength(7); });
  it('snaps downwards on ties', () => { expect(snapToScale(61, 0, 'major')).toBe(60); expect(snapToScale(66, 0, 'major')).toBe(65); });
});

describe('notation and harmony', () => {
  it('reads chords and notes', () => {
    expect(parseChord('Bbm7').root).toBe(10);
    expect(parseChord('F#m7b5').tones).toEqual([6, 9, 0, 4]);
    expect(parseNote('C4')).toBe(60);
    expect(parseNote('Bb3')).toBe(58);
    expect(() => tune('C4:4 D4:4')).toThrow(/Bar 1/);
    expect(() => beat(1, { kick: 'x..' })).toThrow();
    expect(() => parseChord('H7')).toThrow();
  });
  it('fills replace only the bar they name', () => {
    const n = beat(2, { kick: 'x...x...x...x...', snare: '....x.......x...' }, { 1: { snare: '............xxxx' } });
    expect(n.filter((e) => e.n === 36)).toHaveLength(8);
    expect(n.filter((e) => e.n === 38).map((e) => e.t / 24)).toEqual([4, 12, 28, 29, 30, 31]);
  });
  it('recognises the chord it was given in any inversion', () => {
    for (const q of ['maj', 'min', '7', 'maj7', 'min7', 'dim', 'm7b5'] as const) for (let r = 48; r < 60; r++) for (let inv = 0; inv < 3; inv++) {
      expect(detectChord(chordNotes(r, q, inv)), q + r + inv).toEqual({ root: r % 12, quality: q });
    }
  });
  it('moves voices smoothly', () => {
    const h = progression('C | Am | F | G', 4);
    let prev: number[] | null = null;
    for (const x of h) {
      const v = voiceLead(x.tones, prev, 52, 76);
      expect(new Set(v.map((n) => n % 12))).toEqual(new Set(x.tones));
      if (prev) v.forEach((n, i) => expect(Math.abs(n - (prev as number[])[i])).toBeLessThanOrEqual(4));
      prev = v;
    }
  });
  it('reads harmony back from a played part', () => {
    const h = progression('Am7 | Dm7 G7 | Cmaj7 | E7', 4);
    expect(readHarmony(comp(h, '..x...x...x...x.', 4), 4, 9, 'minor').map((x) => x.root)).toEqual([9, 2, 7, 0, 4]);
  });
});

describe('generators', () => {
  it('beats fit the kit, the length and the genre at every setting', () => sweep((o) => {
    const n = genBeat(o);
    checkShape(n, o.bars, 36, 51);
    expect(n.length).toBeGreaterThan(o.bars * 3);
    expect(n.some((e) => e.t === 0 && e.n === 36)).toBe(true);
  }));
  it('chords, bass and melody stay in range and in scale', () => sweep((o) => {
    const chords = genChords(o), bass = genBass(o, chords), melody = genMelody(o, chords), parent = parentScale(o.scale);
    checkShape(chords, o.bars, 40, 90);
    checkShape(bass, o.bars, 28, 60);
    checkShape(melody, o.bars, 60, 84);
    expect(chords.length && bass.length && melody.length).toBeTruthy();
    for (const e of [...chords, ...bass]) if (!inScale(e.n, o.key, parent)) throw new Error(o.genre + ' ' + o.scale + ' out of scale ' + e.n);
    for (const e of melody) expect(inScale(e.n, o.key, o.scale)).toBe(true);
  }));
  it('repeats exactly for a seed and differs between seeds', () => {
    for (const g of GENRES) for (const make of [genBeat, genBass, genChords, genMelody]) {
      const o = opts({ genre: g.id });
      expect(music(make(o))).toEqual(music(make(o)));
      expect(new Set([1, 2, 3, 4, 5, 6, 7, 8].map((seed) => JSON.stringify(music(make({ ...o, seed }))))).size, g.id + make.name).toBeGreaterThan(2);
    }
  });
  it('gets busier with density', () => {
    for (const g of GENRES) {
      const count = (density: number) => [1, 2, 3, 4, 5, 6].reduce((s, seed) => s + genBeat(opts({ genre: g.id, density, seed })).length, 0);
      expect(count(1), g.id).toBeGreaterThan(count(0) * 1.2);
    }
  });
  it('keeps genre idioms', () => {
    const at = (genre: GenOptions['genre'], piece: number, o: Partial<GenOptions> = {}) => new Set(genBeat(opts({ genre, bars: 2, ...o })).filter((e) => e.n === piece && e.t < TICKS_PER_BAR).map((e) => e.t / 24));
    for (const step of [0, 4, 8, 12]) expect(at('house', 36).has(step)).toBe(true);
    for (const step of [3, 6, 11, 14]) expect(at('reggaeton', 38).has(step)).toBe(true);
    for (const seed of [1, 2, 3, 4]) { const hits = new Set([...at('trap', 38, { seed }), ...at('trap', 39, { seed })]); expect(hits.has(8)).toBe(true); expect(hits.has(4)).toBe(false); }
    const ghosts = genBeat(opts({ genre: 'funk', complexity: 1 })).filter((e) => e.n === 38 && e.v < 0.4);
    expect(ghosts.length).toBeGreaterThan(3);
    const rolls = [1, 2, 3].flatMap((seed) => genBeat(opts({ genre: 'trap', complexity: 1, seed }))).filter((e) => e.n === 42 && e.t % 24);
    expect(rolls.length).toBeGreaterThan(4);
  });
  it('bass lands on the root of the chord it is given', () => {
    const chords = comp(progression('Cm | Ab | Fm | G', 4), 'x---------------', 4);
    for (const genre of ['rock', 'trap', 'hiphop', 'synthwave'] as const) {
      const bass = genBass(opts({ genre, density: 0.4 }), chords);
      [0, 8, 5, 7].forEach((root, bar) => expect(bass.find((e) => e.t === bar * TICKS_PER_BAR)?.n as number % 12, genre + bar).toBe(root));
    }
  });
  it('melodies repeat their motif', () => {
    const rhythm = (bar: number, n: NoteEvent[]) => n.filter((e) => Math.floor(e.t / TICKS_PER_BAR) === bar).map((e) => e.t % TICKS_PER_BAR);
    for (const seed of [1, 2, 3]) { const n = genMelody(opts({ seed })); expect(rhythm(0, n)).toEqual(rhythm(2, n)); }
  });
  it('mutate varies a little, stays legal and leaves its input alone', () => {
    for (const g of GENRES) for (const amount of [0.2, 0.6, 1]) {
      const o = opts({ genre: g.id, seed: 9 }), drums = genBeat(o), before = JSON.stringify(drums), next = mutate(drums, amount, o);
      checkShape(next, 4, 36, 51);
      expect(JSON.stringify(drums)).toBe(before);
      expect(music(next)).not.toEqual(music(drums));
      expect(next.length).toBeGreaterThan(drums.length * 0.6);
      for (const e of drums) if (e.n === 36 && e.t % 96 === 0) expect(next.some((x) => x.n === 36 && x.t === e.t)).toBe(true);
      const tune = genMelody(o), varied = mutate(tune, amount, o);
      checkShape(varied, 4, 55, 90);
      for (const e of varied) expect(inScale(e.n, o.key, o.scale)).toBe(true);
      checkShape(mutate(genChords(o), amount, o), 4, 36, 100);
    }
    expect(mutate([], 1, opts())).toEqual([]);
  });
  it('euclid spreads hits evenly', () => {
    const text = (h: number, s: number, r = 0) => euclid(h, s, r).map((x) => (x ? 'x' : '.')).join('');
    expect(text(3, 8)).toBe('x..x..x.');
    expect(text(5, 8)).toBe('x.xx.xx.');
    expect(text(4, 16)).toBe('x...x...x...x...');
    expect(text(3, 8, 1)).toBe('.x..x..x');
    expect(text(0, 4)).toBe('....');
    expect(text(9, 4)).toBe('xxxx');
    for (let s = 1; s <= 32; s++) for (let h = 1; h <= s; h++) { const e = euclid(h, s); expect(e).toHaveLength(s); expect(e.filter(Boolean)).toHaveLength(h); expect(e[0]).toBe(true); }
  });
});

function checkProject(p: Project) {
  const tracks = new Set(p.tracks.map((t) => t.id)), patterns = new Set(p.patterns.map((x) => x.id)), all: string[] = [];
  expect(tracks.size).toBe(p.tracks.length);
  expect(p.pads).toHaveLength(48);
  for (const t of p.tracks) expect(ids.has(t.instrumentId), t.instrumentId).toBe(true);
  expect(p.tracks.filter((t) => t.kind === 'pads')).toHaveLength(1);
  for (const slot of p.song) expect(patterns.has(slot.patternId)).toBe(true);
  for (const pattern of p.patterns) {
    expect(Object.values(pattern.notes).flat().length, pattern.name).toBeGreaterThan(0);
    for (const [id, notes] of Object.entries(pattern.notes)) {
      expect(tracks.has(id)).toBe(true);
      checkShape(notes, pattern.bars, 24, 108);
      all.push(...notes.map((e) => e.id));
      for (const e of notes) if (e.i) expect(ids.has(e.i), e.i).toBe(true);
      if (p.tracks.find((t) => t.id === id)?.kind === 'drum') checkShape(notes, pattern.bars, 36, 51);
    }
  }
  expect(new Set(all).size).toBe(all.length);
}

describe('ready-made music', () => {
  it('surpriseMe fills a whole project, the same way for a seed', () => {
    for (const g of GENRES) for (const seed of [1, 7, 99]) {
      const p = createProject(), id = p.id;
      surpriseMe(p, seed, g.id);
      expect(p.id).toBe(id);
      checkProject(p);
      expect(p.song.length).toBeGreaterThan(4);
      const q = createProject();
      surpriseMe(q, seed, g.id);
      expect(q.patterns.map((x) => Object.values(x.notes).map(music))).toEqual(p.patterns.map((x) => Object.values(x.notes).map(music)));
      for (const pad of p.pads) if (pad.action.type === 'note') expect(inScale(pad.action.note, p.key, p.scale)).toBe(true);
    }
    const genres = new Set(Array.from({ length: 40 }, (_, seed) => { const p = createProject(); surpriseMe(p, seed); return p.tracks[0].instrumentId + p.bpm; }));
    expect(genres.size).toBeGreaterThan(12);
  });
  it('has a good set of backing tracks', () => {
    expect(BACKING_TRACKS.length).toBeGreaterThanOrEqual(12);
    expect(new Set(BACKING_TRACKS.map((b) => b.id)).size).toBe(BACKING_TRACKS.length);
    expect(new Set(BACKING_TRACKS.map((b) => b.genre)).size).toBeGreaterThanOrEqual(12);
    for (const b of BACKING_TRACKS) {
      expect(b.parts.length, b.id).toBeGreaterThanOrEqual(3);
      expect(b.parts.length).toBeLessThanOrEqual(5);
      expect(b.bars).toBeGreaterThanOrEqual(4);
      expect(new Set(b.parts.map((p) => p.id)).size).toBe(b.parts.length);
      for (const p of b.parts) {
        const kind = getMeta(p.instrumentId)?.kind;
        expect(kind, p.instrumentId).toBeDefined();
        checkShape(p.notes, b.bars, kind === 'drumkit' ? 36 : 24, kind === 'drumkit' ? 51 : 100);
        // Something happens in every second bar at least.
        for (let bar = 0; bar < b.bars; bar += 2) expect(p.notes.some((e) => e.t + e.d > bar * TICKS_PER_BAR && e.t < (bar + 2) * TICKS_PER_BAR), b.id + p.id + bar).toBe(true);
      }
    }
  });
  it('moves backing to the project key by the shortest way', () => {
    expect(backingTranspose({ key: 9, scale: 'minor' }, { key: 9, scale: 'dorian' })).toBe(0);
    expect(backingTranspose({ key: 0, scale: 'major' }, { key: 9, scale: 'minor' })).toBe(0);
    expect(backingTranspose({ key: 9, scale: 'minor' }, { key: 0, scale: 'major' })).toBe(0);
    expect(backingTranspose({ key: 11, scale: 'minor' }, { key: 0, scale: 'minor' })).toBe(-1);
    for (let a = 0; a < 12; a++) for (let b = 0; b < 12; b++) expect(Math.abs(backingTranspose({ key: a, scale: 'major' }, { key: b, scale: 'minor' }))).toBeLessThanOrEqual(6);
  });
  it('imports a backing track as editable parts', () => {
    const p = createProject(), b = BACKING_TRACKS[0], tracks = p.tracks.length;
    p.key = b.key; p.scale = b.scale; p.backing = { id: b.id, volume: 0.7, mutedParts: [b.parts[1].id] };
    importBacking(p, b.id);
    expect(p.tracks).toHaveLength(tracks + b.parts.length);
    expect(p.tracks[tracks + 1].mute).toBe(true);
    const pattern = p.patterns[p.patterns.length - 1];
    expect(pattern.bars).toBe(b.bars);
    expect(music(pattern.notes[p.tracks[tracks].id])).toEqual(music(b.parts[0].notes));
    expect(p.backing.id).toBeNull();
    importBacking(p, 'nope');
    expect(p.patterns).toHaveLength(2);
  });
  it('builds every demo with sections and an arrangement', () => {
    expect(DEMOS.length).toBeGreaterThanOrEqual(5);
    for (const d of DEMOS) {
      const p = d.build();
      checkProject(p);
      expect(p.patterns.length).toBeGreaterThanOrEqual(4);
      expect(p.song.length).toBeGreaterThanOrEqual(5);
      expect(d.build().id).not.toBe(p.id);
      const kinds = p.tracks.map((t) => t.kind);
      expect(kinds.filter((k) => k === 'melodic').length).toBeGreaterThanOrEqual(3);
    }
  });
});
