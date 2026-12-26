/** The five roads: shape, tempo, rivals and looks. Music is in songs.ts, geometry in world.ts. */
import type { Difficulty } from '../../types';
import type { Move, RivalPlan, Section } from './logic';

export type Scenery = 'harbor' | 'market' | 'canyon' | 'sky' | 'night';
export interface Look {
  scenery: Scenery;
  /** Sky from the top down, then the ground. */
  top: string; middle: string; horizon: string; ground: string;
  /** Left rail, right rail, orbs. */
  left: string; right: string; orb: string;
  /** Windows and signs. */
  lights: string[]; wall: string;
  sun?: string; stars: number; aurora: number; rain?: boolean; snow?: boolean;
}
export interface Track { bpm: number; endless?: boolean; sections: Section[]; rivals: Record<Difficulty, RivalPlan[]>; look: Look; /** Road units for one beat. */ unit: number }

const s = (kind: Section['kind'], bars: number, ...moves: Move[]): Section => ({ kind, bars, moves });
const rivals = (names: [string, string, string], shift = 0): Track['rivals'] => {
  const row = (paces: number[]): RivalPlan[] => names.map((name, i) => ({ name, pace: paces[i] + shift, lane: [2, 0, 3][i] }));
  return { chill: row([1.1, 1.02, 0.94]), normal: row([1.25, 1.145, 1.04]), expert: row([1.33, 1.25, 1.16]) };
};

export const TRACKS: Record<string, Track> = {
  harbor: {
    bpm: 104, unit: 24, rivals: rivals(['Vanta', 'Kite', 'Moth'], -0.005),
    sections: [s('intro', 2, 'boost'), s('verse', 8, 'boost', 'line', 'line', 'bend'), s('build', 4, 'slalom', 'boost'), s('drop', 8, 'boost', 'slalom', 'bend', 'line'), s('drop2', 10, 'slalom', 'bend', 'line', 'slalom', 'boost'), s('outro', 6, 'boost')],
    look: { scenery: 'harbor', top: '#0b0730', middle: '#5b1a78', horizon: '#ff6a88', ground: '#1a0b3a', left: '#ff2e93', right: '#22d3ee', orb: '#ffd23f', lights: ['#22d3ee', '#ff5cc8', '#ffd98a'], wall: '#1d1148', sun: '#ff9a5a', stars: 0.5, aurora: 0 },
  },
  market: {
    bpm: 122, unit: 21, rivals: rivals(['Saffron', 'Kite', 'Old Tin'], 0.025),
    sections: [s('intro', 2, 'boost'), s('verse', 16, 'line', 'slalom', 'jump', 'bend'), s('build', 4, 'jump', 'boost'), s('drop', 16, 'mix', 'mix', 'slalom', 'line'), s('break', 8, 'line', 'bend'), s('build2', 4, 'jump', 'boost'), s('drop2', 14, 'mix', 'mix', 'slalom', 'bend', 'jump', 'slalom', 'boost'), s('outro', 6, 'boost')],
    look: { scenery: 'market', top: '#050a18', middle: '#0c2a3d', horizon: '#14606b', ground: '#06121c', left: '#ff7a3d', right: '#2ee6c5', orb: '#ffe08a', lights: ['#ffb347', '#2ee6c5', '#ff4d6d'], wall: '#0d1a2b', stars: 0, aurora: 0, rain: true },
  },
  canyon: {
    bpm: 86, unit: 33, rivals: rivals(['Hoarfrost', 'Vanta', 'Lumen'], 0.015),
    sections: [s('intro', 2, 'boost'), s('verse', 12, 'line', 'bend', 'slalom'), s('build', 4, 'jump', 'boost'), s('drop', 12, 'mix', 'mix', 'bend'), s('break', 4, 'line', 'bend'), s('drop2', 14, 'mix', 'mix', 'slalom', 'bend', 'jump', 'slalom', 'boost'), s('outro', 4, 'boost')],
    look: { scenery: 'canyon', top: '#030b22', middle: '#0c3558', horizon: '#74d8e8', ground: '#0a2238', left: '#7df9ff', right: '#b388ff', orb: '#fff0b0', lights: ['#9ff3ff', '#b9a2ff', '#e8ffff'], wall: '#1a4a72', stars: 0.8, aurora: 1, snow: true },
  },
  sky: {
    bpm: 136, unit: 21, rivals: rivals(['Zenith', 'Vanta', 'Lumen'], 0.03),
    sections: [s('intro', 2, 'boost'), s('verse', 16, 'line', 'slalom', 'bend', 'jump'), s('build', 8, 'slalom', 'jump', 'line', 'boost'), s('drop', 16, 'mix', 'mix', 'slalom', 'bend'), s('break', 8, 'bend', 'line'), s('build2', 4, 'jump', 'boost'), s('drop2', 18, 'mix', 'mix', 'jump', 'slalom', 'bend', 'mix', 'mix', 'slalom', 'boost'), s('outro', 8, 'boost')],
    look: { scenery: 'sky', top: '#02020c', middle: '#1b1450', horizon: '#ff8a5c', ground: '#2a1a52', left: '#ffb347', right: '#7c6cff', orb: '#aef6ff', lights: ['#ffd27a', '#a99bff', '#ff8fb0'], wall: '#221a4e', sun: '#ffe6b0', stars: 1, aurora: 0.25 },
  },
  endless: {
    bpm: 108, unit: 23, endless: true, rivals: { chill: [], normal: [], expert: [] },
    sections: [s('intro', 2, 'boost'), s('verse', 14, 'boost', 'line', 'bend', 'slalom'), s('drop', 16, 'line', 'jump', 'slalom', 'bend'), s('verse', 16, 'slalom', 'jump', 'bend', 'line'), s('drop', 16, 'mix', 'slalom', 'mix', 'jump'), s('verse', 16, 'mix', 'mix', 'line', 'bend'), s('drop', 16, 'mix', 'mix', 'slalom', 'jump'), s('verse', 16, 'mix', 'mix', 'slalom', 'bend'), s('drop2', 16, 'mix', 'mix', 'slalom', 'boost'), s('outro', 4, 'boost')],
    look: { scenery: 'night', top: '#04040f', middle: '#101a4a', horizon: '#3a4fb0', ground: '#0a0c26', left: '#4d8dff', right: '#ff5cc8', orb: '#9dff7a', lights: ['#7fb0ff', '#ff8fd6', '#fff3b0'], wall: '#121538', stars: 1, aurora: 0.35 },
  },
};
