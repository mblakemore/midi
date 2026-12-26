/**
 * Rules of the kitchen. Pure: time comes in as beats of the music.
 * An order takes one bar to hear, some bars to cook, and one hit on the bell to serve. Food reaches the line exactly when its station should be hit.
 */
import type { Rng } from '../../../music/rng';
import type { Difficulty, Stars } from '../../types';
import { BELL, DISHES, SIDES, type Dish, type DishId } from './dishes';

export type LevelId = 'breakfast' | 'lunch' | 'dinner' | 'critic' | 'festival' | 'rush';
export type Guest = 'trucker' | 'granny' | 'skater' | 'lovers' | 'robot' | 'cat' | 'critic' | 'drummer';
export type Judge = 'perfect' | 'good' | 'miss';
export interface Item { id: number; at: number; pad: number; order: number; judged: Judge | null; when: number; /** A hit just beside it has been forgiven. */ slip?: boolean }
export interface Order {
  id: number; dish: Dish; guest: Guest; seat: number; /** 0 left pan, 1 right pan. */ pan: 0 | 1;
  start: number; cook: number; serve: number;
  /** Where the knobs should stand, or null when it does not matter. */
  heat: number | null; salt: number | null;
  strays: number; warm: number; warmth: number;
  state: 'waiting' | 'calling' | 'cooking' | 'done'; quality: number; grade: Grade | null; pinch: number | null;
}
export type Grade = 'perfect' | 'great' | 'fine' | 'ruined';
export interface Rules {
  plates: number; perfect: number; good: number; /** You cannot lose. */ forgiving: boolean; /** Quality a guest accepts. */ pass: number; zone: number;
  /** Extra hits per dish that cost nothing, and what each one after that costs, in hits. */
  free: number; extra: number;
  /** Accepted dishes in a row that bring back a plate; 0 for never. */
  comeback: number;
  /** Known grooves first, new ones twice, and a hit just beside the beat is not also an extra one. */
  gentle: boolean;
}
export const RULES: Record<Difficulty, Rules> = {
  chill: { plates: 5, perfect: 0.07, good: 0.19, forgiving: true, pass: 0.35, zone: 0.2, free: 2, extra: 0.4, comeback: 2, gentle: true },
  normal: { plates: 4, perfect: 0.05, good: 0.14, forgiving: false, pass: 0.47, zone: 0.14, free: 2, extra: 0.6, comeback: 3, gentle: true },
  expert: { plates: 3, perfect: 0.04, good: 0.09, forgiving: false, pass: 0.65, zone: 0.09, free: 1, extra: 0.6, comeback: 0, gentle: false },
};
export const BPM: Record<LevelId, number> = { breakfast: 98, lunch: 104, dinner: 112, critic: 104, festival: 122, rush: 98 };
export const RUSH_STEP = 6, RUSH_TOP = 164, RUSH_CHILL = 20;
/** Quality the guests of a shift accept on normal. Dinner guests get a bonus for salt, so they start higher. */
export const PASS: Record<LevelId, number> = { breakfast: 0.47, lunch: 0.455, dinner: 0.48, critic: 0.48, festival: 0.465, rush: 0.47 };
/** Slower for chill, a little faster for expert. */
export const RATE: Record<Difficulty, number> = { chill: 0.88, normal: 1, expert: 1.06 };
/** Seconds beside a beat in which one stray hit counts as late or early, not as extra. */
const SLIP = 0.24;
export const LAYERS = 5, BAR = 4, STEP = 0.25;

interface Plan { dish: DishId; bars?: number; pan?: 0 | 1; /** Bars to wait after the start of the order before it; default: until that one is served. */ after?: number; guest?: Guest; salt?: boolean }
const GUESTS: Guest[] = ['trucker', 'granny', 'skater', 'lovers', 'robot', 'cat', 'drummer'];
const mix = <T,>(rng: Rng, list: readonly T[]): T[] => { const a = [...list]; for (let i = a.length - 1; i > 0; i--) { const j = rng.int(0, i); [a[i], a[j]] = [a[j], a[i]]; } return a; };

