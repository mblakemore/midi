/**
 * Project to absolute-time notes. Pure. The live scheduler asks for small windows of exactly the same events,
 * so what you hear and what you export cannot drift apart.
 *
 * Track mute and solo are not applied here: the mixer strips own them in both the live and the offline graph.
 * Muted backing parts are left out, because all parts share one strip.
 */
import { getBacking } from '../music/backing';
import { backingTranspose } from '../music/harmony';
import { PPQ, TICKS_PER_BAR, TICKS_PER_STEP, type NoteEvent, type Pattern, type Project, type ScheduledNote, type TriggerOptions } from '../types';

export interface FlattenOptions { mode: 'song' | 'pattern'; patternId?: string; loops?: number; includeBacking?: boolean }

/* ---------- time ---------- */

const PAIR = TICKS_PER_STEP * 2;
/** Swing 1 delays every second sixteenth by half a step (75%); 0.66 lands on the triplet. */
const swingShift = (swing: number) => Math.min(1, Math.max(0, swing)) * (TICKS_PER_STEP / 2);

/** Straight tick to swung tick. Continuous and strictly increasing, so note lengths stay positive. */
export function warpTick(tick: number, swing: number): number {
  const s = swingShift(swing);
  if (!s) return tick;
  const base = Math.floor(tick / PAIR) * PAIR, u = tick - base, long = TICKS_PER_STEP + s;
  return base + (u <= TICKS_PER_STEP ? (u * long) / TICKS_PER_STEP : long + ((u - TICKS_PER_STEP) * (PAIR - long)) / TICKS_PER_STEP);
}
/** Inverse of warpTick. */
export function unwarpTick(warped: number, swing: number): number {
  const s = swingShift(swing);
  if (!s) return warped;
  const base = Math.floor(warped / PAIR) * PAIR, u = warped - base, long = TICKS_PER_STEP + s;
  return base + (u <= long ? (u * TICKS_PER_STEP) / long : TICKS_PER_STEP + ((u - long) * TICKS_PER_STEP) / (PAIR - long));
}
export const secondsPerTick = (bpm: number): number => 60 / (bpm * PPQ);
export function tickToSeconds(tick: number, bpm: number, swing = 0): number { return warpTick(tick, swing) * secondsPerTick(bpm); }

/* ---------- events ---------- */

/** A sounding note at a straight (unswung) tick. */
export interface TickNote extends Omit<TriggerOptions, 'time' | 'duration'> { id: string; tick: number; ticks: number }

export const patternTicks = (p: Pick<Pattern, 'bars'>): number => Math.max(1, Math.round(p.bars)) * TICKS_PER_BAR;

/** Stable 0..1 number for a note on a given pass: probability varies between loops yet is identical in the export. */
function chance(id: string, pass: number): number {
  let h = 2166136261 ^ pass;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619);
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function toTickNote(e: NoteEvent, tick: number, instrumentId: string, trackId: string): TickNote {
  return { ...e.x, id: e.id, tick, ticks: Math.max(1, e.d), instrumentId, note: e.n, velocity: e.v, trackId };
}

/** Notes of one pattern pass whose start lies in [from, to), both relative to the pass. passStart is where the pass begins. */
export function patternWindow(p: Project, pattern: Pattern, passStart: number, from: number, to: number): TickNote[] {
  const out: TickNote[] = [], end = Math.min(to, patternTicks(pattern));
  for (const track of p.tracks) {
    for (const e of pattern.notes[track.id] ?? []) {
      if (e.t < from || e.t >= end) continue;
      if (e.p !== undefined && e.p < 1 && chance(e.id, passStart) >= e.p) continue;
      out.push(toTickNote(e, passStart + e.t, e.i ?? track.instrumentId, track.id));
    }
  }
  return out;
}

/** Backing notes starting in [from, to). The backing loops on its own length underneath patterns or the song. */
export function backingWindow(p: Project, from: number, to: number): TickNote[] {
  const b = getBacking(p.backing.id), out: TickNote[] = [];
  if (!b) return out;
  const length = b.bars * TICKS_PER_BAR, shift = backingTranspose(p, b);
  for (const part of b.parts) {
    if (p.backing.mutedParts.includes(part.id)) continue;
    const move = part.instrumentId.startsWith('synth:') ? shift : 0;
    for (const e of part.notes) {
      for (let tick = e.t + Math.max(0, Math.ceil((from - e.t) / length)) * length; tick < to; tick += length) {
        out.push({ gain: part.volume, pan: part.pan, reverb: part.reverb, ...toTickNote(e, tick, e.i ?? part.instrumentId, 'backing'), note: e.n + move });
      }
    }
  }
  return out;
}

export interface Pass { patternId: string; songIndex: number; start: number; length: number }
/** The order patterns are played in. An empty arrangement falls back to one pattern. */
export function arrange(p: Project, o: FlattenOptions): Pass[] {
  const out: Pass[] = [];
  let start = 0;
  const add = (pattern: Pattern, songIndex: number, times: number) => {
    for (let i = 0; i < times; i++) { out.push({ patternId: pattern.id, songIndex, start, length: patternTicks(pattern) }); start += patternTicks(pattern); }
  };
  if (o.mode === 'song') {
    p.song.forEach((slot, i) => { const pattern = p.patterns.find((x) => x.id === slot.patternId); if (pattern) add(pattern, i, Math.max(1, Math.round(slot.repeats))); });
    if (out.length) return out;
  }
  const pattern = p.patterns.find((x) => x.id === o.patternId) ?? p.patterns[0];
  if (pattern) add(pattern, 0, Math.max(1, Math.round(o.loops ?? 1)));
  return out;
}

/** Every note at straight ticks, sorted. */
export function flattenTicks(p: Project, o: FlattenOptions): { notes: TickNote[]; length: number } {
  const notes: TickNote[] = [], passes = arrange(p, o);
  for (const pass of passes) {
    const pattern = p.patterns.find((x) => x.id === pass.patternId);
    if (pattern) notes.push(...patternWindow(p, pattern, pass.start, 0, pass.length));
  }
  const last = passes.at(-1), length = last ? last.start + last.length : 0;
  if (o.includeBacking !== false) notes.push(...backingWindow(p, 0, length));
  return { notes: notes.sort((a, b) => a.tick - b.tick), length };
}

export function flattenProject(p: Project, o: FlattenOptions): { notes: ScheduledNote[]; duration: number } {
  const { notes, length } = flattenTicks(p, o);
  return {
    notes: notes.map(({ id: _id, tick, ticks, ...rest }) => {
      const time = tickToSeconds(tick, p.bpm, p.swing);
      return { ...rest, time, duration: tickToSeconds(tick + ticks, p.bpm, p.swing) - time };
    }),
    duration: tickToSeconds(length, p.bpm, p.swing),
  };
}
