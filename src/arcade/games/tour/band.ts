/** Turns a song and a list of bars into band parts. Works in any metre: everything is counted in the song's own steps. No DOM, no audio. */
import { tune } from '../../../learn/dsl';
import { harmonyAt, pc, voiceLead, type Harmony } from '../../../music/harmony';
import { DRUM, drumHit, note, parseChord } from '../../../music/notation';
import type { NoteEvent } from '../../../types';
import type { Song } from '../../types';
import { barTicks, type Song8 } from './songs';

export type Role = 'intro' | 'tune' | 'noise' | 'build' | 'end' | 'last';
/** src is the bar of the written tune whose replies belong here, 0 for none. */
export interface FormBar { chord: string; energy: number; role: Role; src: number }
export type Part = Song['parts'][number];

/** The tune at a place in the form: only its start ticks matter here. */
export type Onset = { t: number };

const timeline = (form: FormBar[], bar: number): Harmony[] => form.flatMap((f, i) => {
  const names = f.chord.trim().split(/\s+/), d = bar / names.length;
  return names.map((n, j) => { const { root, tones } = parseChord(n); return { t: i * bar + j * d, d, root, tones }; });
});
/** Written lines; A+B sounds both. */
function lines(text: string, unit: number, bar: number) {
  const one = (pick: string) => tune(text.replace(/(\S+?)\+(\S+)/g, pick), { unit, bar }).notes;
  const a = one('$1'), b = text.includes('+') ? one('$2') : [];
  return [...a, ...b.filter((x) => !a.some((y) => y.t === x.t && y.n === x.n))];
}

