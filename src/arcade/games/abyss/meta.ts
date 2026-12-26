import type { GameMeta } from '../../types';

const hill = (x: number, k: number) => Math.sin(x * 5.1 + k) * 0.5 + Math.sin(x * 11.7 + k * 2.3) * 0.28 + Math.sin(x * 23 + k * 5) * 0.12;

export const meta: GameMeta = {
  id: 'abyss', title: 'Abyss', tagline: 'You see only what you can hear.', kind: 'simulator', emoji: '🌊', color: '#00c2b8', color2: '#2456ff', minutes: 4, needs3d: true,
  story: 'A small research submarine, and no light but your own. Every pad is a sonar ping: the sea floor glows where the sound lands, and echoes come back from where things really are. Something down here has been listening for a long time.',
  skills: ['Stereo listening', 'Calm control', 'Pitch memory'],
  controls: [
    { what: 'Pads', does: 'Sonar pings: low goes far, high is sharp and quiet' },
    { what: 'K1', does: 'Rudder. The middle is straight on' },
    { what: 'F1', does: 'Engine' },
    { what: 'F2', does: 'Height above the sea floor' },
    { what: 'A', does: 'Ask the computer for a bearing' },
    { what: 'B', does: 'Hear the last call again' },
  ],
  levels: [
    { id: 'reef', name: 'Reef', blurb: 'Three beacons went quiet. Find them by their echoes.', emoji: '🪸' },
    { id: 'kelp', name: 'Kelp Maze', blurb: 'Walls answer. Openings do not.', emoji: '🌿' },
    { id: 'wreck', name: 'The Wreck', blurb: 'Somewhere in the hull, a black box still has a heartbeat.', emoji: '⚓' },
    { id: 'whale', name: 'Whale Road', blurb: 'She sings. Answer well and she will show you the way.', emoji: '🐋' },
    { id: 'hadal', name: 'Hadal Gate', blurb: 'It is asleep. Ping quietly.', emoji: '👁️' },
  ],
  achievements: [
    { id: 'first-echo', name: 'Hello?', how: 'Hear your first echo', emoji: '📡' },
    { id: 'naturalist', name: 'Naturalist', how: 'Light up three kinds of creature in one dive', emoji: '🐢' },
    { id: 'no-scratch', name: 'Not a Leaf', how: 'Leave the Kelp Maze touching the walls twice at most', emoji: '🌿' },
    { id: 'steady-heart', name: 'Steady Heart', how: 'Open the black box without missing a beat', emoji: '💓' },
    { id: 'fluent', name: 'Fluent in Whale', how: 'Answer every phrase at the first try', emoji: '🐋' },
    { id: 'tiptoe', name: 'Tiptoe', how: 'Pass the Hadal Gate without waking it', emoji: '🤫' },
  ],
  poster(g, w, h, t) {
    const back = g.createLinearGradient(0, 0, 0, h);
    back.addColorStop(0, '#06245a'); back.addColorStop(0.45, '#03102f'); back.addColorStop(1, '#01040f');
    g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; g.fillStyle = back; g.fillRect(0, 0, w, h);
    const sx = w * 0.4 + Math.sin(t * 0.5) * w * 0.03, sy = h * 0.42 + Math.sin(t * 0.9) * h * 0.025, reach = w * 0.95, age = (t % 3.4) / 3.4, front = age * reach;
    const lit = (x: number, y: number) => { const d = Math.hypot(x - sx, y - sy); return d > front ? 0 : Math.exp((d - front) / (w * 0.26)) * (1 - age * 0.45); };
    // Something enormous, only there while the ring passes over it.
    const ex = w * 0.83, ey = h * 0.4, e = lit(ex, ey);
    g.globalCompositeOperation = 'lighter';
    if (e > 0.02) {
      g.globalAlpha = e; g.strokeStyle = '#4d7bff'; g.lineWidth = w * 0.008;
      g.beginPath(); g.ellipse(ex, ey, w * 0.13, h * 0.2, -0.15, 0, 7); g.stroke();
      g.fillStyle = '#ffb347'; g.beginPath(); g.ellipse(ex, ey, w * 0.055, h * 0.13, -0.15, 0, 7); g.fill();
      g.globalCompositeOperation = 'source-over'; g.fillStyle = '#01040f'; g.beginPath(); g.ellipse(ex, ey, w * 0.013, h * 0.11, -0.15, 0, 7); g.fill();
      g.globalCompositeOperation = 'lighter';
    }
    // The sea floor, painted by sound.
    for (let row = 0; row < 7; row++) {
      const k = row / 6;
      for (let i = 0; i < 40; i++) {
        const x = (i + (row % 2) * 0.5) / 39 * w, y = h * (0.66 + k * 0.32) + hill(i / 39 + k * 0.2, row * 0.7) * h * 0.09 * (1.1 - k * 0.5), v = 0.07 + lit(x, y) * 0.95;
        g.globalAlpha = Math.min(1, v); g.fillStyle = k < 0.4 ? '#3f7bff' : '#22e6d2';
        const s = w * (0.006 + k * 0.006); g.fillRect(x - s / 2, y - s / 2, s * 2.2, s);
      }
    }
    g.strokeStyle = '#7ffcec';
    for (let i = 0; i < 3; i++) { const r = front - i * w * 0.045; if (r > 0) { g.globalAlpha = (1 - age) * (0.75 - i * 0.24); g.lineWidth = w * (0.009 - i * 0.002); g.beginPath(); g.arc(sx, sy, r, 0, 7); g.stroke(); } }
    // The submarine.
    g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
    const u = w * 0.0052;
    g.save(); g.translate(sx, sy); g.rotate(Math.sin(t * 0.7) * 0.05);
    const beam = g.createLinearGradient(16 * u, 0, 70 * u, 0); beam.addColorStop(0, 'rgb(255 226 150 / 0.55)'); beam.addColorStop(1, 'rgb(255 226 150 / 0)');
    g.fillStyle = beam; g.beginPath(); g.moveTo(15 * u, -2 * u); g.lineTo(70 * u, -15 * u); g.lineTo(70 * u, 22 * u); g.lineTo(15 * u, 5 * u); g.fill();
    g.fillStyle = '#c98a1b'; g.beginPath(); g.ellipse(0, 1.5 * u, 19 * u, 10 * u, 0, 0, 7); g.fill();
    g.fillStyle = '#ffc847'; g.beginPath(); g.ellipse(0, 0, 19 * u, 9 * u, 0, 0, 7); g.fill();
    g.fillRect(-7 * u, -14 * u, 11 * u, 8 * u); g.fillRect(-3 * u, -19 * u, 2 * u, 6 * u);
    g.fillStyle = '#c98a1b'; g.beginPath(); g.moveTo(-15 * u, 0); g.lineTo(-24 * u, -8 * u); g.lineTo(-24 * u, 8 * u); g.fill();
    for (const [x, r] of [[9, 5], [-2, 3], [-9, 2.4]]) { g.fillStyle = '#0a3550'; g.beginPath(); g.arc(x * u, 0, (r + 0.9) * u, 0, 7); g.fill(); g.fillStyle = '#c6fff6'; g.beginPath(); g.arc(x * u, 0, r * u, 0, 7); g.fill(); }
    g.restore(); g.globalAlpha = 1;
  },
  load: () => import('./index'),
};
