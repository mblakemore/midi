/** Drum lessons. Pads match the default drum bank, so skills carry straight over to the Play screen. */
import { bassPart, chart, chordPart, drumLesson, drumPart, kitPads, type LearnLesson } from '../dsl';

const K909 = 'kit:909', K808 = 'kit:808', ROCK = 'kit:acoustic', TRAP = 'kit:trap', LOFI = 'kit:lofi', NEON = 'kit:synthwave';

const popChords = (bars: number) => chart(Array.from({ length: bars }, (_, i) => ['C', 'Am', 'F', 'G'][i % 4]).join('|'));

/** Drums are loud by nature, so the band behind a drum lesson plays up. */
const louderBand = (lessons: LearnLesson[]): LearnLesson[] => lessons.map((l) => ({
  ...l, backingParts: l.backingParts?.map((p) => (p.instrumentId.startsWith('kit:') ? p : { ...p, volume: p.volume * 1.7 })),
}));

export const FIRST_BEATS: LearnLesson[] = louderBand([
  {
    id: 'first-boom', title: 'Your First Boom', subtitle: 'One pad. One finger. Instant music.', emoji: '🦶', color: '#ff4d6d', course: 'first-beats', level: 1, bpm: 96, bars: 4,
    pads: kitPads(K909, ['K']),
    notes: drumLesson([{ grid: { K: 'x.......x.......' } }, { grid: { K: 'x...x...x...x...' }, repeat: 3 }]),
    backingParts: [
      drumPart(K909, 4, { H: '..x...x...x...x.', C: '....o.......o...' }, { volume: 0.45 }),
      bassPart(popChords(4), 'synth:finger-bass', 'offbeat'),
      chordPart(popChords(4), 'synth:electric-piano', 'hold', { volume: 0.5 }),
    ],
    intro: 'Tap the glowing pad each time a note lands. The band is waiting for you.',
    tips: ['Any finger works. Most people like the index finger.', 'Nod your head. Your finger will follow.'],
  },
  {
    id: 'boom-clap', title: 'Boom, Clap', subtitle: 'Two pads make a beat', emoji: '👏', color: '#ff9f1c', course: 'first-beats', level: 1, bpm: 92, bars: 4,
    pads: kitPads(K808, ['K', 'C']),
    notes: drumLesson([{ grid: { K: 'x.......x.......', C: '....x.......x...' }, repeat: 4 }], { hints: { K: 'L', C: 'R' } }),
    backingParts: [
      drumPart(K808, 4, { H: 'x.o.x.o.x.o.x.o.' }, { volume: 0.4 }),
      bassPart(popChords(4), 'synth:finger-bass', 'groove'),
      chordPart(popChords(4), 'synth:organ', 'offbeat', { volume: 0.35 }),
    ],
    intro: 'Left hand booms, right hand claps. Take turns: boom, clap, boom, clap.',
    tips: ['Say it out loud: boom, clap, boom, clap.', 'Use one finger from each hand.'],
  },
  {
    id: 'hat-tick', title: 'Tick Tick Tick', subtitle: 'Keep time with the hat', emoji: '🎩', color: '#22d3ee', course: 'first-beats', level: 1, bpm: 84, bars: 4,
    pads: kitPads(K909, ['H', 'O']),
    notes: drumLesson([{ grid: { H: 'x...x...x...x...' } }, { grid: { H: 'x.x.x.x.x.x.x...', O: '..............x.' }, repeat: 3 }]),
    backingParts: [
      drumPart(K909, 4, { K: 'x.......x.x.....', S: '....x.......x...' }, { volume: 0.6 }),
      bassPart(popChords(4), 'synth:sub-bass', 'long', { volume: 0.5 }),
      chordPart(popChords(4), 'synth:kalimba', 'arp', { volume: 0.4 }),
    ],
    intro: 'The hat is the clock of the band. Start slow, then go twice as fast.',
    tips: ['Keep your wrist loose and let the finger bounce.', 'The open hat at the end goes tsss.'],
  },
  {
    id: 'first-groove', title: 'The Real Deal', subtitle: 'Kick, snare and hat together', emoji: '🥁', color: '#ffe14d', course: 'first-beats', level: 2, bpm: 80, bars: 4,
    pads: kitPads(ROCK, ['K', 'S', 'H']),
    notes: drumLesson([{ grid: { K: 'x.......x.......', S: '....x.......x...', H: '..x...x...x...x.' }, repeat: 4 }], { hints: { K: 'L', S: 'R', H: 'R' } }),
    backingParts: [bassPart(popChords(4), 'synth:finger-bass', 'eighths', { volume: 0.55 }), chordPart(popChords(4), 'synth:nylon-guitar', 'arp', { volume: 0.45 })],
    intro: 'Boom, tick, clack, tick. One hit at a time, and it already sounds like a drummer.',
    tips: ['Left hand stays on the kick.', 'The right hand hops between snare and hat: they are next door.'],
  },
  {
    id: 'first-fill', title: 'Big Finish', subtitle: 'Roll down the toms, hit the crash', emoji: '🌊', color: '#9b5cff', course: 'first-beats', level: 2, bpm: 88, bars: 4,
    pads: kitPads(ROCK, ['K', 'S', 'TL', 'TM', 'TH', 'CR']),
    notes: drumLesson([
      { grid: { K: 'x.......x.......', S: '....x.......x...' }, repeat: 2 },
      { grid: { TH: 'x.x.............', TM: '....x.x.........', TL: '........x.x.....', S: '............x.x.' } },
      { grid: { CR: 'x...............', K: '........x.......' } },
    ]),
    backingParts: [
      drumPart(ROCK, 3, { H: 'x.x.x.x.x.x.x.x.' }, { volume: 0.4 }),
      bassPart(chart('C | F | G | C'), 'synth:finger-bass', 'eighths', { volume: 0.55 }),
      chordPart(chart('C | F | G | C'), 'synth:power-guitar', 'hold', { volume: 0.35 }),
    ],
    intro: 'Two bars of beat, one bar of tom-tom thunder, then smash the crash.',
    tips: ['High, middle, low, snare: two taps each.', 'Hands take turns: left, right, left, right.'],
  },
]);

