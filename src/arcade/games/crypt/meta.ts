/** Crypt of Echoes: cabinet data and poster. Loaded with the hub, so no game code here. */
import type { GameMeta } from '../../types';
import { alpha, glow } from '../../kit/draw';

function poster(g: CanvasRenderingContext2D, w: number, h: number, t: number): void {
  const u = Math.min(w, h) / 200, cx = w / 2, floor = h * 0.84, flick = 0.9 + 0.07 * Math.sin(t * 9) + 0.05 * Math.sin(t * 23);
  const wall = g.createLinearGradient(0, 0, 0, h);
  wall.addColorStop(0, '#120b26'); wall.addColorStop(0.7, '#2b1a4a'); wall.addColorStop(1, '#0c0719');
  g.fillStyle = wall; g.fillRect(0, 0, w, h);
  // Stone courses, lit from the lantern.
  const bh = 17 * u, bw = 34 * u;
  for (let y = 0, row = 0; y < floor; y += bh, row++) for (let x = row % 2 ? -bw / 2 : 0; x < w; x += bw) {
    const d = Math.hypot(x + bw / 2 - cx * 0.72, y - floor + 40 * u) / (170 * u);
    g.fillStyle = alpha('#8d6bc9', Math.max(0.03, 0.26 - d * 0.2)); g.fillRect(x + 1.2 * u, y + 1.2 * u, bw - 2.4 * u, bh - 2.4 * u);
  }
  // The arch, and what waits in it.
  g.fillStyle = '#06030f'; g.beginPath(); g.moveTo(cx - 58 * u, floor); g.lineTo(cx - 58 * u, floor - 86 * u); g.arc(cx, floor - 86 * u, 58 * u, Math.PI, 0); g.lineTo(cx + 58 * u, floor); g.fill();
  g.strokeStyle = '#7a5cae'; g.lineWidth = 6 * u; g.stroke();
  const sy = floor - 92 * u + Math.sin(t * 1.3) * 4 * u;
  g.save(); g.translate(cx + 4 * u, sy); g.rotate(Math.sin(t * 0.9) * 0.05);
  g.globalCompositeOperation = 'lighter'; glow(g, 0, 0, 78 * u, '#3ddc97', 0.35); g.globalCompositeOperation = 'source-over';
  g.fillStyle = '#d9d2c0'; g.beginPath(); g.ellipse(0, -6 * u, 33 * u, 30 * u, 0, 0, 7); g.fill(); g.fillRect(-19 * u, 10 * u, 38 * u, 17 * u);
  const jaw = Math.max(0, Math.sin(t * 4.2)) * 6 * u;
  g.beginPath(); g.roundRect(-17 * u, 27 * u + jaw, 34 * u, 9 * u, 4 * u); g.fill();
  g.fillStyle = '#0a0614'; for (const s of [-1, 1]) { g.beginPath(); g.ellipse(s * 13 * u, -3 * u, 9.5 * u, 10.5 * u, s * 0.2, 0, 7); g.fill(); }
  g.beginPath(); g.moveTo(0, 6 * u); g.lineTo(-4 * u, 14 * u); g.lineTo(4 * u, 14 * u); g.fill();
  g.fillRect(-10 * u, 20 * u, 1.6 * u, 7 * u); g.fillRect(-1 * u, 20 * u, 1.6 * u, 7 * u); g.fillRect(8 * u, 20 * u, 1.6 * u, 7 * u);
  g.globalCompositeOperation = 'lighter'; for (const s of [-1, 1]) glow(g, s * 13 * u, -2 * u, 13 * u, '#3ddc97', 0.75 + 0.25 * Math.sin(t * 4.2));
  g.restore();
  // Runes on an arc: the rhythm you answer.
  g.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 7; i++) {
    const a = Math.PI * (1.12 + i * 0.127), on = Math.max(0, 1 - Math.abs(((t * 2.2) % 8) - i) * 1.3), x = cx + Math.cos(a) * 82 * u, y = floor - 84 * u + Math.sin(a) * 82 * u;
    if (i === 3) continue;
    glow(g, x, y, (9 + on * 13) * u, i % 2 ? '#3ddc97' : '#c79bff', 0.35 + on * 0.65);
  }
  g.globalCompositeOperation = 'source-over';
  const ground = g.createLinearGradient(0, floor, 0, h); ground.addColorStop(0, '#3b2759'); ground.addColorStop(1, '#0a0615');
  g.fillStyle = ground; g.fillRect(0, floor, w, h - floor);
  // The hero, small and brave, with a lantern.
  const hx = cx - 58 * u, hy = floor + 5 * u, step = Math.sin(t * 3) * 1.4 * u;
  g.fillStyle = '#0e0a20'; g.beginPath(); g.moveTo(hx - 15 * u, hy); g.quadraticCurveTo(hx - 13 * u, hy - 38 * u, hx, hy - 48 * u - step); g.quadraticCurveTo(hx + 12 * u, hy - 36 * u, hx + 13 * u, hy); g.fill();
  g.fillStyle = '#7446c9'; g.beginPath(); g.moveTo(hx - 9 * u, hy - 27 * u); g.quadraticCurveTo(hx - 3 * u, hy - 46 * u, hx + 1 * u, hy - 47 * u - step); g.quadraticCurveTo(hx + 11 * u, hy - 38 * u, hx + 9 * u, hy - 25 * u); g.fill();
  const lx = hx + 21 * u, ly = hy - 26 * u - step;
  g.strokeStyle = '#e8c98a'; g.lineWidth = 1.8 * u; g.beginPath(); g.moveTo(hx + 8 * u, hy - 24 * u); g.lineTo(lx, ly - 9 * u); g.stroke();
  g.fillStyle = '#fff1c2'; g.beginPath(); g.roundRect(lx - 5 * u, ly - 7 * u, 10 * u, 13 * u, 3 * u); g.fill();
  g.globalCompositeOperation = 'lighter'; glow(g, lx, ly, 105 * u * flick, '#ffab4d', 0.62); glow(g, lx, ly, 34 * u, '#ffe9a8', 0.9);
  for (let i = 0; i < 9; i++) { const p = (t * 0.11 + i * 0.37) % 1; glow(g, (i * 0.137 % 1) * w + Math.sin(t + i) * 6 * u, h * (1 - p), 2.6 * u, '#ffcf8a', Math.sin(p * Math.PI) * 0.8); }
  g.globalCompositeOperation = 'source-over';
}

