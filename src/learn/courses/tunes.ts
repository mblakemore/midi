/** Tunes and chords. Every melody here is traditional or by a composer long in the public domain; all arrangements are our own. */
import { bassPart, C_MAJOR, chart, chordLesson, chordPads, chordPart, drumPart, fromBar, tune, tuneLesson, type LearnLesson } from '../dsl';
import type { BackingPart } from '../../types';

const KIT = 'kit:acoustic', LOFI = 'kit:lofi', K808 = 'kit:808';

/** The melodies as written notation, also used by the tests. */
export const TUNES = {
  hotCross: 'E4 D4 C4*2 | E4 D4 C4*2 | C4*.5 C4*.5 C4*.5 C4*.5 D4*.5 D4*.5 D4*.5 D4*.5 | E4 D4 C4*2',
  mary: 'E4 D4 C4 D4 | E4 E4 E4*2 | D4 D4 D4*2 | E4 G4 G4*2 | E4 D4 C4 D4 | E4 E4 E4 E4 | D4 D4 E4 D4 | C4*4',
  twinkle: 'C4 C4 G4 G4 | A4 A4 G4*2 | F4 F4 E4 E4 | D4 D4 C4*2 | G4 G4 F4 F4 | E4 E4 D4*2 | G4 G4 F4 F4 | E4 E4 D4*2 | C4 C4 G4 G4 | A4 A4 G4*2 | F4 F4 E4 E4 | D4 D4 C4*2',
  jacques: 'C4 D4 E4 C4 | C4 D4 E4 C4 | E4 F4 G4*2 | E4 F4 G4*2 | G4*.5 A4*.5 G4*.5 F4*.5 E4 C4 | G4*.5 A4*.5 G4*.5 F4*.5 E4 C4 | C4 G3 C4*2 | C4 G3 C4*2',
  ode: 'E4 E4 F4 G4 | G4 F4 E4 D4 | C4 C4 D4 E4 | E4*1.5 D4*.5 D4*2 | E4 E4 F4 G4 | G4 F4 E4 D4 | C4 C4 D4 E4 | D4*1.5 C4*.5 C4*2 | D4 D4 E4 C4 | D4 E4*.5 F4*.5 E4 C4 | D4 E4*.5 F4*.5 E4 D4 | C4 D4 G3*2 | E4 E4 F4 G4 | G4 F4 E4 D4 | C4 C4 D4 E4 | D4*1.5 C4*.5 C4*2',
  saints: 'r C4 E4 F4 | G4*4 | r C4 E4 F4 | G4*4 | r C4 E4 F4 | G4*2 E4*2 | C4*2 E4*2 | D4*4 | r E4 E4 D4 | C4*3 C4 | E4*2 G4 G4 | G4 F4*3 | r*2 E4 F4 | G4*2 E4*2 | C4*2 D4*2 | C4*4',
  jingle: 'E4 E4 E4*2 | E4 E4 E4*2 | E4 G4 C4*1.5 D4*.5 | E4*4 | F4 F4 F4*1.5 F4*.5 | F4 E4 E4 E4*.5 E4*.5 | E4 D4 D4 E4 | D4*2 G4*2 | E4 E4 E4*2 | E4 E4 E4*2 | E4 G4 C4*1.5 D4*.5 | E4*4 | F4 F4 F4*1.5 F4*.5 | F4 E4 E4 E4*.5 E4*.5 | G4 G4 F4 D4 | C4*4',
  /** Counted in sixteenths, six to a bar (3/8). */
  elise: 'r*4 E5 D#5 | E5 D#5 E5 B4 D5 C5 | A4*2 r C4 E4 A4 | B4*2 r E4 G#4 B4 | C5*2 r E4 E5 D#5 | E5 D#5 E5 B4 D5 C5 | A4*2 r C4 E4 A4 | B4*2 r E4 C5 B4 | A4*4 r*2',
  /** Counted in eighths. */
  mountainKing: 'B3 C#4 D4 E4 F#4 D4 F#4*2 | F4 C#4 F4*2 E4 C4 E4*2 | B3 C#4 D4 E4 F#4 D4 F#4 B4 | A4 F#4 D4 F#4 A4*4',
  oldMacDonald: 'G4 G4 G4 D4 | E4 E4 D4*2 | B4 B4 A4 A4 | G4*3 D4 | G4 G4 G4 D4 | E4 E4 D4*2 | B4 B4 A4 A4 | G4*4',
  /** Mozart, Eine kleine Nachtmusik, opening. */
  nachtmusik: 'G4*1.5 D4*.5 G4*1.5 D4*.5 | G4*.5 D4*.5 G4*.5 B4*.5 D5*2 | C5*1.5 A4*.5 C5*1.5 A4*.5 | C5*.5 A4*.5 F#4*.5 A4*.5 D4*2',
} as const;

