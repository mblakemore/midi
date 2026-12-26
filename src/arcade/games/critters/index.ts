/** Critter Grid: sixteen burrows, one per pad. Rules are in logic.ts, stages in stages.ts, drawings in art.ts and scene.ts. */
import { note as makeNote } from '../../../music/notation';
import { makeRng } from '../../../music/rng';
import type { NoteEvent } from '../../../types';
import { alpha, clamp, damp, ease, glow, label, lerp, Particles, Shake, stageCanvas } from '../../kit/draw';
import type { CreateGame, PadHit, PadLook, Stars } from '../../types';
import { baron, carrot, CAST, critter, hole, ink, INK, mallet, setBoil, shout, type Kind, type Mood } from './art';
import { BELL, Duel, duelStars, makePhrases, makePlan, Party, PARTY_ROUNDS, PIPES, Round, starsFor, type Critter, type DuelEvent, type Happening, type Plan, type Spawn } from './logic';
import { behind, inFront, layout, LOOKS, paint, ROWS, type Board, type Weather } from './scene';
import { instrumentsOf, NIGHT_TUNES, tuneFor } from './songs';
import { HOURS, NIGHT_BARS, NIGHT_LAPS, nightWave, PARTY, RAIDS, STAGES, stagePlan } from './stages';

interface Actor { id: number; kind: Kind; pad: number; up: number; upV: number; to: number; squash: number; sqV: number; mood: Mood; bucket: boolean; age: number; tickled: number; hop: number }
interface Shout { text: string; x: number; y: number; size: number; color: string; age: number; life: number }
interface Flying { what: 'bucket' | 'carrot' | 'note'; x: number; y: number; vx: number; vy: number; turn: number; spin: number; age: number; life: number; from?: { x: number; y: number }; to?: { x: number; y: number }; s: number; color?: string }

const CALM_MOOD: Record<Kind, Mood> = { gus: 'rude', betty: 'sulk', pig: 'sulk', frog: 'smug', duck: 'smug', baby: 'sleep', chick: 'proud' };
/** The voice before the face: [sound, how it is written]. */
const VOICE: Record<Kind, { id: string; gain: number; pitch: number; says: string }> = {
  gus: { id: 'fx:raspberry', gain: 0.6, pitch: 0, says: 'pffft' }, betty: { id: 'fx:burp', gain: 0.6, pitch: 3, says: 'burp' }, pig: { id: 'fx:oink', gain: 0.65, pitch: 0, says: 'oink' },
  frog: { id: 'fx:frog', gain: 0.65, pitch: 0, says: 'ribbit' }, duck: { id: 'kit:kitchen', gain: 0.6, pitch: 0, says: 'dig' }, baby: { id: 'fx:snore', gain: 0.4, pitch: 7, says: 'zzz' }, chick: { id: 'fx:chick', gain: 0.55, pitch: 0, says: 'cheep' },
};
const BONKS = ['BONK!', 'BOP!', 'THWOCK!', 'DOINK!', 'SPLONK!'];
/** The baron's instruments, one per burrow of the two middle rows. */
const NOISES: Record<number, { id: string; name: string; says: string; emoji: string; color: string; pitch: number; note?: number }> = {
  4: { id: 'fx:fart', name: 'Toot', says: 'TOOT', emoji: '💨', color: '#ff9f1c', pitch: 0 }, 5: { id: 'fx:quack', name: 'Quack', says: 'QUACK', emoji: '🦆', color: '#ffd23f', pitch: 0 },
  6: { id: 'fx:boing', name: 'Boing', says: 'BOING', emoji: '🌀', color: '#4cc9f0', pitch: 0 }, 7: { id: 'fx:burp', name: 'Burp', says: 'BURP', emoji: '🥤', color: '#a3e635', pitch: 0 },
  8: { id: 'fx:raspberry', name: 'Pffft', says: 'PFFFT', emoji: '😛', color: '#fb7185', pitch: 2 }, 9: { id: 'fx:car-horn', name: 'Honk', says: 'HONK', emoji: '📯', color: '#ff5cc8', pitch: 5 },
  10: { id: 'fx:fart-squeak', name: 'Squeak', says: 'SQUEEE', emoji: '🎈', color: '#9b8cff', pitch: 0 }, 11: { id: 'synth:kazoo', name: 'Kazoo', says: 'ZOOO', emoji: '🥳', color: '#3ddc97', pitch: 0, note: 67 },
};
const PLAYERS = [{ name: 'Red', color: '#ff5c79', kind: 'gus' }, { name: 'Blue', color: '#4cc9f0', kind: 'betty' }, { name: 'Gold', color: '#ffd23f', kind: 'pig' }, { name: 'Green', color: '#7ee081', kind: 'frog' }] as const;
const PLACE = ['front', 'near', 'far', 'back'], SIDE = ['left', 'middle left', 'middle right', 'right'];

