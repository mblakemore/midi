/**
 * Rules of the crypt. Pure: time comes in as beats of the music, nothing here draws or sounds.
 * A fight goes round: the enemy plays a rhythm (call), you play it back (echo), then two bars are yours (turn).
 */
import type { Rng } from '../../../music/rng';
import type { Difficulty, Stars } from '../../types';
import { SPELLS, type SpellId } from './tunes';

export type LevelId = 'gate' | 'bones' | 'chapel' | 'throne' | 'endless';
export type EnemyKind = 'slime' | 'bat' | 'skeleton' | 'imp' | 'ghost' | 'mimic' | 'gargoyle' | 'blades' | 'doorkeeper' | 'rattlebones' | 'choir' | 'king';
export type RelicId = 'steady' | 'vampire' | 'twin' | 'second' | 'skull' | 'moth' | 'shell' | 'boots';
export type ItemId = 'potion' | 'bomb' | 'glass' | 'candle';
export type Phase = 'walk' | 'demo' | 'learn' | 'attack' | 'turn' | 'shop' | 'chest' | 'dead' | 'clear';
export type Judge = 'perfect' | 'good' | 'miss';

/** Drum pads: 0 boom, 1 crack, 2 tick, 3 clang. Melody pads: 4..11. Items: 12..15. */
export const DRUMS = ['Boom', 'Crack', 'Tick', 'Clang'] as const;
const DRUM_MARK = 'BCtk';
export interface Rune { id: number; at: number; pad: number; /** Which part of the fight it belongs to. */ use: 'echo' | 'strike' | 'spell'; judged: Judge | null; when: number; seg: number }
/** A sound the enemy or a demonstration makes at a beat. pad says which voice. */
export interface Cue { at: number; pad: number; use: 'call' | 'demo'; d: number }
export interface Segment { call: number; echo: number; len: number }
export interface Attack { from: number; to: number; segs: Segment[]; cues: Cue[]; text: string }
export interface Enemy { kind: EnemyKind; hp: number; max: number; boss: boolean; stage: number; frozen: number; /** Frost works again after the next attack. */ thawing: boolean; bright: boolean; dead: boolean; round: number; wasDark: boolean }
export interface Offer { what: 'item' | 'relic' | 'heart'; id: string; price: number; sold: boolean }
export type Room = { type: 'fight'; enemy: EnemyKind; tier: number } | { type: 'learn'; spell: SpellId; demo: boolean } | { type: 'chest'; relics: RelicId[] } | { type: 'shop'; offers: Offer[] };

export const RELICS: Record<RelicId, { name: string; does: string; emoji: string }> = {
  steady: { name: 'Steady Heart', does: 'More time for every hit', emoji: '💗' },
  vampire: { name: 'Vampire Stick', does: 'Every 3rd perfect echo heals', emoji: '🦇' },
  twin: { name: 'Twin Bell', does: 'Perfect strikes ring twice', emoji: '🔔' },
  second: { name: 'Second Chance', does: 'First miss of an echo is forgiven', emoji: '🪶' },
  skull: { name: 'Golden Skull', does: 'Twice the gems', emoji: '💀' },
  moth: { name: 'Tame Moth', does: 'The lantern never dims', emoji: '🦋' },
  shell: { name: 'Singing Shell', does: 'Spells are a third stronger', emoji: '🐚' },
  boots: { name: 'Thunder Boots', does: 'Strikes on beat one hit triple', emoji: '🥾' },
};
export const ITEMS: Record<ItemId, { name: string; does: string; emoji: string; price: number }> = {
  potion: { name: 'Potion', does: 'Two hearts', emoji: '🧪', price: 5 },
  bomb: { name: 'Bomb', does: 'Big bang', emoji: '💣', price: 6 },
  glass: { name: 'Hourglass', does: 'Skip an attack', emoji: '⏳', price: 7 },
  candle: { name: 'Candle', does: 'Full light', emoji: '🕯️', price: 3 },
};
export const ITEM_ORDER: ItemId[] = ['potion', 'bomb', 'glass', 'candle'];

