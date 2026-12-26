/** World Tour: the cabinet. Light on purpose, it is loaded with the hub. */
import { alpha, glow, label } from '../../kit/draw';
import type { GameMeta } from '../../types';

const PADS = ['#ff4d6d', '#ff9f1c', '#ffe14d', '#3ddc97', '#22d3ee', '#4d8dff', '#7b6cff', '#ff5cc8'];
/** The road the notes come down: four lanes of blocks, in the order of a rising tune. */
const TUNE = [0, 1, 2, 2, 3, 1, 0, 2, 3, 2, 1, 3];

export const meta: GameMeta = {
  id: 'tour', title: 'World Tour', tagline: 'Eight cities. Real songs. One crowd.', kind: 'music', emoji: '🎤', color: '#ffd23f', color2: '#9b5cff', minutes: 3, needs3d: true,
  story: 'You are the headline act in eight cities. Each one wants its own famous tune, played by you on real pads with a full band behind you. Learn it part by part at your own speed, then walk on stage and earn the encore.',
  skills: ['Whole songs by heart', 'Timing', 'Playing melody and effects together'],
  controls: [
    { what: 'Pads', does: 'Lower three rows play the tune. Top row fires the stage effects.' },
    { what: 'K1', does: 'Turn it during a build. The more you turn, the bigger the drop.' },
    { what: 'B', does: 'Hold for a live effect when the crowd reaches up.' },
    { what: 'A', does: 'Call to the crowd. In rehearsal: hear the part.' },
    { what: 'F1', does: 'Rehearsal speed.' },
  ],
  levels: [
    { id: 'edinburgh', name: 'Edinburgh', blurb: 'Auld Lang Syne under the castle. Seven notes, all friendly.', emoji: '🏰' },
    { id: 'kyoto', name: 'Kyoto', blurb: 'Sakura Sakura. Slow blossom, big drums.', emoji: '🌸' },
    { id: 'mexico', name: 'Mexico City', blurb: 'La Cucaracha on the plaza. Three quick taps, then jump.', emoji: '🪅' },
    { id: 'london', name: 'London', blurb: 'Greensleeves by the bridge, in a rolling six.', emoji: '🌉' },
    { id: 'vienna', name: 'Vienna', blurb: 'The Blue Danube. You ask, the orchestra answers.', emoji: '🎻' },
    { id: 'moscow', name: 'Moscow', blurb: 'Korobeiniki in the snow. It never stops dancing.', emoji: '❄️' },
    { id: 'stlouis', name: 'St. Louis', blurb: 'The Entertainer on a riverboat. Lazy left, cheeky right.', emoji: '🎩' },
    { id: 'paris', name: 'Paris', blurb: 'The Can-Can. The last night of the tour, at full speed.', emoji: '💃' },
  ],
  achievements: [
    { id: 'encore', name: 'One More Song', how: 'Earn an encore', emoji: '🙌' },
    { id: 'drop', name: 'Drop Dealer', how: 'Fill every build in one show', emoji: '🎛️' },
    { id: 'pyro', name: 'Light It Up', how: 'Hit every stage cue in one show', emoji: '🔥' },
    { id: 'rehearsed', name: 'Did My Homework', how: 'Rehearse every part of a song in time', emoji: '📖' },
    { id: 'clean', name: 'Note for Note', how: 'Miss nothing in a whole show on Normal or Expert', emoji: '💎' },
    { id: 'passport', name: 'Passport Full', how: 'Earn an encore in all eight cities', emoji: '🛂' },
  ],
  poster(g, w, h, t) {
    const sky = g.createLinearGradient(0, 0, 0, h), beat = (t * 2) % 1, cx = w / 2, hy = h * 0.42;
    sky.addColorStop(0, '#12082e'); sky.addColorStop(0.45, '#5b1f86'); sky.addColorStop(0.62, '#e0527a'); sky.addColorStop(1, '#120a24');
    g.fillStyle = sky; g.fillRect(0, 0, w, h);
    // Landmarks on the horizon: a tower, a castle, a dome and an arch.
    g.fillStyle = '#1b0d38';
    const s = w / 100;
    g.beginPath(); g.moveTo(14 * s, hy); g.quadraticCurveTo(19 * s, hy - 14 * s, 20 * s, hy - 31 * s); g.quadraticCurveTo(21 * s, hy - 14 * s, 26 * s, hy); g.fill();
    for (const [x, y, b] of [[70, 12, 5], [75, 19, 4], [79, 14, 6], [85, 9, 5]]) { g.fillRect(x * s, hy - y * s, b * s, y * s); }
    g.beginPath(); g.arc(42 * s, hy - 9 * s, 5 * s, Math.PI, 0); g.lineTo(47 * s, hy); g.lineTo(37 * s, hy); g.fill(); g.fillRect(41.5 * s, hy - 19 * s, s, 7 * s);
    g.lineWidth = 1.6 * s; g.strokeStyle = '#1b0d38'; g.beginPath(); g.ellipse(58 * s, hy, 6 * s, 17 * s, 0, Math.PI, 0); g.stroke();
    // Beams sweep over the crowd.
    g.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 5; i++) {
      const x = w * (0.1 + i * 0.2), a = Math.sin(t * 0.7 + i * 1.7) * 0.5, f = g.createLinearGradient(x, 0, x + Math.sin(a) * h, h * 0.8);
      f.addColorStop(0, alpha(i % 2 ? '#ffd23f' : '#9b5cff', 0.5)); f.addColorStop(1, alpha('#9b5cff', 0));
      g.fillStyle = f; g.beginPath(); g.moveTo(x - 2, 0); g.lineTo(x + Math.tan(a) * h * 0.8 - w * 0.07, h * 0.8); g.lineTo(x + Math.tan(a) * h * 0.8 + w * 0.07, h * 0.8); g.lineTo(x + 2, 0); g.fill();
    }
    g.globalCompositeOperation = 'source-over';
    // The note road.
    const near = h * 0.86, lane = (l: number, z: number) => cx + (l - 2) * w * 0.2 * z, rowY = (z: number) => hy + (near - hy) * z;
    g.fillStyle = alpha('#0b0720', 0.72); g.beginPath(); g.moveTo(lane(0, 0.08), rowY(0.08)); g.lineTo(lane(4, 0.08), rowY(0.08)); g.lineTo(lane(4, 1.2), rowY(1.2)); g.lineTo(lane(0, 1.2), rowY(1.2)); g.fill();
    g.strokeStyle = alpha('#c9b6ff', 0.4); g.lineWidth = 1;
    for (let l = 0; l <= 4; l++) { g.beginPath(); g.moveTo(lane(l, 0.08), rowY(0.08)); g.lineTo(lane(l, 1.2), rowY(1.2)); g.stroke(); }
    for (let i = 7; i >= 0; i--) {
      const at = (i + 1 - beat) / 8, z = 1 / (1 + at * 6), n = Math.floor(t * 2) + i, l = TUNE[n % TUNE.length], c = PADS[(l * 2 + n) % 8], x = lane(l + 0.5, z), y = rowY(z) - 9 * s * z, r = 8.4 * s * z;
      glow(g, x, y, r * 2.4, c, 0.7);
      g.fillStyle = c; g.beginPath(); g.roundRect(x - r, y - r * 0.8, r * 2, r * 1.6, r * 0.4); g.fill();
      g.fillStyle = 'rgb(255 255 255 / 0.75)'; g.fillRect(x - r * 0.7, y - r * 0.6, r * 1.4, r * 0.22);
    }
    // Hands in the air.
    for (let i = 0; i < 15; i++) {
      const x = (i + 0.5) * w / 15, up = Math.abs(Math.sin(t * Math.PI + i * 0.4)) * 5 * s, y = h - 7 * s - up + (i % 3) * 2 * s;
      if (x > lane(0, 1) - 3 * s && x < lane(4, 1) + 3 * s) continue;
      g.fillStyle = '#080414'; g.beginPath(); g.arc(x, y, 3.4 * s, 0, 7); g.fill(); g.fillRect(x - 4 * s, y + 3 * s, 8 * s, h);
      g.lineWidth = 2 * s; g.strokeStyle = '#080414'; g.beginPath(); g.moveTo(x - 3 * s, y + 6 * s); g.lineTo(x - 5 * s, y - 7 * s); g.moveTo(x + 3 * s, y + 6 * s); g.lineTo(x + 5 * s, y - 7 * s); g.stroke();
    }
    label(g, 'WORLD TOUR', cx, h * 0.12, 11 * s, { color: '#ffe9a8', weight: 900 });
  },
  load: () => import('./index'),
};
