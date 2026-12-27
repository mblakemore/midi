/** Small notations for writing lessons by hand: drum grids, tunes and chord charts. */
import { DRUM_PIECES } from '../sounds/catalog';
import { chordNotes } from '../music/theory';
import { TICKS_PER_BAR, TICKS_PER_STEP, PPQ, type BackingPart, type ChordQuality, type Lesson, type LessonNote, type NoteEvent, type PadAction } from '../types';

/** Lesson plus the few things only the lesson player needs. */
export interface LearnLesson extends Lesson {
  /** Ticks per displayed bar and beat, for tunes that are not in 4/4. */
  barTicks?: number;
  beatTicks?: number;
}
type PadMap = Lesson['pads'];

/* ---------- drums ---------- */

/** Short names for the kit pieces, on the same pads as the default drum bank so the muscle memory carries over. */
export const DRUM = { K: 0, R: 1, S: 2, C: 3, S2: 4, TL: 5, H: 6, TM: 7, SH: 8, TH: 9, O: 10, P1: 11, P2: 12, CR: 13, CB: 14, RD: 15 } as const;
export type DrumKey = keyof typeof DRUM;
const DRUM_COLORS: Record<DrumKey, string> = {
  K: '#ff4d6d', R: '#ff5cc8', S: '#ffe14d', C: '#ff9f1c', S2: '#ffb84d', TL: '#3ddc97', H: '#22d3ee', TM: '#7ee787', SH: '#a3e635',
  TH: '#b8f34a', O: '#4d8dff', P1: '#ff8fa3', P2: '#94a3ff', CR: '#9b5cff', CB: '#ffd166', RD: '#c084fc',
};
const DRUM_LABELS: Partial<Record<DrumKey, string>> = { H: 'Hat', O: 'Open Hat', TL: 'Low Tom', TM: 'Mid Tom', TH: 'High Tom' };

export const kitPads = (kit: string, keys: DrumKey[]): PadMap =>
  Object.fromEntries(keys.map((k) => {
    const piece = DRUM_PIECES[DRUM[k]];
    return [DRUM[k], { action: { type: 'sound', instrumentId: kit, note: piece.note } as PadAction, label: DRUM_LABELS[k] ?? piece.name, color: DRUM_COLORS[k] }];
  }));

export type Grid = Partial<Record<DrumKey, string>>;
const VEL: Record<string, number> = { X: 1, x: 0.8, o: 0.42 };
const cells = (row: string) => row.replace(/[\s|]/g, '');
/** Delay every second sixteenth; 1 is a full triplet feel. */
const swung = (step: number, swing: number) => step * TICKS_PER_STEP + (step % 2 ? Math.round(swing * 8) : 0);
const byTime = <T extends { t: number }>(a: T, b: T) => a.t - b.t;

/** One character per sixteenth. x = hit, X = accent, o = soft, . = rest; spaces and | are ignored. */
export function drumNotes(grid: Grid, o: { repeat?: number; swing?: number; from?: number } = {}): (LessonNote & { v: number })[] {
  const out: (LessonNote & { v: number })[] = [];
  const steps = Math.max(...Object.values(grid).map((r) => cells(r).length));
  for (const [key, row] of Object.entries(grid) as [DrumKey, string][]) {
    [...cells(row)].forEach((c, i) => {
      if (c === '.') return;
      if (!(c in VEL)) throw new Error('Unknown drum character ' + c);
      for (let r = 0; r < (o.repeat ?? 1); r++) out.push({ t: (o.from ?? 0) * TICKS_PER_BAR + swung(i + r * steps, o.swing ?? 0), pad: DRUM[key], v: VEL[c] });
    });
  }
  return out.sort((a, b) => a.t - b.t || a.pad - b.pad);
}
/** The lesson form: no velocities, optional hand hints per pad. */
export const drumLesson = (grids: { grid: Grid; repeat?: number }[], o: { swing?: number; hints?: Partial<Record<DrumKey, string>> } = {}): LessonNote[] => {
  let bar = 0;
  const hint = new Map(Object.entries(o.hints ?? {}).map(([k, v]) => [DRUM[k as DrumKey] as number, v]));
  return grids.flatMap(({ grid, repeat = 1 }) => {
    const notes = drumNotes(grid, { repeat, swing: o.swing, from: bar });
    bar += repeat * Math.ceil(Math.max(...Object.values(grid).map((r) => cells(r).length)) / 16);
    return notes.map(({ t, pad }) => (hint.has(pad) ? { t, pad, hint: hint.get(pad) } : { t, pad }));
  }).sort((a, b) => a.t - b.t || a.pad - b.pad);
};

export const drumPart = (kit: string, bars: number, grid: Grid, o: { volume?: number; swing?: number; id?: string; name?: string; from?: number } = {}): BackingPart => {
  const len = Math.ceil(Math.max(...Object.values(grid).map((r) => cells(r).length)) / 16);
  const from = o.from ?? 0;
  const end = bars * TICKS_PER_BAR;
  return {
    id: o.id ?? 'drums', name: o.name ?? 'Drums', instrumentId: kit, volume: o.volume ?? 0.7,
    notes: drumNotes(grid, { repeat: Math.ceil((bars - from) / len), swing: o.swing, from }).filter((n) => n.t < end)
      .map((n, i): NoteEvent => ({ id: 'd' + i, t: n.t, d: TICKS_PER_STEP, n: DRUM_PIECES[n.pad].note, v: n.v })),
  };
};

