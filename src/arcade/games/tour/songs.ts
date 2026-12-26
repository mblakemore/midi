/**
 * The eight songs of the tour: melody, chords and band parts. Shared by the game and by the Learn course "World Tour", so keep it free of three.js, DOM and audio.
 * Every tune is traditional or by a composer long in the public domain. The arrangements are our own.
 *
 * Melodies use the notation of learn/dsl.ts, "C4*1.5 r E4 | ...", counted in 'unit' ticks. The first bar holds only the pickup.
 */
import { tune, tuneLesson, type LearnLesson, type TuneNote } from '../../../learn/dsl';
import type { LessonNote } from '../../../types';

export interface Section { name: string; from: number; to: number }
export type Levels = [string, string, string, string];
/** Band parts by energy: 0 bare, 1 light, 2 full, 3 everything. Rhythms use the marks of music/notation.ts, one character per step. */
export interface Band {
  kit: string;
  /** Drum rows per energy. Bars are separated by | and repeat. */
  drums: [Rows, Rows, Rows, Rows];
  fill: Rows;
  bass: { id: string; steps: Levels; volume?: number };
  chords: { id: string; steps: Levels; volume?: number; lo?: number; hi?: number; strum?: number };
  /** Held chords from energy 1 up. */
  pad: { id: string; volume?: number };
  /** Rolling chord tones from energy 'from' up. */
  roll?: { id: string; order: string; every: number; from: number; volume?: number };
  /** Plays in the gaps of the tune, from energy 'from' up. */
  answer: { id: string; from: number; volume?: number; octave?: number };
  /** Hook of the intro, two bars. */
  riff: { id: string; text: string; volume?: number };
}
export type Rows = Record<string, string>;
export interface TourSong {
  /** Also the level id. */
  id: string;
  city: string; title: string; by: string; emoji: string; color: string; color2: string;
  level: 1 | 2 | 3 | 4 | 5;
  bpm: number;
  /** Beats per bar; a beat is 96 ticks. In London a beat is a dotted quarter. */
  beats: number;
  /** Steps per bar in the band patterns. */
  steps: number;
  unit: number;
  layout: string[];
  lead: string;
  melody: string;
  /** One cell per bar after the pickup. */
  chords: string;
  /** Lines the band plays in the rests, written out. Same bars as the melody. */
  replies?: string;
  sections: Section[];
  /** Bars played again as the encore. */
  chorus: [number, number];
  /** Energy per bar, one string per time through. */
  passes: string[];
  /** The part each time through builds up to: its build ends with part n (1-based). Default: into the second time, then into its second half. */
  drops?: number[];
  /** Chord of the break before the encore, and the last chord. */
  turn: string; home: string;
  intro: string; tips: string[]; subtitle: string;
}

const G2 = 'D5*2 B4 G4*1.5 A4*.5 B4', G7 = 'C5*1.5 B4*.5 A4 G#4*1.5 F#4*.5 G#4', G9 = 'G5*3 G5*1.5 F#5*.5 E5';
const CAN1 = 'D4 A3 A3 B3 A3 G3 G3 B3 | C4 E4 G4 E4 E4 D4 D4*2 | E4 F#3 F#3 E4 D4 G3 G3 B3';
const CAN2 = 'C4*4 D4 F4 E4 D4 | G4*2 G4*2 G4 A4 E4 F4 | D4*2 D4*2 D4 F4 E4 D4';
const RAG1 = 'E4 C5*2 E4 C5*2 E4 C5*6 C5 D5 D#5', RAG2 = 'E5 C5 D5 E5*2 B4 D5*2';

