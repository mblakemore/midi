/** Scales, chords and note names. */
import type { ChordQuality, ScaleId } from '../types';
export const NOTE_NAMES = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'];
export const SCALES: Record<ScaleId, { name: string; steps: number[] }> = {
  major: { name: 'Major', steps: [0, 2, 4, 5, 7, 9, 11] }, minor: { name: 'Minor', steps: [0, 2, 3, 5, 7, 8, 10] },
  majorPentatonic: { name: 'Major Pentatonic', steps: [0, 2, 4, 7, 9] }, minorPentatonic: { name: 'Minor Pentatonic', steps: [0, 3, 5, 7, 10] },
  blues: { name: 'Blues', steps: [0, 3, 5, 6, 7, 10] }, dorian: { name: 'Dorian', steps: [0, 2, 3, 5, 7, 9, 10] },
  mixolydian: { name: 'Mixolydian', steps: [0, 2, 4, 5, 7, 9, 10] }, phrygian: { name: 'Phrygian', steps: [0, 1, 3, 5, 7, 8, 10] },
  lydian: { name: 'Lydian', steps: [0, 2, 4, 6, 7, 9, 11] }, harmonicMinor: { name: 'Harmonic Minor', steps: [0, 2, 3, 5, 7, 8, 11] },
  hungarian: { name: 'Hungarian Minor', steps: [0, 2, 3, 6, 7, 8, 11] }, hirajoshi: { name: 'Hirajoshi', steps: [0, 2, 3, 7, 8] },
  chromatic: { name: 'Chromatic', steps: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11] },
};
export const CHORDS: Record<ChordQuality, { name: string; symbol: string; steps: number[] }> = {
  maj: { name: 'Major', symbol: '', steps: [0, 4, 7] }, min: { name: 'Minor', symbol: 'm', steps: [0, 3, 7] },
  dim: { name: 'Diminished', symbol: 'dim', steps: [0, 3, 6] }, aug: { name: 'Augmented', symbol: '+', steps: [0, 4, 8] },
  sus2: { name: 'Sus 2', symbol: 'sus2', steps: [0, 2, 7] }, sus4: { name: 'Sus 4', symbol: 'sus4', steps: [0, 5, 7] },
  '7': { name: 'Dominant 7', symbol: '7', steps: [0, 4, 7, 10] }, maj7: { name: 'Major 7', symbol: 'maj7', steps: [0, 4, 7, 11] },
  min7: { name: 'Minor 7', symbol: 'm7', steps: [0, 3, 7, 10] }, m7b5: { name: 'Half-diminished', symbol: 'm7♭5', steps: [0, 3, 6, 10] },
  dim7: { name: 'Diminished 7', symbol: 'dim7', steps: [0, 3, 6, 9] }, add9: { name: 'Add 9', symbol: 'add9', steps: [0, 4, 7, 14] },
  maj9: { name: 'Major 9', symbol: 'maj9', steps: [0, 4, 7, 11, 14] }, min9: { name: 'Minor 9', symbol: 'm9', steps: [0, 3, 7, 10, 14] },
  '6': { name: 'Major 6', symbol: '6', steps: [0, 4, 7, 9] }, min6: { name: 'Minor 6', symbol: 'm6', steps: [0, 3, 7, 9] }, '5': { name: 'Power', symbol: '5', steps: [0, 7, 12] },
};
/** 60 = C4 */
export const noteName = (n: number): string => NOTE_NAMES[((n % 12) + 12) % 12] + (Math.floor(n / 12) - 1);
export const chordName = (root: number, q: ChordQuality): string => NOTE_NAMES[((root % 12) + 12) % 12] + CHORDS[q].symbol;
export function chordNotes(root: number, q: ChordQuality, inversion = 0): number[] {
  const n = CHORDS[q].steps.map((s) => root + s);
  for (let i = 0; i < inversion; i++) n.push((n.shift() as number) + 12);
  return n;
}
export const inScale = (n: number, key: number, scale: ScaleId): boolean => SCALES[scale].steps.includes((((n - key) % 12) + 12) % 12);
/** count ascending scale notes starting at or above 'from'. */
export function scaleNotes(key: number, scale: ScaleId, from: number, count: number): number[] {
  const out: number[] = [];
  for (let n = from; out.length < count && n < 128; n++) if (inScale(n, key, scale)) out.push(n);
  return out;
}
/** Nearest scale note, ties go down. */
export function snapToScale(n: number, key: number, scale: ScaleId): number {
  for (let d = 0; d < 12; d++) { if (inScale(n - d, key, scale)) return n - d; if (inScale(n + d, key, scale)) return n + d; }
  return n;
}

/** The seven-note scale harmony is drawn from: seven-note scales are their own parent, others use natural major or minor. */
export function parentScale(scale: ScaleId): ScaleId {
  const steps = SCALES[scale].steps;
  if (steps.length === 7) return scale;
  return steps.includes(3) && !steps.includes(4) ? 'minor' : 'major';
}

const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'];
const TRIADS: ChordQuality[] = ['maj', 'min', 'dim', 'aug'];
const SEVENTHS: ChordQuality[] = ['maj7', 'min7', '7', 'm7b5', 'dim7'];
const ROMAN_TAIL: Partial<Record<ChordQuality, string>> = { dim: '°', aug: '+', maj7: 'maj7', min7: '7', '7': '7', m7b5: 'ø7', dim7: '°7' };

const sameSteps = (a: number[], b: number[]) => a.length === b.length && a.every((x, i) => x === b[i]);

/** Triads (or sevenths) built on each degree of a seven-note scale; other scales fall back to major or minor. The tonic is the first one at or above octaveRoot. */
export function diatonicChords(key: number, scale: ScaleId, octaveRoot: number, sevenths = false): { root: number; quality: ChordQuality; roman: string }[] {
  const steps = SCALES[parentScale(scale)].steps;
  const tonic = octaveRoot + ((((key - octaveRoot) % 12) + 12) % 12);
  const at = (degree: number) => steps[degree % 7] + 12 * Math.floor(degree / 7);
  return steps.map((step, i) => {
    const shape = [0, 2, 4, 6].map((k) => at(i + k) - step);
    const seventh = sevenths ? SEVENTHS.find((q) => sameSteps(CHORDS[q].steps, shape)) : undefined;
    const triad = TRIADS.find((q) => sameSteps(CHORDS[q].steps, shape.slice(0, 3)));
    // Exotic scales have degrees with no common chord name: use the third to choose the nearest one.
    const quality = seventh ?? triad ?? (shape[2] === 6 && shape[1] <= 3 ? 'dim' : shape[1] >= 4 ? 'maj' : 'min');
    const minorish = CHORDS[quality].steps[1] === 3;
    return { root: tonic + step, quality, roman: (minorish ? ROMAN[i].toLowerCase() : ROMAN[i]) + (ROMAN_TAIL[quality] ?? '') };
  });
}
