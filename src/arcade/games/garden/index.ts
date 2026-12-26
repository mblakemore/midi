/** Loop Garden: the spirit sings a loop, you plant it, the bee plays it back. */
import { arpeggio } from '../../../music/notation';
import { alpha, clamp, damp, ease, glow, label, lerp, mixHex, Particles, stageCanvas } from '../../kit/draw';
import type { CreateGame, PadLook, Song } from '../../types';
import { guest, spirit, visitor, type Guest, type Visitor } from './folk';
import { Bed, event, FREE, makeSeason, SEASONS, starsFor, toJam, type Season, type Voice } from './logic';
import { COLOR, heightOf, plant, RISE, sprout, type PlantKind } from './plants';
import { below, distance, island, Light, place, plotAt, rim, sky, type Frame } from './world';

type Pass = 'intro' | 'spirit' | 'garden' | 'full';
interface Look { grow: number; bloom: number; droop: number; pulse: number; level: number }
/** Something growing: solved voices stay in the bed for the rest of the season. */
interface Crop { voice: Voice; row: number[]; part: number; settled: boolean }
const COUNT = ['1', 'e', '&', 'a', '2', 'e', '&', 'a', '3', 'e', '&', 'a', '4', 'e', '&', 'a'];
const WHO: Record<Season | 'free', Visitor> = { spring: 'bee', summer: 'dragonfly', autumn: 'moth', winter: 'robin', free: 'bee' };
const GUESTS: Guest[] = ['snail', 'frog', 'hedgehog', 'mouse', 'fox'];
const SEATS: [number, number, 1 | -1][] = [[1.1, -0.02, -1], [-0.11, 0.35, 1], [1.12, 0.42, -1], [-0.12, 0.78, 1], [1.12, 0.84, -1]];
/** Where each kind stands inside its plot, so that several can share one. */
const SPOT: Record<PlantKind, [number, number]> = { cap: [-0.17, -0.1], snap: [0.2, 0.1], reed: [-0.27, 0.17], pod: [0.27, -0.13], gourd: [0.05, -0.17], fern: [0, 0.2], bell: [-0.04, 0.08], star: [0.25, 0.05] };
const FONT = 'ui-rounded, system-ui, sans-serif';

