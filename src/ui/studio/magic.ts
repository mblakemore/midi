/** Turns generator output into project edits. The React panel only holds the dials. */
import { describeInstrument } from '../../instruments';
import { genBass, genBeat, genChords, genMelody, mutate, type GenOptions, type Genre } from '../../music/generate';
import type { NoteEvent, Project, Track } from '../../types';

export type Role = 'beat' | 'bass' | 'chords' | 'melody';
export const ROLES: { id: Role; name: string; emoji: string }[] = [
  { id: 'beat', name: 'Beat', emoji: '🥁' }, { id: 'bass', name: 'Bass', emoji: '🎸' }, { id: 'chords', name: 'Chords', emoji: '🎹' }, { id: 'melody', name: 'Melody', emoji: '✨' },
];
export interface Dials { genre: Genre; density: number; complexity: number; seed: number }

/** What a track is for, from its name first and its sound second. */
export function roleOf(track: Track, project: Project): Role | null {
  if (track.kind === 'pads') return null;
  if (track.kind === 'drum') return 'beat';
  const cat = describeInstrument(track.instrumentId, project).category, name = track.name.toLowerCase();
  if (/bass/.test(name)) return 'bass';
  if (/chord|keys|pad\b|piano/.test(name)) return 'chords';
  if (/lead|melod|solo|tune/.test(name)) return 'melody';
  if (cat === 'Bass') return 'bass';
  return cat === 'Keys' || cat === 'Strings & Pads' ? 'chords' : 'melody';
}

const options = (p: Project, bars: number, d: Dials): GenOptions => ({ ...d, bars, key: p.key, scale: p.scale });

/** Fill tracks in one pattern. Chords come first so bass and melody can follow them, or follow chords already there. */
export function generate(p: Project, patternId: string, targets: { trackId: string; role: Role }[], d: Dials): void {
  const pattern = p.patterns.find((x) => x.id === patternId); if (!pattern) return;
  const o = options(p, pattern.bars, d), chordTrack = p.tracks.find((t) => roleOf(t, p) === 'chords');
  const fresh = targets.some((t) => t.role === 'chords') ? genChords(o) : undefined;
  const existing: NoteEvent[] | undefined = chordTrack ? pattern.notes[chordTrack.id]?.map((e) => ({ ...e })) : undefined;
  const chords = fresh ?? (existing?.length ? existing : genChords(o));
  targets.forEach(({ trackId, role }, i) => {
    const own = { ...o, seed: o.seed + i };
    pattern.notes[trackId] = role === 'beat' ? genBeat(own) : role === 'bass' ? genBass(own, chords) : role === 'chords' ? chords.map((e) => ({ ...e })) : genMelody(own, chords);
  });
}

export function vary(p: Project, patternId: string, trackIds: string[], amount: number, d: Dials): void {
  const pattern = p.patterns.find((x) => x.id === patternId); if (!pattern) return;
  trackIds.forEach((id, i) => { const notes = pattern.notes[id]; if (notes?.length) pattern.notes[id] = mutate(notes.map((e) => ({ ...e })), amount, { ...options(p, pattern.bars, d), seed: d.seed + i }); });
}
