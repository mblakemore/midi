/** Small colour helpers for themes and data-coloured controls. Hex in, hex out. */
export type RGB = [number, number, number];

export function toRgb(hex: string): RGB {
  let h = hex.trim().replace('#', '');
  if (h.length === 3) h = [...h].map((c) => c + c).join('');
  const n = /^[0-9a-f]{6}/i.test(h) ? parseInt(h.slice(0, 6), 16) : 0x808080;
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
export const toHex = (c: RGB): string => '#' + c.map((v) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, '0')).join('');
/** t = 0 gives a, t = 1 gives b. */
export function mix(a: string, b: string, t: number): string {
  const x = toRgb(a), y = toRgb(b);
  return toHex([0, 1, 2].map((i) => x[i] + (y[i] - x[i]) * t) as RGB);
}
export function luminance(hex: string): number {
  const [r, g, b] = toRgb(hex).map((v) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
/** WCAG contrast ratio, 1 to 21. */
export function contrast(a: string, b: string): number {
  const x = luminance(a), y = luminance(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}
/** The more readable of near-black and white on this colour. */
export const inkOn = (bg: string): string => (contrast(bg, '#ffffff') >= 4.5 || contrast(bg, '#ffffff') >= contrast(bg, '#120d1f') ? '#ffffff' : '#120d1f');
/** Moves fg towards white or black until it reaches the ratio on every background. */
export function readable(fg: string, bgs: string[], min = 4.5): string {
  const ok = (c: string) => bgs.every((b) => contrast(c, b) >= min);
  if (ok(fg)) return fg;
  const towards = luminance(bgs[0]) < 0.2 ? '#ffffff' : '#000000';
  for (let t = 0.05; t < 1; t += 0.05) { const c = mix(fg, towards, t); if (ok(c)) return c; }
  return towards;
}
