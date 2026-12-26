/** The band of each shift. The cook is the drummer, so the drums here stay light; layers 1 to 5 come in one by one. */
import { arpeggio, bassLine, beat, comp, progression, tune, type DrumRows } from '../../../music/notation';
import type { NoteEvent } from '../../../types';
import type { Song } from '../../types';
import { BPM, type LevelId } from './logic';

/** Part ids by layer: what a good dish brings in. */
export const LAYER_PARTS = ['bass', 'keys', 'perc', 'horns', 'lead'] as const;
export const LAYER_NAMES = ['Bass', 'Keys', 'Percussion', 'Horns', 'The tune'];
interface Sheet { chords: string; kit: string; base: DrumRows; perc: DrumRows; bass: string; bassOn: string; keys: string; keysOn: string; horns: string; hornsOn: string; lead: string; leadOn: string; arp?: string }
const SHEETS: Record<LevelId, Sheet> = {
  breakfast: {
    chords: 'Fmaj7 | Dm7 | Gm7 | C7 | Am7 | Dm7 | Gm7 | C7', kit: 'kit:lofi', base: { hatclosed: '..o...o...o...o.', rim: '....o.......o...' }, perc: { shaker: 'xgogxgogxgogxgog', perc1: '......o...o.....' },
    bass: 'R---..R-5---....|R---..R-5---..a-', bassOn: 'synth:finger-bass', keys: 'x---....x-x-....', keysOn: 'synth:electric-piano', horns: '........x.x-----', hornsOn: 'synth:accordion',
    lead: 'A4:6 C5:2 E5:4 C5:4 | D5:8 A4:8 | Bb4:6 D5:2 F5:4 D5:4 | E5:8 C5:4 Bb4:4 | C5:6 E5:2 G5:4 E5:4 | F5:8 D5:4 A4:4 | Bb4:4 A4:4 G4:4 D5:4 | C5:12 .:4', leadOn: 'synth:whistle',
  },
  lunch: {
    chords: 'Em7 | A7 | Em7 | A7 | Cmaj7 | Bm7 | Am7 | B7', kit: 'kit:acoustic', base: { hatclosed: 'x.o.x.o.x.o.x.o.' }, perc: { cowbell: 'o.....o...o.....', shaker: 'g.o.g.o.g.o.g.o.', perc1: '..o..o....o..o..' },
    bass: 'R..R..8-..7-5-R-', bassOn: 'synth:finger-bass', keys: '..x..x....x..x..', keysOn: 'synth:clavinet', horns: 'x..x............|......x-x-------', hornsOn: 'synth:brass',
    lead: 'E5:2 G5:2 .:2 A5:2 B5:4 A5:4 | G5:2 E5:2 .:2 C#5:2 E5:8 | E5:2 G5:2 .:2 A5:2 B5:4 D6:4 | C#6:2 A5:2 .:2 G5:2 E5:8 | G5:4 E5:4 C5:4 E5:4 | F#5:4 D5:4 B4:8 | C5:4 E5:4 G5:4 A5:4 | B5:8 F#5:4 D#5:4', leadOn: 'synth:talkbox',
  },
  dinner: {
    chords: 'Dm9 | G7 | Cmaj9 | A7 | Dm7 | G7 | Cmaj7 | A7', kit: 'kit:lofi', base: { shaker: 'o.g.o.g.o.g.o.g.', hatclosed: '....o.......o...' }, perc: { rim: 'o..o..o...o..o..', tomhigh: '..............o.' },
    bass: 'R-----5-5-----R-', bassOn: 'synth:finger-bass', keys: 'x-.x-..x-..x-...', keysOn: 'synth:nylon-guitar', horns: 'x---------------', hornsOn: 'synth:strings',
    lead: 'F5:6 E5:2 D5:4 A4:4 | B4:6 D5:2 F5:8 | E5:6 D5:2 C5:4 G4:4 | A4:4 C#5:4 E5:8 | F5:4 A5:4 G5:4 F5:4 | D5:6 B4:2 G4:8 | E5:4 G5:4 B5:4 G5:4 | A5:4 G5:4 E5:4 C#5:4', leadOn: 'synth:flute',
  },
  critic: {
    chords: 'Am | Dm | E7 | Am | Am | Dm | E7 | E7', kit: 'kit:acoustic', base: { rim: 'o..o..o...o.o...', shaker: 'o.g.o.g.o.g.o.g.' }, perc: { tomhigh: '......o.......oo', perc2: 'x.o.x.oox.o.x.oo', cowbell: 'o...o...o...o...' },
    bass: '...R--5-...R--5-|...R--5-...R--a-', bassOn: 'synth:finger-bass', keys: 'x.x..x.x..x.x.x.', keysOn: 'synth:grand-piano', horns: '......x-......x-|x..x..x---------', hornsOn: 'synth:brass',
    lead: 'A5:3 G5:3 E5:2 C5:4 E5:4 | F5:3 E5:3 D5:2 A4:8 | G#4:3 B4:3 D5:2 E5:4 D5:4 | C5:6 B4:2 A4:8 | A5:3 B5:3 C6:2 A5:4 E5:4 | F5:3 A5:3 F5:2 D5:8 | E5:3 F5:3 E5:2 D5:4 B4:4 | G#4:4 B4:4 E5:8', leadOn: 'synth:sax',
  },
  festival: {
    chords: 'G | Em7 | C | D7 | G | Bm7 | Am7 | D7', kit: 'kit:909', base: { hatclosed: 'xogoxogoxogoxogo' }, perc: { shaker: 'xggxxggxxggxxggx', tomhigh: '..x..x....x..x..', cowbell: 'x..x..x...x.x...' },
    bass: 'R-..R-8-R-..R-8-', bassOn: 'synth:sub-bass', keys: '..x...x...x...x.', keysOn: 'synth:grand-piano', horns: 'x..x..x-........|........x..x..x-', hornsOn: 'synth:brass',
    lead: 'D5:2 G5:2 B5:4 A5:2 G5:2 B5:4 | G5:2 E5:2 G5:4 B5:8 | C6:2 B5:2 G5:4 E5:4 G5:4 | A5:6 F#5:2 D5:8 | D5:2 G5:2 B5:4 D6:4 B5:4 | D6:2 B5:2 F#5:4 B5:8 | C6:4 A5:4 E5:4 A5:4 | F#5:4 A5:4 D6:8', leadOn: 'synth:steel-drum',
  },
  rush: {
    chords: 'Dm7 | Dm7 | Bb | A7 | Gm7 | Dm7 | Em7b5 | A7', kit: 'kit:808', base: { hatclosed: 'x.o.x.o.x.o.x.o.' }, perc: { shaker: 'gogogogogogogogo', perc1: '..o..o..o..o..o.', cowbell: '......o.......o.' },
    bass: 'R-R-..R-8-R-..5-', bassOn: 'synth:acid-bass', keys: 'x..x..x...x..x..', keysOn: 'synth:organ', horns: 'x...............|........x-x-x---', hornsOn: 'synth:brass',
    lead: 'D5:2 F5:2 A5:4 G5:2 F5:2 D5:4 | A4:2 D5:2 F5:4 E5:4 D5:4 | D5:2 F5:2 Bb5:4 A5:4 F5:4 | E5:4 C#5:4 A4:8 | G5:4 Bb5:4 D6:4 Bb5:4 | A5:4 F5:4 D5:8 | E5:4 G5:4 Bb5:4 G5:4 | A5:4 G5:4 E5:4 C#5:4', leadOn: 'synth:square-lead',
  },
};
export function shiftSong(level: LevelId, bpm = BPM[level]): Song {
  const s = SHEETS[level], chords = progression(s.chords, 8), part = (id: string, instrumentId: string, volume: number, notes: NoteEvent[], o: { pan?: number; reverb?: number; delay?: number } = {}) => ({ id, instrumentId, volume, notes, ...o });
  return {
    bpm, beats: 32,
    parts: [
      part('base', s.kit, 0.34, beat(8, s.base), { pan: 0.2 }), part('perc', s.kit, 0.34, beat(8, s.perc), { pan: -0.25, reverb: 0.15 }),
      part('bass', s.bassOn, 0.62, bassLine(chords, s.bass, 8)),
      part('keys', s.keysOn, 0.42, comp(chords, s.keys, 8, { lo: 55, hi: 77, vel: 0.62 }), { pan: -0.2, reverb: 0.15 }),
      part('pad', 'synth:warm-pad', 0.2, comp(chords, 'x---------------', 8, { lo: 55, hi: 74, vel: 0.5 }), { reverb: 0.3 }),
      part('horns', s.hornsOn, 0.34, comp(chords, s.horns, 8, { lo: 60, hi: 81, vel: 0.7 }), { pan: 0.25, reverb: 0.2 }),
      part('lead', s.leadOn, 0.36, tune(s.lead), { reverb: 0.25, delay: 0.1 }),
      part('sparkle', 'synth:vibraphone', 0.2, arpeggio(chords, '0 2 4 2 3 1 2 4', 48, 8, { lo: 67, hi: 86, vel: 0.45 }), { pan: 0.35, reverb: 0.3 }),
    ],
  };
}
/** Root of the chord sounding at a beat of the loop, for seasoning by ear. */
export function rootAt(level: LevelId, beatInLoop: number): number { const h = progression(SHEETS[level].chords, 8), i = Math.floor((((beatInLoop % 32) + 32) % 32) / 4); return 57 + ((h[i].root - 57) % 12 + 12) % 12; }
