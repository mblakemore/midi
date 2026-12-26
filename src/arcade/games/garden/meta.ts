import { glow, mixHex } from '../../kit/draw';
import type { GameMeta } from '../../types';
import { visitor } from './folk';
import { plant, type PlantKind } from './plants';

const BED: [PlantKind, number, number][] = [['bell', 0.24, 4], ['star', 0.5, 3], ['bell', 0.76, 2], ['cap', 0.13, 1], ['snap', 0.38, 1], ['gourd', 0.63, 2], ['reed', 0.87, 1]];
export const meta: GameMeta = {
  id: 'garden', title: 'Loop Garden', tagline: 'Grow a loop. One plant at a time.', kind: 'puzzle', emoji: '🌱', color: '#6bcb77', color2: '#ff8fab', minutes: 4,
  story: 'High above the clouds floats a garden where every plant is a sound. Its spirit hums a loop and hopes that somebody will plant it. Listen, follow the bee, and grow the song back, season by season.',
  skills: ['Sequencing', 'Ear training', 'Counting sixteenths'],
  controls: [{ what: 'Pads', does: 'Plant, grow, pull out' }, { what: 'K1', does: 'Water: the tempo' }, { what: 'F1', does: 'Sun: bright or soft' }, { what: 'A', does: 'Next seed' }, { what: 'B', does: 'Listen. Hold for a hint' }],
  levels: [
    { id: 'spring', name: 'Spring', blurb: 'One voice at a time. Mushrooms, snapdragons, reeds.', emoji: '🌸' },
    { id: 'summer', name: 'Summer', blurb: 'Two voices at once. Change seeds and share the beds.', emoji: '☀️' },
    { id: 'autumn', name: 'Autumn', blurb: 'Melodies. The taller the flower, the higher the note.', emoji: '🍂' },
    { id: 'winter', name: 'Winter', blurb: 'Twelve steps, three against four, and quiet gaps.', emoji: '❄️' },
    { id: 'free', name: 'Free garden', blurb: 'No goal. Plant anything and watch the day go by.', emoji: '🌙', extra: true },
  ],
  achievements: [
    { id: 'bloom', name: 'First bloom', how: 'Finish a season', emoji: '🌷' },
    { id: 'greenears', name: 'Green ears', how: 'Solve a puzzle without one wrong plant', emoji: '👂' },
    { id: 'firstlisten', name: 'Love at first listen', how: 'Solve a puzzle before your garden plays twice', emoji: '💚' },
    { id: 'snowdance', name: 'Snow dance', how: 'Finish Winter without a hint', emoji: '⛄' },
    { id: 'fullyear', name: 'A full year', how: 'Finish all four seasons', emoji: '🗓️' },
    { id: 'nightowl', name: 'Night garden', how: 'Stay in the free garden until the stars come out', emoji: '🌌' },
    { id: 'party', name: 'Garden party', how: 'Have five guests in the free garden', emoji: '🦊' },
  ],
  poster(g, w, h, t) {
    const day = 0.5 + 0.5 * Math.sin(t * 0.22), sky = g.createLinearGradient(0, 0, 0, h); sky.addColorStop(0, mixHex('#2a2d7c', '#4a9be0', day)); sky.addColorStop(0.7, mixHex('#e0668c', '#c9ecf7', day)); sky.addColorStop(1, mixHex('#ffb978', '#f4fff0', day)); g.fillStyle = sky; g.fillRect(0, 0, w, h);
    const u = h / 200; g.globalCompositeOperation = 'lighter'; glow(g, w * 0.76, h * (0.42 - day * 0.18), 80 * u, '#ffe9a8', 0.8); g.globalCompositeOperation = 'source-over'; g.fillStyle = '#fffbe0'; g.beginPath(); g.arc(w * 0.76, h * (0.42 - day * 0.18), 13 * u, 0, 7); g.fill();
    g.fillStyle = 'rgb(255 255 255 / 0.6)'; for (let i = 0; i < 3; i++) { const x = ((t * (4 + i * 3) + i * 130) % (w + 100 * u)) - 50 * u, y = h * (0.16 + i * 0.13); g.beginPath(); g.ellipse(x, y, 30 * u, 7 * u, 0, 0, 7); g.ellipse(x + 10 * u, y - 6 * u, 15 * u, 9 * u, 0, 0, 7); g.fill(); }
    // the island
    const x = w / 2, y = h * 0.74, r = w * 0.44, bob = Math.sin(t * 0.8) * 2 * u; g.save(); g.translate(0, bob);
    g.fillStyle = '#5b3a2c'; g.beginPath(); g.moveTo(x - r, y); g.quadraticCurveTo(x - r * 0.6, y + h * 0.2, x - r * 0.15, y + h * 0.24); g.quadraticCurveTo(x + r * 0.65, y + h * 0.2, x + r, y); g.fill(); g.fillStyle = '#4f9f52'; g.beginPath(); g.ellipse(x, y + 5 * u, r * 1.02, h * 0.12, 0, 0, 7); g.fill(); g.fillStyle = '#8fd66f'; g.beginPath(); g.ellipse(x, y, r, h * 0.11, 0, 0, 7); g.fill();
    const beat = (t * 2) % BED.length, at = Math.floor(beat); const spot = (i: number) => ({ x: x + (BED[i][1] - 0.5) * r * 1.8, y: y + (i < 3 ? -h * 0.045 : h * 0.055) });
    BED.forEach(([kind, , level], i) => { const p = spot(i); plant(g, kind, p.x, p.y, (i < 3 ? 96 : 104) * u, { t: t + i, grow: 1, bloom: 1, droop: 0, pulse: at === i ? 1 - (beat - at) : 0, level, levels: 5, seed: i }); });
    const a = spot(at), b = spot((at + 1) % BED.length), k = beat - at; visitor(g, 'bee', a.x + (b.x - a.x) * k, a.y + (b.y - a.y) * k - h * (0.4 + Math.sin(k * Math.PI) * 0.1), 17 * u, t); g.restore();
  },
  load: () => import('./index'),
};