/** What comes in during a shift. The seed changes who orders what; how hard it gets stays the same. */
export function planShift(level: Exclude<LevelId, 'rush'>, rng: Rng, gentle: boolean): Plan[] {
  // side: runs in the second pan from the third bar of the dish before it, which cooks five bars; next picks up right after that dish.
  const side = (dish: DishId): Plan => ({ dish, bars: 2, pan: 1, after: 2 }), next = (dish: DishId, o: Partial<Plan> = {}): Plan => ({ dish, bars: 4, after: 4, ...o });
  if (level === 'breakfast') { const [a, b] = mix<DishId>(rng, ['salad', 'omelette']); return [{ dish: 'toast', bars: 2 }, { dish: a, bars: 2 }, { dish: 'pancakes', bars: 3 }, { dish: b, bars: 2 }, { dish: 'waffles', bars: 3 }, { dish: 'breakfast', bars: 4 }]; }
  if (level === 'lunch') {
    const [a, b, c, e] = mix<DishId>(rng, ['burger', 'fries', 'melt', 'hotdog']), [s, t, v] = mix<DishId>(rng, ['shake', 'soup', 'gazpacho']);
    // Heat on a groove from breakfast, then a new groove, then the second pan under a groove that is already known.
    if (gentle) return [{ dish: 'pancakes', bars: 3 }, { dish: a }, { dish: b }, { dish: b, bars: 5 }, side('shake'), next(c), { dish: c, bars: 5 }, side('soup'), next(a, { bars: 5 }), side(s), next('club'), { dish: 'club', bars: 5 }, side(t)];
    return [{ dish: a }, { dish: b }, { dish: c, bars: 5 }, side(s), next(e), { dish: 'club' }, { dish: a, bars: 5 }, side(t), next(b, { bars: 5 }), side(v), next('melt'), { dish: 'club', bars: 5 }, side(s)];
  }
  if (level === 'dinner') {
    const [a, b] = mix<DishId>(rng, ['risotto', 'steak']), [s, t, v] = mix<DishId>(rng, ['soup', 'gazpacho', 'shake']);
    if (gentle) return [{ dish: 'spaghetti', salt: true, guest: 'lovers' }, { dish: a, salt: true }, { dish: b, salt: true }, { dish: b, bars: 5, salt: true }, side(s), next('tiramisu', { salt: true }), { dish: 'spaghetti', bars: 5, salt: true, guest: 'lovers' }, side(t), next('carbonara', { salt: true }), { dish: 'carbonara', bars: 5, salt: true }, side(v), next('tiramisu', { salt: true, guest: 'lovers' })];
    return [{ dish: 'spaghetti', salt: true, guest: 'lovers' }, { dish: a, salt: true }, { dish: 'tiramisu', salt: true }, { dish: b, bars: 5, salt: true }, side(s), next('spaghetti', { salt: true }), { dish: 'carbonara', bars: 5, salt: true, guest: 'lovers' }, side(t), next(a, { bars: 5, salt: true }), side(v), next('carbonara', { salt: true }), { dish: 'tiramisu', bars: 4, salt: true, guest: 'lovers' }];
  }
  if (level === 'critic') {
    const [a, b] = mix<DishId>(rng, ['tacos', 'mousse']), [c, e] = mix<DishId>(rng, ['souffle', 'melt']);
    if (gentle) return [{ dish: c }, { dish: 'ceviche', guest: 'critic', salt: true }, { dish: a }, { dish: a, bars: 5 }, side('soup'), next('ceviche', { guest: 'critic', salt: true }), { dish: e }, { dish: b, bars: 5, salt: true }, side('gazpacho'), next('bouilla', { guest: 'critic', salt: true }), { dish: 'offbeet', guest: 'critic', salt: true }, { dish: 'souffle', guest: 'critic', salt: true }];
    return [{ dish: c }, { dish: 'ceviche', guest: 'critic', salt: true }, { dish: a }, { dish: b, bars: 5 }, side('soup'), next('bouilla', { guest: 'critic', salt: true }), { dish: e }, { dish: a, bars: 5, salt: true }, side('gazpacho'), next('ceviche', { salt: true }), { dish: 'offbeet', bars: 4, guest: 'critic', salt: true }, { dish: 'souffle', bars: 4, guest: 'critic', salt: true }];
  }
  const [a, b, c, e] = mix<DishId>(rng, ['skewer', 'dumplings', 'paella', 'noodles', 'churros']), [s, t, v, x] = mix<DishId>(rng, ['shake', 'soup', 'fishy', 'gazpacho']);
  if (gentle) return [{ dish: a }, { dish: b }, { dish: b, bars: 5 }, side(s), next(c, { salt: true }), { dish: c, bars: 5 }, side(t), next('burger', { bars: 5 }), side(v), next(e, { salt: true }), { dish: a, bars: 5, salt: true }, side(x), next(e, { bars: 5 }), side(s), { dish: 'feast', bars: 6, guest: 'drummer', salt: true }];
  return [{ dish: a }, { dish: b, bars: 5 }, side(s), next(c, { bars: 5, salt: true }), side(t), next(e), { dish: 'burger', bars: 5 }, side(v), next(b, { salt: true }), { dish: a, bars: 5, salt: true }, side(x), next(c, { bars: 5 }), side(s), next(e, { salt: true }), { dish: 'feast', bars: 6, guest: 'drummer', salt: true }];
}

