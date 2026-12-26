/**
 * A tiny text notation for writing music by hand. One character or unit is a sixteenth; bars are separated by '|'.
 *
 * Drums   X accent, x normal, o soft, g ghost, r two 32nds, t three quick hits, . rest
 * Chords  'Am7 Fmaj7 | C G' shares each bar equally. Rhythms: x hit, o soft hit, - hold, . rest
 * Bass    R root, 5 fifth, 3 third, 7 seventh, 8 octave, a step into the next chord, - hold, . rest
 * Tunes   'E5:4 .:2 G5:2' is note:length, ! accents, ~ softens, T after the length counts in eighth triplets
 */
import { uid } from '../defaults';
import { DRUM_PIECES } from '../sounds/catalog';
import { TICKS_PER_BAR, TICKS_PER_STEP, type ChordQuality, type NoteEvent } from '../types';
import { harmonyAt, pc, place, voiceLead, type Harmony } from './harmony';
import { CHORDS } from './theory';

export const note = (t: number, d: number, n: number, v: number): NoteEvent => ({ id: uid('n'), t: Math.round(t), d: Math.max(1, Math.round(d)), n, v: Math.round(Math.min(1, Math.max(0.05, v)) * 100) / 100 });
export const DRUM = Object.fromEntries(DRUM_PIECES.map((p) => [p.key, p.note])) as Record<string, number>;
const VELOCITY: Record<string, number> = { X: 1, x: 0.8, o: 0.55, g: 0.3 };
const bars = (text: string) => text.split('|').map((b) => {
  const line = b.replace(/\s/g, '');
  if (line.length !== 16) throw new Error('A bar needs 16 steps: ' + line);
  return line;
});
const S = TICKS_PER_STEP;

export type DrumRows = Record<string, string>;

/** One drum hit character at a step. */
export function drumHit(char: string, t: number, piece: number, level = 1): NoteEvent[] {
  if (char === 'r') return [note(t, 12, piece, 0.6 * level), note(t + 12, 12, piece, 0.75 * level)];
  if (char === 't') return [0, 8, 16].map((o, i) => note(t + o, 8, piece, (0.5 + i * 0.12) * level));
  return VELOCITY[char] ? [note(t, S, piece, VELOCITY[char] * level)] : [];
}

/** Rows cycle to fill the length. fills replace whole bars (0-based), only for the rows they name; '*' silences the others. */
export function beat(length: number, rows: DrumRows, fills: Record<number, DrumRows> = {}): NoteEvent[] {
  const out: NoteEvent[] = [];
  for (let bar = 0; bar < length; bar++) {
    const fill = fills[bar], names = new Set([...(fill && '*' in fill ? [] : Object.keys(rows)), ...Object.keys(fill ?? {})]);
    names.delete('*');
    for (const name of names) {
      const source = bars(fill?.[name] ?? rows[name]), line = source[bar % source.length];
      [...line].forEach((c, i) => out.push(...drumHit(c, bar * TICKS_PER_BAR + i * S, DRUM[name])));
    }
  }
  return out.sort((a, b) => a.t - b.t);
}

const SUFFIX: Record<string, ChordQuality> = { '': 'maj', m: 'min', maj: 'maj', maj7: 'maj7', '7': '7', m7: 'min7', m9: 'min9', maj9: 'maj9', add9: 'add9', sus2: 'sus2', sus4: 'sus4', m7b5: 'm7b5', dim: 'dim', dim7: 'dim7', aug: 'aug', '6': '6', m6: 'min6', '5': '5' };
const LETTER: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const accidental = (s: string) => (s === '#' ? 1 : s === 'b' ? -1 : 0);