const C_LOW = [...C_MAJOR, 'G3'];
const repeatText = (text: string, times: number) => Array.from({ length: times }, () => text).join(' | ');

/** A small band that follows a chord chart. */
function band(chords: string, bars: number, o: { chords: string; feel: 'hold' | 'stabs' | 'offbeat' | 'arp' | 'pulse'; bass?: string; bassFeel?: Parameters<typeof bassPart>[2]; kit?: string; beat?: Parameters<typeof drumPart>[2]; volume?: number }): BackingPart[] {
  const spans = chart(chords);
  const parts = [chordPart(spans, o.chords, o.feel, { volume: o.volume ?? 0.42 }), bassPart(spans, o.bass ?? 'synth:finger-bass', o.bassFeel ?? 'oompah', { volume: 0.5 })];
  if (o.beat) parts.push(drumPart(o.kit ?? KIT, bars, o.beat, { volume: 0.4 }));
  return parts;
}

const TWINKLE_CHORDS = 'C | F C | F C | G C | C F | C G | C F | C G | C | F C | F C | G C';
const ODE_CHORDS = 'C | G | C | C G | C | G | C | G C | G C | G C | G C | C G | C | G | C | G C';
const JINGLE_CHORDS = 'C | C | C | C | F | C | D7 | G | C | C | C | C | F | C | G7 | C';

const EL = 24; // a sixteenth
/** The rolling left hand of Fur Elise: three sixteenths, then room for the tune. */
const eliseLeft: BackingPart = {
  id: 'left', name: 'Left hand', instrumentId: 'synth:grand-piano', volume: 0.5, reverb: 0.2,
  notes: ([[2, 45, 52, 57], [3, 40, 52, 56], [4, 45, 52, 57], [6, 45, 52, 57], [7, 40, 52, 56], [8, 45, 52, 57]] as const)
    .flatMap(([bar, ...ns]) => ns.map((n, i) => ({ id: 'l' + bar + i, t: bar * 6 * EL + i * EL, d: EL * 2, n, v: 0.55 }))),
};

const kingTune = tune(repeatText(TUNES.mountainKing, 2), { unit: 48 });
const kingBass: BackingPart = {
  id: 'bass', name: 'Pizzicato', instrumentId: 'synth:pizzicato', volume: 0.6, reverb: 0.25,
  notes: Array.from({ length: 32 }, (_, i) => ({ id: 'p' + i, t: i * 96, d: 60, n: i % 2 ? 42 : 35 + (i % 8 === 0 ? 0 : 12), v: i < 16 ? 0.5 : 0.75 })),
};