export const meta: GameMeta = {
  id: 'crypt', title: 'Crypt of Echoes', tagline: 'Fight with rhythm. Cast with melody.', kind: 'game', emoji: '🗝️', color: '#9b5cff', color2: '#3ddc97', minutes: 4,
  story: 'Every monster down here attacks with a rhythm. Echo it and the blow bounces back. Between blows you strike on the beat, or play an old tune that everybody knows: down here, those are spells.',
  skills: ['Call and response', 'Playing real melodies', 'Rhythm memory'],
  controls: [
    { what: 'Pads', does: 'Bottom row drums: echo and strike. Middle rows: melody for spells. Top row: items' },
    { what: 'A', does: 'Next spell' },
    { what: 'B', does: 'Spell before' },
  ],
  levels: [
    { id: 'gate', name: 'The Gate', blurb: 'Light the lantern, learn to echo, wake the Doorkeeper.', emoji: '🏮' },
    { id: 'bones', name: 'The Bone Cellar', blurb: 'Rattlebones plays drums on his own ribs.', emoji: '💀' },
    { id: 'chapel', name: 'The Drowned Chapel', blurb: 'Three ghosts who only ever sing together.', emoji: '👻' },
    { id: 'throne', name: 'The Throne of Pipes', blurb: 'The Organ King has been practising for 400 years.', emoji: '👑' },
    { id: 'endless', name: 'The Bottomless Stair', blurb: 'How deep can you go? Every stair is a new room.', emoji: '🕳️', extra: true },
  ],
  achievements: [
    { id: 'kindle', name: 'Let There Be Light', how: 'Play Greensleeves and light the lantern', emoji: '🏮' },
    { id: 'echo10', name: 'Perfect Echo', how: 'Ten flawless parries in a row', emoji: '🛡️' },
    { id: 'twohands', name: 'Both Hands', how: 'Strike every beat and finish a spell in the same turn', emoji: '🙌' },
    { id: 'dark', name: 'By Ear Alone', how: 'Win a fight in the dark', emoji: '🌑' },
    { id: 'untouched', name: 'Not a Scratch', how: 'Clear a floor without losing a heart', emoji: '✨' },
    { id: 'bones', name: 'Last Drummer Standing', how: 'Beat Rattlebones', emoji: '💀' },
    { id: 'chapel', name: 'Choir Practice', how: 'Beat The Choir', emoji: '👻' },
    { id: 'throne', name: 'Long Live the King', how: 'Beat the Organ King', emoji: '👑' },
    { id: 'deep', name: 'Very Deep Indeed', how: 'Clear 12 rooms of the Bottomless Stair', emoji: '🕳️' },
  ],
  poster,
  load: () => import('./index'),
};
