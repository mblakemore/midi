import type { ControlId, TriggerOptions } from './types';

export type InputSource = 'midi' | 'pointer' | 'keyboard' | 'learn' | 'repeat';

/** High-frequency events that must not go through React state. */
export interface BusEvents {
  'pad:down': { pad: number; velocity: number; source: InputSource; time: number }; // time = performance.now()
  'pad:up': { pad: number; source: InputSource };
  /** Continuous control, value 0..1; buttons send 1 on press and 0 on release. */
  control: { id: ControlId; value: number; source: InputSource };
  'midi:raw': { data: number[]; port: string; time: number; direction: 'in' | 'out' };
  /** Every voice started, for visuals and activity lights. */
  voice: TriggerOptions & { color?: string };
  /** Fired in sync with the sound, once per sixteenth. */
  step: { step: number; tick: number; patternId: string; songIndex: number };
  beat: { beat: number; bar: number };
  'transport:start': Record<string, never>;
  'transport:stop': Record<string, never>;
  /** Start the open lesson again from the top. */
  'lesson:restart': Record<string, never>;
  toast: { text: string; kind?: 'info' | 'success' | 'error' | 'fun'; action?: { label: string; run: () => void } };
}

type Handler<K extends keyof BusEvents> = (e: BusEvents[K]) => void;
const handlers = new Map<keyof BusEvents, Set<(e: never) => void>>();

export const bus = {
  on<K extends keyof BusEvents>(type: K, fn: Handler<K>): () => void {
    let set = handlers.get(type);
    if (!set) handlers.set(type, (set = new Set()));
    set.add(fn as (e: never) => void);
    return () => void set.delete(fn as (e: never) => void);
  },
  emit<K extends keyof BusEvents>(type: K, e: BusEvents[K]): void {
    handlers.get(type)?.forEach((fn) => {
      try { (fn as Handler<K>)(e); } catch (err) { console.error('bus handler failed: ' + type, err); }
    });
  },
};

export const toast = (text: string, kind: BusEvents['toast']['kind'] = 'info', action?: BusEvents['toast']['action']) =>
  bus.emit('toast', { text, kind, action });