export const MELODIES: LearnLesson[] = [
  {
    id: 'tune-hotcross', title: 'Hot Cross Buns', subtitle: 'A whole song with three pads', emoji: '🥐', color: '#ff9f1c', course: 'melodies', level: 1, bpm: 92, bars: 4,
    ...tuneLesson(tune(TUNES.hotCross).notes, C_MAJOR, { instrument: 'synth:marimba' }),
    backingParts: band('C | C | C G | C', 4, { chords: 'synth:nylon-guitar', feel: 'offbeat', beat: { K: 'x.......x.......', SH: 'o.x.o.x.o.x.o.x.' } }),
    intro: 'Three pads, side by side. Walk down, walk down, wiggle, walk down.',
    tips: ['Use three fingers, one per pad.', 'The pads go up in pitch from left to right.'],
  },
  {
    id: 'tune-mary', title: 'Mary Had a Little Lamb', subtitle: 'Your first proper melody', emoji: '🐑', color: '#ffe14d', course: 'melodies', level: 1, bpm: 100, bars: 8,
    ...tuneLesson(tune(TUNES.mary).notes, C_MAJOR, { instrument: 'synth:kalimba' }),
    backingParts: band('C | C | G | C | C | C | G | C', 8, { chords: 'synth:warm-pad', feel: 'hold', beat: { K: 'x.......x.......', SH: '..o...o...o...o.', R: '....o.......o...' } }),
    intro: 'Four notes tell the whole story. Note colours match the pads.',
    tips: ['Sing the words in your head. The rhythm is already in there.', 'The high G jumps up to the second row.'],
  },
  {
    id: 'tune-twinkle', title: 'Twinkle Twinkle Little Star', subtitle: 'The one everybody knows', emoji: '⭐', color: '#4d8dff', course: 'melodies', level: 2, bpm: 96, bars: 12,
    ...tuneLesson(tune(TUNES.twinkle).notes, C_MAJOR, { instrument: 'synth:music-box' }),
    backingParts: band(TWINKLE_CHORDS, 12, { chords: 'synth:glass-pad', feel: 'hold', bass: 'synth:finger-bass', bassFeel: 'long', kit: LOFI, beat: { K: 'x.......x.......', S: '....o.......o...', H: 'o.o.o.o.o.o.o.o.' } }),
    intro: 'Every note comes in pairs, so you always get a second chance.',
    tips: ['Left hand for the bottom row, right hand for the top.', 'The long note at the end of each line is a breather.'],
  },
  {
    id: 'tune-jacques', title: 'Frère Jacques', subtitle: 'Say everything twice', emoji: '🔔', color: '#3ddc97', course: 'melodies', level: 2, bpm: 104, bars: 8,
    ...tuneLesson(tune(TUNES.jacques).notes, C_LOW, { instrument: 'synth:vibraphone' }),
    backingParts: band('C | C | C | C | C | C | C G | C G', 8, { chords: 'synth:accordion', feel: 'stabs', volume: 0.3, beat: { K: 'x.......x.......', R: '....o.......o...' } }),
    intro: 'Four little phrases, each played twice. The low G for the bells sits above the normal G.',
    tips: ['Bar five is the quick one: practise it on loop.', 'Ding, dang, dong is C, low G, C.'],
  },
  {
    id: 'tune-ode', title: 'Ode to Joy', subtitle: 'Beethoven, at your fingertips', emoji: '🎼', color: '#ff5cc8', course: 'melodies', level: 3, bpm: 108, bars: 16,
    ...tuneLesson(tune(TUNES.ode).notes, C_LOW, { instrument: 'synth:brass' }),
    backingParts: band(ODE_CHORDS, 16, { chords: 'synth:strings', feel: 'hold', bassFeel: 'oompah', beat: { K: 'x.......x.......', S: '....o.....o.o...' } }),
    intro: 'It mostly walks up and down like stairs. Big sound, small steps.',
    tips: ['The first two lines are nearly the same.', 'Watch for the long-short bounce at the end of each line.'],
  },
  {
    id: 'tune-saints', title: 'When the Saints Go Marching In', subtitle: 'Street parade energy', emoji: '🎺', color: '#ffd166', course: 'melodies', level: 2, bpm: 132, bars: 16,
    ...tuneLesson(tune(TUNES.saints).notes, C_MAJOR, { instrument: 'synth:sax' }),
    backingParts: [
      ...band('- | C | C | C | C | C | C | G | G7 | C | C7 | F | F | C | G7 | C', 16, { chords: 'synth:banjo', feel: 'stabs' }),
      drumPart(KIT, 16, { K: 'x.......x.......', S: 'o...x..oo...x.oo', H: '....x.......x...' }, { volume: 0.4 }),
    ],
    intro: 'The tune starts after an empty beat: rest, oh, when, the, SAINTS!',
    tips: ['Climb up three steps, then hold.', 'Use the long notes to get ready for the next climb.'],
  },
  {
    id: 'tune-jingle', title: 'Jingle Bells', subtitle: 'Legal to play all year round', emoji: '🎄', color: '#ff4d6d', course: 'melodies', level: 2, bpm: 132, bars: 16,
    ...tuneLesson(tune(TUNES.jingle).notes, C_MAJOR, { instrument: 'synth:glockenspiel' }),
    backingParts: [
      ...band(JINGLE_CHORDS, 16, { chords: 'synth:organ', feel: 'stabs', volume: 0.32 }),
      { id: 'sleigh', name: 'Sleigh bells', instrumentId: 'fx:sleigh-bells', volume: 0.35, notes: Array.from({ length: 32 }, (_, i) => ({ id: 's' + i, t: i * 192, d: 96, n: 60, v: 0.6 })) },
      drumPart(KIT, 16, { K: 'x.......x.......', S: '....o.......o...' }, { volume: 0.4 }),
    ],
    intro: 'Mostly one pad at first. It is all about that bouncy rhythm.',
    tips: ['Jin-gle bells: short, short, long.', 'Bar six squeezes in two quick notes at the end.'],
  },
  {
    id: 'tune-elise', title: 'Für Elise', subtitle: 'The famous bit', emoji: '🌹', color: '#c084fc', course: 'melodies', level: 4, bpm: 54, bars: 9, barTicks: 144, beatTicks: 48,
    ...tuneLesson(tune(TUNES.elise, { unit: EL, bar: 144 }).notes, ['C4', 'E4', 'G#4', 'A4', 'B4', 'C5', 'D5', 'D#5', 'E5'], { instrument: 'synth:grand-piano' }),
    backingParts: [eliseLeft],
    intro: 'Rock back and forth between the two highest pads, then tumble down. We play the left hand.',
    tips: ['Start at 60 percent speed. It sounds lovely slow.', 'Give D♯ to one hand and High E to the other, then rock.'],
  },
  {
    id: 'tune-mountain', title: 'In the Hall of the Mountain King', subtitle: 'Tiptoe past the trolls', emoji: '🧌', color: '#7b6cff', course: 'melodies', level: 5, bpm: 108, bars: 8,
    ...tuneLesson(kingTune.notes, ['B3', 'C4', 'C#4', 'D4', 'E4', 'F4', 'F#4', 'A4', 'B4'], { instrument: 'synth:pizzicato' }),
    backingParts: [kingBass, fromBar(drumPart(KIT, 4, { K: 'x...x...x...x...', H: '..x...x...x...x.', S: '....o.......o...' }, { volume: 0.5 }), 4)],
    intro: 'Creep up the steps in the first half. In the second half the trolls wake up and the drums join in.',
    tips: ['Learn bar one, then bar two. The rest mostly repeats.', 'When it feels easy, crank the speed to 120 percent.'],
  },
];

