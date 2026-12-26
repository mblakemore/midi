/** What makes each genre sound like itself. Notation is explained in notation.ts. Lists run from sparse to busy. */
import type { DrumRows } from './notation';

export type Genre = 'hiphop' | 'house' | 'techno' | 'trap' | 'lofi' | 'rock' | 'funk' | 'dnb' | 'reggaeton' | 'synthwave' | 'chiptune' | 'bossa';

export interface Style {
  /** The part that must always be there. */
  grooves: DrumRows[];
  /** Layers that join as density rises. */
  layers: { from: number; rows: DrumRows }[];
  /** Extra kicks that suit the groove, as steps. */
  pushes: number[];
  /** Hat rolls: chance per eighth at full complexity. */
  rolls: number;
  /** Endings: rows start where the first mark is; everything else stops there. */
  fills: DrumRows[];
  crash: boolean;
  minor: number[][];
  major: number[][];
  chordSize: 3 | 4 | 'power';
  comps: string[];
  /** Chords broken into sixteenths instead of struck. */
  arp?: string[];
  chordRange: [number, number];
  basses: string[];
  /** One-beat rhythm cells for melodies. */
  cells: string[];
  sounds: { bass: string[]; keys: string[]; lead: string[]; sparkle: string[] };
}

const BACKBEAT = '....X.......X...';
const FOUR = 'X...X...X...X...';

