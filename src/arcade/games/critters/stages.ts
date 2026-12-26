/** What happens in each stage. */
import type { Rng } from '../../../music/rng';
import type { Difficulty } from '../../types';
import type { Kind } from './art';
import { makePlan, type Plan, type Spawn, type Wave } from './logic';

export interface Stage { id: string; bpm: number; carrots: number; waves: Wave[]; kinds: Kind[]; says?: Plan['says']; spawns?: Omit<Spawn, 'id'>[] }
const g = (pad: number, at: number, kind: Kind = 'gus', up = 4): Omit<Spawn, 'id'> => ({ pad, at, kind, up, cue: 1 });

export const STAGES: Record<string, Stage> = {
  meadow: {
    id: 'meadow', bpm: 104, carrots: 9, kinds: ['gus', 'baby', 'chick'],
    spawns: [g(5, 5, 'gus', 6), g(10, 13, 'gus', 5), g(6, 19), g(9, 24, 'baby', 5), g(4, 26, 'gus', 3.5)],
    says: [
      { at: 0, text: 'Listen. Gus blows a raspberry, then he pops up', pads: [5] }, { at: 5, text: 'Bonk him! Hit the glowing pad', pads: [5] },
      { at: 11, text: 'Every burrow is one pad, in the same place', pads: [10] }, { at: 22.5, text: 'Snoring? That is the baby. Let it sleep' }, { at: 31, text: '' },
    ],
    waves: [
      { bars: 8, gap: 2, mix: {} },
      { bars: 8, title: 'They are waking up', gap: 2, mix: { gus: 7, baby: 1.3 } },
      { bars: 8, title: 'All of them', sub: 'Every eight bonks grow a new carrot', gap: 1.5, mix: { gus: 8, baby: 1.6, chick: 0.7 } },
      { bars: 8, title: 'Midnight snack', gap: 1, mix: { gus: 9, baby: 1.5, chick: 0.6 }, pair: 0.12, up: 0.95 },
    ],
  },
  mud: {
    id: 'mud', bpm: 112, carrots: 8, kinds: ['gus', 'betty', 'baby', 'chick'],
    spawns: [g(6, 5, 'betty', 6), g(9, 13, 'betty', 5)],
    says: [{ at: 0, text: 'That burp is Granny Betty', pads: [6] }, { at: 5, text: 'Bucket off, then bonk: hit twice', pads: [6] }, { at: 18, text: '' }],
    waves: [
      { bars: 5, gap: 2, mix: {} },
      { bars: 11, title: 'Bucket brigade', gap: 2, mix: { gus: 4, betty: 4, baby: 1 } },
      { bars: 8, title: 'Rain starts', sub: 'A full bell? Ring it with A', gap: 1.5, mix: { gus: 6, betty: 3, baby: 1.4, chick: 0.6 } },
      { bars: 8, title: 'Bath time', gap: 2, mix: { betty: 9, baby: 1.5 }, pair: 0.35 },
      { bars: 12, title: 'Mudslide', gap: 1, mix: { gus: 7, betty: 2.6, baby: 1.4, chick: 0.6 }, pair: 0.1, up: 0.92 },
    ],
  },
  tickle: {
    id: 'tickle', bpm: 116, carrots: 8, kinds: ['gus', 'betty', 'pig', 'baby', 'chick'],
    spawns: [g(5, 5, 'pig', 7), g(10, 14, 'pig', 6)],
    says: [{ at: 0, text: 'An oink. Puddles is having a bad night', pads: [5] }, { at: 5, text: 'Press and hold until he giggles', pads: [5] }, { at: 20, text: '' }],
    waves: [
      { bars: 5, gap: 2, mix: {} },
      { bars: 11, title: 'Group hug', gap: 2.5, mix: { pig: 5, gus: 3, baby: 1 } },
      { bars: 8, title: 'Two hands', sub: 'Hold one, bonk the other', gap: 1.5, mix: { pig: 3.5, gus: 6, baby: 1.2, chick: 0.6 } },
      { bars: 8, title: 'Giggle fit', gap: 2, mix: { pig: 8, baby: 1.4 }, pair: 0.4 },
      { bars: 12, title: 'Everybody up', gap: 1.5, mix: { gus: 6, pig: 3.5, betty: 2, baby: 1.4, chick: 0.6 }, pair: 0.18, up: 0.95 },
    ],
  },
  disco: {
    id: 'disco', bpm: 120, carrots: 8, kinds: ['gus', 'pig', 'frog', 'baby', 'chick'],
    spawns: [g(6, 5, 'frog', 7), g(9, 14, 'frog', 6)],
    says: [{ at: 0, text: 'Ribbit. Figaro only respects rhythm', pads: [6] }, { at: 5, text: 'Hit him exactly when the ring closes', pads: [6] }, { at: 20, text: '' }],
    waves: [
      { bars: 5, gap: 2, mix: {} },
      { bars: 11, title: 'Doors open', gap: 2, mix: { frog: 6, gus: 3 } },
      { bars: 8, title: 'Dance floor', gap: 2, mix: { frog: 7, baby: 1.2, chick: 0.6 }, pair: 0.35 },
      { bars: 8, title: 'Snacks', sub: 'Gus does not dance', gap: 1, mix: { gus: 8, frog: 2, baby: 1.2 } },
      { bars: 12, title: 'Last song', gap: 1, mix: { frog: 5, gus: 4, pig: 1.5, baby: 1, chick: 0.6 }, pair: 0.12 },
    ],
  },
  tunnels: {
    id: 'tunnels', bpm: 124, carrots: 8, kinds: ['gus', 'betty', 'frog', 'duck', 'baby', 'chick'],
    spawns: [{ pad: 10, at: 6, kind: 'duck', up: 5, cue: 4, path: [4, 5, 6, 10] }, { pad: 9, at: 16, kind: 'duck', up: 4, cue: 4, path: [15, 14, 10, 9] }],
    says: [{ at: 0, text: 'Something is digging. Follow it with your ears' }, { at: 6, text: 'Sir Quackers! Bonk him where he comes up', pads: [10] }, { at: 12, text: 'Left ear, right ear, high, low', pads: [9] }, { at: 21, text: '' }],
    waves: [
      { bars: 6, gap: 2, mix: {} },
      { bars: 10, title: 'Night digging', gap: 3, mix: { duck: 7, gus: 2 } },
      { bars: 8, title: 'Crossroads', gap: 2, mix: { duck: 5, gus: 4, baby: 1.2, chick: 0.6 } },
      { bars: 8, title: 'Two shovels', gap: 2, mix: { duck: 6, betty: 2.5, baby: 1.2 }, pair: 0.3 },
      { bars: 14, title: 'Cave in', gap: 1, mix: { duck: 3, gus: 6, betty: 1.5, frog: 1.5, baby: 1.2, chick: 0.6 }, pair: 0.08 },
    ],
  },
  toot: { id: 'toot', bpm: 112, carrots: 5, kinds: ['gus', 'betty', 'pig', 'baby'], waves: [] },
  party: { id: 'party', bpm: 118, carrots: 9, kinds: ['gus', 'betty', 'pig', 'frog', 'baby', 'chick'], waves: [] },
  endless: { id: 'endless', bpm: 112, carrots: 5, kinds: ['gus', 'betty', 'pig', 'frog', 'duck', 'baby', 'chick'], waves: [] },
};
export const stagePlan = (id: string, difficulty: Difficulty, rng: Rng): Plan => { const s = STAGES[id]; return makePlan(s.waves, { difficulty, rng }, { spawns: s.spawns, says: s.says }); };

