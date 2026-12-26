/** Small sounds of the arcade's own screens. They skip the project's mixer, so they sound the same in every project. */
import { engine } from '../../audio/engine';

const play = (instrumentId: string, note: number, gain: number, delay = 0, duration = 0.25) => { engine.trigger({ instrumentId, note, velocity: 0.8, gain, duration, trackId: 'preview', ...(delay ? { time: engine.now() + delay } : {}) }); };
const SCALE = [60, 62, 64, 67, 69, 72, 74, 76, 79, 81, 84, 86, 88, 91, 93, 96];
const at = (step: number) => SCALE[Math.min(SCALE.length - 1, Math.max(0, step))];
export const chime = {
  /** Every cabinet and level has a note of its own. */
  pick: (step: number) => play('synth:marimba', at(step), 0.5),
  open: (step: number) => { play('synth:marimba', at(step), 0.5); play('synth:glockenspiel', at(step + 2), 0.35, 0.07); play('synth:glockenspiel', at(step + 5), 0.35, 0.14, 0.5); },
  back: () => { play('synth:marimba', 67, 0.4); play('synth:marimba', 60, 0.4, 0.08); },
  locked: () => { play('synth:marimba', 48, 0.5); play('synth:marimba', 47, 0.4, 0.09); },
  tick: (share: number) => play('synth:marimba', Math.round(64 + share * 20), 0.22, 0, 0.08),
  star: (n: number) => { play('synth:glockenspiel', [72, 76, 79][n - 1], 0.55, 0, 0.7); play('synth:vibraphone', [60, 64, 67][n - 1], 0.5, 0, 0.9); if (n === 3) play('synth:glockenspiel', 84, 0.5, 0.12, 1); },
  news: () => { for (const [i, n] of [72, 76, 79, 84].entries()) play('synth:music-box', n, 0.45, i * 0.07, 0.4); },
  note: (pad: number) => play('synth:marimba', at(pad), 0.6),
  preload: () => { void engine.preload(['synth:marimba', 'synth:glockenspiel', 'synth:vibraphone', 'synth:music-box']); },
};
