import { alpha, glow } from '../../kit/draw';
import type { GameMeta } from '../../types';
import { beam, dial, NOIR, POSES, thief } from './figures';

export const meta: GameMeta = {
  id: 'vault', title: 'The Vault', tagline: 'Steal it with your ears.', kind: 'puzzle', emoji: '🔐', color: '#e8b04a', color2: '#d7263d', minutes: 3,
  story: 'Midnight at the Meridian Bank. No drill, no dynamite, just the best ears in the city. Five rooms stand between you and the treasure, and every one of them can be heard before it can be seen.',
  skills: ['Pitch memory', 'Rhythm memory', 'Playing on the beat'],
  controls: [{ what: 'Pads', does: 'Set, step, whistle, pluck' }, { what: 'K1', does: 'Turn the dial' }, { what: 'A', does: 'Set the tumbler, or swap strings' }, { what: 'B', does: 'Listen again' }],
  levels: [
    { id: 'combination', name: 'Combination', blurb: 'Turn the dial. The clicks climb as you get warm.', emoji: '🔐' },
    { id: 'lasers', name: 'Laser Hall', blurb: 'The bass plays the lasers. Dance through on the beat.', emoji: '🚨' },
    { id: 'guard', name: 'The Guard', blurb: 'Copy his whistle and his boots. He thinks you are Frank.', emoji: '💂' },
    { id: 'harp', name: 'Harp Lock', blurb: 'Eight strings, out of order. Sort them from low to high.', emoji: '🎼' },
    { id: 'bigone', name: 'The Big One', blurb: 'Three locks at once while the alarm closes in.', emoji: '💎' },
  ],
  achievements: [
    { id: 'ghost', name: 'Ghost', how: 'Finish a room without a single sound out of place', emoji: '👻' },
    { id: 'goldenear', name: 'Golden ear', how: 'Open a tumbler without passing its gate', emoji: '👂' },
    { id: 'untouched', name: 'Untouched', how: 'Cross the Laser Hall without breaking a beam', emoji: '🩰' },
    { id: 'frank', name: 'Honorary Frank', how: 'Fool the guard every time he calls', emoji: '🥸' },
    { id: 'tuner', name: 'Piano tuner', how: 'Sort all eight strings in the fewest swaps', emoji: '🎻' },
    { id: 'legend', name: 'Legend of Meridian', how: 'Open the Big One with three stars on Normal or Expert', emoji: '💎' },
    { id: 'collector', name: 'Private collection', how: 'Bring home eight different treasures', emoji: '🖼️' },
  ],
  poster(g, w, h, t) {
    const u = Math.min(w / 320, h / 200);
    const sky = g.createLinearGradient(0, 0, 0, h); sky.addColorStop(0, '#0a0f24'); sky.addColorStop(1, '#1d2a50');
    g.fillStyle = sky; g.fillRect(0, 0, w, h);
    const x = w * 0.6, y = h * 0.5, r = 74 * u;
    g.globalCompositeOperation = 'lighter'; glow(g, x, y, r * 2.4, NOIR.gold, 0.4); g.globalCompositeOperation = 'source-over';
    // door plate with rivets
    g.fillStyle = '#121829'; g.beginPath(); g.arc(x, y, r * 1.3, 0, 7); g.fill(); g.strokeStyle = '#3c4866'; g.lineWidth = 5 * u; g.stroke();
    g.fillStyle = '#7183ad'; for (let i = 0; i < 18; i++) { const a = (i / 18) * Math.PI * 2; g.beginPath(); g.arc(x + Math.cos(a) * r * 1.17, y + Math.sin(a) * r * 1.17, 2.6 * u, 0, 7); g.fill(); }
    // the dial hunts, pauses, hunts back
    const p = t * 0.35, turn = Math.sin(p * 2) * 1.6 + Math.sin(p * 5.1) * 0.5;
    dial(g, x, y, r, turn, { shine: t * 0.3 });
    const moon = g.createLinearGradient(0, 0, w * 0.5, h); moon.addColorStop(0, alpha(NOIR.moon, 0.32)); moon.addColorStop(1, alpha(NOIR.moon, 0));
    g.fillStyle = moon; g.beginPath(); g.moveTo(0, 0); g.lineTo(w * 0.3, 0); g.lineTo(w * 0.62, h); g.lineTo(w * 0.1, h); g.fill();
    for (let i = 0; i < 2; i++) { const a = Math.sin(t * 0.7 + i * 2.1) * 0.5; beam(g, i ? w : 0, h * (0.1 + i * 0.12), i ? 0 : w, h * (0.52 + a * 0.6 + i * 0.1), NOIR.red, 0.75, 1.6 * u); }
    g.fillStyle = '#04050b'; g.fillRect(0, h * 0.93, w, h * 0.07);
    thief(g, w * 0.215, h * 0.95, 148 * u, { pose: POSES.listen, t, wind: 0.25 + Math.sin(t) * 0.1 });
  },
  load: () => import('./index'),
};