export type Event =
  | { type: 'order'; order: Order } | { type: 'cook'; order: Order }
  | { type: 'hit'; item: Item; judge: Judge; error: number; order: Order } | { type: 'miss'; item: Item; order: Order } | { type: 'stray'; pad: number }
  | { type: 'served'; order: Order } | { type: 'plate' } | { type: 'flare'; big: boolean } | { type: 'layer'; layers: number; up: boolean } | { type: 'faster'; bpm: number; at: number } | { type: 'over' } | { type: 'closed' };

const span = (o: { start: number; bars: number }) => o.start + (1 + o.bars) * BAR;

export class Kitchen {
  readonly rules: Rules;
  orders: Order[] = []; items: Item[] = [];
  plates: number; layers = 0; bestLayers = 0; streak = 0; bestStreak = 0; score = 0; tips = 0;
  perfects = 0; goods = 0; misses = 0; strays = 0; served = 0; refused = 0; exact = 0; bad = 0; over: 'open' | 'lost' | 'closed' = 'open';
  end = Infinity; bpm: number;
  private out: Event[] = []; private ids = 0; private last = { start: 0, bars: 0 }; private guests: Guest[]; private free = 0; private paused = 0; private heatMoved = 0; private lastHeat = 0.5; private row = 0;

  constructor(readonly level: LevelId, difficulty: Difficulty, private rng: Rng) {
    this.rules = difficulty === 'normal' ? { ...RULES.normal, pass: PASS[level] } : RULES[difficulty]; this.plates = this.rules.plates; this.guests = mix(rng, GUESTS); this.bpm = BPM[level];
    if (level === 'rush') this.fill(0);
    else {
      const plan = planShift(level, rng, this.rules.gentle); this.guests = this.guests.filter((g) => !plan.some((p) => p.guest === g)); for (const p of plan) this.add(p);
      this.end = Math.max(...this.orders.map((o) => o.serve)) + 1;
    }
  }
  take(): Event[] { const e = this.out; this.out = []; return e; }
  get accuracy(): number { const n = this.perfects + this.goods + this.misses; return n ? (this.perfects + this.goods * 0.8) / n : 0; }
  get average(): number { const d = this.orders.filter((o) => o.state === 'done'); return d.length ? d.reduce((n, o) => n + o.quality, 0) / d.length : 0; }
  get stars(): Stars { return this.average >= 0.92 && !this.refused ? 3 : this.average >= 0.77 && this.refused <= 1 ? 2 : 1; }
  private say(e: Event): void { this.out.push(e); }

