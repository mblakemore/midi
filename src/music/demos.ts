/** Ready-made projects shown in the project browser. All original. */
import { createProject, DEFAULT_PALETTE, makePattern, makeTrack, uid } from '../defaults';
import { getMeta } from '../sounds/catalog';
import type { MasterSettings, NoteEvent, Project, ScaleId, Track } from '../types';
import { arpeggio, bassLine, beat, comp, hits, progression, tune, type DrumRows } from './notation';
import { retunePads } from './pads';

export interface Demo { id: string; name: string; emoji: string; description: string; color: string; build: () => Project }

type Mix = Partial<Pick<Track, 'volume' | 'pan' | 'reverb' | 'delay'>>;
interface Sketch {
  bpm: number; swing: number; key: number; scale: ScaleId; kit: string; padLead: string; master?: Partial<MasterSettings>;
  /** Track key to name, instrument and mix. 'fx' is the pads lane. */
  tracks: Record<string, [name: string, instrumentId: string, mix?: Mix]>;
  /** Section name to notes by track key; every section is four bars. */
  sections: Record<string, Record<string, NoteEvent[]>>;
  song: [section: string, repeats: number][];
}
const BARS = 4;

function demo(id: string, name: string, emoji: string, color: string, description: string, sketch: () => Sketch): Demo {
  return {
    id, name, emoji, color, description,
    build() {
      const s = sketch(), p = createProject(name), ids: Record<string, string> = {};
      p.emoji = emoji;
      Object.assign(p, { bpm: s.bpm, swing: s.swing, key: s.key, scale: s.scale });
      Object.assign(p.master, s.master);
      p.tracks = Object.entries(s.tracks).map(([key, [trackName, instrumentId, mix]]) => {
        const meta = getMeta(instrumentId), kind = key === 'fx' ? 'pads' : meta?.kind === 'drumkit' ? 'drum' : 'melodic';
        const t = makeTrack({ name: trackName, instrumentId, kind, emoji: meta?.emoji ?? '🎵', color: meta?.color ?? color, ...mix });
        ids[key] = t.id;
        return t;
      });
      if (!s.tracks.fx) p.tracks.push(makeTrack({ name: 'Pad Jam', kind: 'pads', instrumentId: s.kit, emoji: '🎛️', color: '#9b5cff' }));
      const byName = new Map(Object.entries(s.sections).map(([section, parts], i) => {
        const pattern = makePattern(section, BARS, DEFAULT_PALETTE[i % DEFAULT_PALETTE.length]);
        // Sections share written parts, so every note gets its own id.
        for (const [key, notes] of Object.entries(parts)) pattern.notes[ids[key]] = notes.map((e) => ({ ...e, id: uid('n') }));
        return [section, pattern] as const;
      }));
      p.patterns = [...byName.values()];
      p.song = s.song.flatMap(([section, repeats]) => { const pattern = byName.get(section); return pattern ? [{ id: uid('slot'), patternId: pattern.id, repeats }] : []; });
      retunePads(p, s.kit, s.padLead);
      return p;
    },
  };
}
const drums = (rows: DrumRows, fill: DrumRows = {}, first: DrumRows = {}) => beat(BARS, rows, { 0: first, 3: fill });
const softer = (notes: NoteEvent[], k: number) => notes.map((e) => ({ ...e, v: Math.max(0.05, e.v * k) }));
const up = (notes: NoteEvent[], semitones: number) => notes.map((e) => ({ ...e, n: e.n + semitones }));

