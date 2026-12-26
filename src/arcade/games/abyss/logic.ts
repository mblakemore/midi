/** Rules of Abyss: places, movement, echoes, mazes, songs and noise. Pure, seeded, no drawing and no sound. */
import type { Rng } from '../../../music/rng';
import type { Difficulty, Stars } from '../../types';

export type DiveId = 'reef' | 'kelp' | 'wreck' | 'whale' | 'hadal';
export interface P2 { x: number; z: number }
/** h is the height above the sea floor. */
export interface Spot extends P2 { h: number }

/** How fast the light and the sound of a ping travel. Echoes come back after twice the way. */
export const SPEED = 62;
/** D minor pentatonic, one note per pad, low to high. */
export const NOTES = [50, 53, 55, 57, 60, 62, 65, 67, 69, 72, 74, 77, 79, 81, 84, 86];
export const NOTE_NAMES = ['D', 'F', 'G', 'A', 'C', 'D', 'F', 'G', 'A', 'C', 'D', 'F', 'G', 'A', 'C', 'D'];
export interface PingKind { name: string; range: number; /** 0 blurry .. 1 fine */ sharp: number; /** How much it disturbs a sleeper, 0..1 */ noise: number; /** Close enough to read a beacon */ scan: number; color: string }
/** One kind per row of pads, bottom row first. */
export const PINGS: PingKind[] = [
  { name: 'Far', range: 180, sharp: 0, noise: 0.34, scan: 9, color: '#3f6bff' },
  { name: 'Wide', range: 118, sharp: 0.35, noise: 0.17, scan: 11, color: '#22a7ff' },
  { name: 'Near', range: 74, sharp: 0.7, noise: 0.05, scan: 15, color: '#1fe3cf' },
  { name: 'Fine', range: 46, sharp: 1, noise: 0.025, scan: 19, color: '#b4ffd8' },
];
export const rowOf = (pad: number): number => Math.floor(pad / 4);
export const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));
export const dist = (a: P2, b: P2): number => Math.hypot(a.x - b.x, a.z - b.z);
const clamp = (v: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));
/** 0 at a, 1 at b; a may be the larger one. */
const smooth = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };

