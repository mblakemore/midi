import { alpha, glow } from '../../kit/draw';
import type { GameMeta } from '../../types';

const PINK = '#ff2e93', CYAN = '#22d3ee';
const seed = (i: number): number => { const x = Math.sin(i * 91.7 + 1.3) * 43758.5453; return x - Math.floor(x); };

export const meta: GameMeta = {
  id: 'drift', title: 'Neon Drift', tagline: 'The road is the song. Boost on the beat.', kind: 'game', emoji: '🏎️', color: PINK, color2: CYAN, minutes: 2.5, needs3d: true,
  story: 'A hover race through a city that the music builds in front of you. Every bar is a gate and every drop opens the sky. Tap on the beat to boost, chain it to fill overdrive, and take three rivals to the line.',
  skills: ['Steady timing', 'Playing while steering', 'Feeling bars and drops'],
  controls: [
    { what: 'Pads', does: 'Tap any pad on the beat to boost. Bottom row picks a lane, the rows above drift, jump and fire overdrive' },
    { what: 'K1', does: 'Steer' }, { what: 'F1', does: 'Speed: faster, but bends and crashes cost more' },
    { what: 'A', does: 'Overdrive' }, { what: 'B', does: 'Jump' },
  ],
  levels: [
    { id: 'harbor', name: 'Neon Harbor', blurb: 'Synthwave at sunset. Learn to boost, steer and drift.', emoji: '🌅' },
    { id: 'market', name: 'Rain Market', blurb: 'House music under wet lanterns. Watch the barriers.', emoji: '🏮' },
    { id: 'canyon', name: 'Glass Canyon', blurb: 'Drum and bass through ice, below the aurora.', emoji: '💎' },
    { id: 'sky', name: 'Skybreaker', blurb: 'Trance on a road that leaves the planet.', emoji: '🌌' },
    { id: 'endless', name: 'Night Loop', blurb: 'No rivals and no finish. It only gets faster.', emoji: '♾️', extra: true },
  ],
  achievements: [
    { id: 'chain', name: 'In the Pocket', how: 'Chain 24 beats', emoji: '🥁' },
    { id: 'clean', name: 'Clean Lines', how: 'Finish a race without hitting anything', emoji: '✨' },
    { id: 'overdrive', name: 'Full Spectrum', how: 'Fire overdrive three times in one race', emoji: '🔥' },
    { id: 'ghost', name: 'Faster Than Yesterday', how: 'Beat the ghost of your best run', emoji: '👻' },
    { id: 'first', name: 'First Light', how: 'Win a race on Expert', emoji: '🏆' },
    { id: 'dawn', name: 'See the Dawn', how: 'Drive the Night Loop until sunrise', emoji: '🌄' },
  ],
  poster(g, w, h, t) {
    const hz = h * 0.52, cx = w * 0.5, bob = Math.sin(t * 0.8), beat = 1 - ((t * 2) % 1);
    const sky = g.createLinearGradient(0, 0, 0, hz);
    sky.addColorStop(0, '#0c0626'); sky.addColorStop(0.55, '#3b0d5c'); sky.addColorStop(1, '#ff4f8b');
    g.fillStyle = sky; g.fillRect(0, 0, w, hz + 1);
    for (let i = 0; i < 26; i++) { g.fillStyle = alpha('#ffffff', 0.25 + 0.4 * seed(i)); g.fillRect(seed(i + 40) * w, seed(i + 80) * hz * 0.6, 1.5, 1.5); }
    // A striped sun.
    const sr = h * 0.27, sy = hz - sr * 0.62;
    glow(g, cx, sy, sr * 2.2, '#ff5c8a', 0.7);
    const sun = g.createLinearGradient(0, sy - sr, 0, sy + sr);
    sun.addColorStop(0, '#ffe27a'); sun.addColorStop(0.55, '#ff7a4d'); sun.addColorStop(1, PINK);
    g.save(); g.beginPath(); g.rect(0, 0, w, hz); g.clip(); g.fillStyle = sun; g.beginPath(); g.arc(cx, sy, sr, 0, 7); g.fill();
    g.fillStyle = '#7a1a6e';
    for (let i = 0; i < 6; i++) { const y = sy + sr * ((i + (t * 0.25) % 1) / 6) * 0.95; g.fillRect(cx - sr, y, sr * 2, 1 + i * h * 0.004); }
    g.restore();
    // Skyline that dances like a spectrum.
    for (let i = 0; i < 24; i++) {
      const side = i % 2 ? 1 : -1, k = Math.floor(i / 2), x = cx + side * (w * 0.1 + k * w * 0.037), bw = w * 0.034, bh = h * (0.07 + 0.2 * seed(i) + 0.035 * beat * seed(i + 7)) * (0.6 + k * 0.07);
      g.fillStyle = '#150a35'; g.fillRect(x - bw / 2, hz - bh, bw, bh + 1);
      g.fillStyle = alpha(i % 3 ? CYAN : PINK, 0.75); for (let y = hz - bh + 4; y < hz - 3; y += 6) if (seed(i * 13 + Math.round(y)) > 0.45) g.fillRect(x - bw * 0.3, y, bw * 0.22 * (1 + Math.round(seed(i + y))), 2);
    }
    // Ground and the road of light.
    const ground = g.createLinearGradient(0, hz, 0, h); ground.addColorStop(0, '#5a1467'); ground.addColorStop(0.3, '#1a0a3a'); ground.addColorStop(1, '#090418');
    g.fillStyle = ground; g.fillRect(0, hz, w, h - hz);
    const bend = Math.sin(t * 0.5) * w * 0.12, at = (z: number, side: number): [number, number] => { const p = 1 / z; return [cx + bend * (1 - p) ** 2 + side * w * 0.55 * p, hz + (h - hz) * 1.05 * p]; };
    g.strokeStyle = alpha(PINK, 0.35); g.lineWidth = 1;
    for (let i = 0; i < 12; i++) { const z = 1 + ((i + 1 - (t * 2.4) % 1) * 0.55), y = at(z, 0)[1]; g.globalAlpha = Math.min(1, 1.6 / z); g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
    g.globalAlpha = 1;
    const edge = (s: number) => { for (let i = 0; i <= 22; i++) { const [x, y] = at(1 + i * i * 0.05, s); if (i) g.lineTo(x, y); else g.moveTo(x, y); } };
    g.fillStyle = 'rgb(10 6 30 / 0.85)'; g.beginPath(); edge(-1); for (let i = 22; i >= 0; i--) g.lineTo(...at(1 + i * i * 0.05, 1)); g.closePath(); g.fill();
    for (const [s, color] of [[-1, PINK], [1, CYAN]] as const) for (const [lw, a] of [[h * 0.035, 0.25], [h * 0.012, 1]]) { g.strokeStyle = alpha(color, a); g.lineWidth = lw; g.beginPath(); edge(s); g.stroke(); }
    for (let i = 0; i < 7; i++) { const z = 1 + ((i + 1 - (t * 2.4) % 1) * 0.8), [x, y] = at(z, 0), [, y2] = at(z + 0.18, 0); g.fillStyle = alpha('#ffffff', 0.8 / z); g.fillRect(x - 2.5 / z, y2, 5 / z, y - y2); }
    // The car.
    const x = cx + bob * w * 0.12, y = h * 0.83, s = h / 200;
    g.save(); g.translate(x, y); g.rotate(-Math.cos(t * 0.8) * 0.09); g.scale(s, s);
    glow(g, 0, 16, 80, CYAN, 0.55 + 0.35 * beat);
    const shape = (color: string, pts: number[]) => { g.fillStyle = color; g.beginPath(); for (let i = 0; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1]); g.closePath(); g.fill(); };
    shape('#1a1140', [-46, 14, -52, 0, -34, -10, 34, -10, 52, 0, 46, 14]); shape('#ff2e93', [-34, -10, -20, -27, 20, -27, 34, -10]); shape('#2b1a66', [-26, -11, -16, -23, 16, -23, 26, -11]);
    shape('#ff77b8', [-52, 0, -34, -10, 34, -10, 52, 0, 34, -5, -34, -5]);
    g.fillStyle = '#ffe9f4'; g.fillRect(-42, 1, 26, 4); g.fillRect(16, 1, 26, 4);
    g.fillStyle = alpha(CYAN, 0.6 + 0.4 * beat); g.fillRect(-40, 14, 80, 3);
    g.globalCompositeOperation = 'lighter'; glow(g, -29, 3, 26, PINK, 0.9); glow(g, 29, 3, 26, PINK, 0.9);
    g.restore();
  },
  load: () => import('./index'),
};
