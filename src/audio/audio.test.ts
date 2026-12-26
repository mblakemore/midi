import { describe, expect, it } from 'vitest';
import { ceilingCurve, clamp, djFilter, panCompensation, rateSeconds, synthCutoff, velocityGain } from './dsp';
import { mp3Encode } from './mp3';
import { WavWriter } from './wav';

const bytes = (b: Blob) => new Promise<DataView>((done) => { const r = new FileReader(); r.onload = () => done(new DataView(r.result as ArrayBuffer)); r.readAsArrayBuffer(b); });

describe('dsp', () => {
  it('turns note values into seconds and survives bad tempos', () => {
    expect(rateSeconds('1/8', 120)).toBeCloseTo(0.25);
    expect(rateSeconds('1/8T', 120) * 3).toBeCloseTo(rateSeconds('1/4', 120) * 1);
    expect(Number.isFinite(rateSeconds('1/4', 0))).toBe(true);
    expect(clamp(NaN, 0, 1)).toBe(0);
  });
  it('leaves the DJ filter fully open in the middle and moves one way on each side', () => {
    expect(djFilter(0.5, 24000)).toEqual({ low: 24000, high: 0 });
    let last = Infinity;
    for (const v of [0.45, 0.3, 0.1, 0]) { const f = djFilter(v, 24000); expect(f.high).toBe(0); expect(f.low).toBeLessThan(last); last = f.low; }
    expect(djFilter(1, 24000).high).toBeCloseTo(9000);
  });
  it('is neutral at the default knob positions', () => {
    expect(synthCutoff(1, 22050)).toBe(22050); expect(panCompensation(0)).toBe(1); expect(velocityGain(1)).toBe(1);
  });
  it('never lets the safety curve pass the ceiling', () => {
    expect(Math.max(...ceilingCurve(0.9, 4))).toBeLessThanOrEqual(0.9);
  });
});

describe('files', () => {
  it('writes a valid 24-bit header and clamps overs', async () => {
    const w = new WavWriter(2, 48000, 24);
    w.push([Float32Array.of(2, -2, 0), Float32Array.of(0, 0, 0.5)]);
    const v = await bytes(w.finish());
    expect(v.getUint32(0)).toBe(0x52494646); expect(v.getUint32(4, true)).toBe(36 + 18);
    expect([v.getUint16(22, true), v.getUint32(24, true), v.getUint32(28, true), v.getUint16(32, true), v.getUint16(34, true), v.getUint32(40, true)]).toEqual([2, 48000, 288000, 6, 24, 18]);
    expect([v.getUint8(44), v.getUint8(45), v.getUint8(46)]).toEqual([255, 255, 127]);
  });
  it('keeps digital silence silent in 16 bit and pads odd files', async () => {
    const w = new WavWriter(1, 44100, 16);
    w.push([new Float32Array(100)]);
    const v = await bytes(w.finish());
    for (let i = 44; i < 244; i += 2) expect(v.getInt16(i, true)).toBe(0);
    const odd = new WavWriter(1, 44100, 24);
    odd.push([new Float32Array(1)]);
    expect((await bytes(odd.finish())).byteLength).toBe(48);
  });
  it('encodes MP3 frames for mono and stereo', () => {
    for (const n of [1, 2]) {
      const parts: Uint8Array<ArrayBuffer>[] = [], tone = Float32Array.from({ length: 44100 }, (_, i) => Math.sin(i / 16) * 0.5);
      expect([...mp3Encode(Array(n).fill(tone), 44100, 128, parts)].at(-1)).toBe(1);
      expect(parts[0][0]).toBe(0xff); expect(parts[0][1] & 0xe0).toBe(0xe0);
      expect(parts.reduce((a, p) => a + p.length, 0)).toBeGreaterThan(14000);
    }
  });
});
