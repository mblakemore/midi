/** Original music for the burrows, written in the notation of music/notation.ts. Parts are named so that the game can bring them in one by one. */
import { arpeggio, bassLine, beat, comp, progression, tune } from '../../../music/notation';
import type { NoteEvent } from '../../../types';
import type { Song } from '../../types';

type Part = Song['parts'][number];
const part = (id: string, instrumentId: string, volume: number, notes: NoteEvent[], o: Partial<Part> = {}): Part => ({ id, instrumentId, volume, notes, ...o });
export interface Tune { song: Song; /** Five notes that always fit, for the bonks. Low to high over three octaves. */ scale: number[] }
const scale = (root: number, steps: number[]): number[] => [0, 12, 24, 36].flatMap((o) => steps.map((s) => root + o + s)).slice(0, 16);
const MAJOR = [0, 2, 4, 7, 9], MINOR = [0, 3, 5, 7, 10];
const B = 16;

/** C major, tiptoeing. */
function meadow(): Tune {
  const h = progression('C | Am | F | G | C | Am | Dm G | C | F | C | Dm | G | F | C | Dm G | C', B);
  return { scale: scale(60, MAJOR), song: { bpm: 104, beats: 64, parts: [
    part('drums', 'kit:acoustic', 0.55, beat(B, { kick: 'x.......x.......', rim: '....o.......o...', shaker: 'o.g.o.g.o.g.o.g.' }, { 7: { rim: '....o...o.o.o.o.' }, 15: { rim: '....o...o.ooxxx.' } })),
    part('busy', 'kit:acoustic', 0.5, beat(B, { snare: '....x.......x..g', hatclosed: 'x.x.x.x.x.x.x.x.', kick: '..........x.....' }, { 0: { crash: 'x...............' }, 8: { crash: 'x...............' }, 7: { snare: '....x.....x.xxxx' } })),
    part('bass', 'synth:finger-bass', 0.62, bassLine(h, 'R---..5-R---5---', B, { lo: 33 })),
    part('chords', 'synth:pizzicato', 0.6, comp(h, '..x...x...x...x.', B, { lo: 55, hi: 74, vel: 0.7 }), { pan: -0.2, reverb: 0.15 }),
    part('lead', 'synth:flute', 0.5, tune('G4:2 C5:2 E5:4 D5:2 C5:2 A4:4 | C5:2 E5:2 A5:4 G5:2 E5:2 C5:4 | F5:3 E5:1 D5:2 C5:2 A4:4 .:4 | B4:2 D5:2 G5:4 F5:2 D5:2 B4:4 | G4:2 C5:2 E5:4 D5:2 C5:2 A4:4 | C5:2 E5:2 A5:4 G5:2 E5:2 C5:4 | F5:2 A5:2 D5:4 G5:2 F5:2 B4:4 | C5:6 .:2 G4:2 C5:2 .:4 | A5:4 C6:4 A5:2 F5:2 C5:4 | G5:4 E5:4 C5:4 .:4 | F5:2 E5:2 D5:4 A5:4 D5:4 | G5:6 F5:2 D5:2 B4:2 G4:4 | A5:2 A5:2 F5:4 C6:2 A5:2 F5:4 | G5:2 G5:2 E5:4 G5:2 E5:2 C5:4 | D5:2 F5:2 A5:4 G5:2 F5:2 D5:2 B4:2 | C5:4 E5:2 G5:2 C6:4 .:4', 0, 0.75), { pan: 0.15, reverb: 0.25 }),
    part('sparkle', 'synth:glockenspiel', 0.3, arpeggio(h, '0 2 1 3 . 2 . 1', 48, B, { lo: 72, hi: 88 }), { pan: 0.35, reverb: 0.35 }),
  ] } };
}
/** G minor oom-pah with a wet accordion. */
function mud(): Tune {
  const h = progression('Gm | Gm | Cm | D7 | Gm | Eb | Cm D7 | Gm | Bb | F | Eb | D7 | Cm | Gm | D7 | Gm', B);
  return { scale: scale(55, MINOR), song: { bpm: 112, beats: 64, parts: [
    part('drums', 'kit:kitchen', 0.6, beat(B, { kick: 'X.......X.......', snare: '....x.......x...', hatclosed: '..o...o...o...o.' }, { 7: { snare: '....x...x.x.x.xx' }, 15: { snare: 'x..x..x.x.x.xxxx' } })),
    part('busy', 'kit:acoustic', 0.5, beat(B, { kick: 'x.....x.x.......', snare: '....x.......x.g.', hatclosed: 'x.xox.xox.xox.xo' }, { 0: { crash: 'x...............' }, 8: { crash: 'x...............' }, 15: { tomhigh: '........xx......', tommid: '..........xx....', tomlow: '............xxxx' } })),
    part('bass', 'synth:finger-bass', 0.68, bassLine(h, 'R-......5-......', B, { lo: 31 })),
    part('chords', 'synth:accordion', 0.42, comp(h, '....x.......x...', B, { lo: 55, hi: 75, vel: 0.75 }), { pan: -0.25 }),
    part('lead', 'synth:banjo', 0.52, tune('G4:2 Bb4:2 D5:2 G5:2 F#5:2 G5:2 D5:4 | Bb4:2 D5:2 G5:2 A5:2 Bb5:4 A5:2 G5:2 | Eb5:2 G5:2 C5:2 Eb5:2 G5:4 F5:2 Eb5:2 | D5:2 F#5:2 A5:2 C6:2 A5:4 F#5:4 | G5:2 D5:2 Bb4:2 D5:2 G5:2 Bb5:2 A5:2 G5:2 | G5:2 Eb5:2 Bb4:2 Eb5:2 G5:4 Bb5:4 | C6:2 G5:2 Eb5:2 C5:2 A5:2 F#5:2 D5:2 C5:2 | Bb4:2 D5:2 G5:4 .:2 D5:2 G4:4 | F5:4 D5:2 Bb4:2 D5:2 F5:2 Bb5:4 | A5:4 F5:2 C5:2 F5:2 A5:2 C6:4 | Bb5:4 G5:2 Eb5:2 G5:2 Bb5:2 G5:4 | A5:2 F#5:2 D5:2 F#5:2 A5:4 C6:4 | Eb5:2 Eb5:2 G5:2 C6:2 Bb5:2 G5:2 Eb5:4 | D5:2 D5:2 G5:2 Bb5:2 A5:2 G5:2 D5:4 | F#5:2 A5:2 C6:2 A5:2 F#5:2 Eb5:2 D5:2 C5:2 | Bb4:2 A4:2 G4:4 G5:4 .:4', 0, 0.8), { pan: 0.2, reverb: 0.12 }),
    part('sparkle', 'synth:tubular-bells', 0.2, comp(h, 'x-------........', B, { lo: 67, hi: 79, vel: 0.6 }), { reverb: 0.4 }),
  ] } };
}
/** F major, a skip and a kazoo. */
function tickle(): Tune {
  const h = progression('F | Dm | Bb | C7 | F | Dm | Gm C7 | F | Bb | F | Gm | C7 | Bb | Am | Gm C7 | F', B);
  return { scale: scale(65, MAJOR).map((n) => (n > 100 ? n - 12 : n)), song: { bpm: 116, beats: 64, parts: [
    part('drums', 'kit:beatbox', 0.6, beat(B, { kick: 'X.....x.X.......', snare: '....x.......x...', hatclosed: '..x...x...x...x.' }, { 7: { snare: '....x...x...x.xx' }, 15: { snare: '....x...xxx.xxx.' } })),
    part('busy', 'kit:lofi', 0.55, beat(B, { kick: 'X.....x.X.x.....', clap: '....x.......x...', shaker: 'xoxoxoxoxoxoxoxo' }, { 8: { crash: 'x...............' }, 0: { crash: 'x...............' } })),
    part('bass', 'synth:finger-bass', 0.62, bassLine(h, 'R-..R-5-..8-..a-', B, { lo: 33 })),
    part('chords', 'synth:nylon-guitar', 0.5, comp(h, 'x..ox.o.x..ox.o.', B, { lo: 57, hi: 76, vel: 0.65, strum: 3 }), { pan: -0.25 }),
    part('lead', 'synth:kazoo', 0.34, tune('C5:2 F5:2 A5:2 A5:2 G5:2 F5:2 C5:4 | D5:2 F5:2 A5:2 A5:2 G5:2 F5:2 D5:4 | Bb4:2 D5:2 F5:4 G5:2 F5:2 D5:4 | C5:2 E5:2 G5:4 Bb5:4 G5:4 | C5:2 F5:2 A5:2 A5:2 G5:2 F5:2 C5:4 | D5:2 F5:2 A5:2 D6:2 C6:2 A5:2 F5:4 | G5:4 Bb5:4 E5:2 G5:2 C5:4 | F5:6 .:2 F5:2 F5:2 .:4 | D5:2 F5:2 Bb5:4 A5:2 Bb5:2 F5:4 | C5:2 F5:2 A5:4 G5:2 A5:2 F5:4 | D5:2 G5:2 Bb5:4 A5:2 G5:2 D5:4 | E5:2 G5:2 C6:6 .:2 Bb5:2 G5:2 | F5:2 Bb5:2 D6:4 C6:2 Bb5:2 F5:4 | E5:2 A5:2 C6:4 Bb5:2 A5:2 E5:4 | D5:2 G5:2 Bb5:4 G5:2 E5:2 C5:4 | F5:4 A5:2 C6:2 F6:4 .:4', 0, 0.7), { pan: 0.15, reverb: 0.15 }),
    part('sparkle', 'synth:music-box', 0.34, arpeggio(h, '0 1 2 3 2 1 2 1', 48, B, { lo: 72, hi: 88 }), { pan: 0.4, reverb: 0.3 }),
  ] } };
}
/** A minor, a mirror ball and frogs. */
function disco(): Tune {
  const h = progression('Am7 | Am7 | Dm7 | Dm7 | G | G | C | E7 | Am7 | Am7 | Dm7 | G | C | Fmaj7 | E7 | Am7', B);
  return { scale: scale(57, MINOR), song: { bpm: 120, beats: 64, parts: [
    part('drums', 'kit:909', 0.62, beat(B, { kick: 'X...X...X...X...', hatopen: '..x...x...x...x.' }, { 7: { snare: '........x.x.xxxx' }, 15: { snare: '........x.xxxxxx' } })),
    part('busy', 'kit:909', 0.55, beat(B, { clap: '....X.......X...', hatclosed: 'x.xxx.xxx.xxx.xx', cowbell: '......o.....o...' }, { 0: { crash: 'x...............' }, 8: { crash: 'x...............' } })),
    part('bass', 'synth:finger-bass', 0.7, bassLine(h, 'R-8-R-8-R-8-R-8a', B, { lo: 33 })),
    part('chords', 'synth:clavinet', 0.4, comp(h, '..x..x....x..x..', B, { lo: 57, hi: 76, vel: 0.7 }), { pan: -0.3 }),
    part('strings', 'synth:strings', 0.32, comp(h, 'x---------------', B, { lo: 64, hi: 84, vel: 0.55 }), { pan: 0.2, reverb: 0.3 }),
    part('lead', 'synth:brass', 0.42, tune('A4:2 C5:2 E5:4 .:2 E5:2 D5:2 C5:2 | A4:6 .:2 G4:2 A4:2 C5:4 | D5:2 F5:2 A5:4 .:2 A5:2 G5:2 F5:2 | D5:6 .:2 C5:2 D5:2 F5:4 | G5:3 G5:1 .:2 D5:2 G5:2 A5:2 B5:4 | D6:4 B5:4 G5:4 D5:4 | E5:2 G5:2 C6:4 B5:2 A5:2 G5:4 | G#5:4 B5:4 E5:4 .:4 | A5:2 A5:2 .:2 E5:2 G5:2 A5:2 C6:4 | A5:2 A5:2 .:2 E5:2 G5:2 E5:2 C5:4 | F5:2 F5:2 .:2 D5:2 F5:2 A5:2 D6:4 | B5:2 G5:2 .:2 D5:2 F5:2 G5:2 B5:4 | C6:4 G5:4 E5:4 G5:4 | A5:4 F5:4 C5:4 F5:4 | E5:2 G#5:2 B5:2 D6:2 B5:2 G#5:2 E5:4 | A5:8 .:8', 0, 0.75), { pan: 0.1, reverb: 0.2 }),
  ] } };
}
/** D minor, on soft shoes, underground. */
function tunnels(): Tune {
  const h = progression('Dm | Dm | Gm | A7 | Dm | Bb | Gm A7 | Dm | F | C | Gm | Dm | Bb | F | A7 | Dm', B);
  return { scale: scale(62, MINOR).map((n) => (n > 98 ? n - 12 : n)), song: { bpm: 124, beats: 64, parts: [
    part('drums', 'kit:industrial', 0.42, beat(B, { kick: 'x.....x...x.....', perc1: '....o.......o..o', shaker: '..o...o...o...o.' }, { 7: { perc2: '........o.o.oooo' }, 15: { perc2: '........x.xxxxxx' } })),
    part('busy', 'kit:808', 0.58, beat(B, { kick: 'X.....x...x.....', snare: '....x.......x...', hatclosed: 'x.xxx.xxx.xxx.xr' }, { 0: { crash: 'x...............' }, 8: { crash: 'x...............' } })),
    part('bass', 'synth:finger-bass', 0.66, bassLine(h, 'R-..5-R-..3-5-a-', B, { lo: 33 })),
    part('chords', 'synth:marimba', 0.5, arpeggio(h, '0 2 1 2 3 2 1 2', 24, B, { lo: 57, hi: 74, vel: 0.6 }), { pan: -0.3 }),
    part('lead', 'synth:whistle', 0.34, tune('D5:3 E5:1 F5:4 A5:4 F5:4 | E5:3 F5:1 E5:4 D5:4 A4:4 | G5:3 A5:1 Bb5:4 G5:4 D5:4 | C#5:3 E5:1 A5:4 G5:4 E5:4 | F5:3 E5:1 D5:4 F5:4 A5:4 | Bb5:3 A5:1 G5:4 F5:4 D5:4 | G5:4 Bb5:4 A5:2 G5:2 E5:2 C#5:2 | D5:8 .:8 | A5:4 C6:4 A5:4 F5:4 | G5:4 E5:4 C5:4 E5:4 | Bb5:4 G5:4 D5:4 G5:4 | A5:4 F5:4 D5:8 | F5:3 F5:1 Bb5:4 D6:4 Bb5:4 | A5:3 A5:1 C6:4 A5:4 F5:4 | E5:2 G5:2 A5:2 C#6:2 E6:4 C#6:4 | D6:4 A5:4 D5:4 .:4', 0, 0.7), { pan: 0.15, reverb: 0.35 }),
    part('sparkle', 'synth:kalimba', 0.34, comp(h, '........x.....x.', B, { lo: 69, hi: 86, vel: 0.6 }), { pan: 0.35, reverb: 0.35 }),
  ] } };
}
/** E minor, pompous. */
function toot(): Tune {
  const h = progression('Em | Em | Am | B7 | Em | C | Am B7 | Em | G | D | Am | Em | C | G | B7 | Em', B);
  return { scale: scale(52, MINOR), song: { bpm: 112, beats: 64, parts: [
    part('drums', 'kit:acoustic', 0.5, beat(B, { kick: 'x.......x.......', snare: '..g.g.g...g.g.gg' }, { 7: { snare: 'g.g.g.g.g.o.o.xx' }, 15: { snare: 'g.g.gggog.ooxxxx' } })),
    part('busy', 'kit:acoustic', 0.55, beat(B, { snare: '....x..g....x.gg', hatopen: '..o...o...o...o.', kick: 'X.....x.X.......' }, { 0: { crash: 'X...............' }, 8: { crash: 'X...............' } })),
    part('bass', 'synth:brass', 0.5, bassLine(h, 'R--.....5--.....', B, { lo: 40 })),
    part('chords', 'synth:harpsichord', 0.36, comp(h, '....x.......x...', B, { lo: 59, hi: 77, vel: 0.7 }), { pan: -0.2 }),
    part('strings', 'synth:choir', 0.26, comp(h, 'x---------------', B, { lo: 59, hi: 77, vel: 0.6 }), { reverb: 0.4 }),
    part('lead', 'synth:strings', 0.36, tune('E5:3 E5:1 B5:4 G5:3 F#5:1 E5:4 | G5:3 F#5:1 E5:4 B4:8 | A5:3 A5:1 C6:4 A5:3 G5:1 E5:4 | F#5:3 G5:1 A5:4 B5:4 D#5:4 | E5:3 E5:1 B5:4 G5:3 F#5:1 E5:4 | G5:3 A5:1 C6:4 G5:4 E5:4 | A5:4 C6:4 B5:2 A5:2 F#5:2 D#5:2 | E5:8 .:8 | B5:4 D6:4 B5:4 G5:4 | A5:4 F#5:4 D5:4 F#5:4 | C6:4 A5:4 E5:4 A5:4 | B5:4 G5:4 E5:8 | G5:3 G5:1 C6:4 E6:4 C6:4 | B5:3 B5:1 D6:4 B5:4 G5:4 | F#5:2 A5:2 B5:2 D#6:2 F#6:4 D#6:4 | E6:4 B5:4 E5:4 .:4', 0, 0.75), { pan: 0.15, reverb: 0.25 }),
  ] } };
}
const TUNES: Record<string, () => Tune> = { meadow, mud, tickle, disco, tunnels, toot, party: tickle, endless: disco };
export function tuneFor(stage: string, bpm: number): Tune { const t = (TUNES[stage] ?? meadow)(); return { ...t, song: { ...t.song, bpm } }; }
export const NIGHT_TUNES = ['meadow', 'mud', 'tickle', 'disco', 'tunnels'];
/** What to preload, so that the first hit is as quick as the last. */
export const instrumentsOf = (t: Tune): string[] => [...new Set(t.song.parts.map((p) => p.instrumentId))];
