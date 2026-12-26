import { Mp3Encoder } from '@breezystack/lamejs';
import { clamp } from './dsp';

const BLOCK = 1152;
const toInt16 = (f: Float32Array): Int16Array => {
  const o = new Int16Array(f.length);
  for (let i = 0; i < f.length; i++) o[i] = Math.round(clamp(f[i], -1, 1) * 32767);
  return o;
};

/** Yields progress 0..1 and collects MP3 frames into parts. Used by the worker, and on the page when workers fail. */
export function* mp3Encode(channels: Float32Array[], sampleRate: number, kbps: number, parts: Uint8Array<ArrayBuffer>[]): Generator<number> {
  const stereo = channels.length > 1, total = channels[0].length;
  const encoder = new Mp3Encoder(stereo ? 2 : 1, sampleRate, kbps);
  const keep = (b: Uint8Array) => { if (b.length) parts.push(new Uint8Array(b)); };
  for (let i = 0, block = 0; i < total; i += BLOCK, block++) {
    const l = toInt16(channels[0].subarray(i, i + BLOCK));
    keep(stereo ? encoder.encodeBuffer(l, toInt16(channels[1].subarray(i, i + BLOCK))) : encoder.encodeBuffer(l));
    if (block % 64 === 63) yield Math.min(1, i / total);
  }
  keep(encoder.flush());
  yield 1;
}
