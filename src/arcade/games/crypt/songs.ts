/** Music of the floors, written in A minor and moved to each floor's key. Parts come in as the player does well. */
import { arpeggio, bassLine, beat, comp, progression, tune, type DrumRows } from '../../../music/notation';
import type { NoteEvent } from '../../../types';
import type { Song } from '../../types';
import type { LevelId } from './logic';

/** Semitones from A minor. The throne is in D minor, where Bach put his toccata. */
export const KEY: Record<LevelId, number> = { gate: 0, bones: -2, chapel: -5, throne: -7, endless: -2 };
/** Parts that would clash with a spell: they step back while a tune is played. */
export const HARMONY = ['bass', 'harm', 'arp', 'lead', 'choir'];
interface Sheet { bpm: number; kit: string; chords: string; kick: string; snare: string; hat: string; more: DrumRows; bass: string; bassOn: string; comp: string; compOn: string; arp: string; arpOn: string; lead: string; leadOn: string; fill: DrumRows }

const SHEETS: Record<LevelId, Sheet> = {
  gate: {
    bpm: 100, kit: 'kit:lofi', chords: 'Am | Am | F | E7 | Am | Dm | E7 | Am E7',
    kick: 'x.......x.......|x.......x.....o.', snare: '....o.......o...', hat: 'o.g.o.g.o.g.o.g.', more: { shaker: 'gogogogogogogogo', perc1: '......o.......o.' },
    bass: 'R-----..R-..5-..|R-----..R-..a-..', bassOn: 'synth:pizzicato', comp: 'x---....x---....', compOn: 'synth:harpsichord', arp: '0 1 2 3 4 3 2 1', arpOn: 'synth:kalimba',
    lead: 'A4:4 C5:4 E5:8 | D5:4 C5:4 B4:8 | A4:4 C5:4 F5:8 | E5:6 D5:2 B4:8 | C5:4 E5:4 A5:8 | F5:4 E5:4 D5:8 | B4:4 D5:4 G#5:8 | A5:8 G#5:4 E5:4', leadOn: 'synth:music-box',
    fill: { tomhigh: '........x.x.....', tomlow: '............x.x.' },
  },
  bones: {
    bpm: 108, kit: 'kit:acoustic', chords: 'Am | G | F | E7 | Am | G | F E7 | Am',
    kick: 'x..x....x..x....|x..x....x.x.....', snare: '....x.......x...|....x.......x..g', hat: 'x.o.x.o.x.o.x.o.', more: { rim: '..x..x..x..x..x.', perc1: 'o...o...o...o...' },
    bass: 'R-.R..5-R-.R..8-', bassOn: 'synth:finger-bass', comp: '..x...x...x...x.', compOn: 'synth:banjo', arp: '0 2 1 2 3 2 1 2', arpOn: 'synth:pizzicato',
    lead: 'A4:2 C5:2 E5:2 C5:2 A4:4 .:4 | G4:2 B4:2 D5:2 B4:2 G4:4 .:4 | F4:2 A4:2 C5:2 A4:2 F5:4 E5:4 | E5:2 D5:2 B4:2 G#4:2 E4:8 | A4:2 C5:2 E5:2 A5:2 G5:4 E5:4 | D5:2 B4:2 G4:2 B4:2 D5:8 | C5:4 A4:4 B4:4 G#4:4 | A4:8 .:8', leadOn: 'synth:marimba',
    fill: { tomhigh: '........x.xx....', tommid: '............x...', tomlow: '..............x.' },
  },
  chapel: {
    bpm: 96, kit: 'kit:lofi', chords: 'Am | Em | F | C | Dm | Am | B7 | E7',
    kick: 'x.......x.......|x.......x..x....', snare: '........o.......', hat: 'o...o...o...o.g.', more: { ride: 'x...o...x...o...', shaker: 'g.o.g.o.g.o.g.o.' },
    bass: 'R-------5---R---', bassOn: 'synth:sub-bass', comp: 'x---------------', compOn: 'synth:organ', arp: '0 1 2 4 3 2 1 2', arpOn: 'synth:glass-pad',
    lead: 'E5:12 C5:4 | B4:12 G4:4 | A4:8 C5:8 | G4:16 | F5:12 D5:4 | E5:8 C5:8 | D#5:8 B4:8 | E5:16', leadOn: 'synth:flute',
    fill: { tomlow: '........x...x.x.' },
  },
  throne: {
    bpm: 112, kit: 'kit:acoustic', chords: 'Am | E7 | Am A7 | Dm | G7 | C F | Bdim | E7',
    kick: 'x...x...x...x...', snare: '....x.......x..o', hat: 'x.o.x.o.x.o.x.o.', more: { crash: 'x...............|................', tomlow: 'o..o..o...o..o..' },
    bass: 'R-R-8-R-R-R-8-5-', bassOn: 'synth:reese-bass', comp: 'x--.x-..x--.x-..', compOn: 'synth:strings', arp: '0 1 2 3 4 5 4 3', arpOn: 'synth:harpsichord',
    lead: 'A4:4 C5:4 E5:4 A5:4 | G#5:6 B4:2 E5:8 | A5:4 G5:4 E5:4 C#5:4 | D5:8 F5:8 | B4:4 D5:4 G5:4 F5:4 | E5:8 F5:8 | D5:4 F5:4 B5:4 A5:4 | G#5:8 E5:8', leadOn: 'synth:organ',
    fill: { snare: '........x.x.xxxx', tomlow: 'x...x...x.......' },
  },
  endless: {
    bpm: 104, kit: 'kit:trap', chords: 'Am | F | C | E7 | Am | F | Dm | E7',
    kick: 'x......x..x.....|x..x......x..x..', snare: '........x.......', hat: 'x.x.x.x.x.x.x.x.', more: { hatopen: '......o.......o.', perc1: '...o..o...o..o..' },
    bass: 'R-----..R-..R-..', bassOn: 'synth:sub-bass', comp: 'x-----x---------', compOn: 'synth:electric-piano', arp: '0 2 4 2 3 1 2 1', arpOn: 'synth:koto',
    lead: 'E5:6 D5:2 C5:8 | A4:6 C5:2 F5:8 | E5:4 G5:4 E5:4 C5:4 | D5:8 B4:8 | C5:6 B4:2 A4:8 | C5:4 F5:4 A5:8 | F5:4 E5:4 D5:4 F5:4 | E5:8 G#4:8', leadOn: 'synth:theremin',
    fill: { snare: '........x..x..xx' },
  },
};