export const GROOVES: LearnLesson[] = louderBand([
  {
    id: 'groove-rock', title: 'Garage Rock', subtitle: 'The beat behind a thousand bands', emoji: '🤘', color: '#ff4d6d', course: 'grooves', level: 3, bpm: 92, bars: 8,
    pads: kitPads(ROCK, ['K', 'S', 'H', 'CR']),
    notes: drumLesson([
      { grid: { K: 'x.......x.x.....', S: '....x.......x...', H: '..x.x.x.x.x.x.x.', CR: 'x...............' } },
      { grid: { K: 'x.......x.x.....', S: '....x.......x...', H: 'x.x.x.x.x.x.x.x.' }, repeat: 6 },
      { grid: { K: 'x.......x.......', S: '....x.......x.x.', H: 'x.x.x.x.x.......' } },
    ], { hints: { K: 'L', S: 'L', H: 'R' } }),
    backingParts: [
      bassPart(chart('A | A | D | D | A | A | E | A'), 'synth:finger-bass', 'eighths'),
      chordPart(chart('A | A | D | D | A | A | E | A'), 'synth:power-guitar', 'pulse', { volume: 0.32 }),
    ],
    intro: 'Steady hats in the right hand. Kick and snare in the left.',
    tips: ['When two pads land together, think of it as one big tap.', 'Practice mode lets you learn it one hit at a time.'],
  },
  {
    id: 'groove-house', title: 'Warehouse House', subtitle: 'Four on the floor, hats on the off', emoji: '🏠', color: '#22d3ee', course: 'grooves', level: 2, bpm: 118, bars: 8,
    pads: kitPads(K909, ['K', 'C', 'O']),
    notes: drumLesson([
      { grid: { K: 'x...x...x...x...' }, repeat: 2 },
      { grid: { K: 'x...x...x...x...', O: '..x...x...x...x.' }, repeat: 2 },
      { grid: { K: 'x...x...x...x...', O: '..x...x...x...x.', C: '....x.......x...' }, repeat: 4 },
    ]),
    backingParts: [
      drumPart(K909, 8, { SH: 'o.oxo.oxo.oxo.ox' }, { volume: 0.35 }),
      bassPart(chart('Am | Am | F | G | Am | Am | F | G'), 'synth:reese-bass', 'offbeat', { volume: 0.5 }),
      chordPart(chart('Am | Am | F | G | Am | Am | F | G'), 'synth:organ', 'stabs', { volume: 0.4, reverb: 0.35 }),
    ],
    intro: 'It builds up like a real club track: kick, then hats, then claps.',
    tips: ['The kick never stops. Let it become automatic.', 'The open hat lives exactly between the kicks.'],
  },
  {
    id: 'groove-hiphop', title: 'Boom Bap Block', subtitle: 'Lazy, dusty and a little bit late', emoji: '📼', color: '#ff9f1c', course: 'grooves', level: 3, bpm: 84, bars: 8,
    pads: kitPads(LOFI, ['K', 'S', 'H']),
    notes: drumLesson([{ grid: { K: 'x......x..x.....', S: '....x.......x...', H: 'x.x.x.x.x.x.x.x.' }, repeat: 8 }], { swing: 0.6, hints: { K: 'L', S: 'L', H: 'R' } }),
    backingParts: [
      bassPart(chart('Dm7 | G7 | Cmaj7 | Am7 | Dm7 | G7 | Cmaj7 | Am7'), 'synth:sub-bass', 'groove', { volume: 0.6 }),
      chordPart(chart('Dm7 | G7 | Cmaj7 | Am7 | Dm7 | G7 | Cmaj7 | Am7'), 'synth:electric-piano', 'hold', { volume: 0.5 }),
    ],
    intro: 'That second kick sneaks in just before beat three. Lean back into it.',
    tips: ['Swing means the in-between hits arrive slightly late.', 'Slow it to 70 percent until the sneaky kick feels easy.'],
  },
  {
    id: 'groove-funk', title: 'Funk Kitchen', subtitle: 'Sixteenths with sauce', emoji: '🕺', color: '#3ddc97', course: 'grooves', level: 4, bpm: 88, bars: 8,
    pads: kitPads(ROCK, ['K', 'S', 'H', 'O']),
    notes: drumLesson([{ grid: { K: 'x..x......x..x..', S: '....x..x....x...', H: 'x.x.x.x.x.x.x...', O: '..............x.' }, repeat: 8 }]),
    backingParts: [
      bassPart(chart('Em7 | Em7 | A7 | A7 | Em7 | Em7 | A7 | A7'), 'synth:finger-bass', 'groove', { volume: 0.7 }),
      chordPart(chart('Em7 | Em7 | A7 | A7 | Em7 | Em7 | A7 | A7'), 'synth:clavinet', 'offbeat', { volume: 0.4 }),
    ],
    intro: 'The gaps are as funky as the hits. Stay light and precise.',
    tips: ['Loop one bar and learn it slowly first.', 'The extra snare is a whisper before beat three.'],
  },
  {
    id: 'groove-trap', title: 'Trap Lab', subtitle: 'Half-time weight, hats that roll', emoji: '🔥', color: '#9b5cff', course: 'grooves', level: 4, bpm: 70, bars: 8,
    pads: kitPads(TRAP, ['K', 'C', 'H', 'O']),
    notes: drumLesson([
      { grid: { K: 'x.....x.........', C: '........x.......', H: 'x.x.x.x.x.x.x.x.' } },
      { grid: { K: 'x..x......x.....', C: '........x.......', H: 'x.x.x.x.x.x.xxxx' } },
      { grid: { K: 'x.....x.........', C: '........x.......', H: 'x.x.x.x.x.x.x...', O: '..............x.' } },
      { grid: { K: 'x..x......x.....', C: '........x.......', H: 'x.x.xxxxx.x.xxxx' } },
      { grid: { K: 'x.....x.........', C: '........x.......', H: 'x.x.x.x.x.x.x.x.' } },
      { grid: { K: 'x..x......x.....', C: '........x.......', H: 'x.x.x.x.x.x.xxxx' } },
      { grid: { K: 'x.....x.........', C: '........x.......', H: 'x.x.x.x.x.x.x...', O: '..............x.' } },
      { grid: { K: 'x..x......x.....', C: '........x.......', H: 'x.x.xxxxx.x.xxxx' } },
    ]),
    backingParts: [
      bassPart(chart('Am | Am | F | E | Am | Am | F | E'), 'synth:sub-bass', 'long', { volume: 0.65 }),
      chordPart(chart('Am | Am | F | E | Am | Am | F | E'), 'synth:music-box', 'arp', { volume: 0.4, reverb: 0.45 }),
    ],
    intro: 'One huge clap per bar, and hats that suddenly double their speed.',
    tips: ['Use two fingers on the hat pad for the fast rolls.', 'Relax. Tense hands are slow hands.'],
  },
  {
    id: 'groove-bossa', title: 'Beach Bossa', subtitle: 'A breezy two-bar pattern', emoji: '🏖️', color: '#ff5cc8', course: 'grooves', level: 4, bpm: 116, bars: 8,
    pads: kitPads(ROCK, ['K', 'R']),
    notes: drumLesson([{ grid: { K: 'x.....x.x.....x. x.....x.x.....x.', R: 'x.....x.....x... ....x.....x.....' }, repeat: 4 }], { hints: { K: 'L', R: 'R' } }),
    backingParts: [
      drumPart(ROCK, 8, { SH: 'x.o.x.o.x.o.x.o.' }, { volume: 0.4 }),
      bassPart(chart('Dm7 | Dm7 | G7 | G7 | Cmaj7 | Cmaj7 | Am7 | Am7'), 'synth:finger-bass', 'oompah', { volume: 0.55 }),
      chordPart(chart('Dm7 | Dm7 | G7 | G7 | Cmaj7 | Cmaj7 | Am7 | Am7'), 'synth:nylon-guitar', 'offbeat', { volume: 0.5 }),
    ],
    intro: 'The kick is a heartbeat. The rim floats over the top and lands in surprising places.',
    tips: ['Learn each hand alone, then put them together.', 'The rim pattern takes two bars to come around.'],
  },
]);

