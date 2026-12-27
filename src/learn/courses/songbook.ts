/** Three more courses of songs. Every tune is traditional or long in the public domain; all arrangements are our own. */
import { chart, chordPart, noteNumber, tune, tuneLesson, voicing, type ChordSpan, type LearnLesson, type TuneNote } from '../dsl';
import { DRUM_PIECES } from '../../sounds/catalog';
import { PPQ, type BackingPart, type NoteEvent } from '../../types';

const twice = (text: string) => text + ' | ' + text;

/** The melodies as written notation, in quarter notes. The tests compare them with published scores. */
export const SONGBOOK = {
  row: twice('C4*1.5 C4*1.5 | C4 D4*.5 E4*1.5 | E4 D4*.5 E4 F4*.5 | G4*3 | C5*.5 C5*.5 C5*.5 G4*.5 G4*.5 G4*.5 | E4*.5 E4*.5 E4*.5 C4*.5 C4*.5 C4*.5 | G4 F4*.5 E4 D4*.5 | C4*3'),
  london: twice('G4*1.5 A4*.5 G4 F4 | E4 F4 G4*2 | D4 E4 F4*2 | E4 F4 G4*2 | G4*1.5 A4*.5 G4 F4 | E4 F4 G4*2 | D4*2 G4*2 | E4 C4*3'),
  birthday: 'r*2 C4*.75 C4*.25 | D4 C4 F4 | E4*2 C4*.75 C4*.25 | D4 C4 G4 | F4*2 C4*.75 C4*.25 | C5 A4 F4 | E4 D4 Bb4*.75 Bb4*.25 | A4 F4 G4 | F4*2 C4*.75 C4*.25 | D4 C4 F4 | E4*2 C4*.75 C4*.25 | D4 C4 G4 | F4*2 C4*.75 C4*.25 | C5 A4 F4 | E4 D4 Bb4*.75 Bb4*.25 | A4 F4 G4 | F4*2 r',
  yankee: 'G4 G4 A4 B4 | G4 B4 A4 D4 | G4 G4 A4 B4 | G4*2 F#4*2 | G4 G4 A4 B4 | C5 B4 A4 G4 | F#4 D4 E4 F#4 | G4*2 G4*2 | E4*1.5 F#4*.5 E4 D4 | E4 F#4 G4*2 | D4*1.5 E4*.5 D4 C4 | B3*2 D4*2 | E4*1.5 F#4*.5 E4 D4 | E4 F#4 G4 E4 | D4 G4 F#4 A4 | G4*2 G4*2',
  bonnie: 'r*2 D4 | B4 A4 G4 | A4 G4 E4 | D4 B3*4 D4 | B4 A4 G4 | G4 F#4 G4 | A4*5 D4 | B4 A4 G4 | A4 G4 E4 | D4 B3*4 D4 | E4 A4 G4 | F#4 E4 F#4 | G4*5 r | D4*3 | G4*3 | E4*3 | A4*3 | F#4 F#4 F#4 | F#4 E4 F#4 | G4*2 A4 | B4*3 | D4*3 | G4*3 | E4*3 | A4*3 | F#4 F#4 F#4 | F#4 E4 F#4 | G4*6',
  amazing: 'r*2 C4 | F4*2 A4*.5 F4*.5 | A4*2 G4 | F4*2 D4 | C4*2 C4 | F4*2 A4*.5 F4*.5 | A4*2 G4 | C5*2 A4 | C5*1.5 A4*.5 C5*.5 A4*.5 | F4*2 C4 | D4*1.5 F4*.5 F4*.5 D4*.5 | C4*2 C4 | F4*2 A4*.5 F4*.5 | A4*2 G4 | F4*3',
  sailor: twice('A4 A4*.5 A4*.5 A4 A4*.5 A4*.5 | A4 D4 F4 A4 | G4 G4*.5 G4*.5 G4 G4*.5 G4*.5 | G4 C4 E4 G4 | A4 A4*.5 A4*.5 A4 A4*.5 A4*.5 | A4 B4 C5 D5 | C5 A4 G4 E4 | D4*2 D4*2'),
  danny: 'r*2.5 B3*.5 C4*.5 D4*.5 | E4*1.5 D4*.5 E4*.5 A4*.5 G4*.5 E4*.5 | D4*.5 C4*.5 A3 r*.5 C4*.5 E4*.5 F4*.5 | G4*1.5 A4*.5 G4*.5 E4*.5 C4*.5 E4*.5 | D4*2 r*.5 B3*.5 C4*.5 D4*.5 | E4*1.5 D4*.5 E4*.5 A4*.5 G4*.5 E4*.5 | D4*.5 C4*.5 A3*.5 G#3*.5 A3*.5 B3*.5 C4*.5 D4*.5 | E4*1.5 F4*.5 E4*.5 D4*.5 C4*.5 D4*.5 | C4*2 r*.5 G4*.5 A4*.5 B4*.5 | C5*1.5 B4*.5 B4*.5 A4*.5 G4*.5 E4*.5 | G4*.5 E4*.5 C4 r*.5 G4*.5 A4*.5 B4*.5 | C5*1.5 B4*.5 B4*.5 A4*.5 G4*.5 E4*.5 | D4*2 r*.5 G4*.5 G4*.5 G4*.5 | E5*1.5 D5*.5 D5*.5 C5*.5 A4*.5 C5*.5 | G4*.5 E4*.5 C4 r*.5 B3*.5 C4*.5 D4*.5 | E4*.5 A4*.5 G4*.5 E4*.5 D4*.5 C4*.5 A3*.5 B3*.5 | C4*2.5 r*1.5',
  surprise: 'C4*.5 C4*.5 E4*.5 E4*.5 | G4*.5 G4*.5 E4 | F4*.5 F4*.5 D4*.5 D4*.5 | B3*.5 B3*.5 G3 | C4*.5 C4*.5 E4*.5 E4*.5 | G4*.5 G4*.5 E4 | C5*.5 C5*.5 F#4*.5 F#4*.5 | G4 G3*.5 r*.5 | C4*.5 C4*.5 E4*.5 E4*.5 | G4*.5 G4*.5 E4 | F4*.5 F4*.5 D4*.5 D4*.5 | B3*.5 B3*.5 G3 | C4*.5 C4*.5 E4*.5 E4*.5 | G4*.5 G4*.5 E4 | C5*.5 C5*.5 F#4*.5 F#4*.5 | G4*.5 r*.5 G5',
  largo: 'E4*1.5 G4*.5 G4*2 | E4*1.5 D4*.5 C4*2 | D4*1.5 E4*.5 G4*1.5 E4*.5 | D4*4 | E4*1.5 G4*.5 G4*2 | E4*1.5 D4*.5 C4*2 | D4 E4 D4*1.5 C4*.5 | C4*4 | A4*1.5 C5*.5 C5*2 | B4 G4 A4*2 | A4 C5 B4 G4 | A4*4 | A4*1.5 C5*.5 C5*2 | B4 G4 A4*2 | A4 C5 B4 G4 | A4*4 | E4*1.5 G4*.5 G4*2 | E4*1.5 D4*.5 C4*2 | D4*1.5 E4*.5 G4*1.5 E4*.5 | D4*4 | E4*1.5 G4*.5 G4*2 | C4*1.5 D4*.5 E4*2 | D4 C4 D4*1.5 A3*.5 | C4*4',
  brahms: 'r*2 E4*.5 E4*.5 | G4*1.5 E4*.5 E4 | G4 r E4*.5 G4*.5 | C5 B4*1.5 A4*.5 | A4 G4 D4*.5 E4*.5 | F4 D4 D4*.5 E4*.5 | F4 r D4*.5 F4*.5 | B4*.5 A4*.5 G4 B4 | C5 r C4*.5 C4*.5 | C5*2 A4*.5 F4*.5 | G4*2 E4*.5 C4*.5 | F4 G4 A4 | G4*2 C4*.5 C4*.5 | C5*2 A4*.5 F4*.5 | G4*2 E4*.5 C4*.5 | F4 E4 D4 | C4*3',
  minuet: 'D5 G4*.5 A4*.5 B4*.5 C5*.5 | D5 G4 G4 | E5 C5*.5 D5*.5 E5*.5 F#5*.5 | G5 G4 G4 | C5 D5*.5 C5*.5 B4*.5 A4*.5 | B4 C5*.5 B4*.5 A4*.5 G4*.5 | F#4 G4*.5 A4*.5 B4*.5 G4*.5 | B4 A4*2 | D5 G4*.5 A4*.5 B4*.5 C5*.5 | D5 G4 G4 | E5 C5*.5 D5*.5 E5*.5 F#5*.5 | G5 G4 G4 | C5 D5*.5 C5*.5 B4*.5 A4*.5 | B4 C5*.5 B4*.5 A4*.5 G4*.5 | A4 B4*.5 A4*.5 G4*.5 F#4*.5 | G4*3',
  canon: 'E5*2 D5*2 | C5*2 B4*2 | A4*2 G4*2 | A4*2 B4*2 | C5*2 B4*2 | A4*2 G4*2 | F4*2 E4*2 | F4*2 D4*2 | C4 E4 G4 F4 | E4 C4 E4 D4 | C4 A3 C4 G4 | F4 A4 G4 F4 | E4 C4 D4 B4 | C5 E5 G5 G4 | A4 F4 G4 E4 | C4 C5 C5*1.5 B4*.5 | C5*4',
  toreador: 'C5 D5*.75 C5*.25 | A4 A4 | A4*.75 G4*.25 A4*.75 Bb4*.25 | A4*1.5 r*.5 | Bb4 G4*.75 C5*.25 | A4*1.5 r*.5 | F4 D4*.75 G4*.25 | C4*1.5 r*.5 | G4*2 | G4*.5 D5*.5 C5*.5 Bb4*.5 | A4*.5 G4*.5 A4*.5 Bb4*.5 | A4*1.5 r*.5 | E4 A4 | A4 G#4*.75 B4*.25 | E5*4 | E5*.5 D5*.5 C5*.5 D5*.5 | G4*.5 A4*.5 Bb4*1.5 A4*.5 F4*.5 D5*.5 | C5*2',
  spring: 'r*3.5 C4*.5 | E4*.5 E4*.5 E4*.5 D4*.25 C4*.25 G4*1.5 G4*.25 F4*.25 | E4*.5 E4*.5 E4*.5 D4*.25 C4*.25 G4*1.5 G4*.25 F4*.25 | E4*.5 F4*.25 G4*.25 F4*.5 E4*.5 D4*.5 B3*.5 G3*.5 C4*.5 | E4*.5 E4*.5 E4*.5 D4*.25 C4*.25 G4*1.5 G4*.25 F4*.25 | E4*.5 E4*.5 E4*.5 D4*.25 C4*.25 G4*1.5 G4*.25 F4*.25 | E4*.5 F4*.25 G4*.25 F4*.5 E4*.5 D4 r*.5 C4*.5 | G4*.5 F4*.25 E4*.25 F4*.5 G4*.5 A4*.5 G4 C4*.5 | G4*.5 F4*.25 E4*.25 F4*.5 G4*.5 A4*.5 G4 C4*.5 | A4*.5 G4 F4*.5 E4*.5 D4*.25 C4*.25 D4 | C4 r*.5 C4*.5 G4*.5 F4*.25 E4*.25 F4*.5 G4*.5 | A4*.5 G4 C4*.5 G4*.5 F4*.25 E4*.25 F4*.5 G4*.5 | A4*.5 G4 C4*.5 A4*.5 G4 F4*.5 | E4*.5 D4*.25 C4*.25 D4 C4 r',
  turkish: 'r B3*.25 A3*.25 G#3*.25 A3*.25 | C4*.5 r*.5 D4*.25 C4*.25 B3*.25 C4*.25 | E4*.5 r*.5 F4*.25 E4*.25 D#4*.25 E4*.25 | B4*.25 A4*.25 G#4*.25 A4*.25 B4*.25 A4*.25 G#4*.25 A4*.25 | C5 A4*.5 C5*.5 | B4*.5 A4*.5 G4*.5 A4*.5 | B4*.5 A4*.5 G4*.5 A4*.5 | B4*.5 A4*.5 G4*.5 F#4*.5 | E4 B3*.25 A3*.25 G#3*.25 A3*.25 | C4*.5 r*.5 D4*.25 C4*.25 B3*.25 C4*.25 | E4*.5 r*.5 F4*.25 E4*.25 D#4*.25 E4*.25 | B4*.25 A4*.25 G#4*.25 A4*.25 B4*.25 A4*.25 G#4*.25 A4*.25 | C5 A4*.5 C5*.5 | B4*.5 A4*.5 G4*.5 A4*.5 | B4*.5 A4*.5 G4*.5 A4*.5 | B4*.5 A4*.5 G4*.5 F#4*.5 | E4 r',
  tree: 'r*2.5 C4*.5 | F4*.75 F4*.25 F4 G4 | A4*.75 A4*.25 A4*1.5 A4*.5 | G4*.5 A4*.5 Bb4 E4 | G4 F4 r*.5 C5*.5 | C5*.5 A4*.5 D5*1.5 C5*.5 | C5*.5 Bb4*.5 Bb4*1.5 Bb4*.5 | Bb4*.5 G4*.5 C5*1.5 Bb4*.5 | Bb4*.5 A4*.5 A4 r*.5 C4*.5 | F4*.75 F4*.25 F4 G4 | A4*.75 A4*.25 A4*1.5 A4*.5 | G4*.5 A4*.5 Bb4 E4 | G4 F4 r',
  deck: 'G4*1.5 F4*.5 E4 D4 | C4 D4 E4 C4 | D4*.5 E4*.5 F4*.5 D4*.5 E4*1.5 D4*.5 | C4 B3 C4*2 | G4*1.5 F4*.5 E4 D4 | C4 D4 E4 C4 | D4*.5 E4*.5 F4*.5 D4*.5 E4*1.5 D4*.5 | C4 B3 C4*2 | D4*1.5 E4*.5 F4 D4 | E4*1.5 F4*.5 G4 D4 | E4*.5 F4*.5 G4 A4*.5 B4*.5 C5 | B4 A4 G4*2 | G4*1.5 F4*.5 E4 D4 | C4 D4 E4 C4 | A4*.5 A4*.5 A4*.5 A4*.5 G4*1.5 F4*.5 | E4 D4 C4*2',
  joy: 'C5 B4*.75 A4*.25 | G4*1.5 F4*.5 | E4 D4 | C4*1.5 G4*.5 | A4*1.5 A4*.5 | B4*1.5 B4*.5 | C5*3.5 C5*.5 | C5*.5 B4*.5 A4*.5 G4*.5 | G4*.75 F4*.25 E4*.5 C5*.5 | C5*.5 B4*.5 A4*.5 G4*.5 | G4*.75 F4*.25 E4*.5 E4*.5 | E4*.5 E4*.5 E4*.5 E4*.25 F4*.25 | G4*1.5 F4*.25 E4*.25 | D4*.5 D4*.5 D4*.5 D4*.25 E4*.25 | F4*1.5 E4*.25 D4*.25 | E4*.5 C5 A4*.5 | G4*.75 F4*.25 E4*.5 F4*.5 | E4 D4 | C4*2',
  silent: 'G4*.75 A4*.25 G4*.5 E4*1.5 | G4*.75 A4*.25 G4*.5 E4*1.5 | D5 D5*.5 B4*1.5 | C5 C5*.5 G4*1.5 | A4 A4*.5 C5*.75 B4*.25 A4*.5 | G4*.75 A4*.25 G4*.5 E4*1.5 | A4 A4*.5 C5*.75 B4*.25 A4*.5 | G4*.75 A4*.25 G4*.5 E4*1.5 | D5 D5*.5 F5*.75 D5*.25 B4*.5 | C5*1.5 E5 r*.5 | C5*.75 G4*.25 E4*.5 G4*.75 F4*.25 D4*.5 | C4*2.5 r*.5',
  kings: 'B4 A4*.5 G4 E4*.5 | F#4*.5 G4*.5 F#4*.5 E4 r*.5 | B4 A4*.5 G4 E4*.5 | F#4*.5 G4*.5 F#4*.5 E4 r*.5 | G4 G4*.5 A4 A4*.5 | B4 B4*.5 D5*.5 C5*.5 B4*.5 | A4*.5 B4*.5 A4*.5 G4 F#4*.5 | E4 r*.5 F#4 A4*.5 | G4 G4*.5 G4 D4*.5 | G4 E4*.5 G4 r*.5 | G4 G4*.5 G4 D4*.5 | G4 E4*.5 G4 r*.5 | G4 G4*.5 A4 B4*.5 | C5 B4*.5 A4 B4*.5 | G4 G4*.5 G4 D4*.5 | G4 E4*.5 G4*1.5',
  angels: 'A4 A4 A4 C5 | C5*1.5 Bb4*.5 A4*2 | A4 G4 A4 C5 | A4*1.5 G4*.5 F4*2 | A4 A4 A4 C5 | C5*1.5 Bb4*.5 A4*2 | A4 G4 A4 C5 | A4*1.5 G4*.5 F4*2 | C5*2 D5*.5 C5*.5 Bb4*.5 A4*.5 | Bb4*2 C5*.5 Bb4*.5 A4*.5 G4*.5 | A4*2 Bb4*.5 A4*.5 G4*.5 F4*.5 | G4*1.5 C4*.5 C4*2 | F4 G4 A4 Bb4 | A4*2 G4*2 | C5*2 D5*.5 C5*.5 Bb4*.5 A4*.5 | Bb4*2 C5*.5 Bb4*.5 A4*.5 G4*.5 | A4*2 Bb4*.5 A4*.5 G4*.5 F4*.5 | G4*1.5 C4*.5 C4*2 | F4 G4 A4 Bb4 | A4*2 G4*2 | F4*4',
  rest: 'r*3 E4 | E4 B4 B4 A4 | G4 F#4 E4 D4 | E4 F#4 G4 A4 | B4*3 E4 | E4 B4 B4 A4 | G4 F#4 E4 D4 | E4 F#4 G4 A4 | B4*3 B4 | C5 A4 B4 C5 | D5 E5 B4 A4 | G4 E4 F#4 G4 | A4*2 G4 A4 | B4*2 C5 B4 | B4 A4 G4 F#4 | E4*2 G4*.5 F#4*.5 E4 | A4*2 G4 A4 | B4 C5 D5 E5 | B4 A4 G4 F#4 | E4*3 r',
  carol: [...Array<string>(8).fill('C5 B4*.5 C5*.5 A4'), ...Array<string>(4).fill('E5 D5*.5 E5*.5 C5'), 'A5 A5*.5 A5*.5 G5*.5 F5*.5 | E5 E5*.5 E5*.5 D5*.5 C5*.5 | D5 D5*.5 D5*.5 E5*.5 D5*.5 | A4 A4*.5 A4*.5 A4 | E4*.5 F#4*.5 G#4*.5 A4*.5 B4*.5 C5*.5 | D5*.5 E5*.5 D5 C5 | E4*.5 F#4*.5 G#4*.5 A4*.5 B4*.5 C5*.5 | D5*.5 E5*.5 D5 C5', ...Array<string>(4).fill('C5 B4*.5 C5*.5 A4'), 'A4*3'].join(' | '),
} as const;