export function parseChord(symbol: string): { root: number; quality: ChordQuality; tones: number[] } {
  const m = /^([A-G])([#b]?)(.*)$/.exec(symbol), quality = m ? SUFFIX[m[3]] : undefined;
  if (!m || !quality) throw new Error('Unknown chord: ' + symbol);
  const root = pc(LETTER[m[1]] + accidental(m[2]));
  return { root, quality, tones: CHORDS[quality].steps.map((s) => pc(root + s)) };
}
export function parseNote(name: string): number {
  const m = /^([A-G])([#b]?)(-?\d)$/.exec(name);
  if (!m) throw new Error('Unknown note: ' + name);
  return LETTER[m[1]] + accidental(m[2]) + (Number(m[3]) + 1) * 12;
}

/** Chord symbols to a timeline of the given length; short progressions repeat. */
export function progression(text: string, length: number): Harmony[] {
  const source = text.split('|').map((b) => b.trim().split(/\s+/)), out: Harmony[] = [];
  for (let bar = 0; bar < length; bar++) {
    const symbols = source[bar % source.length], d = TICKS_PER_BAR / symbols.length;
    symbols.forEach((sym, i) => { const { root, tones } = parseChord(sym); out.push({ t: bar * TICKS_PER_BAR + i * d, d, root, tones }); });
  }
  return out;
}

/** Hits with holds, as start tick, length and character. Bars cycle; a hold may cross a bar line. */
function rhythm(text: string, length: number): { t: number; d: number; c: string }[] {
  const source = bars(text), out: { t: number; d: number; c: string }[] = [];
  let open: { t: number; d: number; c: string } | null = null;
  for (let bar = 0; bar < length; bar++) {
    [...source[bar % source.length]].forEach((c, i) => {
      if (c === '-') { if (open) open.d += S; return; }
      open = c === '.' ? null : { t: bar * TICKS_PER_BAR + i * S, d: S, c };
      if (open) out.push(open);
    });
  }
  return out;
}

export interface CompOptions { lo?: number; hi?: number; vel?: number; strum?: number }
/** Play the chords in a rhythm, voiced smoothly. A held hit is cut and re-struck when the chord changes beneath it. */
export function comp(timeline: Harmony[], pattern: string, length: number, o: CompOptions = {}): NoteEvent[] {
  const { lo = 52, hi = 76, vel = 0.7, strum = 0 } = o, out: NoteEvent[] = [], voicings = new Map<Harmony, number[]>();
  let prev: number[] | null = null;
  for (const h of timeline) { prev = voiceLead(h.tones, prev, lo, hi); voicings.set(h, prev); }
  for (const hit of rhythm(pattern, length)) {
    const end = Math.min(hit.t + hit.d, length * TICKS_PER_BAR);
    for (let t = hit.t; t < end;) {
      const h = harmonyAt(timeline, t), stop = Math.min(end, h.t + h.d);
      (voicings.get(h) ?? []).forEach((n, i, all) => {
        const late = Math.min(i * strum, stop - t - 1);
        out.push(note(t + late, stop - t - late, n, vel * (hit.c === 'o' ? 0.65 : 1) * (i === all.length - 1 ? 1 : 0.92)));
      });
      t = stop > t ? stop : end;
    }
  }
  return out;
}

export interface BassOptions { lo?: number; vel?: number }
export function bassLine(timeline: Harmony[], pattern: string, length: number, o: BassOptions = {}): NoteEvent[] {
  const { lo = 31, vel = 0.85 } = o;
  return rhythm(pattern, length).map(({ t, d, c }) => {
    const h = harmonyAt(timeline, t), root = lo + pc(h.root - lo), degree = (i: number) => root + pc(h.tones[Math.min(i, h.tones.length - 1)] - h.root);
    let n = root;
    if (c === '8') n = root + 12;
    else if (c === '5') n = degree(2);
    else if (c === '3') n = degree(1);
    else if (c === '7') n = h.tones.length > 3 ? degree(3) : root + 12;
    else if (c === 'a') {
      const next = timeline.find((x) => x.t > t) ?? timeline[0], target = place(next.root, root, lo, lo + 23);
      n = target > root ? target - 1 : target + 1;
    } else if (c !== 'R' && c !== 'r') throw new Error('Unknown bass mark: ' + c);
    return note(t, Math.min(d, length * TICKS_PER_BAR - t), n, vel * (c === 'r' ? 0.7 : t % 96 === 0 ? 1 : 0.9));
  });
}

/** Chord tones one after another. order indexes the voicing upwards, wrapping by octaves; '.' rests. */
export function arpeggio(timeline: Harmony[], order: string, step: number, length: number, o: { lo?: number; hi?: number; vel?: number; gate?: number } = {}): NoteEvent[] {
  const { lo = 60, hi = 76, vel = 0.6, gate = 0.9 } = o, marks = order.trim().split(/\s+/), out: NoteEvent[] = [], voicings = new Map<Harmony, number[]>();
  let prev: number[] | null = null;
  for (const h of timeline) { prev = voiceLead(h.tones, prev, lo, hi); voicings.set(h, prev); }
  for (let i = 0; i * step < length * TICKS_PER_BAR; i++) {
    const mark = marks[i % marks.length];
    if (mark === '.') continue;
    const t = i * step, v = voicings.get(harmonyAt(timeline, t)) ?? [], k = Number(mark);
    out.push(note(t, step * gate, v[k % v.length] + 12 * Math.floor(k / v.length), vel * (t % 96 === 0 ? 1.15 : t % 48 === 0 ? 1 : 0.85)));
  }
  return out;
}

/** A written-out melody. Every bar must add up to sixteen sixteenths. */
export function tune(text: string, length = 0, vel = 0.8): NoteEvent[] {
  const source = text.split('|'), out: NoteEvent[] = [];
  for (let bar = 0; bar < (length || source.length); bar++) {
    let t = bar * TICKS_PER_BAR;
    for (const token of source[bar % source.length].trim().split(/\s+/)) {
      const m = /^([^:]+):([\d.]+)(T?)([!~]?)$/.exec(token);
      if (!m) throw new Error('Unknown note: ' + token);
      const d = Number(m[2]) * (m[3] ? 32 : S), level = m[4] === '!' ? 1.2 : m[4] === '~' ? 0.65 : 1;
      if (m[1] !== '.') for (const name of m[1].split('+')) out.push(note(t, Math.max(6, d * 0.95), parseNote(name), vel * level));
      t += d;
    }
    if (Math.abs(t - (bar + 1) * TICKS_PER_BAR) > 0.01) throw new Error('Bar ' + (bar + 1) + ' is ' + (t - bar * TICKS_PER_BAR) / S + ' steps long: ' + source[bar % source.length]);
  }
  return out;
}
/** Hits of one-shot sounds: rows name an instrument, marks are drum marks. */
export function hits(length: number, rows: Record<string, string>, pitches: Record<string, number> = {}): NoteEvent[] {
  return Object.entries(rows).flatMap(([id, text]) => {
    const source = bars(text);
    return Array.from({ length }, (_, bar) => [...source[bar % source.length]].flatMap((c, i) => drumHit(c, bar * TICKS_PER_BAR + i * S, pitches[id] ?? 60).map((e) => ({ ...e, i: id })))).flat();
  }).sort((a, b) => a.t - b.t);
}