/* ---------- tunes ---------- */

const PC: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
export function noteNumber(name: string): number {
  const m = /^([A-G])([#b]?)(-?\d)$/.exec(name);
  if (!m) throw new Error('Bad note ' + name);
  return PC[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) + (Number(m[3]) + 1) * 12;
}
export interface TuneNote { t: number; d: number; n: number }
/**
 * "C4 D4*2 r E4*.5 | ..." : a note lasts one unit unless it says otherwise, r is a rest.
 * Every bar line is checked, so a typing slip fails loudly instead of teaching a wrong rhythm.
 */
export function tune(text: string, o: { unit?: number; bar?: number } = {}): { notes: TuneNote[]; ticks: number } {
  const unit = o.unit ?? PPQ, bar = o.bar ?? TICKS_PER_BAR;
  const notes: TuneNote[] = [];
  let t = 0;
  for (const token of text.trim().split(/\s+/)) {
    if (token === '|') { if (t % bar) throw new Error('Bar line at tick ' + t + ' in: ' + text.slice(0, 40)); continue; }
    const [name, len] = token.split('*');
    const d = Math.round((len ? Number(len) : 1) * unit);
    if (!(d > 0)) throw new Error('Bad length ' + token);
    if (name !== 'r') notes.push({ t, d, n: noteNumber(name) });
    t += d;
  }
  if (t % bar) throw new Error('Tune does not fill its last bar: ' + text.slice(0, 40));
  return { notes, ticks: t };
}

const TONE_COLORS = ['#ff4d6d', '#ff7a59', '#ff9f1c', '#f7b731', '#ffe14d', '#3ddc97', '#2fd6b5', '#22d3ee', '#3aa9ff', '#4d8dff', '#7b6cff', '#c084fc'];
const NAMES = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'B♭', 'B'];
const pc = (n: number) => ((n % 12) + 12) % 12;
/** Pads that hold the white keys from middle C: bottom row C D E F, next row G A B C. */
export const C_MAJOR = ['C4', 'D4', 'E4', 'F4', 'G4', 'A4', 'B4', 'C5'];

/** Put a tune on pads. layout[i] is the note on pad i; only notes the tune uses light up. */
export function tuneLesson(notes: TuneNote[], layout: string[], o: { instrument: string | ((n: number, pad: number) => string); shift?: number }): { pads: PadMap; notes: LessonNote[] } {
  const numbers = layout.map(noteNumber);
  const pads: PadMap = {};
  const labelFor = (pad: number) => {
    const n = numbers[pad], base = layout[pad].replace(/-?\d$/, '').replace('#', '♯').replace('b', '♭');
    const twin = numbers.find((x) => x !== n && pc(x) === pc(n));
    if (twin === undefined) return base;
    return Math.min(n, twin) < 60 ? (n < twin ? 'Low ' : '') + base : (n > twin ? 'High ' : '') + base;
  };
  const out = notes.map((x): LessonNote => {
    const pad = numbers.indexOf(x.n);
    if (pad < 0) throw new Error('Note ' + x.n + ' is not on a pad');
    if (!pads[pad]) {
      const instrumentId = typeof o.instrument === 'function' ? o.instrument(x.n, pad) : o.instrument;
      const note = x.n + (o.shift ?? 0);
      pads[pad] = { action: instrumentId.startsWith('fx:') ? { type: 'sound', instrumentId, note } : { type: 'note', instrumentId, note }, label: labelFor(pad), color: TONE_COLORS[pc(x.n)] };
    }
    return { t: x.t, pad, d: x.d };
  });
  return { pads, notes: out };
}

/* ---------- chords ---------- */

const SUFFIX: Record<string, ChordQuality> = { '': 'maj', m: 'min', '7': '7', maj7: 'maj7', m7: 'min7', m9: 'min9', maj9: 'maj9', dim: 'dim', sus4: 'sus4', add9: 'add9' };
export interface ChordSpan { t: number; d: number; root: number; quality: ChordQuality; name: string }
export function parseChord(name: string): { root: number; quality: ChordQuality } {
  const m = /^([A-G])([#b]?)(.*)$/.exec(name);
  const quality = m ? SUFFIX[m[3]] : undefined;
  if (!m || !quality) throw new Error('Bad chord ' + name);
  return { root: pc(PC[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0)), quality };
}
/** "C | F G | -" : chords share their bar equally, - is an empty bar. */
export function chart(text: string, bar = TICKS_PER_BAR): ChordSpan[] {
  return text.split('|').flatMap((cell, i) => {
    const names = cell.trim().split(/\s+/);
    return names.flatMap((name, j) => (name === '-' ? [] : [{ t: i * bar + (j * bar) / names.length, d: bar / names.length, name, ...parseChord(name) }]));
  });
}
/** Close voicing around middle C, so neighbouring chords move smoothly. */
export const voicing = (c: ChordSpan) => [...new Set(chordNotes(c.root, c.quality).map((n) => 55 + pc(n - 55)))].sort((a, b) => a - b);
const bassNote = (root: number) => 36 + root;

type Feel = 'hold' | 'stabs' | 'offbeat' | 'arp' | 'pulse';
export function chordPart(spans: ChordSpan[], instrumentId: string, feel: Feel, o: { volume?: number; reverb?: number; id?: string; name?: string; pan?: number } = {}): BackingPart {
  const notes: NoteEvent[] = [];
  const add = (t: number, d: number, n: number, v: number) => notes.push({ id: 'c' + notes.length, t, d, n, v });
  for (const c of spans) {
    const v = voicing(c);
    if (feel === 'hold') v.forEach((n) => add(c.t, c.d - 6, n, 0.55));
    else if (feel === 'arp') { const up = [...v, ...v.slice(1, -1).reverse()]; for (let i = 0; i * 48 < c.d; i++) add(c.t + i * 48, 60, up[i % up.length] + 12, i % 4 ? 0.45 : 0.6); }
    else if (feel === 'pulse') for (let t = 0; t < c.d; t += PPQ) v.forEach((n) => add(c.t + t, 80, n, t ? 0.42 : 0.56));
    else for (let t = 0; t < c.d; t += PPQ) {
      const at = c.t + t;
      if (feel === 'offbeat') v.forEach((n) => add(at + 48, 30, n, 0.5));
      else if ((at / PPQ) % 2 === 1) v.forEach((n) => add(at, 40, n, 0.55));
    }
  }
  return { id: o.id ?? 'chords', name: o.name ?? 'Chords', instrumentId, volume: o.volume ?? 0.5, pan: o.pan, reverb: o.reverb ?? 0.2, notes: notes.sort(byTime) };
}
export function bassPart(spans: ChordSpan[], instrumentId: string, feel: 'long' | 'oompah' | 'eighths' | 'groove' | 'offbeat', o: { volume?: number } = {}): BackingPart {
  const notes: NoteEvent[] = [];
  const add = (t: number, d: number, n: number, v = 0.75) => notes.push({ id: 'b' + notes.length, t, d, n, v });
  for (const c of spans) {
    const root = bassNote(c.root), fifth = root + 7 > 47 ? root - 5 : root + 7;
    if (feel === 'long') add(c.t, c.d - 8, root);
    else if (feel === 'eighths') for (let t = 0; t < c.d; t += 48) add(c.t + t, 38, root, t % PPQ ? 0.6 : 0.78);
    else if (feel === 'offbeat') for (let t = 0; t < c.d; t += PPQ) add(c.t + t + 48, 40, root);
    else if (feel === 'oompah') for (let t = 0; t < c.d; t += PPQ * 2) add(c.t + t, 80, (t / (PPQ * 2)) % 2 ? fifth : root);
    else for (const [t, d, n] of [[0, 64, root], [72, 22, root], [144, 40, root + 12], [240, 40, fifth], [288, 64, root]] as const) if (t < c.d) add(c.t + t, d, n);
  }
  return { id: 'bass', name: 'Bass', instrumentId, volume: o.volume ?? 0.65, notes: notes.sort(byTime) };
}

const CHORD_LABEL: Partial<Record<ChordQuality, string>> = { maj: '', min: 'm', min7: 'm7', '7': '7', maj7: 'maj7', min9: 'm9', maj9: 'maj9' };
/** Chord names on pads in the given order, bottom-left first. */
export const chordPads = (names: string[], instrumentId: string): PadMap =>
  Object.fromEntries(names.map((name, i) => {
    const { root, quality } = parseChord(name);
    return [i, { action: { type: 'chord', instrumentId, root: 48 + root + (root < 5 ? 12 : 0), quality } as PadAction, label: NAMES[root] + (CHORD_LABEL[quality] ?? quality), color: TONE_COLORS[root] }];
  }));
/** Bars of "name*beats", e.g. "C*2 G*2 | Am*4". */
export function chordLesson(text: string, names: string[]): LessonNote[] {
  let t = 0;
  const out: LessonNote[] = [];
  for (const token of text.trim().split(/\s+/)) {
    if (token === '|') { if (t % TICKS_PER_BAR) throw new Error('Chord bar is not full: ' + text); continue; }
    const [name, len] = token.split('*');
    const d = Math.round(Number(len ?? 1) * PPQ);
    if (name !== 'r') { const pad = names.indexOf(name); if (pad < 0) throw new Error('No pad for ' + name); out.push({ t, pad, d }); }
    t += d;
  }
  if (t % TICKS_PER_BAR) throw new Error('Chord bar is not full: ' + text);
  return out;
}
/** Shift a part later by whole bars. */
export const fromBar = (part: BackingPart, bars: number): BackingPart => ({ ...part, notes: part.notes.map((n) => ({ ...n, t: n.t + bars * TICKS_PER_BAR })) });
