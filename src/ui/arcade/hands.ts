/** Gives the controller to the hall or a lobby: pads, knobs and buttons reach only this screen, and go back to the project when it closes. */
import { useEffect, useRef } from 'react';
import type { Axis, PadLook } from '../../arcade/types';
import { bus, type InputSource } from '../../bus';
import { makePad } from '../../defaults';
import { useLive } from '../../input/live';
import { setPadOverride } from '../../input/perform';
import { transport } from '../../seq/transport';
import { getState } from '../../store';
import type { PadConfig } from '../../types';

export type Looks = Record<number, PadLook>;
/** Silent pads that only show what they do. */
export const overrideOf = (looks: Looks): Record<number, PadConfig> => Object.fromEntries(Object.entries(looks).map(([i, l]) => [i, makePad({ type: 'none' }, l.color, { label: l.label ?? ' ', emoji: l.emoji ?? ' ' })]));
export interface Hands { pad?(pad: number, source: InputSource): void; axis?(id: Axis, value: number): void; button?(id: 'A' | 'B' | 'PLAY' | 'REC', down: boolean): void }

/** Hits that belonged to the screen before must not choose anything here. */
const SETTLE = 350;
export function useHands(looks: Looks, hands: Hands): void {
  const live = useRef(hands), key = JSON.stringify(looks);
  live.current = hands;
  useEffect(() => {
    const begin = performance.now(), ready = () => performance.now() - begin > SETTLE && !getState().dialog;
    transport.stop();
    setPadOverride({});
    useLive.setState({ captured: true });
    const offs = [
      bus.on('pad:down', (e) => { if (ready() && e.source !== 'repeat' && e.source !== 'learn') live.current.pad?.(e.pad % 16, e.source); }),
      bus.on('control', (e) => { if (getState().dialog) return; if (e.id.includes(':')) live.current.axis?.(e.id.slice(0, 2) as Axis, e.value); else if (ready()) live.current.button?.(e.id as 'A', e.value > 0); }),
    ];
    return () => { offs.forEach((f) => f()); setPadOverride(null); useLive.setState({ captured: false }); };
  }, []);
  // Not setPadOverride: that would let go of a pad that is still down.
  useEffect(() => { useLive.setState({ override: overrideOf(JSON.parse(key) as Looks) }); }, [key]);
}
/** A knob is a position, not a wheel: its whole travel covers the list. Needs a clear step before it changes, so a worn knob does not flutter. */
export function knobStep(value: number, count: number, now: number): number {
  const at = value * count;
  return at > now - 0.18 && at < now + 1.18 ? now : Math.min(count - 1, Math.max(0, Math.floor(at)));
}
