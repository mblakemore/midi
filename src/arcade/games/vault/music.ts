/** Noir in D minor: brushes, a walking bass, a vibraphone that knows too much. */
import { arpeggio, bassLine, beat, comp, progression, tune } from '../../../music/notation';
import type { Song } from '../../types';

const CHANGES = 'Dm7 | Dm7 | Gm7 | Dm7 | Bbmaj7 | A7 | Dm7 | A7', line = progression(CHANGES, 8);
/** Slow and thin, so that small sounds stay clear. Layers: bass, brush, vibes, pad. */
export const sneak = (bpm = 84): Song => ({ bpm, beats: 32, parts: [
  { id: 'bass', instrumentId: 'synth:finger-bass', volume: 0.24, notes: bassLine(line, 'R-----5-....7-..|R---....5---..a.', 8, { vel: 0.7 }) },
  { id: 'brush', instrumentId: 'kit:lofi', volume: 0.22, notes: beat(8, { shaker: 'o...x..oo...x...', rim: '............o...|............o..g' }, { 7: { shaker: 'o...x..oo.o.xgog' } }) },
  { id: 'vibes', instrumentId: 'synth:vibraphone', volume: 0.16, reverb: 0.5, notes: tune('.:16|.:8 F5:3 E5:1 D5:4|.:16|.:6 A5:2~ F5:8|.:16|.:8 E5:2 G5:2 Bb5:4~|A5:12 .:4|.:16', 8, 0.55) },
  { id: 'pad', instrumentId: 'synth:strings', volume: 0.1, reverb: 0.5, notes: comp(line, 'x---------------', 8, { lo: 50, hi: 67, vel: 0.5 }) },
] });
/** Spy pace. The bass line of the lasers sits on top, so there is no bass here. */
export const chase = (bpm: number): Song => ({ bpm, beats: 32, parts: [
  { id: 'kick', instrumentId: 'kit:909', volume: 0.5, notes: beat(8, { kick: 'X...X...X...X...', hatclosed: '..o...o...o...o.' }, { 7: { kick: 'X...X...X.....x.' } }) },
  { id: 'snare', instrumentId: 'kit:acoustic', volume: 0.34, notes: beat(8, { rim: '....x.......x..o|....x..o....x...', shaker: 'x.oox.oox.oox.oo' }, { 7: { snare: '........o.o.xoxx' } }) },
  { id: 'stabs', instrumentId: 'synth:vibraphone', volume: 0.2, reverb: 0.3, notes: comp(line, '................|......x-..x-....|................|...x-.....x---..', 8, { lo: 58, hi: 74, vel: 0.6 }) },
  { id: 'arp', instrumentId: 'synth:pizzicato', volume: 0.2, reverb: 0.25, notes: arpeggio(line, '0 . 1 2 . 1 3 .', 24, 8, { lo: 62, hi: 78, vel: 0.5 }) },
  { id: 'brass', instrumentId: 'synth:brass', volume: 0.16, reverb: 0.3, notes: comp(line, 'x-----..........|................|x-----..........|..............x-', 8, { lo: 50, hi: 68, vel: 0.7 }) },
] });
/** For the guard: a night watch with room for a whistle. */
export const watch = (bpm: number): Song => ({ bpm, beats: 32, parts: [
  { id: 'bass', instrumentId: 'synth:finger-bass', volume: 0.3, notes: bassLine(line, 'R---5---8---5-a-', 8, { vel: 0.65 }) },
  { id: 'brush', instrumentId: 'kit:lofi', volume: 0.24, notes: beat(8, { shaker: 'x...x.oxx...x.ox', hatclosed: '....o.......o...' }) },
  { id: 'crickets', instrumentId: 'synth:glockenspiel', volume: 0.07, reverb: 0.6, notes: tune('.:14 D7:1~ D7:1~|.:16|.:12 A6:1~ A6:1~ .:2|.:16', 8, 0.4) },
  { id: 'pad', instrumentId: 'synth:strings', volume: 0.09, reverb: 0.5, notes: comp(line, 'x---------------', 8, { lo: 50, hi: 66, vel: 0.5 }) },
] });
/** The big door: builds with every lock. */
export const climax = (bpm: number): Song => ({ bpm, beats: 32, parts: [
  { id: 'pulse', instrumentId: 'synth:pizzicato', volume: 0.2, notes: arpeggio(line, '0 0 1 0 2 0 1 0', 24, 8, { lo: 50, hi: 64, vel: 0.5 }) },
  { id: 'bass', instrumentId: 'synth:finger-bass', volume: 0.36, notes: bassLine(line, 'R.r.R.r.R.r.5.a.', 8) },
  { id: 'drums', instrumentId: 'kit:909', volume: 0.42, notes: beat(8, { kick: 'X..x..x.X..x..x.', rim: '....x.......x...', hatclosed: 'o.o.o.o.o.o.o.o.' }, { 7: { tomlow: '........x.x.x.xx' } }) },
  { id: 'brass', instrumentId: 'synth:brass', volume: 0.16, reverb: 0.3, notes: comp(line, 'x-----....x-....', 8, { lo: 50, hi: 68, vel: 0.7 }) },
  { id: 'strings', instrumentId: 'synth:strings', volume: 0.15, reverb: 0.4, notes: comp(line, 'x---------------', 8, { lo: 57, hi: 76, vel: 0.6 }) },
] });
/** The getaway. Big band, daylight in sight. */
const home = progression('Dm7 | G7 | Bbmaj7 A7 | Dm6', 4);
export const triumph = (): Song => ({ bpm: 126, beats: 16, parts: [
  { id: 'bass', instrumentId: 'synth:finger-bass', volume: 0.42, notes: bassLine(home, 'R---3---5---a---', 4) },
  { id: 'ride', instrumentId: 'kit:acoustic', volume: 0.34, notes: beat(4, { ride: 'x...x..xx...x..x', kick: 'x.......x.......', snare: '......g.....x...' }, { 3: { snare: 'x...x..x..x.xoxx' } }) },
  { id: 'band', instrumentId: 'synth:brass', volume: 0.3, reverb: 0.25, notes: comp(home, 'x-----x-....x-..|..x-..x---......|x-....x-x-....x-|x-----------....', 4, { lo: 55, hi: 74, vel: 0.8 }) },
  { id: 'vibes', instrumentId: 'synth:vibraphone', volume: 0.32, reverb: 0.4, notes: tune('D5:2 F5:2 A5:3 C6:1 B5:4 A5:4|G5:3 B5:1 D6:4 .:2 F6:2 E6:4|D6:2 Bb5:2 F5:4 E5:2 G5:2 C#6:4|D6:12! .:4', 4) },
] });
/** Scale of the whistle and the pads: D minor pentatonic. */
export const WHISTLE = [74, 77, 79, 81, 84, 86, 89, 91];
/** The clicks of the dial, D minor, low to high. */
export const CLICKS = [62, 64, 65, 67, 69, 72, 74, 76, 77, 79, 81, 84, 86];