const createGame: CreateGame = async (host) => {
  const level = STAGES[host.level] ? host.level : 'meadow', stage = STAGES[level], mode = level === 'toot' || level === 'party' || level === 'endless' ? level : 'story';
  let tune = tuneFor(level, stage.bpm), look = LOOKS[level], round = new Round({ difficulty: host.difficulty, carrots: stage.carrots, spb: 60 / stage.bpm });
  const view = stageCanvas(host), bits = new Particles(320), shake = new Shake(host), dice = makeRng(host.seed, 'sparkle'), font = host.palette.font || 'ui-rounded, system-ui, sans-serif';
  const scenery = document.createElement('canvas');
  let board: Board = layout(host.size.w, host.size.h, host.safe, mode === 'toot');
  const actors = new Map<number, Actor>(), extras: Actor[] = [], shouts: Shout[] = [], flying: Flying[] = [], swings: { pad: number; age: number; hit: boolean; color: string }[] = [];
  /** Music beat at which the running plan starts. */
  let base = 0, plan: Plan | null = null, wave = -1, said = 0, voiced = new Set<number>(), dug = new Set<string>();
  let over = false, freeze = 0, joy = 0, flash = 0, aim = 0, buttonText = '', giggle = 0, bellSwing = 0, lastBeat = -9;
  const played: { beat: number; pad: number }[] = [];

  const beatNow = () => host.music.beat - base, pan = (pad: number) => ((pad % 4) - 1.5) / 2.1, tall = (pad: number) => (Math.floor(pad / 4) - 1.5) * 1.6;
  const sfx = (id: string, gain: number, o: Parameters<typeof host.audio.play>[1] = {}) => host.audio.play(id, { gain, ...o });
  const spot = (pad: number) => board.holes[pad], rowColor = (pad: number) => ROWS[Math.floor(pad / 4)];
  const say = (text: string, pad: number, o: Partial<Shout> & { up?: number } = {}) => { const q = spot(pad), same = shouts.findIndex((s) => s.text === text && s.x === q.x); if (same >= 0) shouts.splice(same, 1); shouts.push({ text, x: q.x, y: q.y - q.s * (o.up ?? 1.25), size: Math.max(15, q.s * 0.3), color: '#ffffff', age: 0, life: 0.8, ...o }); if (shouts.length > 14) shouts.shift(); };

  /* ---------- actors ---------- */
  const makeActor = (id: number, kind: Kind, pad: number): Actor => ({ id, kind, pad, up: 0, upV: 0, to: 0, squash: 0, sqV: 0, mood: CALM_MOOD[kind], bucket: kind === 'betty', age: 0, tickled: 0, hop: 0 });
  const actorOf = (pad: number, kind?: Kind): Actor | undefined => [...actors.values()].reverse().find((a) => a.pad === pad && (!kind || a.kind === kind));
  const poke = (a: Actor | undefined, squash: number, mood?: Mood) => { if (a) { a.squash = squash; a.sqV = 0; if (mood) a.mood = mood; } };
  function springs(a: Actor, dt: number): void {
    a.age += dt;
    const steps = 2, h = dt / steps;
    for (let i = 0; i < steps; i++) { a.upV += ((a.to - a.up) * 520 - a.upV * 25) * h; a.up += a.upV * h; a.sqV += (-a.squash * 420 - a.sqV * 15) * h; a.squash += a.sqV * h; }
    if (a.up < 0) { a.up = 0; a.upV = Math.max(0, a.upV); }
  }

  /* ---------- pads ---------- */
  let party: Party | null = null, partyMode: 'join' | 'pass' | 'turn' | 'plant' | 'end' = 'join', partySince = 0;
  let duel: Duel | null = null, act: 'intro' | 'duel' | 'raid' | 'end' = 'intro', raid = 0, nextPhrase = 0, baronMood: 'proud' | 'play' | 'shock' | 'beaten' = 'proud', baronPuff = 0, baronHurt = 0, baronFly = -1, callVoiced = 0;
  const lit = new Map<number, number>();
  function showPads(): void {
    const looks: Record<number, PadLook> = {};
    if (over) { host.setPads({}); return; }
    if (mode === 'party' && partyMode !== 'turn') {
      if (partyMode === 'join') for (const n of [1, 2, 3]) looks[n] = { label: n + 1 + ' players', color: PLAYERS[n].color, glow: true };
      else if (party && partyMode === 'pass') for (const i of [5, 6, 9, 10]) looks[i] = { label: 'Go', color: PLAYERS[party.player].color, glow: true };
      else if (partyMode === 'plant') for (let i = 0; i < 16; i++) looks[i] = { label: 'Hide', emoji: '🍼', color: rowColor(i) };
      host.setPads(looks); return;
    }
    if (mode === 'toot' && act !== 'raid') {
      const want = duel?.want ?? null, hint = host.difficulty === 'chill' || (duel?.tries ?? 0) > 0;
      if (duel) for (const i of PIPES[duel.phrase.phase]) looks[i] = { label: NOISES[i].name, emoji: NOISES[i].emoji, color: NOISES[i].color, glow: duel.mode === 'call' ? (lit.get(i) ?? 0) > 0.45 : hint && want === i };
      host.setPads(looks); return;
    }
    for (let i = 0; i < 16; i++) {
      const c = round.at(i), kind = c?.spawn.kind;
      looks[i] = !c || !kind || (c.state === 'cue') ? { color: rowColor(i), label: c?.state === 'cue' && kind !== 'duck' ? '…' : undefined }
        : kind === 'baby' ? { color: '#a9d8ff', label: 'Shhh', emoji: '👶' }
          : { color: CAST[kind].color, emoji: kind === 'betty' && c.knocks ? '👵' : CAST[kind].emoji, label: kind === 'pig' ? 'Hold' : kind === 'frog' ? 'On beat' : kind === 'betty' && !c.knocks ? 'Twice' : CAST[kind].name, glow: c.state === 'up' || c.state === 'leaving' };
    }
    host.setPads(looks);
  }
  function showBell(): void {
    if (mode === 'toot' || over) { if (buttonText) { buttonText = ''; host.setButtons({ A: null }); } return; }
    const text = round.bell >= BELL ? 'Ring the bell!' : 'Bell ' + round.bell + ' of ' + BELL;
    if (text !== buttonText) { buttonText = text; host.setButtons({ A: text }); }
  }
  function showHud(): void {
    const b = beatNow();
    if (over) return;
    if (mode === 'party') { host.hud({ score: party ? party.scores[party.player] + (partyMode === 'turn' ? round.score : 0) : 0, combo: round.combo, goal: party ? PLAYERS[party.player]?.name + ', round ' + (Math.min(PARTY_ROUNDS - 1, party.round) + 1) + ' of ' + PARTY_ROUNDS : 'Who is playing?', progress: party ? (party.turn + (partyMode === 'turn' ? clamp(b / (plan?.beats ?? 32)) : 0)) / (party.players * PARTY_ROUNDS) : 0 }); return; }
    const progress = mode === 'story' ? b / (plan?.beats ?? 1) : mode === 'endless' ? b / (NIGHT_LAPS * NIGHT_BARS * 4) : (duel?.index ?? 0) / 6;
    host.hud({ score: round.score + (duel?.score ?? 0), combo: Math.max(round.combo, duel?.combo ?? 0), lives: round.carrots, maxLives: stage.carrots, progress: clamp(progress),
      goal: mode === 'toot' ? 'Play his tune back to him' : mode === 'endless' ? HOURS[Math.min(NIGHT_LAPS - 1, Math.max(0, wave))] : 'Save the carrots until morning' });
  }

  /* ---------- things that happen ---------- */
  function stealCarrot(pad: number): void { const c = board.carrots[Math.max(0, round.carrots)] ?? board.carrots[0], q = spot(pad); flying.push({ what: 'carrot', x: c.x, y: c.y, vx: 0, vy: 0, turn: 0, spin: 9, age: 0, life: 0.55, from: { ...c }, to: { x: q.x, y: q.y - q.s * 0.5 }, s: c.s * 1.5 }); }
  function burst(pad: number, color: string, n: number, up = 0.55): void { const q = spot(pad), k = host.quality === 0 ? 0.5 : 1; bits.burst(q.x, q.y - q.s * up, Math.round(n * k), { color, speed: q.s * 3.4, size: q.s * 0.05, gravity: 700, life: 0.6, random: dice }); bits.burst(q.x, q.y - q.s * up, Math.round(n * 0.6 * k), { color: '#ffffff', speed: q.s * 5, size: 5, shape: 'spark', life: 0.32, random: dice }); }
  function dust(pad: number, n = 7): void { const q = spot(pad); bits.burst(q.x, q.y, n, { color: alpha('#e8d9c0', 0.7), speed: q.s * 1.6, from: Math.PI * 1.1, to: Math.PI * 1.9, size: q.s * 0.06, gravity: 260, life: 0.5, random: dice }); }

  function handle(events: Happening[]): void {
    for (const e of events) {
      const q = 'pad' in e ? spot(e.pad) : null;
      switch (e.type) {
        case 'cue': {
          if (e.kind === 'duck') { dust(e.pad, 10); host.caption('Digging, ' + PLACE[Math.floor(e.pad / 4)] + ' ' + SIDE[e.pad % 4]); break; }
          say(VOICE[e.kind].says, e.pad, { up: 0.42, size: Math.max(14, q!.s * 0.2), color: CAST[e.kind].color, life: 0.75 });
          host.caption(VOICE[e.kind].says + ', ' + PLACE[Math.floor(e.pad / 4)] + ' ' + SIDE[e.pad % 4]);
          dust(e.pad, 5);
          break;
        }
        case 'step': dust(e.pad, 9); shake.add(0.06); break;
        case 'pop': {
          const c = round.at(e.pad);
          const a = actorOf(e.pad, e.kind) ?? makeActor(c?.spawn.id ?? -1, e.kind, e.pad); a.to = 1; a.upV = 7; a.squash = -0.35; if (c) { a.id = c.spawn.id; actors.set(a.id, a); } dust(e.pad, 9);
          if (e.kind === 'duck') { sfx('fx:quack', 0.6, { pan: pan(e.pad), pitch: 1 }); say('QUACK!', e.pad, { color: CAST.duck.color }); }
          else if (e.kind !== 'baby') sfx('fx:pop', 0.28, { pan: pan(e.pad), pitch: tall(e.pad) });
          break;
        }
        case 'clank': {
          const a = actorOf(e.pad, 'betty'); poke(a, 0.3); if (a) { a.bucket = false; a.to = 1; if (a.up < 0.5) a.upV = 8; }
          sfx('kit:kitchen', 0.9, { note: 50, pan: pan(e.pad) }); sfx('synth:marimba', 0.4, { note: tune.scale[e.pad], pan: pan(e.pad) });
          flying.push({ what: 'bucket', x: q!.x, y: q!.y - q!.s, vx: (dice() - 0.5) * 420, vy: -620, turn: 0, spin: 9 * (dice() < 0.5 ? -1 : 1), age: 0, life: 1.4, s: q!.s });
          say('CLANG!', e.pad, { color: '#d5e2ef' }); burst(e.pad, '#d5e2ef', 8, 1); shake.add(0.16); freeze = 0.03; played.push({ beat: beatNow(), pad: e.pad });
          break;
        }
        case 'tickle': { const a = actorOf(e.pad, 'pig'); poke(a, 0.25, 'laugh'); giggle = 0; sfx('fx:pop', 0.5, { pan: pan(e.pad), pitch: 5 }); break; }
        case 'tease': { const a = actorOf(e.pad, 'pig'); poke(a, -0.2, 'sulk'); say('more!', e.pad, { color: CAST.pig.color }); sfx('fx:oink', 0.4, { pan: pan(e.pad), pitch: 5 }); break; }
        case 'dodge': { const a = actorOf(e.pad, 'frog'); poke(a, -0.42); if (a) a.hop = 1; say(e.left && e.left > 0 ? 'nope!' : 'bye!', e.pad, { color: CAST.frog.color }); sfx('fx:record-scratch', 0.35, { pan: pan(e.pad), pitch: 4 }); break; }
        case 'catch': {
          const a = actorOf(e.pad, e.kind) ?? makeActor(round.at(e.pad)?.spawn.id ?? -1 - e.pad, e.kind, e.pad);
          if (!actors.has(a.id)) actors.set(a.id, a);
          a.up = Math.max(a.up, 0.85); a.to = 1; a.bucket = false; a.age = 0; poke(a, e.kind === 'pig' ? -0.3 : 0.75, e.kind === 'pig' ? 'laugh' : 'hit');
          const melody = tune.scale[e.pad]; played.push({ beat: beatNow(), pad: e.pad });
          sfx('synth:marimba', 0.5, { note: melody, pan: pan(e.pad), velocity: 1 });
          if (e.kind === 'pig') { sfx('fx:kiss', 0.7, { pan: pan(e.pad) }); sfx('synth:glockenspiel', 0.4, { note: melody + 12, pan: pan(e.pad) }); say('HEE HEE!', e.pad, { color: '#ffc7e2' }); for (let i = 0; i < 6; i++) bits.add({ x: q!.x + (dice() - 0.5) * q!.s, y: q!.y - q!.s, vy: -110 - dice() * 90, vx: (dice() - 0.5) * 70, color: '#ff5c97', size: q!.s * 0.07, life: 0.9 }); }
          else if (e.kind === 'chick') { sfx('fx:coin', 0.7, { pan: pan(e.pad) }); say('+' + e.points, e.pad, { color: '#ffe45c' }); burst(e.pad, '#ffd23f', 22); }
          else { sfx('fx:bonk', 0.85, { pan: pan(e.pad), pitch: tall(e.pad) * 0.6 }); sfx(e.kind === 'frog' ? 'fx:boing' : 'fx:squeaky-toy', 0.4, { pan: pan(e.pad), pitch: tall(e.pad) }); say(e.perfect ? 'PERFECT!' : e.psychic ? 'PSYCHIC!' : BONKS[Math.floor(dice() * BONKS.length)], e.pad, { color: e.perfect ? '#22d3ee' : e.psychic ? '#d3a6ff' : '#ffe45c', size: Math.max(18, spot(e.pad).s * 0.34) }); burst(e.pad, CAST[e.kind].color, 13); shake.add(0.28); freeze = 0.045; }
          if (e.psychic) sfx('fx:magic-wand', 0.3, { pan: pan(e.pad) });
          if (e.kind !== 'chick') say(String(e.points), e.pad, { up: 0.15, size: Math.max(13, q!.s * 0.17), life: 0.7 });
          if (round.combo >= 8 && round.combo % 8 === 0 && round.combo <= 32) { host.banner('×' + round.multiplier, round.combo + ' in a row', 0.9); sfx('fx:power-up', 0.35); }
          if (round.combo >= 30) host.achieve('combo');
          if (round.psychics >= 5) host.achieve('psychic'); if (round.tickles >= 12) host.achieve('giggle'); if (round.perfects >= 10) host.achieve('disco');
          break;
        }
        case 'escape': {
          const a = actorOf(e.pad, e.kind); if (a) { a.to = 0; a.mood = e.kind === 'pig' ? 'sulk' : e.kind === 'chick' ? 'proud' : 'laugh'; a.age = 0; }
          if (e.kind === 'chick') { sfx('fx:zip', 0.25, { pan: pan(e.pad), pitch: 5 }); break; }
          sfx('fx:zip', 0.45, { pan: pan(e.pad) }); if (e.carrot) { stealCarrot(e.pad); sfx('fx:slide-down', 0.3, { pan: pan(e.pad), pitch: 4 }); say('YOINK!', e.pad, { color: '#ff8a2a' }); flash = 0.5; }
          break;
        }
        case 'wake': {
          const a = actorOf(e.pad, 'baby'); poke(a, 0.4, 'cry'); if (a) { a.age = -0.7; a.to = 1; }
          for (const [i, n] of [76, 75, 73].entries()) sfx('synth:cat-piano', 0.55, { note: n, pan: pan(e.pad), duration: 0.5, pitch: 0, time: undefined, velocity: 1 - i * 0.2 });
          say('WAAAH!', e.pad, { color: '#a9d8ff', size: q!.s * 0.42, life: 1.2 }); host.caption('The baby is crying'); shake.add(0.6); flash = 1; if (!round.lost) stealCarrot(e.pad);
          break;
        }
        case 'tuck': { const a = actorOf(e.pad, 'baby'); if (a) a.to = 0; sfx('synth:music-box', 0.35, { note: tune.scale[Math.min(15, e.pad + 5)], pan: pan(e.pad) }); say('♥', e.pad, { color: '#fb7185', up: 1 }); break; }
        case 'whiff': sfx('fx:squeaky-toy', 0.25, { pan: pan(e.pad), pitch: -7 }); dust(e.pad); break;
        case 'dizzy': sfx('fx:slide-down', 0.6); say('DIZZY!', e.pad, { color: '#d3a6ff', size: q!.s * 0.4, life: 1.2 }); host.banner('Dizzy hammer', 'Listen first, then hit', 1.3); break;
        case 'limp': sfx('fx:twang', 0.25, { pan: pan(e.pad) }); break;
        case 'regrow': { sfx('fx:one-up', 0.45); const c = board.carrots[round.carrots - 1]; if (c) bits.burst(c.x, c.y, 14, { color: '#59d86b', speed: 130, size: 4, random: dice }); break; }
      }
    }
    if (events.length) { showPads(); showBell(); showHud(); }
  }
  /** Voices are handed to the audio clock a moment early, so they sit exactly on the beat. */
  function voices(beat: number): void {
    const time = (b: number) => host.music.timeOf(base + b);
    for (const s of round.upcoming(beat + 0.4)) {
      if (voiced.has(s.id)) continue;
      voiced.add(s.id);
      if (s.kind !== 'duck') sfx(VOICE[s.kind].id, VOICE[s.kind].gain, { pan: pan(s.pad), pitch: VOICE[s.kind].pitch + tall(s.pad), time: time(s.at - s.cue) });
      else dig(s, 0);
    }
    for (const c of round.live) if (c.spawn.path && c.state === 'cue') for (let i = 1; i < c.spawn.path.length; i++) if (beat + 0.4 >= c.spawn.at - c.spawn.cue + i) dig(c.spawn, i);
  }
  function dig(s: Spawn, step: number): void {
    const key = s.id + ':' + step, pad = s.path![step];
    if (dug.has(key)) return;
    dug.add(key);
    const at = (b: number) => host.music.timeOf(base + s.at - s.cue + step + b);
    sfx('kit:kitchen', 0.75, { note: 41, pan: pan(pad), pitch: tall(pad) * 2, time: at(0) }); sfx('kit:kitchen', 0.45, { note: 44, pan: pan(pad), pitch: tall(pad) * 2, time: at(0.5) });
  }

  /* ---------- playing ---------- */
  function mixer(): void {
    const c = round.combo, w = mode === 'story' ? wave : mode === 'endless' ? wave + 1 : mode === 'party' ? (partyMode === 'turn' ? 2 : 0) : act === 'raid' ? 3 : (duel?.phrase.phase ?? 0) + 1;
    host.music.level('lead', mode === 'toot' && act === 'duel' ? 0 : w >= 1 ? 1 : 0); host.music.level('busy', mode === 'toot' && act === 'duel' ? 0 : w >= 2 || c >= 6 ? 1 : 0);
    host.music.level('strings', w >= 2 ? 1 : 0.4); host.music.level('sparkle', c >= 10 || w >= 3 ? 1 : 0.25); host.music.level('chords', mode === 'toot' && act === 'duel' ? 0.5 : 1);
  }
  function startRound(at: number, p: Plan, safe = false): void {
    base = at; plan = p; wave = -1; said = 0; voiced = new Set(); dug = new Set(); actors.clear();
    const keep = mode === 'toot' ? round : null;
    round = new Round({ difficulty: host.difficulty, carrots: stage.carrots, spb: 60 / host.music.bpm, ...(safe ? { safe } : {}) });
    if (keep) { Object.assign(round, { carrots: keep.carrots, score: keep.score, escaped: keep.escaped, caught: keep.caught, wakes: keep.wakes, best: keep.best }); }
    round.add(p.spawns);
  }
  function follow(beat: number): void {
    if (!plan) return;
    const w = plan.waves.findLast((x) => beat >= x.at - 0.5);
    if (w && mode !== 'endless' && w.index !== wave) { wave = w.index; if (w.title) { host.banner(w.title, w.sub, 1.7); if (wave > 0) sfx('fx:cuckoo', 0.35); } if (mode === 'story' && wave > 0 && host.difficulty !== 'expert') handle(round.replant()); mixer(); }
    while (said < plan.says.length && beat >= plan.says[said].at) { const s = plan.says[said++]; host.prompt(s.text || null, { pads: s.pads }); }
  }
  function bang(pad: number, beat: number): void {
    swings.push({ pad, age: 0, hit: false, color: mode === 'party' && party ? PLAYERS[party.player].color : '#ff4d6d' }); if (swings.length > 8) swings.shift();
    aim = pan(pad);
    const events = round.hit(pad, beat);
    swings[swings.length - 1].hit = events.some((e) => e.type === 'catch' || e.type === 'clank' || e.type === 'wake' || e.type === 'tickle');
    handle(events);
  }
  let night: Spawn[] = [], lapsAhead = 0;
  function moreNight(beat: number): void {
    while (lapsAhead < NIGHT_LAPS && beat > lapsAhead * NIGHT_BARS * 4 - 12) {
      const p = makePlan([nightWave(lapsAhead)], { difficulty: host.difficulty, rng: host.rng, from: lapsAhead * NIGHT_BARS * 4, firstId: lapsAhead * 1000 + 1, taken: night });
      night = p.spawns; round.add(p.spawns); lapsAhead++;
      if (lapsAhead % 2 === 1 && lapsAhead > 1) { const next = NIGHT_TUNES[((lapsAhead - 1) / 2) % NIGHT_TUNES.length]; tune = tuneFor(next, stage.bpm + lapsAhead * 1.3); host.music.queue(tune.song, { at: 'end' }); }
    }
    const lap = Math.floor(Math.max(0, beat) / (NIGHT_BARS * 4));
    if (lap !== wave && lap < NIGHT_LAPS) { wave = lap; round.o.spb = 60 / host.music.bpm; host.banner(HOURS[lap], ['Gus is up', 'Betty joins in', 'The pigs are here', 'Here come the frogs', 'And the duck'][lap], 1.6); if (lap) sfx('fx:church-bell', 0.3); mixer(); showHud(); }
  }

  /* ---------- the baron ---------- */
  function toot(pad: number, gain: number, time?: number): void { const n = NOISES[pad]; sfx(n.id, gain, { pitch: n.pitch, note: n.note, pan: pan(pad), time, duration: n.note ? 0.35 : undefined }); }
  const nextBar = (from: number) => Math.ceil(from / 4) * 4;
  function duelEvents(events: DuelEvent[]): void {
    for (const e of events) {
      if (e.type === 'call') { lit.set(e.pad, 1); baronMood = 'play'; baronPuff = 1; say(NOISES[e.pad].says + '!', e.pad, { color: NOISES[e.pad].color }); host.caption('He plays: ' + NOISES[e.pad].name); dust(e.pad, 5); }
      if (e.type === 'yourTurn') { baronMood = 'proud'; host.prompt('Your turn! Play it back'); sfx('fx:service-bell', 0.5); }
      if (e.type === 'right') {
        const q = spot(e.pad); lit.set(e.pad, 1); say(e.onBeat ? 'IN TIME!' : NOISES[e.pad].says + '!', e.pad, { color: e.onBeat ? '#22d3ee' : NOISES[e.pad].color }); burst(e.pad, NOISES[e.pad].color, 10, 0.5);
        flying.push({ what: 'note', x: q.x, y: q.y, vx: 0, vy: 0, turn: 0, spin: 4, age: 0, life: 0.32, from: { x: q.x, y: q.y - q.s * 0.5 }, to: { x: board.baron.x, y: board.baron.y - board.baron.s * 0.5 }, s: q.s * 0.26, color: NOISES[e.pad].color });
        host.after(0.3, () => { baronHurt = 1; shake.add(0.15); }); played.push({ beat: host.music.beat, pad: e.pad });
      }
      if (e.type === 'wrong' || e.type === 'slow') {
        round.combo = 0; baronMood = 'proud'; baronPuff = 0; if (!round.safe || round.carrots > 1) { round.carrots--; stealCarrot(e.want); }
        host.prompt(e.type === 'wrong' ? 'Not that one. Listen again' : 'Too slow. Listen again'); sfx('fx:laugh-track', 0.35); sfx('fx:wrong-buzzer', 0.3); flash = 1; shake.add(0.5);
        if (round.lost) end(false); else nextPhrase = nextBar(host.music.beat + 3);
      }
      if (e.type === 'phrase') {
        baronMood = 'shock'; baronHurt = 1; shake.add(0.8); freeze = 0.08; sfx('fx:hit', 0.7); sfx('fx:right-ding', 0.45); host.prompt(null);
        host.banner(e.clean ? 'Perfect copy!' : 'Got him!', e.clean ? 'Every note in time' : 'Another button gone', 1.3);
        const b = board.baron; bits.burst(b.x, b.y - b.s * 0.45, 26, { color: '#ffd23f', speed: 340, gravity: 600, size: 7, random: dice });
        if (duel!.mode === 'over') { act = 'end'; host.achieve('baron'); baronFly = 0; sfx('fx:fart-long', 1); sfx('fx:slide-down', 0.5, { pitch: -4 }); host.caption('The baron runs out of air'); host.banner('Out of puff!', undefined, 2.4); host.after(3, () => end(true)); }
        else if (duel!.index === 2 || duel!.index === 4) { raid = duel!.index / 2 - 1; act = 'raid'; const at = nextBar(host.music.beat + 2); host.after(1.1, () => { baronMood = 'proud'; }); startRound(at, makePlan([RAIDS[raid]], { difficulty: host.difficulty, rng: host.rng })); mixer(); }
        else nextPhrase = nextBar(host.music.beat + 3);
      }
    }
    if (events.length) { showPads(); showHud(); }
  }
  function runDuel(): void {
    const b = host.music.beat;
    if (act === 'raid') { if (plan && beatNow() > plan.beats && round.idle) { act = 'duel'; plan = null; nextPhrase = nextBar(b + 2); mixer(); showPads(); host.prompt(null); } return; }
    if (act !== 'duel' && act !== 'intro') return;
    if (act === 'intro' && b >= 4) { act = 'duel'; nextPhrase = 8; host.prompt('Listen to the baron, then play it back'); }
    if (act !== 'duel' || !duel) return;
    if (duel.mode === 'rest' && nextPhrase && b >= nextPhrase - 0.5) { duel.begin(nextPhrase); nextPhrase = 0; callVoiced = 0; host.prompt(duel.tries ? 'Again. Watch which horns move' : 'Listen…'); showPads(); }
    if (duel.mode === 'call') while (callVoiced < duel.phrase.notes.length && b + 0.4 >= duel.start + duel.phrase.notes[callVoiced].at) { const n = duel.phrase.notes[callVoiced++]; toot(n.pad, 0.85, host.music.timeOf(duel.start + n.at)); }
    duelEvents(duel.update(b)); if (duel.mode === 'call') showPads();
    if (duel.mode === 'rest' && !nextPhrase && !over && act === 'duel') nextPhrase = nextBar(b + 3);
  }

  /* ---------- party ---------- */
  function partyGo(next: typeof partyMode): void {
    partyMode = next; partySince = host.time;
    if (next === 'pass' && party) { const p = PLAYERS[party.player]; host.banner(p.name + ', your turn', 'Take the pad and hit Go', 60); host.prompt(null); sfx('fx:doorbell', 0.5); }
    if (next === 'plant' && party) { host.prompt('Hide the baby for ' + PLAYERS[(party.turn + 1) % party.players].name + '. Pick a burrow'); host.banner('Sneaky time', 'Hide the baby', 1.6); }
    showPads(); showHud(); showBell(); mixer();
  }
  function partyTurn(): void {
    if (!party) return;
    const at = nextBar(host.music.beat + 2.5);
    host.banner(PARTY[party.round].title ?? '', PARTY[party.round].sub, 1.8); host.prompt(null);
    startRound(at, makePlan([{ ...PARTY[party.round], title: undefined }], { difficulty: host.difficulty, rng: makeRng(host.seed, 'party' + party.round), nest: party.nest }), true);
    partyGo('turn');
  }
  function partyEnd(nest: number | null): void {
    if (!party) return;
    party.end(round.score, nest); round.score = 0; actors.clear();
    if (!party.over) { partyGo('pass'); return; }
    partyMode = 'end'; if (party.players >= 3) host.achieve('party');
    end(true);
  }
  function runParty(): void {
    if (partyMode === 'turn' && plan && beatNow() > plan.beats && round.idle) { if (party && party.turn < party.players * PARTY_ROUNDS - 1) partyGo('plant'); else partyEnd(null); }
    if (partyMode === 'plant' && host.time - partySince > 8) partyEnd(dice.int(0, 15));
  }

  /* ---------- the end ---------- */
  function jam(): void {
    if (played.length < 8) return;
    const span = 16, all = played.map((p) => p.beat);
    let from = 0, most = 0;
    for (let b = 0; b < Math.max(...all); b += 4) { const n = all.filter((x) => x >= b && x < b + span).length; if (n > most) { most = n; from = b; } }
    const start = ((mode === 'story' ? from : 0) % 64) * 96, notes: NoteEvent[] = [];
    for (const p of tune.song.parts) if (['drums', 'busy', 'bass', 'chords'].includes(p.id)) for (const n of p.notes) if (n.t >= start && n.t < start + span * 96) notes.push({ ...n, id: p.id + n.id, t: n.t - start, v: Math.min(1, n.v * (0.5 + p.volume * 0.6)), i: p.instrumentId });
    for (const p of played) { const t = Math.round((p.beat - from) * 4) * 24; if (t >= 0 && t < span * 96) notes.push({ ...makeNote(t, 24, tune.scale[p.pad], 0.85), i: 'synth:marimba' }); }
    host.offerJam({ name: 'Burrow Boogie', bpm: stage.bpm, bars: 4, notes });
  }
  function end(won: boolean): void {
    if (over) return;
    over = true; host.prompt(null); showPads(); showBell(); plan = null; actors.clear(); jam();
    const { caught, escaped, wakes } = round, total = caught + escaped, share = Math.round(100 * caught / Math.max(1, total));
    let stars: Stars = 0, score = round.score + (duel?.score ?? 0), headline = '', tip = '', stats: { label: string; value: string }[] = [], win = won;
    if (mode === 'party' && party) {
      const [first] = party.ranking, average = party.scores.reduce((a, b) => a + b, 0) / party.players;
      score = party.scores[first]; stars = average >= 20000 ? 3 : average >= 11000 ? 2 : 1; headline = party.draw ? 'A draw! Rematch?' : PLAYERS[first].name + ' wins!';
      stats = party.ranking.map((i) => ({ label: PLAYERS[i].name, value: party!.scores[i].toLocaleString('en') })); tip = 'Best hiding place for the baby? Wherever they always hit.';
    } else if (mode === 'toot') {
      stars = duelStars(duel?.flubs ?? 0, escaped + wakes, won); headline = won ? 'The baron is out of puff' : 'Outplayed by a skunk';
      stats = [{ label: 'Phrases', value: (duel?.index ?? 0) + ' of 6' }, { label: 'In time', value: String(duel?.onBeats ?? 0) }, { label: 'Flubs', value: String(duel?.flubs ?? 0) }];
      tip = !won ? 'Say the noises out loud while he plays. It really helps.' : stars < 3 ? 'Copy his rhythm as well: every note in time pays double.' : 'Try Expert: he adds a note to every phrase.';
    } else if (mode === 'endless') {
      const laps = won ? NIGHT_LAPS : Math.max(0, wave); stars = won || laps >= 13 ? 3 : laps >= 9 ? 2 : laps >= 5 ? 1 : 0; win = stars > 0; if (won) host.achieve('sunrise');
      headline = won ? 'Sunrise! You outlasted them all' : 'Out of carrots at ' + HOURS[Math.min(NIGHT_LAPS - 1, laps)].toLowerCase(); stats = [{ label: 'Bonked', value: String(caught) }, { label: 'Best combo', value: String(round.best) }, { label: 'Babies woken', value: String(wakes) }];
      tip = 'Save the dinner bell for the busy hours after midnight.';
    } else {
      stars = starsFor(round, won); headline = !won ? 'They ate every carrot' : stars === 3 ? 'Not one crumb stolen' : stars === 2 ? 'Grandma is impressed' : 'The patch survives';
      stats = [{ label: 'Bonked', value: share + '%' }, { label: 'Best combo', value: String(round.best) }, { label: 'Babies woken', value: String(wakes) }];
      tip = wakes > 1 ? 'Snoring means baby. When you hear it, keep that hand still.' : !won ? 'Listen for the side the noise comes from, and move your hand before they pop.' : stars < 3 ? 'You can hit from the noise alone: the grass shakes just before they show.' : 'Now try it with your eyes closed. Really.';
      if (won && round.babies > 0 && wakes === 0) host.achieve('lullaby');
    }
    host.hud({ score, combo: 0, goal: win ? 'All quiet now' : 'So full', progress: mode === 'party' || won ? 1 : undefined });
    host.music.level('lead', won ? 1 : 0); host.music.level('busy', won ? 1 : 0); host.music.level('sparkle', 1);
    if (win) { sfx('fx:ta-da', 0.8); sfx('fx:crowd-cheer', 0.4); } else { host.music.stop(); sfx('fx:sad-trombone', 0.8); }
    // Everybody comes out for the last picture.
    for (let i = 0; i < 16; i++) { const a = makeActor(9000 + i, win ? stage.kinds[i % stage.kinds.length] : 'gus', i); a.bucket = false; a.mood = win ? (a.kind === 'baby' ? 'sleep' : 'laugh') : 'rude'; host.after(0.1 + i * 0.05, () => { a.to = 1; a.upV = 6; extras.push(a); }); }
    host.banner(win ? (mode === 'party' ? headline : mode === 'toot' ? 'Encore!' : 'Good night!') : 'Burp.', undefined, 1.5);
    host.after(1.5, () => host.finish({ win, stars, score, headline, stats, tip }));
  }

  /* ---------- drawing ---------- */
  function paintScenery(): void {
    const { w, h, dpr } = host.size, k = Math.min(dpr, 1.5);
    board = layout(w, h, host.safe, mode === 'toot'); scenery.width = Math.round(w * k); scenery.height = Math.round(h * k);
    const g = scenery.getContext('2d') as CanvasRenderingContext2D; g.setTransform(k, 0, 0, k, 0, 0); setBoil(0, true); paint(g, w, h, board, look, host.seed);
  }
  function pipe(g: CanvasRenderingContext2D, pad: number, power: number, t: number): void {
    const q = spot(pad), n = NOISES[pad], s = q.s, sq = power * 0.3;
    if (power > 0.02) glow(g, q.x, q.y - s * 0.6, s * (0.8 + power * 0.6), n.color, power);
    g.save(); g.translate(q.x, q.y); g.scale(1 + sq, 1 - sq * 0.55 + (host.calm ? 0 : Math.sin(t * 4 + pad) * 0.015));
    g.beginPath(); g.moveTo(-s * 0.11, 0); g.quadraticCurveTo(-s * 0.12, -s * 0.45, -s * 0.36, -s * 0.72); g.lineTo(s * 0.36, -s * 0.72); g.quadraticCurveTo(s * 0.12, -s * 0.45, s * 0.11, 0); g.closePath(); ink(g, n.color, s * 0.05);
    g.beginPath(); g.ellipse(0, -s * 0.72, s * 0.38, s * 0.13, 0, 0, 7); ink(g, '#2a0d1c', s * 0.05); g.fillStyle = 'rgb(255 255 255 / 0.35)'; g.beginPath(); g.ellipse(-s * 0.12, -s * 0.34, s * 0.035, s * 0.16, 0.15, 0, 7); g.fill(); g.restore();
    label(g, n.name, q.x, q.y - s * 0.72 * (1 - sq * 0.55), Math.max(11, s * 0.17), { font, color: '#fff6e0' });
  }
  function drawActor(g: CanvasRenderingContext2D, a: Actor, t: number, beat: number, c?: Critter): void {
    const q = spot(a.pad), dance = a.kind === 'frog' && a.mood === 'smug' ? 0.13 * Math.max(0, Math.cos(beat * Math.PI * 2)) : 0;
    const wiggle = a.tickled > 0 && !host.calm ? Math.sin(t * 34) * 0.09 : 0;
    critter(g, a.kind, q.x, q.y, q.s, { up: a.up + a.hop * 0.25, squash: a.squash + dance + wiggle, mood: a.mood, look: clamp(aim - pan(a.pad), -1, 1), lean: wiggle * 3 + (a.kind === 'gus' && !host.calm ? Math.sin(t * 6 + a.pad) * 0.12 : 0), t: t + a.pad, bucket: a.bucket, calm: host.calm });
    if (!c || a.up < 0.4) return;
    if (a.kind === 'frog' && c.state === 'up') {
      const f = ((beat % 1) + 1) % 1, r = lerp(1.5, 0.78, f) * q.s; g.beginPath(); g.ellipse(q.x, q.y - q.s * 0.5, r, r * 0.92, 0, 0, 7); g.lineWidth = lerp(2, 5, f); g.strokeStyle = alpha('#22d3ee', 0.25 + f * 0.75); g.stroke();
      g.beginPath(); g.ellipse(q.x, q.y - q.s * 0.5, q.s * 0.78, q.s * 0.72, 0, 0, 7); g.lineWidth = 2; g.setLineDash([5, 6]); g.strokeStyle = 'rgb(255 255 255 / 0.55)'; g.stroke(); g.setLineDash([]);
    }
    if (a.kind === 'pig') { const k = c.state === 'tickle' ? clamp(beat - c.since) : 0; g.lineCap = 'round'; g.beginPath(); g.arc(q.x, q.y - q.s * 0.55, q.s * 0.82, -Math.PI * 0.85, -Math.PI * 0.15); g.lineWidth = q.s * 0.09; g.strokeStyle = alpha(INK, 0.55); g.stroke(); if (k > 0) { g.beginPath(); g.arc(q.x, q.y - q.s * 0.55, q.s * 0.82, -Math.PI * 0.85, -Math.PI * (0.85 - 0.7 * k)); g.lineWidth = q.s * 0.07; g.strokeStyle = '#ff5c97'; g.stroke(); } }
    if (a.kind === 'baby' && c.state === 'up') for (let i = 0; i < 3; i++) { const f = ((host.calm ? 0.3 : t * 0.55) + i / 3) % 1; g.globalAlpha = Math.sin(f * Math.PI); label(g, 'z', q.x + q.s * (0.42 + f * 0.25), q.y - q.s * (0.95 + f * 0.6), q.s * (0.15 + f * 0.12), { font, color: '#d9efff' }); g.globalAlpha = 1; }
    // How long it will stay: the rim of the burrow runs out.
    if (a.kind !== 'baby' && c.state === 'up') { const k = clamp((c.until - beat) / Math.max(0.1, c.until - c.spawn.at)); g.beginPath(); g.ellipse(q.x, q.y + q.s * 0.045, q.s * 0.67, q.s * 0.245, 0, Math.PI / 2 - Math.PI * k, Math.PI / 2 + Math.PI * k); g.lineWidth = Math.max(3, q.s * 0.055); g.lineCap = 'round'; g.strokeStyle = k < 0.35 ? '#ff5c79' : CAST[a.kind].color; g.stroke(); }
  }
  function partyBoard(g: CanvasRenderingContext2D, t: number): void {
    const cx = board.cx, small = host.safe.w < 600, y = host.safe.y + (small ? 52 : 10);
    if (!party) return;
    const n = party.players, w = small ? 82 : 150, h = small ? 40 : 52;
    party.scores.forEach((s, i) => {
      const x = cx + (i - (n - 1) / 2) * (w + 10), on = i === party!.player && !party!.over, p = PLAYERS[i];
      g.beginPath(); g.roundRect(x - w / 2, y, w, h, 14); g.fillStyle = on ? p.color : 'rgb(12 8 30 / 0.72)'; g.fill(); g.lineWidth = 3; g.strokeStyle = p.color; g.stroke();
      g.font = '800 ' + (small ? 12 : 14) + 'px ' + font; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = on ? INK : '#fff'; g.fillText(p.name, x, y + h * 0.3); g.font = '900 ' + (small ? 15 : 21) + 'px ' + font; g.fillText((s + (on && partyMode === 'turn' ? round.score : 0)).toLocaleString('en'), x, y + h * 0.69);
    });
    if (partyMode === 'pass') { const p = PLAYERS[party.player], q = spot(5), x = (spot(5).x + spot(6).x) / 2, s = q.s * 1.9; glow(g, x, q.y - s * 0.4, s * 1.4, p.color, 0.8); hole(g, x, q.y, s, p.color, 0.8, look.soil); critter(g, p.kind, x, q.y, s, { up: 1, mood: 'laugh', t, squash: host.calm ? 0 : Math.sin(t * 7) * 0.07 }); }
  }
  function draw(dt: number): void {
    const { w, h } = host.size, g = view.begin(false), t = host.time, beat = beatNow(), song = host.music.beat;
    setBoil(t, host.calm); shake.update(dt);
    g.save(); g.translate(w / 2 + shake.x, h / 2 + shake.y); g.rotate(shake.roll); g.scale(1.03, 1.03); g.translate(-w / 2, -h / 2);
    g.drawImage(scenery, 0, 0, w, h);
    const weather: Weather = { t, beat: song, calm: host.calm, quality: host.quality, dawn: mode === 'endless' ? clamp(beat / (NIGHT_LAPS * NIGHT_BARS * 4)) : over && round.carrots > 0 && mode === 'story' ? 0.5 : 0, joy };
    behind(g, w, h, board, look, weather);
    if (mode !== 'party') for (let i = 0; i < stage.carrots; i++) { const c = board.carrots[mode === 'toot' ? i : i + Math.floor((board.carrots.length - stage.carrots) / 2)]; g.beginPath(); g.ellipse(c.x, c.y + c.s * 0.35, c.s * 0.55, c.s * 0.2, 0, 0, 7); g.fillStyle = 'rgb(20 10 35 / 0.6)'; g.fill(); if (i < round.carrots) carrot(g, c.x, c.y, c.s, host.calm ? 0 : Math.sin(t * 2 + i) * 0.06); }
    if (mode === 'toot') {
      const b = board.baron, f = baronFly < 0 ? 0 : baronFly, k = clamp(f / 2.6);
      const x = b.x + (f && !host.calm ? Math.sin(f * 7) * w * 0.22 * Math.sin(k * Math.PI) : 0), y = b.y - (f && !host.calm ? Math.abs(Math.sin(f * 5)) * b.s * 0.6 * (1 - k) : 0), s = b.s * lerp(1, 0.62, ease.inOut(k));
      g.beginPath(); g.ellipse(b.x, b.y + 2, b.s * 0.55, b.s * 0.09, 0, 0, 7); g.fillStyle = 'rgb(10 2 10 / 0.5)'; g.fill();
      g.save(); g.translate(x, y); if (f && !host.calm) g.rotate(Math.sin(f * 9) * 0.6 * (1 - k)); baron(g, 0, 0, s, { t, puff: act === 'end' ? 0 : baronPuff, hurt: baronHurt, mood: act === 'end' ? 'beaten' : baronMood, buttons: 4 - Math.floor((duel?.index ?? 0) * 4 / 6), calm: host.calm, look: Math.sin(t) }); g.restore();
      if (duel && act === 'duel' && duel.mode !== 'rest') { const n = duel.phrase.notes.length, dw = Math.min(30, w / 16); for (let i = 0; i < n; i++) { const dx = board.cx + (i - (n - 1) / 2) * dw, dy = b.y + dw * 0.75, done = i < duel.position, heard = duel.mode === 'call' && song >= duel.start + duel.phrase.notes[i].at; g.beginPath(); g.arc(dx, dy, dw * 0.32, 0, 7); g.fillStyle = done ? '#3ddc97' : heard ? '#ffd23f' : 'rgb(20 5 15 / 0.75)'; g.fill(); g.lineWidth = 3; g.strokeStyle = duel.mode === 'answer' && i === duel.position ? '#ffffff' : INK; g.stroke(); } }
    }
    const pipes = mode === 'toot' && act !== 'raid' && act !== 'end' && !over && duel ? PIPES[duel.phrase.phase] : null;
    for (let row = 3; row >= 0; row--) for (let col = 0; col < 4; col++) {
      const pad = row * 4 + col, q = spot(pad), c = round.at(pad), cue = c?.state === 'cue' && !c.spawn.path && plan;
      if (mode === 'party' && partyMode === 'pass' && !over) { hole(g, q.x, q.y, q.s, rowColor(pad), 0, look.soil); continue; }
      const shakeX = cue && !host.calm ? Math.sin(t * 46) * q.s * 0.025 : 0, near = cue ? clamp((beat - (c.spawn.at - c.spawn.cue)) / c.spawn.cue) : 0;
      hole(g, q.x + shakeX, q.y, q.s, c && c.state !== 'cue' ? CAST[c.spawn.kind].color : rowColor(pad), c && c.state !== 'cue' ? 0.75 : near * 0.55 + (lit.get(pad) ?? 0) * 0.7, look.soil);
      if (cue) { // The grass shakes and the noise can be seen.
        const col2 = CAST[c.spawn.kind].color; for (let i = 0; i < 3; i++) { const f = (near * 1.4 + i / 3) % 1; g.beginPath(); g.ellipse(q.x, q.y - q.s * 0.1, q.s * (0.3 + f * 0.6), q.s * (0.12 + f * 0.36), 0, Math.PI * 1.12, Math.PI * 1.88); g.lineWidth = 3; g.strokeStyle = alpha(col2, (1 - f) * 0.9); g.stroke(); }
        for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { const x = q.x + s * q.s * (0.5 + i * 0.055), sway = host.calm ? 0 : Math.sin(t * 40 + i) * q.s * 0.06; g.beginPath(); g.moveTo(x, q.y + q.s * 0.1); g.quadraticCurveTo(x + s * 2, q.y - q.s * 0.1, x + s * q.s * 0.07 + sway, q.y - q.s * (0.2 + (i % 2) * 0.09)); g.lineWidth = Math.max(2, q.s * 0.035); g.lineCap = 'round'; g.strokeStyle = look.blade; g.stroke(); }
      }
      if (pipes?.includes(pad)) pipe(g, pad, lit.get(pad) ?? 0, t);
      for (const a of actors.values()) if (a.pad === pad) drawActor(g, a, t, beat, round.live.find((x) => x.spawn.id === a.id));
      for (const a of extras) if (a.pad === pad) drawActor(g, a, t, song);
    }
    // Tunnels: a mound that travels.
    for (const c of round.live) if (c.spawn.path && c.state === 'cue') {
      const p = c.spawn.path, at = clamp(beat - (c.spawn.at - c.spawn.cue), 0, p.length - 1), i = Math.min(p.length - 2, Math.floor(at)), k = ease.inOut(at - i), a = spot(p[i]), b = spot(p[i + 1]), x = lerp(a.x, b.x, k), y = lerp(a.y, b.y, k) + a.s * 0.1, s = lerp(a.s, b.s, k), hop = host.calm ? 0 : Math.abs(Math.sin(t * 17)) * s * 0.05;
      g.beginPath(); p.slice(0, i + 1).forEach((q, n) => { const z = spot(q); if (n) g.lineTo(z.x, z.y + z.s * 0.12); else g.moveTo(z.x, z.y + z.s * 0.12); }); g.lineTo(x, y); g.lineWidth = s * 0.13; g.lineJoin = g.lineCap = 'round'; g.strokeStyle = alpha('#ffd93b', 0.32); g.stroke(); g.setLineDash([s * 0.02, s * 0.16]); g.lineWidth = s * 0.07; g.strokeStyle = alpha('#ffe9a0', 0.8); g.stroke(); g.setLineDash([]);
      glow(g, x, y - s * 0.1, s * 0.6, '#ffd93b', 0.55); g.beginPath(); g.moveTo(x - s * 0.36, y + s * 0.09); g.quadraticCurveTo(x - s * 0.24, y - s * 0.3 - hop, x, y - s * 0.3 - hop); g.quadraticCurveTo(x + s * 0.24, y - s * 0.3 - hop, x + s * 0.36, y + s * 0.09); g.closePath(); ink(g, '#7a5a86', s * 0.045);
      g.beginPath(); g.moveTo(x - s * 0.1, y - s * 0.1 - hop); g.lineTo(x, y - s * 0.02 - hop); g.lineTo(x + s * 0.12, y - s * 0.13 - hop); g.lineWidth = s * 0.03; g.strokeStyle = INK; g.stroke();
    }
    if (mode === 'party' && !over) partyBoard(g, t);
    for (const m of swings) { const q = spot(m.pad), a = actorOf(m.pad), top = m.hit && a ? 0.62 + 0.35 * clamp(m.age * 5) : 0.12; if (m.hit && a?.kind === 'pig') continue; g.globalAlpha = clamp((0.42 - m.age) * 6); mallet(g, q.x + q.s * 0.04, q.y - q.s * top, q.s * 0.72, clamp(m.age * 3.4 - 0.1), beat < round.dizzyUntil ? '#8d86a5' : m.color); g.globalAlpha = 1; }
    for (const c of round.live) if (c.state === 'tickle') { const q = spot(c.spawn.pad), x = q.x + (host.calm ? 0 : Math.sin(t * 24) * q.s * 0.3), y = q.y - q.s * 0.32; g.save(); g.translate(x, y); g.rotate(-0.7 + (host.calm ? 0 : Math.sin(t * 24) * 0.3)); g.beginPath(); g.ellipse(0, -q.s * 0.25, q.s * 0.1, q.s * 0.32, 0, 0, 7); ink(g, '#eafcff', q.s * 0.03); g.beginPath(); g.moveTo(0, q.s * 0.14); g.lineTo(0, -q.s * 0.5); g.lineWidth = q.s * 0.025; g.stroke(); g.restore(); }
    for (const f of flying) {
      g.save(); g.translate(f.x, f.y); g.rotate(f.turn);
      if (f.what === 'carrot') carrot(g, 0, 0, f.s); else if (f.what === 'note') { glow(g, 0, 0, f.s * 3, f.color!, 1); g.beginPath(); g.arc(0, 0, f.s * 0.7, 0, 7); ink(g, f.color!, f.s * 0.2); }
      else { const s = f.s * 0.42; g.beginPath(); g.moveTo(-s, s * 0.6); g.lineTo(-s * 0.7, -s * 0.6); g.lineTo(s * 0.7, -s * 0.6); g.lineTo(s, s * 0.6); g.closePath(); ink(g, '#9fb2c8', s * 0.12); g.beginPath(); g.moveTo(-s, s * 0.6); g.lineTo(s, s * 0.6); g.lineWidth = s * 0.22; g.strokeStyle = '#d5e2ef'; g.stroke(); }
      g.restore();
    }
    bits.draw(g); inFront(g, w, h, board, look, weather);
    for (const s of shouts) shout(g, s.text, clamp(s.x, 60, w - 60), s.y, s.size, s.age / s.life, s.color, font);
    // The dinner bell hangs by the fence and swings when it is full.
    if (mode !== 'toot' && !over && plan) { const k = round.bell / BELL, ring = beat < round.bellUntil, last = spot(15), x = Math.min(host.safe.x + host.safe.w - 34, last.x + last.s * 0.95), y = board.horizon - (host.safe.w < 600 ? 8 : 30), s = Math.max(17, last.s * 0.24), a = host.calm ? 0 : ring ? Math.sin(t * 16) * 0.5 : k >= 1 ? Math.sin(t * 8) * 0.16 : bellSwing; if (k >= 1 || ring) glow(g, x, y, s * 3.4, '#ffd23f', 0.8); g.save(); g.translate(x, y - s); g.rotate(a); g.beginPath(); g.moveTo(-s, s * 1.4); g.quadraticCurveTo(-s * 0.75, s * 1.1, -s * 0.68, s * 0.5); g.quadraticCurveTo(-s * 0.6, -s * 0.2, 0, -s * 0.2); g.quadraticCurveTo(s * 0.6, -s * 0.2, s * 0.68, s * 0.5); g.quadraticCurveTo(s * 0.75, s * 1.1, s, s * 1.4); g.closePath(); g.fillStyle = '#4b3a70'; g.fill(); g.save(); g.clip(); g.fillStyle = '#ffd23f'; g.fillRect(-s, s * 1.4 - k * s * 1.65, s * 2, s * 1.7); g.restore(); g.lineWidth = s * 0.14; g.lineJoin = 'round'; g.strokeStyle = INK; g.stroke(); g.beginPath(); g.arc(0, s * 1.55, s * 0.2, 0, 7); ink(g, '#ffb03a', s * 0.1); g.restore(); if (k >= 1) label(g, 'A', x, y - s * 0.3, s * 0.95, { font, color: INK, edge: '#fff3b0' }); }
    if (flash > 0 && !host.calm) { const v = g.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.3, w / 2, h / 2, Math.max(w, h) * 0.7); v.addColorStop(0, 'rgb(255 60 90 / 0)'); v.addColorStop(1, alpha('#ff3c5a', flash * 0.4)); g.fillStyle = v; g.fillRect(-20, -20, w + 40, h + 40); }
    g.restore();
  }

  /* ---------- hands ---------- */
  let hits = 0;
  function press(pad: number, ago: number): void {
    hits++;
    if (over) { const a = extras.find((x) => x.pad === pad); if (a) { poke(a, 0.6); sfx('fx:squeaky-toy', 0.3, { pitch: tall(pad), pan: pan(pad) }); } return; }
    if (mode === 'party' && partyMode !== 'turn') {
      const waited = host.time - partySince;
      if (partyMode === 'join' && pad >= 1 && pad <= 3) { party = new Party(pad + 1); sfx('fx:ta-da', 0.4); partyGo('pass'); }
      else if (partyMode === 'pass' && waited > 0.6 && [5, 6, 9, 10].includes(pad)) { sfx('fx:pop', 0.6); partyTurn(); }
      else if (partyMode === 'plant' && waited > 0.5) { sfx('fx:kiss', 0.6); partyEnd(pad); }
      return;
    }
    if (mode === 'toot' && act !== 'raid') {
      if (!duel || !PIPES[duel.phrase.phase].includes(pad) || act === 'end') return;
      if (duel.mode !== 'answer') { sfx('fx:squeaky-toy', 0.15, { pitch: -5 }); return; }
      toot(pad, 0.95); lit.set(pad, 1); duelEvents(duel.hit(pad, host.music.beatAgo(ago)));
      return;
    }
    if (beatNow() > -1) bang(pad, host.music.beatAgo(ago) - base);
  }
  function lift(pad: number): void { if (!over) handle(round.release(pad, beatNow())); }
  // Fingers and mice may also go straight for the critters.
  let still = false;
  const fingers = new Map<number, number>();
  view.canvas.style.touchAction = 'none';
  view.canvas.addEventListener('pointerdown', (e) => {
    if (still) return;
    const r = view.canvas.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
    let best = -1, near = 1; board.holes.forEach((q, i) => { const d = Math.hypot((x - q.x) / (q.s * 0.8), (y - (q.y - q.s * 0.4)) / (q.s * 0.85)); if (d < near) { near = d; best = i; } });
    if (best >= 0) { fingers.set(e.pointerId, best); press(best, 0); }
  });
  const letGo = (e: PointerEvent) => { const pad = fingers.get(e.pointerId); if (pad !== undefined) { fingers.delete(e.pointerId); lift(pad); } };
  addEventListener('pointerup', letGo); addEventListener('pointercancel', letGo);

  /* ---------- go ---------- */
  const sounds = ['fx:raspberry', 'fx:burp', 'fx:oink', 'fx:frog', 'fx:snore', 'fx:chick', 'kit:kitchen', 'fx:quack', 'fx:pop', 'fx:bonk', 'fx:squeaky-toy', 'fx:boing', 'fx:zip', 'synth:marimba'];
  void host.audio.preload(['fx:coin', 'fx:kiss', 'fx:slide-down', 'fx:one-up', 'fx:twang', 'fx:ta-da', 'fx:sad-trombone', 'fx:crowd-cheer', 'fx:power-up', 'fx:cuckoo', 'fx:magic-wand', 'fx:record-scratch', 'fx:service-bell', 'fx:doorbell', 'synth:cat-piano', 'synth:music-box', 'synth:glockenspiel', ...(mode === 'toot' ? ['fx:fart-long', 'fx:laugh-track', 'fx:wrong-buzzer', 'fx:hit', 'fx:right-ding'] : [])]);
  await host.audio.preload([...sounds, ...instrumentsOf(tune), ...(mode === 'toot' ? Object.values(NOISES).map((n) => n.id) : [])]);
  paintScenery();
  if (mode === 'story') { startRound(0, stagePlan(level, host.difficulty, host.rng)); }
  if (mode === 'endless') { tune = tuneFor(NIGHT_TUNES[0], stage.bpm); }
  if (mode === 'toot') { duel = new Duel(makePhrases(host.difficulty, host.rng), { spb: 60 / stage.bpm, difficulty: host.difficulty }); }
  host.setAxes([]);
  host.music.play(tune.song, { loop: true, countIn: mode === 'party' ? 0 : 4 });
  if (mode === 'endless') { plan = { beats: NIGHT_LAPS * NIGHT_BARS * 4, spawns: [], waves: [], says: [{ at: 0, text: 'Stay awake until sunrise' }, { at: 14, text: '' }] }; }
  if (mode === 'party') { host.banner('Pass the Pad', 'Two to four players', 2.5); host.prompt('How many players? Hit pad 2, 3 or 4', { pads: [1, 2, 3] }); }
  else { const m = host.meta.levels.find((l) => l.id === level); host.banner(m?.name ?? '', m?.blurb, 2.2); }
  // The cast looks out of the burrows while the count runs.
  const seats = [5, 10, 4, 11, 7, 8, 13];
  if (mode !== 'toot') stage.kinds.forEach((k, i) => { const a = makeActor(8000 + i, k, seats[i]); extras.push(a); host.after(0.05 + i * 0.09, () => { a.to = 1; a.upV = 6; }); host.after(1.45 + i * 0.05, () => { a.to = 0; }); });
  showPads(); showBell(); showHud(); mixer();
  host.music.onBeat((b) => {
    if (b === lastBeat) return;
    lastBeat = b; mixer(); showHud();
    for (const a of extras) if (over && !host.calm) { a.squash = 0.22; if (a.kind !== 'baby') a.hop = 0.6; }
  });

  return {
    frame(dt) {
      still = dt === 0;
      if (dt > 0) {
        const beat = beatNow();
        if (!over) {
          if (mode === 'endless') moreNight(beat);
          if (mode === 'toot') runDuel();
          if (mode === 'party') runParty();
          if (plan) { voices(beat); handle(round.update(beat)); follow(beat); }
          if (!over && round.lost) end(false);
          else if (!over && plan && (mode === 'story' || mode === 'endless') && beat > plan.beats && round.idle) end(true);
        }
        freeze = Math.max(0, freeze - dt);
        const v = freeze > 0 ? dt * 0.12 : dt;
        for (const c of round.live) { if (c.state === 'leaving') { const a = actors.get(c.spawn.id); if (a) a.to = 0; } if (c.state === 'tickle') { giggle -= dt; if (giggle <= 0) { giggle = 0.13; sfx('fx:squeaky-toy', 0.32, { pan: pan(c.spawn.pad), pitch: 7 + dice() * 5 }); } } }
        for (const [id, a] of actors) {
          const c = round.live.find((x) => x.spawn.id === id); a.tickled = c?.state === 'tickle' ? 1 : 0; a.hop = damp(a.hop, 0, 9, dt);
          if ((a.mood === 'hit' || a.mood === 'cry' || (a.kind === 'pig' && a.mood === 'laugh' && !a.tickled && c?.state !== 'up')) && a.age > 0.5) a.to = 0;
          springs(a, v); if (a.to === 0 && a.up < 0.01 && a.age > 0.3) actors.delete(id);
        }
        for (const a of extras) { a.hop = damp(a.hop, 0, 7, dt); springs(a, dt); }
        if (!over) for (let i = extras.length - 1; i >= 0; i--) if (extras[i].to === 0 && extras[i].up < 0.01 && extras[i].age > 1) extras.splice(i, 1);
        for (const [pad, k] of lit) { const n = k - dt * 2.6; if (n <= 0) lit.delete(pad); else lit.set(pad, n); }
        for (const s of shouts) s.age += dt; for (let i = shouts.length - 1; i >= 0; i--) if (shouts[i].age > shouts[i].life) shouts.splice(i, 1);
        for (const m of swings) m.age += v; for (let i = swings.length - 1; i >= 0; i--) if (swings[i].age > 0.42) swings.splice(i, 1);
        for (let i = flying.length - 1; i >= 0; i--) { const f = flying[i]; f.age += dt; f.turn += f.spin * dt; if (f.age > f.life) { flying.splice(i, 1); continue; } if (f.from && f.to) { const k = ease.inOut(f.age / f.life); f.x = lerp(f.from.x, f.to.x, k); f.y = lerp(f.from.y, f.to.y, k) - Math.sin(k * Math.PI) * 70; } else { f.vy += 1500 * dt; f.x += f.vx * dt; f.y += f.vy * dt; } }
        bits.update(v); flash = Math.max(0, flash - dt * 1.6); joy = damp(joy, clamp(round.combo / 24), 3, dt); baronHurt = Math.max(0, baronHurt - dt * 2.2); baronPuff = damp(baronPuff, 0, 3.2, dt); bellSwing = Math.sin(host.time * 2) * 0.05; aim = damp(aim, 0, 0.6, dt);
        if (baronMood === 'play' && baronPuff < 0.12) baronMood = 'proud'; if (baronMood === 'shock' && baronHurt <= 0) baronMood = 'proud'; if (baronFly >= 0) { baronFly += dt; if (baronFly < 2.6 && !host.calm) bits.add({ x: board.baron.x + Math.sin(baronFly * 7) * host.size.w * 0.22, y: board.baron.y - board.baron.s * 0.3, color: '#c9f27a', size: 16, life: 0.8, vy: 40, vx: (dice() - 0.5) * 120 }); }
        if (over && round.carrots > 0 && dice() < 0.35) bits.add({ x: dice() * host.size.w, y: -10, vy: 130 + dice() * 90, vx: (dice() - 0.5) * 60, color: ['#fb7185', '#a3e635', '#ffd23f', '#4cc9f0'][dice.int(0, 3)], shape: 'square', size: 9, spin: 5, life: 5 });
      }
      draw(dt);
    },
    pad(hit: PadHit) { press(hit.pad, hit.ago); },
    padUp: lift,
    button(id, down) {
      if (id !== 'A' || !down || over || mode === 'toot' || !plan) return;
      if (round.ring(beatNow())) { sfx('fx:church-bell', 0.7); sfx('fx:sleigh-bells', 0.4); say('DINNER!', 15, { up: 1.6, color: '#ffd23f', life: 1.3 }); host.caption('Dinner bell: they stay up longer'); showBell(); } else { sfx('fx:triangle', 0.3); }
    },
    resize() { look = LOOKS[level]; paintScenery(); },
    destroy() { removeEventListener('pointerup', letGo); removeEventListener('pointercancel', letGo); },
    peek: () => ({
      level, mode, over, hits, beat: beatNow(), carrots: round.carrots, score: round.score + (duel?.score ?? 0), combo: round.combo, caught: round.caught, escaped: round.escaped, wakes: round.wakes, bell: round.bell >= BELL,
      critters: round.live.filter((c) => c.state !== 'caught' && c.state !== 'gone').map((c) => ({ id: c.spawn.id, kind: c.spawn.kind, pad: c.spawn.pad, state: c.state, at: c.spawn.at, until: c.until, knocks: c.knocks })),
      duel: duel && { act, mode: duel.mode, index: duel.index, want: duel.want, flubs: duel.flubs, due: duel.mode === 'answer' ? duel.start + duel.phrase.beats + (duel.phrase.notes[duel.position]?.at ?? 0) : null, song: host.music.beat },
      party: mode === 'party' ? { state: partyMode, players: party?.players ?? 0, player: party?.player ?? 0, scores: party?.scores ?? [] } : null,
    }),
  };
};
export default createGame;
