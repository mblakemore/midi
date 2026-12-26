import { describe, expect, it } from 'vitest';
import { BLOCK_SIZES, handshakeReply, LEDS, lightsOf, nearestLed, parseBlock, validDump, withLights, writeBlock } from './padLights';

const dump = () => { const c = BLOCK_SIZES.map((n, i) => Array.from({ length: n }, (_, j) => (i < 10 ? (i * 7 + j) % 128 : 0))); c[10].splice(8, 4, 0x77, 0x21, 0x12, 0x01); return c; };
const lights = () => ({ idle: Array.from({ length: 48 }, (_, i) => i % 8), hit: Array.from({ length: 48 }, (_, i) => (i * 3) % 8) });

describe('pad lights', () => {
  it('answers the captured handshake', () => expect(handshakeReply(0x6b, 0x75).slice(4, 6)).toEqual([0x63, 0x03]));
  it('places pad 1 as captured from the real editor: hit green, idle blue', () => {
    const c = dump(); c[10] = [...Array(8).fill(0x11), 0x77, 0x21, 0x12, 0x01, 0x65, 0x65, 0x56, 0x56, 0x65, 0x65, 0x56, 0x56];
    const l = lightsOf(c); expect([l.hit[0], l.idle[0], l.idle[1]]).toEqual([1, 5, 6]);
    l.hit[0] = 2; l.idle[0] = 3;
    const next = withLights(c, l);
    expect(next[10][0]).toBe(0x12); expect(next[10][12]).toBe(0x63);
    expect(next[10].slice(1, 12)).toEqual(c[10].slice(1, 12));
  });
  it('round-trips every pad and touches nothing else', () => {
    const c = dump(), next = withLights(c, lights());
    expect(lightsOf(next)).toEqual(lights());
    expect(next.slice(0, 10)).toEqual(c.slice(0, 10)); expect(next[10].slice(8, 12)).toEqual(c[10].slice(8, 12));
    expect(validDump(next)).toBe(true);
  });
  it('parses blocks and refuses unknown shapes', () => {
    expect(parseBlock(writeBlock(12, Array(16).fill(1)))).toEqual({ index: 12, data: Array(16).fill(1) });
    expect(parseBlock([0x90, 36, 100])).toBeNull();
    expect(validDump(dump().slice(1))).toBe(false);
    const c = dump(); c[11][0] = 0x18; expect(validDump(c)).toBe(false);
    expect(() => withLights(dump(), { idle: Array(48).fill(8), hit: Array(48).fill(0) })).toThrow();
  });
  it('maps each hardware colour to itself and common colours sensibly', () => {
    LEDS.forEach((l, i) => expect(nearestLed(l.hex)).toBe(i));
    expect(['#ff8a3d', '#ffb347', '#94a3b8', '#22d3ee', '#8a4dff', '#4d6bff', '#a3e635', '#000000'].map(nearestLed)).toEqual([1, 4, 7, 6, 5, 3, 2, 0]);
  });
});