export const SONGS: (TourSong & { band: Band })[] = [
  {
    // Checked note by note against the score in Wikipedia, "Auld Lang Syne" (F major), and thesession.org tune 12441, settings 28012 and 39909.
    id: 'edinburgh', city: 'Edinburgh', title: 'Auld Lang Syne', by: 'Scottish traditional, words by Robert Burns', emoji: '🏰', color: '#4d8dff', color2: '#3ddc97', level: 2,
    bpm: 104, beats: 4, steps: 16, unit: 96, lead: 'synth:flute', layout: ['C4', 'D4', 'F4', 'G4', 'A4', 'C5', 'D5'],
    melody: 'r*3 C4 | F4*1.5 F4*.5 F4 A4 | G4*1.5 F4*.5 G4 A4 | F4*1.5 F4*.5 A4 C5 | D5*3 D5 | C5*1.5 A4*.5 A4 F4 | G4*1.5 F4*.5 G4 A4 | F4*1.5 D4*.5 D4 C4 | F4*3 D5 | C5*1.5 A4*.5 A4 F4 | G4*1.5 F4*.5 G4 D5 | C5*1.5 A4*.5 A4 C5 | D5*3 D5 | C5*1.5 A4*.5 A4 F4 | G4*1.5 F4*.5 G4 A4 | F4*1.5 D4*.5 D4 C4 | F4*3 r',
    chords: 'F Dm | Gm C7 | F F7 | Bb | F Dm | Gm C7 | Dm Bb | F | F Dm | Gm C7 | F F7 | Bb | F Dm | Gm C7 | Bb C7 | F',
    sections: [{ name: 'Verse, first half', from: 1, to: 4 }, { name: 'Verse, second half', from: 5, to: 8 }, { name: 'Chorus, first half', from: 9, to: 12 }, { name: 'Chorus, second half', from: 13, to: 16 }],
    chorus: [9, 16], passes: ['1111222233333333'], drops: [2], turn: 'C7', home: 'F',
    subtitle: 'Scotland, midnight, everybody sings', intro: 'Long, short, long, long. That one rhythm carries the whole song.', tips: ['Seven notes, rising from left to right.', 'The song starts on the last beat of the count: Should OLD acquaintance.'],
    band: {
      kit: 'kit:acoustic',
      drums: [{ ride: 'o.......o.......' }, { kick: 'x.......x.......', rim: '....o.......o.oo' }, { kick: 'x.......x.x.....', snare: 'g.ggx.ggg.ggx.rg', hatclosed: 'x...x...x...x...' }, { kick: 'x...x...x.x.x...', snare: 'g.ggX.ggg.ggX.rr', hatopen: '..x...x...x...x.' }],
      fill: { snare: 'x.x.x.xxrrrrXxXx', tomlow: 'x.......x...x...' },
      bass: { id: 'synth:finger-bass', steps: ['R---------------', 'R-------R-------', 'R-----5-R---5-a-', 'R-R-5-R-R-8-5-a-'], volume: 0.55 },
      chords: { id: 'synth:nylon-guitar', steps: ['x-------o-------', 'x---o-o-x---o-o-', 'x-x-o-xox-x-o-xo', 'x-xoxoxox-xoxoxo'], volume: 0.34, strum: 2 },
      pad: { id: 'synth:strings', volume: 0.3 },
      answer: { id: 'synth:accordion', from: 2, volume: 0.24 },
      riff: { id: 'synth:accordion', text: 'F4 A4*.5 C5*.5 D5 C5 | A4*.5 C5*.5 A4*.5 G4*.5 F4 r', volume: 0.3 },
    },
  },
  {
    // Checked against two ABC transcriptions: John Chambers' collection (trillian.mit.edu, Sakura_Am) and Musica Viva (sakura.abc, X:560), both in A minor.
    // They differ only in the last line; E F B A F E follows Chambers and the FluteTree songbook.
    id: 'kyoto', city: 'Kyoto', title: 'Sakura Sakura', by: 'Japanese traditional', emoji: '🌸', color: '#ff7eb6', color2: '#ff4d6d', level: 2,
    bpm: 88, beats: 4, steps: 16, unit: 96, lead: 'synth:koto', layout: ['B3', 'C4', 'E4', 'F4', 'A4', 'B4', 'C5'],
    melody: 'r*4 | A4 A4 B4*2 | A4 A4 B4*2 | A4 B4 C5 B4 | A4 B4*.5 A4*.5 F4*2 | E4 C4 E4 F4 | E4 E4*.5 C4*.5 B3*2 | A4 B4 C5 B4 | A4 B4*.5 A4*.5 F4*2 | E4 C4 E4 F4 | E4 E4*.5 C4*.5 B3*2 | A4 A4 B4*2 | A4 A4 B4*2 | E4 F4 B4*.5 A4*.5 F4 | E4*3 r',
    chords: 'Am | Am | Am F | Dm F | Am | E5 | Am F | Dm F | Am | E5 | Am | Am | F Dm | E5',
    sections: [{ name: 'Sakura, sakura', from: 1, to: 2 }, { name: 'Over the hills', from: 3, to: 6 }, { name: 'Mist and clouds', from: 7, to: 10 }, { name: 'Come and see', from: 11, to: 14 }],
    chorus: [7, 14], passes: ['00111111112222', '33222233333333'], turn: 'E5', home: 'Am',
    subtitle: 'Japan, cherry blossom in the moonlight', intro: 'Two steps and a long breath. Let every note ring.', tips: ['Seven notes. The gaps are part of the tune.', 'The quick pair is always B to A, or E to C.'],
    band: {
      kit: 'kit:acoustic',
      drums: [{ tomlow: 'x...............|........o...o...' }, { tomlow: 'X.......x.......|X.....x...x.....', rim: '....o.......o...' }, { kick: 'X.....x.X.......', tomlow: 'x..x..x.x..x..x.', tommid: '....x.......x.x.', shaker: 'o.o.o.o.o.o.o.o.' }, { kick: 'X.....x.X..x....', snare: '....X.......X...', tomlow: 'x..x..x.x..x..x.', tomhigh: '..............xx', hatclosed: 'x.x.x.x.x.x.x.x.' }],
      fill: { tomlow: 'X..xX..xX.xxXxXx', tommid: '..x...x...x...x.' },
      bass: { id: 'synth:sub-bass', steps: ['R---------------', 'R-------R-------', 'R-----R-R---5---', 'R--R--R-8-R-5-R-'], volume: 0.6 },
      chords: { id: 'synth:koto', steps: ['........o-o-o---', '....o-o-....o-o-', '..o-o-o-..o-o-o-', 'o-xoo-xoo-xoo-xo'], volume: 0.22, lo: 57, hi: 79, strum: 4 },
      pad: { id: 'synth:glass-pad', volume: 0.32 },
      roll: { id: 'synth:kalimba', order: '0 2 1 3 2 1', every: 24, from: 3, volume: 0.2 },
      answer: { id: 'synth:flute', from: 1, volume: 0.3, octave: 1 },
      riff: { id: 'synth:flute', text: 'E5*3 F5 | E5 C5 B4*2', volume: 0.3 },
    },
  },
  {
    // Checked against Musica Viva, la-cucaracha-1.abc (D major, 4/4, here moved to F), and the score in Wikipedia, "La Cucaracha" (F major): same notes in both parts.
    id: 'mexico', city: 'Mexico City', title: 'La Cucaracha', by: 'Mexican traditional', emoji: '🪅', color: '#ff9f1c', color2: '#ff2d78', level: 3,
    bpm: 112, beats: 4, steps: 16, unit: 48, lead: 'synth:brass', layout: ['C4', 'D4', 'E4', 'F4', 'G4', 'A4', 'Bb4', 'C5', 'D5'],
    melody: 'r*5 C4 C4 C4 | F4*3 A4 r C4 C4 C4 | F4*3 A4*3 r*2 | r F4*2 F4 E4 E4 D4 D4 | C4*4 r C4 C4 C4 | E4*3 G4 r C4 C4 C4 | E4*3 G4*3 r*2 | r C5*2 D5 C5 Bb4 A4 G4 | F4*4 r*4 | r C4*2 C4 F4 F4 A4 A4 | C5*3 A4*3 r*2 | r C5*2 D5 C5 Bb4 A4 C5 | Bb4*3 G4*3 r*2 | r C4*2 C4 E4 E4 G4 G4 | Bb4*3 G4*3 r*2 | r C5*2 D5 C5 Bb4 A4 G4 | F4*4 r*4',
    chords: 'F | F | F | C7 | C7 | C7 | C7 | F | F | F | F | C7 | C7 | C7 | C7 | F',
    sections: [{ name: 'La cucaracha', from: 1, to: 4 }, { name: 'La cucaracha again', from: 5, to: 8 }, { name: 'Verse, going up', from: 9, to: 12 }, { name: 'Verse, coming home', from: 13, to: 16 }],
    chorus: [1, 8], passes: ['1111222211112222', '3333222233333333'], turn: 'C7', home: 'F',
    subtitle: 'Mexico, trumpets on the plaza', intro: 'Three quick taps on one pad, then two jumps. Olé!', tips: ['Tap the three quick notes with two fingers, like a tiny drum roll.', 'F stands under B♭, one row down. Feel that corner.'],
    band: {
      kit: 'kit:acoustic',
      drums: [{ shaker: 'x.o.x.o.x.o.x.o.' }, { kick: 'x.......x.......', shaker: 'x.oox.oox.oox.oo', rim: 'x..x..x...x.x...' }, { kick: 'x...x...x...x...', shaker: 'x.oox.oox.oox.oo', rim: 'x..x..x...x.x...', cowbell: 'x...o...x...o...', tomhigh: '..............xx' }, { kick: 'x...x...x...x...', snare: '....X..g....X.gg', shaker: 'xooxxooxxooxxoox', rim: 'x..x..x...x.x...', cowbell: 'x.x.o.x.x.x.o.x.', perc1: '..xx..x...xx..x.' }],
      fill: { tomhigh: 'x.xxx.xxx...xxxx', tomlow: '....x.......x...', snare: '..............rr' },
      bass: { id: 'synth:finger-bass', steps: ['R---....R---....', 'R---..5-R---5---', 'R--.R-5-R--.5-5-', 'R--R..5-8--R5-5-'], volume: 0.62 },
      chords: { id: 'synth:nylon-guitar', steps: ['....x-......x-..', '..x-..xo..x-..xo', '..x-..xo..x-.xxo', '.xx-.xxo.xx-.xxo'], volume: 0.38, strum: 2 },
      pad: { id: 'synth:accordion', volume: 0.13 },
      roll: { id: 'synth:marimba', order: '0 1 2 1 3 2 1 2', every: 48, from: 2, volume: 0.24 },
      answer: { id: 'synth:marimba', from: 1, volume: 0.4, octave: 1 },
      riff: { id: 'synth:brass', text: 'C5 C5 D5 C5 Bb4 A4 G4*2 | F4*2 A4 C5 F5*2 r*2', volume: 0.32 },
    },
  },
  {
    // Checked against thesession.org tune 1598, first setting (E minor, here moved to A minor), and setting 15007 for the shape of the refrain. A beat is a dotted quarter.
    id: 'london', city: 'London', title: 'Greensleeves', by: 'English traditional, 16th century', emoji: '🌉', color: '#3ddc97', color2: '#4d8dff', level: 4,
    bpm: 60, beats: 2, steps: 12, unit: 32, lead: 'synth:harpsichord', layout: ['E4', 'F#4', 'G4', 'G#4', 'A4', 'B4', 'C5', 'D5', 'E5', 'F5', 'F#5', 'G5'],
    melody: `r*5 A4 | C5*2 D5 E5*1.5 F5*.5 E5 | ${G2} | C5*2 A4 A4*1.5 G#4*.5 A4 | B4*2 G#4 E4*2 A4 | C5*2 D5 E5*1.5 F5*.5 E5 | ${G2} | ${G7} | A4*3 A4*2 r | ${G9} | ${G2} | C5*2 A4 A4*1.5 G#4*.5 A4 | B4*2 G#4 E4*3 | ${G9} | ${G2} | ${G7} | A4*3 A4*2 r`,
    chords: 'Am | G | Am | E | Am | G | Am E | Am | C | G | Am | E | C | G | Am E | Am',
    sections: [{ name: 'Alas, my love', from: 1, to: 4 }, { name: 'And I have loved', from: 5, to: 8 }, { name: 'Greensleeves was', from: 9, to: 12 }, { name: 'And who but my lady', from: 13, to: 16 }],
    chorus: [9, 16], passes: ['0000111122222222', '3333222233333333'], turn: 'E7', home: 'Am',
    subtitle: 'England, fog on the river', intro: 'Count ONE two three, FOUR five six, and let it roll.', tips: ['All twelve pads. Learn one part at a time.', 'Long, short, long, short: hold back, then skip.'],
    band: {
      kit: 'kit:acoustic',
      drums: [{ shaker: 'o...o.o...o.' }, { kick: 'x...........', rim: '......x.....', shaker: 'x.o.o.x.o.o.' }, { kick: 'x.......x...', snare: '......X.....', hatclosed: 'x.x.x.x.x.x.' }, { kick: 'x...x...x.x.', snare: '......X....g', ride: 'x.x.x.x.x.x.', tomlow: '..........x.' }],
      fill: { snare: 'x.x.xxx.xxxx', tomlow: '..x...x.x.x.', tommid: '....x.......' },
      bass: { id: 'synth:finger-bass', steps: ['R-----------', 'R-----5-----', 'R---5-R---a-', 'R-R-5-8-5-a-'], volume: 0.58 },
      chords: { id: 'synth:nylon-guitar', steps: ['x-o-o-......', 'x-o-o-x-o-o-', 'x-o-o-x-o-o-', 'x-xoo-x-xoo-'], volume: 0.34, strum: 2 },
      pad: { id: 'synth:strings', volume: 0.34 },
      roll: { id: 'synth:harpsichord', order: '0 1 2 3 2 1', every: 32, from: 3, volume: 0.16 },
      answer: { id: 'synth:flute', from: 1, volume: 0.32, octave: 1 },
      riff: { id: 'synth:flute', text: 'A4 C5 E5 A5*2 G5 | E5 D5 B4 C5*2 r', volume: 0.32 },
    },
  },
  {
    // Checked against John Chambers' collection (trillian.mit.edu, Waltz_BlueDanube, C major) and thesession.org tune 16274 (G major). First waltz, complete.
    // The answers in the rests belong to the violins and flutes in the original too, so the band plays them.
    id: 'vienna', city: 'Vienna', title: 'The Blue Danube', by: 'Johann Strauss II, 1866', emoji: '🎻', color: '#ffd23f', color2: '#4d8dff', level: 3,
    bpm: 160, beats: 3, steps: 12, unit: 96, lead: 'synth:grand-piano', layout: ['B3', 'C4', 'D4', 'E4', 'F4', 'F#4', 'G4', 'A4', 'C5', 'E5'],
    melody: 'r*2 C4 | C4 E4 G4 | G4*2 r | r*3 | r*2 C4 | C4 E4 G4 | G4*2 r | r*3 | r*2 B3 | B3 D4 A4 | A4*2 r | r*3 | r*2 B3 | B3 D4 A4 | A4*2 r | r*3 | r*2 C4 | C4 E4 G4 | C5*2 r | r*3 | r*2 C4 | C4 E4 G4 | C5*2 r | r*3 | r*2 D4 | D4 F4 A4 | A4*4 F#4 G4 | E5*4 C5 E4 | E4*2 D4 | A4*2 G4 | C4*2 r',
    replies: 'r*3 | r*3 | r*2 G5+E5 | G5+E5 r E5+C5 | E5+C5 r*2 | r*3 | r*2 G5+F5 | G5+F5 r F5+D5 | F5+D5 r*2 | r*3 | r*2 A5+F5 | A5+F5 r F5+D5 | F5+D5 r*2 | r*3 | r*2 A5+E5 | A5+E5 r E5+C5 | E5+C5 r*2 | r*3 | r*2 C6+G5 | C6+G5 r G5+E5 | G5+E5 r*2 | r*3 | r*2 C6+A5 | C6+A5 r A5+F5 | A5+F5 r*2 | r*3 | r*3 | r*3 | r*3 | r*3 | r*3 | r*3 | r C5+E5 C5+E5',
    chords: 'C | C | C | C | C | G7 | G7 | G7 | G7 | G7 | G7 | G7 | G7 | C | C | C | C | C | C | C | C | F | F | Dm | Dm | F | C | C | C | Dm | G7 | C',
    sections: [{ name: 'First question', from: 1, to: 8 }, { name: 'Second question', from: 9, to: 16 }, { name: 'Higher', from: 17, to: 24 }, { name: 'The big turn', from: 25, to: 32 }],
    chorus: [17, 32], passes: ['00000000111111111111111122222222', '33333333222222223333333333333333'], turn: 'G7', home: 'C',
    subtitle: 'Austria, a ballroom full of gold', intro: 'You ask in four notes, the orchestra answers. Dum, dum, dum, DUM.', tips: ['Leave the rests to the violins. They need you to be quiet.', 'Count in threes and sway a little.'],
    band: {
      kit: 'kit:acoustic',
      drums: [{ ride: 'o...........' }, { kick: 'x...........', shaker: '....o...o...' }, { kick: 'x...........', snare: '....o...o...', ride: 'x...o...o...' }, { kick: 'X...........', snare: '....x...x.gg', hatclosed: '....x...x...' }],
      fill: { snare: 'x...x.x.xxxx', tomlow: 'x...x...x...' },
      bass: { id: 'synth:pizzicato', steps: ['R-------....', 'R-------....|5-------....', 'R-------....|5-------....', 'R---..5-..5-|5---..R-..R-'], volume: 0.7 },
      chords: { id: 'synth:strings', steps: ['....o--.o--.', '....x-..x-..', '....x-..x-..', '....x-x.x-x.'], volume: 0.36, lo: 55 },
      pad: { id: 'synth:warm-pad', volume: 0.16 },
      roll: { id: 'synth:glockenspiel', order: '0 1 2 3 2 1', every: 48, from: 3, volume: 0.15 },
      answer: { id: 'synth:glockenspiel', from: 0, volume: 0.4 },
      riff: { id: 'synth:strings', text: 'E5 r D5 | C5 r r', volume: 0.3 },
    },
  },
  {
    // First half checked against thesession.org tune 13747, setting 24502 (E minor, here A minor); second half is the older verse in the score of Wikipedia, "Korobeiniki".
    id: 'moscow', city: 'Moscow', title: 'Korobeiniki', by: 'Russian traditional, words by Nikolay Nekrasov', emoji: '❄️', color: '#22d3ee', color2: '#ff4d6d', level: 4,
    bpm: 126, beats: 4, steps: 16, unit: 96, lead: 'synth:banjo', layout: ['E4', 'G#4', 'A4', 'B4', 'C5', 'D5', 'E5', 'F5', 'G5', 'A5'],
    melody: 'r*4 | E5 B4*.5 C5*.5 D5 C5*.5 B4*.5 | A4 A4*.5 C5*.5 E5 D5*.5 C5*.5 | B4*1.5 C5*.5 D5 E5 | C5 A4 A4*2 | D5*1.5 F5*.5 A5 G5*.5 F5*.5 | E5*1.5 C5*.5 E5 D5*.5 C5*.5 | B4 B4*.5 C5*.5 D5 E5 | C5 A4 A4*2 | E4*1.5 G#4*.5 B4 G#4*.5 E4*.5 | A4*1.5 C5*.5 E5 D5*.5 C5*.5 | B4*1.5 C5*.5 D5 E5 | C5 A4 A4*2 | F5*1.5 G5*.5 A5 G5*.5 F5*.5 | E5*1.5 F5*.5 E5 D5*.5 C5*.5 | B4*1.5 C5*.5 D5 E5 | C5 A4 A4*2',
    chords: 'E7 | Am | E7 | Am | Dm | Am | E7 | Am | E7 | Am | E7 | Am | Dm | Am | E7 | Am',
    sections: [{ name: 'The peddler calls', from: 1, to: 4 }, { name: 'His box is full', from: 5, to: 8 }, { name: 'The old verse', from: 9, to: 12 }, { name: 'Into the rye', from: 13, to: 16 }],
    chorus: [1, 8], passes: ['1111222211112222', '3333222233333333'], turn: 'E7', home: 'Am',
    subtitle: 'Russia, dancing to keep warm', intro: 'It starts at the top and tumbles down. Then again. And faster.', tips: ['Learn the first four bars. Half the song is made of them.', 'Two hands: one for the top row, one for the middle.'],
    band: {
      kit: 'kit:909',
      drums: [{ rim: 'x...x...x...x...' }, { kick: 'x...x...x...x...', rim: '..o...o...o...o.' }, { kick: 'X...X...X...X...', hatopen: '..x...x...x...x.', clap: '....x.......x...' }, { kick: 'X...X...X...X...', hatopen: '..x...x...x...x.', clap: '....X.......X..x', shaker: 'xoxoxoxoxoxoxoxo' }],
      fill: { snare: 'x...x...x.x.xxxx', clap: 'x...x...x...x...' },
      bass: { id: 'synth:finger-bass', steps: ['R-------5-------', 'R--...5-R--...5-', '..R-..5-..R-..5-', '.RR..R5..RR..R58'], volume: 0.6 },
      chords: { id: 'synth:accordion', steps: ['o-------o-------', '..x-..x-..x-..x-', '..x-..x-..x-..x-', '..xo..xo..xo..xo'], volume: 0.26 },
      pad: { id: 'synth:choir', volume: 0.3 },
      roll: { id: 'synth:super-saw', order: '0 1 2 3', every: 24, from: 3, volume: 0.1 },
      answer: { id: 'synth:clavinet', from: 1, volume: 0.32 },
      riff: { id: 'synth:accordion', text: 'A4*.5 B4*.5 C5*.5 D5*.5 E5 E5 | F5*.5 E5*.5 D5*.5 C5*.5 B4 E4', volume: 0.3 },
    },
  },
  {
    // Checked against the Mutopia edition of the 1902 print (JoplinS/entertainer, right hand of the first strain, lower octave) and Colin Hume's ABC. Two printed bars make one of ours.
    id: 'stlouis', city: 'St. Louis', title: 'The Entertainer', by: 'Scott Joplin, 1902', emoji: '🎩', color: '#ff7a59', color2: '#ffd23f', level: 5,
    bpm: 74, beats: 4, steps: 16, unit: 24, lead: 'synth:grand-piano', layout: ['D4', 'D#4', 'E4', 'F#4', 'G4', 'A4', 'B4', 'C5', 'D5', 'D#5', 'E5'],
    melody: `r*14 D4 D#4 | ${RAG1} | ${RAG2} C5*6 D4 D#4 | E4 C5*2 E4 C5*2 E4 C5*7 A4 G4 | F#4 A4 C5 E5*2 D5 C5 A4 D5*6 D4 D#4 | ${RAG1} | ${RAG2} C5*6 C5 D5 | E5 C5 D5 E5*2 C5 D5 C5 E5 C5 D5 E5*2 C5 D5 C5 | ${RAG2} C5*6 r*2`,
    chords: 'C C7 F C | C G7 C C | C C7 F C | D7 D7 G G7 | C C7 F C | C G7 C C | C C7 F Fm | C G7 C C',
    sections: [{ name: 'The cheeky start', from: 1, to: 2 }, { name: 'Off to G', from: 3, to: 4 }, { name: 'Once more', from: 5, to: 6 }, { name: 'The show-off ending', from: 7, to: 8 }],
    chorus: [5, 8], passes: ['11112222', '33223333'], turn: 'G7', home: 'C',
    subtitle: 'Missouri, ragtime on the river', intro: 'The left hand walks, the right hand teases. Keep it lazy: Joplin wrote "not fast".', tips: ['Rock between E and high C. That rocking is the secret.', 'Slow it right down first. Ragtime loves patience.'],
    band: {
      kit: 'kit:lofi',
      drums: [{ hatclosed: 'x...x...x...x...' }, { kick: 'x...x...x...x...', shaker: '..o...o...o...o.' }, { kick: 'x...x...x...x...', snare: '..o...o...o...og', hatclosed: 'x.x.x.x.x.x.x.x.' }, { kick: 'x...x...x...x...', snare: '..x..gx...x..gxg', hatclosed: 'x.xxx.xxx.xxx.xx', cowbell: '..........o.....' }],
      fill: { snare: 'x.xx.xx.x.xxrrrr', rim: '....x.......x...' },
      bass: { id: 'synth:finger-bass', steps: ['R---....R---....', 'R-..5-..R-..5-..', 'R-..5-..R-..5-..', 'R-.R5-..R-.R5-8-'], volume: 0.62 },
      chords: { id: 'synth:banjo', steps: ['..x...x...x...x.', '..x...x...x...x.', '..x...x...x...x.', '..x..ox...x..ox.'], volume: 0.32 },
      pad: { id: 'synth:organ', volume: 0.1 },
      answer: { id: 'synth:sax', from: 1, volume: 0.26 },
      riff: { id: 'synth:grand-piano', text: 'D5 E5 C5 A4*2 B4 G4*2 D4 E4 C4 A3*2 B3 G3*2 | D4 E4 C4 A3*2 B3 A3 G#3 G3*4 r*4', volume: 0.5 },
    },
  },
  {
    // Checked against John Chambers' collection (trillian.mit.edu, Offenbach, Galop, D and G major, here G and C) and "Can Can" at spuds.thursdaycontra.com (C major).
    id: 'paris', city: 'Paris', title: 'The Can-Can', by: 'Jacques Offenbach, 1858', emoji: '💃', color: '#ff2d55', color2: '#ffd23f', level: 5,
    bpm: 120, beats: 4, steps: 16, unit: 48, lead: 'synth:accordion', layout: ['F#3', 'G3', 'A3', 'B3', 'C4', 'D4', 'E4', 'F4', 'G4', 'A4', 'B4', 'C5'],
    melody: `r*8 | ${CAN1} | B3 A3 B3 A3 B3 A3 B3 A3 | ${CAN1} | A3*2 B3 A3 A3 G3 G3*2 | ${CAN2} | C4 C5 B4 A4 G4 F4 E4 D4 | ${CAN2} | C4 G4 D4 E4 C4*2 r*2`,
    chords: 'D7 G | C G | D7 G | D7 | D7 G | C G | D7 G | D7 G | C G7 | C | G7 | C G7 | C G7 | C | G7 | C G7 C C',
    sections: [{ name: 'Skirts up', from: 1, to: 4 }, { name: 'And again', from: 5, to: 8 }, { name: 'The famous kick', from: 9, to: 12 }, { name: 'Down the stairs', from: 13, to: 16 }],
    chorus: [9, 16], passes: ['1111222233333333', '2222222233333333'], drops: [2, 2], turn: 'G7', home: 'C',
    subtitle: 'France, the last night of the tour', intro: 'The most famous high kick in music. Start slow, end breathless.', tips: ['Start with part three. You already know it.', 'The big slide runs down every pad from high C.'],
    band: {
      kit: 'kit:acoustic',
      drums: [{ hatclosed: 'x...x...x...x...' }, { kick: 'x...x...x...x...', snare: '..o...o...o...o.' }, { kick: 'X...x...X...x...', snare: '..x...x...x...xg', hatclosed: 'x.x.x.x.x.x.x.x.' }, { kick: 'X.x.X.x.X.x.X.x.', snare: '..X...X...X..gXr', hatopen: '..x...x...x...x.', cowbell: 'x...x...x...x...' }],
      fill: { snare: 'rrrrrrrrXxXxXxXx', tomlow: 'x...x...x...x...' },
      bass: { id: 'synth:finger-bass', steps: ['R---....5---....', 'R-..5-..R-..5-..', 'R-..5-..R-..5-..', 'R-R.5-5.R-R.8-a.'], volume: 0.62 },
      chords: { id: 'synth:brass', steps: ['..o...o...o...o.', '..o...o...o...o.', '..x...x...x...x.', '..x...x.x.x...xx'], volume: 0.24 },
      pad: { id: 'synth:strings', volume: 0.24 },
      roll: { id: 'synth:glockenspiel', order: '0 2 1 3', every: 48, from: 3, volume: 0.15 },
      answer: { id: 'synth:brass', from: 2, volume: 0.24, octave: 1 },
      riff: { id: 'synth:brass', text: 'G4*2 G4*2 A4 G4 F4 E4 | D4 E4 F4 A4 G4*2 r*2', volume: 0.3 },
    },
  },
];
export type Song8 = (typeof SONGS)[number];
export const getSong = (id: string): Song8 => SONGS.find((s) => s.id === id) ?? SONGS[0];

export const barTicks = (s: TourSong): number => s.beats * 96;
/** The written tune with the pickup bar at tick 0. */
export const melodyOf = (s: TourSong): { notes: TuneNote[]; bars: number } => {
  const { notes, ticks } = tune(s.melody, { unit: s.unit, bar: barTicks(s) });
  return { notes, bars: ticks / barTicks(s) - 1 };
};
/** Tune on pads: labels, colours and sounds exactly as in Learn. */
export function padsOf(s: TourSong): { pads: LearnLesson['pads']; notes: LessonNote[] } {
  return tuneLesson(melodyOf(s).notes, s.layout, { instrument: s.lead });
}