export const DEMOS: Demo[] = [
  demo('neon-highway', 'Neon Highway', '🌆', '#ff5cc8', 'Synthwave with a chorus made for driving at night.', () => {
    const a = progression('Am | F | C | G', BARS), b = progression('Dm | F | Am | G', BARS);
    const verse = tune('A4:3 C5:3 E5:6 D5:2 C5:2 | A4:6 C5:2 F5:4 E5:4 | E5:3 G5:3 C6:6 B5:2 G5:2 | D5:6 E5:2 D5:4 B4:4');
    const chorus = tune('D5:3 F5:3 A5:6 G5:2 F5:2 | A5:6 G5:2 F5:4 C5:4 | E5:3 A5:3 C6:4 B5:2 A5:4 | G5:8 D5:4 B4:4');
    const rows: DrumRows = { kick: 'X...X...X...X...', snare2: '....X.......X...', hatclosed: 'o.x.o.x.o.x.o.x.' };
    const fill: DrumRows = { tomhigh: '........x.x.....', tommid: '............xx..', tomlow: '..............xX' }, crash: DrumRows = { crash: 'x...............' };
    const pad = (h: typeof a) => comp(h, 'x---------------', BARS, { lo: 53, hi: 76, vel: 0.6 }), arp = (h: typeof a) => arpeggio(h, '0 1 2 3 2 1 2 1', 24, BARS, { lo: 64, hi: 82, vel: 0.55 });
    const pulse = (h: typeof a) => bassLine(h, 'R.rrR.rrR.rrR.8.', BARS, { lo: 33 });
    return {
      bpm: 104, swing: 0, key: 9, scale: 'minor', kit: 'kit:synthwave', padLead: 'synth:super-saw', master: { reverb: 0.6, reverbSize: 0.7, delayTime: '1/8' },
      tracks: {
        drums: ['Drums', 'kit:synthwave', { volume: 0.9, reverb: 0.1 }], bass: ['Pulse Bass', 'synth:acid-bass', { volume: 0.75, reverb: 0 }], pad: ['Warm Pad', 'synth:warm-pad', { volume: 0.55, reverb: 0.45 }],
        arp: ['Arp', 'synth:square-lead', { volume: 0.32, pan: -0.3, reverb: 0.25, delay: 0.3 }], lead: ['Lead', 'synth:super-saw', { volume: 0.6, pan: 0.1, reverb: 0.35, delay: 0.3 }], choir: ['Choir', 'synth:choir', { volume: 0.4, reverb: 0.5 }],
      },
      sections: {
        Intro: { pad: pad(a), arp: arp(a) },
        Drive: { drums: drums(rows, fill, crash), bass: pulse(a), pad: pad(a), arp: arp(a) },
        Verse: { drums: drums(rows, { snare2: '....X.......X.x.' }), bass: pulse(a), pad: pad(a), arp: softer(arp(a), 0.8), lead: verse },
        Chorus: { drums: drums({ ...rows, hatopen: '..x...x...x...x.', clap: '....x.......x...' }, fill, crash), bass: pulse(b), pad: pad(b), arp: arp(b), lead: chorus, choir: comp(b, 'x---------------', BARS, { lo: 60, hi: 81, vel: 0.6 }) },
        Break: { pad: pad(b), choir: up(softer(verse, 0.7), -12), arp: softer(arp(b), 0.7) },
      },
      song: [['Intro', 1], ['Drive', 1], ['Verse', 2], ['Chorus', 2], ['Break', 1], ['Verse', 1], ['Chorus', 2], ['Intro', 1]],
    };
  }),
  demo('rainy-window', 'Rainy Window', '🌧️', '#7c83ff', 'Lo-fi beat to stare out of the window to.', () => {
    const a = progression('Fmaj9 | Em7 A7 | Dm9 | Cm7 F7', BARS), b = progression('Bbmaj7 | Am7 | Gm9 | C7', BARS);
    const first = tune('.:4 A5:2 G5:2 E5:4 C5:4 | D5:6 E5:2 C#5:6 .:2 | .:4 F5:2 E5:2 C5:4 A4:4 | Eb5:4 D5:2 C5:2 A4:6 .:2', 0, 0.7);
    const second = tune('D5:4 F5:2 A5:2 G5:4 F5:4 | E5:6 C5:2 A4:6 .:2 | Bb4:4 D5:2 F5:2 A5:4 G5:4 | E5:6 D5:2 C5:4 .:4', 0, 0.7);
    const rows: DrumRows = { kick: 'X......xx.......|X..x...x..x.....', snare: '....X.......X..g', hatclosed: 'x.o.x.oox.o.x.o.' }, fill: DrumRows = { snare: '....X.....o.x.oo', hatopen: '..............o.' };
    const keys = (h: typeof a) => comp(h, 'x-----x---------|x---..o-x---..o-', BARS, { lo: 50, hi: 74, strum: 3 }), low = (h: typeof a) => bassLine(h, 'R-----r-5---..a-|R---..r-R---..a-', BARS);
    const rain = hits(BARS, { 'fx:rain': 'x...............|................', 'fx:vinyl-crackle': '................|x...............' });
    return {
      bpm: 74, swing: 0.5, key: 5, scale: 'major', kit: 'kit:lofi', padLead: 'synth:kalimba', master: { reverbSize: 0.45, delayTime: '1/8T' },
      tracks: {
        drums: ['Dusty Drums', 'kit:lofi', { volume: 0.85, reverb: 0.05 }], bass: ['Bass', 'synth:finger-bass', { volume: 0.8, reverb: 0 }], keys: ['Keys', 'synth:electric-piano', { volume: 0.65, reverb: 0.25 }],
        lead: ['Vibes', 'synth:vibraphone', { volume: 0.55, pan: 0.2, reverb: 0.4, delay: 0.2 }], guitar: ['Guitar', 'synth:nylon-guitar', { volume: 0.4, pan: -0.3, reverb: 0.25 }], fx: ['Weather', 'fx:rain', { volume: 0.35, reverb: 0 }],
      },
      sections: {
        Rain: { keys: keys(a), fx: rain },
        Beat: { drums: drums(rows, fill), bass: low(a), keys: keys(a), fx: rain },
        Melody: { drums: drums(rows, fill), bass: low(a), keys: keys(a), lead: first, fx: rain },
        Lift: { drums: drums({ ...rows, shaker: '.g.g.g.g.g.g.g.g' }, fill), bass: low(b), keys: keys(b), lead: second, guitar: arpeggio(b, '0 . 1 . 2 . 3 .', 24, BARS, { lo: 57, hi: 76, vel: 0.5 }), fx: rain },
        Alone: { keys: keys(b), guitar: arpeggio(b, '0 1 2 3 . 2 1 .', 48, BARS, { lo: 57, hi: 76, vel: 0.5 }), fx: rain },
      },
      song: [['Rain', 1], ['Beat', 1], ['Melody', 2], ['Lift', 1], ['Alone', 1], ['Melody', 1], ['Lift', 2], ['Rain', 1]],
    };
  }),
  demo('farmyard-disco', 'Farmyard Disco', '🐄', '#a3e635', 'The animals found the disco ball. Nobody can stop them.', () => {
    const a = progression('G | Em | C | D', BARS), b = progression('C | D | Bm | Em', BARS);
    const cat = tune('G4:2 B4:2 D5:2 B4:2 A4:2 G4:2 E4:4 | G4:2 .:2 E4:2 G4:2 B4:4 A4:4 | C5:2 B4:2 A4:2 G4:2 E4:4 G4:4 | A4:2 .:2 F#4:2 A4:2 D5:4 .:4');
    const kazoo = tune('E5:3 G5:3 C6:2 B5:4 G5:4 | F#5:3 A5:3 D6:2 C6:4 A5:4 | B5:3 A5:3 F#5:2 D5:4 F#5:4 | G5:6 F#5:2 E5:8');
    const rows: DrumRows = { kick: 'X...X...X...X...', clap: '....X.......X...', hatopen: '..x...x...x...x.', hatclosed: 'o.oo..ooo.oo..oo' }, fill: DrumRows = { cowbell: '........x.x.xxxx', kick: 'X...X...X.......' };
    const groove = (h: typeof a) => bassLine(h, 'R-8-R-8-R-8-R-8-|R-8-R-8-R-8-5-a-', BARS, { lo: 31 }), stab = (h: typeof a) => comp(h, '..x...x...x...x.', BARS, { lo: 57, hi: 78 });
    const farm = hits(BARS, { 'fx:quack': '......x.......x.|......x.....x.x.', 'fx:moo': '................|................|................|x...............', 'fx:woof': '..........x.....|................' });
    const choir = hits(BARS, { 'fx:quack': '..x...x...x...x.', 'fx:oink': '....x.......x...', 'fx:chick': '.......x.......x|.......x.....xxx', 'fx:rooster': 'x...............|................|................|................' });
    return {
      bpm: 120, swing: 0.1, key: 7, scale: 'major', kit: 'kit:909', padLead: 'synth:cat-piano', master: { delayTime: '1/8' },
      tracks: {
        drums: ['Drums', 'kit:909', { volume: 0.85, reverb: 0.05 }], bass: ['Disco Bass', 'synth:finger-bass', { volume: 0.8, reverb: 0 }], keys: ['Piano', 'synth:grand-piano', { volume: 0.55, reverb: 0.2, pan: -0.15 }],
        cat: ['The Cat', 'synth:cat-piano', { volume: 0.65, reverb: 0.2, delay: 0.1 }], kazoo: ['Kazoo Solo', 'synth:kazoo', { volume: 0.5, reverb: 0.2, pan: 0.15 }], strings: ['Disco Strings', 'synth:strings', { volume: 0.4, reverb: 0.35 }], fx: ['Animals', 'fx:quack', { volume: 0.6, reverb: 0.1 }],
      },
      sections: {
        'Wake Up': { drums: drums({ kick: 'X...X...X...X...', hatclosed: '..x...x...x...x.' }), fx: choir },
        Strut: { drums: drums(rows, fill, { crash: 'x...............' }), bass: groove(a), keys: stab(a), fx: farm },
        'Cat Verse': { drums: drums(rows), bass: groove(a), keys: stab(a), cat, fx: farm },
        'Barn Dance': { drums: drums({ ...rows, cowbell: 'x..x..x...x.x...' }, fill, { crash: 'x...............' }), bass: groove(b), keys: stab(b), kazoo, strings: comp(b, 'x---------------', BARS, { lo: 67, hi: 86, vel: 0.6 }), fx: farm },
      },
      song: [['Wake Up', 1], ['Strut', 1], ['Cat Verse', 2], ['Barn Dance', 2], ['Wake Up', 1], ['Cat Verse', 1], ['Barn Dance', 2]],
    };
  }),
  demo('midnight-fox', 'Midnight Fox', '🦊', '#9b5cff', 'Trap with cold bells, a sneaking flute and a very deep 808.', () => {
    const a = progression('Fm | Fm | Db | C', BARS), b = progression('Bbm | Db | Fm | C', BARS);
    const bells = tune('C5:6 Db5:2 C5:4 Ab4:4 | C5:3 Ab4:3 F4:6 .:4 | Db5:6 F5:2 Ab5:4 F5:4 | E5:6 F5:2 G5:4 E5:4');
    const flute = tune('F5:4 Db5:2 F5:2 Bb5:8 | Ab5:4 F5:2 Ab5:2 Db6:8 | C6:6 Bb5:2 Ab5:4 F5:4 | G5:8 E5:4 C5:4');
    const rows: DrumRows = { kick: 'X.....x...x.....|X..x......x..x..', snare: '........X.......', clap: '........x.......', hatclosed: 'x.x.x.x.x.x.xxx.|x.x.x.r.x.x.x.tt|x.x.x.x.x.x.x.x.|x.xxx.x.r.x.t.t.', hatopen: '................|......o.........' };
    const fill: DrumRows = { snare: '........X...x.rr', hatclosed: 'x.x.x.x.tttt....' }, pad = (h: typeof a) => comp(h, 'x---------------', BARS, { lo: 56, hi: 77, vel: 0.55 });
    return {
      bpm: 140, swing: 0, key: 5, scale: 'harmonicMinor', kit: 'kit:trap', padLead: 'synth:koto', master: { reverb: 0.6, reverbSize: 0.75, delayTime: '1/8T' },
      tracks: {
        drums: ['Drums', 'kit:trap', { volume: 0.75, reverb: 0.05 }], bass: ['808', 'synth:sub-bass', { volume: 0.62, reverb: 0 }], bells: ['Bells', 'synth:tubular-bells', { volume: 0.5, reverb: 0.4, delay: 0.15 }],
        flute: ['Flute', 'synth:flute', { volume: 0.55, reverb: 0.35, delay: 0.25, pan: 0.15 }], choir: ['Choir', 'synth:choir', { volume: 0.4, reverb: 0.5 }], pluck: ['Koto', 'synth:koto', { volume: 0.4, pan: -0.3, reverb: 0.3 }], fx: ['Extras', 'fx:reverse-cymbal', { volume: 0.5 }],
      },
      sections: {
        Moonrise: { bells, choir: pad(a), fx: hits(BARS, { 'fx:owl': '................|........x.......', 'fx:reverse-cymbal': '................|................|................|........x.......' }) },
        Prowl: { drums: drums(rows, { hatclosed: 'x.xxx.x.r.x.t.t.' }), bass: bassLine(a, 'R-----r---R-----|R--r------5--8--', BARS, { lo: 29 }), bells },
        Hunt: { drums: drums({ ...rows, perc1: '...o......o...o.' }, fill, { crash: 'x...............' }), bass: bassLine(b, 'R-----r---R--r--|R--r--8---5--a--', BARS, { lo: 29 }), flute, choir: pad(b), pluck: arpeggio(b, '0 . 1 2 . 1 . 3', 24, BARS, { lo: 65, hi: 84, vel: 0.55 }) },
        Den: { choir: pad(b), flute: up(softer(flute, 0.8), -12), pluck: arpeggio(b, '0 . . 2 . . 1 .', 24, BARS, { lo: 65, hi: 84, vel: 0.45 }), fx: hits(BARS, { 'fx:wolf': 'x...............|................|................|................', 'fx:reverse-cymbal': '................|................|................|........x.......' }) },
      },
      song: [['Moonrise', 1], ['Prowl', 2], ['Hunt', 2], ['Den', 1], ['Prowl', 1], ['Hunt', 2], ['Moonrise', 1]],
    };
  }),
  demo('pixel-quest', 'Pixel Quest', '👾', '#3ddc97', 'A tiny hero, a big castle and a lot of coins.', () => {
    const a = progression('C | G | Am | F', BARS), b = progression('F | G | Em | Am', BARS), c = progression('Am | F | Dm | E', BARS);
    const theme = tune('E5:2 G5:2 C6:4 B5:2 G5:2 E5:4 | D5:2 G5:2 B5:4 A5:2 G5:2 D5:4 | C5:2 E5:2 A5:4 G5:2 E5:2 C5:4 | F5:2 A5:2 G5:2 F5:2 E5:4 D5:4');
    const world = tune('A5:4 F5:2 A5:2 C6:4 A5:4 | B5:4 G5:2 B5:2 D6:4 B5:4 | G5:2 E5:2 G5:2 B5:2 E6:4 B5:4 | C6:6 B5:2 A5:8');
    const castle = tune('A5:1 E5:1 A5:1 C6:1 B5:4 A5:4 E5:4 | F5:1 C5:1 F5:1 A5:1 G5:4 F5:4 C5:4 | D5:1 A4:1 D5:1 F5:1 E5:4 D5:4 F5:4 | E5:2 G#5:2 B5:4 E6:8');
    const rows: DrumRows = { kick: 'X...x.x.X...x...', snare: '....X.......X...', hatclosed: 'o.x.o.x.o.x.o.x.' }, fill: DrumRows = { snare: '....X...x.x.rrrr' };
    const low = (h: typeof a) => bassLine(h, 'R.8.R.8.R.8.R.8.|R.8.R.8.5.8.a...', BARS, { lo: 36 }), arp = (h: typeof a) => arpeggio(h, '0 1 2 1', 24, BARS, { lo: 64, hi: 80, vel: 0.5 });
    return {
      bpm: 144, swing: 0, key: 0, scale: 'major', kit: 'kit:chip', padLead: 'synth:square-lead', master: { reverb: 0.35, delayTime: '1/8' },
      tracks: {
        drums: ['Drums', 'kit:chip', { volume: 0.85, reverb: 0 }], bass: ['Bass', 'synth:square-lead', { volume: 0.45, reverb: 0 }], arp: ['Arp', 'synth:square-lead', { volume: 0.28, pan: 0.35, reverb: 0.1 }],
        lead: ['Hero', 'synth:square-lead', { volume: 0.55, pan: -0.1, reverb: 0.15, delay: 0.2 }], bells: ['Sparkles', 'synth:glockenspiel', { volume: 0.4, reverb: 0.3 }], fx: ['Game Sounds', 'fx:coin', { volume: 0.55, reverb: 0 }],
      },
      sections: {
        'Press Start': { arp: arp(a), bells: theme.filter((e) => e.t % 96 === 0), fx: hits(BARS, { 'fx:menu-blip': 'x...............|................', 'fx:power-up': '................|................|................|........x.......' }) },
        'Green Hills': { drums: drums(rows, fill, { crash: 'x...............' }), bass: low(a), arp: arp(a), lead: theme, fx: hits(BARS, { 'fx:coin': '................|............x.x.', 'fx:jump': '................|................|........x.......|................' }) },
        'Sky World': { drums: drums({ ...rows, hatopen: '..............x.' }, fill), bass: low(b), arp: arp(b), lead: world, bells: up(world.filter((e) => e.t % 192 === 0), 12) },
        Castle: { drums: drums({ kick: 'X.x.X.x.X.x.X.x.', snare: '....X.......X.x.', hatclosed: 'xoxoxoxoxoxoxoxo' }, fill), bass: low(c), arp: arp(c), lead: castle, fx: hits(BARS, { 'fx:hit': '................|................|................|....x...........', 'fx:one-up': '................|................|................|........x.......' }) },
      },
      song: [['Press Start', 1], ['Green Hills', 2], ['Sky World', 2], ['Castle', 2], ['Green Hills', 1], ['Sky World', 1]],
    };
  }),
  demo('cafe-de-la-luna', 'Café de la Luna', '🌙', '#ff9f1c', 'A bossa for two, played by five.', () => {
    const a = progression('Dm9 | Dm9 | Gm7 | A7', BARS), b = progression('Bbmaj7 | Gm7 | Em7b5 A7 | Dm9', BARS);
    const first = tune('.:2 A5:4 G5:2 F5:4 E5:4 | F5:6 D5:2 A4:8 | .:2 Bb4:2 D5:2 F5:2 A5:4 G5:4 | E5:6 C#5:2 A4:8', 0, 0.75);
    const second = tune('D5:4 F5:2 A5:6 G5:4 | F5:4 D5:2 Bb4:6 D5:4 | E5:4 G5:2 Bb5:2 A5:4 C#5:4 | D5:12 .:4', 0, 0.75);
    const rows: DrumRows = { kick: 'x..ox..ox..ox..o', rim: 'x..x..x...x..x..', shaker: 'xooxxooxxooxxoox' }, fill: DrumRows = { rim: 'x..x..x...x.x.xx' };
    const guitar = (h: typeof a) => comp(h, 'x--x--x---x--x--|..x--x--x--x----', BARS, { lo: 52, hi: 73, strum: 3 }), low = (h: typeof a) => bassLine(h, 'R-----5-5---..r-|R-----5-5---..a-', BARS);
    return {
      bpm: 128, swing: 0, key: 2, scale: 'harmonicMinor', kit: 'kit:acoustic', padLead: 'synth:vibraphone', master: { reverbSize: 0.4 },
      tracks: {
        drums: ['Percussion', 'kit:acoustic', { volume: 0.7, reverb: 0.1 }], bass: ['Bass', 'synth:finger-bass', { volume: 0.8, reverb: 0 }], guitar: ['Guitar', 'synth:nylon-guitar', { volume: 0.7, pan: -0.2, reverb: 0.2 }],
        flute: ['Flute', 'synth:flute', { volume: 0.55, pan: 0.15, reverb: 0.35 }], sax: ['Sax', 'synth:sax', { volume: 0.5, pan: 0.1, reverb: 0.3 }], strings: ['Strings', 'synth:strings', { volume: 0.32, reverb: 0.4 }],
      },
      sections: {
        Candles: { guitar: guitar(a), bass: low(a) },
        Dance: { drums: drums(rows, fill), bass: low(a), guitar: guitar(a), flute: first },
        Moonlight: { drums: drums({ ...rows, ride: 'x...x.x.x...x.x.' }, fill), bass: low(b), guitar: guitar(b), sax: up(second, 0), strings: comp(b, 'x---------------', BARS, { lo: 62, hi: 82, vel: 0.55 }) },
        Whisper: { guitar: guitar(b), flute: softer(second, 0.7), strings: comp(b, 'x---------------', BARS, { lo: 62, hi: 82, vel: 0.4 }) },
      },
      song: [['Candles', 1], ['Dance', 2], ['Moonlight', 2], ['Whisper', 1], ['Dance', 1], ['Moonlight', 1], ['Candles', 1]],
    };
  }),
  demo('basement-funk', 'Basement Funk', '🕺', '#ff7a3d', 'Tight drums, talking synths and a brass section in the laundry room.', () => {
    const a = progression('Em7 | A7 | Em7 | A7', BARS), b = progression('Cmaj7 | Bm7 | Am7 | B7', BARS);
    const brass = tune('.:8 G5+B5:1! .:2 G5+B5:1! .:4 | .:6 G5+C#6:2! E5+A5:4 .:4 | .:8 G5+B5:1! .:2 G5+B5:1! .:4 | E5:2 G5:2 A5:2 B5:2 C#6+E5:4! .:4');
    const talk = tune('B4:2 D5:2 E5:4 .:2 E5:2 D5:2 B4:2 | C#5:3 D5:1 E5:4 .:8 | G5:2 E5:2 D5:2 B4:4 A4:2 B4:4 | C#5:2 E5:2 C#5:2 A4:6 .:4');
    const sax = tune('G5:6 E5:2 B4:4 E5:4 | F#5:6 D5:2 B4:8 | E5:4 G5:2 A5:2 C6:4 A5:4 | B5:6 A5:2 F#5:4 D#5:4');
    const rows: DrumRows = { kick: 'X..x..x...x.....|X..x...x..xx....', snare: '....X..g.g..X..g', hatclosed: 'xoxoxo.oxoxoxoxo', hatopen: '......x.........' }, fill: DrumRows = { snare: '....X..gx.xgx.xX', kick: 'X..x..x.....x...' };
    const slap = (h: typeof a) => bassLine(h, 'R..r..8.7.5.R...|R.r...8..75.3.a.', BARS, { lo: 28 }), clav = (h: typeof a) => comp(h, '..xo..x...xo.x..|..xo.x.x..x..x..', BARS, { lo: 57, hi: 76 });
    return {
      bpm: 104, swing: 0.2, key: 4, scale: 'dorian', kit: 'kit:acoustic', padLead: 'synth:talkbox', master: { reverb: 0.4, delayTime: '1/16' },
      tracks: {
        drums: ['Drums', 'kit:acoustic', { volume: 0.85, reverb: 0.08 }], bass: ['Bass', 'synth:finger-bass', { volume: 0.85, reverb: 0 }], clav: ['Clav', 'synth:clavinet', { volume: 0.5, pan: 0.3, reverb: 0.1 }],
        brass: ['Brass', 'synth:brass', { volume: 0.5, pan: -0.2, reverb: 0.2 }], talk: ['Talk Box', 'synth:talkbox', { volume: 0.55, reverb: 0.15, delay: 0.15 }], sax: ['Sax', 'synth:sax', { volume: 0.5, reverb: 0.25 }], organ: ['Organ', 'synth:organ', { volume: 0.32, reverb: 0.2 }],
      },
      sections: {
        'Count Off': { drums: drums(rows, fill), bass: slap(a) },
        Groove: { drums: drums(rows, fill, { crash: 'x...............' }), bass: slap(a), clav: clav(a), brass },
        'Talk To Me': { drums: drums(rows, fill), bass: slap(a), clav: clav(a), talk },
        Bridge: { drums: drums({ ...rows, cowbell: 'x...x...x...x...' }, { snare: '........xxxxrrrX', kick: 'X...X...X...X...' }, { crash: 'x...............' }), bass: slap(b), organ: comp(b, 'x---------------', BARS, { lo: 57, hi: 76, vel: 0.65 }), sax },
      },
      song: [['Count Off', 1], ['Groove', 2], ['Talk To Me', 2], ['Bridge', 2], ['Groove', 1], ['Talk To Me', 1], ['Groove', 2]],
    };
  }),
];
