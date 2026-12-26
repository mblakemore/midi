/** Beat Kitchen: ties the rules (logic.ts) to music, sound, pads and pictures. */
import type { NoteEvent } from '../../../types';
import type { AxisSpec, CreateGame, PadLook } from '../../types';
import { alpha, clamp, damp, ease, glow, label, lerp, Particles, Shake, stageCanvas } from '../../kit/draw';
import { arm, chef, GUESTS, type ChefPose, type GuestPose } from './actors';
import { bandIcon, box, flames, food, gauge, hum, line, LOOKS, outline, oval, paintFront, paintRoom, pan, plate } from './art';
import { BAR, BPM, Kitchen, LAYERS, RATE, STEP, type Event, type LevelId, type Order } from './logic';
import { BELL, STATIONS, type Dish, type Food, type StationId } from './dishes';
import { LAYER_NAMES, LAYER_PARTS, rootAt, shiftSong } from './songs';

const BELL_COLOR = '#ffffff', KIT = 'kit:kitchen';
/** A second drum under a hit in time: playing well sounds bigger. */
const BODY: (readonly [string, number, number] | null)[] = [['kit:acoustic', 36, 0.75], ['kit:acoustic', 38, 0.5], ['kit:acoustic', 44, 0.4], ['kit:acoustic', 46, 0.3], null, ['kit:acoustic', 37, 0.4], ['kit:acoustic', 43, 0.35], null];
const VOLUME = [1, 0.85, 1, 1, 1, 1, 0.9, 0.85];
interface Floater { x: number; y: number; text: string; color: string; size: number; age: number }
interface Flying { food: Food; x0: number; y0: number; pan: 0 | 1; age: number }
interface Reaction { order: Order; age: number }
const rowsOf = (d: Dish): [StationId, string][] => (Object.entries(d.rows) as [string, string][]).map(([k, r]) => [Number(k) as StationId, r]);