/* ---------- a small band for any metre ---------- */

const FOUR = 4 * PPQ, THREE = 3 * PPQ, TWO = 2 * PPQ, EIGHTH = PPQ / 2;
const KEYS: Record<string, number> = Object.fromEntries(DRUM_PIECES.map((d) => [d.key, d.note]));
interface Band { bar: number; bars: number; spans: ChordSpan[] }
/** Calls hit for every character that is not a rest. Patterns count in eighths and repeat until the song ends. */
function each(b: Band, pattern: string, from: number, hit: (t: number, c: string, span: ChordSpan | undefined) => void) {
  const steps = pattern.replace(/[\s|]/g, '');
  if ((steps.length * EIGHTH) % b.bar) throw new Error('Pattern does not fill its bars: ' + pattern);
  for (let i = 0, t = from * b.bar; t < b.bars * b.bar; i++, t += EIGHTH) {
    const c = steps[i % steps.length];
    if (c !== '.') hit(t, c, b.spans.find((s) => t >= s.t && t < s.t + s.d));
  }
}
interface PartOptions { vol?: number; from?: number; d?: number; id?: string; name?: string; reverb?: number; up?: number }
/** R plays the root, 5 the fifth below or above it. */
function bass(b: Band, instrumentId: string, pattern: string, o: PartOptions = {}): BackingPart {
  const notes: NoteEvent[] = [];
  each(b, pattern, o.from ?? 0, (t, c, s) => {
    if (!s) return;
    const root = 36 + s.root, fifth = root + 7 > 47 ? root - 5 : root + 7;
    notes.push({ id: 'b' + notes.length, t, d: Math.min(o.d ?? 80, s.t + s.d - t), n: c === '5' ? fifth : root, v: 0.72 });
  });
  return { id: o.id ?? 'bass', name: o.name ?? 'Bass', instrumentId, volume: o.vol ?? 0.5, notes };
}
/** x strikes the whole chord; a digit picks one of its notes, 1 being the lowest. */
function chords(b: Band, instrumentId: string, pattern: string, o: PartOptions = {}): BackingPart {
  const notes: NoteEvent[] = [];
  each(b, pattern, o.from ?? 0, (t, c, s) => {
    if (!s) return;
    const v = voicing(s), tones = c === 'x' ? v : [v[(Number(c) - 1) % v.length] + (Number(c) > v.length ? 12 : 0)];
    for (const n of tones) notes.push({ id: 'c' + notes.length, t, d: Math.min(o.d ?? 60, s.t + s.d - t), n: n + (o.up ?? 0), v: c === 'x' ? 0.5 : 0.58 });
  });
  return { id: o.id ?? 'chords', name: o.name ?? 'Chords', instrumentId, volume: o.vol ?? 0.4, reverb: o.reverb ?? 0.2, notes };
}
function drums(b: Band, kit: string, rows: Record<string, string>, o: PartOptions = {}): BackingPart {
  const notes: NoteEvent[] = [];
  for (const [key, pattern] of Object.entries(rows)) {
    if (!KEYS[key]) throw new Error('No drum called ' + key);
    each(b, pattern, o.from ?? 0, (t, c) => notes.push({ id: key + t, t, d: 24, n: KEYS[key], v: c === 'X' ? 0.95 : c === 'x' ? 0.75 : 0.42 }));
  }
  return { id: 'drums', name: 'Drums', instrumentId: 'kit:' + kit, volume: o.vol ?? 0.35, notes: notes.sort((x, y) => x.t - y.t) };
}
const pad = (b: Band, instrumentId: string, o: PartOptions = {}): BackingPart =>
  chordPart(b.spans, instrumentId, 'hold', { volume: o.vol ?? 0.3, reverb: 0.35, id: o.id ?? 'pad', name: o.name ?? 'Long chords' });