interface Foe { hp: number; gems: number; /** One bar each. Letters are drums, digits are notes of the row of eight. */ easy: string[]; hard: string[] }
const FOES: Record<EnemyKind, Foe> = {
  slime: { hp: 8, gems: 3, easy: ['B...B...B.......', 'B.......B...B...', 'B...B...B...B...'], hard: ['B...B.B.B...B...', 'B.B.B...B...B...'] },
  bat: { hp: 9, gems: 3, easy: ['t...t...t.t.t...', 't.t.t...t...t...', 't...t.t.t.......'], hard: ['..t.t...t.t.t...', 't.t...t.t.t.....'] },
  skeleton: { hp: 13, gems: 4, easy: ['B...C...B...C...', 'B...C...B.B.C...', 'B.B.C...B...C...'], hard: ['B.B.C.....B.C...', 'B..BC...B..BC...'] },
  imp: { hp: 12, gems: 4, easy: ['C..C..C...C.....', 't...C..C..C.....', 'C...t.t.C.......'], hard: ['..C...C...C.C...', 'C..C..C..C..C...'] },
  ghost: { hp: 13, gems: 4, easy: ['0...2...4.......', '4...3...2...0...', '2...1...2...0...'], hard: ['0...4...2...0...', '4.5.4...2...0...'] },
  mimic: { hp: 15, gems: 9, easy: ['B...C.C.B.......', 'C...C...B.B.C...'], hard: ['B..C..B...C.C...', '..C...C.B...C...'] },
  gargoyle: { hp: 18, gems: 5, easy: ['B...k...B.B.k...', 'B...B...k.......', 'k...B.B.k...B...'], hard: ['B..B..k...B.k...', 'B.B.k.B...B.k...'] },
  blades: { hp: 2, gems: 4, easy: ['k...k...k...k...', 'k...k.k.k...k...', 'k.k.k...k.......'], hard: ['..k...k...k.k...', 'k..k..k.k...k...'] },
  doorkeeper: { hp: 30, gems: 8, easy: ['B...B...C.......', 'B...B...C...C...', 'B...C...B...C...'], hard: ['B...B.B.C...C...'] },
  rattlebones: { hp: 88, gems: 15, easy: ['B...C...B.B.C...', 'B.B.C...t.t.C...', 't.t.t...B...C...'], hard: ['B..BC...t.t.C...', 'C.C.B...C.C.B...'] },
  choir: { hp: 92, gems: 15, easy: ['2...1...2...0...', '1...0.......0...', '4...2...3...1...'], hard: ['4.3.2...3.2.1...', '0...4...2...0...'] },
  king: { hp: 135, gems: 0, easy: ['B...B...C...C...', '4...2...0...4...', 'B...4...B...2...'], hard: ['B.B.C...4...2...', '4.3.2...B.B.C...'] },
};
/** Eight-beat solos, answered in one go. */
const SOLOS: Partial<Record<EnemyKind, string[]>> = {
  rattlebones: ['B...C...B...C...B...C...B.B.C...', 't.t.B...t.t.C...B...B...C.......'],
  choir: ['2...1...2...0...1.......0...0...'],
  king: ['4.3.4.......3.2.1.0.0...........'],
};
/** Two beats each: he plays, you play, he plays, you play. */
const TRADES: Partial<Record<EnemyKind, string[]>> = {
  rattlebones: ['B...C...', 'B.B.C...', 't.t.C...', 'C...B.B.'],
  choir: ['4...2...', '2...0...', '0.2.4...'],
  king: ['B...4...', 'B.B.C...', '4.2.0...', 'C...0...'],
};
/** What you strike: a real drum beat, richer from floor to floor. One bar each, used in turn. */
const GROOVES: Record<LevelId, string[]> = {
  gate: ['B...C...B...C...'],
  bones: ['B...C...B...C...', 'B...C...B.B.C...'],
  chapel: ['B...C...B.B.C...', 'B.B.C...B...C...'],
  throne: ['B.t.C.t.B.B.C...', 'B...C.t.B...C.C.'],
  endless: ['B...C...B.B.C...', 'B...C.t.B...C...'],
};

export interface Rules { hearts: number; perfect: number; good: number; note: number; anyDrum: boolean; needed: number; /** How well Dies Irae must be played for the ward to hold. */ ward: number; dim: number; hp: number; immortal: boolean }
export const RULES: Record<Difficulty, Rules> = {
  chill: { hearts: 6, perfect: 0.07, good: 0.19, note: 0.22, anyDrum: true, needed: 0.4, ward: 0.45, dim: 0.05, hp: 0.8, immortal: true },
  normal: { hearts: 5, perfect: 0.05, good: 0.12, note: 0.14, anyDrum: false, needed: 0.5, ward: 0.6, dim: 0.1, hp: 1, immortal: false },
  expert: { hearts: 4, perfect: 0.04, good: 0.09, note: 0.11, anyDrum: false, needed: 0.7, ward: 0.45, dim: 0.16, hp: 1.3, immortal: false },
};
/** Fine tuning of single floors on normal: health of whoever lives there, and how much of an echo must be right to block. */
export const FLOOR: Partial<Record<LevelId, { hp: number; needed: number }>> = { bones: { hp: 0.8, needed: 0.5 }, chapel: { hp: 1, needed: 0.6 } };
const KNOWN: Record<LevelId, SpellId[]> = { gate: [], bones: ['light'], chapel: ['light', 'heal', 'troll'], throne: ['light', 'heal', 'troll', 'frost', 'ward'], endless: ['light'] };
export const DARK = 0.35, MAX_ITEMS = 3;

