/** Second functions of the pads while the on-screen SHIFT is lit. They follow the printing on the hardware. */
import { getState } from '../store';
import type { RepeatRate } from '../types';
import { runCommand } from './commands';
import { useLive } from './live';

const rate = (r: RepeatRate) => ({ label: r, run: () => { useLive.setState({ repeatRate: r }); getState().set({ noteRepeat: true }); }, on: () => getState().noteRepeat && useLive.getState().repeatRate === r });
const swing = (label: string, v: number) => ({ label, run: () => getState().edit((p) => { p.swing = v; }), on: () => Math.abs(getState().project.swing - v) < 0.01 });
const transpose = (d: number) => () => useLive.setState((s) => ({ transpose: Math.max(-12, Math.min(12, s.transpose + d)) }));

export const SHIFT_PADS: Record<number, { label: string; run: () => void; on?: () => boolean }> = {
  0: rate('1/4'), 1: rate('1/8'), 2: rate('1/16'), 3: rate('1/32'),
  4: { label: 'Own rate', run: () => useLive.setState({ repeatRate: null }), on: () => useLive.getState().repeatRate === null },
  5: rate('1/8T'), 6: rate('1/16T'),
  8: { label: 'Transpose −', run: transpose(-1) }, 9: { label: 'Transpose +', run: transpose(1) },
  10: { label: 'Octave −', run: () => runCommand('octaveDown') }, 11: { label: 'Octave +', run: () => runCommand('octaveUp') },
  12: swing('Swing off', 0), 13: swing('Swing 33%', 0.33), 14: swing('Swing 66%', 0.66),
  15: { label: 'Tap tempo', run: () => runCommand('tap') },
};
