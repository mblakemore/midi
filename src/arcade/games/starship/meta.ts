import { alpha, glow } from '../../kit/draw';
import type { GameMeta } from '../../types';

const BLUE = '#4d8dff', ORANGE = '#ff9f1c';
/** Fixed pseudo-random numbers for the star streaks. */
const seed = (i: number): number => { const x = Math.sin(i * 127.1 + 3.7) * 43758.5453; return x - Math.floor(x); };

export const meta: GameMeta = {
  id: 'starship', title: 'Starship Meridian', tagline: 'You are the only crew awake. Fly her home by ear.', kind: 'simulator', emoji: '🚀', color: BLUE, color2: ORANGE, minutes: 3, needs3d: true,
  story: 'The crew sleeps, and the ship has woken only you. Every console hums its own note: when the Meridian is healthy she is a chord, and when something breaks you will hear it. Launch her, thread the debris, play the warp drive, dock in silence, and bring everyone home.',
  skills: ['Knob and fader control', 'Hearing chords', 'Tuning by ear', 'Playing on the beat'],
  controls: [
    { what: 'Pads', does: 'Switches, guns, warp notes: the labels change with the job' },
    { what: 'K1', does: 'Steer left and right' }, { what: 'K2', does: 'Steer up and down' },
    { what: 'F1', does: 'Throttle and distance' }, { what: 'F2', does: 'Roll and shields' },
    { what: 'A', does: 'Nova blast, or hear it again' },
  ],
  levels: [
    { id: 'launch', name: 'Launch', blurb: 'Wake the ship, ride the engine note, drop the stages on the count.', emoji: '🔥' },
    { id: 'debris', name: 'Debris Field', blurb: 'Sixteen pads aim sixteen guns. Fire on the beat.', emoji: '☄️' },
    { id: 'warp', name: 'Warp', blurb: 'The drive runs on chords. Rebuild them by ear and jump.', emoji: '🌀' },
    { id: 'docking', name: 'Docking', blurb: 'Two tones throb against each other. Bring them to rest.', emoji: '🛰️' },
    { id: 'alert', name: 'Red Alert', blurb: 'Everything at once, and home on the other side.', emoji: '🚨' },
  ],
  achievements: [
    { id: 'book', name: 'By the Book', how: 'Launch without one wrong switch', emoji: '📋' },
    { id: 'gunner', name: 'Metronome Gunner', how: 'Fire 16 on-beat shots in a row', emoji: '🎯' },
    { id: 'ear', name: 'Perfect Ear', how: 'Finish Warp without a wrong note', emoji: '👂' },
    { id: 'feather', name: 'Like a Feather', how: 'Dock without scraping a guide ring', emoji: '🪶' },
    { id: 'pristine', name: 'Not a Scratch', how: 'Finish a mission after launch with a full hull', emoji: '🛡️' },
    { id: 'home', name: 'Everyone Home', how: 'Complete Red Alert', emoji: '🌍' },
  ],
  poster(g, w, h, t) {
    const cx = w * 0.56, cy = h * 0.42, u = Math.min(w, h);
    const sky = g.createLinearGradient(0, 0, w, h);
    sky.addColorStop(0, '#060a24'); sky.addColorStop(0.55, '#0c1a4d'); sky.addColorStop(1, '#2a1038');
    g.fillStyle = sky; g.fillRect(0, 0, w, h);
    g.globalCompositeOperation = 'lighter';
    glow(g, w * 0.2, h * 0.25, u * 0.7, '#2747c9', 0.55); glow(g, w * 0.9, h * 0.9, u * 0.6, '#7a2a68', 0.5);
    g.lineCap = 'round';
    for (let i = 0; i < 46; i++) {
      const a = seed(i) * Math.PI * 2, p = (seed(i + 60) + t * (0.12 + 0.1 * seed(i + 9))) % 1, r = p * p * w * 0.85 + u * 0.06, c = Math.cos(a), s = Math.sin(a), len = p * p * u * 0.2 + 1;
      g.strokeStyle = alpha(i % 5 ? '#cfe0ff' : ORANGE, p); g.lineWidth = 0.6 + p * u * 0.011;
      g.beginPath(); g.moveTo(cx + c * r, cy + s * r); g.lineTo(cx + c * (r + len), cy + s * (r + len)); g.stroke();
    }
    g.globalCompositeOperation = 'source-over';
    // The ringed world she is heading for.
    const px = w * 0.76, py = h * 0.33, pr = u * 0.2;
    glow(g, px, py, pr * 2.1, BLUE, 0.6);
    const ring = (from: number, to: number) => { g.strokeStyle = alpha('#ffd9a0', 0.85); g.lineWidth = u * 0.022; g.beginPath(); g.ellipse(px, py, pr * 1.75, pr * 0.42, -0.35, from, to); g.stroke(); g.strokeStyle = alpha(ORANGE, 0.55); g.lineWidth = u * 0.012; g.beginPath(); g.ellipse(px, py, pr * 2.05, pr * 0.52, -0.35, from, to); g.stroke(); };
    ring(Math.PI, Math.PI * 2);
    const world = g.createRadialGradient(px - pr * 0.45, py - pr * 0.5, pr * 0.1, px, py, pr);
    world.addColorStop(0, '#d9f0ff'); world.addColorStop(0.35, '#5da0ff'); world.addColorStop(0.8, '#1c3aa0'); world.addColorStop(1, '#0a1240');
    g.fillStyle = world; g.beginPath(); g.arc(px, py, pr, 0, 7); g.fill();
    ring(0, Math.PI);
    // The ship, seen from behind, banking gently.
    const roll = Math.sin(t * 0.9) * 0.16;
    g.save(); g.translate(w * 0.36 + Math.sin(t * 0.9) * w * 0.03, h * 0.64 + Math.sin(t * 1.7) * h * 0.015); g.rotate(roll); g.scale(u / 200, u / 200);
    const fire = 0.8 + 0.2 * Math.sin(t * 31);
    g.globalCompositeOperation = 'lighter';
    for (const x of [-24, 24]) { glow(g, x, 10, 46 * fire, ORANGE, 0.9); glow(g, x, 10, 17, '#fff2cc', 1); }
    g.globalCompositeOperation = 'source-over';
    const hull = (color: string, pts: number[]) => { g.fillStyle = color; g.beginPath(); for (let i = 0; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1]); g.closePath(); g.fill(); };
    hull('#9db2e8', [-16, -6, -92, 22, -96, 30, -20, 18]); hull('#6c82c4', [16, -6, 92, 22, 96, 30, 20, 18]);
    hull('#3c4b86', [-96, 30, -92, 6, -88, 24]); hull('#3c4b86', [96, 30, 92, 6, 88, 24]);
    hull('#e8eeff', [0, -44, -20, -12, -34, 14, 0, 20]); hull('#aebde8', [0, -44, 20, -12, 34, 14, 0, 20]);
    hull('#1b2550', [0, -34, -9, -14, 0, -9, 9, -14]);
    for (const x of [-24, 24]) { g.fillStyle = '#1a2148'; g.beginPath(); g.arc(x, 11, 12, 0, 7); g.fill(); g.fillStyle = '#ffd89a'; g.beginPath(); g.arc(x, 11, 7.5 * fire, 0, 7); g.fill(); }
    g.restore();
  },
  load: () => import('./index'),
};
