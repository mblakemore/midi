/** Otto the octopus and his guests. Units: a guest is about 100 tall, standing behind the counter at y = 0. */
import { clamp, ease, glow, lerp, mixHex } from '../../kit/draw';
import { box, down, line, oval } from './art';
import type { Guest } from './logic';
type G = CanvasRenderingContext2D;
const TAU = Math.PI * 2, dip = (beat: number) => Math.pow(1 - (((beat % 1) + 1) % 1), 2);

export interface GuestPose { t: number; beat: number; /** -1 furious .. 1 delighted. */ mood: number; /** 0..1 just after a reaction. */ react: number; eating: number; /** Dancing with the band. */ groove: number; waiting: boolean }
interface Face { x: number; y: number; r: number; gap: number; skin?: string }
function face(g: G, p: GuestPose, f: Face, o: { brow?: string; blush?: boolean; lash?: boolean } = {}): void {
  const { x, y, r, gap } = f, happy = p.mood > 0.45, cross = p.mood < -0.3, blink = p.t % 3.9 < 0.11, chew = p.eating > 0 ? Math.sin(p.t * 16) : 0;
  for (const s of [-1, 1]) {
    const ex = x + s * gap;
    if (happy && p.react > 0.05) { g.strokeStyle = '#2a1626'; g.lineWidth = r * 0.4; g.lineCap = 'round'; g.beginPath(); g.arc(ex, y + r * 0.2, r * 0.8, Math.PI * 1.1, Math.PI * 1.9); g.stroke(); }
    else if (blink) { g.strokeStyle = '#2a1626'; line(g, r * 0.35, ex - r * 0.7, y, ex + r * 0.7, y); }
    else { g.fillStyle = '#ffffff'; oval(g, ex, y, r, r * (cross ? 0.75 : 1.1)); g.fillStyle = '#2a1626'; oval(g, ex + (p.waiting ? 0 : -r * 0.2), y + r * 0.2, r * 0.5, r * 0.6); g.fillStyle = '#ffffff'; oval(g, ex - r * 0.2, y - r * 0.1, r * 0.18); }
    g.strokeStyle = o.brow ?? '#4a2a2a'; const lift = happy ? -r * 0.6 : 0; line(g, r * 0.38, ex - s * r * 0.9, y - r * (cross ? 1.1 : 1.7) + lift, ex + s * r * 0.8, y - r * (cross ? 1.9 : 1.7) + lift);
    if (o.lash) { g.strokeStyle = '#2a1626'; line(g, r * 0.24, ex + s * r * 0.8, y - r * 0.6, ex + s * r * 1.4, y - r); }
    if (o.blush || happy) { g.fillStyle = 'rgb(255 110 130 / 0.35)'; oval(g, ex + s * r * 0.8, y + r * 1.9, r * 0.9, r * 0.55); }
  }
  const my = y + r * 2.7; g.strokeStyle = g.fillStyle = '#4a1426';
  if (p.eating > 0) { oval(g, x, my, r * 0.9, r * (0.4 + chew * 0.25)); g.fillStyle = 'rgb(255 255 255 / 0.25)'; oval(g, x + r * 2.1, my - r * 0.4, r * (0.8 + chew * 0.2), r * 0.7); }
  else if (happy) { g.beginPath(); g.moveTo(x - r * 1.6, my - r * 0.5); g.quadraticCurveTo(x, my + r * (1.6 + p.react * 1.2), x + r * 1.6, my - r * 0.5); g.closePath(); g.fill(); g.fillStyle = '#ff7a93'; oval(g, x, my + r * 0.5, r * 0.7, r * 0.35); }
  else { g.lineWidth = r * 0.4; g.lineCap = 'round'; g.beginPath(); g.moveTo(x - r * 1.1, my + (cross ? r * 0.5 : 0)); g.quadraticCurveTo(x, my + (cross ? -r * 0.8 : r * 0.5 * (0.5 + p.mood)), x + r * 1.1, my + (cross ? r * 0.5 : 0)); g.stroke(); }
}
type Draw = (g: G, p: GuestPose) => void;
/** Shoulders and arms that lean on the counter or clap. */
function body(g: G, p: GuestPose, w: number, top: number, a: string, b: string, skin: string): void {
  g.fillStyle = down(g, top, 20, a, b); g.beginPath(); g.moveTo(-w, 24); g.bezierCurveTo(-w * 1.05, top + 14, -w * 0.5, top, 0, top); g.bezierCurveTo(w * 0.5, top, w * 1.05, top + 14, w, 24); g.fill();
  const clap = p.mood > 0.45 ? p.react : 0, gap = clap ? 6 + Math.abs(Math.sin(p.t * 13)) * 13 : 0; g.strokeStyle = b;
  for (const s of [-1, 1]) { const hx = clap ? s * gap : s * w * 0.6, hy = clap ? -16 : 2 - (p.waiting ? dip(p.beat + 0.5) * 5 * (s > 0 ? 1 : 0) : 0); line(g, w * 0.32, s * w * 0.85, top + 26, s * w * 1.02, 4, hx, hy); g.fillStyle = skin; oval(g, hx, hy, w * 0.2, w * 0.17); }
}
const trucker: Draw = (g, p) => {
  body(g, p, 40, -38, '#d8452f', '#8f2a2a', '#f0b08a'); g.strokeStyle = 'rgb(0 0 0 / 0.2)'; for (const x of [-20, 0, 20]) line(g, 3, x, -34, x, 20); g.fillStyle = '#f0b08a'; box(g, -12, -48, 24, 16, 6); oval(g, 0, -66, 28, 27); oval(g, -28, -64, 6, 8); oval(g, 28, -64, 6, 8);
  g.fillStyle = '#7a4326'; g.beginPath(); g.moveTo(-28, -62); g.bezierCurveTo(-28, -30, 28, -30, 28, -62); g.quadraticCurveTo(18, -50, 0, -56); g.quadraticCurveTo(-18, -50, -28, -62); g.fill(); g.fillStyle = '#e59a76'; oval(g, 0, -61, 7, 6); face(g, p, { x: 0, y: -71, r: 5, gap: 11 }, { brow: '#7a4326' });
  g.fillStyle = '#2f6fd1'; g.beginPath(); g.moveTo(-29, -80); g.bezierCurveTo(-28, -104, 28, -104, 29, -80); g.fill(); box(g, -42, -84, 56, 7, 4); g.fillStyle = '#fff'; oval(g, 4, -91, 8, 7); g.fillStyle = '#d8452f'; box(g, 0, -92, 8, 3, 1);
};
const granny: Draw = (g, p) => {
  body(g, p, 32, -32, '#9b7be0', '#6547a8', '#f6cdb0'); g.fillStyle = '#fff'; for (let i = 0; i < 7; i++) oval(g, -18 + i * 6, -29 + Math.abs(i - 3) * -1.4 + 5, 3.4); g.fillStyle = '#e6e2ee'; oval(g, 0, -80, 14); for (let i = 0; i < 9; i++) { const a = Math.PI + (i / 8) * Math.PI; oval(g, Math.cos(a) * 24, -56 + Math.sin(a) * 22, 9.4); } g.fillStyle = '#f6cdb0'; oval(g, 0, -53, 23, 22); face(g, p, { x: 0, y: -57, r: 4.4, gap: 9.5 }, { brow: '#c9c2d8', blush: true });
  g.strokeStyle = '#ffd35c'; g.lineWidth = 2; for (const s of [-1, 1]) { g.beginPath(); g.arc(s * 9.5, -56, 8, 0, TAU); g.stroke(); } line(g, 2, -1.6, -57, 1.6, -57); g.fillStyle = '#ff7a93'; oval(g, 0, -92, 5); 
};
const skater: Draw = (g, p) => {
  body(g, p, 30, -34, '#2fd0b0', '#157a72', '#b87850'); g.fillStyle = '#b87850'; box(g, -8, -44, 16, 14, 5); oval(g, 0, -62, 23, 24); g.fillStyle = '#ff5cc8'; g.beginPath(); g.moveTo(-24, -66); g.bezierCurveTo(-28, -98, 20, -104, 27, -76); g.bezierCurveTo(14, -84, 6, -72, -8, -78); g.quadraticCurveTo(-16, -74, -24, -66); g.fill();
  face(g, p, { x: -1, y: -64, r: 4.6, gap: 9 }, { brow: '#5a2a4a' }); g.strokeStyle = '#25203a'; g.lineWidth = 6; g.beginPath(); g.arc(0, -66, 27, Math.PI * 1.06, Math.PI * 1.94); g.stroke(); g.fillStyle = '#ffe14d'; for (const s of [-1, 1]) box(g, s * 26 - 6, -70, 12, 19, 6);
};
const lovers: Draw = (g, p) => {
  for (const s of [-1, 1]) { g.save(); g.translate(s * 21, s > 0 ? -3 : 0); g.rotate(-s * (0.07 + 0.04 * Math.sin(p.beat * Math.PI))); g.scale(0.84, 0.84); const a = s > 0; body(g, { ...p, waiting: false }, 27, -34, a ? '#e8486e' : '#34406e', a ? '#8f1f46' : '#1b2348', a ? '#8a5638' : '#f3c3a0'); if (!a) { g.fillStyle = '#fff'; g.beginPath(); g.moveTo(-8, -33); g.lineTo(8, -33); g.lineTo(0, -10); g.fill(); g.fillStyle = '#e8486e'; oval(g, -4, -29, 4, 3); oval(g, 4, -29, 4, 3); } if (a) { g.fillStyle = '#2a1626'; oval(g, 3, -62, 30, 32); box(g, 13, -66, 20, 44, 10); } g.fillStyle = a ? '#8a5638' : '#f3c3a0'; oval(g, 0, -60, 22, 23); g.fillStyle = a ? '#2a1626' : '#8a4a22'; g.beginPath(); g.moveTo(-23, -62); g.bezierCurveTo(-22, -92, 24, -92, 23, -62); g.quadraticCurveTo(10, -80, -8, -76); g.fill(); face(g, p, { x: s * -2, y: -60, r: 4.2, gap: 8.4 }, { blush: true, lash: a }); g.restore(); }
  const k = 0.8 + dip(p.beat) * 0.3 * (0.5 + p.mood / 2); g.fillStyle = p.mood < -0.3 ? '#6b6480' : '#ff5c8a'; g.save(); g.translate(0, -100); g.scale(k, k); g.beginPath(); g.moveTo(0, 9); g.bezierCurveTo(-20, -5, -9, -18, 0, -7); g.bezierCurveTo(9, -18, 20, -5, 0, 9); g.fill(); g.restore();
};
const robot: Draw = (g, p) => {
  g.fillStyle = down(g, -40, 20, '#b8c4d9', '#6f7c98'); box(g, -30, -38, 60, 62, 10); g.fillStyle = '#26304a'; box(g, -18, -28, 36, 18, 4); for (let i = 0; i < 6; i++) { const h = 3 + 10 * Math.abs(Math.sin(p.beat * Math.PI + i * 1.2)) * (0.3 + p.groove * 0.7); g.fillStyle = ['#3ddc97', '#ffe14d', '#ff5c79'][Math.floor(i / 2)]; g.fillRect(-15 + i * 5.4, -12 - h, 3.8, h); }
  g.fillStyle = '#8794b0'; box(g, -6, -47, 12, 12, 2); g.fillStyle = down(g, -88, -42, '#d5deee', '#8f9dba'); box(g, -31, -88, 62, 44, 12); g.fillStyle = '#17203a'; box(g, -24, -80, 48, 28, 8); const c = p.mood > 0.45 ? '#3ddc97' : p.mood < -0.3 ? '#ff5c79' : '#5ce1ff'; g.fillStyle = g.strokeStyle = c;
  for (const s of [-1, 1]) if (p.mood > 0.45 && p.react > 0) line(g, 3, s * 11 - 5, -68, s * 11, -74, s * 11 + 5, -68); else oval(g, s * 11, -70, 4.4, p.t % 3 < 0.1 ? 0.8 : 5); if (p.eating > 0) box(g, -8, -61, 16, 2 + 3 * Math.abs(Math.sin(p.t * 16)), 1); else line(g, 2.6, -8, p.mood < -0.3 ? -57 : -60, 0, p.mood < -0.3 ? -60 : -57, 8, p.mood < -0.3 ? -57 : -60);
  g.strokeStyle = '#8794b0'; line(g, 3, 0, -88, 0, -101); g.fillStyle = dip(p.beat) > 0.4 ? '#ffe14d' : '#a5823a'; oval(g, 0, -104, 5.4); g.strokeStyle = '#8f9dba'; for (const s of [-1, 1]) { const y = p.mood > 0.45 && p.react ? -52 - Math.abs(Math.sin(p.t * 12)) * 12 : 3; line(g, 9, s * 30, -26, s * 42, -10, s * 37, y); g.fillStyle = '#5b6885'; oval(g, s * 37, y, 7); }
};
const cat: Draw = (g, p) => {
  const c = '#ff9f45', dark = '#c96a1f'; g.strokeStyle = c; g.lineWidth = 9; g.lineCap = 'round'; g.beginPath(); g.moveTo(24, 14); g.bezierCurveTo(56, 6, 38 + Math.sin(p.beat * Math.PI) * 9, -28, 52 + Math.sin(p.beat * Math.PI) * 9, -44); g.stroke(); body(g, p, 27, -30, c, dark, '#fff1dd');
  g.fillStyle = c; for (const s of [-1, 1]) { g.beginPath(); g.moveTo(s * 24, -56); g.lineTo(s * 24, -88); g.lineTo(s * 6, -72); g.fill(); } g.fillStyle = '#ffb3c0'; for (const s of [-1, 1]) { g.beginPath(); g.moveTo(s * 21, -62); g.lineTo(s * 21, -80); g.lineTo(s * 11, -71); g.fill(); } g.fillStyle = c; oval(g, 0, -53, 29, 24); g.strokeStyle = dark; for (const x of [-6, 0, 6]) line(g, 3, x, -76, x * 0.8, -68); g.fillStyle = '#fff1dd'; oval(g, 0, -43, 15, 11);
  face(g, p, { x: 0, y: -56, r: 5.4, gap: 12 }, { brow: c }); g.fillStyle = '#ff7a93'; oval(g, 0, -47, 3.4, 2.6); g.strokeStyle = '#fff6ea'; for (const s of [-1, 1]) for (const y of [-3, 2]) line(g, 1.4, s * 14, -46 + y, s * 36, -48 + y * 2); g.fillStyle = '#4d8dff'; box(g, -17, -31, 34, 7, 3); g.fillStyle = '#ffe14d'; oval(g, 0, -23, 5);
};
const critic: Draw = (g, p) => {
  body(g, p, 34, -46, '#2b2440', '#120e22', '#f2d9cc'); g.fillStyle = '#fff'; for (let i = 0; i < 9; i++) oval(g, -20 + i * 5, -41 + Math.abs(i - 4) * -1.2 + 5, 3.8); g.fillStyle = '#f2d9cc'; box(g, -7, -62, 14, 20, 5); oval(g, 0, -84, 21, 27); g.fillStyle = '#e9e6f5'; g.beginPath(); g.moveTo(-23, -80); g.bezierCurveTo(-44, -128, 40, -146, 27, -82); g.bezierCurveTo(22, -106, -4, -100, -10, -106); g.quadraticCurveTo(-20, -98, -23, -80); g.fill(); g.strokeStyle = '#b9b3d4'; g.lineWidth = 2; g.beginPath(); g.moveTo(-14, -112); g.quadraticCurveTo(4, -130, 20, -108); g.stroke();
  face(g, p, { x: 0, y: -86, r: 4.6, gap: 9.4 }, { brow: '#4a3f6b', lash: true }); g.strokeStyle = '#ffd35c'; g.lineWidth = 2; g.beginPath(); g.arc(9.4, -85.6, 8, 0, TAU); g.stroke(); g.beginPath(); g.moveTo(16, -81); g.quadraticCurveTo(26, -60, 20, -40); g.stroke(); g.fillStyle = '#e8344f'; for (const s of [-1, 1]) oval(g, s * 21, -74, 3, 4.6);
  // The notebook.
  g.save(); g.translate(29, -8); g.rotate(-0.12); g.fillStyle = '#e8344f'; box(g, -12, -20, 24, 30, 2); g.fillStyle = '#fffbe8'; box(g, -10, -18, 20, 26, 1); g.strokeStyle = '#9b93b8'; for (const y of [-12, -7, -2]) line(g, 1.2, -7, y, 6, y); g.strokeStyle = '#ffb52e'; line(g, 2.6, Math.sin(p.t * 8) * 3, -3, 9 + Math.sin(p.t * 8) * 3, -20); g.restore();
};
const drummer: Draw = (g, p) => {
  body(g, p, 32, -36, '#ffd23f', '#d1801f', '#7a4a30'); g.fillStyle = '#7a4a30'; box(g, -8, -46, 16, 14, 5); oval(g, 0, -64, 23, 24); g.fillStyle = '#2a1a22'; for (let i = 0; i < 9; i++) { const a = Math.PI * (0.98 + i * 0.13); oval(g, Math.cos(a) * 25, -70 + Math.sin(a) * 24, 11); } face(g, p, { x: 0, y: -64, r: 4.6, gap: 9 }, { brow: '#2a1a22' }); g.fillStyle = '#ff5cc8'; box(g, -25, -86, 50, 7, 3); const k = Math.abs(Math.sin(p.beat * Math.PI)); g.strokeStyle = '#ffe9c4'; for (const s of [-1, 1]) { const y = -20 - (s > 0 ? k : 1 - k) * 22; line(g, 4, s * 30, y + 10, s * 13, y - 12); }
};
export const GUESTS: Record<Guest, { draw: Draw; name: string }> = { trucker: { draw: trucker, name: 'Big Lou' }, granny: { draw: granny, name: 'Nana Pearl' }, skater: { draw: skater, name: 'Zip' }, lovers: { draw: lovers, name: 'Table for two' }, robot: { draw: robot, name: 'Unit 808' }, cat: { draw: cat, name: 'Biscuit' }, critic: { draw: critic, name: 'Madame Staccato' }, drummer: { draw: drummer, name: 'Coco' } };

