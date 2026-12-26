/** Knobs, faders and the four assignable buttons, from hardware or screen. */
import { bus, type InputSource } from '../bus';
import { getState } from '../store';
import type { BankIndex, ButtonControlId, ContinuousControlId, ControlId } from '../types';
import { runCommand } from './commands';
import { useLive } from './live';
import { getParam, PARAMS, setParam } from './params';

export const isButton = (id: ControlId): id is ButtonControlId => !id.includes(':');

interface Takeover {
  /** Last hardware position, 0..1. */
  hw: number;
  /** True while the hardware has not reached the on-screen value yet, so moving it changes nothing. */
  waiting: boolean;
  last?: number;
  target: string;
}
const takeover = new Map<ControlId, Takeover>();
export const takeoverOf = (id: ControlId): Readonly<Takeover> | undefined => takeover.get(id);
export const resetTakeover = () => takeover.clear();

const NEAR = 0.035;

/** A knob or fader moved. value 0..1. Hardware goes through soft takeover, the screen does not. */
export function moveControl(id: ContinuousControlId, value: number, source: InputSource): void {
  const bank = Number(id.slice(3)) as BankIndex;
  const bankKey = id[0] === 'K' ? 'knobBank' : 'faderBank';
  const live = useLive.getState();
  if (live[bankKey] !== bank) useLive.setState({ [bankKey]: bank });

  const { project, settings, trackId } = getState();
  const target = project.controls[id];
  if (live.testing || live.captured || target.type === 'none') { bus.emit('control', { id, value, source }); return; }
  const key = target.type === 'param' ? target.param + '|' + (target.param.startsWith('track.') ? target.trackId ?? trackId : '') : 'cmd:' + target.command;
  const before = takeover.get(id);
  const prev = before?.target === key ? before : undefined;
  if (target.type === 'command') {
    if (before && before.hw < 0.5 && value >= 0.5) runCommand(target.command);
    takeover.set(id, { hw: value, waiting: false, target: key });
    bus.emit('control', { id, value, source });
    return;
  }
  const now = getParam(target.param, target.trackId);
  let grabbed = source !== 'midi' || !settings.softTakeover || Math.abs(value - now) <= NEAR;
  if (!grabbed && prev) {
    const following = !prev.waiting && prev.last !== undefined && Math.abs(prev.last - now) < 0.001;
    grabbed = following || (prev.hw - now) * (value - now) <= 0;
  }
  if (grabbed) setParam(target.param, value, target.trackId);
  if (source === 'midi') takeover.set(id, { hw: value, waiting: !grabbed, last: grabbed ? getParam(target.param, target.trackId) : undefined, target: key });
  bus.emit('control', { id, value, source });
}

export function pressControl(id: ButtonControlId, source: InputSource): void {
  bus.emit('control', { id, value: 1, source });
  if (useLive.getState().testing || useLive.getState().captured) return;
  const target = getState().project.controls[id];
  if (target.type === 'command') runCommand(target.command);
  else if (target.type === 'param') {
    // A button on a continuous parameter flips between neutral and full.
    const { neutral } = PARAMS[target.param];
    setParam(target.param, getParam(target.param, target.trackId) > 0.99 ? neutral : 1, target.trackId);
  }
}
export const releaseControl = (id: ButtonControlId, source: InputSource): void => bus.emit('control', { id, value: 0, source });