/* ---------- the sea floor ---------- */
const hash = (x: number, z: number, s: number) => { let n = Math.imul(x, 374761393) + Math.imul(z, 668265263) + Math.imul(s, 1274126177); n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
function noise(x: number, z: number, s: number): number {
  const ix = Math.floor(x), iz = Math.floor(z), fx = x - ix, fz = z - iz, u = fx * fx * (3 - 2 * fx), v = fz * fz * (3 - 2 * fz);
  const a = hash(ix, iz, s), b = hash(ix + 1, iz, s), c = hash(ix, iz + 1, s), d = hash(ix + 1, iz + 1, s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
export const fbm = (x: number, z: number, s: number): number => noise(x, z, s) * 0.55 + noise(x * 2.1 + 9, z * 2.1, s + 1) * 0.28 + noise(x * 4.3, z * 4.3 + 5, s + 2) * 0.17;
/** Middle line of the Hadal trench. */
export const trench = (z: number, seed: number): number => Math.sin(z * 0.021 + (seed % 7)) * 17 * smooth(0, 60, -z);
export const TRENCH = 21;
export function floorAt(id: DiveId, seed: number, x: number, z: number): number {
  const s = seed % 9973;
  if (id === 'kelp') return fbm(x * 0.03, z * 0.03, s) * 7;
  if (id === 'reef') { const r = fbm(x * 0.022, z * 0.022, s); return r * 15 + smooth(0.52, 0.8, fbm(x * 0.05 + 40, z * 0.05, s)) * 11 + smooth(105, 170, Math.hypot(x, z)) * 34; }
  if (id === 'wreck') return fbm(x * 0.018, z * 0.018, s) * 13 + Math.abs(noise(x * 0.05, z * 0.05, s + 4) - 0.5) * 7;
  if (id === 'whale') { const ridge = 1 - Math.abs(noise(x * 0.014, z * 0.014, s) * 2 - 1); return ridge * ridge * 19 + fbm(x * 0.04, z * 0.04, s) * 9; }
  const off = Math.abs(x - trench(z, s)) + (fbm(x * 0.06, z * 0.06, s) - 0.5) * 9;
  return fbm(x * 0.05, z * 0.05, s) * 8 + smooth(TRENCH - 1, TRENCH + 24, off) * 62 + smooth(-285, -330, z) * 50;
}

/* ---------- the maze ---------- */
export const CELL = 24;
const DX = [0, 1, 0, -1], DZ = [-1, 0, 1, 0]; // north, east, south, west
export interface Maze { n: number; /** open[cell][side] */ open: boolean[][]; start: number; exit: number; drones: number[] }
export const cellAt = (m: Maze, p: P2): number => { const c = (v: number) => clamp(Math.floor(v / CELL + m.n / 2), 0, m.n - 1); return c(p.z) * m.n + c(p.x); };
export const cellPos = (m: Maze, c: number): P2 => ({ x: ((c % m.n) + 0.5 - m.n / 2) * CELL, z: (Math.floor(c / m.n) + 0.5 - m.n / 2) * CELL });
const beside = (m: { n: number }, c: number, side: number): number => { const x = (c % m.n) + DX[side], z = Math.floor(c / m.n) + DZ[side]; return x < 0 || z < 0 || x >= m.n || z >= m.n ? -1 : z * m.n + x; };
/** Cells from a to b, both included. */
export function route(m: Maze, from: number, to: number): number[] {
  const back = new Map<number, number>([[from, -1]]), line = [from];
  for (const c of line) { if (c === to) break; for (let s = 0; s < 4; s++) { const o = beside(m, c, s); if (o >= 0 && m.open[c][s] && !back.has(o)) { back.set(o, c); line.push(o); } } }
  if (!back.has(to)) return [];
  const out: number[] = [];
  for (let c = to; c !== -1; c = back.get(c) as number) out.unshift(c);
  return out;
}
export function makeMaze(rng: Rng, n: number): Maze {
  const m: Maze = { n, open: Array.from({ length: n * n }, () => [false, false, false, false]), start: n * (n - 1) + Math.floor(n / 2), exit: 0, drones: [] };
  const link = (c: number, s: number) => { m.open[c][s] = true; m.open[beside(m, c, s)][(s + 2) % 4] = true; };
  const seen = new Set([m.start]), stack = [m.start];
  link(m.start, 0); seen.add(m.start - n); stack.push(m.start - n); // the first way is always straight ahead
  while (stack.length) {
    const c = stack[stack.length - 1], ways = [0, 1, 2, 3].filter((s) => { const o = beside(m, c, s); return o >= 0 && !seen.has(o); });
    if (!ways.length) { stack.pop(); continue; }
    const s = rng.pick(ways), o = beside(m, c, s);
    link(c, s); seen.add(o); stack.push(o);
  }
  // A few extra openings, so that a wrong turn is a detour and not a punishment.
  for (let i = 0; i < n - 1; i++) { const c = rng.int(0, n * n - 1), s = rng.int(0, 3); if (beside(m, c, s) >= 0) link(c, s); }
  const far = Array.from({ length: n * n }, (_, c) => c).filter((c) => c !== m.start).sort((a, b) => route(m, m.start, b).length - route(m, m.start, a).length || a - b);
  m.exit = far[0];
  for (const c of [...far.slice(1), ...far.slice(1).reverse()]) if (m.drones.length < 2 && !m.drones.includes(c) && [m.start, m.exit, ...m.drones].every((o) => dist(cellPos(m, c), cellPos(m, o)) > CELL * 1.3)) m.drones.push(c);
  return m;
}
/** Free way in a direction before the kelp answers. */
export function clearWay(m: Maze, p: P2, angle: number, max = 140): number {
  const dx = Math.sin(angle), dz = -Math.cos(angle);
  let c = cellAt(m, p);
  for (let d = 1; d < max; d += 1) {
    const q = { x: p.x + dx * d, z: p.z + dz * d }, edge = (m.n * CELL) / 2;
    if (Math.abs(q.x) >= edge || Math.abs(q.z) >= edge) return d;
    const o = cellAt(m, q);
    if (o === c) continue;
    const side = [0, 1, 2, 3].find((s) => beside(m, c, s) === o);
    if (side === undefined ? !route2(m, c, o) : !m.open[c][side]) return d;
    c = o;
  }
  return max;
}
/** Across a corner: free when one of the two ways round is free. */
const route2 = (m: Maze, a: number, b: number) => [0, 1, 2, 3].some((s) => { const o = beside(m, a, s); return o >= 0 && m.open[a][s] && [0, 1, 2, 3].some((k) => m.open[o][k] && beside(m, o, k) === b); });

/* ---------- a dive ---------- */
export interface Creature extends Spot { kind: 'manta' | 'turtle' | 'jelly' | 'fish'; phase: number; r: number }
export interface Plan {
  id: DiveId; seed: number; start: P2; heading: number; radius: number;
  beacons: Spot[]; creatures: Creature[]; maze: Maze | null;
  wreck: P2 & { turn: number }; crates: Spot[]; /** The three crates that beat, in order. */ boxes: number[];
  /** Where the whale waits, one stop per phrase, and the last one where they all are. */
  stops: Spot[]; phrases: number[][];
  gates: Spot[]; runes: number[][]; lullaby: number[];
  /** Seconds of air. */
  air: number;
}
/** Voices use the two upper rows. Neighbouring notes stay close, so a phrase can be sung. */
export function makePhrase(rng: Rng, length: number, pads: number[]): number[] {
  const out = [rng.int(0, pads.length - 1)];
  while (out.length < length) {
    const last = out[out.length - 1], next = clamp(last + rng.pick([-3, -2, -2, -1, 1, 2, 2, 3]), 0, pads.length - 1);
    if (next !== last) out.push(next);
  }
  return out.map((i) => pads[i]);
}
const VOICES = [8, 9, 10, 11, 12, 13, 14, 15];
export const polar = (a: number, d: number): P2 => ({ x: Math.sin(a) * d, z: -Math.cos(a) * d });

export function makePlan(id: DiveId, seed: number, difficulty: Difficulty, rng: Rng): Plan {
  const more = { chill: 0, normal: 1, expert: 2 }[difficulty];
  const p: Plan = { id, seed, start: { x: 0, z: 0 }, heading: 0, radius: 150, beacons: [], creatures: [], maze: null, wreck: { x: 0, z: 0, turn: 0 }, crates: [], boxes: [], stops: [], phrases: [], gates: [], runes: [], lullaby: [], air: [600, 230, 150][more] };
  const side = rng.chance(0.5) ? 1 : -1;
  if (id === 'reef') {
    p.beacons = [{ a: side * rng.range(0.5, 0.8), d: rng.range(46, 56), h: 6 }, { a: -side * rng.range(0.9, 1.5), d: rng.range(70, 86), h: 19 }, { a: side * rng.range(2.2, 2.9), d: rng.range(80, 98), h: 11 }].map(({ a, d, h }) => ({ ...polar(a, d), h }));
    (['turtle', 'manta', 'jelly', 'fish', 'jelly', 'fish'] as const).forEach((kind, i) => { const b = p.beacons[i % 3], t = rng.range(0.45, 0.8); p.creatures.push({ kind, x: b.x * t + rng.range(-16, 16), z: b.z * t + rng.range(-16, 16), h: rng.range(9, 20), phase: rng.range(0, 6), r: rng.range(6, 13) }); });
  } else if (id === 'kelp') {
    p.air = [600, 250, 200][more]; p.maze = makeMaze(rng, [4, 5, 6][more]); p.start = cellPos(p.maze, p.maze.start); p.radius = 400;
    const cells = rng.int(0, 1);
    for (let i = 0; i < 6; i++) { const c = (cells + i * 4 + 1) % (p.maze.n * p.maze.n); p.creatures.push({ kind: i % 3 === 0 ? 'fish' : 'jelly', ...cellPos(p.maze, c), h: rng.range(11, 19), phase: rng.range(0, 6), r: rng.range(3, 5) }); }
  } else if (id === 'wreck') {
    const at = polar(side * rng.range(0.25, 0.6), 88);
    p.wreck = { ...at, turn: rng.range(-0.5, 0.5) };
    const spots = [[-24, -17], [22, -20], [-31, 8], [30, 13], [-7, 25], [4, -31]].slice(0, 4 + more);
    p.crates = spots.map(([x, z]) => ({ x: at.x + x + rng.range(-4, 4), z: at.z + z + rng.range(-4, 4), h: 2.2 })); const pool = p.crates.map((_, i) => i);
    while (p.boxes.length < 3) p.boxes.push(pool.splice(rng.int(0, pool.length - 1), 1)[0]);
    p.creatures = [{ kind: 'fish', x: at.x, z: at.z, h: 17, phase: 0, r: 13 }, { kind: 'jelly', x: at.x * 0.5 + 18, z: at.z * 0.5, h: 15, phase: 2, r: 5 }, { kind: 'turtle', x: at.x * 0.45 - 14, z: at.z * 0.45, h: 12, phase: 1, r: 9 }];
  } else if (id === 'whale') {
    const count = 3 + more;
    let a = side * 0.35, at: P2 = polar(a, 44);
    for (let i = 0; i <= count; i++) { p.stops.push({ ...at, h: 13 + (i % 2) * 5 }); a += (i % 2 ? -1 : 1) * side * rng.range(0.25, 0.7); const step = polar(a, 58); at = { x: at.x + step.x, z: at.z + step.z }; }
    for (let i = 0; i < count; i++) p.phrases.push(makePhrase(rng, 2 + i, i < 2 ? VOICES.slice(0, 4) : VOICES));
    p.radius = 900;
    p.creatures = p.stops.slice(0, -1).map((s, i) => ({ kind: (['jelly', 'manta', 'fish', 'turtle', 'jelly'] as const)[i], x: s.x + side * 24, z: s.z - 18, h: 16, phase: i, r: 7 }));
  } else {
    p.gates = [-62, -132, -202].map((z) => ({ x: trench(z, seed % 9973), z, h: 9 }));
    p.runes = p.gates.map((_, i) => makePhrase(rng, 1 + i + (more > 1 ? 1 : 0), i === 0 ? VOICES.slice(0, 4) : VOICES));
    p.lullaby = makePhrase(rng, 4 + more, VOICES); p.radius = 900;
    p.creatures = [-34, -96, -166, -232].map((z, i) => ({ kind: 'jelly', x: trench(z, seed % 9973) + (i % 2 ? 9 : -9), z, h: 14, phase: i, r: 3 }));
  }
  return p;
}
export const EYE: P2 = { x: 0, z: -292 };
/** The sub cannot go past a closed gate. */
export const gateLimit = (p: Plan, opened: number): number => (opened < p.gates.length ? p.gates[opened].z + 7 : -262);

/* ---------- the submarine ---------- */
export interface Sub extends P2 { heading: number; speed: number; y: number }
export const TOP_SPEED = 13.5, LOWEST = 3.4, CLIMB = 25;
export const heightOf = (f2: number): number => LOWEST + clamp(f2) * CLIMB;
/** Knob to rudder, -1..1, with a calm middle: a pot has no click at the centre. */
export function rudder(k1: number): number { const v = k1 * 2 - 1, a = Math.max(0, Math.abs(v) - 0.12) / 0.88; return Math.sign(v) * a ** 1.35; }
/** The sea floor as the sub feels it: it floats over the wreck instead of through it. */
export function under(p: Plan, x: number, z: number): number {
  const base = floorAt(p.id, p.seed, x, z);
  if (p.id !== 'wreck') return base;
  const c = Math.cos(p.wreck.turn), s = Math.sin(p.wreck.turn), dx = x - p.wreck.x, dz = z - p.wreck.z, lx = dx * c - dz * s, lz = dx * s + dz * c;
  return Math.max(base, floorAt(p.id, p.seed, p.wreck.x, p.wreck.z) + 15 * smooth(14, 8, Math.abs(lx)) * smooth(44, 34, Math.abs(lz)));
}
/** One step of movement. Returns how hard it touched something, 0 for not at all. */
export function drive(s: Sub, p: Plan, k1: number, f1: number, f2: number, dt: number, opened = 0): number {
  const power = f1 < 0.04 ? 0 : f1, oldX = s.x, oldZ = s.z;
  s.speed += (power * TOP_SPEED - s.speed) * (1 - Math.exp(-1.7 * dt));
  s.heading = wrap(s.heading + rudder(k1) * 1.05 * dt);
  s.x += Math.sin(s.heading) * s.speed * dt; s.z -= Math.cos(s.heading) * s.speed * dt;
  let bump = 0;
  const hold = (x: number, z: number) => { bump = Math.max(bump, Math.hypot(s.x - x, s.z - z) / Math.max(dt, 1e-3) / TOP_SPEED); s.x = x; s.z = z; };
  if (p.maze) {
    const c = cellAt(p.maze, { x: oldX, z: oldZ }), o = cellPos(p.maze, c), room = CELL / 2 - 4.6, open = p.maze.open[c];
    hold(clamp(s.x, open[3] ? -1e9 : o.x - room, open[1] ? 1e9 : o.x + room), clamp(s.z, open[0] ? -1e9 : o.z - room, open[2] ? 1e9 : o.z + room));
  }
  if (p.id === 'hadal') {
    const mid = trench(s.z, p.seed % 9973), room = TRENCH - 5;
    hold(clamp(s.x, mid - room, mid + room), clamp(s.z, gateLimit(p, opened), 14));
  }
  const far = Math.hypot(s.x, s.z);
  if (far > p.radius - 30) { s.x *= (p.radius - 30) / far; s.z *= (p.radius - 30) / far; }
  if (bump > 0.3) s.speed *= Math.exp(-4 * dt);
  const goal = under(p, s.x, s.z) + heightOf(f2);
  s.y += (goal - s.y) * (1 - Math.exp(-1.6 * dt));
  return bump;
}

/* ---------- echoes ---------- */
export interface Echo { dist: number; /** Seconds until it is heard. */ delay: number; /** Angle from the bow, right is positive. */ rel: number; pan: number; gain: number; behind: boolean }
export function echoOf(s: Pick<Sub, 'x' | 'z' | 'heading'>, t: P2, range: number): Echo {
  const d = dist(s, t), rel = wrap(Math.atan2(t.x - s.x, -(t.z - s.z)) - s.heading);
  return { dist: d, delay: (2 * d) / SPEED, rel, pan: clamp(Math.sin(rel) * 1.15, -1, 1), gain: d > range ? 0 : 0.22 + 0.78 * (1 - d / range) ** 1.3, behind: Math.abs(rel) > 1.9 };
}
export function whereWords(rel: number): string {
  const a = Math.abs(rel), side = rel > 0 ? 'right' : 'left';
  return a < 0.22 ? 'dead ahead' : a < 0.95 ? 'ahead ' + side : a < 2 ? side : a < 2.8 ? 'behind ' + side : 'behind you';
}

/* ---------- the sleeper ---------- */
/** The sleeper breathes in for four beats and out for four. Its breath out hides sounds. */
export const breathOut = (beat: number): boolean => ((beat % 8) + 8) % 8 >= 4;
export const disturb = (row: number, hidden: boolean, d: Difficulty): number => PINGS[row].noise * (hidden ? 0.12 : 1) * { chill: 0.6, normal: 1, expert: 1.35 }[d];

/* ---------- hearts ---------- */
/** When each box beats, in beats within a turn of two. */
export const PULSES: number[][] = [[0, 1], [0, 0.5], [0, 0.75, 1.25]];
export const PULSE_WORDS = ['slow and even', 'two quick beats, then rest', 'three beats, limping'];
/** The beat of the pulse nearest to a moment. */
export function nearestPulse(pulse: number[], beat: number): number {
  const turn = Math.floor(beat / 2) * 2;
  return [-2, 0, 2].flatMap((k) => pulse.map((o) => turn + k + o)).reduce((a, b) => (Math.abs(b - beat) < Math.abs(a - beat) ? b : a));
}
/** The next one after a moment. */
export const nextPulse = (pulse: number[], after: number): number => { const turn = Math.floor(after / 2) * 2; return Math.min(...[0, 2].flatMap((k) => pulse.map((o) => turn + k + o)).filter((b) => b > after)); };

/* ---------- answers and marks ---------- */
/** Follows a phrase note by note. A wrong note starts it again, and may itself be the first one. */
export function follow(phrase: number[], at: number, pad: number): { at: number; done: boolean; wrong: boolean } {
  if (pad === phrase[at]) return { at: at + 1, done: at + 1 === phrase.length, wrong: false };
  return { at: pad === phrase[0] ? 1 : 0, done: phrase.length === 1 && pad === phrase[0], wrong: true };
}
export function starsFor(o: { air: number; slips: number; hints: number; allowed: number }): Stars {
  return Math.max(1, 3 - (o.air < 0.3 ? 1 : 0) - (o.slips > o.allowed ? 1 : 0) - (o.slips > o.allowed * 3 + 2 ? 1 : 0) - (o.hints > 2 ? 1 : 0)) as Stars;
}
