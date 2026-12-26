/** Turns DSP recipes into the playable shapes in types.ts, with one shared render cache. */
import type { OneShotSynth } from '../types';
import { finish, type Sig, type Stereo } from './dsp';

export interface Shot {
  dur: number;
  draw: (sr: number, dur: number) => Sig | Stereo;
  /** Perceived level target; ambience sits lower than hits. */
  loud?: number;
  /** Length of the closing fade in seconds. */
  tail?: number;
}
export type Shots = Record<string, Shot>;

const CACHE_BYTES = 48 * 1024 * 1024;
const cache = new Map<string, AudioBuffer>();
let cacheSize = 0;
const bytes = (b: AudioBuffer): number => b.length * b.numberOfChannels * 4;

/** Renders once per key and sample rate; AudioBuffers may be shared between contexts. Oldest are dropped first. */
export function cached(ctx: BaseAudioContext, key: string, make: (sr: number) => Sig[]): AudioBuffer {
  const full = key + '@' + ctx.sampleRate;
  let b = cache.get(full);
  if (b) {
    cache.delete(full);
  } else {
    const ch = make(ctx.sampleRate);
    b = ctx.createBuffer(ch.length, ch[0].length, ctx.sampleRate);
    ch.forEach((c, i) => b!.getChannelData(i).set(c));
    cacheSize += bytes(b);
  }
  cache.set(full, b);
  for (const [k, old] of cache) {
    if (cacheSize <= CACHE_BYTES || k === full) break;
    cache.delete(k);
    cacheSize -= bytes(old);
  }
  return b;
}

export function shotSynth(key: string, s: Shot): OneShotSynth {
  return {
    duration: s.dur,
    render(ctx, out, t) {
      const src = ctx.createBufferSource();
      src.buffer = cached(ctx, key, (sr) => finish(s.draw(sr, s.dur), sr, s.loud, s.tail));
      src.connect(out);
      src.onended = () => src.disconnect();
      src.start(Math.max(t, ctx.currentTime));
    },
  };
}