/** Sleigh bells on every beat. */
const sleigh = (b: Band, pattern: string, vol = 0.28): BackingPart => {
  const notes: NoteEvent[] = [];
  each(b, pattern, 0, (t, c) => notes.push({ id: 's' + t, t, d: 40, n: 60, v: c === 'x' ? 0.65 : 0.4 }));
  return { id: 'sleigh', name: 'Sleigh bells', instrumentId: 'fx:sleigh-bells', volume: vol, notes };
};
/** Another player who starts the same tune later, for rounds and canons. */
const follower = (b: Band, notes: TuneNote[], bars: number, instrumentId: string, o: PartOptions = {}): BackingPart => ({
  id: o.id ?? 'follower', name: o.name ?? 'Follower', instrumentId, volume: o.vol ?? 0.4, reverb: o.reverb ?? 0.25,
  notes: notes.map((n, i): NoteEvent => ({ id: 'f' + i, t: n.t + bars * b.bar, d: n.d, n: n.n + (o.up ?? 0), v: 0.6 })).filter((n) => n.t + n.d <= b.bars * b.bar),
});

interface Song extends Pick<LearnLesson, 'title' | 'subtitle' | 'emoji' | 'color' | 'level' | 'bpm' | 'intro' | 'tips'> {
  key: keyof typeof SONGBOOK;
  course: string;
  bar: number;
  /** Ticks per counted beat. */
  beat?: number;
  chords: string;
  lead: string | ((n: number) => string);
  /** Octaves the sound sits above or below the written note. */
  shift?: number;
  band: (b: Band, notes: TuneNote[]) => BackingPart[];
}
function lesson(s: Song): LearnLesson {
  const { key, course, title, subtitle, emoji, color, level, bpm, intro, tips, bar } = s;
  const { notes, ticks } = tune(SONGBOOK[key], { bar });
  const bars = ticks / bar;
  if (s.chords.split('|').length !== bars) throw new Error(title + ' has ' + bars + ' bars but ' + s.chords.split('|').length + ' bars of chords');
  // The tune's own notes, low to high, from the bottom-left pad.
  const layout = [...new Set(SONGBOOK[key].split(/\s+/).map((x) => x.split('*')[0]).filter((x) => x !== '|' && x !== 'r'))].sort((x, y) => noteNumber(x) - noteNumber(y));
  return {
    id: course + '-' + key, title, subtitle, emoji, color, course, level, bpm, bars, barTicks: bar, beatTicks: s.beat ?? PPQ,
    ...tuneLesson(notes, layout, { instrument: s.lead, shift: s.shift }),
    backingParts: s.band({ bar, bars, spans: chart(s.chords, bar) }, notes), intro, tips,
  };
}
const again = (chordsText: string) => chordsText + ' | ' + chordsText;

