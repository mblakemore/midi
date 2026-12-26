/** The cast of the heist, drawn as silhouettes with moonlit edges. Units: a grown person is 100 high, feet at the origin, y grows downwards. */
import { alpha, clamp, glow, lerp } from '../../kit/draw';

export const NOIR = { ink: '#05060d', night: '#0b1022', blue: '#1b2748', haze: '#33456f', moon: '#cfdcff', gold: '#e8b04a', pale: '#ffe2a3', brass: '#a9752c', dark: '#3b2612', red: '#d7263d', hot: '#ff5c6c', steel: '#5b6680' };

type G = CanvasRenderingContext2D;
/** hip x y, lean, head tilt, left knee and foot, right knee and foot, left elbow and hand, right elbow and hand. */
export type Pose = readonly number[];
export const POSES = {
  stand: [0, -46, 0.03, 0, -5, -23, -7, 0, 6, -23, 7, 0, -10, -60, -8, -44, 12, -60, 9, -44],
  listen: [-2, -44, 0.2, 0.12, -9, -22, -13, 0, 9, -24, 5, 0, 10, -66, 24, -74, 18, -56, 28, -62],
  crouch: [-4, -27, 0.55, -0.35, -13, -16, -15, 0, 10, -22, 6, 0, -2, -36, 9, -26, 16, -40, 24, -30],
  jump: [0, -62, 0.28, -0.1, 12, -52, 2, -36, 18, -66, 24, -46, -16, -86, -26, -100, 20, -92, 32, -104],
  slide: [-14, -13, -1.02, 0.7, 6, -22, 14, -2, 14, -9, 36, -2, -30, -10, -42, -2, -22, -34, -10, -40],
  freeze: [0, -46, 0.06, 0.05, -4, -23, -12, 0, 9, -24, 13, 0, -14, -66, -20, -52, 15, -64, 22, -72],
  cheer: [0, -46, -0.05, -0.1, -6, -23, -9, 0, 7, -23, 9, 0, -14, -90, -18, -108, 14, -90, 20, -108],
  hold: [0, -46, 0.02, 0.1, -5, -23, -7, 0, 6, -23, 8, 0, 8, -58, 22, -66, 14, -58, 24, -64],
} satisfies Record<string, Pose>;
export type PoseName = keyof typeof POSES;
/** A stride, phase in turns. */
export function runPose(phase: number, stride = 1): Pose {
  const a = phase * Math.PI * 2, leg = (p: number) => { const s = Math.sin(p), c = Math.cos(p); return [s * 12 * stride + 4, -24 - Math.max(0, c) * 7, s * 21 * stride - Math.max(0, c) * 9 * stride, -Math.max(0, c) * 15 * stride]; };
  const l = leg(a), r = leg(a + Math.PI), k = Math.sin(a);
  return [0, -46 - Math.abs(Math.cos(a)) * 3 * stride, 0.1 + 0.16 * stride, -0.08, ...l, ...r, -k * 12, -62, -k * 16 + 10, -52, k * 12, -62, k * 16 + 10, -52];
}
export const mixPose = (a: Pose, b: Pose, t: number): Pose => a.map((v, i) => lerp(v, b[i], t));

const limb = (g: G, w: number, ...p: number[]) => { g.lineWidth = w; g.beginPath(); g.moveTo(p[0], p[1]); g.quadraticCurveTo(p[2], p[3], p[4], p[5]); g.stroke(); };

