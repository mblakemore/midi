/** Beat Kitchen: cabinet data and poster. Loaded with the hub, so no game code here. */
import type { GameMeta } from '../../types';
import { alpha, glow } from '../../kit/draw';

function poster(g: CanvasRenderingContext2D, w: number, h: number, t: number): void {
  const u = Math.min(w, h) / 200, cx = w / 2, py = h * 0.7, beat = t * 1.9, nod = Math.abs(Math.sin(beat * Math.PI / 2));
  const wall = g.createLinearGradient(0, 0, 0, h);
  wall.addColorStop(0, '#2a0f2e'); wall.addColorStop(0.55, '#7a2436'); wall.addColorStop(1, '#1c0a1e');
  g.fillStyle = wall; g.fillRect(0, 0, w, h);
  const s = 22 * u;
  for (let y = 0, r = 0; y < h * 0.62; y += s, r++) for (let x = (w % s) / 2 - s, c = 0; x < w; x += s, c++) { g.fillStyle = alpha((r + c) % 2 ? '#ffcf9e' : '#ff8a6b', 0.1 + 0.05 * Math.sin(r * 3 + c * 7)); g.beginPath(); g.roundRect(x + u, y + u, s - 2 * u, s - 2 * u, 3 * u); g.fill(); }
  // Flames.
  for (let i = -4; i <= 4; i++) {
    const x = cx + i * 13 * u, H = (30 + 9 * Math.sin(t * 11 + i * 2.1) + 6 * Math.sin(t * 17 + i)) * u, base = py + 38 * u;
    for (const [k, c] of [[1, '#ff5a1f'], [0.62, '#ffb52e'], [0.3, '#fff3b0']] as const) { g.fillStyle = c; g.beginPath(); g.moveTo(x - 8 * u * k, base); g.quadraticCurveTo(x - 9 * u * k, base - H * 0.5 * k, x + Math.sin(t * 9 + i) * 3 * u, base - H * k); g.quadraticCurveTo(x + 9 * u * k, base - H * 0.5 * k, x + 8 * u * k, base); g.fill(); }
  }
  g.globalCompositeOperation = 'lighter'; glow(g, cx, py + 24 * u, 120 * u, '#ff6b35', 0.6); g.globalCompositeOperation = 'source-over';
  // The pan.
  const tilt = Math.sin(beat * Math.PI) * 0.05;
  g.save(); g.translate(cx, py); g.rotate(tilt);
  g.fillStyle = '#8b5a35'; g.beginPath(); g.roundRect(56 * u, -7 * u, 58 * u, 10 * u, 5 * u); g.fill();
  g.fillStyle = '#14121c'; g.beginPath(); g.ellipse(0, 4 * u, 64 * u, 21 * u, 0, 0, 7); g.fill();
  g.fillStyle = '#3a3548'; g.beginPath(); g.ellipse(0, -3 * u, 64 * u, 19 * u, 0, 0, 7); g.fill();
  g.fillStyle = '#1e1b29'; g.beginPath(); g.ellipse(0, -1 * u, 56 * u, 14.5 * u, 0, 0, 7); g.fill();
  g.restore();
  // The egg that never quite lands.
  const p = (beat / 2) % 1, up = Math.sin(p * Math.PI), ey = py - 8 * u - up * 66 * u, spin = p * Math.PI * 2;
  g.save(); g.translate(cx - 6 * u, ey); g.rotate(Math.sin(spin) * 0.35); g.scale(1, 0.34 + 0.6 * up);
  g.fillStyle = '#fffaf0'; g.beginPath();
  for (let i = 0; i <= 24; i++) { const a = i / 24 * Math.PI * 2, r = (34 + 5 * Math.sin(a * 3 + 1) + 3 * Math.sin(a * 5)) * u; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
  g.fill();
  g.fillStyle = '#ffb21e'; g.beginPath(); g.arc(2 * u, -1 * u, 14 * u, 0, 7); g.fill(); g.fillStyle = 'rgb(255 255 255 / 0.75)'; g.beginPath(); g.arc(-3 * u, -6 * u, 4 * u, 0, 7); g.fill();
  g.fillStyle = '#54280a'; for (const d of [-1, 1]) { g.beginPath(); g.arc(2 * u + d * 5 * u, -1 * u, 1.7 * u, 0, 7); g.fill(); }
  g.strokeStyle = '#54280a'; g.lineWidth = 1.5 * u; g.beginPath(); g.arc(2 * u, 1.5 * u, 4 * u, 0.2, Math.PI - 0.2); g.stroke();
  g.restore();
  // Two tentacles on percussion.
  for (const d of [-1, 1]) {
    const hit = d > 0 ? nod : 1 - nod, bx = cx + d * 112 * u, by = h + 6 * u, tx = cx + d * (74 + hit * 4) * u, ty = py - (34 + hit * 26) * u;
    g.strokeStyle = '#ff8fb1'; g.lineCap = 'round'; g.lineWidth = 19 * u; g.beginPath(); g.moveTo(bx, by); g.quadraticCurveTo(cx + d * 132 * u, py - 12 * u, tx, ty); g.stroke();
    g.strokeStyle = '#ffc2d6'; g.lineWidth = 5 * u; g.setLineDash([0.1, 10 * u]); g.stroke(); g.setLineDash([]);
    g.save(); g.translate(tx, ty); g.rotate(-d * (0.5 + hit * 0.7));
    g.fillStyle = '#a86b3c'; g.fillRect(-3 * u, -4 * u, 6 * u, 20 * u); g.fillStyle = d > 0 ? '#e9eef7' : '#c9a06a';
    if (d > 0) { g.beginPath(); g.roundRect(-7 * u, -36 * u, 15 * u, 33 * u, [8 * u, 2 * u, 2 * u, 2 * u]); g.fill(); } else { g.beginPath(); g.ellipse(0, -14 * u, 9 * u, 12 * u, 0, 0, 7); g.fill(); }
    g.restore();
  }
  // Steam, and the sign.
  for (let i = 0; i < 7; i++) { const k = (t * 0.22 + i / 7) % 1; g.fillStyle = 'rgb(255 236 220 / ' + (0.16 * Math.sin(k * Math.PI)).toFixed(3) + ')'; g.beginPath(); g.arc(cx + (i - 3) * 17 * u + Math.sin(t + i * 2) * 9 * u, py - k * 130 * u, (8 + k * 17) * u, 0, 7); g.fill(); }
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '800 ' + 25 * u + 'px ui-rounded, system-ui, sans-serif';
  g.globalCompositeOperation = 'lighter'; glow(g, cx, 25 * u, 62 * u, '#ffe066', 0.45 + 0.1 * nod); g.globalCompositeOperation = 'source-over';
  g.lineJoin = 'round'; g.strokeStyle = '#ff6b35'; g.lineWidth = 6 * u; g.strokeText('OPEN LATE', cx, 25 * u); g.fillStyle = '#fff6cf'; g.fillText('OPEN LATE', cx, 25 * u);
}

export const meta: GameMeta = {
  id: 'kitchen', title: 'Beat Kitchen', tagline: 'Every recipe is a groove', kind: 'simulator', emoji: '🍳', color: '#ff6b35', color2: '#ffe066', minutes: 3,
  story: 'A tiny night diner, eight arms and a very hungry street. Food rolls in on the belt in rhythm: chop it, whisk it and toss it on the beat. Cook well and the kitchen turns into a band.',
  skills: ['Drum patterns', 'Playing two parts at once', 'Listening while you play'],
  controls: [
    { what: 'Pads', does: 'Kitchen stations: hit yours when the food reaches the line' },
    { what: 'K1', does: 'Heat: listen to the sizzle' },
    { what: 'K2', does: 'Seasoning: match the hum' },
    { what: 'B', does: 'Close up (Rush Hour)' },
  ],
  levels: [
    { id: 'breakfast', name: 'Breakfast', blurb: 'Slam, chop, whisk. One station at a time.', emoji: '🥞' },
    { id: 'lunch', name: 'Lunch Line', blurb: 'The stove is on. Two pans, one funky queue.', emoji: '🍔' },
    { id: 'dinner', name: 'Dinner Date', blurb: 'Candles, bossa nova, and seasoning by ear.', emoji: '🍝' },
    { id: 'critic', name: 'The Critic', blurb: 'She only smiles between the beats.', emoji: '🧐' },
    { id: 'festival', name: 'Festival Night', blurb: 'The whole street is dancing. And hungry.', emoji: '🎆' },
    { id: 'rush', name: 'Rush Hour', blurb: 'Faster and faster, until the plates run out.', emoji: '🏃', extra: true },
  ],
  achievements: [
    { id: 'chefskiss', name: 'Chef’s Kiss', how: 'Cook a dish with every hit perfect', emoji: '😘' },
    { id: 'fullband', name: 'The Kitchen Is the Band', how: 'Bring in every instrument', emoji: '🎺' },
    { id: 'streak', name: 'Eight Arms, No Mistakes', how: '100 hits in a row', emoji: '🐙' },
    { id: 'season', name: 'Perfect Pinch', how: 'Match the seasoning exactly five times in one shift', emoji: '🧂' },
    { id: 'critic', name: 'She Smiled', how: 'Three stars from the critic', emoji: '🧐' },
    { id: 'hatfire', name: 'Hat on Fire', how: 'Set fire to the chef. It happens', emoji: '🔥' },
    { id: 'festival', name: 'Toast of the Street', how: 'Finish Festival Night', emoji: '🎆' },
    { id: 'rush', name: 'Rush Hour Hero', how: 'Serve 20 dishes in Rush Hour', emoji: '🏃' },
  ],
  poster,
  load: () => import('./index'),
};