export const STYLES: Record<Genre, Style> = {
  hiphop: {
    grooves: [
      { kick: 'X......x..x.....|X..x...x..x.....', snare: BACKBEAT, hatclosed: 'x.x.x.x.x.x.x.x.' },
      { kick: 'X.x.......x.....|X.x....x..x..x..', snare: BACKBEAT, hatclosed: 'x.xox.x.x.xox.x.' },
      { kick: 'X.....x.x.......|X.....x...x.x...', snare: '....X.......X..g', hatclosed: 'x.x.x.x.x.x.x.x.' },
    ],
    layers: [{ from: 0.35, rows: { snare: '.......g.g.....g' } }, { from: 0.5, rows: { hatopen: '..............o.' } }, { from: 0.65, rows: { shaker: '..o...o...o...o.' } }, { from: 0.8, rows: { perc1: '...o......o.....' } }],
    pushes: [3, 7, 9, 13, 14], rolls: 0.12, crash: false,
    fills: [{ snare: '............x.xx', kick: '..............x.' }, { snare: '..........x..xrX' }, { kick: '............x..x', clap: '............x.x.' }],
    minor: [[0, 5, 3, 4], [0, 3, 5, 4], [0, 6, 5, 4]], major: [[0, 5, 3, 4], [1, 4, 0, 5], [0, 2, 3, 3]], chordSize: 4,
    comps: ['x-------x-------', 'x-----x---------', 'x---..x-....x---', 'x-.x--..x-.x--..'], chordRange: [52, 74],
    basses: ['R-----....r-....', 'R---..r-..5-....', 'R--r..R-..8-5-..', 'R-.r..R-.r8-.57-'],
    cells: ['x---', '..x-', 'x.x-', 'x-x.', '.xx-', '....'],
    sounds: { bass: ['synth:finger-bass', 'synth:sub-bass'], keys: ['synth:electric-piano', 'synth:grand-piano', 'synth:vibraphone'], lead: ['synth:sax', 'synth:flute', 'synth:talkbox'], sparkle: ['synth:strings', 'synth:kalimba'] },
  },
  house: {
    grooves: [
      { kick: FOUR, clap: BACKBEAT, hatopen: '..x...x...x...x.' },
      { kick: FOUR, clap: BACKBEAT, hatopen: '..x...x...x...x.', snare: '.......g......g.' },
      { kick: FOUR, clap: '....X.......X..o', hatopen: '..x...x...x..xx.' },
    ],
    layers: [{ from: 0.3, rows: { hatclosed: 'o.go.ogoo.go.ogo' } }, { from: 0.5, rows: { shaker: 'oggooggooggooggo' } }, { from: 0.6, rows: { perc1: '..x..x....x..x..' } }, { from: 0.8, rows: { rim: '...x..x..x..x...' } }],
    pushes: [14, 15, 7], rolls: 0.05, crash: true,
    fills: [{ snare: '........x.x.xxxx', kick: 'X...X...X.......' }, { clap: '............x.xx', kick: '............X...' }, { tomhigh: '............x...', tommid: '.............xx.', tomlow: '...............x' }],
    minor: [[0, 5, 2, 6], [0, 3, 5, 6], [0, 6, 3, 4]], major: [[0, 5, 3, 4], [3, 4, 5, 0], [1, 4, 0, 0]], chordSize: 4,
    comps: ['..x...x...x...x.', 'x..x..x...x..x..', '..x..x....x..x..', 'x..x..x.x..x..x.'], chordRange: [54, 77],
    basses: ['..r...r...r...r.', '..R-..R-..R-..8-', 'R..r..8.R..r..5.', '..R8..R8..R8..75'],
    cells: ['x.x.', '..x-', 'x--x', '..xx', 'x---', '....'],
    sounds: { bass: ['synth:finger-bass', 'synth:sub-bass', 'synth:acid-bass'], keys: ['synth:organ', 'synth:grand-piano', 'synth:electric-piano'], lead: ['synth:vibraphone', 'synth:super-saw', 'synth:flute'], sparkle: ['synth:strings', 'synth:glass-pad'] },
  },
  techno: {
    grooves: [
      { kick: FOUR, hatopen: '..x...x...x...x.' },
      { kick: FOUR, hatclosed: '..x...x...x...x.', rim: '...x......x.....' },
      { kick: 'X...X...X...X..o', hatopen: '..x...x...x...x.', perc2: '......x.......x.' },
    ],
    layers: [{ from: 0.3, rows: { hatclosed: 'gogogogogogogogo' } }, { from: 0.4, rows: { clap: BACKBEAT } }, { from: 0.55, rows: { perc1: 'x..x..x..x..x...' } }, { from: 0.7, rows: { ride: 'x.x.x.x.x.x.x.x.' } }, { from: 0.85, rows: { tomlow: '......o..o....o.' } }],
    pushes: [15, 11], rolls: 0.06, crash: true,
    fills: [{ snare: 'x.x.x.x.xxxxrrrr', kick: 'X...X...........' }, { kick: '............X.X.', perc1: '............xxxx' }, { tomlow: '........x..x..x.', kick: 'X...X...........' }],
    minor: [[0, 0, 5, 6], [0, 0, 0, 5], [0, 6, 0, 3]], major: [[0, 0, 3, 4], [0, 4, 0, 3], [0, 0, 5, 3]], chordSize: 3,
    comps: ['...x............', '...x..x.........', '...x..x...x..x..', '..x..x..x..x..x.'], chordRange: [52, 74],
    basses: ['..r...r...r...r.', '.rr..rr..rr..rr.', '.rrr.rrr.rrr.r8r', '.Rr8.Rr5.Rr8.R7r'],
    cells: ['x.x.', 'x..x', '..x.', 'xxx.', '.x.x', '....'],
    sounds: { bass: ['synth:acid-bass', 'synth:reese-bass'], keys: ['synth:super-saw', 'synth:brass'], lead: ['synth:square-lead', 'synth:theremin', 'synth:glockenspiel'], sparkle: ['synth:glass-pad', 'synth:warm-pad'] },
  },
  trap: {
    grooves: [
      { kick: 'X.....x...x.....|X..x......x..x..', snare: '........X.......', clap: '........x.......', hatclosed: 'x.x.x.x.x.x.x.x.' },
      { kick: 'X.........x..x..|X.....x....x....', clap: '........X.......', hatclosed: 'x.x.x.x.x.x.x.x.' },
      { kick: 'X..x..x.........|X.........x.x...', snare: '........X......g', clap: '........x.......', hatclosed: 'x.xxx.x.x.x.xxx.' },
    ],
    layers: [{ from: 0.4, rows: { hatopen: '......o.........|..............o.' } }, { from: 0.55, rows: { rim: '...o......o...o.' } }, { from: 0.7, rows: { hatclosed: '.o...o...o...o..' } }, { from: 0.85, rows: { perc1: '.....o......o...' } }],
    pushes: [3, 6, 11, 14], rolls: 0.45, crash: false,
    fills: [{ snare: '........X...xxrr', hatclosed: '............t.t.' }, { hatclosed: '............tttt', kick: '............x...' }, { snare: '............x.tt' }],
    minor: [[0, 5, 0, 4], [0, 0, 5, 6], [0, 3, 5, 4]], major: [[0, 5, 3, 4], [0, 0, 3, 5], [5, 3, 0, 4]], chordSize: 3,
    comps: ['x---------------', 'x-------x-------', 'x-----x-----x---', 'x-..x-..x-..x-..'], chordRange: [57, 79],
    basses: ['R---------......', 'R-----r---......', 'R-----r---R--r--', 'R--r--R---8-5-7-'],
    cells: ['x---', 'x.x.', '..x-', 'x--x', '..xx', '....'],
    sounds: { bass: ['synth:sub-bass'], keys: ['synth:music-box', 'synth:tubular-bells', 'synth:grand-piano'], lead: ['synth:flute', 'synth:koto', 'synth:glockenspiel'], sparkle: ['synth:choir', 'synth:strings'] },
  },
  lofi: {
    grooves: [
      { kick: 'X......xx.......|X......x..x.....', snare: BACKBEAT, hatclosed: 'x.o.x.o.x.o.x.o.' },
      { kick: 'X.....x...x.....|X.....x..x......', rim: BACKBEAT, hatclosed: 'x.o.x.oox.o.x.o.' },
      { kick: 'X..x......x.....|X..x......xx....', snare: '....X.......X..g', hatclosed: 'o.x.o.x.o.x.o.x.' },
    ],
    layers: [{ from: 0.4, rows: { snare: '.......g..g.....' } }, { from: 0.55, rows: { shaker: '.g.g.g.g.g.g.g.g' } }, { from: 0.7, rows: { hatopen: '..............o.' } }, { from: 0.85, rows: { perc1: '......o......o..' } }],
    pushes: [7, 9, 15], rolls: 0.05, crash: false,
    fills: [{ snare: '............x..o', kick: '..............x.' }, { rim: '..........o.oo..', kick: '............x...' }, { tomhigh: '............o...', tomlow: '..............x.' }],
    minor: [[0, 3, 6, 2], [3, 6, 0, 0], [0, 5, 3, 4]], major: [[1, 4, 0, 5], [3, 2, 1, 0], [0, 5, 1, 4]], chordSize: 4,
    comps: ['x---------------', 'x-----x---------', 'x---..o---..x---', 'x-..o--.x-..o--.'], chordRange: [50, 73],
    basses: ['R-------..5-....', 'R-----..5---..a-', 'R---..r-5---..a-', 'R--.r-8-5--.r-a-'],
    cells: ['x---', '..x-', 'x-x-', '.x--', '....', '....', 'x.xx'],
    sounds: { bass: ['synth:finger-bass', 'synth:sub-bass'], keys: ['synth:electric-piano', 'synth:nylon-guitar', 'synth:grand-piano'], lead: ['synth:vibraphone', 'synth:kalimba', 'synth:sax', 'synth:flute'], sparkle: ['synth:warm-pad', 'synth:strings'] },
  },
  rock: {
    grooves: [
      { kick: 'X.......X.x.....|X......xX.......', snare: BACKBEAT, hatclosed: 'x.o.x.o.x.o.x.o.' },
      { kick: 'X.x.....x.x.....|X.x....x..x.....', snare: BACKBEAT, hatclosed: 'x.x.x.x.x.x.x.x.' },
      { kick: 'X.....x.X.......|X.....x.X.x...x.', snare: BACKBEAT, ride: 'x.o.x.o.x.o.x.o.' },
    ],
    layers: [{ from: 0.4, rows: { snare: '.......g........' } }, { from: 0.55, rows: { hatopen: '..............x.' } }, { from: 0.7, rows: { cowbell: 'x...x...x...x...' } }, { from: 0.85, rows: { snare: '..g......g.....g' } }],
    pushes: [6, 10, 14, 7], rolls: 0, crash: true,
    fills: [{ snare: '........xxxx....', tomhigh: '............xx..', tomlow: '..............xX' }, { snare: '............xxxx' }, { tomhigh: '........x.x.....', tommid: '...........xx...', tomlow: '.............xxX', kick: '........x...x...' }],
    minor: [[0, 5, 2, 6], [0, 6, 5, 6], [0, 2, 6, 3]], major: [[0, 4, 5, 3], [0, 3, 4, 3], [0, 5, 3, 4]], chordSize: 'power',
    comps: ['x-------x-------', 'x-----x-x-----x-', 'x-x-x-x-x-x-x-x-', 'x-xxx-x-x-xxx-x-'], chordRange: [40, 64],
    basses: ['R-------R-------', 'R-R-R-R-R-R-R-R-', 'R-r-R-r-R-r-5-a-', 'R-rrR-r-8-rrR-a-'],
    cells: ['x-x-', 'x---', 'x-xx', '..x-', 'xxx-', '....'],
    sounds: { bass: ['synth:finger-bass'], keys: ['synth:power-guitar'], lead: ['synth:organ', 'synth:super-saw', 'synth:talkbox'], sparkle: ['synth:organ', 'synth:grand-piano'] },
  },
  funk: {
    grooves: [
      { kick: 'X..x..x...x.....|X..x..x..xx.....', snare: '....X..g.g..X..g', hatclosed: 'xoxoxoxoxoxoxoxo' },
      { kick: 'X.x....x..x..x..|X.x.......x..x..', snare: '....X..g.g..X...', hatclosed: 'x.xox.xox.xox.xo' },
      { kick: 'X..x...x..x.....|X..x...x......x.', snare: '.g..X....g..Xg..', hatclosed: 'xoxoxoxoxoxoxoxo' },
    ],
    layers: [{ from: 0.4, rows: { hatopen: '......x.........|..............x.' } }, { from: 0.55, rows: { perc1: '..x..x....x.x...' } }, { from: 0.7, rows: { cowbell: 'x...x...x...x...' } }, { from: 0.85, rows: { clap: BACKBEAT } }],
    pushes: [3, 6, 9, 14], rolls: 0.04, crash: true,
    fills: [{ snare: '........x.xgx.xx', kick: '........x..x..x.' }, { snare: '............xgxX', hatopen: '..........x.....' }, { tomhigh: '............x.x.', tomlow: '.............x.X' }],
    minor: [[0, 0, 3, 3], [0, 3, 0, 4], [0, 6, 3, 4]], major: [[0, 0, 3, 3], [0, 3, 0, 4], [1, 4, 0, 5]], chordSize: 4,
    comps: ['......x.......x.', '..x...x...x...x.', '...x..x....x..x.', '..xx..x...xx.x..'], chordRange: [55, 76],
    basses: ['R.....r.....5...', 'R..r..8...7.5.r.', 'R..r8..r..7.5.a.', 'R.rr8.r7.8.r5.7a'],
    cells: ['x.xx', '.xx.', 'xx.x', '..x-', 'x...', '....'],
    sounds: { bass: ['synth:finger-bass'], keys: ['synth:clavinet', 'synth:electric-piano', 'synth:organ'], lead: ['synth:brass', 'synth:talkbox', 'synth:sax'], sparkle: ['synth:brass', 'synth:strings'] },
  },
  dnb: {
    grooves: [
      { kick: 'X.........X.....', snare: BACKBEAT, hatclosed: 'x.x.x.x.x.x.x.x.' },
      { kick: 'X.x.......x.....|X.x.......X..x..', snare: '....X..g.g..X...', hatclosed: 'x.x.x.x.x.x.x.x.' },
      { kick: 'X.........X.....|X..x......X.....', snare: '....X..g....X..g', ride: 'x.x.x.x.x.x.x.x.' },
    ],
    layers: [{ from: 0.35, rows: { snare: '.......g.g.....g' } }, { from: 0.5, rows: { hatclosed: '.o.o.o.o.o.o.o.o' } }, { from: 0.65, rows: { shaker: 'oggooggooggooggo' } }, { from: 0.8, rows: { hatopen: '..x.......x.....' } }],
    pushes: [2, 11, 13], rolls: 0.1, crash: true,
    fills: [{ snare: '........x.xxx.xx', kick: '........x....x..' }, { snare: '....X..x.x.xrrrX', kick: 'X...............' }, { tomhigh: '............x...', tomlow: '..............x.', snare: '.............x.x' }],
    minor: [[0, 5, 6, 4], [0, 0, 5, 6], [0, 2, 5, 6]], major: [[0, 4, 5, 3], [5, 3, 0, 4], [0, 2, 3, 4]], chordSize: 4,
    comps: ['x---------------', 'x-----x---------', 'x-----x-----x---', '..x--x..x--x....'], chordRange: [52, 76],
    basses: ['R---------------', 'R-----R---r-....', 'R--R--r-..8-7-5-', 'R-r.8-r.R-.r7-5-'],
    cells: ['x---', 'x-x-', '..x-', 'x--x', 'x.xx', '....'],
    sounds: { bass: ['synth:reese-bass', 'synth:wobble-bass'], keys: ['synth:warm-pad', 'synth:electric-piano', 'synth:strings'], lead: ['synth:super-saw', 'synth:flute', 'synth:vibraphone'], sparkle: ['synth:glass-pad', 'synth:choir'] },
  },
  reggaeton: {
    grooves: [
      { kick: FOUR, snare: '...x..x....x..x.' },
      { kick: FOUR, snare: '...X..x....X..x.', rim: '...o..o....o..o.' },
      { kick: 'X...X...X...X.x.', snare: '...x..x....x..x.', clap: '......o.......o.' },
    ],
    layers: [{ from: 0.3, rows: { hatclosed: 'x.o.x.o.x.o.x.o.' } }, { from: 0.5, rows: { shaker: 'oggooggooggooggo' } }, { from: 0.65, rows: { perc1: '..x..x..x..x.x..' } }, { from: 0.8, rows: { cowbell: 'x..x..x.....x...' } }],
    pushes: [14, 6], rolls: 0.08, crash: true,
    fills: [{ snare: '........x.x.xxxx', kick: 'X...X...........' }, { tomhigh: '..........x.x...', tomlow: '.............x.x' }, { perc1: '............xxxx', kick: '............X...' }],
    minor: [[0, 5, 2, 6], [0, 3, 6, 2], [5, 6, 0, 0]], major: [[0, 4, 5, 3], [5, 3, 0, 4], [0, 5, 3, 4]], chordSize: 3,
    comps: ['x-------x-------', '...x..x....x..x.', 'x..x..x.x..x..x.', 'x..xx.x.x..xx.x.'], chordRange: [55, 77],
    basses: ['R-------R-----5-', 'R--r--R-R--r--5-', 'R--r..8-R--r..5-', 'R-.r.r8-R-.r.r57'],
    cells: ['x.x.', 'x..x', '..x.', '..x-', 'x-x-', '....'],
    sounds: { bass: ['synth:sub-bass'], keys: ['synth:marimba', 'synth:nylon-guitar', 'synth:steel-drum'], lead: ['synth:flute', 'synth:super-saw', 'synth:whistle'], sparkle: ['synth:pizzicato', 'synth:brass'] },
  },
  synthwave: {
    grooves: [
      { kick: FOUR, snare2: BACKBEAT, hatclosed: '..x...x...x...x.' },
      { kick: 'X.......X.......|X.......X.x.....', snare2: BACKBEAT, hatclosed: 'x.o.x.o.x.o.x.o.' },
      { kick: FOUR, snare2: '....X.......X...', hatopen: '..x...x...x...x.' },
    ],
    layers: [{ from: 0.4, rows: { hatclosed: 'o.o.o.o.o.o.o.o.' } }, { from: 0.55, rows: { clap: BACKBEAT } }, { from: 0.7, rows: { hatclosed: '.g.g.g.g.g.g.g.g' } }, { from: 0.85, rows: { perc1: '..........x..x..' } }],
    pushes: [10, 14, 7], rolls: 0, crash: true,
    fills: [{ tomhigh: '........x.x.....', tommid: '............xx..', tomlow: '..............xX', kick: 'X...X...........' }, { snare2: '............xxxX' }, { tomhigh: '..........xx....', tommid: '............x...', tomlow: '.............x.x' }],
    minor: [[0, 5, 2, 6], [0, 5, 6, 4], [5, 6, 0, 0]], major: [[0, 4, 5, 3], [3, 4, 5, 5], [0, 5, 3, 4]], chordSize: 3,
    comps: ['x---------------', 'x---------------', 'x-------x-------', 'x-----x-----x---'], chordRange: [52, 76],
    basses: ['R.r.R.r.R.r.R.r.', 'R.rrR.rrR.rrR.rr', 'R.8.R.8.R.8.R.8.', 'RrrrRrrr8rrrRr5r'],
    cells: ['x---', 'x-x-', 'x--x', '..x-', 'x.x.', '....'],
    sounds: { bass: ['synth:acid-bass', 'synth:reese-bass'], keys: ['synth:warm-pad', 'synth:strings'], lead: ['synth:super-saw', 'synth:brass', 'synth:square-lead'], sparkle: ['synth:glass-pad', 'synth:glockenspiel'] },
  },
  chiptune: {
    grooves: [
      { kick: 'X...x.x.X...x...', snare: BACKBEAT, hatclosed: '..x...x...x...x.' },
      { kick: 'X..x..x.X..x....', snare: BACKBEAT, hatclosed: 'x.x.x.x.x.x.x.x.' },
      { kick: FOUR, snare: '....X.......X.x.', hatclosed: '..x...x...x...x.' },
    ],
    layers: [{ from: 0.4, rows: { hatclosed: 'o.o.o.o.o.o.o.o.' } }, { from: 0.55, rows: { hatopen: '..............x.' } }, { from: 0.7, rows: { hatclosed: '.g.g.g.g.g.g.g.g' } }, { from: 0.85, rows: { perc1: '...x..x....x..x.' } }],
    pushes: [6, 10, 14], rolls: 0.15, crash: true,
    fills: [{ snare: '........x.x.rrrr' }, { snare: '............rrrr', kick: '............x.x.' }, { tomhigh: '........xx......', tommid: '..........xx....', tomlow: '............xxxx' }],
    minor: [[0, 5, 6, 0], [0, 6, 5, 4], [0, 3, 6, 2]], major: [[0, 4, 5, 3], [0, 3, 4, 0], [0, 5, 3, 4]], chordSize: 3,
    comps: ['x-x-x-x-x-x-x-x-', 'x-x-x-x-x-x-x-x-'], arp: ['0 1 2 1', '0 1 2 3', '0 2 1 3', '3 2 1 0 1 2'], chordRange: [60, 78],
    basses: ['R.R.8.R.R.R.8.R.', 'R.8.R.8.R.8.R.8.', 'R.R85.R8R.R85.8a', 'R8R8R8R85858R8a.'],
    cells: ['x.x.', 'xxx.', 'x-xx', 'xxxx', 'x---', '..xx'],
    sounds: { bass: ['synth:square-lead', 'synth:acid-bass'], keys: ['synth:square-lead'], lead: ['synth:square-lead', 'synth:super-saw'], sparkle: ['synth:glockenspiel', 'synth:music-box'] },
  },
  bossa: {
    grooves: [
      { kick: 'X..xX..xX..xX..x', rim: 'x..x..x...x..x..', shaker: 'xooxxooxxooxxoox' },
      { kick: 'X..xX..xX..xX..x', rim: '..x..x....x..x..|x..x..x.........', shaker: 'x.o.x.o.x.o.x.o.' },
      { kick: 'X......xX......x', rim: 'x..x..x...x..x..', hatclosed: 'x.o.x.o.x.o.x.o.' },
    ],
    layers: [{ from: 0.45, rows: { hatclosed: 'o.o.o.o.o.o.o.o.' } }, { from: 0.6, rows: { perc1: '......o.......oo' } }, { from: 0.75, rows: { ride: 'x...x.x.x...x.x.' } }, { from: 0.9, rows: { perc2: '...o......o.....' } }],
    pushes: [], rolls: 0, crash: false,
    fills: [{ rim: '..........x.x.xx', kick: '........X..xX...' }, { snare: '............o.oo' }, { tomhigh: '............o.o.', tomlow: '.............o.x' }],
    minor: [[0, 0, 3, 4], [0, 5, 3, 4], [1, 4, 0, 0]], major: [[0, 5, 1, 4], [1, 4, 0, 0], [0, 1, 1, 4]], chordSize: 4,
    comps: ['x-----x-----x---', 'x--x--x---x-----', 'x--x--x---x--x--', 'x-.x-.x-x.x-.x-.'], chordRange: [52, 73],
    basses: ['R-----5-R-----5-', 'R--r5---5--5R---', 'R--55--58--55--r', 'R--55--a8--55-3a'],
    cells: ['..x-', 'x-x-', '.x-x', 'x---', '-x--', '....'],
    sounds: { bass: ['synth:finger-bass'], keys: ['synth:nylon-guitar', 'synth:electric-piano'], lead: ['synth:flute', 'synth:sax', 'synth:vibraphone'], sparkle: ['synth:strings', 'synth:marimba'] },
  },
};
