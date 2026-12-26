/** Everything that writes pad assignments. */
import { toast } from '../../bus';
import { makePad } from '../../defaults';
import { describeInstrument } from '../../instruments';
import { DRUM_PIECES } from '../../sounds/catalog';
import { getState } from '../../store';
import type { PadAction, PadConfig } from '../../types';

export const BANK_LETTERS = ['A', 'B', 'C'] as const;
export const padName = (pad: number) => 'Pad ' + ((pad % 16) + 1);

export const remember = (id: string) => {
  const { settings, setSettings } = getState();
  setSettings({ recentSounds: [id, ...settings.recentSounds.filter((x) => x !== id)].slice(0, 24) });
};

/** The sensible action for an instrument landing on a pad, keeping the current note where it makes sense. */
export function actionFor(pad: number, instrumentId: string, note?: number): { action: PadAction; patch: Partial<PadConfig> } {
  const { project } = getState();
  const m = describeInstrument(instrumentId, project);
  const { action: cur, mode } = project.pads[pad];
  const look = { label: undefined, emoji: undefined, color: m.color };
  if (m.kind === 'melodic') {
    const patch = { ...look, mode: mode === 'oneshot' ? ('gate' as const) : mode, chokeGroup: 0 };
    if (cur.type === 'chord') return { action: { ...cur, instrumentId }, patch };
    return { action: { type: 'note', instrumentId, note: note ?? (cur.type === 'note' ? cur.note : 60) }, patch };
  }
  const patch = { ...look, mode: mode === 'gate' && cur.type !== 'sound' ? ('oneshot' as const) : mode };
  if (m.kind === 'drumkit') {
    const n = note ?? 36 + (pad % 16);
    return { action: { type: 'sound', instrumentId, note: n }, patch: { ...patch, chokeGroup: DRUM_PIECES.find((d) => d.note === n)?.choke ?? 0 } };
  }
  return { action: { type: 'sound', instrumentId, note: note ?? 60 }, patch: { ...patch, chokeGroup: 0 } };
}

export function assignInstrument(pad: number, instrumentId: string, note?: number): void {
  const { action, patch } = actionFor(pad, instrumentId, note);
  getState().editPad(pad, { ...patch, action });
  remember(instrumentId);
  const m = describeInstrument(instrumentId, getState().project);
  if (m.kind === 'drumkit' && note === undefined) {
    toast(m.name + ' on ' + padName(pad), 'info', { label: 'Fill all 16 pads', run: () => fillKit(Math.floor(pad / 16), instrumentId) });
  }
}
export function fillKit(bank: number, kitId: string): void {
  getState().edit((p) => DRUM_PIECES.forEach((d, i) => {
    p.pads[bank * 16 + i] = makePad({ type: 'sound', instrumentId: kitId, note: d.note }, p.pads[bank * 16 + i].color, { chokeGroup: d.choke ?? 0 });
  }));
}
export function swapPads(a: number, b: number): void {
  if (a !== b) getState().edit((p) => { const t = p.pads[a]; p.pads[a] = p.pads[b]; p.pads[b] = t; });
}

let clipboard: PadConfig | null = null;
export const copyPad = (pad: number): void => { clipboard = getState().project.pads[pad]; };
export const hasCopied = (): boolean => clipboard !== null;
export const pastePad = (pad: number): void => { const c = clipboard; if (c) getState().edit((p) => { p.pads[pad] = structuredClone(c); }); };
export const clearPad = (pad: number): void => {
  getState().edit((p) => { p.pads[pad] = makePad(); });
  toast(padName(pad) + ' cleared', 'info', { label: 'Undo', run: () => getState().undo() });
};