/** Between the baron's acts. */
export const RAIDS: Wave[] = [
  { bars: 4, title: 'Get them, my friends!', gap: 1.5, mix: { gus: 6, baby: 1 } },
  { bars: 4, title: 'Release the pigs!', gap: 1.5, mix: { gus: 5, betty: 2, pig: 2, baby: 1 } },
];
/** One wave per round, the same for everybody. */
export const PARTY: Wave[] = [
  { bars: 8, title: 'Gopher rush', sub: 'Bonk everything rude', gap: 1, mix: { gus: 8, baby: 1.2, chick: 0.8 }, pair: 0.15 },
  { bars: 8, title: 'Buckets and hugs', sub: 'Knock twice, or hold to tickle', gap: 1.5, mix: { betty: 5, pig: 4, gus: 2, baby: 1.2, chick: 0.8 }, pair: 0.2 },
  { bars: 8, title: 'Grand final', sub: 'Frogs fall only on the beat', gap: 1, mix: { gus: 4, frog: 4, betty: 1.5, pig: 1.5, baby: 1.2, chick: 1 }, pair: 0.2 },
];
export const NIGHT_BARS = 8, NIGHT_LAPS = 20;
/** Eight bars of the night shift. Each lap brings a new guest or a little less time. */
export function nightWave(lap: number): Wave {
  const mix: Wave['mix'] = { gus: 7, baby: 1 + Math.min(1.2, lap * 0.1), chick: 0.6 };
  if (lap >= 1) mix.betty = 2.5;
  if (lap >= 2) mix.pig = 2.2;
  if (lap >= 3) mix.frog = 2.2;
  if (lap >= 4) mix.duck = 2;
  return { bars: NIGHT_BARS, gap: lap === 0 ? 2 : lap < 4 ? 1.5 : 1, mix, pair: Math.min(0.45, lap * 0.035), up: Math.max(0.55, 1.08 - lap * 0.045) };
}
export const HOURS = ['Ten o’clock', 'Half past ten', 'Eleven', 'Half past eleven', 'Midnight', 'Half past twelve', 'One o’clock', 'Half past one', 'Two o’clock', 'Half past two', 'Three o’clock', 'Half past three', 'Four o’clock', 'Half past four', 'Five o’clock', 'Quarter past five', 'Half past five', 'Quarter to six', 'Nearly there', 'One minute to sunrise'];