/* ---------- campfire songs ---------- */

export const CAMPFIRE: LearnLesson[] = ([
  {
    key: 'row', course: 'campfire', title: 'Row, Row, Row Your Boat', subtitle: 'A round with a friend who starts late', emoji: '🚣', color: '#22d3ee', level: 1, bpm: 116, bar: THREE, beat: EIGHTH,
    chords: again('C | C | C | C | C | C | C | C'), lead: 'synth:steel-drum',
    band: (b, n) => [bass(b, 'synth:finger-bass', 'R..5..', { d: 120 }), chords(b, 'synth:nylon-guitar', '.xx.xx', { vol: 0.32 }), follower(b, n, 2, 'synth:flute', { name: 'Second boat' }), drums(b, 'acoustic', { shaker: 'o.oo.o', kick: 'x.....' })],
    intro: 'Six pads. A second boat starts the same song two bars after you, so hold your course.',
    tips: ['Feel two big swings in every bar.', 'Merrily, merrily: three taps on each pad, going down.', 'When the second boat joins in, listen to your own sound.'],
  },
  {
    key: 'london', course: 'campfire', title: 'London Bridge', subtitle: 'Falling down, very politely', emoji: '🌉', color: '#ff7a59', level: 1, bpm: 112, bar: FOUR,
    chords: again('C | C | G7 | C | C | C | G7 | C'), lead: 'synth:music-box',
    band: (b) => [bass(b, 'synth:finger-bass', 'R...5...'), chords(b, 'synth:accordion', '..x...x.', { vol: 0.26 }), drums(b, 'acoustic', { kick: 'x...x...', snare: '..o...o.' })],
    intro: 'Six pads in a row, and the tune mostly walks to its neighbour.',
    tips: ['Falling down, falling down: the same three steps, from two starting pads.', 'The first note of each verse is a little longer than the second.'],
  },
  {
    key: 'birthday', course: 'campfire', title: 'Happy Birthday', subtitle: 'The one you will really need', emoji: '🎂', color: '#ff5cc8', level: 2, bpm: 108, bar: THREE,
    chords: '- | F | C7 | C7 | F | F | Bb | F F C7 | F | F | C7 | C7 | F | F | Bb | F F C7 | F', lead: 'synth:electric-piano',
    band: (b) => [bass(b, 'synth:finger-bass', 'R.....'), chords(b, 'synth:nylon-guitar', '..x.x.', { vol: 0.36 }), pad(b, 'synth:warm-pad', { vol: 0.2 }), drums(b, 'acoustic', { kick: 'x.....', hatclosed: '..o.o.' }, { from: 1 })],
    intro: 'Learn it once and you are the band at every party. It comes round twice.',
    tips: ['Happy is two quick taps on one pad, just before the bar.', 'The third line has the big jump up to the high pad.', 'Slow down on the name when you play it for real.'],
  },
  {
    key: 'yankee', course: 'campfire', title: 'Yankee Doodle', subtitle: 'With a feather in its cap', emoji: '🪶', color: '#4d8dff', level: 2, bpm: 126, bar: FOUR,
    chords: 'G | G D | G | G D | G | C | D7 | G | C | C | G | G | C | C | G D7 | G', lead: 'synth:flute', shift: 12,
    band: (b) => [bass(b, 'synth:pizzicato', 'R...5...', { vol: 0.6 }), chords(b, 'synth:banjo', '..x...x.', { vol: 0.34 }), drums(b, 'acoustic', { kick: 'x...x...', snare: 'x.xxx.xx' }, { vol: 0.26 })],
    intro: 'March along with a flute on your fingers and a drum behind you.',
    tips: ['The first half steps up from the same pad every time.', 'The second half has a long-short skip. Let it bounce.'],
  },
  {
    key: 'bonnie', course: 'campfire', title: 'My Bonnie Lies Over the Ocean', subtitle: 'Sway like a ship', emoji: '⛵', color: '#3aa9ff', level: 2, bpm: 152, bar: THREE,
    chords: '- | G | C | G | G | G | A7 | D7 | D7 | G | C | G | G | C | D7 | G | G | G | G7 | C | A7 | D7 | D7 | G | G | G | G7 | C | A7 | D7 | D7 | G | G', lead: 'synth:accordion',
    band: (b) => [bass(b, 'synth:finger-bass', 'R.....', { d: 140 }), chords(b, 'synth:nylon-guitar', '..x.x.', { vol: 0.36 }), drums(b, 'acoustic', { kick: 'x.....', shaker: '..o.o.' }), pad({ ...b, spans: b.spans.filter((s) => s.t >= 17 * b.bar) }, 'synth:choir', { vol: 0.24, name: 'The crew' })],
    intro: 'Three beats to every wave. The crew joins in when you bring back your Bonnie.',
    tips: ['Bring back: one long note in each bar. Enjoy the rest.', 'Lean on the first beat of every bar.'],
  },
  {
    key: 'amazing', course: 'campfire', title: 'Amazing Grace', subtitle: 'Slow, warm and only six pads', emoji: '🕊️', color: '#ffe14d', level: 2, bpm: 80, bar: THREE,
    chords: '- | F | F | Bb | F | F | F | C7 | F | F | Bb | F | Dm | F F C7 | F', lead: 'synth:strings',
    band: (b) => [bass(b, 'synth:finger-bass', 'R.....', { d: 270 }), chords(b, 'synth:grand-piano', '123432', { vol: 0.36 }), pad(b, 'synth:organ', { vol: 0.16 })],
    intro: 'Six notes, played as slowly and kindly as you like.',
    tips: ['Wait for the long notes. The silence is part of the song.', 'The two quick notes lead you into the next long one.'],
  },
  {
    key: 'sailor', course: 'campfire', title: 'Drunken Sailor', subtitle: 'Early in the morning', emoji: '🏴‍☠️', color: '#3ddc97', level: 3, bpm: 112, bar: FOUR,
    chords: again('Dm | Dm | C | C | Dm | Dm | C | Dm'), lead: 'synth:accordion',
    band: (b) => [bass(b, 'synth:finger-bass', 'R..RR..5'), chords(b, 'synth:banjo', '..x...x.', { vol: 0.32 }), drums(b, 'acoustic', { kick: 'x...x...', tomlow: '...o..o.', clap: '..x...x.' }), pad({ ...b, spans: b.spans.filter((s) => s.t >= 8 * b.bar) }, 'synth:choir', { vol: 0.28, name: 'The crew' })],
    intro: 'Heave ho! Long, short-short, long, short-short, all on one pad, then a climb.',
    tips: ['Use two hands for the repeated notes.', 'The second line is the first line, one pad lower.', 'The crew sings along the second time.'],
  },
  {
    key: 'danny', course: 'campfire', title: 'Londonderry Air', subtitle: 'The tune of Danny Boy', emoji: '🍀', color: '#7ee787', level: 4, bpm: 72, bar: FOUR,
    chords: '- | C | F | C | G | C | F | C G7 | C | F C | C | F C | G7 | C F | C | C G7 | C', lead: 'synth:flute',
    band: (b) => [bass(b, 'synth:finger-bass', 'R.......', { d: 360 }), chords(b, 'synth:nylon-guitar', '12343432', { vol: 0.36 }), pad(b, 'synth:strings', { vol: 0.2 })],
    intro: 'A big, wide melody that saves its highest note for the end. Take your time.',
    tips: ['Practise the first half alone: it keeps to the lower pads.', 'Three small notes always lead into the next line.', 'The top note comes near the end. Get your hand there early.'],
  },
] satisfies Song[]).map(lesson);

