/** The sea's own slow music. D minor, so that every ping belongs to it. */
import { arpeggio, bassLine, comp, progression, tune } from '../../../music/notation';
import type { Song } from '../../types';
import type { DiveId } from './logic';

const CHORDS: Record<DiveId, string> = {
  reef: 'Dm7 | Bbmaj7 | Fmaj7 | C | Dm7 | Bbmaj7 | Gm7 | Am7 | Bbmaj7 | C | Dm7 | Dm7 | Gm7 | Bbmaj7 | C | Am7',
  kelp: 'Dm7 | Gm7 | Dm7 | Am7 | Bbmaj7 | Gm7 | C | Dm7',
  wreck: 'Dm | Dm | Bbmaj7 | Bbmaj7 | Gm7 | Gm7 | Am7 | Am7',
  whale: 'Fmaj7 | C | Dm7 | Bbmaj7 | Fmaj7 | Am7 | Bbmaj7 | C | Dm7 | C | Bbmaj7 | Fmaj7 | Gm7 | Bbmaj7 | C | C',
  hadal: 'Dm | Dm | Bb | Bb | Gm | Gm | Dm | Dm',
};
export function seaSong(id: DiveId): Song {
  const bars = CHORDS[id].split('|').length, h = progression(CHORDS[id], bars), dark = id === 'wreck' || id === 'hadal';
  const air = tune('.:8 A5:8 | F5:12 .:4 | .:4 C6:8 A5:4 | G5:16 | .:8 D5:8 | F5:8 A5:8 | G5:12 .:4 | .:16', bars, 0.45);
  return {
    bpm: 60, beats: bars * 4,
    parts: [
      { id: 'pad', instrumentId: dark ? 'synth:warm-pad' : 'synth:glass-pad', volume: dark ? 0.34 : 0.24, reverb: 0.6, notes: comp(h, 'x---------------', bars, { lo: dark ? 45 : 52, hi: dark ? 64 : 72, vel: 0.5 }) },
      { id: 'low', instrumentId: 'synth:sub-bass', volume: 0.3, notes: bassLine(h, id === 'hadal' ? 'R---------------' : 'R-------..5-----', bars, { lo: 33, vel: 0.6 }) },
      { id: 'bells', instrumentId: 'synth:kalimba', volume: 0.2, pan: 0.25, reverb: 0.7, delay: 0.4, notes: arpeggio(h, dark ? '. . 2 . . . . 1' : '0 . 2 1 . 3 . 2', 48, bars, { lo: 62, hi: 79, vel: 0.45 }) },
      { id: 'air', instrumentId: 'synth:choir', volume: 0.2, pan: -0.2, reverb: 0.8, notes: air },
    ],
  };
}