export interface ThiefLook { pose: Pose; face?: 1 | -1; t: number; /** Cloth and scarf streaming back, 0..1. */ wind?: number; rim?: string; rimSide?: 1 | -1; body?: string }
/** Fedora, long coat, crimson scarf. */
export function thief(g: G, x: number, y: number, height: number, o: ThiefLook): void {
  const p = o.pose, wind = o.wind ?? 0.15, s = height / 100, face = o.face ?? 1;
  const [hx, hy, lean, tilt] = p, sx = hx + Math.sin(lean) * 34, sy = hy - Math.cos(lean) * 34, nx = Math.cos(lean), ny = Math.sin(lean);
  const neckX = sx + Math.sin(lean) * 5, neckY = sy - Math.cos(lean) * 5, flap = Math.sin(o.t * 9) * 2.5 * wind;
  const body = (c: string) => {
    g.fillStyle = g.strokeStyle = c; g.lineCap = g.lineJoin = 'round';
    limb(g, 7.5, hx - 3, hy, p[4], p[5], p[6], p[7]); limb(g, 7.5, hx + 3, hy, p[8], p[9], p[10], p[11]);
    for (const [fx, fy] of [[p[6], p[7]], [p[10], p[11]]]) { g.beginPath(); g.ellipse(fx + 3.5, fy - 1.6, 7, 2.8, 0, 0, 7); g.fill(); }
    limb(g, 6.5, sx - nx * 6, sy - ny * 6 + 2, p[12], p[13], p[14], p[15]);
    // coat
    g.beginPath();
    g.moveTo(sx - nx * 11, sy - ny * 11 + 2);
    g.quadraticCurveTo(sx, sy - 6, sx + nx * 11, sy + ny * 11 + 2);
    g.quadraticCurveTo(hx + 9, hy - 10, hx + 12 + Math.sin(lean) * 4, hy + 20 * Math.cos(lean));
    g.lineTo(hx + 1, hy + 14 * Math.cos(lean));
    g.quadraticCurveTo(hx - 8 - wind * 10, hy + 20 + flap, hx - 15 - wind * 26, hy + 23 - wind * 15 + flap * 2);
    g.quadraticCurveTo(hx - 9 - wind * 6, hy - 8, sx - nx * 11, sy - ny * 11 + 2);
    g.fill();
    limb(g, 6.5, sx + nx * 6, sy + ny * 6 + 2, p[16], p[17], p[18], p[19]);
    for (const [ax, ay] of [[p[14], p[15]], [p[18], p[19]]]) { g.beginPath(); g.arc(ax, ay, 3.4, 0, 7); g.fill(); }
    // head and hat
    g.save(); g.translate(neckX, neckY); g.rotate(lean * 0.35 + tilt);
    g.beginPath(); g.ellipse(1, -7, 6.6, 8, 0.1, 0, 7); g.fill();
    g.beginPath(); g.moveTo(6.5, -9); g.lineTo(9.8, -5.4); g.lineTo(6, -3.6); g.fill(); // nose
    g.beginPath(); g.moveTo(-7, 2); g.lineTo(-3, -6); g.lineTo(-9, -5); g.fill(); // collar
    g.beginPath(); g.ellipse(1.5, -11.8, 14.5, 3, -0.12, 0, 7); g.fill();
    g.beginPath(); g.moveTo(-7.5, -11); g.quadraticCurveTo(-8.5, -22, -3, -22.5); g.quadraticCurveTo(1, -19.5, 4.5, -23); g.quadraticCurveTo(9.5, -22, 8.8, -12); g.fill();
    g.restore();
  };
  g.save(); g.translate(x, y); g.scale(s * face, s);
  const side = (o.rimSide ?? 1) * face;
  g.save(); g.translate(1.5 * side, -1.3); body(o.rim ?? NOIR.moon); g.restore();
  body(o.body ?? NOIR.ink);
  // hat band and scarf
  g.save(); g.translate(neckX, neckY); g.rotate(lean * 0.35 + tilt);
  g.strokeStyle = NOIR.red; g.lineWidth = 2.6; g.beginPath(); g.moveTo(-7.4, -13.4); g.quadraticCurveTo(1, -11.6, 8.6, -14.4); g.stroke();
  g.restore();
  g.fillStyle = NOIR.red; g.beginPath();
  const len = 18 + wind * 26, end = (k: number) => [neckX - len - Math.cos(o.t * 6 + k) * 2, neckY + 12 - wind * 14 + Math.sin(o.t * 7 + k) * (2 + wind * 5)];
  const [ex, ey] = end(0), [fx, fy] = end(1.1);
  g.moveTo(neckX + 7, neckY - 1); g.quadraticCurveTo(neckX - 2, neckY + 6, neckX - 7, neckY);
  g.quadraticCurveTo(neckX - len * 0.5, neckY - 2 + Math.sin(o.t * 8) * 3 * wind, ex, ey); g.lineTo(fx + 3, fy + 6);
  g.quadraticCurveTo(neckX - len * 0.5, neckY + 7 + Math.sin(o.t * 8) * 3 * wind, neckX - 5, neckY + 5); g.quadraticCurveTo(neckX + 2, neckY + 8, neckX + 8, neckY + 3);
  g.fill();
  g.restore();
}