/* ---------- classical hits ---------- */

/** The quiet tune, and then what Haydn had in mind for anyone asleep. */
const surprise = (b: Band): BackingPart[] => {
  const t = b.bars * b.bar - PPQ;
  const hit = (id: string, name: string, instrumentId: string, ns: number[], volume: number): BackingPart => ({ id, name, instrumentId, volume, reverb: 0.3, notes: ns.map((n, i) => ({ id: id + i, t, d: 90, n, v: 1 })) });
  return [
    chords({ ...b, bars: b.bars - 1 }, 'synth:pizzicato', 'x.x.', { vol: 0.3, name: 'Tiptoeing strings' }),
    hit('tutti', 'Whole orchestra', 'synth:brass', [43, 50, 55, 59, 62, 67], 0.8), hit('bang', 'BANG', 'kit:acoustic', [36, 41, 49], 1),
  ];
};
export const CLASSICS: LearnLesson[] = ([
  {
    key: 'surprise', course: 'classics', title: 'The Surprise Symphony', subtitle: 'Haydn wakes up the back row', emoji: '😴', color: '#ffe14d', level: 2, bpm: 72, bar: TWO,
    chords: again('C | C | G7 | G | C | C | D7 | G'), lead: (n) => (n === noteNumber('G5') ? 'synth:brass' : 'synth:pizzicato'),
    band: surprise,
    intro: 'Tiptoe through a sleepy little tune. The last pad is not sleepy at all.',
    tips: ['Almost every note comes twice, so there is time to look ahead.', 'Shhh. Nobody expects the last one.'],
  },
  {
    key: 'largo', course: 'classics', title: 'New World Largo', subtitle: 'Dvořák, homesick', emoji: '🌅', color: '#ff9f1c', level: 2, bpm: 72, bar: FOUR,
    chords: 'C | C | C G | G | C | C | G7 | C | F | Em Am | F G | F | F | Em Am | F G | F | C | C | C G | G | C | C | Dm G7 | C', lead: 'synth:sax',
    band: (b) => [bass(b, 'synth:strings', 'R.......', { d: 370, vol: 0.4 }), pad(b, 'synth:warm-pad', { vol: 0.34 }), chords(b, 'synth:electric-piano', '1.2.3.2.', { vol: 0.28, from: 8 })],
    intro: 'The famous slow tune from the New World Symphony. Long, short, looong.',
    tips: ['The opening comes back at the end, so you learn it once and play it twice.', 'The middle part sits on the higher pads.'],
  },
  {
    key: 'brahms', course: 'classics', title: 'Brahms’ Lullaby', subtitle: 'Try to stay awake', emoji: '🌙', color: '#7b6cff', level: 3, bpm: 84, bar: THREE,
    chords: '- | C | C | C | C | G7 | G7 | G7 | C | F | C | G7 | C | F | C | G7 | C', lead: 'synth:music-box',
    band: (b) => [bass(b, 'synth:pizzicato', 'R.....', { vol: 0.5 }), chords(b, 'synth:glass-pad', '..x.x.', { vol: 0.28, d: 80 }), pad(b, 'synth:warm-pad', { vol: 0.2 })],
    intro: 'A music box winds down for the night. Rock it gently in threes.',
    tips: ['Two quick notes start each line, on the pad you just played or the one beside it.', 'The jump to the top note is a whole octave. Look first, then leap.'],
  },
  {
    key: 'minuet', course: 'classics', title: 'Minuet in G', subtitle: 'From Anna Magdalena Bach’s notebook', emoji: '👑', color: '#ff5cc8', level: 3, bpm: 104, bar: THREE,
    chords: 'G | G | C | G | Am | G | D7 | D7 | G | G | C | G | Am | G | D7 | G', lead: 'synth:harpsichord',
    band: (b) => [bass(b, 'synth:strings', 'R...5.', { vol: 0.42 }), chords(b, 'synth:pizzicato', '..x.x.', { vol: 0.32 })],
    intro: 'Powdered wigs on. It was long thought to be by Bach, but Christian Petzold wrote it.',
    tips: ['One high note, four that climb back to it, then a low pad answers twice.', 'The second half starts just like the first.'],
  },
  {
    key: 'canon', course: 'classics', title: 'Pachelbel’s Canon', subtitle: 'Two violins copy everything you do', emoji: '💒', color: '#c084fc', level: 4, bpm: 104, bar: FOUR,
    chords: 'C G | Am Em | F C | F G | C G | Am Em | F C | F G | C G | Am Em | F C | F G | C G | Am Em | F C | F G | C', lead: 'synth:strings',
    band: (b, n) => [bass(b, 'synth:strings', 'R...R...', { d: 185, vol: 0.46, name: 'Cello' }), chords(b, 'synth:harpsichord', '1.2.3.2.', { vol: 0.26 }), follower(b, n, 4, 'synth:strings', { id: 'second', name: 'Second violin', vol: 0.34 }), follower(b, n, 8, 'synth:strings', { id: 'third', name: 'Third violin', vol: 0.28 })],
    intro: 'Start alone with slow steps down. Four bars later a violin plays what you played, and then another one.',
    tips: ['The first eight bars only step or skip to a pad nearby.', 'It speeds up from bar 9. Slow it down in practice first.', 'Whatever you play, the others follow. No pressure.'],
  },
  {
    key: 'toreador', course: 'classics', title: 'Toreador Song', subtitle: 'Swagger, from Carmen', emoji: '🐂', color: '#ff4d6d', level: 4, bpm: 88, bar: TWO,
    chords: 'F | F | F | F | C7 | F | G7 | C | C7 | C7 | F | F | Am | E7 | Am | Am | G7 | Gm | C7 | F', lead: 'synth:brass',
    band: (b) => [bass(b, 'synth:finger-bass', 'R.5.'), chords(b, 'synth:strings', '.x.x', { vol: 0.34 }), drums(b, 'acoustic', { kick: 'x...', snare: '..o.', hatclosed: 'o.o.' })],
    intro: 'Chin up, cape out. This tune struts, so play the short notes late and the long ones proud.',
    tips: ['Long-short, long-short: the short note belongs to the next one.', 'The quick ornaments are left out so you can keep your swagger.'],
  },
  {
    key: 'spring', course: 'classics', title: 'Spring', subtitle: 'Vivaldi’s sunniest season', emoji: '🌷', color: '#a3e635', level: 4, bpm: 84, bar: FOUR,
    chords: '- | C | C | C G | C | C | C G | C C F C | C C F C | F C C G | C | F C C C | F C F C | C G C C', lead: 'synth:harpsichord', shift: 12,
    band: (b) => [bass(b, 'synth:strings', 'R.R.R.R.', { d: 70, vol: 0.42 }), chords(b, 'synth:pizzicato', '.x.x.x.x', { vol: 0.3 }), pad(b, 'synth:strings', { vol: 0.16 })],
    intro: 'Eight pads and a lot of sunshine. Every line is played twice, so you always get a second go.',
    tips: ['Learn bars 2 and 4 first. Most of the first half is made of them.', 'Bar 8 starts the second tune, from a higher pad.'],
  },
  {
    key: 'turkish', course: 'classics', title: 'Turkish March', subtitle: 'Mozart, at a gallop', emoji: '🎠', color: '#22d3ee', level: 5, bpm: 76, bar: TWO,
    chords: '- | Am | Am | Am | Am | Em | Em | Em B7 | Em | Am | Am | Am | Am | Em | Em | Em B7 | Em', lead: 'synth:grand-piano', shift: 12,
    band: (b) => [bass(b, 'synth:finger-bass', 'R...'), chords(b, 'synth:nylon-guitar', '.xxx', { vol: 0.3 }), drums(b, 'acoustic', { kick: 'x...', tomlow: '..o.', shaker: 'o.oo' }, { from: 1, vol: 0.3 })],
    intro: 'Fourteen pads and very small steps between them. Learn the four-note wiggle and you know half of it.',
    tips: ['Every wiggle is the same shape, moved up. Use both hands.', 'Practice mode waits for you. Start there.', 'When it feels easy, turn up the speed.'],
  },
] satisfies Song[]).map(lesson);

