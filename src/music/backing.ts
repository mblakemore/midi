/** Original backing tracks. project.backing.id selects one; the transport plays it alongside the pattern at project tempo, moved into the project key. */
import { makePattern, makeTrack, uid } from '../defaults';
import { backingTranspose } from './harmony';
import { describeInstrument } from '../instruments';
import type { BackingPart, BackingTrack, NoteEvent, Project } from '../types';
import { arpeggio, bassLine, beat, comp, progression, tune } from './notation';

const part = (id: string, name: string, instrumentId: string, volume: number, notes: NoteEvent[], more: Partial<BackingPart> = {}): BackingPart => ({ id, name, instrumentId, volume, notes, ...more });
type Info = Omit<BackingTrack, 'parts'>;
const track = (info: Info, build: (bars: number) => BackingPart[]): BackingTrack => ({ ...info, parts: build(info.bars) });

export const BACKING_TRACKS: BackingTrack[] = [
  track({ id: 'dusty-sunday', name: 'Dusty Sunday', genre: 'Lo-Fi', emoji: '📼', color: '#c08457', description: 'Warm keys, lazy drums and a late-morning vibraphone.', bpm: 76, swing: 0.5, key: 9, scale: 'minor', bars: 8 }, (n) => {
    const h = progression('Dm9 | G7 | Cmaj9 | Am9 | Dm9 | E7 | Am9 | Am9', n);
    return [
      part('drums', 'Drums', 'kit:lofi', 0.85, beat(n, { kick: 'X......xx.......|X..x...x..x.....', snare: '....X.......X..g', hatclosed: 'x.o.x.oox.o.x.o.', rim: '.......g........' }, { 7: { snare: '....X.....o.x.oo', kick: 'X......x......x.' } })),
      part('bass', 'Bass', 'synth:finger-bass', 0.8, bassLine(h, 'R-----r-5---..a-|R-------..5-7-a-', n)),
      part('keys', 'Keys', 'synth:electric-piano', 0.65, comp(h, 'x-----x---------|x-------..o---..', n, { lo: 50, hi: 74, strum: 2 }), { reverb: 0.2 }),
      part('vibes', 'Vibes', 'synth:vibraphone', 0.5, tune('.:4 E5:2 D5:2 C5:4 .:4 | .:8 D5:2 B4:2 .:4 | .:4 E5:3 D5:1 E5:4 .:4 | .:16 | .:4 F5:2 E5:2 D5:4 .:4 | .:6 G#4:2 B4:2 D5:6 | C5:6 B4:2 A4:8 | .:16'), { reverb: 0.35, pan: 0.25 }),
    ];
  }),
  track({ id: 'concrete-flowers', name: 'Concrete Flowers', genre: 'Hip-Hop', emoji: '🎤', color: '#f59e0b', description: 'Head-nodding boom bap with piano stabs and strings.', bpm: 88, swing: 0.35, key: 7, scale: 'minor', bars: 8 }, (n) => {
    const h = progression('Gm7 | Ebmaj7 | Cm7 | D7', n);
    return [
      part('drums', 'Drums', 'kit:808', 0.9, beat(n, { kick: 'X......x..x.....|X..x...x..x...o.', snare: '....X..g....X...', hatclosed: 'x.x.x.xox.x.x.x.', hatopen: '................|..............o.' }, { 3: { snare: '....X..g....X.gx' }, 7: { snare: '....X...x.xxX.rX', kick: 'X......x..x.....' } })),
      part('bass', 'Bass', 'synth:sub-bass', 0.85, bassLine(h, 'R---..r-..R-5-..|R-----r-..8-5-a-', n)),
      part('piano', 'Piano', 'synth:grand-piano', 0.6, comp(h, 'x--x--..x---....|x--x--..x-..o---', n, { lo: 53, hi: 76 }), { reverb: 0.15 }),
      part('strings', 'Strings', 'synth:strings', 0.4, tune('D5:16 | Eb5:8 G5:8 | G5:12 F5:4 | F#5:16 | D5:16 | Bb5:8 G5:8 | Eb5:8 F5:4 G5:4 | A5:8 F#5:8'), { reverb: 0.35 }),
    ];
  }),
  track({ id: 'peak-hour', name: 'Peak Hour', genre: 'House', emoji: '🏠', color: '#22d3ee', description: 'Organ stabs over a rolling four-to-the-floor.', bpm: 124, swing: 0.15, key: 9, scale: 'minor', bars: 8 }, (n) => {
    const h = progression('Am7 | Fmaj7 | Dm7 | Em7 | Am7 | Fmaj7 | Dm7 | G7', n);
    return [
      part('drums', 'Drums', 'kit:909', 0.9, beat(n, { kick: 'X...X...X...X...', clap: '....X.......X...', hatopen: '..x...x...x...x.', hatclosed: 'o.go.ogoo.go.ogo', perc1: '..o..o....o..o..' }, { 0: { crash: 'x...............' }, 3: { clap: '....X.......X..x' }, 7: { snare: '........x.x.xxrr', kick: 'X...X...X.......' } })),
      part('bass', 'Bass', 'synth:finger-bass', 0.85, bassLine(h, '..R-..R-..8-..R-|..R-..R-..5-7-a-', n, { lo: 33 })),
      part('organ', 'Organ', 'synth:organ', 0.5, comp(h, '..x--.x-..x--.x-|x..x..x...x--.x.', n, { lo: 57, hi: 78 }), { reverb: 0.2 }),
      part('strings', 'Disco strings', 'synth:strings', 0.35, tune('E5:12 G5:4 | A5:12 G5:4 | F5:12 A5:4 | G5:8 E5:8 | C6:12 B5:4 | A5:12 C6:4 | D6:12 C6:4 | B5:8 D6:8'), { reverb: 0.35, pan: -0.2 }),
      part('shaker', 'Shaker', 'kit:808', 0.45, beat(n, { shaker: 'xooxxooxxooxxoox' }), { pan: 0.3 }),
    ];
  }),
  track({ id: 'warehouse-rain', name: 'Warehouse Rain', genre: 'Techno', emoji: '🏭', color: '#64748b', description: 'Dark, steady and hypnotic. Great for effects.', bpm: 132, swing: 0, key: 5, scale: 'minor', bars: 8 }, (n) => {
    const h = progression('Fm | Fm | Fm | Fm | Db | Db | Eb | Eb', n);
    return [
      part('drums', 'Drums', 'kit:industrial', 0.9, beat(n, { kick: 'X...X...X...X...', hatopen: '..x...x...x...x.', hatclosed: 'gogogogogogogogo', perc1: 'x..o..x..o..x...', clap: '................|....x.......x...' }, { 7: { kick: 'X...X...X.......', snare: 'x.x.x.xxx.xxxxrr' } })),
      part('acid', 'Acid line', 'synth:acid-bass', 0.7, bassLine(h, '.Rr8.Rr5.Rr8.R7r|.Rr8.r8..Rr5.8.7', n, { lo: 29 })),
      part('stab', 'Dub stab', 'synth:super-saw', 0.4, comp(h, '...x..x.........|...x......x..x..', n, { lo: 53, hi: 74 }), { reverb: 0.55 }),
      part('pad', 'Fog', 'synth:glass-pad', 0.35, comp(h, 'x---------------|----------------', n, { lo: 60, hi: 82 }), { reverb: 0.5 }),
    ];
  }),
  track({ id: 'glass-city', name: 'Glass City', genre: 'Trap', emoji: '🔮', color: '#a855f7', description: 'Music box, deep 808 and restless hats.', bpm: 140, swing: 0, key: 1, scale: 'minor', bars: 8 }, (n) => {
    const h = progression('C#m | C#m | A | G# | C#m | C#m | F#m | G#', n);
    return [
      part('drums', 'Drums', 'kit:trap', 0.9, beat(n, { kick: 'X.....x...x.....|X..x......x..x..', snare: '........X.......', clap: '........x.......', hatclosed: 'x.x.x.x.x.x.xxx.|x.x.x.r.x.x.x.tt|x.x.x.x.x.x.x.x.|x.xxx.x.r.x.t.t.', hatopen: '................|......o.........' }, { 7: { snare: '........X...x.rr', hatclosed: 'x.x.x.x.tttt....' } })),
      part('808', '808', 'synth:sub-bass', 0.75, bassLine(h, 'R-----r---R-----|R--r------5--8--', n, { lo: 29 })),
      part('box', 'Music box', 'synth:music-box', 0.55, tune('G#5:6 E5:2 C#5:4 E5:4 | G#5:6 A5:2 G#5:8 | A5:6 E5:2 C#5:4 E5:4 | D#5:6 C5:2 G#4:8 | G#5:6 E5:2 C#5:4 E5:4 | B5:6 A5:2 G#5:8 | A5:4 C#6:4 A5:4 F#5:4 | G#5:12 .:4'), { reverb: 0.4 }),
      part('choir', 'Choir', 'synth:choir', 0.35, comp(h, 'x---------------', n, { lo: 56, hi: 76 }), { reverb: 0.45 }),
    ];
  }),
  track({ id: 'garage-door', name: 'Garage Door Up', genre: 'Rock', emoji: '🤘', color: '#ef4444', description: 'Two guitars, one drummer, no manners.', bpm: 126, swing: 0, key: 4, scale: 'minor', bars: 8 }, (n) => {
    const h = progression('E5 | G5 | D5 | A5 | E5 | G5 | C5 | D5', n);
    return [
      part('drums', 'Drums', 'kit:acoustic', 0.9, beat(n, { kick: 'X.....x.X.......|X.....x.X.x.....', snare: '....X.......X...', hatclosed: 'x.o.x.o.x.o.x.o.' }, { 0: { crash: 'X...............' }, 3: { snare: '....X.......X.xx' }, 4: { crash: 'x...............' }, 7: { '*': '', kick: 'X.....x.X...X...', snare: '....X...xxx.....', tomhigh: '...........xx...', tommid: '.............x..', tomlow: '..............xX' } })),
      part('bass', 'Bass', 'synth:finger-bass', 0.85, bassLine(h, 'R-R-R-R-R-R-R-R-|R-R-R-R-R-R-5-a-', n, { lo: 28 })),
      part('guitar', 'Guitar', 'synth:power-guitar', 0.55, comp(h, 'x-----x-x-x-----|x-----x-x---x-x-', n, { lo: 40, hi: 62 }), { pan: -0.25, reverb: 0.1 }),
      part('organ', 'Organ', 'synth:organ', 0.3, tune('B4:16 | B4:16 | A4:16 | C#5:16 | E5:16 | D5:16 | E5:16 | F#5:8 A5:8'), { pan: 0.3, reverb: 0.2 }),
    ];
  }),
  track({ id: 'greasy-spoon', name: 'Greasy Spoon', genre: 'Funk', emoji: '🍳', color: '#f97316', description: 'Clav, slippery bass and brass that answers back.', bpm: 102, swing: 0.2, key: 4, scale: 'dorian', bars: 8 }, (n) => {
    const h = progression('Em7 | A7 | Em7 | A7 | Em7 | A7 | Cmaj7 | Bm7', n);
    return [
      part('drums', 'Drums', 'kit:acoustic', 0.9, beat(n, { kick: 'X..x..x...x.....|X..x...x..xx....', snare: '....X..g.g..X..g', hatclosed: 'xoxoxo.oxoxoxoxo', hatopen: '......x.........' }, { 0: { crash: 'x...............' }, 7: { snare: '....X..gx.xgx.xX', kick: 'X..x..x.....x...' } })),
      part('bass', 'Bass', 'synth:finger-bass', 0.9, bassLine(h, 'R..r..8.7.5.R...|R.r...8..75.3.a.', n, { lo: 28 })),
      part('clav', 'Clav', 'synth:clavinet', 0.5, comp(h, '..xo..x...xo.x..|..xo.x.x..x..x..', n, { lo: 57, hi: 76 }), { pan: 0.25 }),
      part('brass', 'Brass', 'synth:brass', 0.5, tune('.:16 | .:8 E5+G5:1! .:2 E5+G5:1! .:2 C#5+E5:2 | .:16 | .:6 G5:2 E5:2 G5:2 A5:4 | .:16 | .:8 E5+G5:1! .:2 E5+G5:1! .:2 C#5+E5:2 | E5+G5:6 .:10 | D5+F#5:2 .:2 D5+F#5:2 .:2 A5:8!'), { reverb: 0.2, pan: -0.2 }),
    ];
  }),
  track({ id: 'rocket-fuel', name: 'Rocket Fuel', genre: 'Drum & Bass', emoji: '🚀', color: '#10b981', description: 'Fast breaks over slow, wide chords.', bpm: 172, swing: 0, key: 9, scale: 'minor', bars: 8 }, (n) => {
    const h = progression('Am9 | Am9 | Fmaj9 | Fmaj9 | Dm9 | Dm9 | Em7 | G', n);
    return [
      part('drums', 'Drums', 'kit:909', 0.9, beat(n, { kick: 'X.........X.....|X.x.......X..x..', snare: '....X..g.g..X...|....X..g.g..X..g', hatclosed: 'x.x.x.x.x.x.x.x.', shaker: '.g.g.g.g.g.g.g.g' }, { 0: { crash: 'x...............' }, 7: { snare: '....X..x.xx.xrrX', kick: 'X.........X.....' } })),
      part('bass', 'Reese', 'synth:reese-bass', 0.8, bassLine(h, 'R-----R---r---5-|R---..R-..8-7-5-', n, { lo: 29 })),
      part('pad', 'Pad', 'synth:warm-pad', 0.45, comp(h, 'x---------------|----------------', n, { lo: 55, hi: 79 }), { reverb: 0.4 }),
      part('arp', 'Sparks', 'synth:glockenspiel', 0.3, arpeggio(h, '0 . 2 . 1 3 . 2', 24, n, { lo: 72, hi: 90, vel: 0.5 }), { reverb: 0.35, pan: 0.3 }),
    ];
  }),
  track({ id: 'midnight-cruise', name: 'Midnight Cruise', genre: 'Synthwave', emoji: '🌆', color: '#ec4899', description: 'Gated drums, pulsing bass and city lights.', bpm: 104, swing: 0, key: 2, scale: 'minor', bars: 8 }, (n) => {
    const h = progression('Dm | Bb | F | C | Dm | Bb | Gm | A', n);
    return [
      part('drums', 'Drums', 'kit:synthwave', 0.9, beat(n, { kick: 'X...X...X...X...', snare2: '....X.......X...', hatclosed: 'o.x.o.x.o.x.o.x.' }, { 0: { crash: 'x...............' }, 7: { tomhigh: '........x.x.....', tommid: '............xx..', tomlow: '..............xX' } })),
      part('bass', 'Pulse bass', 'synth:acid-bass', 0.75, bassLine(h, 'R.rrR.rrR.rrR.8.', n, { lo: 31 })),
      part('pad', 'Pad', 'synth:warm-pad', 0.5, comp(h, 'x---------------', n, { lo: 53, hi: 76 }), { reverb: 0.4 }),
      part('arp', 'Arp', 'synth:square-lead', 0.28, arpeggio(h, '0 1 2 3 2 1 2 1', 24, n, { lo: 62, hi: 80 }), { reverb: 0.25, pan: -0.25 }),
      part('lead', 'Brass lead', 'synth:brass', 0.4, tune('A5:12 G5:2 F5:2 | F5:8 D5:8 | C5:6 F5:2 A5:8 | G5:16 | A5:12 C6:2 A5:2 | Bb5:8 F5:8 | G5:6 A5:2 Bb5:8 | A5:8 C#6:8'), { reverb: 0.35 }),
    ];
  }),
  track({ id: 'corner-cafe', name: 'Corner Café', genre: 'Bossa Nova', emoji: '☕', color: '#84cc16', description: 'Nylon guitar, brushed groove, sun on the table.', bpm: 128, swing: 0, key: 5, scale: 'major', bars: 8 }, (n) => {
    const h = progression('Fmaj7 | Fmaj7 | Gm7 | C7 | Am7 | D7 | Gm7 | C7', n);
    return [
      part('drums', 'Drums', 'kit:acoustic', 0.75, beat(n, { kick: 'x..ox..ox..ox..o', rim: 'x..x..x...x..x..', shaker: 'xooxxooxxooxxoox' }, { 7: { rim: 'x..x..x...x.x.xx' } })),
      part('bass', 'Bass', 'synth:finger-bass', 0.8, bassLine(h, 'R-----5-5---..r-|R-----5-5---..a-', n)),
      part('guitar', 'Guitar', 'synth:nylon-guitar', 0.7, comp(h, 'x--x--x---x--x--|..x--x--x--x----', n, { lo: 52, hi: 72, strum: 2 }), { reverb: 0.15, pan: -0.15 }),
      part('flute', 'Flute', 'synth:flute', 0.4, tune('.:16 | .:4 C5:2 E5:2 A5:6 G5:2 | F5:6 D5:2 Bb4:8 | .:16 | .:4 E5:2 G5:2 C6:6 A5:2 | F#5:6 A5:2 D5:8 | .:4 D5:2 F5:2 Bb5:4 A5:4 | G5:12 .:4'), { reverb: 0.35, pan: 0.2 }),
    ];
  }),
  track({ id: 'island-time', name: 'Island Time', genre: 'Reggae', emoji: '🏝️', color: '#facc15', description: 'One drop, organ bubble, nowhere to be.', bpm: 76, swing: 0.3, key: 0, scale: 'major', bars: 8 }, (n) => {
    const h = progression('C | G | Am | F | C | G | F | G', n);
    return [
      part('drums', 'Drums', 'kit:acoustic', 0.85, beat(n, { kick: '........X.......', rim: '........X.......', hatclosed: 'x.o.x.oox.o.x.o.', hatopen: '................|..............o.' }, { 0: { crash: 'x...............' }, 7: { snare: '..........x.xxx.', tomlow: '...............X', kick: '........X.......' } })),
      part('bass', 'Bass', 'synth:sub-bass', 0.95, bassLine(h, 'R---R-3-5---....|..R-R-5-8---5-a-', n, { lo: 28 })),
      part('skank', 'Skank guitar', 'synth:nylon-guitar', 0.55, comp(h, '..x...x...x...x.', n, { lo: 57, hi: 76 }), { pan: 0.25 }),
      part('organ', 'Organ bubble', 'synth:organ', 0.35, comp(h, '.o.o.o.o.o.o.o.o', n, { lo: 52, hi: 70 }), { pan: -0.25 }),
      part('steel', 'Steel drum', 'synth:steel-drum', 0.45, tune('.:16 | .:8 D5:2 E5:2 G5:4 | E5:4 C5:4 .:8 | .:8 A5:2 G5:2 F5:4 | .:16 | .:8 B5:2 A5:2 G5:4 | A5:3 G5:3 F5:2 E5:4 C5:4 | D5:12 .:4'), { reverb: 0.3 }),
    ];
  }),
  track({ id: 'slow-train', name: 'Slow Train Blues', genre: 'Blues', emoji: '🚂', color: '#3b82f6', description: 'Eight-bar shuffle with room for every solo.', bpm: 82, swing: 0.66, key: 9, scale: 'blues', bars: 8 }, (n) => {
    const h = progression('A7 | E7 | D7 | D7 | A7 | E7 | A7 D7 | A7 E7', n);
    return [
      part('drums', 'Drums', 'kit:acoustic', 0.85, beat(n, { kick: 'X......xX.x.....', snare: '....X..g....X..g', ride: 'x.oxx.oxx.oxx.ox' }, { 7: { snare: '....X..xx.xxX.xx', tomlow: '...............X' } })),
      part('bass', 'Walking bass', 'synth:finger-bass', 0.85, bassLine(h, 'R--rR--r5--57--7|R--r3--35--5a--a', n, { lo: 28 })),
      part('piano', 'Piano', 'synth:grand-piano', 0.5, comp(h, '...x..x....x..x.|..x...x....x--..', n, { lo: 55, hi: 74 }), { pan: 0.2, reverb: 0.15 }),
      part('organ', 'Organ', 'synth:organ', 0.28, comp(h, 'x---------------', n, { lo: 57, hi: 74 }), { pan: -0.25, reverb: 0.25 }),
    ];
  }),
  track({ id: 'neon-carnival', name: 'Neon Carnival', genre: 'Reggaeton', emoji: '🎡', color: '#fb7185', description: 'Dembow drums with marimba and big chants of brass.', bpm: 96, swing: 0, key: 11, scale: 'minor', bars: 8 }, (n) => {
    const h = progression('Bm | G | D | A', n);
    return [
      part('drums', 'Drums', 'kit:808', 0.95, beat(n, { kick: 'X...X...X...X...', snare: '...X..x....X..x.', hatclosed: 'x.o.x.o.x.o.x.o.', perc1: '..o..o..o..o.o..' }, { 3: { snare: '...X..x....X..xx' }, 7: { snare: '...X..x.x.x.xxrr', kick: 'X...X...X.......' } })),
      part('bass', 'Bass', 'synth:sub-bass', 0.75, bassLine(h, 'R--r--R-R--r..5-', n, { lo: 31 })),
      part('marimba', 'Marimba', 'synth:marimba', 0.6, comp(h, 'x..x..x.x..x..x.|x..x..x.x.x.x.x.', n, { lo: 59, hi: 80 }), { reverb: 0.15 }),
      part('brass', 'Brass', 'synth:brass', 0.4, tune('.:16 | .:12 B4:2 D5:2 | F#5:6 E5:2 D5:4 .:4 | .:8 C#5:2 E5:2 A5:4 | .:16 | .:12 D5:2 G5:2 | F#5:3 A5:3 F#5:2 D5:4 .:4 | E5:3 E5:3 E5:2 C#5:8'), { reverb: 0.25 }),
    ];
  }),
  track({ id: 'eight-bit-picnic', name: '8-Bit Picnic', genre: 'Chiptune', emoji: '👾', color: '#4ade80', description: 'Bouncy square waves and a very small drummer.', bpm: 138, swing: 0, key: 0, scale: 'major', bars: 8 }, (n) => {
    const h = progression('C | Am | F | G | C | Am | F G | C', n);
    return [
      part('drums', 'Drums', 'kit:chip', 0.85, beat(n, { kick: 'X...x.x.X...x...', snare: '....X.......X...', hatclosed: 'o.x.o.x.o.x.o.x.' }, { 7: { snare: '....X...x.x.rrrr', kick: 'X...x...X.......' } })),
      part('bass', 'Bass', 'synth:square-lead', 0.45, bassLine(h, 'R.8.R.8.R.8.R.8.|R.8.R.8.5.8.a...', n, { lo: 36 })),
      part('arp', 'Arp', 'synth:square-lead', 0.25, arpeggio(h, '0 1 2 1', 24, n, { lo: 64, hi: 80, vel: 0.5 }), { pan: 0.3 }),
      part('bells', 'Bells', 'synth:glockenspiel', 0.45, tune('E5:4 G5:4 C6:4 G5:4 | A5:4 E5:4 C5:8 | F5:4 A5:4 C6:4 A5:4 | B5:4 G5:4 D5:8 | E5:4 G5:4 C6:4 E6:4 | D6:2 C6:2 A5:4 E5:8 | F5:4 A5:4 B5:4 D6:4 | C6:12 .:4'), { reverb: 0.25 }),
    ];
  }),
  track({ id: 'slow-clouds', name: 'Slow Clouds', genre: 'Ambient', emoji: '☁️', color: '#93c5fd', description: 'Almost nothing happens, beautifully. Any pad sounds right.', bpm: 70, swing: 0, key: 2, scale: 'major', bars: 8 }, (n) => {
    const h = progression('Dadd9 | Dadd9 | Gmaj7 | Gmaj7 | Bm7 | Bm7 | Gmaj7 | A', n);
    return [
      part('pad', 'Pad', 'synth:warm-pad', 0.6, comp(h, 'x---------------|----------------', n, { lo: 50, hi: 74 }), { reverb: 0.5 }),
      part('glass', 'Glass', 'synth:kalimba', 0.45, arpeggio(h, '0 . 2 . 3 . 1 . 4 . . . 2 . . .', 24, n, { lo: 66, hi: 85, vel: 0.5 }), { reverb: 0.5, pan: 0.25 }),
      part('bass', 'Deep', 'synth:sub-bass', 0.6, bassLine(h, 'R---------------|----------..5---', n, { lo: 31 })),
      part('pulse', 'Pulse', 'kit:lofi', 0.45, beat(n, { shaker: '..g...g...g...g.', kick: 'o...............', rim: '................|............g...' }, { 7: { rim: '........g...g.g.' } }), { reverb: 0.3 }),
    ];
  }),
];
export const getBacking = (id: string | null): BackingTrack | undefined => BACKING_TRACKS.find((b) => b.id === id);

/** Copy a backing track into the project as editable tracks and a pattern, in the key you hear it in. Mutates the draft. Stops the original so it does not play twice. */
export function importBacking(draft: Project, id: string): void {
  const b = getBacking(id);
  if (!b) return;
  const shift = backingTranspose(draft, b), pattern = makePattern(b.name, b.bars, b.color);
  for (const p of b.parts) {
    const meta = describeInstrument(p.instrumentId, draft), melodic = meta.kind === 'melodic';
    const t = makeTrack({
      name: p.name, instrumentId: p.instrumentId, kind: melodic ? 'melodic' : 'drum', emoji: meta.emoji, color: meta.color,
      volume: p.volume, pan: p.pan ?? 0, reverb: p.reverb ?? 0, mute: draft.backing.id === id && draft.backing.mutedParts.includes(p.id),
    });
    draft.tracks.push(t);
    pattern.notes[t.id] = p.notes.map((e) => ({ ...e, id: uid('n'), n: e.n + (melodic ? shift : 0) }));
  }
  draft.patterns.push(pattern);
  if (draft.backing.id === id) { draft.backing.id = null; draft.backing.mutedParts = []; }
}
