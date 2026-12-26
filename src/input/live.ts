/** Slow-changing performance state that belongs to the controller, not to the project. */
import { create } from 'zustand';
import type { BankIndex, PadConfig, RepeatRate } from '../types';

export interface LiveState {
  /** On-screen SHIFT: pads run their second function (see shift.ts). */
  shift: boolean;
  /** Global note-repeat rate. null = each pad uses its own rate. */
  repeatRate: RepeatRate | null;
  /** The knob and fader banks are independent of the pad bank, as on the hardware. */
  knobBank: BankIndex;
  faderBank: BankIndex;
  transpose: number;
  /** Pads replaced by a lesson. */
  override: Record<number, PadConfig> | null;
  /** Pads chosen for painting, or null when not painting. */
  multi: ReadonlySet<number> | null;
  /** Pads currently latched on by toggle mode. */
  latched: ReadonlySet<number>;
  /** Setup test in progress: controls light up but run nothing. */
  testing: boolean;
  /** The arcade has the controller: controls are reported on the bus and change nothing in the project. */
  captured: boolean;
  cutoff: number;
  resonance: number;
}
export const useLive = create<LiveState>()(() => ({
  shift: false, repeatRate: null, knobBank: 0, faderBank: 0, transpose: 0, override: null, multi: null,
  latched: new Set<number>(), testing: false, captured: false, cutoff: 1, resonance: 0,
}));