/* ---------- holiday songs ---------- */

const EM_VERSE = 'Em | B7 Em | Em | B7 Em';
export const HOLIDAY: LearnLesson[] = ([
  {
    key: 'joy', course: 'holiday', title: 'Joy to the World', subtitle: 'It starts with a slide down eight pads', emoji: '🎁', color: '#ff4d6d', level: 2, bpm: 84, bar: TWO,
    chords: 'C | C | C G | C | F | G | C | C | C | C | C | C | C | C | G7 | G7 | C | C F | C G7 | C', lead: 'synth:brass',
    band: (b) => [bass(b, 'synth:finger-bass', 'R.5.'), chords(b, 'synth:organ', '.x.x', { vol: 0.2 }), sleigh(b, 'xoxo'), drums(b, 'acoustic', { kick: 'x...', snare: '..o.' }, { vol: 0.28 })],
    intro: 'All eight pads, top to bottom, in one glorious line. That is already the first phrase.',
    tips: ['The first line is a scale going down. Only its rhythm is special.', 'Repeat the sounding joy: small steps, four taps at a time.'],
  },
  {
    key: 'deck', course: 'holiday', title: 'Deck the Halls', subtitle: 'Fa la la la la', emoji: '🎀', color: '#3ddc97', level: 2, bpm: 132, bar: FOUR,
    chords: 'C | C | G C | G C | C | C | G C | G C | G | C G | C G | G D7 G G | C | C | F C | C G7 C C', lead: 'synth:glockenspiel', shift: 12,
    band: (b) => [bass(b, 'synth:finger-bass', 'R...5...'), chords(b, 'synth:accordion', '..x...x.', { vol: 0.26 }), sleigh(b, 'x.o.x.o.'), drums(b, 'acoustic', { kick: 'x...x...', snare2: '..o...o.' }, { vol: 0.26 })],
    intro: 'One line, a fa la la, and the same again. Most of this song is a repeat.',
    tips: ['The fa la las are quick, but they stay on neighbouring pads.', 'The third line is new. The last one has four quick taps on one pad.'],
  },
  {
    key: 'silent', course: 'holiday', title: 'Silent Night', subtitle: 'Soft hands, slow snow', emoji: '❄️', color: '#7dd3fc', level: 3, bpm: 76, bar: THREE, beat: EIGHTH,
    chords: 'C | C | G7 | C | F | C | F | C | G7 | C | C G7 | C', lead: 'synth:choir',
    band: (b) => [bass(b, 'synth:finger-bass', 'R.....', { d: 270, vol: 0.42 }), chords(b, 'synth:nylon-guitar', '123432', { vol: 0.38 }), pad(b, 'synth:glass-pad', { vol: 0.2 })],
    intro: 'It was first sung to a guitar, in a small Austrian church in 1818. So here is a guitar.',
    tips: ['Bars five and seven are the same, and so are six and eight.', 'The highest note is near the end, on heavenly.'],
  },
  {
    key: 'tree', course: 'holiday', title: 'O Christmas Tree', subtitle: 'O Tannenbaum', emoji: '🎄', color: '#a3e635', level: 3, bpm: 96, bar: THREE,
    chords: '- | F F C | F | Gm Gm C7 | C7 F F | F7 Bb Bb | C7 | C7 | F | F F C | F | Gm Gm C7 | C7 F F', lead: 'synth:vibraphone',
    band: (b) => [bass(b, 'synth:finger-bass', 'R.....', { d: 120 }), chords(b, 'synth:nylon-guitar', '..x.x.', { vol: 0.34 }), sleigh(b, 'x.o.o.', 0.2), pad(b, 'synth:warm-pad', { vol: 0.18 })],
    intro: 'The first and last lines are the same. The middle one climbs to the star.',
    tips: ['One short note before each line, then three on the next pad.', 'In the middle, hop down, then jump up.'],
  },
  {
    key: 'kings', course: 'holiday', title: 'We Three Kings', subtitle: 'A long ride by camel', emoji: '🐪', color: '#ffd166', level: 3, bpm: 112, bar: THREE, beat: EIGHTH,
    chords: EM_VERSE + ' | Em D | G | Am B7 | Em D7 | G | C G | G | C G | Em D | C D | G | C G', lead: 'synth:flute',
    band: (b) => [bass(b, 'synth:finger-bass', 'R..R..', { d: 120 }), chords(b, 'synth:sitar', '..x..x', { vol: 0.26 }), drums(b, 'acoustic', { kick: 'x.....', tomlow: '...o..', shaker: 'o.oo.o' }, { vol: 0.32 }), pad({ ...b, spans: b.spans.filter((s) => s.t >= 8 * b.bar) }, 'synth:strings', { vol: 0.24, name: 'Star light' })],
    intro: 'It lopes along like a camel, long-short, long-short, until the star comes out.',
    tips: ['The verse is dark and restless. The chorus sits still on one pad and glows.', 'Long-short, all the way. Rock with it.'],
  },
  {
    key: 'angels', course: 'holiday', title: 'Angels We Have Heard on High', subtitle: 'The longest Gloria ever sung', emoji: '😇', color: '#ff8fa3', level: 3, bpm: 116, bar: FOUR,
    chords: 'F | C7 F | F | C7 F | F | C7 F | F | C7 F | F Dm | Gm C | F Bb | C | F C F Bb | F C | F Dm | Gm C | F Bb | C | F C F Bb | F C | F', lead: 'synth:choir', shift: 12,
    band: (b) => [bass(b, 'synth:finger-bass', 'R...R...', { d: 170 }), chords(b, 'synth:harpsichord', '1.2.3.2.', { vol: 0.24 }), pad(b, 'synth:organ', { vol: 0.15 }), chords(b, 'synth:tubular-bells', 'x.......', { id: 'bells', name: 'Bells', vol: 0.14, from: 8, d: 300 })],
    intro: 'A calm verse, and then one word that rolls all the way down the pads.',
    tips: ['Glo-o-o-ria: hold one, hop up a pad, then walk down.', 'Each roll starts one pad lower than the one before.'],
  },
  {
    key: 'rest', course: 'holiday', title: 'God Rest Ye Merry, Gentlemen', subtitle: 'Moody, in the best way', emoji: '🕯️', color: '#ff9f1c', level: 3, bpm: 132, bar: FOUR,
    chords: '- | Em | Em D | C | B7 | Em | Em D | C | B7 | Am | G Em | Em D | D | G | G B7 | Em | D | G C | G B7 | Em', lead: 'synth:harpsichord',
    band: (b) => [bass(b, 'synth:finger-bass', 'R...5...'), chords(b, 'synth:pizzicato', '..x...x.', { vol: 0.34 }), drums(b, 'acoustic', { kick: 'x...x...', rim: '..o...o.', shaker: 'o.o.o.o.' }, { from: 1, vol: 0.28 }), pad(b, 'synth:strings', { vol: 0.2 })],
    intro: 'Nearly every note is one steady beat, so your hands can learn the path without rushing.',
    tips: ['The first two lines are the same.', 'O tidings of comfort: this is the bit to play loudest.'],
  },
  {
    key: 'carol', course: 'holiday', title: 'Carol of the Bells', subtitle: 'Four notes that never stop', emoji: '🔔', color: '#c084fc', level: 5, bpm: 150, bar: THREE,
    chords: again('Am | G | F | E7') + ' | F | Am | Dm | Am | Am | Am | Dm | Am | E7 | E7 | E7 | E7 | Am | G | F | E7 | Am', lead: 'synth:glockenspiel', shift: 12,
    band: (b) => [
      bass(b, 'synth:strings', 'R.....', { d: 270, vol: 0.46 }), chords(b, 'synth:tubular-bells', '1.....', { vol: 0.26, d: 270, id: 'bells', name: 'Big bells' }),
      chords(b, 'synth:pizzicato', 'x..x..', { vol: 0.3, from: 4 }), pad({ ...b, spans: b.spans.filter((s) => s.t >= 12 * b.bar) }, 'synth:choir', { vol: 0.26 }), drums(b, 'acoustic', { kick: 'x.....', tomlow: '...x..' }, { from: 8, vol: 0.34 }),
    ],
    intro: 'Four notes, over and over, while the storm builds around you. By the Ukrainian composer Mykola Leontovych.',
    tips: ['Get the four-note motif so easy that you stop thinking about it.', 'The motif moves up, jumps to the top, and then you run the whole way up. Twice.'],
  },
] satisfies Song[]).map(lesson);
