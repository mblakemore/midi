/** Quiet music for a night shift, and her tune when it is allowed to be whole. */
import { arpeggio, bassLine, comp, note, progression } from '../../../music/notation';
import type { Song } from '../../types';
import { SCALE, TUNE } from './logic';

export function nightSong(): Song {
  const text = 'Am7 | Fmaj7 | C | G | Am7 | Fmaj7 | Dm7 | Em7 | Fmaj7 | G | Am7 | C | Fmaj7 | Dm7 | G | G', bars = 16, h = progression(text, bars);
  return { bpm: 66, beats: bars * 4, parts: [
    { id: 'keys', instrumentId: 'synth:electric-piano', volume: 0.2, reverb: 0.5, notes: comp(h, 'x-------..o-----|x---------------', bars, { lo: 50, hi: 69, vel: 0.42, strum: 5 }) },
    { id: 'low', instrumentId: 'synth:finger-bass', volume: 0.2, notes: bassLine(h, 'R-----------5---|R---------------', bars, { lo: 33, vel: 0.5 }) },
    { id: 'far', instrumentId: 'synth:glass-pad', volume: 0.12, reverb: 0.8, notes: comp(h, 'x---------------', bars, { lo: 64, hi: 81, vel: 0.35 }) },
    { id: 'drops', instrumentId: 'synth:vibraphone', volume: 0.12, pan: 0.3, reverb: 0.7, delay: 0.4, notes: arpeggio(h, '. . 2 . . 1 . . . . 3 . . . . 2', 48, bars, { lo: 67, hi: 84, vel: 0.4 }) },
  ] };
}
/** Her nine notes as a full arrangement, for the endings. */
export function homeSong(quiet: boolean): Song {
  const h = progression('C | F G | C', 3), lengths = [1, 1, 1, 1.5, 0.5, 1, 1, 1, 4], tune = (up: number) => { let t = 0; return TUNE.map((n, i) => { const e = note(t * 96, lengths[i] * 92, SCALE[n] + up, 0.7); t += lengths[i]; return e; }); };
  return { bpm: quiet ? 60 : 84, beats: 12, parts: [
    { id: 'box', instrumentId: 'synth:music-box', volume: quiet ? 0.3 : 0.5, reverb: 0.6, notes: tune(12) },
    { id: 'choir', instrumentId: 'synth:choir', volume: quiet ? 0.12 : 0.35, reverb: 0.7, notes: comp(h, 'x---------------', 3, { lo: 55, hi: 76, vel: 0.6 }) },
    ...(quiet ? [] : [{ id: 'strings', instrumentId: 'synth:strings', volume: 0.3, reverb: 0.5, notes: tune(0) }, { id: 'low', instrumentId: 'synth:sub-bass', volume: 0.35, notes: bassLine(h, 'R-------R-------', 3, { lo: 36, vel: 0.7 }) }, { id: 'bells', instrumentId: 'synth:glockenspiel', volume: 0.2, delay: 0.4, notes: arpeggio(h, '0 1 2 3 4 3 2 1', 48, 3, { lo: 72, hi: 88, vel: 0.5 }) }]),
  ] };
}
