/** Crypt of Echoes: ties the rules (logic.ts) to music, sound, pads and pictures. */
import { note } from '../../../music/notation';
import type { NoteEvent } from '../../../types';
import type { CreateGame, PadLook } from '../../types';
import { clamp, damp, ease, glow, label, lerp, Particles, Shake, stageCanvas } from '../../kit/draw';
import { chest, ENEMIES, hero, LANTERN, merchant, shrine, voiceOf, type HeroPose, type Pose } from './actors';
import { Crypt, ITEM_ORDER, ITEMS, RELICS, type Event, type LevelId } from './logic';
import { Scene, type Light } from './scene';
import { floorSong, HARMONY, KEY } from './songs';
import { DRUM_SHAPES, drawTablet, padColor, spoken, type Rect } from './tablet';
import { noteName, SING_SCALE, SPELLS, type SpellId } from './tunes';

const DRUM_SOUNDS = [['kit:acoustic', 41], ['kit:acoustic', 38], ['kit:acoustic', 37], ['kit:industrial', 50]] as const;
const DRUM_NAMES = ['Boom', 'Crack', 'Tick', 'Clang'];
interface Floater { x: number; y: number; text: string; color: string; size: number; age: number; life: number }
interface Effect { id: SpellId | 'bomb'; age: number; life: number; power: number }