const createGame: CreateGame = async (host) => {
  const level = host.level as LevelId, run = new Kitchen(level, host.difficulty, host.rng), view = stageCanvas(host), look = LOOKS[level], { audio, music } = host, font = host.palette.font;
  const bits = new Particles(host.quality ? 380 : 140), shake = new Shake(host), sides = run.orders.some((o) => o.pan) || level === 'rush';
  await audio.preload([KIT, 'kit:acoustic', 'fx:service-bell', 'fx:splat', 'fx:cash', 'fx:meow', 'fx:sad-trombone', 'fx:ta-da', 'fx:applause', 'fx:crowd-cheer', 'fx:campfire', 'fx:whoosh', 'fx:typewriter', 'fx:gulp', 'fx:power-up', 'fx:laugh-track', 'fx:steam', 'fx:water-drop', 'fx:drumroll', 'fx:slide-down']);

  const C: ChefPose = { t: 0, beat: 0, mood: 0.3, surprise: 0, fire: 0, mess: 0, messColor: '#fff', look: 0, cheer: 0 };
  const struck = new Array<number>(9).fill(0), lanes = new Array<number>(8).fill(0), fill = [0, 0], tilt = [0, 0], lamp = new Array<number>(LAYERS).fill(0);
  let floaters: Floater[] = [], flying: Flying[] = [], reactions: Reaction[] = [], cues: { at: number; play: (time: number) => void }[] = [], over = 0, dim = 0, missed = 0, heat = 0.5, salt = 0.5, axesKey = '', closing = -9, faster: { bpm: number; at: number } | null = null, errors = 0, hits = 0, smoke = 0, thief = 0;
  const verdict: { text: string; color: string; age: number }[] = STATIONS.map(() => ({ text: '', color: '#fff', age: 9 }));
  const taught = new Set<string>(), jam: { b: number; n: number; v: number }[] = [];
  let jamFrom = -1;
  const sizzle = audio.tone({ wave: 'noise', gain: 0, cutoff: 3000 }), humGoal = audio.tone({ wave: 'triangle', gain: 0, freq: 220, cutoff: 1800 }), humMine = audio.tone({ wave: 'triangle', gain: 0, freq: 220, cutoff: 1800 });

  /* ---------- places on screen ---------- */
  const L = { narrow: false, u: 1, top: 0, bar: 1, belt: 1, beltH: 1, line: 0, ppb: 100, right: 1, chef: 0, pans: [{ x: 0, w: 1 }, { x: 0, w: 1 }], seats: [0], win: { x: 0, y: 0, w: 1, h: 1 } };
  let room: HTMLCanvasElement | null = null, front: HTMLCanvasElement | null = null;
  const layout = () => {
    const { w, h, dpr } = host.size, s = host.safe; L.narrow = s.w < 620;
    const flat = s.h < 420, foot = L.narrow ? 8 : flat ? 56 : 100; L.beltH = L.narrow ? clamp(s.h * 0.3, 104, 170) : clamp(s.h * 0.27, 100, 230);
    L.belt = s.y + s.h - foot - L.beltH; L.top = s.y + (L.narrow ? 42 : 6); L.right = s.x + s.w; L.u = clamp(Math.min((L.belt - L.top) / 330, s.w / (L.narrow ? 540 : 700)), 0.36, 2);
    const { u } = L; L.line = s.x + s.w * (L.narrow ? 0.21 : 0.17); L.ppb = (L.right - L.line) / (L.narrow ? 4.5 : 6.4); L.bar = L.belt - 112 * u; L.chef = s.x + (L.narrow ? 98 : 168) * u;
    L.pans = [{ x: s.x + s.w * (L.narrow ? 0.57 : 0.53), w: 128 * u }, { x: s.x + s.w * (L.narrow ? 0.86 : 0.83), w: 112 * u }];
    const a = L.chef + (L.narrow ? 88 : 108) * u, b = L.right - (L.narrow ? 74 : 62) * u, n = L.narrow ? 3 : 5; L.seats = Array.from({ length: n }, (_, i) => lerp(a, b, i / (n - 1)));
    L.win = { x: L.chef + 96 * u, y: L.top + 16 * u, w: L.right - L.chef - 128 * u, h: L.bar - L.top - 62 * u };
    room = paintRoom(level, w, h, L.bar, u, Math.min(dpr, 2), L.win); front = paintFront(level, w, h, L.bar, u, Math.min(dpr, 2));
  };
  layout();
  const seatOf = (o: Order) => (L.narrow ? [1, 0, 1, 2, 0][o.seat] : o.seat), seatX = (o: Order) => L.seats[seatOf(o)], panY = () => L.belt - 34 * L.u;
  const laneBox = () => { const total = lanes.reduce((a, b) => a + b, 0), lh = Math.min(L.beltH * 0.5, L.beltH / Math.max(1, total)); let y = L.belt + (L.beltH - lh * total) / 2; const at = new Array<number>(8).fill(0); for (const p of [7, 6, 5, 4, 3, 2, 1, 0]) { at[p] = y + lh * lanes[p] / 2; y += lh * lanes[p]; } return { at, lh }; };
  const busy = (beat: number) => run.orders.filter((o) => o.start - 2.5 < beat && beat < o.serve + 0.6);
  const say = (text: string, color: string, x: number, y: number, size = 24) => { if (floaters.length > 11) floaters.shift(); floaters.push({ x, y, text, color, size: size * (L.narrow ? 0.76 : 1), age: 0 }); };
  const teach = (key: string, text: string, o: Parameters<typeof host.prompt>[1] = {}) => { if (taught.has(key)) return false; taught.add(key); host.prompt(text, o); return true; };

  /* ---------- sound ---------- */
  const cue = (at: number, play: (time: number) => void) => { cues.push({ at, play }); };
  const flushCues = (beat: number) => { const ahead = beat + 0.3 * music.bpm / 60; cues = cues.filter((c) => { if (c.at > ahead) return true; if (c.at > beat - 0.3) c.play(music.timeOf(c.at)); return false; }); };
  const band = () => {
    LAYER_PARTS.forEach((id, i) => music.level(id, run.layers > i ? 1 : 0)); music.level('pad', run.layers > 1 ? 1 : 0.4); music.level('sparkle', run.layers >= LAYERS ? 1 : 0); music.level('base', over && run.over === 'lost' ? 0 : 1);
  };
  const listen = (dt: number) => {
    const o = run.current(0), cooking = !over && o?.state === 'cooking' ? o : null;
    if (cooking && cooking.heat !== null) {
      const off = heat - cooking.heat, hot = off > run.rules.zone, cold = off < -run.rules.zone; smoke = damp(smoke, hot ? 1 : 0, 3, dt);
      sizzle.set({ gain: (cold ? 0.012 : hot ? 0.075 + 0.04 * Math.sin(host.time * 41) * Math.sin(host.time * 67) : 0.045) * (0.7 + heat * 0.5), cutoff: cold ? 900 : hot ? 11000 : 4200 + heat * 2500 }, 0.12);
    } else { smoke = damp(smoke, 0, 3, dt); sizzle.set({ gain: cooking ? 0.02 : 0 }, 0.3); }
    if (cooking && cooking.salt !== null) {
      const f = 440 * Math.pow(2, (rootAt(level, music.songBeat) - 69) / 12), off = salt - cooking.salt, near = Math.abs(off) < 0.045 ? 0 : off;
      humGoal.set({ gain: 0.045, freq: f }, 0.08); humMine.set({ gain: 0.05, freq: f * Math.pow(2, near * 1.3) }, 0.08);
    } else { humGoal.set({ gain: 0 }, 0.2); humMine.set({ gain: 0 }, 0.2); }
  };

  /* ---------- pads and knobs ---------- */
  const controls = (beat: number) => {
    const looks: Record<number, PadLook> = {}, now = new Set<number>(); let bell = false;
    for (const o of busy(beat)) { for (const [p] of rowsOf(o.dish)) now.add(p); if (o.serve - beat < 1) bell = true; }
    const due = new Set(run.items.filter((i) => !i.judged && i.at - beat < 0.6 && i.at - beat > -0.25).map((i) => i.pad));
    STATIONS.forEach((s, i) => { if (i > 3 && !sides) return; looks[i] = { label: s.name, emoji: s.emoji, color: s.color, volume: VOLUME[i], glow: due.has(i) || undefined, off: !now.has(i) || undefined, sound: { type: 'sound', instrumentId: KIT, note: s.note } }; });
    for (let i = 8; i < 12; i++) looks[i] = { label: 'Serve', emoji: '🛎️', color: BELL_COLOR, glow: bell || undefined, volume: 0.8, sound: { type: 'sound', instrumentId: 'fx:service-bell' } };
    host.setPads(looks);
    const o = run.current(0), axes: AxisSpec[] = []; if (o && o.heat !== null) axes.push({ id: 'K1', label: 'Heat', initial: 0.5 }); if (o && o.salt !== null) axes.push({ id: 'K2', label: 'Salt', initial: 0.5 });
    const key = axes.map((a) => a.id).join(); if (key !== axesKey) { axesKey = key; host.setAxes(axes); }
  };

  /* ---------- what happened ---------- */
  const react = (e: Event) => {
    const { u } = L, { at } = laneBox();
    if (e.type === 'order') {
      const o = e.order, rows = rowsOf(o.dish), pads = rows.map(([p]) => p as number);
      audio.play('fx:typewriter', { gain: 0.3, pan: 0.3 });
      for (const [p, row] of rows) [...row].forEach((c, i) => { if (c === 'x') cue(o.start + i * STEP, (time) => audio.play(KIT, { note: STATIONS[p].note, time, gain: 0.42, pan: 0.35, reverb: 0.25 })); });
      host.caption(o.dish.name + ': ' + rows.map(([p, r]) => { const n = [...r].filter((c) => c === 'x').length; return STATIONS[p].name.toLowerCase() + ' ' + (n === 1 ? 'once' : n === 2 ? 'twice' : n + ' times'); }).join(', '));
      if (o.guest === 'critic' && taught.size && !taught.has('critic')) { taught.add('critic'); host.banner('Madame Staccato', 'She hears every sixteenth', 2.2); audio.play('fx:drumroll', { gain: 0.4 }); }
      if (o.dish.id === 'feast') host.banner('The Midnight Feast', 'Everybody eats', 2);
      if (level === 'breakfast' && o.id === 0) teach('first', 'Listen, then slam the dough at the line', { pads: [0] });
      else if (o.pan === 1 && teach('side', 'Second pan! Keep the first one going', { pads })) return;
      else if (o.heat !== null && teach('heat', 'Turn the heat until the needle is green', { axes: ['K1'] })) return;
      else if (o.salt !== null && teach('salt', 'Season by ear: make both waves one', { axes: ['K2'] })) return;
      else if (run.rules.gentle && o.pan === 0 && run.orders.findLast((q) => q.id < o.id && q.pan === 0)?.dish.id === o.dish.id) host.prompt('The same groove again');
      else { const fresh = rows.find(([p]) => !taught.has('pad' + p)); if (fresh && level === 'breakfast' && o.id) host.prompt('New station: ' + STATIONS[fresh[0]].name, { pads }); else if (o.id > 1) host.prompt(null); }
      pads.forEach((p) => taught.add('pad' + p));
    } else if (e.type === 'cook') { fill[e.order.pan] = 0; if (level === 'breakfast' && e.order.id === 0) teach('cook', 'Now you: hit Slam when it meets the ring', { pads: [0] }); }
    else if (e.type === 'hit') {
      const { item, judge, order } = e, perfect = judge === 'perfect'; hits++; errors += e.error; C.mood = Math.min(1, C.mood + 0.06);
      if (item.pad === BELL) { struck[BELL] = 1; bits.burst(L.line, L.belt, perfect ? 26 : 14, { color: '#fff3b0', speed: 380 * u, shape: 'spark', life: 0.45 }); if (perfect && !L.narrow) say('Perfect', '#ffffff', L.line + 50 * u, L.belt - 14 * u, 22); return; }
      const s = STATIONS[item.pad], y = at[item.pad], b = BODY[item.pad]; struck[item.pad] = 1; tilt[order.pan] = 1;
      if (b) audio.play(b[0], { note: b[1], gain: b[2] * (perfect ? 1 : 0.6) });
      flying.push({ food: s.food, x0: L.line, y0: y, pan: order.pan, age: 0 }); fill[order.pan] = clamp(fill[order.pan] + 1 / Math.max(6, run.items.filter((i) => i.order === order.id).length - 1));
      bits.burst(L.line, y, perfect ? 13 : 6, { color: perfect ? '#ffffff' : s.color, speed: 270 * u, shape: 'spark', life: 0.35 }); bits.add({ x: L.line, y, size: 13 * u, life: 0.3, color: s.color, shape: 'ring' });
      verdict[item.pad] = { text: perfect ? 'Perfect' : e.error > 0 ? 'late' : 'early', color: perfect ? '#ffffff' : '#ffc9a8', age: 0 };
      if (jamFrom >= 0 && item.at >= jamFrom && item.at < jamFrom + 16) jam.push({ b: item.at - jamFrom, n: s.note, v: 0.9 });
      if (run.streak > 0 && run.streak % 50 === 0) { say(run.streak + ' in a row!', '#ffe066', L.chef, L.belt - 200 * u, 30); audio.play('fx:power-up', { gain: 0.3 }); } if (run.streak >= 100) host.achieve('streak');
    } else if (e.type === 'miss') {
      C.mood = Math.max(-0.6, C.mood - 0.16); if (e.item.pad === BELL) { say('no bell', '#ffab94', L.line + 40 * u, L.belt - 10 * u, 16); return; }
      const s = STATIONS[e.item.pad]; missed++; verdict[e.item.pad] = { text: 'missed', color: '#ff9d8a', age: 0 }; C.surprise = Math.max(C.surprise, 0.6);
      if (s.food === 'fish') { thief = 1; audio.play('fx:meow', { gain: 0.45 }); host.caption('A cat steals the fish'); }
      else if (missed % 4 === 0) { C.mess = 1; C.messColor = s.color; C.surprise = 1; audio.play('fx:splat', { gain: 0.45 }); bits.burst(L.chef, L.belt - 80 * u, 24, { color: s.color, speed: 300 * u, gravity: 700, life: 0.8, size: 7 }); }
    } else if (e.type === 'stray') { const x = e.pad === BELL ? L.line : L.line, y = e.pad === BELL ? L.belt : at[e.pad] || L.belt; struck[e.pad] = Math.max(struck[e.pad], 0.6); bits.burst(x, y, 4, { color: '#a99fb8', speed: 80, life: 0.3 }); }
    else if (e.type === 'served') served(e.order);
    else if (e.type === 'plate') { say('+1 plate', '#8fffc4', L.chef, L.belt - 205 * u, 28); audio.play('fx:power-up', { gain: 0.35 }); host.caption('Happy guests: one plate is back'); }
    else if (e.type === 'flare') {
      if (e.big) { C.fire = 1; C.surprise = 1; host.achieve('hatfire'); audio.play('fx:campfire', { gain: 0.7 }); host.caption('Whoosh: the hat is on fire'); say('HAT! HAT!', '#ffb52e', L.chef, L.belt - 215 * u, 30); shake.add(0.4); host.after(2.6, () => { C.fire = 0; audio.play('fx:steam', { gain: 0.35 }); for (let i = 0; i < 14; i++) bits.add({ x: L.chef + (host.rng() - 0.5) * 60 * L.u, y: L.belt - 160 * L.u, vy: -60 - host.rng() * 60, vx: (host.rng() - 0.5) * 60, size: 15 * L.u, life: 1.2, color: '#d9d3e6' }); }); }
      else { C.surprise = 1; audio.play('fx:whoosh', { gain: 0.35 }); bits.burst(L.pans[0].x, panY(), 26, { color: '#ff8a3d', speed: 340 * u, from: -2.6, to: -0.5, life: 0.6, size: 7 }); host.prompt('Breathe. Wait for the line'); }
    } else if (e.type === 'layer') {
      const name = LAYER_NAMES[(e.up ? e.layers : e.layers + 1) - 1]; if (e.up) { lamp[e.layers - 1] = 1.6; say('+ ' + name, look.accent, L.narrow ? L.right - 84 * u : L.chef, L.narrow ? L.bar - 190 * u : L.top + 78 * u, 24); host.caption(name + ' joins the band'); } else host.caption(name + ' stops playing');
      if (e.layers === LAYERS) { host.achieve('fullband'); if (e.up) { host.banner('Full band!', undefined, 1.4); audio.play('fx:crowd-cheer', { gain: 0.4 }); } }
    } else if (e.type === 'faster') faster = { bpm: e.bpm, at: e.at };
    else if (e.type === 'over' || e.type === 'closed') end();
  };
  const served = (o: Order) => {
    const { u } = L, x = seatX(o), good = o.grade === 'perfect' || o.grade === 'great'; reactions = [...reactions.filter((r) => r.age < 9), { order: o, age: 0 }]; cues = cues.filter((c) => c.at > o.serve + 0.2 || !good);
    const mine = run.items.filter((i) => i.order === o.id && i.pad !== BELL); if (mine.length && mine.every((i) => i.judged === 'perfect')) host.achieve('chefskiss');
    if (run.exact >= 5) host.achieve('season'); if (level === 'rush' && run.served >= 20) host.achieve('rush');
    if (o.grade === 'ruined') {
      C.surprise = 1; C.mood = -0.5; shake.add(0.5); dim = Math.max(dim, 0.25); audio.play('fx:sad-trombone', { gain: 0.35 }); host.caption(GUESTS[o.guest].name + ' sends it back'); say('Sent back', '#ff9d8a', x, L.bar - 150 * u, 28); host.prompt(level === 'breakfast' ? 'Fewer hits, right on the line' : null);
      for (let i = 0; i < 22; i++) bits.add({ x: L.pans[o.pan].x + (host.rng() - 0.5) * 60 * u, y: panY() - 10 * u, vx: (host.rng() - 0.5) * 90, vy: -70 - host.rng() * 90, size: (10 + host.rng() * 14) * u, life: 1.4, color: '#4a4254' }); return;
    }
    C.cheer = good ? 1 : 0; C.mood = good ? 1 : 0.4; audio.play(o.grade === 'perfect' ? 'fx:ta-da' : 'fx:cash', { gain: o.grade === 'perfect' ? 0.3 : 0.35 });
    say({ perfect: 'Chef’s kiss!', great: 'Delicious!', fine: 'Edible' }[o.grade as 'fine'], o.grade === 'perfect' ? '#ffe066' : good ? '#8fffc4' : '#e6dcef', x, L.bar - 150 * u, o.grade === 'perfect' ? 34 : 26); if (o.pinch !== null && o.pinch < 0.045) say('perfect pinch', '#8fffc4', x, L.bar - 118 * u, 18);
    host.after(0.7, () => { audio.play(o.guest === 'cat' ? 'fx:meow' : 'fx:gulp', { gain: 0.25, pan: 0.3 }); if (good) for (let i = 0; i < 12; i++) bits.add({ x: seatX(o) + (host.rng() - 0.5) * 70 * L.u, y: L.bar - 60 * L.u, vx: (host.rng() - 0.5) * 130, vy: -130 - host.rng() * 130, gravity: 160, size: 7, life: 1.1, color: ['#ffe066', '#ff8fb1', '#8fffc4', '#7fd8ff'][i % 4], shape: 'square', spin: 7 }); });
    if (good && (level === 'festival' || level === 'rush')) firework();
  };
  const firework = () => { const { win } = L, x = win.x + win.w * (0.15 + host.rng() * 0.7), y = win.y + win.h * (0.15 + host.rng() * 0.3), c = ['#ffe066', '#ff5cc8', '#5ce1ff', '#8fffc4'][host.rng.int(0, 3)]; bits.burst(x, y, 34, { color: c, speed: 190 * L.u, life: 1.1, gravity: 70, drag: 1.2, shape: 'spark', size: 5 }); };
  const end = () => {
    const rush = level === 'rush', lost = run.over === 'lost', win = rush ? run.served >= 8 : !lost, stars = !win ? 0 : rush ? (run.served >= 24 ? 3 : run.served >= 15 ? 2 : 1) : run.stars, mean = hits ? (errors / hits) * 1000 : 0;
    over = host.time || 0.01; cues = []; host.prompt(null); host.setAxes([]); axesKey = '';
    if (win) { C.cheer = 1; C.mood = 1; audio.play('fx:applause', { gain: 0.6 }); host.banner(rush ? 'Closing time' : level === 'critic' && stars === 3 ? 'She smiled!' : 'Kitchen closed', rush ? run.served + ' dishes served' : level === 'festival' ? 'The street is still dancing' : 'Every plate is empty', 2.6); host.every(0.45, () => { if (host.time < over + 7) { firework(); C.cheer = 1; } }); if (level === 'festival') host.achieve('festival'); if (level === 'critic' && stars === 3) host.achieve('critic'); }
    else { audio.play('fx:slide-down', { gain: 0.4 }); audio.filter(0.3); C.mood = -0.6; host.banner('Out of plates', 'Tomorrow, then', 2.2); }
    if (jam.length > 7) { const song = shiftSong(level), notes: NoteEvent[] = jam.map((j, i) => ({ id: 'k' + i, t: Math.round(j.b * 96), d: 24, n: j.n, v: j.v, i: KIT })); for (const p of song.parts) if (p.id === 'bass' || (p.id === 'keys' && run.bestLayers > 1)) for (const n of p.notes) if (n.t < 16 * 96) notes.push({ ...n, id: p.id + n.id, v: n.v * 0.75, i: n.i ?? p.instrumentId }); host.offerJam({ name: host.meta.levels.find((l) => l.id === level)?.name + ' groove', bpm: Math.round(BPM[level]), bars: 4, notes }); }
    host.after(win ? 3 : 2.4, () => host.finish({
      win, stars, score: run.score, headline: rush ? run.served + ' dishes served' : !win ? 'The kitchen gives up' : { breakfast: 'Good morning!', lunch: 'Lunch is served', dinner: 'Love at first bite', critic: stars === 3 ? '“Tolerable.” She means superb' : 'She wrote something down', festival: 'Toast of the street', rush: '' }[level],
      stats: [{ label: 'In time', value: Math.round(run.accuracy * 100) + '%' }, { label: 'Dishes', value: run.served + (run.refused ? ' (' + run.refused + ' sent back)' : '') }, { label: 'Best streak', value: String(run.bestStreak) }, { label: 'Tips', value: '$' + Math.round(run.tips / 50) }],
      tip: Math.abs(mean) > 32 ? 'You play about ' + Math.round(Math.abs(mean)) + ' ms ' + (mean > 0 ? 'late' : 'early') + '. The timing test in Learn can correct for that.' : run.strays > run.misses && run.strays > 6 ? 'Fewer hits: an extra one spoils the dish.' : run.average < 0.7 ? 'Hum the pattern while the ticket prints, then play it.' : stars < 3 ? 'Keep the needle in the green: heat is part of the recipe.' : host.difficulty === 'expert' ? 'Nothing left to teach you. Try Rush Hour.' : 'Try Expert: the line is thinner there.',
    }));
  };

  /* ---------- picture ---------- */
  const ticket = (g: CanvasRenderingContext2D, o: Order, beat: number) => {
    const u = L.u * (L.narrow ? 1.2 : 1), rows = rowsOf(o.dish).reverse(), W = 142 * u, H = (50 + rows.length * 12) * u, enter = ease.back(clamp((beat - o.start) * 1.6 + 0.3)), leave = clamp((beat - o.serve) * 2), x = clamp(L.narrow ? W * (o.pan ? 1.54 : 0.5) + 5 : seatX(o), W / 2 + 4, L.right - W / 2 - 4), y = lerp(L.top - H - 30, L.top + (L.narrow ? 42 : 8 * u), enter) - leave * (H + 90), calling = beat < o.cook;
    g.save(); g.translate(x, y); g.rotate((1 - enter) * 0.1 + Math.sin(host.time * 1.7 + o.id) * 0.012);
    g.fillStyle = 'rgb(20 8 24 / 0.35)'; box(g, -W / 2 + 3 * u, 4 * u, W, H, 5 * u); g.fillStyle = '#fffaf0'; box(g, -W / 2, 0, W, H, 5 * u); g.fillStyle = o.pan ? '#c79bff' : '#ff8f5c'; box(g, -W / 2, 0, W, 5 * u, 3 * u); g.fillStyle = '#b9b0c4'; box(g, -9 * u, -7 * u, 18 * u, 12 * u, 3 * u);
    g.save(); g.translate(-W / 2 + 24 * u, 40 * u); g.scale(0.39 * u, 0.39 * u); plate(g, o.dish.plate, host.time); g.restore();
    g.fillStyle = '#3a2036'; g.textAlign = 'left'; g.textBaseline = 'middle'; const words = o.dish.name; let fs = 14 * u; g.font = '800 ' + fs + 'px ' + font; const wide = g.measureText(words).width, room2 = W - 56 * u; if (wide > room2) { fs = Math.max(9, fs * room2 / wide); g.font = '800 ' + fs + 'px ' + font; } g.fillText(words, -W / 2 + 48 * u, 20 * u);
    g.fillStyle = calling ? '#d8452f' : '#3f8f5a'; g.font = '700 ' + Math.max(9, 10.5 * u) + 'px ' + font; g.fillText(calling ? 'listen…' : 'cook!', -W / 2 + 48 * u, 35 * u);
    const cw = (W - 14 * u) / 16, step = Math.floor((calling ? beat - o.start : beat - o.cook) * 4) % 16;
    rows.forEach(([p, r], k) => { const yy = (47 + k * 12) * u; for (let i = 0; i < 16; i++) { const on = r[i] === 'x', now = beat >= o.start && i === step; g.fillStyle = on ? (now ? '#3a2036' : STATIONS[p].color) : i % 4 === 0 ? '#e0d5cc' : '#efe7de'; box(g, -W / 2 + 7 * u + i * cw + 0.5, yy + (on && now ? -1.5 : 0), cw - 1, 9 * u, 2 * u); if (on && !now) { g.strokeStyle = 'rgb(58 32 54 / 0.45)'; g.lineWidth = 1; g.beginPath(); g.roundRect(-W / 2 + 7 * u + i * cw + 0.5, yy, cw - 1, 9 * u, 2 * u); g.stroke(); } } });
    if (beat >= o.start && beat < o.serve) { g.fillStyle = 'rgb(58 32 54 / 0.8)'; g.fillRect(-W / 2 + 7 * u + ((calling ? beat - o.start : beat - o.cook) % 4) * 4 * cw, 44 * u, 1.6, (rows.length * 12 + 2) * u); }
    g.restore();
  };
  const guests = (g: CanvasRenderingContext2D, beat: number) => {
    const { u } = L;
    L.seats.forEach((x, seat) => {
      const mine = run.orders.filter((o) => seatOf(o) === seat); let shown: Order | null = null, inAt = 0, prev: Order | null = null;
      for (const o of mine) { const from = Math.min(o.start - 1.5, Math.max(o.start - 14, prev ? prev.serve + 6 : -99)); if (beat >= from) { shown = o; inAt = prev && prev.guest === o.guest ? -99 : from; } prev = o; }
      if (!shown) return; const o: Order = shown, stay = mine.find((q) => q.id > o.id)?.guest === o.guest, gone = stay || over ? 0 : clamp((beat - o.serve - 7) / 1.2), up = ease.back(clamp((beat - inAt) / 1.3)) - ease.inOut(gone); if (up <= 0) return;
      const r = reactions.find((q) => q.order.id === o.id), age = r?.age ?? 9, live = o.state === 'cooking' ? run.items.filter((i) => i.order === o.id && i.judged) : [];
      const stern = o.guest === 'critic' && o.grade !== 'perfect' ? 0.42 : 1, mood = stern * (o.grade ? { perfect: 1, great: 0.8, fine: 0.2, ruined: -1 }[o.grade] : live.length > 3 ? live.filter((i) => i.judged !== 'miss').length / live.length * 1.2 - 0.6 : 0.2);
      const groove = run.layers / LAYERS, pose: GuestPose = { t: host.time + o.id * 1.3, beat, mood, react: o.grade ? clamp(1.8 - age) : 0, eating: o.grade && o.grade !== 'ruined' && age > 0.75 && age < 3.6 ? 1 : 0, groove, waiting: !o.grade };
      const nod = Math.pow(1 - (((beat % 1) + 1) % 1), 2), sway = Math.sin(beat * Math.PI) * (0.02 + groove * 0.05) * (mood < -0.3 ? 0 : 1);
      g.save(); g.translate(x + (o.grade === 'ruined' && age < 1 ? Math.sin(host.time * 50) * 3 * u * (host.calm ? 0 : 1) : 0), L.bar - 15 * u + (1 - up) * 150 * u + nod * (3 + groove * 4) * u - (o.grade === 'perfect' ? Math.abs(Math.sin(age * 9)) * clamp(1.3 - age) * 16 * u : 0)); g.rotate(sway); const k = u * (o.guest === 'critic' ? 1 : 1.14); g.scale(k, k); GUESTS[o.guest].draw(g, pose); g.restore();
      if (o.grade === 'ruined' && age < 2.5) { g.strokeStyle = '#ff5a4a'; for (const s of [-1, 0, 1]) line(g, 3.4 * u, x + (s * 16) * u, L.bar - 140 * u, x + (s * 22) * u, L.bar - (154 + Math.sin(host.time * 20 + s) * 3) * u); }
    });
  };
  const plates = (g: CanvasRenderingContext2D) => {
    const { u } = L; for (const r of reactions) { const o = r.order, k = ease.inOut(clamp(r.age / 0.65)), x = lerp(L.pans[o.pan].x, seatX(o) + 4 * u, k), y = lerp(panY() - 24 * u, L.bar - 3 * u, k) - Math.sin(k * Math.PI) * 74 * u, left = o.grade === 'ruined' ? clamp((r.age - 2) * 2) : clamp((r.age - 3.4) * 3); if (left >= 1 || r.age > 5) continue; const eaten = o.grade === 'ruined' ? 1 : 1 - 0.75 * clamp((r.age - 0.8) / 2.6); g.save(); g.translate(x, y); g.globalAlpha = 1 - left; g.scale(0.66 * u, 0.66 * u); if (eaten < 0.98 || o.grade === 'ruined') { g.fillStyle = '#ffffff'; oval(g, 0, -4, 49, 10); g.fillStyle = '#dfe5f2'; oval(g, 0, -4, 36, 6.4); } g.scale(0.55 + eaten * 0.45, o.grade === 'ruined' ? 0.55 : eaten); plate(g, o.dish.plate, host.time); if (o.grade === 'ruined') { g.fillStyle = 'rgb(30 18 28 / 0.6)'; oval(g, 0, -24, 36, 24); g.strokeStyle = '#5a5064'; for (const s of [-14, 0, 14]) line(g, 4, s, -50, s + Math.sin(host.time * 6 + s) * 6, -66, s, -84); } g.restore(); }
  };
  const board = (g: CanvasRenderingContext2D, beat: number) => {
    const { u } = L, gap = 41 * u, x0 = L.chef - gap * 2, y0 = L.bar - 172 * u, hop = Math.abs(Math.sin(beat * Math.PI));
    LAYER_PARTS.forEach((id, i) => { const on = run.layers > i, x = L.narrow ? L.right - 17 * u : x0 + i * gap, yy = (L.narrow ? y0 + i * 33 * u : L.top + 28 * u) - (on ? hop * 4 * u * (i % 2 ? 1 : 0.4) : 0), r = (L.narrow ? 14 : 17) * u; if (on || lamp[i] > 0) { g.globalCompositeOperation = 'lighter'; glow(g, x, yy, r * (2.1 + lamp[i]), look.accent, 0.55 + lamp[i] * 0.4); g.globalCompositeOperation = 'source-over'; } g.fillStyle = on ? '#2a1230' : 'rgb(24 12 32 / 0.55)'; oval(g, x, yy, r); g.strokeStyle = on ? look.accent : 'rgb(255 255 255 / 0.22)'; g.lineWidth = 2.6 * u; g.beginPath(); g.arc(x, yy, r, 0, 7); g.stroke(); bandIcon(g, id, x, yy, r, on ? '#ffffff' : 'rgb(255 255 255 / 0.3)'); });
  };
  const beltArt = (g: CanvasRenderingContext2D, beat: number) => {
    const { u, belt, beltH, line: lx, ppb } = L, { w } = host.size, { at, lh } = laneBox(), r = Math.min(lh * 0.33, ppb * 0.186);
    g.fillStyle = '#120c1c'; g.fillRect(0, belt - 5 * u, w, beltH + 10 * u); g.fillStyle = '#8d86a3'; g.fillRect(0, belt - 5 * u, w, 4 * u); g.fillRect(0, belt + beltH + 1 * u, w, 4 * u); g.fillStyle = '#d9d3ea'; g.fillRect(0, belt - 5 * u, w, 1.4 * u);
    g.fillStyle = '#262036'; g.fillRect(0, belt, w, beltH); const tread = ppb / 4, off = ((beat * ppb) % tread + tread) % tread; g.fillStyle = '#2e2742'; for (let x = lx - off - Math.ceil(lx / tread) * tread; x < w; x += tread) g.fillRect(x, belt, tread * 0.5, beltH);
    for (let p = 0; p < 8; p++) { if (lanes[p] < 0.02) continue; const h = lh * lanes[p]; g.fillStyle = alpha(STATIONS[p].color, 0.13 * lanes[p] + struck[p] * 0.2); g.fillRect(0, at[p] - h / 2 + 1, w, h - 2); }
    for (let b = Math.ceil(beat - 1); b < beat + 9; b++) { const x = lx + (b - beat) * ppb; if (x > w) break; g.fillStyle = b % BAR === 0 ? 'rgb(255 255 255 / 0.34)' : 'rgb(255 255 255 / 0.12)'; g.fillRect(x - (b % BAR === 0 ? 1.2 : 0.6), belt, b % BAR === 0 ? 2.4 : 1.2, beltH); }
    if (!L.narrow) for (let i = 0, x = 52 * u; x < w; i++, x += 104 * u) { const yy = belt + beltH + 31 * u, R = 17 * u; g.fillStyle = '#1f1930'; oval(g, x, yy, R * 1.2); g.fillStyle = '#3b3350'; oval(g, x, yy, R); g.strokeStyle = '#221b33'; for (let k = 0; k < 3; k++) { const a = -beat * ppb / 60 / u + k * Math.PI / 3; line(g, 3 * u, x - Math.cos(a) * R * 0.8, yy - Math.sin(a) * R * 0.8, x + Math.cos(a) * R * 0.8, yy + Math.sin(a) * R * 0.8); } g.fillStyle = '#8d86a3'; oval(g, x, yy, R * 0.24); }
    // The line, and one ring per station.
    g.globalCompositeOperation = 'lighter'; const beam = g.createLinearGradient(lx - 26 * u, 0, lx + 26 * u, 0); beam.addColorStop(0, alpha(look.accent, 0)); beam.addColorStop(0.5, alpha(look.accent, 0.42)); beam.addColorStop(1, alpha(look.accent, 0)); g.fillStyle = beam; g.fillRect(lx - 26 * u, belt, 52 * u, beltH); g.globalCompositeOperation = 'source-over'; g.fillStyle = '#ffffff'; g.fillRect(lx - 1.3, belt - 4 * u, 2.6, beltH + 8 * u);
    for (let p = 0; p < 8; p++) {
      if (lanes[p] < 0.3) continue; const s = STATIONS[p], hit = struck[p]; g.globalAlpha = lanes[p]; if (hit > 0) { g.globalCompositeOperation = 'lighter'; glow(g, lx, at[p], r * 4, s.color, hit); g.globalCompositeOperation = 'source-over'; }
      g.save(); g.translate(lx, at[p]); g.scale(1 + hit * 0.18, 1 + hit * 0.18); outline(g, s.shape, r * 1.32 * Math.min(1, lanes[p] + 0.1)); g.fillStyle = 'rgb(16 10 26 / 0.72)'; g.fill(); g.strokeStyle = s.color; g.lineWidth = 4.4 * Math.max(0.7, u * 0.7); g.stroke(); g.restore();
      const size = clamp(lh * 0.24, 11, L.narrow ? 13 : 21), v = verdict[p], fresh = v.age < 0.4; label(g, fresh ? v.text : s.name, lx - r * 1.32 - (L.narrow ? 6 : 9), at[p] - (fresh ? (1 - v.age / 0.4) * 3 : 0), size, { font, color: fresh ? v.color : s.color, align: 'right' }); g.globalAlpha = 1;
    }
    // Food, nearest last.
    const near = over ? [] : run.items.filter((i) => i.at > beat - 1.6 && lx + (i.at - beat) * ppb < w + 40 && (!i.judged || i.judged === 'miss'));
    for (const i of near.reverse()) {
      const o = run.orders[i.order], x = lx + (i.at - beat) * ppb, late = i.judged === 'miss' ? beat - i.at : 0;
      if (i.pad === BELL) { if (late) continue; const ps = rowsOf(o.dish).map(([p]) => at[p]), y0 = lanes[rowsOf(o.dish)[0][0]] < 0.2 ? belt : Math.min(...ps) - lh / 2, y1 = lanes[rowsOf(o.dish)[0][0]] < 0.2 ? belt + beltH : Math.max(...ps) + lh / 2; g.fillStyle = 'rgb(255 255 255 / 0.9)'; box(g, x - 3.4 * u, y0 + 3, 6.8 * u, y1 - y0 - 6, 3 * u); const by = (y0 + y1) / 2, k = clamp(r * 1.2, 13, 30); g.fillStyle = '#ffe066'; g.beginPath(); g.arc(x, by + k * 0.35, k, Math.PI, 0); g.fill(); box(g, x - k * 1.2, by + k * 0.35, k * 2.4, k * 0.3, k * 0.12); oval(g, x, by - k * 0.78, k * 0.17); g.fillStyle = 'rgb(255 255 255 / 0.7)'; oval(g, x - k * 0.35, by - k * 0.15, k * 0.16, k * 0.3, 0.5); if (!L.narrow || x < L.right - 40) label(g, 'Serve', x, y1 - 11, clamp(k * 0.5, 10, 14), { font, color: '#fff3b0' }); continue; }
      const s = STATIONS[i.pad], soon = beat < o.cook - 0.3 && i.at >= o.cook, lift = Math.abs(Math.sin(beat * Math.PI)) * r * 0.1; g.save(); g.translate(x, at[i.pad] - lift + late * late * 190 * u); if (late) { g.rotate(-late * 5); g.globalAlpha = clamp(1.4 - late); } else if (lanes[i.pad] < 0.9) g.globalAlpha = lanes[i.pad]; else if (soon) g.globalAlpha = 0.92;
      outline(g, s.shape, r * 1.18); g.fillStyle = alpha(s.color, 0.34); g.fill(); g.strokeStyle = s.color; g.lineWidth = 2; g.stroke(); food(g, s.food, r * 0.86); g.restore();
    }
    // Biscuit's cousin.
    if (thief > 0) { const k = Math.sin(thief * Math.PI), y = belt + beltH * 0.3; g.fillStyle = '#ff9f45'; g.save(); g.translate(-90 * u + k * (lx * 0.55 + 90 * u), y); g.rotate(-0.1); box(g, -200 * u, -13 * u, 210 * u, 26 * u, 13 * u); g.fillStyle = '#fff1dd'; oval(g, 4 * u, 0, 17 * u, 15 * u); g.strokeStyle = '#c96a1f'; for (const d of [-5, 3]) line(g, 2 * u, 12 * u, d * u, 20 * u, d * u); for (const d of [-70, -100, -130]) line(g, 5 * u, d * u, -10 * u, d * u, 10 * u); if (thief < 0.55) { g.translate(16 * u, -6 * u); food(g, 'fish', 17 * u); } g.restore(); }
  };
  const draw = (dt: number, beat: number) => {
    const g = view.begin(), { w, h, dpr } = host.size, { u } = L, t = host.time, pulse = Math.pow(1 - (((beat % 1) + 1) % 1), 2), py = panY();
    shake.update(dt, 9 * u); g.translate(shake.x, shake.y); if (room) g.drawImage(room, 0, 0, w, h);
    // Hanging lamps swing a little; the band makes them warmer.
    g.globalCompositeOperation = 'lighter'; const day = level === 'breakfast' || level === 'lunch', lampY = L.top + 24 * u, lampsX = L.narrow ? [] : [L.win.x + L.win.w * 0.33, L.win.x + L.win.w * 0.67].map((x, i) => x + Math.sin(t * 0.9 + i) * 3 * u); for (const x of lampsX) glow(g, x, lampY + 12 * u, (120 + run.layers * 18 + pulse * 12) * u, look.lamp, (day ? 0.16 : 0.42) + run.layers * 0.035);
    if (run.layers >= 4 && host.quality) for (let i = 0; i < 4; i++) { const a = Math.sin(t * 0.8 + i * 1.6) * 0.5, x = L.win.x + L.win.w * (i + 0.5) / 4; g.fillStyle = alpha(['#ff5cc8', '#5ce1ff', '#ffe066', '#8fffc4'][(i + Math.floor(beat / 4)) % 4 < 0 ? 0 : (i + Math.floor(beat / 4)) % 4], 0.1); g.beginPath(); g.moveTo(x, 0); g.lineTo(x + (a - 0.13) * L.bar, L.bar); g.lineTo(x + (a + 0.13) * L.bar, L.bar); g.fill(); } g.globalCompositeOperation = 'source-over';
    for (const x of lampsX) { g.strokeStyle = '#2a1626'; line(g, 2.4 * u, x, 0, x, lampY - 10 * u); g.fillStyle = look.counter; g.beginPath(); g.moveTo(x - 6 * u, lampY - 12 * u); g.lineTo(x + 6 * u, lampY - 12 * u); g.lineTo(x + 24 * u, lampY + 7 * u); g.lineTo(x - 24 * u, lampY + 7 * u); g.fill(); g.fillStyle = '#fff6d9'; oval(g, x, lampY + 8 * u, 10 * u, 6 * u); }
    board(g, beat); guests(g, beat); if (front) g.drawImage(front, 0, L.bar - 14 * u, w, h - L.bar + 14 * u);
    // The stove.
    const active = [run.current(0), run.current(1)];
    L.pans.forEach((p, i) => {
      if (i && !sides) return; const o = active[i], cooking = o?.state === 'cooking', power = i ? (cooking ? 0.45 : 0.1) : o && o.heat !== null ? heat : cooking ? 0.45 : 0.12, hot = i === 0 && smoke > 0.4, foods = o ? rowsOf(o.dish).map(([k]) => STATIONS[k].food) : [];
      g.fillStyle = '#1d1828'; box(g, p.x - p.w * 0.62, py + 15 * u, p.w * 1.24, 19 * u, 4 * u); g.fillStyle = '#4a4460'; box(g, p.x - p.w * 0.62, py + 13 * u, p.w * 1.24, 4 * u, 2 * u); flames(g, p.x, py + 16 * u, p.w * 0.8, power * 0.72, t + i, u, hot);
      pan(g, p.x, py - 13 * u - tilt[i] * 5 * u, p.w, { tilt: -tilt[i] * 0.06, fill: cooking ? fill[i] : 0, foods, t, hot: power });
      if (cooking && host.quality) for (let k = 0; k < 5; k++) { const q = (t * (0.24 + power * 0.2) + k / 5) % 1; g.fillStyle = 'rgb(' + (hot ? '70 60 76' : '255 244 232') + ' / ' + ((hot ? 0.34 : 0.17) * Math.sin(q * Math.PI)).toFixed(3) + ')'; oval(g, p.x + (k - 2) * p.w * 0.13 + Math.sin(t * 1.3 + k * 2) * 9 * u, py - (22 + q * 105) * u, (7 + q * 19) * u); }
    });
    plates(g);
    // Otto.
    g.fillStyle = 'rgb(10 4 16 / 0.4)'; oval(g, L.chef, L.belt - 4 * u, 74 * u, 9 * u); const cs = u * 1.06; g.save(); g.translate(L.chef, L.belt - 42 * u); g.scale(cs, cs); chef(g, C, false); chef(g, C, true); g.restore();
    for (const p of [4, 5, 6, 7, 0, 1, 2, 3]) { const side = p > 3; if (side && lanes[p] < 0.4) continue; const spread = L.narrow ? 0.7 : 1, dx = side ? [-116, 116, 126, -126][p - 4] * spread : (p - 1.5) * 62 * (L.narrow ? 0.86 : 1); arm(g, L.chef + clamp(dx * 0.5, -44, 44) * u, L.belt - (side ? 66 : 48) * u, L.chef + dx * u, L.belt - (side ? 22 : 4) * u, struck[p], u * 0.92, Math.sign(dx), lanes[p] < 0.4 ? -1 : p, STATIONS[p].color); }
    const o0 = active[0]; if (o0 && o0.heat !== null && !over) gauge(g, L.pans[0].x - (L.narrow ? 88 : 104) * u, py - (L.narrow ? 24 : 20) * u, (L.narrow ? 21 : 23) * u, heat, o0.heat, run.rules.zone, font); if (o0 && o0.salt !== null && !over) hum(g, (L.pans[0].x + L.pans[1].x) / 2 - (L.narrow ? 52 : 58) * u, L.bar + 7 * u, (L.narrow ? 112 : 124) * u, 46 * u, salt - o0.salt, t, font);
    if (!over) for (const o of busy(beat)) if (beat > o.start - 0.2) ticket(g, o, beat);
    beltArt(g, beat);
    for (const f of flying) { const k = f.age / 0.42, p = L.pans[f.pan]; g.save(); g.translate(lerp(f.x0, p.x, k), lerp(f.y0, py - 10 * u, k) - Math.sin(k * Math.PI) * 110 * u); g.rotate(k * 7); food(g, f.food, 13 * u * (1.25 - k * 0.5)); g.restore(); }
    bits.draw(g);
    for (const f of floaters) { const k = f.age / 0.9; g.globalAlpha = clamp((1 - k) * 2.6); label(g, f.text, clamp(f.x, 46, L.right - 60), f.y - ease.out(k) * 34 * u, f.size * (k < 0.12 ? 0.7 + k * 2.5 : 1), { color: f.color, font }); } g.globalAlpha = 1;
    g.setTransform(dpr, 0, 0, dpr, 0, 0); const vig = g.createLinearGradient(0, 0, 0, h); vig.addColorStop(0, 'rgb(14 5 20 / 0.6)'); vig.addColorStop(0.16, 'rgb(14 5 20 / 0)'); vig.addColorStop(0.8, 'rgb(14 5 20 / 0)'); vig.addColorStop(1, 'rgb(14 5 20 / 0.6)'); g.fillStyle = vig; g.fillRect(0, 0, w, h);
    if (dim > 0.01) { g.fillStyle = 'rgb(12 4 20 / ' + dim.toFixed(3) + ')'; g.fillRect(0, 0, w, h); }
  };

  music.setRate(RATE[host.difficulty]); music.play(shiftSong(level), { loop: true, countIn: 4 }); band(); if (level === 'rush') host.setButtons({ B: 'Close up' });
  host.banner(host.meta.levels.find((l) => l.id === level)?.name ?? '', { breakfast: 'Hit the food on the line', lunch: 'Mind the heat', dinner: 'Season by ear', critic: 'She is here. She is hungry', festival: 'Everything at once', rush: 'Four plates. No mercy' }[level], 2);

  return {
    frame(dt) {
      const beat = music.beat, spb = 60 / music.bpm;
      if (dt > 0) {
        heat = host.axis('K1'); salt = host.axis('K2');
        if (!over) {
          run.tick(beat, spb, heat, salt); for (const e of run.take()) react(e);
          if (faster && beat > faster.at - 3.6) { music.queue(shiftSong(level, faster.bpm), { at: 'bar' }); host.caption('Faster: ' + Math.round(faster.bpm) + ' beats a minute'); say('Faster!', '#ffe066', L.chef, L.belt - 205 * L.u, 30); faster = null; }
          const best = run.current(0); if (best?.state === 'cooking' && best.serve - best.cook >= 16 && jamFrom < 0) jamFrom = best.cook;
        }
        flushCues(beat); band(); listen(dt); if (!over) controls(beat);
        const now = run.current(0) ?? run.current(1); host.hud({ goal: over ? undefined : now?.dish.name ?? 'Next order…', score: run.score, combo: run.streak, lives: run.plates, maxLives: run.rules.plates, progress: run.end < Infinity ? clamp(beat / run.end) : undefined, note: level === 'rush' ? run.served + ' served' : undefined });
      }
      C.t = host.time; C.beat = beat; C.look = Math.sin(host.time * 0.7) * 0.3 + 0.5; C.surprise = Math.max(0, C.surprise - dt * 1.6); C.mess = Math.max(0, C.mess - dt * 0.5); C.cheer = Math.max(0, C.cheer - dt * 0.9); C.mood = damp(C.mood, 0.35, 0.35, dt); dim = damp(dim, over && run.over === 'lost' ? 0.55 : 0, 1.6, dt); thief = Math.max(0, thief - dt * 0.9);
      const now = new Set(busy(beat).flatMap((o) => rowsOf(o.dish).map(([p]) => p as number))); for (let p = 0; p < 8; p++) lanes[p] = damp(lanes[p], now.has(p) ? 1 : 0, 7, dt); if (lanes.every((v) => v < 0.05)) lanes.fill(0);
      for (let p = 0; p < 9; p++) struck[p] = Math.max(0, struck[p] - dt * 6.5); for (const i of [0, 1]) tilt[i] = Math.max(0, tilt[i] - dt * 5); for (let i = 0; i < LAYERS; i++) lamp[i] = Math.max(0, lamp[i] - dt * 1.4);
      for (const f of floaters) f.age += dt; floaters = floaters.filter((f) => f.age < 0.9); for (const f of flying) f.age += dt; flying = flying.filter((f) => f.age < 0.42); for (const r of reactions) r.age += dt; for (const v of verdict) v.age += dt;
      bits.update(dt); draw(dt, beat);
    },
    pad(hit) { if (over) return; const p = hit.pad >= 8 && hit.pad < 12 ? BELL : hit.pad; if (p > BELL) return; run.hit(p, music.beatAgo(hit.ago), 60 / music.bpm, salt); for (const e of run.take()) react(e); },
    button(id, down) { if (id !== 'B' || !down || level !== 'rush' || over) return; if (host.time - closing < 4) { run.close(); for (const e of run.take()) react(e); } else { closing = host.time; host.prompt('Press B again to close the kitchen', { button: 'B' }); host.after(4, () => { if (!over) host.prompt(null); }); } },
    resize: layout,
    destroy() { sizzle.stop(); humGoal.stop(); humMine.stop(); },
    peek: () => {
      const o = run.current(0); return { beat: music.beat, bpm: music.bpm, over: run.over, plates: run.plates, layers: run.layers, streak: run.streak, served: run.served, refused: run.refused, average: run.average, accuracy: run.accuracy, exact: run.exact, bell: BELL, heat: o?.heat ?? null, salt: o?.salt ?? null, orders: run.orders.length, items: run.items.filter((i) => !i.judged && i.at < music.beat + 6).map((i) => ({ id: i.id, at: i.at, pad: i.pad })) };
    },
  };
};
export default createGame;