const createGame: CreateGame = (host) => {
  const free = host.level === 'free', season = (SEASONS.includes(host.level as Season) ? host.level : 'spring') as Season, mood = free ? 'free' as const : season, d = host.difficulty;
  const plan = makeSeason(host.rng, season, d), steps = free ? 16 : plan.steps, L = steps / 4, bpm = free ? 96 : plan.bpm, who = WHO[mood];
  const view = stageCanvas(host), light = new Light(mood), bits = new Particles(320), looks = new Map<string, Look>();
  const freeRows = FREE.map(() => Array<number>(16).fill(0));
  let at = 0, bed = new Bed(plan.puzzles[0]), settled: Crop[] = [], sel = 0, pass: Pass = 'intro', next: Pass = 'spirit', passNo = 0, touched = false, solved = false, fullLeft = 0, gardens = 0, over = false, ended = false;
  let hints = 0, wilts = 0, score = 0, hour = free ? 0.02 : 0.05, sing = 0, joy = 0, stepNow = -1, lastStep = -1, hold: number | null = null, held = false, ghost: { part: number; step: number; until: number } | null = null, guests: { kind: Guest; since: number }[] = [], notes: { x: number; y: number; t: number; kind: PlantKind; level: number }[] = [], rate = 1, rateAt = 0, water = 0, dawnAt = 0, freeTime = 0, idle = 0, told = { water: false, hint: false }, frameKey = '', bedLayer: HTMLCanvasElement | null = null, rimLayer: HTMLCanvasElement | null = null, padDown: { pad: number; t: number } | null = null, plantings = 0, clean = true, perfect = 0;
  /** When each plot was last touched: a plant that is still being grown is not judged yet. */
  const tapped: number[] = [];
  const parts = () => bed.puzzle.parts, voices = (): Voice[] => (free ? FREE : parts().map((p) => p.voice));
  const crops = (): Crop[] => (free ? FREE.map((voice, part) => ({ voice, row: freeRows[part], part, settled: false })) : [...settled, ...parts().map((p, part) => ({ voice: p.voice, row: bed.plots[part].map((x) => x.level), part, settled: false }))]);
  const id = (c: Crop, step: number) => c.voice.name + c.voice.instrument + ':' + step;
  const lookOf = (k: string): Look => { let l = looks.get(k); if (!l) { l = { grow: 0, bloom: 0, droop: 0, pulse: 0, level: 1 }; looks.set(k, l); } return l; };

  /* ---------- music: one short song per pass, always one ahead ---------- */
  const chordAt = (n: number) => (free ? [[48, 55, 60, 64], [45, 52, 60, 64], [41, 53, 57, 60], [43, 50, 59, 62]] : plan.chords)[((n % 4) + 4) % 4];
  const song = (kind: Pass, n: number): Song => {
    const chord = chordAt(n), len = L * 96, list: Song['parts'] = [], row = (voice: Voice, r: number[], gain: number, tag: string) => { list.push({ id: tag + voice.name, instrumentId: voice.instrument, volume: 0.62 * gain, reverb: voice.instrument.startsWith('kit') ? 0.08 : 0.28, notes: r.flatMap((lv, s) => (lv ? [event(s, voice, lv)] : [])) }); };
    const soft = (v: number, i: number) => ({ id: 'c' + n + i, t: 0, d: len, n: v, v: 0.6 });
    list.push({ id: 'pad', instrumentId: 'synth:warm-pad', volume: kind === 'spirit' ? 0.13 : 0.2, reverb: 0.4, notes: chord.map(soft) });
    for (const c of settled) row(c.voice, c.row, kind === 'spirit' ? 0.42 : 0.85, 's');
    if (free) FREE.forEach((v, i) => { const shifted = v.kind === 'fern' ? { ...v, notes: [chord[2]] } : v; row(shifted, freeRows[i], 1, 'f'); if (v.kind === 'fern') row({ ...v, name: 'Fern2', notes: [chord[3]] }, freeRows[i], 0.8, 'f'); });
    else if (kind === 'spirit') parts().forEach((p) => { row(p.voice, p.target, 1.1, 'v'); list.push({ id: 'h' + p.voice.name, instrumentId: 'synth:choir', volume: 0.2, reverb: 0.5, notes: p.target.flatMap((lv, s) => (lv ? [{ id: 'h' + s, t: s * 24, d: 20, n: p.voice.hum || p.voice.notes[lv - 1], v: 0.7 }] : [])) }); });
    else if (kind !== 'intro') parts().forEach((p, i) => row(p.voice, bed.plots[i].map((x) => x.level), 1.1, 'v'));
    if (kind === 'full') { const tl = [{ t: 0, d: 384, root: chord[0] % 12, tones: chord.map((v) => v % 12) }]; list.push({ id: 'arp', instrumentId: season === 'winter' ? 'synth:music-box' : 'synth:kalimba', volume: 0.26, reverb: 0.4, notes: arpeggio(tl, season === 'winter' ? '0 1 2' : '0 1 2 3', 48, 1, { lo: 72, hi: 88, vel: 0.55 }).filter((e) => e.t < len) }); list.push({ id: 'strings', instrumentId: 'synth:strings', volume: 0.17, reverb: 0.5, notes: chord.slice(1).map((v, i) => ({ ...soft(v + 12, i), id: 'st' + i })) }); if (!settled.some((c) => c.voice.kind === 'gourd') && !parts().some((p) => p.voice.kind === 'gourd')) list.push({ id: 'low', instrumentId: 'synth:finger-bass', volume: 0.4, notes: [0, L * 2].map((s) => ({ id: 'b' + s, t: s * 24, d: 40, n: chord[0] - 12, v: 0.8 })) }); }
    return { bpm, beats: L, bar: L, parts: list };
  };
  const plantedByHand = () => bed.plots.some((r) => r.some((p) => p.level && !p.given));
  const decide = (): Pass => { if (free) return 'garden'; if (solved) return fullLeft > 0 || at === 2 ? 'full' : 'intro'; if (!plantedByHand()) return 'spirit'; return pass === 'spirit' ? 'garden' : 'spirit'; };
  const line = () => { host.music.queue(song(next, passNo + 1), { at: 'end' }); };

  const instruments = [...new Set((free ? FREE : plan.puzzles.flatMap((p) => p.parts.map((x) => x.voice))).map((v) => v.instrument))];
  void host.audio.preload([...instruments, 'fx:pop', 'fx:magic-wand', 'fx:wind-chimes']);
  host.setAxes([{ id: 'K1', label: 'Water', initial: 0.4 }, { id: 'F1', label: 'Sun', initial: 0.75 }]);

  /* ---------- pads ---------- */
  const pads = () => {
    const out: Record<number, PadLook> = {}, v = voices()[sel];
    for (let s = 0; s < steps; s++) {
      const p = free ? { level: freeRows[sel][s], given: false } : bed.plots[sel][s], up = p.level + 1 > v.notes.length ? 0 : p.level + 1, color = p.level ? (v.kind === 'bell' || v.kind === 'star' ? RISE[p.level - 1] : COLOR[v.kind]) : mixHex(COLOR[v.kind], '#2b2440', s % 4 === 0 ? 0.45 : 0.68);
      const sounding = p.given || solved ? p.level : up, sound: PadLook['sound'] = sounding ? (v.instrument.startsWith('kit') ? { type: 'sound', instrumentId: v.instrument, note: v.notes[sounding - 1] } : { type: 'note', instrumentId: v.instrument, note: v.notes[sounding - 1] }) : { type: 'sound', instrumentId: 'fx:pop' };
      out[s] = { label: COUNT[s] + (v.notes.length > 1 && p.level ? '  ↑' + p.level : ''), emoji: p.level ? v.emoji : ' ', color, sound, volume: sounding ? v.gain : 0.35, glow: ghost?.step === s && ghost.part === sel };
    }
    host.setPads(out);
  };
  const buttons = () => host.setButtons(free ? { A: 'Next seed', B: 'Finish' } : { A: voices().length > 1 ? 'Next seed' : null, B: 'Listen / hold: hint' });
  const goal = () => { if (free) { const n = freeRows.flat().filter(Boolean).length; host.hud({ goal: n + (n === 1 ? ' plant' : ' plants'), score }); return; } let right = 0, total = 0; parts().forEach((_, i) => { const c = bed.counts(i); right += d === 'expert' ? c.planted : c.right; total += c.want; }); host.hud({ goal: (at + 1) + ' of 3: ' + bed.puzzle.name, progress: (at + (solved ? 1 : Math.min(0.95, right / total))) / 3, score }); };
  const opening = () => {
    if (free) { host.prompt('Tap plots to plant. A changes the seed.', { pads: [0, 4, 8, 12], button: 'A' }); return; }
    if (season === 'spring' && at === 0) host.prompt('Follow the ' + who + '. Where is it when the spirit sings?');
    else if (season === 'summer' && at === 0) host.prompt('Two voices now. A changes the seed in your hand.', { button: 'A' });
    else if (season === 'autumn' && at === 0) host.prompt('Tap again and it grows. Taller sings higher.', { pads: [0] });
    else if (season === 'winter' && at === 0) host.prompt('Three rows only. The top one sleeps under ice.');
    else host.prompt(bed.puzzle.line + '.');
  };
  const begin = () => { sel = 0; solved = false; touched = false; gardens = 0; idle = 0; ghost = null; plantings = 0; bed.puzzle.parts.forEach((p, i) => p.target.forEach((lv, s) => { if (bed.plots[i][s].given) { const l = lookOf(p.voice.name + p.voice.instrument + ':' + s); l.level = lv; } })); pads(); buttons(); goal(); opening(); };
  host.banner(free ? 'Free garden' : season[0].toUpperCase() + season.slice(1), free ? 'Everything grows here' : plan.puzzles[0].name + '. ' + plan.puzzles[0].line, 2.8);
  begin(); if (free) next = 'garden';
  host.music.play(song('intro', 0)); line();

  /* ---------- the flow ---------- */
  const frameOf = (): Frame => {
    const s = host.safe, phone = host.size.w <= 720 && host.size.h > host.size.w, top = s.y + (phone ? 74 : 0), h = Math.max(130, s.h - (phone ? 78 : 86)), wide = Math.min(s.w * (phone ? 0.42 : 0.355), h * 0.6), front = top + h * (phone ? 0.86 : 0.86);
    return { cx: s.x + s.w / 2 + (phone ? 0 : s.w * 0.015), front, back: front - Math.min(h * 0.46, wide * 0.92), wide, narrow: wide * 0.76, cell: wide / 2 };
  };
  let f = frameOf();
  const spot = (step: number, kind: PlantKind) => { const c = plotAt(f, step), [x, y] = SPOT[kind]; return { x: c.x + x * c.s, y: c.y - y * c.s * 0.62, s: c.s }; };
  const spiritAt = () => { const s = host.safe, phone = host.size.w <= 720 && host.size.h > host.size.w; return phone ? { x: s.x + s.w - 40, y: s.y + 74 + 34, s: 25 } : { x: s.x + s.w * 0.885, y: s.y + s.h * 0.2, s: Math.min(78, s.h * 0.095) }; };
  const solve = () => {
    solved = true; joy = 1; fullLeft = at === 2 ? 4 : 2; const own = bed.wilts; wilts += own; hints += bed.hints; if (own || bed.hints) clean = false; else perfect++;
    score += 300 + Math.max(0, 200 - own * 40) + (bed.hints ? 0 : 100); if (own === 0) host.achieve('greenears'); if (gardens < 2) host.achieve('firstlisten');
    host.prompt(null); host.caption('Everything opens at once'); host.audio.play('fx:magic-wand', { gain: 0.35 }); host.audio.chord(season === 'winter' ? 'synth:glockenspiel' : 'synth:kalimba', chordAt(passNo).map((n) => n + 24), { strum: 0.07, gain: 0.8, duration: 1 });
    host.banner(own === 0 && !bed.hints ? 'Perfect ear!' : ['It grows!', 'In full bloom!', 'The whole garden sings!'][at], at === 2 ? undefined : 'Listen to it', 2);
    parts().forEach((p, i) => p.target.forEach((lv, s) => { if (lv) { const q = spot(s, p.voice.kind); host.after(0.04 * s, () => bits.burst(q.x, q.y - q.s * heightOf(p.voice.kind, lv), 10, { color: i ? '#ffd1e3' : '#ffe9a8', speed: 130, gravity: 60, size: 5, life: 1.3, drag: 1.4 })); } }));
    guests.push({ kind: GUESTS[(at + SEASONS.indexOf(season)) % 5], since: host.time }); next = 'full'; line(); pads(); goal();
  };
  const finish = () => {
    if (ended) return; ended = true;
    if (free) {
      const rows = FREE.map((voice, i) => ({ voice, row: freeRows[i] })).filter((r) => r.row.some(Boolean)), n = freeRows.flat().filter(Boolean).length;
      if (n) { const j = toJam(16, [rows]); host.offerJam({ name: 'Free garden', bpm: Math.round(bpm * rate), bars: j.bars, notes: j.notes }); }
      host.finish({ win: true, stars: 3, score: score + n * 10, headline: n ? 'A garden of your own' : 'A quiet garden', stats: [{ label: 'Plants', value: String(n) }, { label: 'Guests', value: String(guests.length) }], tip: n ? 'Take it to the studio and let it grow there.' : 'Next time plant a mushroom on 1, 2, 3 and 4.' }); return;
    }
    const stars = starsFor(hints, wilts, d), j = toJam(steps, plan.puzzles.map((p) => p.parts.map((x) => ({ voice: x.voice, row: x.target }))));
    host.offerJam({ name: season[0].toUpperCase() + season.slice(1) + ' garden', bpm: Math.round(bpm * rate), bars: j.bars, notes: j.notes });
    host.achieve('bloom'); if (season === 'winter' && hints === 0) host.achieve('snowdance');
    const year = [...new Set([...(host.load<string[]>('year') ?? []), season])]; host.save('year', year); if (SEASONS.every((s) => year.includes(s))) host.achieve('fullyear');
    host.finish({ win: true, stars, score: score + (clean ? 500 : 0), headline: { spring: 'Spring has sprung', summer: 'Midsummer night', autumn: 'A golden harvest', winter: 'The snow is singing' }[season], stats: [{ label: 'Hints', value: String(hints) }, { label: 'Wrong plants', value: String(wilts) }, { label: 'Perfect puzzles', value: perfect + ' of 3' }], tip: stars === 3 ? 'Now try it on Expert: buds stay closed until you are done.' : hints ? 'Press B to hear the loop again. Listening is free.' : 'Count along: every row is one beat.' });
  };
  const newPass = () => {
    passNo = Math.round(host.music.beat / L); pass = next;
    if (pass === 'garden' && !free) { gardens++; if (season === 'spring' && at === 0 && gardens === 1) host.prompt('Now your garden plays. Right plants open.'); }
    if (pass === 'spirit' && !free) { host.caption('The spirit sings: ' + parts().map((p) => p.voice.name.toLowerCase()).join(' and ')); if (season === 'spring' && at === 0 && !touched && passNo >= 3) host.prompt('Tap a plot. Plant the ' + parts()[0].voice.name.toLowerCase() + ' where you heard it.', { pads: Array.from({ length: 16 }, (_, i) => i) }); }
    if (pass === 'full') fullLeft--;
    if (solved && at === 2 && fullLeft < 0) { over = true; finish(); return; }
    if (pass === 'intro' && solved) {
      settled = [...settled, ...parts().map((p) => ({ voice: p.voice, row: [...p.target], part: -1, settled: true }))]; at++; bed = new Bed(plan.puzzles[at]); host.banner(bed.puzzle.name, bed.puzzle.line, 2.2); begin();
    }
    next = decide(); line();
  };
  host.music.onBeat((b) => { if (b >= 0 && b % L === 0 && !ended && b > 0) newPass(); });

  const sparkle = (step: number, v: Voice, level: number, good: boolean) => { const q = spot(step, v.kind); bits.burst(q.x, q.y - q.s * heightOf(v.kind, level) * 0.8, good ? 12 : 5, { color: good ? '#ffe9a8' : '#9a8fb0', speed: good ? 110 : 50, gravity: 70, size: 4, life: 0.9, drag: 1.5 }); };
  const onStep = (s: number) => {
    stepNow = s; const heard = (row: number[], voice: Voice, key: string) => { if (row[s]) { lookOf(key).pulse = 1; } };
    for (const c of settled) heard(c.row, c.voice, id(c, s));
    if (pass === 'intro') return;
    if (free) { FREE.forEach((v, i) => heard(freeRows[i], v, v.name + v.instrument + ':' + s)); if (freeRows.some((r) => r[s])) joy = Math.max(joy, 0.5); return; }
    if (pass === 'spirit') parts().forEach((p) => { const lv = p.target[s]; if (!lv) return; sing = 1; const a = spiritAt(); notes.push({ x: a.x, y: a.y, t: 0, kind: p.voice.kind, level: lv }); if (d === 'chill') { const q = plotAt(f, s); bits.burst(q.x, q.y, 7, { color: '#d8ffb0', speed: 60, gravity: -40, size: 4, life: 0.8 }); } });
    else {
      parts().forEach((p, i) => heard(bed.plots[i].map((x) => x.level), p.voice, p.voice.name + p.voice.instrument + ':' + s));
      if (!solved && host.time - (tapped[s] ?? -9) > 0.7) for (const j of bed.judge(s)) { const v = parts()[j.part].voice; if (d === 'expert') continue; sparkle(s, v, bed.plots[j.part][s].level, j.right); if (j.right) { score += 50; joy = Math.max(joy, 0.6); } else { host.caption('That one droops: not here' + (v.notes.length > 1 && parts()[j.part].target[s] ? ', or not that high' : '')); if (season === 'spring' && at === 0) host.prompt('Drooping plants are in the wrong place. Tap to pull.'); } goal(); }
      if (d === 'expert' && s === steps - 1 && !solved) { const n = parts().reduce((q, _, i) => q + bed.counts(i).right, 0), all = parts().reduce((q, _, i) => q + bed.counts(i).want, 0); host.caption(n + ' of ' + all + ' plants are where they belong'); }
    }
  };
  const tapPlot = (step: number) => {
    idle = 0; if (step >= steps || solved || over) return; tapped[step] = host.time; const v = voices()[sel], q = spot(step, v.kind), key = v.name + v.instrument + ':' + step; let level: number;
    if (free) level = freeRows[sel][step] = (freeRows[sel][step] + 1) % (v.notes.length + 1); else { if (bed.plots[sel][step].given) { lookOf(key).pulse = 1; return; } level = bed.tap(sel, step); }
    touched = true; const l = lookOf(key); if (level) { if (l.grow < 0.05) l.bloom = l.droop = 0; l.level = level; l.pulse = 1; plantings++; if (free) score += 5; bits.burst(q.x, q.y, 9, { color: '#b98a5a', speed: 120, gravity: 420, size: 4, life: 0.5, from: -Math.PI, to: 0 }); } else bits.burst(q.x, q.y, 6, { color: '#e8dcc8', speed: 90, gravity: 200, size: 4, life: 0.4 });
    if (ghost && ghost.step === step && ghost.part === sel && level === (free ? level : parts()[sel].target[step])) ghost = null;
    if (!free && bed.solved) { solve(); return; }
    if (free && guests.length < Math.min(5, Math.floor(freeRows.flat().filter(Boolean).length / 4))) { guests.push({ kind: GUESTS[guests.length], since: host.time }); host.caption('Someone has come to listen'); if (guests.length === 5) host.achieve('party'); }
    if (free && plantings === 6) host.prompt('K1 waters the tempo. F1 moves the sun.', { axes: ['K1', 'F1'] }); if (free && plantings === 12) host.prompt(null);
    if (next === 'garden' || (!free && pass === 'spirit')) { next = 'garden'; line(); } pads(); goal();
    if (!free && at === 0 && plantings === 1 && season !== 'autumn' && season !== 'summer') host.prompt('Good. Now the others.');
  };
  const hint = () => {
    if (free || solved) return; const h = bed.hint(sel); if (!h) return; if (d !== 'chill') bed.hints++; sel = h.part; ghost = { part: h.part, step: h.step, until: host.time + 9 }; host.audio.play('fx:wind-chimes', { gain: 0.3 }); host.caption('A firefly settles on a plot');
    host.prompt(h.level === 0 ? 'Nothing grows here. Pull it out.' : parts()[h.part].voice.notes.length > 1 ? 'Here. ' + h.level + (h.level === 1 ? ' tap' : ' taps') + ' high.' : 'Here. Trust the firefly.', { pads: [h.step] }); pads();
  };

  /* ---------- picture ---------- */
  const layer = (draw: (g: CanvasRenderingContext2D) => void, old: HTMLCanvasElement | null) => { const c = old ?? document.createElement('canvas'), { w, h, dpr } = host.size; c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); const g = c.getContext('2d') as CanvasRenderingContext2D; g.setTransform(dpr, 0, 0, dpr, 0, 0); draw(g); return c; };
  const weather = (g: CanvasRenderingContext2D, w: number, h: number, t: number) => {
    const n = host.quality === 0 ? 14 : 34, calm = host.calm; if (calm && season === 'spring') return;
    for (let i = 0; i < n; i++) { const a = (i * 0.618) % 1, b = (i * 0.377) % 1, x = ((a * w + t * (8 + b * 16)) % (w + 40)) - 20; if (mood === 'winter') { const y = ((b * h + t * (18 + a * 26)) % (h + 20)) - 10; g.fillStyle = 'rgb(255 255 255 / 0.8)'; g.beginPath(); g.arc(x + Math.sin(t + i) * 9, y, 1.3 + b * 2.2, 0, 7); g.fill(); } else if (mood === 'autumn' || mood === 'spring') { const y = ((b * h + t * (14 + a * 20)) % (h + 20)) - 10; if (i % 2) continue; g.save(); g.translate(x + Math.sin(t * 0.8 + i) * 22, y); g.rotate(t * (0.6 + b) + i); g.fillStyle = light.tint(mood === 'spring' ? '#ffd0e2' : i % 4 ? '#e8892f' : '#d6523b'); g.beginPath(); g.ellipse(0, 0, 6, 3, 0, 0, 7); g.fill(); g.restore(); } }
    if (light.dark > 0.1 || mood === 'summer') { g.globalCompositeOperation = 'lighter'; for (let i = 0; i < n * 0.7; i++) { const a = (i * 0.618) % 1, b = (i * 0.377) % 1, x = f.cx + (a - 0.5) * f.wide * 2.7 + Math.sin(t * 0.5 + i * 2) * 34, y = f.front - b * (f.front - f.back) * 1.5 + Math.cos(t * 0.7 + i) * 18, p = (0.5 + 0.5 * Math.sin(t * 2.2 + i * 1.7)) * (mood === 'summer' ? 0.3 + light.dark * 0.7 : light.dark); glow(g, x, y, 9, '#e9ff8a', p); } g.globalCompositeOperation = 'source-over'; }
  };
  const falls = (g: CanvasRenderingContext2D, t: number) => { for (const u of [0.18, 0.79]) { const a = place(f, u, -0.11), w = f.cell * 0.17, len = f.cell * 1.25, flow = t * (0.7 + water * 1.6); if (mood === 'winter') { g.fillStyle = light.tint('#d9efff'); for (let i = 0; i < 5; i++) { const x = a.x - w / 2 + (i / 4) * w; g.beginPath(); g.moveTo(x - w * 0.13, a.y); g.lineTo(x + w * 0.13, a.y); g.lineTo(x, a.y + len * (0.3 + ((i * 7) % 5) * 0.07)); g.fill(); } continue; } const k = g.createLinearGradient(0, a.y, 0, a.y + len); k.addColorStop(0, alpha(light.tint('#bfeaff'), 0.95)); k.addColorStop(1, alpha(light.tint('#ffffff'), 0)); g.fillStyle = k; g.beginPath(); g.moveTo(a.x - w / 2, a.y - f.cell * 0.05); g.lineTo(a.x + w / 2, a.y - f.cell * 0.05); g.quadraticCurveTo(a.x + w * 0.62, a.y + len * 0.5, a.x + w * 0.85, a.y + len); g.lineTo(a.x - w * 0.85, a.y + len); g.quadraticCurveTo(a.x - w * 0.62, a.y + len * 0.5, a.x - w / 2, a.y - f.cell * 0.05); g.fill(); g.strokeStyle = 'rgb(255 255 255 / 0.65)'; g.lineWidth = 2; g.lineCap = 'round'; for (let i = 0; i < 7; i++) { const q = (flow + i * 0.143) % 1, x = a.x + (((i * 0.618) % 1) - 0.5) * w * (1 + q * 0.6), y = a.y + q * len; g.globalAlpha = 1 - q; g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + len * 0.1); g.stroke(); } g.globalAlpha = 1; } };
  const tray = (g: CanvasRenderingContext2D, phone: boolean, t: number) => {
    const s = host.safe, vs = voices(), small = phone || free, cw = phone ? (free ? 32 : 62) : free ? 62 : 172, ch = phone ? (free ? 36 : 50) : free ? 66 : 84, x0 = s.x + (phone ? 6 : 18), y0 = s.y + (phone ? (free ? 76 : 76) : 14);
    vs.forEach((v, i) => {
      const x = x0 + (small ? (phone ? i * (cw + 4) : (i % 2) * (cw + 7)) : 0), y = y0 + (phone ? 0 : free ? Math.floor(i / 2) * (ch + 7) : i * (ch + 10)), on = i === sel; g.fillStyle = on ? 'rgb(20 14 36 / 0.78)' : 'rgb(20 14 36 / 0.45)'; g.beginPath(); g.roundRect(x, y, cw, ch, 14); g.fill(); g.strokeStyle = on ? '#fff6d8' : 'rgb(255 255 255 / 0.18)'; g.lineWidth = on ? 2.5 : 1; g.stroke();
      const iconX = small ? x + cw / 2 : x + 40, size = phone ? (free ? 46 : 58) : free ? 88 : 116; g.globalAlpha = on ? 1 : 0.65; plant(g, v.kind, iconX, y + ch * (small && !free ? 0.74 : 0.88), size * (v.kind === 'bell' || v.kind === 'star' ? 0.8 : 1), { t, grow: 1, bloom: 1, droop: 0, pulse: 0, level: Math.min(3, v.notes.length), levels: v.notes.length, seed: i });
      if (!free) { const c = bed.counts(i), done = d === 'expert' && !solved ? c.planted : c.right; if (!phone) { g.fillStyle = '#ffffff'; g.font = '750 16px ' + FONT; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText(v.name, x + 76, y + 27, cw - 84); } for (let k = 0; k < c.want; k++) { const px = phone ? x + cw / 2 + (k - (c.want - 1) / 2) * Math.min(8, (cw - 8) / c.want) : x + 82 + k * Math.min(13, 84 / c.want), py = phone ? y + ch - 7 : y + 54; g.fillStyle = k < done ? '#ffe07a' : 'rgb(255 255 255 / 0.25)'; g.beginPath(); g.arc(px, py, phone ? 2.6 : 4.6, 0, 7); g.fill(); } } g.globalAlpha = 1;
    });
    if (free && !phone) label(g, vs[sel].name, x0 + cw + 4, y0 + 4 * (ch + 7) + 14, 18);
  };

  return {
    frame(dt) {
      const { w, h } = host.size, t = host.time, beat = host.music.beat, phone = w <= 720 && h > w; f = frameOf();
      if (dt) {
        const pos = ((beat % L) + L) % L, s = Math.min(steps - 1, Math.floor(pos * 4 + 0.02)); if (beat >= 0 && !ended && s !== lastStep) { for (let k = lastStep < 0 || s < lastStep ? 0 : lastStep + 1; k <= s; k++) onStep(k); lastStep = s; }
        const r = Math.round((0.75 + host.axis('K1') * 0.62) * 20) / 20; if (r !== rate && t > rateAt) { rate = r; rateAt = t + 0.22; host.music.setRate(r); } water = damp(water, host.axis('K1'), 4, dt);
        const sun = host.axis('F1'); host.audio.filter(sun > 0.7 ? 0.5 : lerp(0.36, 0.5, sun / 0.7));
        if (free) { freeTime += dt; const cycle = 200; if (!dawnAt) { hour = Math.min(1, freeTime / cycle); if (hour > 0.9) host.achieve('nightowl'); if (freeTime > cycle + 45) { dawnAt = t; host.prompt('Morning again. B when you are ready to go.', { button: 'B' }); } } else hour = Math.max(0, 1 - (t - dawnAt) / 14); if (freeTime > 380) finish(); }
        else hour = damp(hour, solved && at === 2 ? 0.97 : [0.06, 0.36, 0.68][at], 0.35, dt);
        idle += dt; if (!free && !solved && idle > 26 && !told.hint) { told.hint = true; host.prompt(d === 'chill' ? 'Stuck? Hold B and a firefly will help.' : 'Stuck? Hold B for a firefly. It costs a star.', { button: 'B' }); }
        if (!free && !told.water && at === 1 && touched) { told.water = true; host.prompt('K1 waters: slower or faster. F1 is the sun.', { axes: ['K1', 'F1'] }); }
        if (hold !== null && !held && t - hold > 0.5) { held = true; hint(); }
        if (padDown && t - padDown.t > 0.55) { const step = padDown.pad; padDown = null; if (!solved && step < steps && (free ? freeRows[sel][step] : bed.plots[sel][step].level) && voices()[sel].notes.length > 1) { const gone = free ? ((freeRows[sel][step] = 0), true) : bed.pull(sel, step); if (gone) { host.audio.play('fx:pop', { gain: 0.35 }); if (next === 'garden') line(); pads(); goal(); if (!free && bed.solved) solve(); } } }
        if (ghost && t > ghost.until) { ghost = null; pads(); }
      }
      light.set(hour, host.axis('F1')); bits.update(dt); sing = Math.max(0, sing - dt * 3.2); joy = Math.max(solved ? 0.7 : 0, joy - dt * 0.8);
      const key = [light.key, w, h, f.cx, f.front, f.wide, host.size.dpr].join(); if (key !== frameKey) { frameKey = key; bedLayer = layer((q) => island(q, f, light, steps === 12), bedLayer); rimLayer = layer((q) => rim(q, f, light), rimLayer); }
      const g = view.begin(), float = host.calm ? 0 : Math.sin(t * 0.6) * f.cell * 0.02;
      sky(g, w, h, light, t, hour, f.back); distance(g, w, h, light, t, host.calm);
      g.save(); g.translate(0, float); falls(g, t); if (bedLayer) g.drawImage(bedLayer, 0, 0, w, h);
      // where the loop is
      const spiritTurn = pass === 'spirit', frac = clamp((((beat % L) + L) % L) * 4 - Math.floor((((beat % L) + L) % L) * 4)), here = plotAt(f, Math.max(0, stepNow)), ring = spiritTurn ? '#d8ffb0' : '#ffe07a';
      if (beat >= 0 && !ended) { g.save(); g.globalCompositeOperation = 'lighter'; g.translate(here.x, here.y); g.scale(1, 0.5); glow(g, 0, 0, here.s * 0.72, ring, 0.75 * (1 - frac * 0.5)); g.restore(); }
      if (rimLayer) g.drawImage(rimLayer, 0, 0, w, h);
      const all = crops(), bump = Math.max(0, 1 - (beat % 1) * 2.4);
      guests.forEach((q, i) => { const [u, v, face] = SEATS[i % 5], p = place(f, u, v), k = ease.out(clamp((t - q.since) / 1.6)), x = p.x + (1 - k) * (u > 0.5 ? 1 : -1) * w * 0.35; guest(g, q.kind, x, p.y, p.s * (phone ? 0.42 : 0.5), k < 1 ? Math.abs(Math.sin(t * 9)) : bump, t + i, face, light.tint); });
      for (let row = steps / 4 - 1; row >= 0; row--) for (let col = 0; col < 4; col++) {
        const step = row * 4 + col; if (ghost?.step === step) { const q = plotAt(f, step); sprout(g, q.x, q.y, q.s * 1.4, t, light.tint); }
        const at4 = all.map((c) => ({ c, k: id(c, step), y: SPOT[c.voice.kind][1] })).sort((a, b) => b.y - a.y);
        for (const { c, k } of at4) {
          const level = c.row[step], l = looks.get(k); if (!level && !l) continue; const q = l ?? lookOf(k), plot = c.settled || free ? null : bed.plots[c.part][step], good = c.settled || free || solved || (d !== 'expert' && !!plot?.judged && bed.right(c.part, step)), bad = !!plot && plot.judged && !good && d !== 'expert' && !!level;
          q.grow = level ? Math.min(1, q.grow + dt * 3.4) : Math.max(0, q.grow - dt * 6); if (!level && q.grow <= 0) { looks.delete(k); continue; } if (level) q.level = level;
          q.bloom = damp(q.bloom, good ? 1 : 0, 7, dt); q.droop = damp(q.droop, bad ? 1 : 0, 6, dt); q.pulse = Math.max(0, q.pulse - dt * 3.6);
          const p = spot(step, c.voice.kind); plant(g, c.voice.kind, p.x, p.y, p.s * (c.settled ? 0.86 : 1.04), { t, grow: q.grow, bloom: q.bloom, droop: q.droop, pulse: q.pulse, level: q.level, levels: c.voice.notes.length, seed: step + c.part, c: light.tint });
        }
      }
      // the visitor walks the loop, one plot per sixteenth
      if (beat >= 0) { const n = (stepNow + 1) % steps, a = plotAt(f, Math.max(0, stepNow)), b = plotAt(f, n), k = ease.inOut(clamp((frac - 0.35) / 0.65)), hopY = Math.sin(k * Math.PI) * f.cell * 0.12, x = lerp(a.x, b.x, k), y = lerp(a.y, b.y, k) - f.cell * (who === 'robin' ? 0.62 : 0.72) - hopY; g.fillStyle = 'rgb(10 12 30 / 0.22)'; g.beginPath(); g.ellipse(x, lerp(a.y, b.y, k), f.cell * 0.1, f.cell * 0.035, 0, 0, 7); g.fill(); visitor(g, who, x, y, f.cell * (phone ? 0.3 : 0.23), t, light.tint); }
      if (ghost) { const p = plotAt(f, ghost.step); g.globalCompositeOperation = 'lighter'; const x = p.x + Math.sin(t * 3) * p.s * 0.1, y = p.y - p.s * (0.42 + Math.sin(t * 4.3) * 0.05); glow(g, x, y, p.s * 0.5, '#e9ff8a', 0.9); glow(g, x, y, p.s * 0.12, '#ffffff', 1); g.globalCompositeOperation = 'source-over'; }
      g.restore(); bits.draw(g); below(g, w, h, Math.min(h * 0.98, f.front + f.cell * 1.35), light, t); weather(g, w, h, t);
      // the spirit, and what it sings
      const a = spiritAt(); for (const q of notes) { q.t += dt; const k = q.t / 1.1, x = a.x - a.s * (0.9 + k * 1.5), y = a.y + a.s * 0.5 - (q.level - 1) * a.s * 0.42 - k * a.s * 0.3; g.globalAlpha = clamp((1 - k) * 2.4); plant(g, q.kind, x, y, a.s * 1.25, { t, grow: Math.min(1, q.t * 8), bloom: 1, droop: 0, pulse: clamp(1 - q.t * 4), level: q.level, levels: 5, seed: 1 }); g.globalAlpha = 1; } notes = notes.filter((q) => q.t < 1.1);
      spirit(g, a.x, a.y, a.s, t, { sing, listen: pass === 'garden' && !free && !solved ? 1 : 0, joy, color: { spring: '#9be07a', summer: '#ffd45e', autumn: '#ffa866', winter: '#a9d8ff', free: '#c9a6ff' }[mood] });
      if (!free && !ended) { const text = solved ? 'Together' : pass === 'spirit' ? 'Listen' : pass === 'garden' ? 'Your garden' : 'Ready', size = phone ? 13 : 18, pw = phone ? 88 : 132, ph = size * 1.7, x = a.x - pw / 2 - (phone ? 6 : 0), y = a.y + a.s * (phone ? 1.1 : 1.35); g.fillStyle = 'rgb(20 14 36 / 0.6)'; g.beginPath(); g.roundRect(x, y, pw, ph, ph / 2); g.fill(); g.save(); g.clip(); g.fillStyle = alpha(ring, 0.4); g.fillRect(x, y, pw * clamp((((beat % L) + L) % L) / L), ph); g.restore(); g.fillStyle = '#ffffff'; g.font = '750 ' + size + 'px ' + FONT; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, x + pw / 2, y + ph / 2 + 0.5); }
      if (!ended) tray(g, phone, t);
    },
    pad(hit) { padDown = { pad: hit.pad, t: host.time }; tapPlot(hit.pad); },
    padUp(pad) { if (padDown?.pad === pad) padDown = null; },
    button(b, down) {
      if (over || ended) return;
      if (b === 'A') { if (down && voices().length > 1) { sel = (sel + 1) % voices().length; idle = 0; const v = voices()[sel]; host.audio.play(v.instrument, { note: v.notes[0], gain: 0.6, duration: 0.3 }); host.caption(v.name + ' seeds'); pads(); } return; }
      if (free) { if (down) finish(); return; }
      if (down) { hold = host.time; held = false; } else { if (hold !== null && !held && !solved) { idle = 0; next = 'spirit'; line(); host.caption('Once more, please'); } hold = null; }
    },
    peek: () => ({ season: mood, puzzle: at, of: free ? 0 : 3, steps, sel, solved, pass, step: stepNow, hour, parts: free ? FREE.map((v, i) => ({ levels: v.notes.length, plots: freeRows[i] })) : parts().map((p, i) => ({ kind: p.voice.kind, levels: p.voice.notes.length, target: p.target, plots: bed.plots[i].map((x) => x.level), given: p.given })), wilts: wilts + (solved ? 0 : bed.wilts), hints: hints + (solved ? 0 : bed.hints), guests: guests.length }),
  };
};
export default createGame;
