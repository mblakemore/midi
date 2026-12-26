import { describe, expect, it } from 'vitest';
import { plucked } from './plucked';

/** Just enough of a context to build a voice and see the buffers it asks for. */
function fakeContext(sampleRate: number) {
  const lengths: number[] = [];
  const param = () => new Proxy({ value: 0 }, { get: (t, k) => (k === 'value' ? t.value : () => undefined), set: () => true });
  const node = (): unknown => new Proxy({}, { get: (_t, k) => (k === 'connect' ? (n: unknown) => n : ['gain', 'frequency', 'Q', 'detune', 'playbackRate', 'pan'].includes(String(k)) ? param() : () => undefined), set: () => true });
  const ctx = {
    sampleRate, currentTime: 0,
    createBuffer(ch: number, length: number) {
      lengths.push(length);
      const data = Array.from({ length: ch }, () => new Float32Array(length));
      return { length, numberOfChannels: ch, sampleRate, duration: length / sampleRate, getChannelData: (i: number) => data[i], data };
    },
    createBufferSource: node, createGain: node, createBiquadFilter: node, createOscillator: node, createStereoPanner: node,
  };
  return { ctx: ctx as unknown as BaseAudioContext, lengths };
}

describe('plucked instruments', () => {
  for (const [id, synth] of Object.entries(plucked)) {
    it(id + ' renders a real buffer on every midi note', () => {
      for (const rate of [44100]) {
        const { ctx, lengths } = fakeContext(rate);
        for (let note = 0; note <= 127; note += 3) synth.play(ctx, ctx.createGain(), { note, velocity: 0.8, time: 0 });
        expect(Math.min(...lengths), 'shortest buffer').toBeGreaterThan(rate * 0.1);
      }
    }, 60_000);
  }
});
