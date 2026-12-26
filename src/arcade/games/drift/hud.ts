/** Words and gauges over the race. */
import { alpha, clamp, damp, ease, glow, label, stageCanvas } from '../../kit/draw';
import type { GameHost } from '../../types';
import { LANES, START, type Race } from './logic';
import type { Track } from './tracks';
import type { World } from './world';

interface Pop { text: string; color: string; age: number; size: number; x: number; y: number; life: number; small: boolean }
export const ordinal = (n: number): string => n + (['th', 'st', 'nd', 'rd'][n] ?? 'th');

export class RaceHud {
  private view; private pops: Pop[] = []; private place = 4; private bounce = 0; private speed = 0; private meter = 0; private shine = 0;
  constructor(private host: GameHost, private race: Race, private track: Track, private world: World) { this.view = stageCanvas(host); this.view.canvas.style.pointerEvents = 'none'; }
  pop(text: string, color: string, size = 1): void {
    const t = this.world.carTag, s = this.host.safe, phone = s.w < 560, big = size >= 1.8, small = size <= 1;
    // One verdict at a time; bigger news makes room above it.
    this.pops = this.pops.filter((p) => !(small && p.small)).slice(-3); if (!small) for (const p of this.pops) p.y -= 34 * size;
    const edge = (phone ? 9 : 13) * size * Math.min(9, text.length) * 0.6;
    this.pops.push({ text, color, age: 0, size, small, x: clamp(big ? t.x : t.x + (phone ? 62 : 150), s.x + edge, s.x + s.w - edge), y: clamp(big ? t.y - 60 : t.y + (phone ? 0 : 40), s.y + 60, s.y + s.h - 70), life: small ? 0.65 : 1.2 });
  }
  frame(dt: number, visible: number): void {
    const { host, race, world } = this, g = this.view.begin(), s = host.safe, font = host.palette.font, phone = s.w < 560, u = phone ? 0.62 : clamp(s.h / 760, 0.7, 1.15), look = this.track.look;
    g.globalAlpha = visible; if (visible <= 0.01) return;
    // Names over the rivals.
    race.rivals.forEach((r, i) => { const t = world.tags[i]; if (!t.show || t.near > 150) return; const a = clamp(1.3 - t.near / 140) * visible; g.globalAlpha = a; label(g, r.name, t.x, t.y, 15 * (phone ? 0.85 : 1), { font, weight: 750, color: ['#d3b0ff', '#ffe08a', '#8dffd9'][i] }); if (t.near > 2) label(g, Math.round(t.near) + ' m', t.x, t.y + 15, 11.5, { font, weight: 650, color: '#ffffff' }); });
    g.globalAlpha = visible;
    // What just happened, at the car.
    for (const p of this.pops) { p.age += dt; const k = p.age / p.life; g.globalAlpha = visible * clamp((1 - k) * 2.2); label(g, p.text, p.x, Math.max(s.y + 30, p.y - 46 * ease.out(k) * (phone ? 0.7 : 1)), 26 * p.size * (phone ? 0.72 : 1) * (0.7 + 0.3 * ease.back(clamp(p.age / 0.16))), { font, weight: 850, color: p.color }); }
    this.pops = this.pops.filter((p) => p.age < p.life);
    g.globalAlpha = visible;

    const x = s.x + 24 * (phone ? 0.6 : 1), base = s.y + s.h - (phone ? 14 : 96), w = 236 * u;
    if (race.place !== this.place) { this.place = race.place; this.bounce = 1; } this.bounce = Math.max(0, this.bounce - dt * 2.4); this.speed = damp(this.speed, race.pace * this.track.unit * (host.music.bpm / 60) * 7.4, 5, dt); this.meter = damp(this.meter, race.driving ? (race.driveUntil - race.beat) / 16 : race.meter, 9, dt); this.shine += dt;
    // Overdrive.
    const ready = race.ready, bh = 13 * u, by = base - bh, seg = 16;
    if (ready || race.driving) glow(g, x + w / 2, by + bh / 2, w * 0.62, look.orb, 0.32 + 0.18 * Math.sin(this.shine * 5));
    for (let i = 0; i < seg; i++) { const on = this.meter * seg > i + 0.02, sx = x + (i * w) / seg; g.fillStyle = on ? (ready || race.driving ? look.orb : alpha(look.right, 0.55 + (0.45 * i) / seg)) : 'rgb(255 255 255 / 0.14)'; g.beginPath(); g.moveTo(sx + 4 * u, by); g.lineTo(sx + w / seg - 2 + 4 * u, by); g.lineTo(sx + w / seg - 2 - 2 * u, by + bh); g.lineTo(sx - 2 * u, by + bh); g.fill(); }
    label(g, race.driving ? 'Overdrive!' : ready ? 'Top row: overdrive' : 'Overdrive', x, by - 13 * u, 15 * Math.max(u, 0.8), { font, align: 'left', weight: 700, color: ready || race.driving ? look.orb : '#d8d4f0' });
    // Place, or energy on the endless road.
    const py = by - 74 * u;
    if (race.o.endless) {
      const low = race.energy < 0.3; label(g, String(Math.max(0, Math.floor((race.beat - START) / 4) + 1)), x, py - 4 * u, 84 * u, { font, align: 'left', weight: 850 }); const m = g.measureText(String(Math.max(0, Math.floor((race.beat - START) / 4) + 1))).width; label(g, 'bars', x + m + 10 * u, py + 16 * u, 24 * u, { font, align: 'left', weight: 700, color: '#d8d4f0' });
      const ey = py - 64 * u; g.fillStyle = 'rgb(255 255 255 / 0.15)'; g.beginPath(); g.roundRect(x, ey, w, bh, bh / 2); g.fill(); g.fillStyle = low ? '#ff5c79' : '#9dff7a'; g.beginPath(); g.roundRect(x, ey, Math.max(bh, w * race.energy), bh, bh / 2); g.fill();
      label(g, low ? 'Energy low: collect the gems' : 'Energy', x, ey - 13 * u, 15 * Math.max(u, 0.8), { font, align: 'left', weight: 700, color: low ? '#ff9db0' : '#d8d4f0' });
    } else {
      const text = ordinal(this.place), size = 96 * u * (1 + 0.3 * ease.bump(1 - this.bounce)); label(g, text[0], x, py, size, { font, align: 'left', weight: 900, color: this.place === 1 ? '#ffe08a' : '#ffffff' }); const m = g.measureText(text[0]).width; label(g, text.slice(1), x + m + 5 * u, py - size * 0.22, 34 * u, { font, align: 'left', weight: 800 });
      label(g, Math.round(this.speed) + ' km/h', x + m + 6 * u, py + 22 * u, 21 * u, { font, align: 'left', weight: 700, color: '#d8d4f0' });
    }
    // The next beats of the road from above: helps when the bend hides it.
    if (!phone) this.map(g, s.x + 26, s.y + 30, u);
  }
  private map(g: CanvasRenderingContext2D, x: number, y: number, u: number): void {
    const { race, track } = this, { chart } = race, w = 84 * u, h = 190 * u, ahead = 12, at = (b: number) => y + h - ((b - race.beat) / ahead) * h, lx = (l: number) => x + ((l + 0.5) / LANES) * w;
    g.save(); g.fillStyle = 'rgb(9 7 20 / 0.55)'; g.beginPath(); g.roundRect(x - 7, y - 7, w + 14, h + 24, 12); g.fill(); g.beginPath(); g.rect(x - 7, y - 4, w + 14, h + 18); g.clip();
    g.strokeStyle = 'rgb(255 255 255 / 0.13)'; g.lineWidth = 1; for (let i = 0; i <= LANES; i++) { g.beginPath(); g.moveTo(x + (i * w) / LANES, y); g.lineTo(x + (i * w) / LANES, y + h); g.stroke(); }
    for (let b = Math.ceil(race.beat); b < race.beat + ahead; b++) { g.fillStyle = b % 4 ? 'rgb(255 255 255 / 0.16)' : 'rgb(255 255 255 / 0.45)'; g.fillRect(x, at(b), w, b % 4 ? 1 : 2); }
    for (const b of chart.bends) if (b.to > race.beat && b.from < race.beat + ahead) { g.fillStyle = alpha(track.look.orb, 0.2); g.fillRect(x, at(b.to), w, at(b.from) - at(b.to)); label(g, b.dir < 0 ? '←' : '→', x + w / 2, Math.min(y + h - 10, at((b.from + b.to) / 2)), 25 * u, { color: track.look.orb }); }
    for (const b of chart.jumps) if (b > race.beat - 1 && b < race.beat + ahead) { g.fillStyle = '#7dfff0'; for (let i = 0; i < 4; i++) { const cx = lx(i); g.beginPath(); g.moveTo(cx - 7 * u, at(b) + 5 * u); g.lineTo(cx, at(b) - 3 * u); g.lineTo(cx + 7 * u, at(b) + 5 * u); g.fill(); } }
    for (const o of chart.orbs) if (o.beat > race.beat && o.beat < race.beat + ahead) { g.fillStyle = track.look.orb; g.beginPath(); g.arc(lx(o.lane), at(o.beat), 3.3 * u, 0, 7); g.fill(); }
    g.strokeStyle = '#ff5a3a'; g.lineWidth = 3 * u; for (const o of chart.barriers) if (o.beat > race.beat && o.beat < race.beat + ahead) { const cx = lx(o.lane), cy = at(o.beat), r = 5 * u; g.beginPath(); g.moveTo(cx - r, cy - r); g.lineTo(cx + r, cy + r); g.moveTo(cx + r, cy - r); g.lineTo(cx - r, cy + r); g.stroke(); }
    const cx = x + ((race.x + LANES / 2) / LANES) * w; g.fillStyle = '#ffffff'; g.beginPath(); g.moveTo(cx, y + h - 5 * u); g.lineTo(cx - 7 * u, y + h + 10 * u); g.lineTo(cx + 7 * u, y + h + 10 * u); g.fill(); g.restore();
  }
}