export function floorSong(level: LevelId, boss: boolean): Song {
  const s = SHEETS[level], shift = KEY[level], up = (n: NoteEvent[]) => n.map((x) => ({ ...x, n: x.n + shift })), chords = progression(s.chords, 8), low = 38;
  const drums = (rows: DrumRows, fills: Record<number, DrumRows> = {}) => beat(8, rows, fills);
  const part = (id: string, instrumentId: string, volume: number, notes: NoteEvent[], o: { pan?: number; reverb?: number; delay?: number } = {}) => ({ id, instrumentId, volume, notes, ...o });
  return {
    bpm: s.bpm + (boss ? 6 : 0), beats: 32,
    parts: [
      part('pulse', s.kit, 0.5, drums({ kick: boss ? 'x...x...x...x...' : s.kick })),
      part('snare', s.kit, 0.42, drums({ snare: s.snare }, { 7: s.fill })),
      part('hat', s.kit, 0.32, drums({ hatclosed: s.hat }), { pan: 0.25 }),
      part('more', s.kit, 0.3, drums(s.more), { pan: -0.25, reverb: 0.2 }),
      part('bass', s.bassOn, 0.6, up(bassLine(chords, boss ? 'R-R-R-8-R-R-5-a-' : s.bass, 8, { lo: low }))),
      part('harm', s.compOn, 0.3, up(comp(chords, s.comp, 8, { lo: 55, hi: 76, vel: 0.6 })), { pan: -0.2, reverb: 0.3 }),
      part('arp', s.arpOn, 0.3, up(arpeggio(chords, s.arp, boss ? 24 : 48, 8, { lo: 64, hi: 82, vel: 0.5 })), { pan: 0.3, reverb: 0.35, delay: 0.2 }),
      part('choir', 'synth:choir', 0.3, up(comp(chords, 'x---------------', 8, { lo: 60, hi: 79, vel: 0.55 })), { reverb: 0.5 }),
      part('lead', s.leadOn, 0.34, up(tune(s.lead)), { reverb: 0.35, delay: 0.15 }),
    ],
  };
}
