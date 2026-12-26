/** Original music for the five missions, all in C minor so that every console, gun and warp note fits. Stages raise and lower the parts. */
import { arpeggio, bassLine, beat, comp, progression, tune } from '../../../music/notation';
import type { Song } from '../../types';
import type { MissionId } from './logic';

export type PartId = 'drums' | 'bass' | 'pad' | 'pulse' | 'lead' | 'spark';
type Parts = Song['parts'];
const song = (bpm: number, bars: number, parts: Parts): Song => ({ bpm, beats: bars * 4, parts });
const part = (id: PartId, instrumentId: string, volume: number, notes: Parts[number]['notes'], o: Partial<Parts[number]> = {}): Parts[number] => ({ id, instrumentId, volume, notes, ...o });

export function missionSong(id: MissionId | 'home'): Song {
  switch (id) {
    case 'launch': {
      const h = progression('Cm | Ab | Eb | Bb | Cm | Ab | Fm | G', 8);
      return song(108, 8, [
        part('drums', 'kit:industrial', 0.5, beat(8, { kick: 'X...x...X...x...', snare: '....x.......x...', hatclosed: 'o.o.o.o.o.o.o.o.' }, { 3: { snare: '....x.......x.xx' }, 7: { snare: '....x...x.x.xxxx', tomlow: '..........x...x.' } })),
        part('bass', 'synth:reese-bass', 0.5, bassLine(h, 'RRR.RRR.RRR.RR5.', 8, { lo: 31 })),
        part('pad', 'synth:strings', 0.42, comp(h, 'x---------------', 8, { lo: 51, hi: 72 }), { reverb: 0.4 }),
        part('pulse', 'synth:pizzicato', 0.42, arpeggio(h, '0 1 2 1 3 2 1 2', 24, 8, { lo: 60, hi: 77 }), { delay: 0.25, pan: -0.2 }),
        part('lead', 'synth:brass', 0.5, tune('C5:6 G4:2 Eb5:8 | D5:4 C5:4 Ab4:8 | Bb4:6 G4:2 Eb5:8 | F5:4 D5:4 Bb4:8 | C5:6 G4:2 G5:8 | F5:4 Eb5:4 C5:8 | Ab4:4 C5:4 F5:8 | D5:8 G5:8'), { reverb: 0.3 }),
        part('spark', 'synth:glockenspiel', 0.24, tune('.:12 G5:2 C6:2 | .:16 | .:12 Bb5:2 Eb6:2 | .:16 | .:12 G5:2 C6:2 | .:16 | .:8 C6:2 Ab5:2 F5:2 .:2 | B5:4 D6:4 G6:8', 8, 0.6), { reverb: 0.4, pan: 0.3 }),
      ]);
    }
    case 'debris': {
      const h = progression('Cm | Cm | Ab | Bb | Cm | Eb | Fm | G', 8);
      return song(118, 8, [
        part('drums', 'kit:909', 0.6, beat(8, { kick: 'X...X...X...X.x.', snare: '....X.......X...', hatclosed: 'x.xxx.xxx.xxx.xx' }, { 3: { snare: '....X.......X.xx' }, 7: { snare: '....X...x.x.xxxx' } })),
        part('bass', 'synth:acid-bass', 0.5, bassLine(h, 'RR.RR.R8RR.RR.75', 8, { lo: 31 })),
        part('pad', 'synth:super-saw', 0.24, comp(h, 'x--x--x---x--x--', 8, { lo: 55, hi: 76 }), { reverb: 0.3 }),
        part('pulse', 'synth:square-lead', 0.17, arpeggio(h, '0 2 1 3 2 4 3 5', 24, 8, { lo: 62, hi: 79 }), { delay: 0.35, pan: -0.25 }),
        part('lead', 'synth:brass', 0.4, tune('G5:3 Eb5:3 C5:2 G5:8 | F5:3 Eb5:3 D5:2 C5:8 | Ab5:3 G5:3 Eb5:2 C5:8 | Bb4:4 D5:4 F5:8 | G5:3 Eb5:3 C5:2 C6:8 | Bb5:3 G5:3 Eb5:2 Bb4:8 | C5:4 F5:4 Ab5:8 | G5:4 F5:4 D5:4 B4:4'), { delay: 0.2, reverb: 0.25 }),
        part('spark', 'synth:music-box', 0.28, tune('.:4 C6:2 .:10 | .:4 Eb6:2 .:10 | .:4 C6:2 .:10 | .:4 D6:2 .:10', 8, 0.6), { reverb: 0.4, pan: 0.3 }),
      ]);
    }
    case 'warp': {
      const h = progression('Cm | Ab | Fm | Gm | Cm | Eb | Fm | Bb', 8);
      return song(100, 8, [
        part('drums', 'kit:808', 0.6, beat(8, { kick: 'X.....x.X...x...', snare: '....X.......X...', hatclosed: 'x.xxx.x.x.xxx.x.' }, { 7: { snare: '....X...x.x.xrrr' } })),
        part('bass', 'synth:sub-bass', 0.6, bassLine(h, 'R-----R-R---5---', 8, { lo: 31 })),
        part('pad', 'synth:glass-pad', 0.4, comp(h, 'x---------------', 8, { lo: 55, hi: 76 }), { reverb: 0.5 }),
        part('pulse', 'synth:kalimba', 0.42, arpeggio(h, '0 2 4 3 1 3 5 4', 24, 8, { lo: 63, hi: 80 }), { delay: 0.4, pan: -0.25 }),
        part('lead', 'synth:choir', 0.42, tune('G4:8 C5:8 | Eb5:12 C5:4 | F5:8 Ab4:8 | D5:16 | Eb5:8 G5:8 | Bb5:12 G5:4 | Ab5:8 F5:8 | D5:8 Bb4:8'), { reverb: 0.5 }),
        // One soft heartbeat is all that plays while the player listens.
        part('spark', 'synth:sub-bass', 0.32, tune('C2:2 .:14', 8, 0.5)),
      ]);
    }
    case 'docking': {
      const h = progression('Cm | Fm | Ab | Gm | Cm | Eb | Fm | G', 8);
      return song(80, 8, [
        part('drums', 'kit:lofi', 0.4, beat(8, { kick: 'X.......x.......', rim: '....o.......o...', shaker: 'g.g.g.g.g.g.g.g.' })),
        part('bass', 'synth:sub-bass', 0.45, bassLine(h, 'R-------5-------', 8, { lo: 31 })),
        part('pad', 'synth:warm-pad', 0.36, comp(h, 'x---------------', 8, { lo: 51, hi: 72 }), { reverb: 0.5 }),
        part('pulse', 'synth:electric-piano', 0.34, arpeggio(h, '0 . 1 . 2 . 3 .', 48, 8, { lo: 60, hi: 76, vel: 0.5 }), { reverb: 0.4 }),
        part('lead', 'synth:flute', 0.36, tune('G5:12 F5:4 | Eb5:16 | C5:8 Eb5:8 | D5:16 | G5:12 C6:4 | Bb5:16 | Ab5:8 F5:8 | G5:16', 8, 0.6), { reverb: 0.5 }),
        part('spark', 'synth:vibraphone', 0.26, tune('.:8 C6:8 | .:16 | .:8 Ab5:8 | .:16', 8, 0.5), { reverb: 0.5, pan: 0.3 }),
      ]);
    }
    case 'alert': {
      const h = progression('Cm | Cm | Ab | G | Cm | Bb | Ab | G', 8);
      return song(124, 8, [
        part('drums', 'kit:industrial', 0.6, beat(8, { kick: 'X..x..X...x.X...', snare: '....X.......X..x', hatclosed: 'xoxoxoxoxoxoxoxo' }, { 3: { tomlow: '........x.x.x.xx' }, 7: { snare: 'x.x.x.x.xxxxrrrr' } })),
        part('bass', 'synth:reese-bass', 0.55, bassLine(h, 'RRR.RRR.RRR.R8R5', 8, { lo: 31 })),
        part('pad', 'synth:strings', 0.36, comp(h, 'x-x-..x-x-..x-x-', 8, { lo: 55, hi: 76 }), { reverb: 0.3 }),
        part('pulse', 'synth:super-saw', 0.17, arpeggio(h, '0 1 2 1 0 1 2 3', 24, 8, { lo: 60, hi: 77 }), { delay: 0.25, pan: -0.25 }),
        part('lead', 'synth:brass', 0.45, tune('C5:4 G5:4 Eb5:8 | D5:4 Eb5:4 C5:8 | Ab5:4 G5:4 Eb5:4 C5:4 | B4:8 D5:8 | G5:4 C6:4 G5:8 | F5:4 Bb5:4 D5:8 | Eb5:4 Ab5:4 C5:8 | D5:4 G5:4 B5:8'), { reverb: 0.25 }),
        part('spark', 'synth:tubular-bells', 0.3, tune('C5:16 | .:16 | Ab4:16 | G4:16', 8, 0.6), { reverb: 0.5 }),
      ]);
    }
    case 'home': {
      const h = progression('Eb | Bb | Cm | Ab | Eb | Bb | Ab | Eb', 8);
      return song(92, 8, [
        part('drums', 'kit:synthwave', 0.45, beat(8, { kick: 'X.......X.x.....', snare: '....X.......X...', hatclosed: 'o.o.o.o.o.o.o.o.' }, { 7: { snare: '....X.....x.x.xx' } })),
        part('bass', 'synth:finger-bass', 0.5, bassLine(h, 'R-----r-R---5---', 8, { lo: 31 })),
        part('pad', 'synth:strings', 0.5, comp(h, 'x---------------', 8, { lo: 55, hi: 77 }), { reverb: 0.4 }),
        part('pulse', 'synth:grand-piano', 0.36, arpeggio(h, '0 1 2 3 2 1 2 1', 48, 8, { lo: 63, hi: 79 }), { reverb: 0.3 }),
        part('lead', 'synth:brass', 0.44, tune('Bb4:4 Eb5:4 G5:8 | F5:6 D5:2 Bb4:8 | C5:4 Eb5:4 G5:8 | Ab5:6 G5:2 Eb5:8 | Bb5:8 G5:4 Eb5:4 | F5:8 D5:8 | C5:4 Eb5:4 Ab5:4 F5:4 | Eb5:16'), { reverb: 0.4 }),
        part('spark', 'synth:glockenspiel', 0.24, tune('.:8 G5:2 Bb5:2 Eb6:4 | .:16 | .:8 G5:2 C6:2 Eb6:4 | .:16', 8, 0.6), { reverb: 0.4, pan: 0.3 }),
      ]);
    }
  }
}
export const soundsOf = (s: Song): string[] => s.parts.map((p) => p.instrumentId);