const DOOWOP = ['C', 'Am', 'F', 'G'], MAGIC = ['C', 'G', 'Am', 'F'], BLUES = ['A7', 'D7', 'E7'], DUSK = ['Dm7', 'G7', 'Cmaj7', 'Am7'];

export const CHORD_LESSONS: LearnLesson[] = [
  {
    id: 'chords-three', title: 'One-Finger Chords', subtitle: 'Three pads, a hundred songs', emoji: '☝️', color: '#ffe14d', course: 'chords', level: 1, bpm: 88, bars: 8,
    pads: chordPads(['C', 'F', 'G'], 'synth:electric-piano'), notes: chordLesson('C*4 | F*4 | G*4 | C*4 | C*2 F*2 | G*2 C*2 | C*2 F*2 | G*2 C*2', ['C', 'F', 'G']),
    backingParts: [
      drumPart(LOFI, 8, { K: 'x.......x.x.....', S: '....x.......x...', H: 'x.o.x.o.x.o.x.o.' }, { volume: 0.5 }),
      bassPart(chart('C | F | G | C | C F | G C | C F | G C'), 'synth:finger-bass', 'eighths', { volume: 0.5 }),
    ],
    intro: 'Each pad plays a full chord. One finger, three notes, lots of glory.',
    tips: ['Change chord right on beat one.', 'C feels like home. G wants to go home.'],
  },
  {
    id: 'chords-magic', title: 'The Four Magic Chords', subtitle: 'Pop music in one row', emoji: '✨', color: '#ff5cc8', course: 'chords', level: 2, bpm: 96, bars: 8,
    pads: chordPads(MAGIC, 'synth:grand-piano'), notes: chordLesson('C*2 C*2 | G*2 G*2 | Am*2 Am*2 | F*2 F*2 | C C C C | G G G G | Am Am Am Am | F F F*2', MAGIC),
    backingParts: [
      drumPart(KIT, 8, { K: 'x.......x.x.....', S: '....x.......x...', H: 'x.x.x.x.x.x.x.x.' }, { volume: 0.5 }),
      bassPart(chart('C | G | Am | F | C | G | Am | F'), 'synth:finger-bass', 'eighths', { volume: 0.55 }),
      chordPart(chart('C | G | Am | F | C | G | Am | F'), 'synth:strings', 'hold', { volume: 0.3 }),
    ],
    intro: 'Left to right along the bottom row. Twice per bar, then on every beat.',
    tips: ['Do not look down. The chords are simply in order.', 'Try humming your own tune on top.'],
  },
  {
    id: 'chords-doowop', title: 'Doo-Wop Diner', subtitle: 'Sweet fifties sway', emoji: '🍦', color: '#22d3ee', course: 'chords', level: 2, bpm: 104, bars: 8,
    pads: chordPads(DOOWOP, 'synth:organ'), notes: chordLesson('C r C r | Am r Am r | F r F r | G r G r | r C r C | r Am r Am | r F r F | r G C*2', DOOWOP),
    backingParts: [
      drumPart(KIT, 8, { K: 'x.......x.......', S: '....x.......x...', RD: 'x.o.x.o.x.o.x.o.' }, { volume: 0.45, swing: 0.5 }),
      bassPart(chart('C | Am | F | G | C | Am | F | G C'), 'synth:finger-bass', 'oompah', { volume: 0.6 }),
      chordPart(chart('C | Am | F | G | C | Am | F | G C'), 'synth:choir', 'hold', { volume: 0.25 }),
    ],
    intro: 'First on beats one and three, then flip to two and four. Feel the difference?',
    tips: ['Tap your foot on every beat while you play.', 'Beats two and four make people clap.'],
  },
  {
    id: 'chords-blues', title: 'Twelve Bar Blues', subtitle: 'Three chords and the truth', emoji: '🎷', color: '#4d8dff', course: 'chords', level: 3, bpm: 100, bars: 12,
    pads: chordPads(BLUES, 'synth:clavinet'),
    notes: chordLesson('A7*2 A7*2 | A7*2 A7*2 | A7*2 A7*2 | A7*2 A7*2 | D7*2 D7*2 | D7*2 D7*2 | A7*2 A7*2 | A7*2 A7*2 | E7*2 E7*2 | D7*2 D7*2 | A7*2 A7*2 | E7*2 A7*2', BLUES),
    backingParts: [
      drumPart(KIT, 12, { K: 'x.......x.......', S: '....x.......x...', RD: 'x..xx..xx..xx..x' }, { volume: 0.5, swing: 1 }),
      bassPart(chart('A7 | A7 | A7 | A7 | D7 | D7 | A7 | A7 | E7 | D7 | A7 | E7 A7'), 'synth:finger-bass', 'oompah', { volume: 0.65 }),
    ],
    intro: 'Four bars at home, two away, two home, then the turnaround. Learn it once, jam with anyone.',
    tips: ['Count the bars: four, two, two, one, one, two.', 'Listen to the bass. It tells you where you are.'],
  },
  {
    id: 'chords-dusk', title: 'Rooftop at Dusk', subtitle: 'Smoky jazz chords, off the beat', emoji: '🌇', color: '#ff7a59', course: 'chords', level: 4, bpm: 78, bars: 8,
    pads: chordPads(DUSK, 'synth:electric-piano'),
    notes: chordLesson('Dm7*1.5 Dm7*2.5 | G7*1.5 G7*2.5 | Cmaj7*1.5 Cmaj7*2.5 | Am7*1.5 Am7*2.5 | Dm7*1.5 Dm7*.5 G7*2 | r*.5 G7*3.5 | Cmaj7*1.5 Cmaj7*.5 Am7*2 | r*.5 Cmaj7*3.5', DUSK),
    backingParts: [
      drumPart(K808, 8, { K: 'x......x..x.....', S: '....x.......x...', H: 'x.o.x.o.x.o.x.o.' }, { volume: 0.45, swing: 0.5 }),
      bassPart(chart('Dm7 | G7 | Cmaj7 | Am7 | Dm7 G7 | G7 | Cmaj7 Am7 | Cmaj7'), 'synth:sub-bass', 'groove', { volume: 0.55 }),
    ],
    intro: 'The second chord of each bar lands between the beats. That little push is the whole mood.',
    tips: ['Count one, two, AND.', 'Four-note chords sound rich all by themselves.'],
  },
];