export interface GuardLook { t: number; face?: 1 | -1; /** Steps, in turns. */ walk?: number; stride?: number; /** 0..1 cheeks full and lips pursed. */ whistle?: number; /** -1 cross, 0 calm, 1 pleased. */ mood?: number; light?: string; lantern?: boolean; shadow?: boolean; look?: number }
/** Round, proud, moustached. A little vain about the whistle. */
export function guard(g: G, x: number, y: number, height: number, o: GuardLook): void {
  const s = height / 100, face = o.face ?? -1, a = (o.walk ?? 0) * Math.PI * 2, st = o.stride ?? 0, w = o.whistle ?? 0, mood = o.mood ?? 0, bob = -Math.abs(Math.sin(a)) * 2.4 * st + Math.sin(o.t * 2) * 0.5;
  g.save(); g.translate(x, y); g.scale(s * face, s); g.lineCap = g.lineJoin = 'round';
  const leg = (p: number) => { const f = Math.sin(p) * 10 * st, up = Math.max(0, Math.cos(p)) * 8 * st; return [f, -up]; };
  const [l, r] = [leg(a), leg(a + Math.PI)];
  const flat = (c: string) => {
    g.fillStyle = g.strokeStyle = c;
    limb(g, 11, -7, -34 + bob, -7 + l[0] * 0.4, -18, -8 + l[0], -4 + l[1]); limb(g, 11, 7, -34 + bob, 7 + r[0] * 0.4, -18, 7 + r[0], -4 + r[1]);
    for (const [fx, fy] of [[-8 + l[0], l[1]], [7 + r[0], r[1]]]) { g.beginPath(); g.ellipse(fx + 4, fy - 3, 9.5, 4.4, 0, 0, 7); g.fill(); }
    g.beginPath(); g.moveTo(-15, -66 + bob); g.bezierCurveTo(-24, -52 + bob, -23, -28 + bob, -13, -26 + bob); g.lineTo(13, -26 + bob); g.bezierCurveTo(29, -28 + bob, 27, -54 + bob, 14, -67 + bob); g.closePath(); g.fill();
    limb(g, 9, -12, -62 + bob, -23, -50 + bob, -17 - l[0] * 0.4, -38 + bob);
    limb(g, 9, 11, -62 + bob, 21, -53 + bob, 25, -48 + bob);
    g.beginPath(); g.ellipse(1, -77 + bob, 12, 12.5, 0, 0, 7); g.fill();
    // cap
    g.beginPath(); g.moveTo(-13, -84 + bob); g.quadraticCurveTo(-18, -97 + bob, -2, -98 + bob); g.quadraticCurveTo(17, -101 + bob, 15, -86 + bob); g.closePath(); g.fill();
    g.beginPath(); g.ellipse(9, -84.5 + bob, 13, 3, 0.08, 0, 7); g.fill();
  };
  if (o.shadow) { flat(o.light ?? NOIR.ink); g.restore(); return; }
  const light = o.light ?? NOIR.gold;
  g.save(); g.translate(1.6, -0.8); flat(alpha(light, 0.9)); g.restore();
  flat('#0b0d1a');
  // coat front, belt, buttons
  g.fillStyle = '#161b33'; g.beginPath(); g.moveTo(4, -66 + bob); g.bezierCurveTo(26, -54 + bob, 26, -30 + bob, 12, -27 + bob); g.lineTo(5, -27 + bob); g.closePath(); g.fill();
  g.fillStyle = NOIR.gold; for (let i = 0; i < 4; i++) { g.beginPath(); g.arc(9 + Math.sin(i * 0.8) * 3.4, -61 + i * 9 + bob, 1.7, 0, 7); g.fill(); }
  g.strokeStyle = '#2b1a10'; g.lineWidth = 4; g.beginPath(); g.moveTo(-18, -36 + bob); g.quadraticCurveTo(4, -31 + bob, 23, -37 + bob); g.stroke();
  g.fillStyle = NOIR.gold; g.fillRect(5, -38 + bob, 7, 6);
  // face
  const skin = '#d9975e', cheek = 1 + w * 0.35;
  g.fillStyle = skin; g.beginPath(); g.ellipse(4, -76 + bob, 8.6 * (1 + w * 0.08), 9.4, 0, 0, 7); g.fill();
  g.fillStyle = '#ecae74'; g.beginPath(); g.ellipse(12.5, -76.5 + bob, 4, 3.4, 0, 0, 7); g.fill();
  g.fillStyle = '#e07856'; g.beginPath(); g.ellipse(5 + w * 1.5, -72.5 + bob, 3.4 * cheek, 2.8 * cheek, 0, 0, 7); g.fill();
  const blink = (o.t % 3.7) < 0.12 ? 0.1 : 1, lx = (o.look ?? 0) * 1;
  g.fillStyle = '#fff8e8'; g.beginPath(); g.ellipse(7.5, -80 + bob, 2.7, (2.7 - Math.max(0, mood) * 0.8) * blink, 0, 0, 7); g.fill();
  g.fillStyle = NOIR.ink; g.beginPath(); g.arc(8.6 + lx, -80 + bob, 1.3 * blink, 0, 7); g.fill();
  g.strokeStyle = '#3a1d10'; g.lineWidth = 2; g.beginPath(); g.moveTo(3.6, -84 + bob + Math.min(0, mood) * 1.5); g.lineTo(10.4, -84.2 + bob - mood * 1.6 - Math.min(0, mood) * 1.2); g.stroke();
  if (w > 0.1) { g.fillStyle = '#5a2016'; g.beginPath(); g.ellipse(13.4, -69.6 + bob, 1.4 + w * 1.2, 1.5 + w * 1.4, 0, 0, 7); g.fill(); }
  g.fillStyle = '#4a2512'; g.beginPath(); g.moveTo(3, -72.5 + bob - w); g.quadraticCurveTo(10, -76 + bob - w, 17.5, -72.5 + bob - w * 2 - mood); g.quadraticCurveTo(12, -69.5 + bob - w * 2, 8, -71 + bob - w); g.quadraticCurveTo(4, -69 + bob, 0.5, -71 + bob); g.closePath(); g.fill();
  g.fillStyle = '#141a33'; g.beginPath(); g.moveTo(-13, -85 + bob); g.quadraticCurveTo(-18, -97 + bob, -2, -98 + bob); g.quadraticCurveTo(17, -101 + bob, 15, -87 + bob); g.closePath(); g.fill();
  g.fillStyle = NOIR.ink; g.beginPath(); g.ellipse(9, -85 + bob, 13, 2.8, 0.08, 0, 7); g.fill();
  g.fillStyle = NOIR.gold; g.beginPath(); g.moveTo(7, -96 + bob); g.lineTo(10, -91 + bob); g.lineTo(7, -88.5 + bob); g.lineTo(4, -91 + bob); g.fill();
  if (o.lantern !== false) {
    const lxx = 26, lyy = -40 + bob + Math.sin(a) * st;
    g.strokeStyle = '#2b2118'; g.lineWidth = 1.6; g.beginPath(); g.arc(lxx, lyy - 4, 5, Math.PI, 0); g.stroke();
    g.fillStyle = '#2b2118'; g.fillRect(lxx - 5, lyy - 4, 10, 2.5); g.fillRect(lxx - 5.5, lyy + 10, 11, 3);
    g.fillStyle = NOIR.pale; g.fillRect(lxx - 4, lyy - 1.5, 8, 11.5);
    g.globalCompositeOperation = 'lighter'; glow(g, lxx, lyy + 4, 34 + Math.sin(o.t * 11) * 1.5, NOIR.gold, 0.75); glow(g, lxx, lyy + 4, 90, NOIR.gold, 0.22); g.globalCompositeOperation = 'source-over';
  }
  g.restore();
}

