/** The Vault: five rooms, one pair of ears. This file runs the evening; each room lives in its own file. */
import { alpha, clamp, ease, glow, label, Particles, Shake, stageCanvas } from '../../kit/draw';
import type { CreateGame } from '../../types';
import { bigOne } from './bigone';
import { combination } from './combination';
import { NOIR, POSES, thief } from './figures';
import { guardRoom } from './guard';
import { hall } from './hall';
import { harpLock } from './harp';
import { Heist, LOOT, pickLoot, type Loot } from './logic';
import { triumph } from './music';
import { areaOf, eye, FONT, treasure, type Area, type Ctx } from './scene';

const ROOMS = { combination, lasers: hall, guard: guardRoom, harp: harpLock, bigone: bigOne };
const TITLES: Record<string, [string, string]> = {
  combination: ['Combination', 'Midnight. The lock is listening. So are you.'], lasers: ['Laser Hall', 'The bass knows where the light is'], guard: ['The Guard', 'He whistles. Frank whistles back. You are Frank'],
  harp: ['Harp Lock', 'Low to high, left to right'], bigone: ['The Big One', 'Three locks. One alarm. No hurry. Well, some hurry'],
};
const OPEN = 1.5, SHOW = 4.4;

const createGame: CreateGame = (host) => {
  const view = stageCanvas(host), bits = new Particles(360), shake = new Shake(host), heist = new Heist(host.difficulty, 0);
  const layers = new Map<string, HTMLCanvasElement>(), owned = (host.load<string[]>('loot') ?? []).filter((id) => LOOT.some((l) => l.id === id));
  let ending: 'open' | 'caught' | null = null, end = 0, told = false, loot: Loot | null = null, news: { stats: { label: string; value: string }[]; tip: string } = { stats: [], tip: '' };
  let floats: { x: number; y: number; t: number; text: string; color: string }[] = [], area: Area = areaOf(host), flash = 0;
  const say = (x: number, y: number, text: string, color: string) => { floats.push({ x, y, t: 0, text, color }); if (floats.length > 6) floats.shift(); };
  const ctx: Ctx = {
    host, heist, bits, shake, area: () => area,
    slip(amount, why, mistake = true) {
      if (ending) return;
      heist.slip(amount, mistake); shake.add(0.45); flash = 1;
      if (mistake) { say(area.cx, area.y + area.h * 0.24, why, NOIR.hot); host.hud({ combo: 0 }); }
      if (heist.caught) { ending = 'caught'; end = 0; host.music.stop(); host.audio.play('fx:alarm-clock', { gain: 0.5, pitch: -5 }); host.audio.play('fx:dun-dun-dun', { gain: 0.6 }); host.caption('The alarm goes off'); host.prompt(null); host.setPads({}); }
    },
    good(points, x, y, word) { heist.good(points); host.hud({ score: heist.score, combo: heist.combo }); if (word) say(x, y, word, NOIR.pale); },
    open(stats, tip) {
      if (ending) return;
      ending = 'open'; end = 0; news = { stats, tip }; loot = pickLoot(host.rng, owned);
      host.prompt(null); host.setPads({}); host.setButtons({ A: null, B: null }); host.setAxes([]);
      host.audio.play('fx:door-creak', { gain: 0.5, pitch: -6 }); host.caption('The door swings open'); host.music.play(triumph());
      heist.score += 500 + Math.max(0, Math.round((heist.par * 1.5 - heist.time) * 6)) + (heist.clean ? 500 : 0);
    },
    layer(id, w, h, draw) {
      const k = id + '|' + Math.round(w) + 'x' + Math.round(h) + '@' + host.size.dpr; let c = layers.get(k);
      if (!c) { c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w * host.size.dpr)); c.height = Math.max(1, Math.round(h * host.size.dpr)); const g = c.getContext('2d') as CanvasRenderingContext2D; g.scale(host.size.dpr, host.size.dpr); draw(g); if (layers.size > 24) layers.clear(); layers.set(k, c); }
      return c;
    },
  };
  const finishUp = () => {
    told = true;
    const win = ending === 'open', { stars } = heist, d = host.difficulty;
    if (win && loot) {
      if (!owned.includes(loot.id)) { owned.push(loot.id); host.save('loot', owned); }
      if (owned.length >= 8) host.achieve('collector');
      if (heist.clean && heist.peak === 0) host.achieve('ghost');
      if (host.level === 'bigone' && stars === 3 && d !== 'chill') host.achieve('legend');
    }
    const mark = (ok: boolean) => (ok ? '★' : '✕');
    host.finish({
      win, stars, score: heist.score, headline: win ? (loot?.name ?? 'Out with the goods') : 'Caught red-handed',
      stats: win ? [{ label: 'Quiet', value: mark(heist.quiet) }, { label: 'Quick', value: mark(heist.quick) }, { label: 'No mistakes', value: mark(heist.clean) }, ...news.stats] : [{ label: 'Mistakes', value: String(heist.mistakes) }, { label: 'Time', value: Math.round(heist.time) + ' s' }],
      tip: !win ? 'Wait for the sound, then move. Chill never sets off the alarm.' : stars === 3 ? 'Perfect job. The next one is harder to hear.' : news.tip,
    });
  };
  const room = (ROOMS[host.level as keyof typeof ROOMS] ?? combination)(ctx);
  (heist as { par: number }).par = room.par;
  const [title, sub] = TITLES[host.level] ?? TITLES.combination;
  host.banner(title, sub, 2.8);
  host.hud({ score: 0, progress: 0 });

  const grain = document.createElement('canvas'); grain.width = grain.height = 160;
  { const n = grain.getContext('2d') as CanvasRenderingContext2D, d = n.createImageData(160, 160); for (let i = 0; i < d.data.length; i += 4) { const v = Math.floor(Math.random() * 255); d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 16; } n.putImageData(d, 0, 0); }

  const finale = (g: CanvasRenderingContext2D, w: number, h: number) => {
    const k = clamp((end - OPEN) / 0.7), x = area.cx, base = area.y + area.h * 0.8, s = Math.min(area.h, area.w * 0.9), t = host.time;
    if (k <= 0) { const o = ease.inOut(end / OPEN); g.globalCompositeOperation = 'lighter'; glow(g, area.cx, area.cy, s * (0.3 + o * 1.6), NOIR.gold, o * 0.9); g.globalCompositeOperation = 'source-over'; return; }
    g.fillStyle = alpha(NOIR.ink, k); g.fillRect(0, 0, w, h);
    g.save(); g.globalAlpha = k; g.globalCompositeOperation = 'lighter';
    // rays behind the prize
    for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2 + (host.calm ? 0 : t * 0.12), r = s * 1.1, b = 0.09; const f = g.createRadialGradient(x, base - s * 0.4, 0, x, base - s * 0.4, r); f.addColorStop(0, alpha(NOIR.gold, 0.26)); f.addColorStop(1, alpha(NOIR.gold, 0)); g.fillStyle = f; g.beginPath(); g.moveTo(x, base - s * 0.4); g.arc(x, base - s * 0.4, r, a - b, a + b); g.fill(); }
    glow(g, x, base - s * 0.4, s * 0.62, NOIR.gold, 0.55); g.globalCompositeOperation = 'source-over';
    // shelf of what you already have
    const n = LOOT.length, sw = Math.min(area.w * 0.94, s * 1.7), cell = sw / n; g.fillStyle = '#1a1322'; g.fillRect(x - sw / 2, base + s * 0.17, sw, 5);
    LOOT.forEach((l, i) => treasure(g, l.id, x - sw / 2 + cell * (i + 0.5), base + s * 0.17 - cell * 0.4, cell * 0.72, t, !owned.includes(l.id) && l.id !== loot?.id));
    // pedestal
    const pw = s * 0.17; const p = g.createLinearGradient(x - pw, 0, x + pw, 0); p.addColorStop(0, '#5b4a6b'); p.addColorStop(0.4, '#c9b8d0'); p.addColorStop(1, '#2a2036'); g.fillStyle = p;
    g.fillRect(x - pw, base - s * 0.2, pw * 2, s * 0.035); g.fillRect(x - pw * 0.72, base - s * 0.17, pw * 1.44, s * 0.2); g.fillRect(x - pw * 0.95, base + s * 0.02, pw * 1.9, s * 0.035);
    const pop = ease.back(clamp((end - OPEN - 0.3) / 0.7));
    if (loot && pop > 0) treasure(g, loot.id, x, base - s * 0.2 - s * 0.16 * pop - Math.sin(t * 1.8) * s * 0.008, s * 0.32 * pop, t);
    if (!told) { thief(g, x - s * 0.42, base + s * 0.05, s * 0.52, { pose: POSES.cheer, t, wind: 0.2, rim: NOIR.gold }); if (loot && pop > 0.9) { label(g, loot.name, x, area.y + area.h * 0.04, area.phone ? 24 : 44, { font: FONT, color: NOIR.pale }); label(g, loot.line, x, area.y + area.h * 0.04 + (area.phone ? 24 : 42), area.phone ? 14 : 20, { font: FONT, weight: 500 }); } }
    g.restore();
  };
  const busted = (g: CanvasRenderingContext2D, w: number, h: number) => {
    const k = clamp(end / 0.4), pulse = host.calm ? 0.5 : 0.5 + 0.5 * Math.sin(end * 6);
    g.fillStyle = 'rgb(20 2 8 / ' + 0.6 * k + ')'; g.fillRect(0, 0, w, h);
    g.globalCompositeOperation = 'lighter'; glow(g, area.cx, area.y, w * 0.7, NOIR.red, k * (0.35 + 0.3 * pulse)); g.globalCompositeOperation = 'source-over';
    if (!told) { thief(g, area.cx, area.y + area.h * 0.93, area.h * 0.62, { pose: POSES.cheer, t: host.time, rim: NOIR.hot }); label(g, 'Caught!', area.cx, area.y + area.h * 0.12, area.phone ? 40 : 76, { font: FONT, color: NOIR.hot }); }
  };

  return {
    frame(dt) {
      const g = view.begin(), { w, h } = host.size;
      area = areaOf(host); flash = Math.max(0, flash - dt * 2.4); shake.update(dt, 12); bits.update(dt);
      if (!ending) heist.pass(dt); else end += dt;
      g.fillStyle = NOIR.ink; g.fillRect(0, 0, w, h);
      if (!(ending === 'open' && end > OPEN + 0.8)) {
        g.save(); g.translate(w / 2 + shake.x, h / 2 + shake.y); g.rotate(shake.roll); g.translate(-w / 2, -h / 2);
        room.frame(g, ending ? 0 : dt); bits.draw(g); g.restore();
      }
      if (ending === 'open') finale(g, w, h); else if (ending === 'caught') busted(g, w, h);
      // edges of the frame, film grain
      const v = g.createRadialGradient(area.cx, h * 0.5, Math.min(w, h) * 0.42, area.cx, h * 0.5, Math.max(w, h) * 0.72); v.addColorStop(0, 'rgb(2 3 9 / 0)'); v.addColorStop(1, 'rgb(2 3 9 / 0.72)'); g.fillStyle = v; g.fillRect(0, 0, w, h);
      if (flash > 0) { const f = g.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.3, w / 2, h / 2, Math.max(w, h) * 0.65); f.addColorStop(0, alpha(NOIR.red, 0)); f.addColorStop(1, alpha(NOIR.red, 0.55 * flash)); g.fillStyle = f; g.fillRect(0, 0, w, h); }
      if (host.quality > 0) { const p = g.createPattern(grain, 'repeat'); if (p) { const o = host.calm ? 0 : Math.floor(host.time * 14) * 53; g.save(); g.translate(-(o % 160), -((o * 1.7) % 160)); g.fillStyle = p; g.fillRect(0, 0, w + 160, h + 160); g.restore(); } }
      if (!ending) { const r = area.phone ? 13 : 19; eye(g, area.x + r * 2 + 6, area.phone ? area.y + area.h - r + 2 : area.y + r + 12, r, heist.noise, host.time); }
      for (const f of floats) { f.t += dt; g.globalAlpha = clamp((1.3 - f.t) * 2); label(g, f.text, f.x, f.y - ease.out(f.t) * 34, area.phone ? 18 : 26, { color: f.color, font: FONT }); } g.globalAlpha = 1;
      floats = floats.filter((f) => f.t < 1.3);
      // iris in
      const o = host.time / 0.9; if (o < 1 && !host.calm) { g.fillStyle = NOIR.ink; g.beginPath(); g.rect(0, 0, w, h); g.arc(area.cx, area.cy, Math.max(0.1, ease.out(o) * Math.hypot(w, h) * 0.75), 0, 7, true); g.fill('evenodd'); }
      if (ending === 'open' && end > OPEN && end < SHOW && Math.random() < 0.3) bits.add({ x: area.x + Math.random() * area.w, y: area.y, vy: 60, vx: 10, life: 2.4, size: 3, color: NOIR.pale, spin: 4, shape: 'square' });
      if (ending && end > OPEN) { g.save(); bits.draw(g); g.restore(); }
      if (ending && !told && end > (ending === 'open' ? SHOW : 2.4)) finishUp();
    },
    pad: (hit) => { if (!ending) room.pad?.(hit); },
    axis: (id, v, delta) => { if (!ending) room.axis?.(id, v, delta); },
    button: (id, down) => { if (!ending) room.button?.(id, down); },
    peek: () => ({ level: host.level, ending, noise: heist.noise, mistakes: heist.mistakes, peak: heist.peak, clock: heist.time, par: heist.par, ...room.peek() }),
  };
};
export default createGame;