  private add(p: Plan): void {
    const bars = p.bars ?? 4, start = p.after !== undefined ? this.last.start + p.after * BAR : this.free, id = this.orders.length;
    // Two hands: a dish for the second pan may not ask for a third one. The milkshake or the soup always fits.
    const fits = (k: DishId) => { const busy = new Map<number, number>(); for (const i of this.items) busy.set(i.at, (busy.get(i.at) ?? 0) + 1); const rows = Object.values((DISHES[k] as Dish).rows); return rows.every((r) => [...r].every((c, i) => c !== 'x' || Array.from({ length: bars }, (_, b) => (busy.get(start + (1 + b) * BAR + i * STEP) ?? 0)).every((n) => n + rows.filter((q) => q[i] === 'x').length <= 2))); };
    const dish: Dish = DISHES[p.pan ? [p.dish, ...SIDES].find(fits) ?? p.dish : p.dish];
    const cook = start + BAR, serve = cook + bars * BAR, hot = this.level !== 'breakfast' && (p.pan ?? 0) === 0;
    let guest = p.guest; if (!guest) { guest = this.guests.shift() as Guest; this.guests.push(guest); }
    this.orders.push({ id, dish, guest, seat: guest === 'critic' ? 2 : [1, 3, 0, 4][id % 4], pan: p.pan ?? 0, start, cook, serve, heat: hot ? dish.heat : null, salt: p.salt ? Math.round((0.2 + this.rng() * 0.6) * 100) / 100 : null, strays: 0, warm: 0, warmth: 0, state: 'waiting', quality: 0, grade: null, pinch: null });
    for (const [pad, row] of Object.entries(dish.rows)) for (let b = 0; b < bars; b++) [...row].forEach((c, i) => { if (c === 'x') this.items.push({ id: ++this.ids, at: cook + b * BAR + i * STEP, pad: Number(pad), order: id, judged: null, when: 0 }); });
    this.items.push({ id: ++this.ids, at: serve, pad: BELL, order: id, judged: null, when: 0 });
    this.items.sort((a, b) => a.at - b.at || a.pad - b.pad);
    this.last = { start, bars }; this.free = Math.max(this.free, span(this.last));
  }
  /** Rush hour: orders keep coming, harder and faster every three. On chill the street runs out of guests in the end. */
  private fill(beat: number): void {
    while (this.free < beat + 24 && this.end === Infinity) {
      const n = this.orders.filter((o) => !o.pan).length;
      if (this.rules.forgiving && n >= RUSH_CHILL) { this.end = this.free + 1; return; }
      const max = Math.min(3, Math.floor(n / 3)), fast = this.bpm > 126, pool = (Object.keys(DISHES) as DishId[]).filter((k) => !SIDES.includes(k) && DISHES[k].level <= max && DISHES[k].level >= Math.min(1, max - 1) && !(fast && DISHES[k].level > 2) && this.orders.at(-1)?.dish.id !== k && k !== 'feast');
      const side = n >= 5 && this.rng.chance(0.55), start = this.free;
      if (n && n % 3 === 0 && this.bpm < RUSH_TOP) { this.bpm += RUSH_STEP; this.say({ type: 'faster', bpm: this.bpm, at: start }); }
      this.add({ dish: this.rng.pick(pool), bars: side ? 5 : 3, salt: n > 3 && this.rng.chance(0.4) });
      if (side) { const f = this.free; this.add({ dish: this.rng.pick(['shake', 'soup', 'fishy', 'gazpacho'] as DishId[]), bars: 2, pan: 1, after: 2 }); this.free = Math.max(f, this.free); }
    }
  }
  current(pan: 0 | 1): Order | null { return this.orders.find((o) => o.pan === pan && (o.state === 'calling' || o.state === 'cooking')) ?? null; }