const FART = tuneLesson(tune(TUNES.ode.split(' | ').slice(0, 8).join(' | ')).notes, C_LOW, { instrument: 'fx:fart' });
const FARM = tuneLesson(tune(TUNES.oldMacDonald).notes, ['D4', 'E4', 'G4', 'A4', 'B4'], { instrument: (n) => (n >= 69 ? 'fx:moo' : 'fx:quack'), shift: -5 });
const FARM_FACE = ['Quack', 'Quack', 'Quack', 'Moo', 'Moo'];
for (const [i, face] of FARM_FACE.entries()) FARM.pads[i].label = face + ' ' + FARM.pads[i].label;

export const SILLY: LearnLesson[] = [
  {
    id: 'silly-beat', title: 'The Nonsense Machine', subtitle: 'A beat made of pure silliness', emoji: '🤪', color: '#ffe14d', course: 'silly', level: 1, bpm: 96, bars: 4,
    pads: {
      0: { action: { type: 'sound', instrumentId: 'fx:burp', note: 60 }, label: 'Burp', color: '#a3e635' },
      1: { action: { type: 'sound', instrumentId: 'fx:boing', note: 60 }, label: 'Boing', color: '#ffe14d' },
      2: { action: { type: 'sound', instrumentId: 'fx:quack', note: 60 }, label: 'Quack', color: '#3ddc97' },
      3: { action: { type: 'sound', instrumentId: 'fx:bike-bell', note: 60 }, label: 'Ring', color: '#22d3ee' },
    },
    notes: [0, 1, 2, 3].flatMap((bar) => [0, 2, 1, bar % 2 ? 3 : 2].map((pad, beat) => ({ t: bar * 384 + beat * 96, pad }))),
    backingParts: [drumPart('kit:kitchen', 4, { K: 'x.......x.......', S: '....x.......x...', H: 'x.x.x.x.x.x.x.x.' }, { volume: 0.5 }), bassPart(chart('C | F | G | C'), 'synth:kazoo', 'oompah', { volume: 0.35 })],
    intro: 'Burp, quack, boing, quack. A serious exercise in timing. Honest.',
    tips: ['Try not to laugh. It ruins your timing.', 'The bell rings at the end of every second bar.'],
  },
  {
    id: 'silly-fart', title: 'Ode to Toots', subtitle: 'Beethoven would be furious', emoji: '💨', color: '#a3e635', course: 'silly', level: 2, bpm: 104, bars: 8, ...FART,
    backingParts: [drumPart('kit:beatbox', 8, { K: 'x.......x.......', S: '....x.......x...', H: 'x.x.x.x.x.x.x.x.' }, { volume: 0.38 })],
    intro: 'The most joyful melody ever written, performed on the least dignified instrument ever made.',
    tips: ['Same notes as Ode to Joy. This counts as practice.', 'Best enjoyed at a family dinner.'],
  },
  {
    id: 'silly-farm', title: 'Old MacDonald’s Remix', subtitle: 'Ducks and cows in harmony', emoji: '🦆', color: '#3ddc97', course: 'silly', level: 2, bpm: 108, bars: 8, ...FARM,
    backingParts: [drumPart('kit:kitchen', 8, { K: 'x.......x.......', S: '....x.......x...', SH: 'x.x.x.x.x.x.x.x.' }, { volume: 0.5 })],
    intro: 'Ducks sing the low notes. Cows take E-I-E-I. Nobody asked for this.',
    tips: ['Ducks on the left and in the middle, cows on the high notes.', 'The O belongs to a duck.'],
  },
  {
    id: 'silly-meowzart', title: 'Eine Kleine Meowmusik', subtitle: 'By Wolfgang Amadeus Meowzart', emoji: '🐱', color: '#ff9f1c', course: 'silly', level: 4, bpm: 112, bars: 8,
    ...tuneLesson(tune(repeatText(TUNES.nachtmusik, 2)).notes, ['D4', 'F#4', 'G4', 'A4', 'B4', 'C5', 'D5'], { instrument: 'synth:cat-piano' }),
    backingParts: band('G | G | D7 | D7 | G | G | D7 | D7', 8, { chords: 'synth:pizzicato', feel: 'pulse', bass: 'synth:pizzicato', beat: { SH: 'o...o...o...o...' } }),
    intro: 'A night at the opera, on the fence, at three in the morning.',
    tips: ['Long, short, long, short, then a quick scamper up.', 'The second half answers the first, going down.'],
  },
  {
    id: 'silly-kazoo', title: 'Jingle Kazoos', subtitle: 'The holiday office party', emoji: '🥳', color: '#ff5cc8', course: 'silly', level: 2, bpm: 140, bars: 16,
    ...tuneLesson(tune(TUNES.jingle).notes, C_MAJOR, { instrument: 'synth:kazoo' }),
    backingParts: [...band(JINGLE_CHORDS, 16, { chords: 'synth:accordion', feel: 'stabs', volume: 0.3, bass: 'synth:wobble-bass' }), drumPart('kit:beatbox', 16, { K: 'x.......x.......', S: '....x.......x...', H: 'x.x.x.x.x.x.x.x.' }, { volume: 0.5 })],
    intro: 'Faster, buzzier, and accompanied by an accordion and a wobble bass. You are welcome.',
    tips: ['Same pads as Jingle Bells, slightly quicker.', 'Paper hats are optional but recommended.'],
  },
];