const shuffle = <T,>(rng: Rng, list: readonly T[]): T[] => { const a = [...list]; for (let i = a.length - 1; i > 0; i--) { const j = rng.int(0, i); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const relics = (rng: Rng): RelicId[] => shuffle(rng, Object.keys(RELICS) as RelicId[]);
const shop = (rng: Rng, relic: RelicId): Room => {
  const items = shuffle(rng, ITEM_ORDER.filter((i) => i !== 'potion')).slice(0, 1);
  return { type: 'shop', offers: [{ what: 'item', id: 'potion', price: ITEMS.potion.price, sold: false }, { what: 'item', id: items[0], price: ITEMS[items[0]].price, sold: false }, { what: 'relic', id: relic, price: 12, sold: false }, { what: 'heart', id: 'heart', price: 9, sold: false }] };
};
/** The rooms of a floor. Every seed has the same shape, so every seed is fair; who lives there and what lies there differs. */
export function planRooms(level: LevelId, rng: Rng, depth = 0): Room[] {
  const fight = (enemy: EnemyKind, tier: number): Room => ({ type: 'fight', enemy, tier }), r = relics(rng);
  const chest = (from: number): Room => (rng.chance(0.22) ? fight('mimic', 1) : { type: 'chest', relics: r.slice(from, from + 3) });
  if (level === 'gate') return [{ type: 'learn', spell: 'light', demo: false }, fight('slime', 0), fight('bat', 0), fight('doorkeeper', 0)];
  if (level === 'bones') {
    const [a, b, c] = shuffle<EnemyKind>(rng, ['skeleton', 'bat', 'imp']);
    return [fight('slime', 0), { type: 'learn', spell: 'heal', demo: true }, fight(a, 0), chest(0), fight(b, 1), { type: 'learn', spell: 'troll', demo: true }, fight(c, 1), shop(rng, r[4]), fight('rattlebones', 1)];
  }
  if (level === 'chapel') {
    const [a, b] = shuffle<EnemyKind>(rng, ['skeleton', 'imp', 'gargoyle']);
    return [{ type: 'chest', relics: r.slice(0, 3) }, fight('ghost', 0), { type: 'learn', spell: 'frost', demo: true }, fight(a, 1), fight('blades', 0), { type: 'learn', spell: 'ward', demo: true }, fight(rng.pick(['ghost', b]), 1), shop(rng, r[4]), fight('choir', 1)];
  }
  if (level === 'throne') {
    const [a, b] = shuffle<EnemyKind>(rng, ['gargoyle', 'imp', 'skeleton', 'mimic']);
    return [{ type: 'chest', relics: r.slice(0, 3) }, fight(a, 1), fight('blades', 1), fight('ghost', 1), { type: 'learn', spell: 'storm', demo: true }, fight(b, 1), shop(rng, r[4]), fight('king', 1)];
  }
  // Six stairs at a time, each stretch ends with a boss.
  const pool = shuffle<EnemyKind>(rng, ['slime', 'bat', 'skeleton', 'imp', 'ghost', 'gargoyle', 'mimic']), tier = depth ? 1 : 0;
  const learn = (['heal', 'troll', 'frost', 'ward', 'storm'] as SpellId[])[depth];
  return [fight(pool[0], tier), learn ? { type: 'learn', spell: learn, demo: true } : fight('blades', 1), fight(pool[1], tier), depth % 2 ? shop(rng, r[4]) : chest(0), fight(pool[2], 1), fight((['doorkeeper', 'rattlebones', 'choir', 'king'] as EnemyKind[])[depth % 4], 1)];
}

/** What happened, for sound and pictures. */
export type Event =
  | { type: 'hit'; rune: Rune; error: number; judge: Judge; damage: number }
  | { type: 'miss'; rune: Rune }
  | { type: 'stray'; pad: number }
  | { type: 'room'; room: Room; index: number }
  | { type: 'attack' } | { type: 'turn' }
  | { type: 'echo'; result: 'perfect' | 'block' | 'hurt' | 'ward'; right: number; total: number }
  | { type: 'spell'; id: SpellId; power: number; /** A ward played too roughly does not hold. */ held: boolean }
  | { type: 'damage'; amount: number; why: 'strike' | 'counter' | 'spell' | 'bomb' }
  | { type: 'learnt'; id: SpellId } | { type: 'step'; index: number; pad: number } | { type: 'wrong'; pad: number }
  | { type: 'stage'; stage: number } | { type: 'die'; kind: EnemyKind; boss: boolean; gems: number }
  | { type: 'item'; id: ItemId } | { type: 'bought'; offer: Offer } | { type: 'relic'; id: RelicId } | { type: 'poor' }
  | { type: 'heal'; amount: number } | { type: 'frozen' } | { type: 'over' } | { type: 'clear' };

const BAR = 4, STEP = 0.25;
const nextBar = (beat: number) => Math.ceil(beat / BAR - 1e-6) * BAR;

export class Crypt {
  readonly rules: Rules; private floor: { hp: number; needed: number };
  rooms: Room[]; room = -1;
  phase: Phase = 'walk'; from: number; to: number;
  hearts: number; maxHearts: number;
  light: number; gems = 0;
  items: Record<ItemId, number> = { potion: 0, bomb: 0, glass: 0, candle: 0 };
  relics: RelicId[] = [];
  spells: SpellId[]; spell: SpellId;
  /** The spell of this turn is fixed when its first note is due. */
  enemy: Enemy | null = null;
  attack: Attack | null = null;
  runes: Rune[] = [];
  step = 0; // notes learnt in the lesson
  combo = 0; bestCombo = 0; score = 0; shield = 0; lost = 0;
  perfects = 0; goods = 0; misses = 0; strays = 0; perfectEchoes = 0; echoRow = 0; echoes = 0; casts = 0; kills = 0; cleared = 0;
  twoHands = false; darkWin = false;
  private spellRunes: { id: SpellId; from: number; done: boolean } | null = null;
  private segsDone = 0; private forgiven = false; private fumble = false; private segStrays = 0; private lastText = '';
  private ids = 0; private out: Event[] = []; private ending = false; private depth = 0;

  constructor(readonly level: LevelId, difficulty: Difficulty, private rng: Rng, start = 0) {
    this.rules = RULES[difficulty]; this.floor = (difficulty === 'normal' && FLOOR[level]) || { hp: 1, needed: this.rules.needed };
    this.rooms = planRooms(level, rng);
    this.hearts = this.maxHearts = this.rules.hearts;
    this.light = level === 'gate' ? 0.06 : 1;
    this.spells = [...KNOWN[level]]; this.spell = this.spells[0] ?? 'light';
    if (level !== 'gate') this.items.potion = 1;
    this.from = start; this.to = start + BAR;
    this.enter();
  }
  take(): Event[] { const e = this.out; this.out = []; return e; }
  get here(): Room { return this.rooms[this.room]; }
  get dark(): boolean { return this.light < DARK; }
  get over(): boolean { return this.phase === 'dead' || this.phase === 'clear'; }
  get accuracy(): number { const n = this.perfects + this.goods + this.misses; return n ? (this.perfects + this.goods * 0.7) / n : 0; }
  get stars(): Stars { return this.accuracy >= 0.88 && this.lost <= 2 ? 3 : this.accuracy >= 0.7 && this.lost <= 5 ? 2 : 1; }
  has(r: RelicId): boolean { return this.relics.includes(r); }
  private say(e: Event): void { this.out.push(e); }

  /* ---------- rooms ---------- */
  private enter(): void {
    this.room++;
    if (this.room >= this.rooms.length) { this.rooms.push(...planRooms('endless', this.rng, ++this.depth)); }
    const room = this.here;
    this.attack = null; this.runes = []; this.spellRunes = null;
    this.enemy = room.type === 'fight' ? this.makeEnemy(room.enemy) : null;
    this.say({ type: 'room', room, index: this.room });
  }
  private makeEnemy(kind: EnemyKind): Enemy {
    const boss = ['doorkeeper', 'rattlebones', 'choir', 'king'].includes(kind), deep = 1 + this.depth * 0.12;
    const hp = kind === 'blades' ? FOES.blades.hp : Math.round(FOES[kind].hp * this.rules.hp * this.floor.hp * deep * (boss && this.level === 'endless' ? 0.7 : 1));
    return { kind, hp, max: hp, boss, stage: 0, frozen: 0, thawing: false, bright: false, dead: false, round: 0, wasDark: true };
  }
  private go(phase: Phase, length: number): void { this.from = this.to; this.to = this.from + length; this.phase = phase; }
  private leave(beat: number): void { this.to = Math.max(this.from + 1, nextBar(beat + 0.6)); this.ending = true; }

  /** Call often with the beat the player hears and the length of a beat in seconds. */
  tick(beat: number, spb: number): void {
    if (this.over) return;
    // The next attack is known a little early, so that its first sound can be on time.
    if (!this.attack && this.enemy && !this.enemy.dead && !this.enemy.frozen && (this.phase === 'walk' || this.phase === 'turn') && beat > this.to - 0.7) this.plan(this.to);
    for (const r of this.runes) if (!r.judged && (beat - r.at) * spb > (r.use === 'spell' ? this.rules.note : this.window('good')) + 0.02) this.missed(r);
    this.settle(beat);
    for (let guard = 0; guard < 8 && beat >= this.to && !this.over; guard++) this.next();
  }
  private next(): void {
    const { phase, enemy } = this;
    if (phase === 'walk') {
      const room = this.here;
      if (room.type === 'learn') { this.step = 0; if (room.demo) this.go('demo', SPELLS[room.spell].beats); else { this.go('learn', Infinity); } }
      else if (room.type === 'shop') this.go('shop', Infinity);
      else if (room.type === 'chest') this.go('chest', Infinity);
      else this.startAttack();
    } else if (phase === 'demo') this.go('learn', Infinity);
    else if (this.ending || enemy?.dead) {
      this.ending = false; this.cleared++;
      if (enemy?.boss && this.level !== 'endless') { this.phase = 'clear'; this.runes = []; this.score += this.hearts * 300 + this.gems * 20; this.say({ type: 'clear' }); return; }
      if (this.level === 'endless' && this.rules.immortal && this.cleared >= 12) { this.phase = 'clear'; this.say({ type: 'clear' }); return; }
      this.go('walk', BAR); this.enter();
    } else if (phase === 'attack') {
      this.runes.forEach((r) => { if (!r.judged) this.missed(r); });
      this.settle(this.to + 9);
      if (this.over) return;
      if (enemy?.kind === 'blades') { enemy.hp--; if (enemy.hp <= 0) { this.killed(); this.go('walk', 0); this.next(); } else this.startAttack(); return; }
      if (enemy?.dead) { this.next(); return; }
      this.startTurn();
    } else if (phase === 'turn') {
      // The echo of the next attack is already among the runes: leave it alone.
      this.runes.forEach((r) => { if (!r.judged && r.use !== 'echo') this.missed(r); });
      this.settle(this.to + 9);
      if (enemy?.dead) { this.next(); return; }
      if (enemy?.frozen) { enemy.frozen--; this.say({ type: 'frozen' }); this.startTurn(); } else this.startAttack();
    }
  }

  /* ---------- attacks ---------- */
  private plan(from: number): void {
    const e = this.enemy as Enemy, foe = FOES[e.kind], room = this.here, tier = room.type === 'fight' ? room.tier : 0;
    const pick = (list: string[]) => { const fresh = list.filter((t) => t !== this.lastText), text = this.rng.pick(fresh.length ? fresh : list); this.lastText = text; return text; };
    const segs: Segment[] = [], cues: Cue[] = [], runes: Rune[] = [];
    const add = (text: string, call: number, seg: number) => {
      const len = text.length * STEP;
      segs.push({ call: from + call, echo: from + call + len, len });
      [...text].forEach((c, i) => {
        if (c === '.') return;
        const drum = DRUM_MARK.indexOf(c), pad = drum >= 0 ? drum : 4 + Number(c), at = from + call + i * STEP;
        cues.push({ at, pad, use: 'call', d: 0.4 });
        runes.push({ id: ++this.ids, at: at + len, pad, use: 'echo', judged: null, when: 0, seg });
      });
    };
    let text = '';
    if (e.stage === 2 && TRADES[e.kind]) { text = 'trade'; const a = pick(TRADES[e.kind]!), b = pick(TRADES[e.kind]!); add(a, 0, 0); add(b, 4, 1); }
    else if (e.stage === 1 && SOLOS[e.kind] && e.round % 2 === 1) { text = pick(SOLOS[e.kind]!); add(text, 0, 0); }
    else {
      const hard = this.rules.needed > 0.6 ? 0.6 : this.rules.needed < 0.5 ? 0 : tier ? 0.4 : 0;
      text = pick(e.round > 0 && this.rng.chance(hard) ? foe.hard : foe.easy); add(text, 0, 0);
    }
    const last = segs[segs.length - 1];
    this.attack = { from, to: last.echo + last.len, segs, cues, text };
    // Runes join the current ones: the first may be hit a hair before the bar line.
    this.runes.push(...runes);
  }
  private startAttack(): void {
    const e = this.enemy as Enemy;
    this.runes = this.runes.filter((r) => r.use === 'echo' && !r.judged); this.spellRunes = null;
    if (!this.attack) this.plan(this.to);
    this.go('attack', this.attack!.to - this.attack!.from);
    e.round++; e.thawing = false; this.segsDone = 0; this.forgiven = false; this.segStrays = 0;
    if (!this.has('moth')) this.light = Math.max(this.rules.immortal ? DARK + 0.05 : 0.08, this.light - (this.level === 'gate' ? 0.04 : this.rules.dim));
    if (!this.dark) e.wasDark = false;
    this.say({ type: 'attack' });
  }
  /** Judge each part of an attack as soon as its notes are over. */
  private settle(beat: number): void {
    const { attack } = this;
    if (this.phase === 'attack' && attack) while (this.segsDone < attack.segs.length) {
      const i = this.segsDone, mine = this.runes.filter((r) => r.use === 'echo' && r.seg === i);
      if (beat < attack.segs[i].echo || mine.some((r) => !r.judged)) break;
      this.segsDone++;
      let right = mine.filter((r) => r.judged !== 'miss').length - Math.floor(this.segStrays / 2);
      const clean = right === mine.length && !this.segStrays;
      this.segStrays = 0;
      if (right < mine.length && this.has('second') && !this.forgiven) { this.forgiven = true; right++; }
      this.echoed(right, mine.length, clean);
      if (this.over) return;
    }
    const s = this.spellRunes;
    if (s && !s.done) {
      const mine = this.runes.filter((r) => r.use === 'spell');
      if (mine.length && mine.every((r) => r.judged)) { s.done = true; this.cast(s.id, mine); }
    }
  }
  private echoed(right: number, total: number, clean: boolean): void {
    const e = this.enemy as Enemy;
    this.echoes++;
    if (clean) {
      this.perfectEchoes++; this.echoRow++; this.score += 250; this.gems++;
      this.say({ type: 'echo', result: 'perfect', right, total });
      if (this.has('vampire') && this.perfectEchoes % 3 === 0) this.heal(1);
      if (e.kind !== 'blades') this.harm(3, 'counter');
      return;
    }
    this.echoRow = 0;
    if (right / total >= this.floor.needed) { this.say({ type: 'echo', result: 'block', right, total }); return; }
    if (this.shield > 0) { this.shield--; this.say({ type: 'echo', result: 'ward', right, total }); return; }
    this.lost++; this.combo = 0;
    this.hearts = Math.max(this.rules.immortal ? 1 : 0, this.hearts - 1);
    this.say({ type: 'echo', result: 'hurt', right, total });
    if (this.hearts <= 0) { this.phase = 'dead'; this.runes = []; this.say({ type: 'over' }); }
  }

  /* ---------- your turn ---------- */
  private startTurn(): void {
    this.attack = null;
    this.go('turn', 8);
    this.runes = []; this.fumble = false;
    const groove = GROOVES[this.level];
    for (let bar = 0; bar < 2; bar++) [...groove[bar % groove.length]].forEach((c, i) => {
      if (c !== '.') this.runes.push({ id: ++this.ids, at: this.from + bar * BAR + i * STEP, pad: DRUM_MARK.indexOf(c), use: 'strike', judged: null, when: 0, seg: bar });
    });
    this.setSpell();
    this.say({ type: 'turn' });
  }
  private setSpell(): void {
    this.runes = this.runes.filter((r) => r.use !== 'spell');
    this.spellRunes = null;
    if (!this.spells.length) return;
    this.spellRunes = { id: this.spell, from: this.from, done: false };
    for (const n of SPELLS[this.spell].notes) this.runes.push({ id: ++this.ids, at: this.from + n.at, pad: 4 + n.deg, use: 'spell', judged: null, when: 0, seg: 0 });
    this.runes.sort((a, b) => a.at - b.at);
  }
  /** Turn the page of the spell book. During your turn only before its tune has begun. */
  turnPage(by: number, beat: number): boolean {
    if (this.spells.length < 2 || this.phase === 'learn' || this.phase === 'demo') return false;
    if (this.phase === 'turn' && beat > this.from + 0.4) return false;
    this.spell = this.spells[(this.spells.indexOf(this.spell) + by + this.spells.length) % this.spells.length];
    if (this.phase === 'turn') this.setSpell();
    return true;
  }
  private cast(id: SpellId, runes: Rune[]): void {
    const e = this.enemy, notes = runes.length, right = runes.reduce((n, r) => n + (r.judged === 'perfect' ? 1 : r.judged === 'good' ? 0.9 : 0), 0);
    if (!runes.some((r) => r.judged !== 'miss')) return; // not played at all: no spell, no blame
    let power = right / notes;
    if (this.runes.filter((r) => r.use === 'strike').every((r) => r.judged && r.judged !== 'miss') && runes.every((r) => r.judged !== 'miss')) this.twoHands = true;
    const held = id !== 'ward' || power >= this.rules.ward;
    this.say({ type: 'spell', id, power, held });
    if (power < 0.45) return;
    this.casts++; this.score += Math.round(power * 600);
    if (this.has('shell')) power *= 1.33;
    if (id === 'light') { this.light = 1; if (e) e.bright = true; this.harm(4 * power, 'spell'); }
    else if (id === 'heal') { this.heal(power >= 0.85 ? 2 : 1); this.harm(5 * power, 'spell'); }
    else if (id === 'troll') this.harm(13 * power, 'spell');
    else if (id === 'frost') { if (e) { if (!e.thawing) { e.frozen = 1; e.thawing = true; this.dropPlan(); } this.harm(6 * power, 'spell'); } }
    else if (id === 'ward') { if (held) this.shield = Math.min(3, this.shield + (power >= 0.85 ? 2 : 1)); this.harm(7 * power, 'spell'); }
    else this.harm(17 * power, 'spell');
  }
  private dropPlan(): void { if (this.phase !== 'attack') { this.attack = null; this.runes = this.runes.filter((r) => r.use !== 'echo'); } }
  private heal(n: number): void { const before = this.hearts; this.hearts = Math.min(this.maxHearts, this.hearts + n); this.say({ type: 'heal', amount: this.hearts - before }); }
  private harm(amount: number, why: 'strike' | 'counter' | 'spell' | 'bomb'): void {
    const e = this.enemy;
    if (!e || e.dead || e.kind === 'blades') return;
    e.hp = Math.max(0, e.hp - amount);
    this.say({ type: 'damage', amount, why });
    if (e.hp <= 0.01) { this.killed(); return; }
    const stage = e.boss && e.kind !== 'doorkeeper' ? (e.hp / e.max > 0.66 ? 0 : e.hp / e.max > 0.33 ? 1 : 2) : 0;
    if (stage > e.stage) { e.stage = stage; this.say({ type: 'stage', stage }); }
  }
  private killed(): void {
    const e = this.enemy as Enemy, gems = FOES[e.kind].gems * (this.has('skull') ? 2 : 1);
    e.dead = true; e.hp = 0; this.kills++; this.gems += gems; this.score += e.max * 20;
    if (e.wasDark && e.kind !== 'blades') this.darkWin = true;
    this.say({ type: 'die', kind: e.kind, boss: e.boss, gems });
    this.attack = null; this.runes = this.runes.filter((r) => r.judged);
    this.spellRunes = null;
  }

  /* ---------- the player ---------- */
  private window(j: 'perfect' | 'good'): number { return this.rules[j] * (this.has('steady') ? 1.35 : 1); }
  private missed(r: Rune): void {
    r.judged = 'miss'; r.when = r.at;
    // A spell nobody started is not a mistake.
    if (r.use === 'spell' && !this.runes.some((x) => x.use === 'spell' && x.judged && x.judged !== 'miss')) return;
    if (r.use === 'strike' && this.runes.some((x) => x.use === 'spell' && x.judged && x.judged !== 'miss')) return; // hands full of melody
    this.misses++; if (r.use !== 'spell') this.combo = 0;
    this.say({ type: 'miss', rune: r });
  }
  /** beat: when the pad was hit, as heard. */
  hit(pad: number, beat: number, spb: number): void {
    if (this.over) return;
    if (pad >= 12) { this.use(ITEM_ORDER[pad - 12], beat); return; }
    if (this.phase === 'learn') { this.lesson(pad, beat); return; }
    if (this.phase === 'shop') { this.buy(pad, beat); return; }
    if (this.phase === 'chest') { this.open(pad, beat); return; }
    const drum = pad < 4;
    let best: Rune | null = null, off = Infinity;
    for (const r of this.runes) {
      if (r.judged || (drum ? r.pad > 3 || (!this.rules.anyDrum && this.level !== 'gate' && r.pad !== pad) || (this.level === 'gate' && !this.rules.anyDrum && this.enemy?.boss && r.pad !== pad) : r.pad !== pad)) continue;
      const d = Math.abs(beat - r.at) * spb;
      if (d < off && d <= (r.use === 'spell' ? this.rules.note : this.window('good'))) { best = r; off = d; }
    }
    if (!best) { this.stray(pad, beat); return; }
    const judge: Judge = off <= this.window('perfect') ? 'perfect' : 'good';
    best.judged = judge; best.when = beat;
    if (judge === 'perfect') this.perfects++; else this.goods++;
    this.combo++; this.bestCombo = Math.max(this.bestCombo, this.combo);
    this.score += Math.round((judge === 'perfect' ? 100 : 60) * (1 + Math.min(this.combo, 40) / 20));
    let damage = 0;
    if (best.use === 'strike') {
      if (this.fumble) this.fumble = false;
      else {
        damage = (judge === 'perfect' ? 1.4 : 1) + (this.combo >= 12 ? 0.4 : 0) + (this.enemy?.bright ? 0.5 : 0);
        if (this.has('twin') && judge === 'perfect') damage *= 1.4;
        if (this.has('boots') && Math.abs(best.at / BAR - Math.round(best.at / BAR)) < 0.01) damage *= 3;
      }
    }
    this.say({ type: 'hit', rune: best, error: (beat - best.at) * spb, judge, damage });
    if (damage) this.harm(damage, 'strike');
    this.settle(beat);
  }
  private stray(pad: number, beat: number): void {
    const echoing = this.phase === 'attack' && !!this.attack?.segs.some((s) => beat > s.echo - 0.2 && beat < s.echo + s.len);
    if (pad > 3 && !(echoing && this.runes.some((r) => r.use === 'echo' && r.pad > 3))) { this.say({ type: 'stray', pad }); return; }
    if (echoing) this.segStrays++;
    if (this.phase === 'turn') this.fumble = true;
    if (echoing || this.phase === 'turn') { this.strays++; this.combo = 0; }
    this.say({ type: 'stray', pad });
  }
  /** The lesson waits for the right note. */
  private lesson(pad: number, beat: number): void {
    const room = this.here;
    if (room.type !== 'learn' || this.ending || pad < 4) return;
    const { notes } = SPELLS[room.spell];
    if (pad - 4 !== notes[this.step]?.deg) { this.say({ type: 'wrong', pad }); return; }
    this.step++; this.score += 50;
    this.say({ type: 'step', index: this.step - 1, pad });
    if (room.spell === 'light') this.light = Math.max(this.light, 0.06 + 0.94 * (this.step / notes.length));
    if (this.step < notes.length) return;
    if (!this.spells.includes(room.spell)) this.spells.push(room.spell);
    this.spell = room.spell;
    this.say({ type: 'learnt', id: room.spell });
    this.leave(beat);
  }
  private use(id: ItemId, beat: number): void {
    if (!this.items[id]) return;
    if (id === 'potion') { if (this.hearts >= this.maxHearts) return; this.heal(2); }
    else if (id === 'candle') { if (this.light > 0.9) return; this.light = 1; }
    else {
      if (!this.enemy || this.enemy.dead || this.enemy.kind === 'blades' || this.phase === 'walk') return;
      if (id === 'bomb') this.harm(12, 'bomb');
      else { if (this.phase === 'attack' && beat > this.attack!.segs[0].echo) return; this.enemy.frozen = this.phase === 'attack' ? 0 : 1; if (this.phase === 'attack') { this.runes = []; this.segsDone = this.attack!.segs.length; this.attack!.cues = []; this.to = Math.min(this.to, nextBar(beat + 0.3)); } else this.dropPlan(); }
    }
    this.items[id]--; this.say({ type: 'item', id });
  }
  private buy(pad: number, beat: number): void {
    const room = this.here;
    if (room.type !== 'shop' || this.ending) return;
    if (pad === 0) { this.leave(beat); return; }
    const offer = room.offers[pad - 4];
    if (!offer || offer.sold) return;
    if (offer.price > this.gems || (offer.what === 'item' && this.items[offer.id as ItemId] >= MAX_ITEMS)) { this.say({ type: 'poor' }); return; }
    this.gems -= offer.price; offer.sold = true;
    if (offer.what === 'item') this.items[offer.id as ItemId]++;
    else if (offer.what === 'heart') { this.maxHearts++; this.hearts++; }
    else this.relics.push(offer.id as RelicId);
    this.say({ type: 'bought', offer });
  }
  private open(pad: number, beat: number): void {
    const room = this.here;
    if (room.type !== 'chest' || this.ending) return;
    const id = room.relics[pad - 4];
    if (!id) return;
    if (!this.relics.includes(id)) this.relics.push(id);
    this.say({ type: 'relic', id });
    this.leave(beat);
  }
}

/** What a player who reads the screen would press next. For tests and the bot. */
export function nextInput(c: Crypt): { pad: number; at: number } | null {
  if (c.phase === 'learn' && c.here.type === 'learn') { const n = SPELLS[c.here.spell].notes[c.step]; return n ? { pad: 4 + n.deg, at: -Infinity } : null; }
  if (c.phase === 'shop') return { pad: 0, at: -Infinity };
  if (c.phase === 'chest') return { pad: 4, at: -Infinity };
  const r = c.runes.find((x) => !x.judged);
  return r ? { pad: r.pad, at: r.at } : null;
}