export function arrange(song: Song8, form: FormBar[], melody: Onset[]): Part[] {
  const bar = barTicks(song), step = bar / song.steps, b = song.band, chords = timeline(form, bar), total = form.length * bar;
  const drums: NoteEvent[] = [], bass: NoteEvent[] = [], comp: NoteEvent[] = [], pad: NoteEvent[] = [], roll: NoteEvent[] = [], answer: NoteEvent[] = [], riff: NoteEvent[] = [];
  const at = (i: number) => form[Math.min(form.length - 1, Math.max(0, i))];
  const level = (f: FormBar) => Math.min(3, Math.max(0, f.energy)) as 0 | 1 | 2 | 3;

  /* drums */
  form.forEach((f, i) => {
    const t0 = i * bar, next = form[i + 1], put = (row: string, piece: string, gain = 1) => { const all = row.split('|'), line = all[i % all.length]; if (line.length !== song.steps) throw new Error(song.id + ': a drum bar needs ' + song.steps + ' steps: ' + line); [...line].forEach((c, k) => drums.push(...drumHit(c, t0 + k * step, DRUM[piece], gain))); };
    if (f.role === 'noise') { for (let k = 0; k < song.beats; k++) drums.push(note(t0 + k * 96, 24, DRUM.kick, 1), note(t0 + k * 96, 24, DRUM.clap, 0.75)); return; }
    if (f.role === 'build') {
      const from = form.slice(0, i).reverse().findIndex((x) => x.role !== 'build'), done = from < 0 ? i : from;
      let len = done + 1; while (form[i + len - done]?.role === 'build') len++;
      const each = 96 / (done / len < 0.5 ? 2 : 4);
      for (let t = 0; t < bar; t += each) { const p = (done + t / bar) / len; if (i * bar + t < total) drums.push(note(t0 + t, each, DRUM.snare, 0.25 + 0.7 * p)); }
      for (let k = 0; k < song.beats; k++) drums.push(note(t0 + k * 96, 24, DRUM.kick, 0.9));
      return;
    }
    if (f.role === 'last') { for (const p of ['kick', 'crash', 'tomlow']) drums.push(note(t0, 96, DRUM[p], 1)); return; }
    if (f.role === 'end') { for (let k = 0; k < song.beats; k++) drums.push(note(t0 + k * 96, 48, DRUM.kick, 1), note(t0 + k * 96, 48, DRUM.snare, 0.8), ...(k ? [] : [note(t0, 96, DRUM.crash, 0.9)])); put(b.fill[Object.keys(b.fill)[0]], Object.keys(b.fill)[0], 0.6); return; }
    const rows = b.drums[level(f)], up = !!next && next.energy > f.energy, filled = f.energy >= 1 && (up || (i + 1) % 8 === 0) && f.role === 'tune';
    for (const [piece, row] of Object.entries(filled ? { ...(rows.kick ? { kick: rows.kick } : {}), ...b.fill } : rows)) put(row, piece, filled ? 0.8 : 1);
    if (f.role === 'tune' && f.energy >= 2 && (i === 0 || at(i - 1).energy < f.energy || at(i - 1).role !== 'tune')) drums.push(note(t0, 96, DRUM.crash, 0.75));
  });

  /** Rhythm marks over the form; a hold may cross a bar line. */
  const rhythm = (pick: (f: FormBar) => string) => {
    const out: { t: number; d: number; c: string }[] = [];
    let open: (typeof out)[number] | null = null;
    form.forEach((f, i) => {
      const all = pick(f).split('|'), line = all[i % all.length];
      if (line.length !== song.steps) throw new Error(song.id + ': a bar needs ' + song.steps + ' steps: ' + line);
      [...line].forEach((c, k) => { if (c === '-') { if (open) open.d += step; return; } open = c === '.' ? null : { t: i * bar + k * step, d: step, c }; if (open) out.push(open); });
    });
    return out;
  };
  const beats = (c: string, off = '.') => (c + off.repeat(song.steps / song.beats - 1)).repeat(song.beats), hold = (c: string) => c + '-'.repeat(song.steps - 1);

  /* bass */
  const lo = 31;
  for (const { t, d, c } of rhythm((f) => (f.role === 'noise' ? beats('R') : f.role === 'build' ? beats('R', '-') : f.role === 'last' ? hold('R') : f.role === 'end' ? beats('R', '-') : b.bass.steps[level(f)]))) {
    const h = harmonyAt(chords, t), root = lo + pc(h.root - lo), deg = (i: number) => root + pc(h.tones[Math.min(i, h.tones.length - 1)] - h.root);
    let n = c === '8' ? root + 12 : c === '5' ? deg(h.tones.length > 2 ? 2 : 1) : c === '3' ? deg(1) : root;
    if (c === 'a') { const later = chords.find((x) => x.t > t) ?? chords[0], goal = lo + pc(later.root - lo); n = goal > root ? goal - 1 : goal + 1; }
    bass.push(note(t, Math.min(d * 0.95, total - t), n, t % 96 ? 0.72 : 0.88));
  }

  /* chords: one smooth voicing per chord */
  const voices = (from: number, to: number) => { const m = new Map<Harmony, number[]>(); let prev: number[] | null = null; for (const h of chords) { prev = voiceLead(h.tones, prev, from, to); m.set(h, prev); } return m; };
  const mid = voices(b.chords.lo ?? 52, b.chords.hi ?? 74), low = voices(48, 69), high = voices(64, 82);
  for (const { t, d, c } of rhythm((f) => (f.role === 'noise' ? '.'.repeat(song.steps) : f.role === 'build' ? beats('o') : f.role === 'last' ? hold('x') : f.role === 'end' ? beats('x') : b.chords.steps[level(f)]))) {
    (mid.get(harmonyAt(chords, t)) ?? []).forEach((n, i) => comp.push(note(t + i * (b.chords.strum ?? 0), d * 0.92, n, c === 'o' ? 0.46 : 0.68)));
  }
  for (const h of chords) {
    const f = at(Math.floor(h.t / bar));
    if (f.role === 'noise' || (f.energy < 1 && f.role === 'tune')) continue;
    for (const n of low.get(h) ?? []) pad.push(note(h.t, h.d - 4, n, 0.4 + 0.08 * f.energy + (f.role === 'build' ? 0.15 : 0)));
  }
  if (b.roll) {
    const order = b.roll.order.split(' ').map(Number);
    for (let t = 0, i = 0; t < total; t += b.roll.every, i++) {
      const f = at(Math.floor(t / bar));
      if (f.role !== 'tune' && f.role !== 'intro') continue;
      if (f.energy < b.roll.from) continue;
      const v = high.get(harmonyAt(chords, t)) ?? [], k = order[i % order.length];
      roll.push(note(t, b.roll.every * 0.9, v[k % v.length] + 12 * Math.floor(k / v.length), t % 96 ? 0.5 : 0.68));
    }
  }

  /* the counter line: written replies, or chord tones that walk through the gaps of the tune */
  const lift = 12 * (b.answer.octave ?? 0);
  if (song.replies) {
    const written = lines(song.replies, song.unit, bar);
    form.forEach((f, i) => { if (f.src > 0 && f.energy >= b.answer.from) for (const n of written) if (Math.floor(n.t / bar) === f.src) answer.push(note(i * bar + (n.t % bar), n.d * 0.8, n.n, 0.8)); });
  } else {
    const marks = [...new Set(melody.map((m) => m.t))].sort((x, y) => x - y), small = song.unit === 32 ? 32 : 48;
    marks.forEach((t, i) => {
      const end = marks[i + 1] ?? Math.min(total, t + bar), f = at(Math.floor(t / bar));
      if (end - t < 180 || f.energy < b.answer.from) return;
      let k = i % 2 ? 3 : 0;
      for (let u = t + 96; u <= end - 48 && u < total; u += small) {
        const g = at(Math.floor(u / bar));
        if (g.role !== 'tune') break;
        const v = high.get(harmonyAt(chords, u)) ?? [];
        answer.push(note(u, small * 0.9, v[k % v.length] + 12 * Math.floor(k / v.length) - 12 + lift, 0.66)); k += i % 2 ? -1 : 1;
        if (k < 0) k = 1;
      }
    });
  }
  const hook = lines(b.riff.text, song.unit, bar);
  let hooked = 0;
  form.forEach((f, i) => { if (f.role !== 'intro') return; const k = hooked++ % 2; for (const n of hook) if (Math.floor(n.t / bar) === k) riff.push(note(i * bar + (n.t % bar), n.d * 0.92, n.n, 0.8)); });

  const part = (id: string, instrumentId: string, volume: number, notes: NoteEvent[], o: Partial<Part> = {}): Part => ({ id, instrumentId, volume, notes: notes.filter((n) => n.t < total).sort((x, y) => x.t - y.t), ...o });
  return [
    part('drums', b.kit, 0.55, drums, { reverb: 0.08 }), part('bass', b.bass.id, b.bass.volume ?? 0.6, bass), part('chords', b.chords.id, b.chords.volume ?? 0.35, comp, { pan: -0.3, reverb: 0.18 }),
    part('pad', b.pad.id, b.pad.volume ?? 0.3, pad, { reverb: 0.35 }), part('roll', b.roll?.id ?? b.chords.id, b.roll?.volume ?? 0.2, roll, { pan: 0.35, reverb: 0.25 }),
    part('answer', b.answer.id, b.answer.volume ?? 0.3, answer, { pan: 0.25, reverb: 0.3, delay: 0.1 }), part('riff', b.riff.id, b.riff.volume ?? 0.3, riff, { reverb: 0.25 }),
  ].filter((p) => p.notes.length);
}