/* ---------- Otto ---------- */
export interface ChefPose { t: number; beat: number; /** -1..1 */ mood: number; surprise: number; fire: number; mess: number; messColor: string; look: number; cheer: number }
/** Head and hat; tentacles are drawn by arm(). Stands on y = 0. */
export function chef(g: G, p: ChefPose, lit: boolean): void {
  const d = dip(p.beat) * 6, sq = 1 + dip(p.beat) * 0.05, wob = Math.sin(p.beat * Math.PI) * 0.045;
  g.save(); g.translate(0, -p.cheer * Math.abs(Math.sin(p.t * 8)) * 12); g.rotate(wob); g.translate(0, d); g.scale(sq, 1 / sq);
  if (lit) { if (p.fire > 0) { const f = p.fire; for (let i = 0; i < 5; i++) { const x = -22 + i * 11, h = (30 + 16 * Math.sin(p.t * 15 + i * 2)) * f; for (const [k, c] of [[1, '#ff5a1f'], [0.6, '#ffc24d'], [0.3, '#fff6cf']] as const) { g.fillStyle = c; g.beginPath(); g.moveTo(x - 9 * k, -146); g.quadraticCurveTo(x - 10 * k, -146 - h * 0.5 * k, x, -146 - h * k * 1.3); g.quadraticCurveTo(x + 10 * k, -146 - h * 0.5 * k, x + 9 * k, -146); g.fill(); } } g.globalCompositeOperation = 'lighter'; glow(g, 0, -160, 90, '#ff7a2e', 0.6 * f); g.globalCompositeOperation = 'source-over'; } g.restore(); return; }
  g.fillStyle = down(g, -118, 6, '#ff9dbb', '#d1487f'); g.beginPath(); g.moveTo(-46, 8); g.bezierCurveTo(-60, -22, -58, -114, 0, -116); g.bezierCurveTo(58, -114, 60, -22, 46, 8); g.quadraticCurveTo(0, 20, -46, 8); g.fill();
  g.fillStyle = 'rgb(255 255 255 / 0.22)'; oval(g, -28, -84, 11, 19, 0.35); g.fillStyle = 'rgb(160 40 96 / 0.35)'; for (const [x, y, r] of [[36, -78, 6], [43, -60, 4], [31, -94, 3.6], [-43, -38, 5]]) oval(g, x, y, r);
  // Neckerchief.
  g.fillStyle = '#ffe066'; g.beginPath(); g.moveTo(-46, -8); g.quadraticCurveTo(0, 14, 46, -8); g.lineTo(45, 4); g.quadraticCurveTo(0, 26, -45, 4); g.fill(); g.beginPath(); g.moveTo(-6, 10); g.lineTo(-17, 31); g.lineTo(2, 23); g.lineTo(15, 31); g.lineTo(7, 10); g.fill();
  // Face.
  const o = p.surprise, blink = p.t % 4.3 < 0.12 && !o, happy = p.mood > 0.5 && !o;
  for (const s of [-1, 1]) { const x = s * 19, y = -56; if (happy) { g.strokeStyle = '#3a1030'; g.lineWidth = 5; g.lineCap = 'round'; g.beginPath(); g.arc(x, y + 4, 9.5, Math.PI * 1.12, Math.PI * 1.88); g.stroke(); } else if (blink) { g.strokeStyle = '#3a1030'; line(g, 4, x - 9, y, x + 9, y); } else { g.fillStyle = '#ffffff'; oval(g, x, y, 13 + o * 4, 15 + o * 5); g.fillStyle = '#3a1030'; oval(g, x + p.look * 5, y + 2, 6.4 - o * 2, 8 - o * 2.4); g.fillStyle = '#ffffff'; oval(g, x + p.look * 5 - 2.4, y - 2, 2.4); } g.strokeStyle = '#8f1f58'; line(g, 5, x - s * 11, y - 22 - o * 7 - (happy ? 4 : 0), x + s * 10, y - (p.mood < -0.2 ? 30 : 23) - o * 9); }
  g.fillStyle = '#5a1430'; if (o > 0.2) oval(g, 0, -28, 8 + o * 3, 9 + o * 5); else if (p.mood < -0.2) { g.strokeStyle = '#5a1430'; g.lineWidth = 4; g.beginPath(); for (let i = 0; i <= 8; i++) g.lineTo(-13 + i * 3.3, -27 + (i % 2) * 4); g.stroke(); } else { g.beginPath(); g.moveTo(-15, -34); g.quadraticCurveTo(0, -14 + p.mood * 9, 15, -34); g.quadraticCurveTo(0, -28, -15, -34); g.fill(); }
  // The moustache has its own rhythm.
  const m = dip(p.beat + 0.5) * 3; g.fillStyle = '#4a1a3a'; for (const s of [-1, 1]) { g.beginPath(); g.moveTo(0, -42); g.bezierCurveTo(s * 9, -50, s * 22, -42, s * 28, -48 - m); g.bezierCurveTo(s * 26, -34, s * 10, -33, 0, -38); g.fill(); }
  if (p.mess > 0) { g.fillStyle = p.messColor; g.globalAlpha = clamp(p.mess * 2); for (const [x, y, r] of [[-22, -76, 15], [-8, -84, 12], [14, -74, 17], [27, -58, 10], [-30, -56, 9], [2, -66, 13]]) oval(g, x, y + (1 - p.mess) * 12, r, r * 0.86); for (const [x, l] of [[-24, 24], [12, 34], [26, 18]]) box(g, x - 4, -72, 8, l + (1 - p.mess) * 18, 4); g.globalAlpha = 1; }
  // The hat.
  g.save(); g.translate(0, -110 - o * 14); g.rotate(-0.09 - wob * 2); const burnt = p.fire > 0 ? '#8a7a78' : '#ffffff'; g.fillStyle = burnt; for (const [x, y, r] of [[-23, -30, 18], [0, -40, 22], [24, -30, 18]]) oval(g, x, y, r); g.fillStyle = down(g, -32, 6, burnt, mixHex(burnt, '#b9b3d4', 0.6)); box(g, -31, -28, 62, 33, 6); g.strokeStyle = 'rgb(120 110 160 / 0.35)'; for (const x of [-16, 0, 16]) line(g, 2, x, -20, x, 0); g.fillStyle = '#ff6b35'; g.fillRect(-31, -3, 62, 6); g.restore();
  g.restore();
}
/** One arm from shoulder to tool. hit 0..1. */
export function arm(g: G, x0: number, y0: number, x1: number, y1: number, hit: number, s: number, bend: number, pad: number, color: string): void {
  const y = y1 - (pad < 0 ? 12 : lerp(46, 13, ease.out(hit))) * s, x = x1 + (1 - hit) * bend * 7 * s, cx = lerp(x0, x, 0.6) + bend * 20 * s, cy = Math.min(y0, y - 10 * s) - (pad < 0 ? 4 : 12 + (1 - hit) * 14) * s;
  g.lineCap = 'round'; g.strokeStyle = '#a82f66'; g.lineWidth = 19 * s; g.beginPath(); g.moveTo(x0, y0); g.quadraticCurveTo(cx, cy, x, y - 10 * s); g.stroke(); g.strokeStyle = '#f27aa6'; g.lineWidth = 15.5 * s; g.stroke(); g.strokeStyle = '#ffd0e0'; g.lineWidth = 4.4 * s; g.setLineDash([0.1, 9.5 * s]); g.stroke(); g.setLineDash([]);
  if (pad < 0) return;
  g.save(); g.translate(x, y); g.scale(s, s); g.rotate((1 - hit) * bend * 0.5);
  if (hit > 0.05) { g.globalCompositeOperation = 'lighter'; glow(g, 0, 8, 44, color, hit * 0.8); g.globalCompositeOperation = 'source-over'; }
  if (pad === 0) { g.fillStyle = '#d1487f'; box(g, -17, -13, 34, 27, 11); g.fillStyle = '#ff9dbb'; for (const k of [-10, 0, 10]) oval(g, k, 9, 6, 6); }
  else if (pad === 1) { g.fillStyle = '#8a5a35'; box(g, -5, -28, 10, 22, 4); g.fillStyle = '#e9eef7'; g.beginPath(); g.moveTo(-15, -8); g.lineTo(18, -8); g.lineTo(18, 9); g.quadraticCurveTo(2, 18, -15, 13); g.fill(); g.fillStyle = '#b4bfd4'; g.fillRect(-15, -8, 33, 4); oval(g, 12, -1, 2); }
  else if (pad === 2) { g.fillStyle = '#ff6b35'; box(g, -4, -32, 8, 20, 4); g.strokeStyle = '#dfe6f2'; for (const k of [11, 6, 1]) { g.lineWidth = 2.3; g.beginPath(); g.ellipse(0, 1, k, 14, 0, 0, TAU); g.stroke(); } }
  else if (pad === 3) { g.fillStyle = '#7a4a2c'; box(g, 14, -8, 26, 6, 3); g.fillStyle = '#2b2735'; g.beginPath(); g.moveTo(-23, -8); g.quadraticCurveTo(-18, 11, 0, 11); g.quadraticCurveTo(18, 11, 23, -8); g.fill(); g.fillStyle = '#6d6684'; oval(g, 0, -8, 23, 5); }
  else if (pad === 4) { g.fillStyle = '#7a4a2c'; box(g, -8, -21, 16, 32, 5); g.fillStyle = '#c99a5a'; oval(g, 0, -23, 9, 6); g.fillStyle = '#dfe6f2'; g.fillRect(-8, -7, 16, 4); }
  else if (pad === 5) { g.strokeStyle = '#c99a5a'; line(g, 5, 0, -26, 0, 4); g.fillStyle = '#e0b878'; oval(g, 0, 7, 8, 11); }
  else if (pad === 6) { g.strokeStyle = '#c7d0e2'; line(g, 4.6, 0, -30, 0, 2); g.fillStyle = '#c7d0e2'; g.beginPath(); g.arc(0, 3, 13, 0, Math.PI); g.fill(); g.fillStyle = '#ff8a3d'; oval(g, 0, 3, 11, 3); }
  else if (pad === 7) { g.fillStyle = '#aab6cc'; g.beginPath(); g.moveTo(-22, 8); g.quadraticCurveTo(0, -20, 22, 8); g.fill(); g.fillStyle = '#dfe6f2'; box(g, -24, 6, 48, 5, 2); g.fillStyle = '#2b2735'; oval(g, 0, -11, 5, 4); }
  g.restore();
}