const createGame: CreateGame = async (host) => {
  const level = host.level as LevelId, run = new Crypt(level, host.difficulty, host.rng), view = stageCanvas(host), scene = new Scene(level, host.rng);
  const bits = new Particles(host.quality ? 420 : 160), shake = new Shake(host), shift = KEY[level], font = host.palette.font, accent = host.meta.color2, { audio, music } = host;
  const actor = document.createElement('canvas'), ag = actor.getContext('2d') as CanvasRenderingContext2D, dark = document.createElement('canvas'), dg = dark.getContext('2d') as CanvasRenderingContext2D;
  await audio.preload(['kit:acoustic', 'kit:industrial', 'kit:lofi', 'fx:hit', 'fx:gong', 'fx:power-up', 'fx:coin', 'fx:thunder', 'fx:explosion', 'fx:magic-wand', 'fx:glass', 'fx:boss', 'fx:ta-da', 'fx:game-over', 'fx:door-creak', 'fx:gulp', 'fx:wind-chimes', 'fx:cash', 'fx:wrong-buzzer', 'fx:impact']);

  const H: HeroPose = { t: 0, beat: 0, walk: 1, strike: 0, side: 1, guard: 0, hurt: 0, cast: 0, light: run.light, color: accent, dead: 0, cheer: 0 };
  const E: Pose = { t: 0, beat: 0, call: 0, lane: 0, hurt: 0, dead: 0, rise: 0, stage: 0, health: 1, frozen: false };
  let light = run.light, torch = run.light > 0.5 ? 1 : 0, open = 0, shrineGlow = 0, sold = 0, bubble = 0, floaters: Floater[] = [], effects: Effect[] = [], flash = 0, flashColor = '#ffffff', over = 0, bossSong = false, spellLast = '', taught = new Set<string>(), errors = 0, hits = 0, pickedPad = -1;
  let goal = '', shownHp = 1, passing = 0, zoom = 1.25;
  /** Sounds waiting for their beat. */
  let cues: { at: number; play: (time: number) => void }[] = [];
  let heard = new Set<object>(), chordsFor = '', played: { b: number; d: number; n: number; v: number; i: string }[] = [], turnCount = 0;
  const wind = audio.tone({ wave: 'noise', gain: 0.012, cutoff: 260, reverb: 0.3 });

  /* ---------- places on screen ---------- */
  const L = { narrow: false, tab: { x: 0, y: 0, w: 1, h: 1 } as Rect, ground: 1, u: 1, hx: 0, ex: 0, w: 1, h: 1, top: 0 };
  const layout = () => {
    const { w, h } = host.size, s = host.safe; L.w = w; L.h = h; L.narrow = s.w < 620;
    const flat = s.h < 420, th = L.narrow ? clamp(s.h * 0.3, 88, 124) : flat ? 104 : 168, foot = L.narrow ? 8 : flat ? 58 : 104, tw = Math.min(s.w - (L.narrow ? 14 : 60), 1060);
    L.tab = { x: s.x + (s.w - tw) / 2, y: s.y + s.h - foot - th, w: tw, h: th };
    L.ground = L.tab.y - (L.narrow ? 24 : 40); L.top = s.y + (L.narrow ? 44 : 8);
    L.u = clamp(Math.min((L.ground - L.top) / 296, s.w / 480), 0.4, 2.1);
    L.hx = s.x + s.w * (L.narrow ? 0.17 : 0.24); L.ex = s.x + s.w * (L.narrow ? 0.66 : 0.68);
    scene.prepare(L.ground, L.u, host.size.dpr);
  };
  layout();
  const say = (text: string, color: string, x = L.ex, y = L.ground - 120 * L.u, size = 26) => { if (floaters.length > 12) floaters.shift(); floaters.push({ x, y, text, color, size: size * (L.narrow ? 0.72 : 1), age: 0, life: 1 }); };
  const enemyX = () => L.ex + (1 - ease.out(E.rise)) * (L.w - L.ex + 200 * L.u);
  const enemyTop = () => (run.enemy ? ENEMIES[run.enemy.kind].tall * ENEMIES[run.enemy.kind].scale * L.u : 100 * L.u);
  const flare = (c: string, a: number) => { flashColor = c; flash = Math.max(flash, host.calm ? a * 0.4 : a); };

  /* ---------- sound ---------- */
  const cue = (at: number, play: (time: number) => void) => { cues.push({ at, play }); };
  const flushCues = (beat: number) => { const ahead = beat + 0.3 * music.bpm / 60; cues = cues.filter((c) => { if (c.at > ahead) return true; if (c.at > beat - 0.3) c.play(music.timeOf(c.at)); return false; }); };
  const enemyVoice = (pad: number, time: number) => {
    const kind = run.enemy?.kind;
    if (pad < 4) { const [id, n] = DRUM_SOUNDS[pad]; audio.play(id, { note: n, time, pitch: kind === 'gargoyle' || kind === 'doorkeeper' ? -5 : kind === 'bat' ? 5 : -2, gain: 0.95, pan: 0.35, reverb: 0.35 }); if (kind === 'king') audio.play('synth:organ', { note: [45, 52, 57, 64][pad] + shift, time, gain: 0.35, pan: 0.3, reverb: 0.4, duration: 0.25 }); }
    else { const n = SING_SCALE[pad - 4] + shift; audio.play(kind === 'king' ? 'synth:organ' : 'synth:choir', { note: n, time, gain: 0.75, pan: 0.3, reverb: 0.4, duration: 0.5 }); if (kind !== 'king') audio.play('synth:theremin', { note: n + 12, time, gain: 0.2, pan: 0.3, reverb: 0.4, duration: 0.35 }); }
  };
  const accompany = (id: SpellId, base: number, beat: number) => {
    const key = id + base; if (chordsFor === key) return; chordsFor = key;
    for (const c of SPELLS[id].chords) {
      if (base + c.at < beat - 0.1) continue;
      cue(base + c.at, (time) => { const spb = 60 / music.bpm; if (chordsFor !== key) return; audio.play('synth:finger-bass', { note: c.bass + shift, time, gain: 0.55, duration: c.d * spb * 0.9 }); audio.chord('synth:strings', c.notes.map((n) => n + shift), { time, gain: 0.42, duration: c.d * spb * 0.95, reverb: 0.35 }); });
      for (let k = 1; k < c.d; k++) cue(base + c.at + k, (time) => { if (chordsFor === key) audio.chord('synth:pizzicato', c.notes.map((n) => n + shift), { time, gain: 0.34, duration: 0.2, reverb: 0.2, pan: k % 2 ? -0.3 : 0.3 }); });
    }
    if (host.difficulty === 'chill') for (const n of SPELLS[id].notes) cue(base + n.at, (time) => { if (chordsFor === key) audio.play('synth:music-box', { note: n.n + shift, time, gain: 0.16, duration: 0.3 }); });
  };
  /** The band grows with the streak, and steps back when somebody else has the floor. */
  const band = () => {
    const { phase, combo } = run, mine = phase === 'turn', calm = phase === 'learn' || phase === 'demo', busy = phase === 'attack', c = run.enemy?.boss ? combo + 6 : combo;
    const want: Record<string, number> = { pulse: calm ? 0 : phase === 'shop' ? 0.4 : 1, snare: calm || c < 6 ? 0 : busy ? 0.4 : mine ? 0.5 : 0.9, hat: calm ? 0 : c < 3 ? 0.35 : busy ? 0.55 : 1, more: !calm && c >= 14 ? (busy ? 0.4 : 1) : 0, bass: 1, harm: 0.9, arp: c >= 9 ? 1 : phase === 'walk' ? 0.6 : 0, choir: c >= 18 || run.enemy?.boss ? 0.9 : 0, lead: phase === 'walk' || phase === 'shop' || phase === 'chest' ? 1 : c >= 24 && !busy ? 0.8 : 0 };
    if (calm || (mine && run.spells.length)) for (const p of HARMONY) want[p] = 0;
    // The spell's own band starts a hair early, so the floor's must have stopped by then.
    if (busy && run.to - music.beat < 0.35) for (const p of HARMONY) want[p] = 0;
    for (const [p, v] of Object.entries(want)) music.level(p, v);
  };
  music.play(floorSong(level, false), { loop: true });

  /* ---------- pads ---------- */
  const pads = (beat: number) => {
    const looks: Record<number, PadLook> = {}, room = run.here, { phase } = run, sing = phase === 'attack' && run.runes.some((r) => r.use === 'echo' && r.pad > 3), spell = room.type === 'learn' ? room.spell : run.spell, s = SPELLS[spell];
    for (let i = 0; i < 4; i++) looks[i] = { label: DRUM_NAMES[i], emoji: DRUM_SHAPES[i], color: padColor(i), volume: 1, sound: { type: 'sound', instrumentId: DRUM_SOUNDS[i][0], note: DRUM_SOUNDS[i][1] } };
    if (phase === 'shop' && room.type === 'shop') {
      for (let i = 1; i < 4; i++) delete looks[i]; looks[0] = { label: 'Go on', emoji: '➜', color: accent, glow: true };
      room.offers.forEach((o, i) => { const it = o.what === 'item' ? ITEMS[o.id as keyof typeof ITEMS] : o.what === 'relic' ? RELICS[o.id as keyof typeof RELICS] : { emoji: '❤️', name: 'New Heart' }; looks[4 + i] = { label: it.name, emoji: it.emoji, color: padColor(4 + i), off: o.sold || o.price > run.gems }; });
    } else if (phase === 'chest' && room.type === 'chest') { for (let i = 0; i < 4; i++) delete looks[i]; room.relics.forEach((r, i) => { looks[4 + i] = { label: RELICS[r].name, emoji: RELICS[r].emoji, color: padColor(4 + i), glow: !run.relics.length, off: pickedPad >= 0 && pickedPad !== 4 + i }; }); }
    else if (run.spells.length || room.type === 'learn') for (let i = 0; i < 8; i++) { const n = (sing ? SING_SCALE : s.scale)[i] + shift; looks[4 + i] = { label: noteName(n), color: padColor(4 + i), volume: 0.95, sound: { type: 'note', instrumentId: sing ? 'synth:choir' : s.instrument, note: n }, off: phase === 'demo' || (phase === 'attack' && !sing) || undefined }; }
    if (phase === 'learn' && room.type === 'learn') { for (let i = 0; i < 4; i++) looks[i].off = true; const n = s.notes[run.step]; if (n) looks[4 + n.deg].glow = true; }
    if (!(phase === 'attack' && run.dark)) for (const r of run.runes) if (!r.judged && r.at - beat < 0.75 && r.at - beat > -0.3 && looks[r.pad]) { looks[r.pad].glow = true; }
    ITEM_ORDER.forEach((id, i) => { if (run.items[id]) looks[12 + i] = { label: ITEMS[id].name + (run.items[id] > 1 ? ' ×' + run.items[id] : ''), emoji: ITEMS[id].emoji, color: '#ffffff' }; });
    host.setPads(looks);
    const many = run.spells.length > 1; host.setButtons({ A: many ? 'Next spell' : null, B: many ? 'Spell before' : null });
  };
  const teach = (key: string, text: string | null, o: { pads?: number[]; button?: 'A' } = {}) => { if (taught.has(key)) return; taught.add(key); host.prompt(text, o); };

  /* ---------- what happened ---------- */
  const react = (e: Event) => {
    const ex = enemyX(), hy = L.ground - 46 * L.u, mid = L.ground - enemyTop() * 0.5;
    if (e.type === 'room') {
      E.dead = E.rise = E.hurt = E.call = 0; E.stage = 0; E.health = 1; open = shrineGlow = 0; pickedPad = -1; chordsFor = '';
      const r = e.room, boss = r.type === 'fight' && !!run.enemy?.boss;
      goal = r.type === 'fight' ? ENEMIES[r.enemy].name : r.type === 'learn' ? 'A tune to learn' : r.type === 'shop' ? 'Mortimer’s shop' : 'A chest';
      if (e.index === 0) host.banner(host.meta.levels.find((l) => l.id === level)?.name ?? '', level === 'gate' ? 'It is very dark in here' : 'Listen. Echo. Strike.', 2.2);
      else if (boss) { host.banner(ENEMIES[run.enemy!.kind].name, { doorkeeper: 'Nobody passes. Nobody even knocks right.', rattlebones: 'Drummer. Deceased. Still loud.', choir: 'Three voices, one grudge', king: 'Four hundred years of practice' }[run.enemy!.kind as 'king'], 2.4); audio.play('fx:boss', { gain: 0.5 }); shake.add(0.5); }
      if (boss !== bossSong) { bossSong = boss; music.queue(floorSong(level, boss), { at: 'bar' }); }
      if (r.type === 'learn' && r.demo) for (const n of SPELLS[r.spell].notes) cue(run.to + n.at, (time) => audio.play(SPELLS[r.spell].instrument, { note: n.n + shift, time, gain: 0.8, reverb: 0.3, duration: n.d * 60 / music.bpm }));
      if (r.type === 'learn' && r.demo) accompany(r.spell, run.to, music.beat);
      if (r.type === 'learn') { if (r.demo) { host.prompt(SPELLS[r.spell].tune + ', ' + SPELLS[r.spell].by); host.caption('A stone harp plays ' + SPELLS[r.spell].tune); } else host.prompt('Hit the glowing pad', { pads: [4 + SPELLS[r.spell].notes[0].deg] }); }
      else if (r.type === 'shop') host.prompt('Buy with a pad, or go on', { pads: [0] }); else if (r.type === 'chest') host.prompt('Choose one relic', { pads: [4, 5, 6] }); else host.prompt(null);
    } else if (e.type === 'attack') {
      const a = run.attack; if (!a || !run.enemy) return;
      host.caption(ENEMIES[run.enemy.kind].name + ' ' + ENEMIES[run.enemy.kind].does + ': ' + spoken(a.cues.map((c) => c.pad), shift));
      if (run.dark) teach('dark', 'Dark! Remember the rhythm, or play Greensleeves'); else if (a.text === 'trade') teach('trade', 'He plays, you play. Quick!'); else if (a.cues.some((c) => c.pad > 3)) teach('sing', 'Sing it back on the note pads'); else teach('listen', 'Listen first…');
    } else if (e.type === 'turn') {
      turnCount++; played = played.filter((n) => n.b >= (turnCount - 2) * 8);
      if (level === 'gate' && !taught.has('strike')) teach('strike', 'Your turn: strike Boom and Crack with the runes', { pads: [0, 1] });
      else if (level === 'gate' && !taught.has('cast')) teach('cast', 'Or play Greensleeves for a bigger blow');
      else if (run.spells.length > 1 && !taught.has('page')) teach('page', 'A turns the page to another spell', { button: 'A' }); else host.prompt(null);
    } else if (e.type === 'hit') {
      const c = padColor(e.rune.pad); hits++; errors += e.error;
      if (e.rune.use === 'echo') { H.guard = 1; H.color = c; bits.burst(L.hx + 38 * L.u, hy, e.judge === 'perfect' ? 14 : 7, { color: c, speed: 260 * L.u, shape: 'spark', from: -1.2, to: 1.2, life: 0.4 }); say(e.judge === 'perfect' ? 'Perfect' : e.error > 0 ? 'late' : 'early', e.judge === 'perfect' ? '#ffffff' : c, L.hx + 40 * L.u, hy - 62 * L.u, e.judge === 'perfect' ? 22 : 17); }
      else if (e.rune.use === 'strike') { H.strike = 1; H.side *= -1; H.color = c; E.hurt = Math.max(E.hurt, 0.35 + e.damage * 0.1); if (e.damage > 2.5) shake.add(0.3); bits.burst(ex - 20 * L.u, mid, e.judge === 'perfect' ? 16 : 8, { color: c, speed: 330 * L.u, shape: 'spark', life: 0.4 }); say(String(Math.max(1, Math.round(e.damage * 10))), e.judge === 'perfect' ? '#ffffff' : c, ex + (host.rng() - 0.5) * 60 * L.u, mid - 30 * L.u, 22 + e.damage * 6); }
      else { H.cast = 1; const [x, y] = [L.hx + 20 * L.u, L.ground - 100 * L.u]; for (let i = 0; i < 4; i++) bits.add({ x, y, vx: 60 + i * 35, vy: -70 - i * 25, gravity: -30, life: 0.9, size: 5, color: c, shape: i ? 'dot' : 'ring' }); }
      if (e.rune.use !== 'echo') played.push({ b: turnCount * 8 + e.rune.at - run.from, d: 0.4, n: e.rune.pad < 4 ? DRUM_SOUNDS[e.rune.pad][1] : SPELLS[run.spell].scale[e.rune.pad - 4] + shift, v: 0.85, i: e.rune.pad < 4 ? DRUM_SOUNDS[e.rune.pad][0] : SPELLS[run.spell].instrument });
    } else if (e.type === 'stray') { if (run.phase === 'attack' || run.phase === 'turn') bits.burst(L.hx + 20 * L.u, hy, 4, { color: '#8f86a8', speed: 90, life: 0.3 }); }
    else if (e.type === 'miss') { if (e.rune.use === 'echo') { E.lane = e.rune.pad; bits.burst(L.hx + 6 * L.u, hy, 6, { color: '#ff5c79', speed: 150, life: 0.35 }); } }
    else if (e.type === 'echo') {
      if (e.result === 'perfect') { audio.play('fx:gong', { gain: 0.3, pitch: 7 }); audio.chord('synth:brass', [57, 64, 69].map((n) => n + shift), { gain: 0.4, duration: 0.3 }); say(run.enemy?.kind === 'blades' ? 'DODGED' : 'PERFECT ECHO', '#fff3b0', L.hx + 60 * L.u, L.ground - 150 * L.u, 32); flare('#fff3b0', 0.22); H.guard = 1.4; if (run.echoRow >= 10) host.achieve('echo10'); }
      else if (e.result === 'block') say(e.right + ' of ' + e.total + ': blocked', '#c9d7ff', L.hx + 60 * L.u, L.ground - 140 * L.u, 24);
      else if (e.result === 'ward') { say('The ward holds', '#c79bff', L.hx + 60 * L.u, L.ground - 140 * L.u, 26); audio.play('fx:glass', { gain: 0.4 }); bubble = 1.4; }
      else { H.hurt = 1; shake.add(0.65); flare('#ff2d55', 0.32); audio.play('fx:hit', { gain: 0.7 }); say('Ouch', '#ff7a93', L.hx + 10 * L.u, L.ground - 130 * L.u, 32); if (level === 'gate') host.prompt('Too few in time. Copy the runes as the line meets them'); }
      if (e.result !== 'hurt' && level === 'gate' && run.kills === 0) host.prompt('That is how you parry');
    } else if (e.type === 'damage') {
      E.health = run.enemy ? run.enemy.hp / run.enemy.max : 0;
      if (e.why !== 'strike') { E.hurt = 1; shake.add(0.3 + Math.min(0.5, e.amount / 30)); say(String(Math.round(e.amount * 10)), e.why === 'counter' ? '#fff3b0' : '#ffffff', ex, mid - 50 * L.u, 30 + Math.min(30, e.amount * 1.6)); if (e.why === 'counter') bits.burst(ex - 20 * L.u, mid, 22, { color: '#fff3b0', speed: 420 * L.u, shape: 'spark', life: 0.45 }); }
    } else if (e.type === 'spell') {
      const s = SPELLS[e.id];
      if (e.power < 0.45) { say('The spell fizzles', '#a99fc6', L.hx + 40 * L.u, L.ground - 160 * L.u, 24); return; }
      effects.push({ id: e.id, age: 0, life: e.id === 'troll' ? 1.5 : 1.3, power: e.power }); say(s.name + (e.power > 0.95 ? '!' : ''), s.color, L.hx + 70 * L.u, L.ground - 178 * L.u, 38); host.caption(s.name + ': ' + s.does); flare(s.color, 0.28);
      if (e.id === 'troll') { audio.play('fx:impact', { gain: 0.8 }); shake.add(0.8); } else if (e.id === 'storm') { audio.play('fx:thunder', { gain: 0.9 }); shake.add(0.7); } else if (e.id === 'frost') audio.play('fx:glass', { gain: 0.5, pitch: 5 }); else if (e.id === 'heal') audio.play('fx:wind-chimes', { gain: 0.6 }); else audio.play('fx:magic-wand', { gain: 0.6 });
      if (e.id === 'ward') { if (e.held) bubble = 1.4; else say('The ward is too thin', '#a99fc6', L.hx + 40 * L.u, L.ground - 140 * L.u, 22); } if (run.twoHands) host.achieve('twohands');
    } else if (e.type === 'step') {
      const room = run.here; if (room.type !== 'learn') return; const c = padColor(e.pad), total = SPELLS[room.spell].notes.length; H.cast = 1; shrineGlow = (e.index + 1) / total; bits.burst(L.ex, L.ground - 90 * L.u, 12, { color: c, speed: 190 * L.u, gravity: -60, life: 0.9 });
      if (level === 'gate' && e.index === 2) host.prompt('Again and again. The light follows the tune'); if (level === 'gate' && e.index === 7) host.prompt('You know this one: Greensleeves');
    } else if (e.type === 'wrong') { say('not yet', '#a99fc6', L.ex, L.ground - 180 * L.u, 18); }
    else if (e.type === 'learnt') { const s = SPELLS[e.id]; host.banner(s.name, s.does, 2.4); host.prompt(null); audio.play('fx:power-up', { gain: 0.5 }); flare(s.color, 0.35); bits.burst(L.ex, L.ground - 90 * L.u, 50, { color: s.color, speed: 420 * L.u, life: 1.2, gravity: 60 }); if (e.id === 'light') host.achieve('kindle'); }
    else if (e.type === 'stage') { const k = run.enemy?.kind; host.banner(k === 'choir' ? (e.stage === 1 ? 'One voice falls silent' : 'The last one screams') : k === 'king' ? (e.stage === 1 ? 'He opens every pipe' : 'Finale!') : e.stage === 1 ? 'Drum solo!' : 'Trading twos!', undefined, 1.7); E.stage = e.stage; shake.add(0.7); audio.play('fx:impact', { gain: 0.6 }); }
    else if (e.type === 'die') {
      audio.play(e.boss ? 'fx:explosion' : 'fx:impact', { gain: 0.6 }); chordsFor = ''; shake.add(e.boss ? 1 : 0.5); bits.burst(ex, mid, e.boss ? 110 : 45, { color: scene.theme.accent, speed: 480 * L.u, life: 1.2, gravity: 240 }); bits.burst(ex, mid, e.boss ? 60 : 20, { color: '#ffffff', speed: 300 * L.u, life: 0.8, shape: 'spark' });
      if (e.kind === 'rattlebones' || e.kind === 'choir' || e.kind === 'king') host.achieve({ rattlebones: 'bones', choir: 'chapel', king: 'throne' }[e.kind]);
      if (e.gems) { say('◆ ' + e.gems, accent, ex, mid - 70 * L.u, 28); audio.play('fx:coin', { gain: 0.35 }); } if (run.darkWin) host.achieve('dark'); host.prompt(null);
    } else if (e.type === 'item') { if (e.id === 'bomb') { effects.push({ id: 'bomb', age: 0, life: 0.9, power: 1 }); audio.play('fx:explosion', { gain: 0.8 }); shake.add(0.9); flare('#ffb84d', 0.35); } else if (e.id === 'potion') audio.play('fx:gulp', { gain: 0.8 }); else if (e.id === 'glass') { effects.push({ id: 'frost', age: 0, life: 1.2, power: 0.6 }); audio.play('fx:magic-wand', { gain: 0.5 }); cues = []; } else { audio.play('fx:magic-wand', { gain: 0.6 }); flare('#ffd98a', 0.25); } }
    else if (e.type === 'heal') { if (e.amount) { say('+' + e.amount + ' ♥', '#4be39a', L.hx, L.ground - 140 * L.u, 30); for (let i = 0; i < 16; i++) bits.add({ x: L.hx + (host.rng() - 0.5) * 60 * L.u, y: L.ground, vy: -90 - host.rng() * 130, life: 1.1, size: 6, color: '#4be39a' }); } }
    else if (e.type === 'frozen') say('Frozen: another turn', '#7fd8ff', ex, mid - 60 * L.u, 28);
    else if (e.type === 'bought') { sold = 1; audio.play('fx:cash', { gain: 0.6 }); say('Thank you!', '#fff3c4', L.ex, L.ground - 190 * L.u, 24); }
    else if (e.type === 'poor') { audio.play('fx:wrong-buzzer', { gain: 0.25 }); say('Not enough ◆', '#ff9db5', L.ex, L.ground - 190 * L.u, 22); }
    else if (e.type === 'relic') { open = 0.01; audio.play('fx:door-creak', { gain: 0.5 }); audio.play('fx:power-up', { gain: 0.4 }); host.banner(RELICS[e.id].name, RELICS[e.id].does, 2); host.prompt(null); }
    else if (e.type === 'over' || e.type === 'clear') end(e.type === 'clear');
  };
  const end = (win: boolean) => {
    host.prompt(null); over = host.time || 0.01; cues = []; chordsFor = '';
    if (win) { H.cheer = 1; audio.play('fx:ta-da', { gain: 0.7 }); host.banner(level === 'throne' ? 'The crypt is quiet' : 'Way down is open', level === 'throne' ? 'For the first time in 400 years' : undefined, 2.6); if (run.lost === 0) host.achieve('untouched'); host.every(0.3, () => bits.burst(L.w * (0.1 + host.rng() * 0.7), L.top + host.rng() * L.ground * 0.5, 26, { color: padColor(host.rng.int(4, 11)), speed: 300, life: 1.2, gravity: 160 })); }
    else { audio.play('fx:game-over', { gain: 0.6 }); music.level('snare', 0); audio.filter(0.28); }
    const endless = level === 'endless', good = endless ? run.cleared >= 6 : win, mean = hits ? (errors / hits) * 1000 : 0;
    if (endless && run.cleared >= 12) host.achieve('deep');
    if (played.length > 7) host.offerJam({ name: 'Crypt ' + (SPELLS[run.spell].name), bpm: music.bpm, bars: 4, notes: played.filter((n) => n.b >= (turnCount - 1) * 8).map((n): NoteEvent => ({ ...note((n.b - (turnCount - 1) * 8) * 96, n.d * 96, n.n, n.v), i: n.i })) });
    host.after(win ? 3 : 2.2, () => host.finish({
      win: good, stars: !good ? 0 : endless ? (run.cleared >= 20 ? 3 : run.cleared >= 12 ? 2 : 1) : run.stars, score: run.score,
      headline: endless ? run.cleared + ' rooms deep' : win ? (level === 'throne' ? 'Long live you' : 'Floor cleared') : 'The echo wins, this time',
      stats: [{ label: 'In time', value: Math.round(run.accuracy * 100) + '%' }, { label: 'Best streak', value: String(run.bestCombo) }, { label: 'Perfect echoes', value: run.perfectEchoes + ' of ' + run.echoes }, { label: 'Spells', value: String(run.casts) }],
      tip: Math.abs(mean) > 32 ? 'You play about ' + Math.round(Math.abs(mean)) + ' ms ' + (mean > 0 ? 'late' : 'early') + '. The timing test in Learn can correct for that.' : !run.casts && level !== 'gate' ? 'Play a spell in your turn: twelve notes hit harder than a whole bar of blows.' : run.strays > run.perfects / 3 ? 'Fewer, calmer hits: an extra hit spoils an echo.' : run.stars < 3 ? 'Sing the rhythm in your head while the enemy plays it.' : host.difficulty === 'expert' ? 'Nothing left to teach you. Try the Bottomless Stair.' : 'Try it on Expert, where the light goes out sooner.',
    }));
  };

  /* ---------- picture ---------- */
  const paintActor = (draw: (g: CanvasRenderingContext2D) => void, x: number, wallShadow: { dx: number; dy: number; k: number; a: number } | null, g: CanvasRenderingContext2D) => {
    const size = Math.ceil(330 * L.u), dpr = host.quality ? host.size.dpr : 1, px = Math.ceil(size * 1.25 * dpr);
    if (actor.width !== px) { actor.width = actor.height = px; dark.width = dark.height = Math.ceil(px / 6); }
    ag.setTransform(1, 0, 0, 1, 0, 0); ag.clearRect(0, 0, px, px); ag.setTransform(dpr, 0, 0, dpr, 0, 0); ag.translate(size * 0.625, size * 1.02); ag.scale(L.u, L.u); draw(ag);
    if (wallShadow && host.quality) {
      dg.setTransform(1, 0, 0, 1, 0, 0); dg.globalCompositeOperation = 'source-over'; dg.clearRect(0, 0, dark.width, dark.height); dg.drawImage(actor, 0, 0, dark.width, dark.height); dg.globalCompositeOperation = 'source-in'; dg.fillStyle = '#05030f'; dg.fillRect(0, 0, dark.width, dark.height);
      const w = size * 1.25 * wallShadow.k; g.globalAlpha = wallShadow.a; g.drawImage(dark, x + wallShadow.dx - w / 2, L.ground + wallShadow.dy - size * 1.02 * wallShadow.k, w, w); g.globalAlpha = 1;
    }
    g.drawImage(actor, x - size * 0.625, L.ground - size * 1.02, size * 1.25, size * 1.25);
  };
  const paintEffect = (g: CanvasRenderingContext2D, f: Effect, ex: number, t: number) => {
    const k = f.age / f.life, { u } = L, top = L.ground - enemyTop();
    if (f.id === 'troll') {
      const d = k < 0.18 ? ease.out(k / 0.18) : 1 - ease.inOut((k - 0.45) / 0.55), y = lerp(-240 * u, L.ground - 40 * u, clamp(d)); g.fillStyle = '#5f8f5a'; g.beginPath(); g.roundRect(ex - 40 * u, y - 520 * u, 80 * u, 460 * u, 30 * u); g.fill(); g.fillStyle = '#7ab070'; g.beginPath(); g.roundRect(ex - 64 * u, y - 100 * u, 128 * u, 104 * u, 34 * u); g.fill(); g.fillStyle = '#5f8f5a'; for (let i = 0; i < 4; i++) { g.beginPath(); g.roundRect(ex - 60 * u + i * 31 * u, y - 36 * u, 26 * u, 42 * u, 12 * u); g.fill(); } g.fillStyle = '#d9c9a0'; for (let i = 0; i < 4; i++) { g.beginPath(); g.roundRect(ex - 54 * u + i * 31 * u, y - 6 * u, 14 * u, 9 * u, 4 * u); g.fill(); } g.fillStyle = '#8b5a35'; g.fillRect(ex - 46 * u, y - 134 * u, 92 * u, 26 * u);
    } else if (f.id === 'storm') {
      g.globalCompositeOperation = 'lighter'; g.lineCap = g.lineJoin = 'round'; for (let b = 0; b < 3; b++) { if (k > 0.75 || (host.calm && b)) continue; const seed = Math.floor(f.age * 9) + b * 7, x0 = ex + Math.sin(seed * 12.9) * 130 * u; for (const [w, c, a] of [[12, '#8a7bff', 0.4], [4, '#fff9c4', 1]] as const) { g.strokeStyle = c; g.globalAlpha = a * (1 - k); g.lineWidth = w * u; g.beginPath(); g.moveTo(x0, 0); for (let i = 1; i <= 8; i++) g.lineTo(lerp(x0, ex, i / 8) + (i < 8 ? Math.sin(seed * i * 3.7) * 34 * u : 0), lerp(0, L.ground - 30 * u, i / 8)); g.stroke(); } } g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
    } else if (f.id === 'frost') { for (let i = 0; i < 11; i++) { const a = ease.back(clamp(k * 5 - i * 0.12)) * (1 - ease.inOut((k - 0.7) / 0.3)), x = ex + (i - 5) * 19 * u, hh = (58 + ((i * 37) % 70)) * u * a; g.fillStyle = i % 2 ? 'rgb(190 238 255 / 0.85)' : 'rgb(120 200 255 / 0.8)'; g.beginPath(); g.moveTo(x - 13 * u, L.ground + 6 * u); g.lineTo(x + (i - 5) * 3 * u, L.ground - hh); g.lineTo(x + 13 * u, L.ground + 6 * u); g.fill(); } }
    else if (f.id === 'light') { g.globalCompositeOperation = 'lighter'; g.save(); g.translate(L.hx + LANTERN.x * u, L.ground + LANTERN.y * u); g.rotate(t * 0.2); for (let i = 0; i < 12; i++) { g.rotate(Math.PI / 6); g.fillStyle = 'rgb(255 214 130 / ' + (0.2 * (1 - k)).toFixed(3) + ')'; g.beginPath(); g.moveTo(0, 0); g.lineTo(900 * u * ease.out(k * 1.6), -45 * u); g.lineTo(900 * u * ease.out(k * 1.6), 45 * u); g.fill(); } g.restore(); g.globalCompositeOperation = 'source-over'; }
    else if (f.id === 'bomb') { g.globalCompositeOperation = 'lighter'; glow(g, ex, L.ground - 60 * u, 260 * u * ease.out(k * 2), '#ff8a3d', 1 - k); glow(g, ex, L.ground - 60 * u, 120 * u * ease.out(k * 3), '#fff3c0', 1 - k); g.globalCompositeOperation = 'source-over'; }
    else if (f.id === 'heal') { g.globalCompositeOperation = 'lighter'; glow(g, L.hx, L.ground - 50 * u, 150 * u, '#4be39a', 0.8 * (1 - k)); g.globalCompositeOperation = 'source-over'; }
    else { const top2 = top; g.strokeStyle = '#c79bff'; g.globalAlpha = 1 - k; g.lineWidth = 4 * u; g.beginPath(); g.moveTo(L.hx + 40 * u, L.ground - 60 * u); g.quadraticCurveTo((L.hx + ex) / 2, top2 - 40 * u, ex, L.ground - 60 * u); g.stroke(); g.globalAlpha = 1; }
  };
  const draw = (dt: number, beat: number) => {
    const g = view.begin(), { w, h, dpr } = host.size, { u, ground } = L, t = host.time, room = run.here, ex = enemyX(), pulse = Math.pow(1 - (((beat % 1) + 1) % 1), 2), en = run.enemy, lx = L.hx + (LANTERN.x + H.strike * 16 - H.hurt * 14) * u, ly = ground + (LANTERN.y - H.cast * 34) * u;
    shake.update(dt, 12 * u); g.translate(w / 2 + shake.x, h / 2 + shake.y); g.rotate(shake.roll); g.translate(-w / 2, -h / 2);
    // Closer to small rooms, further back for bosses.
    const zx = host.safe.x + host.safe.w * 0.46; g.translate(zx, ground); g.scale(zoom, zoom); g.translate(-zx, -ground);
    scene.back(g, w, h);
    const wx = (x: number) => zx + (x - zx) * zoom, wy = (y: number) => ground + (y - ground) * zoom, flick = 0.94 + Math.sin(t * 11) * 0.03 + Math.sin(t * 27) * 0.02, lantern: Light = { x: lx, y: ly, r: (110 + 620 * light) * u * flick, color: '#ffc983', power: 0.35 + 0.65 * light };
    const reach = (ex - lx) * 0.17, pose = { ...E, t, beat, dead: E.dead, frozen: !!en?.frozen };
    const inScale = (d: (g: CanvasRenderingContext2D) => void, s: number) => (c: CanvasRenderingContext2D) => { c.save(); c.scale(s, s); d(c); c.restore(); };
    if (en && E.dead < 1) { const k = ENEMIES[en.kind]; paintActor(inScale((c) => { if (E.hurt > 0.05) c.translate(E.hurt * 9 + Math.sin(t * 70) * E.hurt * 3, 0); k.draw(c, pose, false); }, k.scale), ex, { dx: reach, dy: -18 * u, k: 1.22, a: 0.55 * light }, g); if (E.hurt > 0.5 && !host.calm) { g.globalAlpha = (E.hurt - 0.5) * 1.1; g.globalCompositeOperation = 'lighter'; const size = Math.ceil(330 * u); g.drawImage(actor, ex - size * 0.625, ground - size * 1.02, size * 1.25, size * 1.25); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; } }
    const prop = (lit: boolean) => (c: CanvasRenderingContext2D) => { if (room.type === 'shop') merchant(c, t, beat, sold, lit); else if (room.type === 'chest') chest(c, ease.out(open), lit); else if (room.type === 'learn') shrine(c, t, SPELLS[room.spell].color, run.phase === 'demo' ? clamp((beat - run.from) / 8) : shrineGlow, lit); };
    if (room.type !== 'fight') paintActor(inScale(prop(false), 1.15), ex, { dx: reach, dy: -14 * u, k: 1.15, a: 0.45 * light }, g);
    paintActor((c) => hero(c, H, false), L.hx, { dx: -34 * u, dy: -10 * u, k: 1.16, a: 0.42 * light }, g);
    scene.mirror(g, w, t, host.quality ? view.canvas : null, dpr);
    /* light */
    const lights: Light[] = [{ x: L.hx, y: ground - 60 * u, r: 120 * u, color: '#fff0dc', power: 0.12 + 0.4 * light }];
    if (torch > 0.05) for (const f of scene.flames(w)) lights.push({ x: f.x, y: f.y, r: 170 * u * (1 + pulse * 0.08), color: scene.theme.torch, power: 0.6 * torch });
    if (en && !en.dead) lights.push({ x: ex, y: ground - enemyTop() * 0.55, r: (120 + E.call * 150) * u * (en.boss ? 1.5 : 1), color: E.call > 0.1 ? padColor(E.lane) : scene.theme.accent, power: 0.26 + E.call * 0.6 + (en.boss ? 0.16 : 0) }, { x: ex - 10 * u, y: ground - enemyTop() * 0.5, r: enemyTop() * 1.15, color: '#e8e0ff', power: 0.3 + 0.35 * light });
    if (room.type === 'learn') lights.push({ x: ex, y: ground - 90 * u, r: 230 * u, color: SPELLS[room.spell].color, power: 0.42 + shrineGlow * 0.5 }); if (room.type === 'shop') lights.push({ x: ex + 50 * u, y: ground - 120 * u, r: 280 * u, color: '#ffcf6b', power: 0.95 }); if (room.type === 'chest') lights.push({ x: ex, y: ground - 40 * u, r: (150 + open * 150) * u, color: '#ffe08a', power: 0.7 });
    if (H.guard > 0.05) lights.push({ x: L.hx + 40 * u, y: ground - 50 * u, r: 170 * u, color: H.color, power: H.guard * 0.6 }); for (const f of effects) lights.push({ x: f.id === 'light' || f.id === 'heal' ? L.hx : ex, y: ground - 90 * u, r: 480 * u, color: f.id === 'bomb' ? '#ffb84d' : SPELLS[f.id].color, power: 1 - f.age / f.life });
    scene.shade(g, w, h, lights, lantern, 0.3 + light * 0.5 + torch * 0.2);
    /* what glows */
    scene.drawFlames(g, w, t, torch, pulse, en?.boss && E.dead < 0.8 ? { x: ex, r: (en.kind === 'king' ? 142 : 112) * u } : room.type === 'shop' ? { x: ex, r: 138 * u } : null); if (host.quality) scene.dust(g, w, t, lantern);
    g.save(); g.translate(L.hx, ground); g.scale(u, u); g.globalCompositeOperation = 'lighter'; hero(g, H, true); g.restore();
    if (en && E.dead < 1) { g.save(); g.translate(ex, ground); g.scale(u * ENEMIES[en.kind].scale, u * ENEMIES[en.kind].scale); g.globalCompositeOperation = 'lighter'; ENEMIES[en.kind].draw(g, pose, true); g.restore(); }
    if (room.type !== 'fight') { g.save(); g.translate(ex, ground); g.scale(u * 1.15, u * 1.15); g.globalCompositeOperation = 'lighter'; prop(true)(g); g.restore(); }
    g.globalCompositeOperation = 'source-over';
    // Blows on their way: they arrive on the beat you answer.
    if (run.phase === 'attack' && !run.dark) for (const r of run.runes) { const to = r.at - beat; if (r.use !== 'echo' || r.judged || to > 1.5 || to < -0.2) continue; const k = clamp(1 - to / 1.5), x = lerp(ex - 30 * u, L.hx + 38 * u, k), y = ground - (56 + Math.sin(k * Math.PI) * 62) * u, c = padColor(r.pad); g.globalCompositeOperation = 'lighter'; for (let q = 0; q < 4; q++) { const kk = clamp(k - q * 0.035); glow(g, lerp(ex - 30 * u, L.hx + 38 * u, kk), ground - (56 + Math.sin(kk * Math.PI) * 62) * u, (24 - q * 4) * u, c, 0.7 - q * 0.15); } g.globalCompositeOperation = 'source-over'; g.fillStyle = '#ffffff'; g.save(); g.translate(x, y); g.beginPath(); g.arc(0, 0, 5.4 * u, 0, 7); g.fill(); g.restore(); }
    if (run.shield > 0 || bubble > 0) { g.globalCompositeOperation = 'lighter'; g.strokeStyle = '#c79bff'; g.globalAlpha = 0.45 + bubble * 0.4; g.lineWidth = (1.5 + run.shield * 1.4) * u; g.beginPath(); g.ellipse(L.hx + 4 * u, ground - 50 * u, 52 * u * (1 + bubble * 0.1), 66 * u * (1 + bubble * 0.1), 0, 0, 7); g.stroke(); glow(g, L.hx + 4 * u, ground - 50 * u, 90 * u, '#9b5cff', 0.22 + bubble * 0.3); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; }
    if (en?.frozen) { g.globalCompositeOperation = 'lighter'; glow(g, ex, ground - enemyTop() * 0.4, enemyTop() * 0.8, '#7fd8ff', 0.5); g.globalCompositeOperation = 'source-over'; }
    for (const f of effects) paintEffect(g, f, ex, t);
    g.globalCompositeOperation = 'lighter'; bits.draw(g); g.globalCompositeOperation = 'source-over';
    scene.fore(g, w, passing);
    if (flash > 0.01) { g.globalAlpha = flash; g.fillStyle = flashColor; g.fillRect(-20, -20, w + 40, h + 40); g.globalAlpha = 1; }
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const vig = g.createLinearGradient(0, 0, 0, h); vig.addColorStop(0, 'rgb(4 2 12 / 0.55)'); vig.addColorStop(0.2, 'rgb(4 2 12 / 0)'); vig.addColorStop(0.75, 'rgb(4 2 12 / 0)'); vig.addColorStop(1, 'rgb(4 2 12 / 0.75)'); g.fillStyle = vig; g.fillRect(-20, -20, w + 40, h + 40);
    // Health of the enemy.
    if (en && !en.dead && E.rise > 0.6 && en.kind !== 'blades') { const X = wx(ex), bw = (en.boss ? 260 : 130) * Math.min(1.35, Math.max(0.6, u)), by = Math.max(L.top + 26, wy(ground - enemyTop() - 20 * u)), bx = X - bw / 2; label(g, ENEMIES[en.kind].name, X, by - 13, L.narrow ? 12 : 15, { font, color: '#f3ecff' }); g.fillStyle = 'rgb(5 3 14 / 0.75)'; g.beginPath(); g.roundRect(bx - 2, by - 2, bw + 4, 11, 6); g.fill(); g.fillStyle = '#ffffff'; g.beginPath(); g.roundRect(bx, by, bw * clamp(shownHp), 7, 4); g.fill(); g.fillStyle = '#ff5c79'; g.beginPath(); g.roundRect(bx, by, bw * clamp(en.hp / en.max), 7, 4); g.fill(); if (en.bright) label(g, '✦', bx - 14, by + 4, 15, { color: '#ffd98a', font }); }
    for (const f of floaters) { const k = f.age / f.life; g.globalAlpha = clamp((1 - k) * 2.4); label(g, f.text, clamp(wx(f.x), 60, host.safe.x + host.safe.w - 60), wy(f.y - ease.out(k) * 46 * u), f.size * (k < 0.12 ? 0.7 + k * 2.5 : 1), { color: f.color, font }); } g.globalAlpha = 1;
    if (!over && !en?.dead) drawTablet(g, L.tab, run, { beat, font, accent, shift, narrow: L.narrow, calm: host.calm, expert: host.difficulty === 'expert' });
    // Relics on the belt.
    run.relics.forEach((r, i) => { g.font = (L.narrow ? 15 : 22) + 'px system-ui'; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillStyle = '#fff'; g.fillText(RELICS[r].emoji, host.safe.x + 18 + i * (L.narrow ? 22 : 32), host.safe.y + (L.narrow ? 54 : 18)); });
  };

  return {
    frame(dt) {
      const beat = music.beat, spb = 60 / music.bpm;
      if (dt > 0) {
        run.tick(beat, spb);
        for (const e of run.take()) react(e);
        // The next attack is planned a moment ahead: hand its sounds over once.
        if (run.attack && !heard.has(run.attack)) { heard = new Set([run.attack]); const a = run.attack; for (const c of a.cues) { cue(c.at, (time) => { if (run.attack === a && a.cues.length) enemyVoice(c.pad, time); }); } }
        if (run.spells.length && run.enemy && !run.enemy.dead && !over) { if (run.phase === 'attack' && run.enemy.kind !== 'blades' && run.to - beat < 0.5) accompany(run.spell, run.to, beat); else if (run.phase === 'turn' && spellLast !== run.spell) accompany(run.spell, run.from, beat); }
        spellLast = run.spell; flushCues(beat);
        if (run.attack && run.phase === 'attack') for (const c of run.attack.cues) if (beat >= c.at && beat < c.at + 0.4) { E.call = Math.max(E.call, 1 - (beat - c.at) / 0.4); E.lane = c.pad > 3 && run.enemy?.kind === 'choir' ? c.pad : c.pad; }
        if (!over) { band(); pads(beat); }
        const s0 = run.phase === 'attack' && run.attack?.segs[0]; if (s0 && beat > s0.echo - 0.5 && !run.dark) { if (taught.has('listen')) teach('echo', 'Now you: the same rhythm', { pads: [...new Set(run.runes.map((r) => r.pad))] }); }
        host.hud({ goal: L.narrow ? goal + ' ◆' + run.gems : goal, score: run.score, combo: run.combo, lives: run.hearts, maxLives: run.maxHearts, progress: level === 'endless' ? undefined : clamp((run.room + (run.enemy ? (1 - run.enemy.hp / run.enemy.max) * 0.9 : 0)) / run.rooms.length), note: L.narrow ? undefined : '◆ ' + run.gems });
      }
      H.t = E.t = host.time; H.beat = E.beat = beat;
      const walking = run.phase === 'walk' && !over, k = walking ? clamp((beat - run.from) / 3.6) : 1; H.walk = walking && k < 1 ? 1 : 0; passing = damp(passing, H.walk, 5, dt); zoom = damp(zoom, run.enemy?.boss ? 1 : L.narrow ? 1.12 : 1.26, 2, dt); if (walking) { scene.cam += dt * 210 * L.u * Math.sin(clamp(k) * Math.PI) * 1.5; } E.rise = walking ? k : 1;
      light = damp(light, run.light, 3, dt); H.light = light; torch = damp(torch, run.light > 0.5 ? 1 : run.dark ? 0 : 0.45, 2, dt); shownHp = damp(shownHp, run.enemy ? run.enemy.hp / run.enemy.max : 1, 4, dt);
      H.strike = Math.max(0, H.strike - dt * 6); H.guard = Math.max(0, H.guard - dt * 3.4); H.hurt = Math.max(0, H.hurt - dt * 2.6); H.cast = damp(H.cast, 0, 2.4, dt); E.hurt = Math.max(0, E.hurt - dt * 3.6); E.call = Math.max(0, E.call - dt * 3); sold = Math.max(0, sold - dt); bubble = Math.max(0, bubble - dt * 1.6); flash = Math.max(0, flash - dt * 1.7);
      if (open) open = Math.min(1, open + dt * 1.8); if (run.enemy?.dead) E.dead = Math.min(1, E.dead + dt * (run.enemy.boss ? 0.6 : 1.2)); if (run.phase === 'dead') H.dead = Math.min(1, H.dead + dt * 1.6);
      for (const f of floaters) f.age += dt; floaters = floaters.filter((f) => f.age < f.life); for (const f of effects) f.age += dt; effects = effects.filter((f) => f.age < f.life);
      bits.update(dt); wind.set({ gain: 0.01 + (1 - light) * 0.02, cutoff: 200 + 90 * Math.sin(host.time * 0.4) }, 0.4);
      draw(dt, beat);
    },
    pad(hit) { if (run.phase === 'chest' && hit.pad >= 4 && hit.pad <= 6) pickedPad = hit.pad; run.hit(hit.pad, music.beatAgo(hit.ago), 60 / music.bpm); for (const e of run.take()) react(e); },
    button(id, down) { if (down && run.turnPage(id === 'A' ? 1 : -1, music.beat)) { audio.play('fx:menu-blip', { gain: 0.3 }); const s = SPELLS[run.spell]; say(s.emoji + ' ' + s.name + ': ' + s.tune, s.color, L.hx + 90 * L.u, L.ground - 170 * L.u, 24); } },
    resize: layout,
    quality: layout,
    destroy() { wind.stop(); },
    peek: () => {
      const room = run.here, learn = run.phase === 'learn' && room.type === 'learn' ? SPELLS[room.spell].notes[run.step] : undefined;
      return {
        phase: run.phase, room: run.room, rooms: run.rooms.length, type: room.type, enemy: run.enemy && { kind: run.enemy.kind, hp: run.enemy.hp, max: run.enemy.max, stage: run.enemy.stage }, hearts: run.hearts, light: run.light, gems: run.gems, items: run.items, relics: run.relics, spells: run.spells, spell: run.spell, combo: run.combo, lost: run.lost, accuracy: run.accuracy, beat: music.beat, from: run.from, to: run.to < 1e9 ? run.to : null,
        next: learn ? 4 + learn.deg : run.phase === 'shop' ? 0 : run.phase === 'chest' ? 4 : null,
        runes: run.runes.filter((r) => !r.judged).map((r) => ({ id: r.id, at: r.at, pad: r.pad, use: r.use })), voice: run.enemy?.kind === 'choir' ? voiceOf(E.lane, E.stage) : null,
      };
    },
  };
};
export default createGame;