  tick(beat: number, spb: number, heat: number, salt: number): void {
    if (this.over !== 'open') return;
    if (this.level === 'rush') this.fill(beat);
    if (Math.abs(heat - this.lastHeat) > 0.01) { this.lastHeat = heat; this.heatMoved = beat; }
    const dt = Math.min(0.5, Math.max(0, beat - this.paused)); this.paused = beat;
    for (const o of this.orders) {
      if (o.state === 'waiting' && beat >= o.start - 0.05) { o.state = 'calling'; this.say({ type: 'order', order: o }); }
      if (o.state === 'calling' && beat >= o.cook - 0.3) { o.state = 'cooking'; this.say({ type: 'cook', order: o }); }
      // The flame counts once the player had two beats to find it, and never while the knob is still moving.
      if (o.state === 'cooking' && o.heat !== null && beat > o.cook + 1 && beat - this.heatMoved > 0.6) { o.warmth += dt; if (Math.abs(heat - o.heat) <= this.rules.zone) o.warm += dt; }
    }
    for (const i of this.items) { if (i.at > beat) break; if (!i.judged && (beat - i.at) * spb > this.rules.good + 0.02) this.missed(i, salt); }
    if (this.items.length > 90 && this.items[0].at < beat - 8 && this.orders[this.items[0].order].state === 'done') this.items = this.items.filter((i) => i.at >= beat - 8 || this.orders[i.order].state !== 'done');
    if (this.over === 'open' && beat >= this.end) { this.over = 'closed'; this.score += this.plates * 400; this.say({ type: 'closed' }); }
  }
  hit(pad: number, beat: number, spb: number, salt: number): void {
    if (this.over !== 'open') return;
    let best: Item | null = null, off = this.rules.good + 1e-9;
    for (const i of this.items) { if ((i.at - beat) * spb > off) break; const d = Math.abs(i.at - beat) * spb; if (!i.judged && i.pad === pad && d <= off) { best = i; off = d; } }
    if (!best) {
      const o = this.current(pad > 3 && pad < 8 ? 1 : 0);
      const near = this.rules.gentle && this.items.find((i) => i.pad === pad && !i.slip && Math.abs(i.at - beat) * spb < SLIP);
      if (near) near.slip = true;
      else if (o?.state === 'cooking' && pad !== BELL) { o.strays++; this.strays++; this.streak = 0; }
      this.say({ type: 'stray', pad }); return;
    }
    const judge: Judge = off <= this.rules.perfect ? 'perfect' : 'good', order = this.orders[best.order];
    best.judged = judge; best.when = beat; this.bad = 0;
    if (judge === 'perfect') this.perfects++; else this.goods++;
    this.streak++; this.bestStreak = Math.max(this.bestStreak, this.streak);
    this.score += Math.round((judge === 'perfect' ? 100 : 60) * (1 + Math.min(this.streak, 60) / 30));
    this.say({ type: 'hit', item: best, judge, error: (beat - best.at) * spb, order });
    if (pad === BELL) this.serve(order, salt);
  }
  private missed(i: Item, salt: number): void {
    const order = this.orders[i.order]; i.judged = 'miss'; i.when = i.at; this.misses++; this.streak = 0; this.bad++;
    this.say({ type: 'miss', item: i, order });
    if (this.bad === 4 || this.bad === 8) { this.say({ type: 'flare', big: this.bad === 8 }); }
    if (i.pad === BELL) this.serve(order, salt);
  }
  private serve(o: Order, salt: number): void {
    const mine = this.items.filter((i) => i.order === o.id && i.pad !== BELL), bell = this.items.find((i) => i.order === o.id && i.pad === BELL);
    // A hit beside a beat that was played after all was an extra one.
    const extra = mine.filter((i) => i.slip && i.judged !== 'miss').length; o.strays += extra; this.strays += extra;
    const points = mine.reduce((n, i) => n + (i.judged === 'perfect' ? 1 : i.judged === 'good' ? 0.82 : 0), 0) - Math.max(0, o.strays - this.rules.free) * this.rules.extra;
    let q = Math.max(0, points / mine.length);
    if (o.heat !== null && o.warmth > 0) q *= 0.84 + 0.16 * (o.warm / o.warmth);
    if (o.salt !== null) { o.pinch = Math.abs(salt - o.salt); q += o.pinch < 0.045 ? 0.08 : o.pinch < 0.11 ? 0.04 : -0.02; if (o.pinch < 0.045) this.exact++; }
    if (!bell || bell.judged === 'miss') q -= 0.08;
    o.quality = Math.min(1, Math.max(0, q)); o.state = 'done';
    o.grade = o.quality >= 0.95 ? 'perfect' : o.quality >= 0.75 ? 'great' : o.quality >= this.rules.pass ? 'fine' : 'ruined';
    if (o.grade === 'ruined') {
      this.refused++; this.row = 0; this.layer(-1); this.plates = Math.max(this.rules.forgiving ? 1 : 0, this.plates - 1);
      this.say({ type: 'served', order: o });
      if (this.plates <= 0) { this.over = 'lost'; this.say({ type: 'over' }); }
      return;
    }
    this.served++; const tip = Math.round(o.quality * o.quality * 500 * (1 + o.dish.level * 0.25)); this.tips += tip; this.score += tip;
    if (o.grade !== 'fine') this.layer(1);
    this.say({ type: 'served', order: o });
    if (this.rules.comeback && this.level !== 'rush' && ++this.row >= this.rules.comeback) { this.row = 0; if (this.plates < this.rules.plates) { this.plates++; this.say({ type: 'plate' }); } }
  }
  private layer(by: number): void { const next = Math.min(LAYERS, Math.max(0, this.layers + by)); if (next === this.layers) return; this.layers = next; this.bestLayers = Math.max(this.bestLayers, next); this.say({ type: 'layer', layers: next, up: by > 0 }); }
  /** Close the diner for the night (rush hour). */
  close(): void { if (this.over === 'open') { this.over = 'closed'; this.say({ type: 'closed' }); } }
}