/** Brass dial with numbers, ticks and a grip. angle in radians, 0 = the zero at the top. */
export function dial(g: G, x: number, y: number, r: number, angle: number, o: { notches?: number; shine?: number; light?: string } = {}): void {
  const n = o.notches ?? 40, light = o.light ?? NOIR.moon;
  g.save(); g.translate(x, y);
  const rim = g.createLinearGradient(-r, -r, r, r); rim.addColorStop(0, '#f0c777'); rim.addColorStop(0.35, '#8e5f22'); rim.addColorStop(0.6, '#3b2612'); rim.addColorStop(1, '#c08a3a');
  g.fillStyle = rim; g.beginPath(); g.arc(0, 0, r, 0, 7); g.fill();
  g.fillStyle = '#0d101d'; g.beginPath(); g.arc(0, 0, r * 0.93, 0, 7); g.fill();
  const face = g.createRadialGradient(-r * 0.3, -r * 0.4, r * 0.1, 0, 0, r); face.addColorStop(0, '#2b3350'); face.addColorStop(1, '#090b16');
  g.fillStyle = face; g.beginPath(); g.arc(0, 0, r * 0.91, 0, 7); g.fill();
  g.save(); g.rotate(angle);
  g.strokeStyle = NOIR.pale; g.lineCap = 'butt';
  for (let i = 0; i < n; i++) {
    const big = i % 5 === 0; g.save(); g.rotate((i / n) * Math.PI * 2);
    g.globalAlpha = big ? 0.95 : 0.55; g.lineWidth = Math.max(1, r * (big ? 0.016 : 0.009)); g.beginPath(); g.moveTo(0, -r * 0.89); g.lineTo(0, -r * (big ? 0.77 : 0.82)); g.stroke();
    if (big && r > 46) { g.fillStyle = NOIR.pale; g.font = '700 ' + r * 0.105 + 'px Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(i), 0, -r * 0.68); }
    g.restore();
  }
  g.globalAlpha = 1;
  // knurled grip
  const grip = r * 0.46, k = 28;
  g.beginPath(); for (let i = 0; i <= k * 2; i++) { const q = (i / (k * 2)) * Math.PI * 2, d = grip * (i % 2 ? 1 : 0.93); g.lineTo(Math.cos(q) * d, Math.sin(q) * d); } g.closePath();
  g.fillStyle = '#6d4820'; g.fill();
  g.restore();
  const cap = g.createLinearGradient(-grip, -grip, grip, grip); cap.addColorStop(0, '#ffdf9a'); cap.addColorStop(0.4, '#b27c33'); cap.addColorStop(0.75, '#5a3a18'); cap.addColorStop(1, '#a3712e');
  g.fillStyle = cap; g.beginPath(); g.arc(0, 0, grip * 0.86, 0, 7); g.fill();
  g.strokeStyle = 'rgb(0 0 0 / 0.35)'; g.lineWidth = r * 0.012; for (const q of [0.72, 0.56, 0.4]) { g.beginPath(); g.arc(0, 0, grip * q, 0, 7); g.stroke(); }
  g.save(); g.rotate(angle); g.fillStyle = '#2b1a0c'; g.beginPath(); g.roundRect(-r * 0.035, -grip * 0.8, r * 0.07, grip * 0.62, r * 0.03); g.fill(); g.fillStyle = NOIR.pale; g.fillRect(-r * 0.012, -grip * 0.74, r * 0.024, grip * 0.4); g.restore();
  // a slow highlight, as on brushed metal
  g.globalCompositeOperation = 'lighter';
  const sheen = g.createConicGradient((o.shine ?? 0) + 0.6, 0, 0); for (const [at, a] of [[0, 0], [0.08, 0.2], [0.16, 0], [0.5, 0], [0.58, 0.16], [0.66, 0], [1, 0]]) sheen.addColorStop(at, alpha(light, a));
  g.fillStyle = sheen; g.beginPath(); g.arc(0, 0, r, 0, 7); g.fill();
  g.restore();
}

/** A light beam with a hot core. */
export function beam(g: G, x1: number, y1: number, x2: number, y2: number, color: string, power: number, w = 3): void {
  if (power <= 0.01) return;
  g.save(); g.globalCompositeOperation = 'lighter'; g.lineCap = 'round';
  for (const [k, a] of [[7, 0.1], [3.4, 0.22], [1.5, 0.6]]) { g.strokeStyle = alpha(color, a * clamp(power)); g.lineWidth = w * k; g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke(); }
  g.strokeStyle = alpha('#fff0f0', clamp(power)); g.lineWidth = w * 0.55; g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke();
  g.restore();
}
