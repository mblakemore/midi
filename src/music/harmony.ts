/** Chord recognition, voice leading and note placement shared by the generators, backing tracks and demos. */
import { TICKS_PER_BAR, type BackingTrack, type ChordQuality, type NoteEvent, type Project, type ScaleId } from '../types';
import { CHORDS, SCALES, parentScale } from './theory';

export const pc = (n: number): number => ((n % 12) + 12) % 12;

/** A chord over a stretch of time. tones are pitch classes from the root upwards. */
export interface Harmony { t: number; d: number; root: number; tones: number[] }

export const harmonyAt = (timeline: Harmony[], tick: number): Harmony => {
  for (let i = timeline.length - 1; i >= 0; i--) if (timeline[i].t <= tick) return timeline[i];
  return timeline[0];
};

/** The pitch of class 'p' nearest to 'near', kept within lo..hi. */
export function place(p: number, near: number, lo: number, hi: number): number {
  let best = lo + pc(p - lo);
  for (let n = best; n <= hi; n += 12) if (Math.abs(n - near) < Math.abs(best - near)) best = n;
  return best;
}

/** Close voicing that moves as little as possible from the previous one. Ninth chords leave their root to the bass. A range too tight for the chord is widened upwards. */
export function voiceLead(chord: number[], prev: number[] | null, lo: number, hi: number): number[] {
  const tones = chord.length > 4 ? chord.slice(1) : chord;
  const middle = (lo + hi) / 2;
  let best: number[] = [], bestCost = Infinity;
  for (let inv = 0; inv < tones.length; inv++) {
    for (let bottom = lo + pc(tones[inv] - lo); bottom <= hi; bottom += 12) {
      const v = [bottom];
      for (let k = 1; k < tones.length; k++) { const last = v[v.length - 1]; v.push(last + (pc(tones[(inv + k) % tones.length] - last) || 12)); }
      const top = v[v.length - 1];
      if (top > hi) continue;
      const centre = Math.abs((bottom + top) / 2 - middle);
      // Seconds at the very bottom sound muddy; two chords in a row should share notes where they can.
      const mud = v.length > 3 && v[1] - v[0] < 3 ? 2 : 0;
      const move = prev ? v.reduce((sum, n) => sum + Math.min(...prev.map((q) => Math.abs(q - n))), 0) + Math.abs(top - prev[prev.length - 1]) : 0;
      const cost = move + centre * (prev ? 0.35 : 1) + mud;
      if (cost < bestCost) { bestCost = cost; best = v; }
    }
  }
  return best.length ? best : voiceLead(tones, prev, lo, hi + 6);
}

const TEMPLATES = (Object.keys(CHORDS) as ChordQuality[]).map((q) => ({ q, tones: [...new Set(CHORDS[q].steps.map(pc))] }));
const COMMON: ChordQuality[] = ['maj', 'min', '7', 'maj7', 'min7', 'm7b5'];

/** Best guess at the chord a set of notes spells. */
export function detectChord(notes: number[]): { root: number; quality: ChordQuality } | null {
  if (!notes.length) return null;
  const set = [...new Set(notes.map(pc))], bass = pc(Math.min(...notes));
  let best: { root: number; quality: ChordQuality } | null = null, bestScore = -Infinity;
  for (const root of set) {
    for (const { q, tones } of TEMPLATES) {
      const want = tones.map((t) => pc(root + t)), hit = set.filter((n) => want.includes(n)).length;
      const score = hit * 3 - (set.length - hit) * 4 - (want.length - hit) * 2 + (root === bass ? 0.5 : 0) + (COMMON.includes(q) ? 0.8 : 0);
      if (score > bestScore) { bestScore = score; best = { root, quality: q }; }
    }
  }
  return best;
}

/** Stack thirds on a scale degree. size 3 is a triad, 4 a seventh. Always inside the scale. */
export function degreeChord(key: number, scale: ScaleId, degree: number, size: number): { root: number; tones: number[] } {
  const steps = SCALES[parentScale(scale)].steps, tones = Array.from({ length: size }, (_, k) => pc(key + steps[(degree + k * 2) % 7]));
  return { root: tones[0], tones };
}

/** Read the harmony of a chord part, one answer per half bar; gaps hold the previous chord. */
export function readHarmony(chords: NoteEvent[], bars: number, key: number, scale: ScaleId): Harmony[] {
  const half = TICKS_PER_BAR / 2, out: Harmony[] = [];
  for (let t = 0; t < bars * TICKS_PER_BAR; t += half) {
    const inside = chords.filter((n) => n.t < t + half && n.t + n.d > t + 12);
    const found = detectChord(inside.map((n) => n.n)), prev = out[out.length - 1];
    if (!found) { if (prev) prev.d += half; continue; }
    const tones = CHORDS[found.quality].steps.map((s) => pc(found.root + s));
    if (prev && prev.root === found.root && prev.tones.length === tones.length) prev.d += half;
    else out.push({ t, d: half, root: found.root, tones });
  }
  if (!out.length) return [{ t: 0, d: bars * TICKS_PER_BAR, ...degreeChord(key, scale, 0, 3) }];
  if (out[0].t > 0) { out[0].d += out[0].t; out[0].t = 0; }
  return out;
}

const isMinor = (b: { scale: Project['scale'] }) => { const s = SCALES[b.scale].steps; return s.includes(3) && !s.includes(4); };
/** Semitones that bring a backing track into the project key (or its relative major / minor when the modes differ). */
export function backingTranspose(p: Pick<Project, 'key' | 'scale'>, b: Pick<BackingTrack, 'key' | 'scale'>): number {
  const target = isMinor(p) === isMinor(b) ? p.key : isMinor(b) ? p.key + 9 : p.key + 3;
  const up = (((target - b.key) % 12) + 12) % 12;
  return up > 6 ? up - 12 : up;
}
