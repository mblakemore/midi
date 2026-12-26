/**
 * The Starrypad's stored pad colours: pure encoding, no ports.
 * Protocol facts from the reverse-engineered spec at github.com/ingo-eichhorst/starrypad-interface (MIT), checked there on firmware V20210207.
 */
import { toRgb } from '../ui/common/color';

/** Index = the value the hardware stores. */
export const LEDS = [
  { name: 'Off', hex: '#1b1a22' }, { name: 'Red', hex: '#ff2f4f' }, { name: 'Green', hex: '#25e06a' }, { name: 'Blue', hex: '#2f6bff' },
  { name: 'Yellow', hex: '#ffdc2e' }, { name: 'Purple', hex: '#c13dff' }, { name: 'Cyan', hex: '#27e3f5' }, { name: 'White', hex: '#f7f7ff' },
] as const;
/** 48 pads (bank A, B, C; pad 1 first), each 0..7: the colour at rest and the colour while pressed. */
export interface Lights { idle: number[]; hit: number[] }
/** The 13 data blocks of the unit's whole setup, block 1 first. */
export type PadConfigDump = number[][];

export const BLOCK_SIZES = [12, 32, 32, 32, 32, 32, 32, 24, 24, 20, 20, 16, 16];
/** [block, first byte of hit, first byte of idle] per bank. */
const PLACES = [[10, 0, 12], [11, 0, 8], [12, 0, 8]] as const;
const HEAD = [0xf0, 0x43, 0x56];

export const requestDump = (): number[] => [...HEAD, 3, 0, 0xf7];
export const writeBlock = (index: number, data: number[]): number[] => [...HEAD, 2, 0, index + 1, ...data, 0xf7];
export const handshake = (a: number, b: number): number[] => [...HEAD, 5, a, b, 0xf7];
export const handshakeReply = (a: number, b: number): number[] => [...HEAD, 6, Math.trunc(((a + 3) * a + 10) / (b + 1)) & 127, Math.trunc(((b + 5) * b + 7) / (a + 2)) & 127, 0xf7];

/** One block of a dump, or null for any other message. index is 0-based. */
export function parseBlock(d: ArrayLike<number>): { index: number; data: number[] } | null {
  const a = Array.from(d);
  if (a.length < 8 || HEAD.some((v, i) => a[i] !== v) || a[3] !== 2 || a[4] !== 0 || a[a.length - 1] !== 0xf7) return null;
  return { index: a[5] - 1, data: a.slice(6, -1) };
}
/** Complete, the right shape, and colours in range. Anything else is a device we do not understand and must not write to. */
export function validDump(c: unknown): c is PadConfigDump {
  return Array.isArray(c) && c.length === BLOCK_SIZES.length
    && c.every((b, i) => Array.isArray(b) && b.length === BLOCK_SIZES[i] && b.every((v) => Number.isInteger(v) && v >= 0 && v <= 127))
    && PLACES.every(([block, hit, idle]) => [hit, idle].every((at) => (c as number[][])[block].slice(at, at + 8).every((v) => (v & 15) < 8 && v >> 4 < 8)));
}
export const sameDump = (a: PadConfigDump, b: PadConfigDump): boolean => JSON.stringify(a) === JSON.stringify(b);

export function lightsOf(c: PadConfigDump): Lights {
  const read = (at: 1 | 2) => PLACES.flatMap((p) => c[p[0]].slice(p[at], p[at] + 8).flatMap((v) => [v & 15, v >> 4]));
  return { hit: read(1), idle: read(2) };
}
/** A copy with only the colour bytes replaced. */
export function withLights(c: PadConfigDump, l: Lights): PadConfigDump {
  if (!validLights(l)) throw new Error('Bad colours');
  const next = c.map((b) => [...b]);
  PLACES.forEach(([block, hit, idle], bank) => {
    for (let i = 0; i < 8; i++) {
      const pad = bank * 16 + i * 2;
      next[block][hit + i] = l.hit[pad] | (l.hit[pad + 1] << 4);
      next[block][idle + i] = l.idle[pad] | (l.idle[pad + 1] << 4);
    }
  });
  return next;
}
const okSide = (v: unknown) => Array.isArray(v) && v.length === 48 && v.every((x) => Number.isInteger(x) && x >= 0 && x <= 7);
export const validLights = (l: Lights): boolean => okSide(l.idle) && okSide(l.hit);

/** The hardware colour that looks closest. Goes by hue, because that is what the eye sees on a glowing pad. */
export function nearestLed(hex: string): number {
  const [r, g, b] = toRgb(hex).map((v) => v / 255);
  const max = Math.max(r, g, b), span = max - Math.min(r, g, b);
  if (max < 0.16) return 0;
  if (span / max < 0.24) return 7;
  const hue = (60 * (max === r ? (g - b) / span : max === g ? 2 + (b - r) / span : 4 + (r - g) / span) + 360) % 360;
  return hue < 28 || hue >= 336 ? 1 : hue < 70 ? 4 : hue < 165 ? 2 : hue < 200 ? 6 : hue < 245 ? 3 : 5;
}