const metroBass = (bars: number, volume = 0.5) => bassPart(chart(Array.from({ length: bars }, (_, i) => ['Am', 'Am', 'F', 'G'][i % 4]).join('|')), 'synth:acid-bass', 'eighths', { volume });

/** Two hands on two pads, written as a sticking: R plays the hat pad, L the snare pad. */
const sticking = (hands: string) => ({ S: [...hands].map((c) => (c === 'L' ? 'x' : '.')).join(''), H: [...hands].map((c) => (c === 'R' ? 'x' : '.')).join('') });

export const SKILLS: LearnLesson[] = louderBand([
  {
    id: 'skill-singles', title: 'Left Right Left Right', subtitle: 'Smooth alternating hands', emoji: '👣', color: '#3ddc97', course: 'skills', level: 2, bpm: 80, bars: 6,
    pads: kitPads(NEON, ['S', 'H']),
    notes: drumLesson([
      { grid: sticking('R...L...R...L...'), repeat: 2 }, { grid: sticking('R.L.R.L.R.L.R.L.'), repeat: 2 }, { grid: sticking('RLRLRLRLR.L.R...'), repeat: 2 },
    ], { hints: { S: 'L', H: 'R' } }),
    backingParts: [drumPart(NEON, 6, { K: 'x...x...x...x...' }, { volume: 0.6 }), metroBass(6)],
    intro: 'The most useful trick in drumming: never use the same hand twice.',
    tips: ['Make both hands equally loud.', 'The speed doubles twice. Stay relaxed.'],
  },
  {
    id: 'skill-doubles', title: 'Double Trouble', subtitle: 'Two taps per hand', emoji: '✌️', color: '#4d8dff', course: 'skills', level: 3, bpm: 76, bars: 6,
    pads: kitPads(NEON, ['S', 'H']),
    notes: drumLesson([
      { grid: sticking('R.R.L.L.R.R.L.L.'), repeat: 3 }, { grid: sticking('RRLLRRLLRRLLR...'), repeat: 3 },
    ], { hints: { S: 'L', H: 'R' } }),
    backingParts: [drumPart(NEON, 6, { K: 'x...x...x...x...' }, { volume: 0.6 }), metroBass(6)],
    intro: 'Right right, left left. Let the second tap bounce out of the first.',
    tips: ['Think of dribbling a tiny ball.', 'Keep the second tap as strong as the first.'],
  },
  {
    id: 'skill-paradiddle', title: 'Paradiddle Riddle', subtitle: 'Right left right right, left right left left', emoji: '🌀', color: '#ff9f1c', course: 'skills', level: 4, bpm: 72, bars: 6,
    pads: kitPads(NEON, ['S', 'H']),
    notes: drumLesson([
      { grid: sticking('R.L.R.R.L.R.L.L.'), repeat: 3 }, { grid: sticking('RLRRLRLLRLRRLRLL'), repeat: 3 },
    ], { hints: { S: 'L', H: 'R' } }),
    backingParts: [drumPart(NEON, 6, { K: 'x...x...x...x...' }, { volume: 0.6 }), metroBass(6)],
    intro: 'Say it while you play: pa-ra-did-dle, pa-ra-did-dle.',
    tips: ['Each group starts with the other hand.', 'Slow and even beats fast and lumpy.'],
  },
  {
    id: 'skill-toms', title: 'Tom Roller Coaster', subtitle: 'Travel across the pads', emoji: '🎢', color: '#a3e635', course: 'skills', level: 3, bpm: 84, bars: 6,
    pads: kitPads(ROCK, ['K', 'S', 'TL', 'TM', 'TH', 'CR']),
    notes: drumLesson([
      { grid: { S: 'x.x.............', TL: '....x.x.........', TM: '........x.x.....', TH: '............x.x.' }, repeat: 2 },
      { grid: { TH: 'x.x.............', TM: '....x.x.........', TL: '........x.x.....', S: '............x.x.' }, repeat: 2 },
      { grid: { S: 'xxxx............', TH: '....xxxx........', TM: '........xxxx....', TL: '............xxxx' } },
      { grid: { CR: 'x...............', K: 'x...............' } },
    ]),
    backingParts: [drumPart(ROCK, 5, { K: 'x...x...x...x...' }, { volume: 0.55 }), bassPart(chart('E | E | A | A | B | E'), 'synth:finger-bass', 'eighths', { volume: 0.55 })],
    intro: 'Climb up the toms, slide back down, then one last fast drop.',
    tips: ['Move your hand to the next pad while the other one taps.', 'Finish with crash and kick together.'],
  },
  {
    id: 'skill-together', title: 'Two Hands, Two Jobs', subtitle: 'One hand steady, one hand free', emoji: '🧠', color: '#c084fc', course: 'skills', level: 4, bpm: 78, bars: 8,
    pads: kitPads(NEON, ['K', 'H']),
    notes: drumLesson([
      { grid: { H: 'x.x.x.x.x.x.x.x.', K: 'x.......x.......' }, repeat: 2 }, { grid: { H: 'x.x.x.x.x.x.x.x.', K: 'x.....x.....x...' }, repeat: 2 },
      { grid: { H: 'x.x.x.x.x.x.x.x.', K: 'x..x..x...x.....' }, repeat: 2 }, { grid: { H: 'x.x.x.x.x.x.x.x.', K: 'x..x..x..x..x...' }, repeat: 2 },
    ], { hints: { K: 'L', H: 'R' } }),
    backingParts: [drumPart(NEON, 8, { C: '....x.......x...' }, { volume: 0.5 }), metroBass(8, 0.42)],
    intro: 'The right hand never changes. The left hand gets stranger every two bars.',
    tips: ['Get the steady hand boring first, then add the other.', 'Loop two bars at a time.'],
  },
]);
