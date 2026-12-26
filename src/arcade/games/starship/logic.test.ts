import { describe, expect, it } from 'vitest';
import { makeRng, type Rng } from '../../../music/rng';
import type { Difficulty } from '../../types';
import { cellAt, cellCentre, Checklist, Chord, CHORDS, Clamps, Dock, Field, Giant, Mission, NOTES, Repair, Shield, Staging, Throttle, Tunnel, type Ev, type MissionId } from './logic';

const MISSIONS: MissionId[] = ['launch', 'debris', 'warp', 'docking', 'alert'], DIFFS: Difficulty[] = ['chill', 'normal', 'expert'], SPB = 0.55, STEP = 0.02;
/** A pilot who sees what a player sees. skill 1 never slips; at 0.3 a third of the hits are right and the hands shake. */
function fly(id: MissionId, d: Difficulty, skill: number, o: { seed?: number; idle?: boolean } = {}): Mission {
  const seed = o.seed ?? 1, r: Rng = makeRng(seed, 'pilot'), m = new Mission(id, d, makeRng(seed, id)), k = { k1: 0.5, k2: 0.5, f1: 0, f2: 0.5 };
  let beat = 0, next = 0, heard: number[] = [];
  const queue: { at: number; pad: number }[] = [];
  const events = (l: Ev[]) => { for (const e of l) { if (e.type === 'show') { if (!e.i) heard = []; heard.push(e.pad); } } };
  const hand = (v: number) => Math.min(1, Math.max(0, v + (r() - 0.5) * (1 - skill) * 0.16));
  for (let i = 0; !m.over && i < 60000; i++) {
    beat += STEP; events(m.step(beat, SPB, k)); if (m.over || o.idle) continue;
    const s = m.stage, ok = () => r() < skill, aim = () => (ok() ? r.range(-0.045, 0.045) : r.range(-0.25, 0.25));
    if (i % 12 === 0) {
      if (s instanceof Throttle) k.f1 = hand(s.target); else if (s instanceof Tunnel) { k.f1 = s.ride < 0 ? (s.blocked ? 0.3 : 1) : 0.8; k.k1 = hand(0.5 + s.cx / 2); k.k2 = hand(0.5 + s.cy / 2); }
      else if (s instanceof Dock) { k.k1 = hand(0.5 + s.px / 2); k.k2 = hand(0.5 + s.py / 2); k.f2 = hand(0.5 + s.pr / 2); k.f1 = s.blocked ? 0.2 : s.aligned || s.dist > 1 - s.stop + 0.12 ? 0.9 : 0.4; }
      else if (s instanceof Field) { const iron = s.rocks.find((x) => x.z < 60 && x.kind !== 'crystal' && Math.hypot(x.x, x.y) < 9 && (x.kind === 'iron' || x.z < 22)); const gem = s.rocks.find((x) => x.kind === 'crystal'); if (iron && ok()) k.k1 = s.x > 0 ? 0.05 : 0.95; else if (gem) { k.k1 = hand(0.5 + gem.x1 / 26); k.k2 = hand(0.5 + gem.y1 / 26); } }
      else k.f1 = 0.3;
    }
    const plan = queue[0]; if (plan && beat >= plan.at) { const n = Math.round(beat); queue.shift(); events(m.hit({ pad: plan.pad, beat, error: (beat - n) * SPB })); next = beat + (s instanceof Shield ? 0 : 0.4); }
    if (queue.length || beat < next || m.over) continue;
    const soon = (pad: number, at = Math.ceil(beat + 0.3)) => { queue.push({ at: at + aim() / SPB, pad }); };
    if (s instanceof Checklist) { if (s.next >= 0 && s.waited > 0.5) soon(ok() ? s.next : r.int(0, 7)); }
    else if (s instanceof Staging) { if (s.next && s.left(beat) < 0.6 && s.left(beat) > 0) soon(8, s.next); }
    else if (s instanceof Field) { const t = s.rocks.filter((x) => x.kind === 'rock' && s.cell(x) >= 0).sort((a, b) => a.z - b.z)[0]; if (t && t.z < 118) soon(ok() ? s.cell(t) : r.int(0, 15)); if (s.power >= 8 && s.rocks.length > 3) events(m.button('A')); }
    else if (s instanceof Giant || s instanceof Repair) { if (s.turn === 'you') soon(s.help >= 0 && ok() ? s.help : ok() || ok() ? heard[s.got] : r.int(0, 7)); }
    else if (s instanceof Chord) { if (s.help >= 0 || beat > next + 2) soon(ok() || s.help >= 0 ? (s.help >= 0 ? s.help : s.rest[0]) : r.int(0, 15)); }
    else if (s instanceof Clamps) { if (s.next && s.next - beat < 0.6 && s.next - beat > 0) soon(s.n, s.next); }
    else if (s instanceof Shield) { const b = s.bolts.find((x) => !x.state && x.beat > beat + 0.1); if (b && b.beat - beat < 0.45) soon(ok() || ok() ? b.column : r.int(0, 3), b.beat); }
  }
  return m;
}

describe('missions are fair', () => {
  it('a steady pilot gets three stars everywhere', () => { for (const id of MISSIONS) for (const d of DIFFS) for (const seed of [1, 2, 3]) { const m = fly(id, d, 1, { seed }); expect(m.over, id + ' ' + d).toBe('win'); expect(m.stars, id + ' ' + d + ' ' + seed).toBe(3); } }, 30000);
  it('nobody wins asleep, and the ship does not wait for ever', () => { for (const id of MISSIONS) for (const d of ['normal', 'expert'] as const) { const m = fly(id, d, 1, { idle: true }); expect(['hull', 'time'], id).toContain(m.over); expect(m.stars).toBe(0); } });
  it('chill can always be finished, even by a clumsy pilot', () => { for (const id of MISSIONS) for (const seed of [1, 2, 3, 4]) { const m = fly(id, 'chill', 0.2, { seed }); expect(m.over, id + ' at ' + m.stage.id).toBe('win'); expect(m.hull).toBeGreaterThan(0); } }, 30000);
  it('a beginner wins the first mission, and a poor one loses the last', () => {
    for (const seed of [1, 2, 3, 4, 5, 6]) { expect(fly('launch', 'normal', 0.3, { seed }).over).toBe('win'); expect(fly('alert', 'normal', 0.1, { seed }).over).toBe('hull'); }
  });
});

const tick = (beat: number, k: Partial<Record<'k1' | 'k2' | 'f1' | 'f2', number>> = {}, dt = STEP * SPB) => ({ dt, beat, spb: SPB, k1: 0.5, k2: 0.5, f1: 0, f2: 0.5, ...k });
describe('the machines', () => {
  it('every cell of the window belongs to its pad', () => { for (let p = 0; p < 16; p++) expect(cellAt(...cellCentre(p))).toBe(p); expect(cellAt(1.2, 0)).toBe(-1); expect(cellAt(-0.99, -0.99)).toBe(0); });
  it('a rock on collision course stays in its cell, and steering away avoids it', () => {
    const f = new Field('normal', makeRng(3), 60); let beat = 0; for (; !f.rocks.length; beat += STEP) f.step(tick(beat));
    const r = f.rocks[0]; for (; r.z > 90; beat += STEP) f.step(tick(beat)); const cell = f.cell(r); expect(cell).toBeGreaterThanOrEqual(0); for (; r.z > 45; beat += STEP) f.step(tick(beat)); expect(f.cell(r)).toBe(cell);
    for (; !r.gone; beat += STEP) f.step(tick(beat, { k1: 1 })); expect(f.impacts).toBe(0);
  });
  it('shots on the beat charge the nova, others do not', () => {
    const f = new Field('normal', makeRng(3), 60); let beat = 0; const near = () => f.rocks.find((r) => r.kind === 'rock' && r.z < 125);
    for (let n = 0; n < 8;) { f.step(tick((beat += STEP))); const r = near(); if (r) { f.hit({ pad: f.cell(r), beat, error: 0.01 }); n++; } } expect(f.power).toBe(8); expect(f.chain).toBe(8);
    for (; !near(); ) f.step(tick((beat += STEP))); f.hit({ pad: f.cell(near()!), beat, error: 0.25 }); expect(f.chain).toBe(0); f.button('A'); expect(f.power).toBe(0);
  });
  it('knobs may jump anywhere without harm', () => { const d = new Dock('expert', makeRng(1)); for (let i = 1; i < 400; i++) d.step(tick(i * STEP, { k1: i % 2, k2: (i + 1) % 2, f2: i % 2 })); expect(d.drain().some((e) => e.type === 'hurt')).toBe(false); });
  it('the tones of the dock fall still when all axes fit', () => { const d = new Dock('normal', makeRng(2)); expect(d.throb).toBeGreaterThan(2); for (let i = 1; i < 600; i++) d.step(tick(i * STEP, { k1: 0.5 + d.px / 2, k2: 0.5 + d.py / 2, f2: 0.5 + d.pr / 2 })); expect(d.throb).toBe(0); });
  it('a tunnel never opens because a fader happened to be up', () => { const t = new Tunnel('normal', makeRng(1), 20); for (let i = 1; i < 300; i++) t.step(tick(i * STEP, { f1: 1 })); expect(t.ride).toBe(-1); expect(t.blocked).toBe(true); for (let i = 300; i < 400; i++) t.step(tick(i * STEP, { f1: 0.2 })); for (let i = 400; i < 700; i++) t.step(tick(i * STEP, { f1: 1 })); expect(t.ride).toBeGreaterThanOrEqual(0); });
  it('chords are inside the pads and tell you where to go', () => {
    for (const c of Object.values(CHORDS).flat()) { expect(new Set(c).size).toBe(c.length); expect(c.every((p) => NOTES[p] !== undefined)).toBe(true); }
    const c = new Chord('normal', [0, 2, 4]); c.hit({ pad: 3, beat: 1, error: 0 }); expect(c.drain()).toContainEqual({ type: 'wrong', pad: 3, hint: 'down' }); c.hit({ pad: 2, beat: 2, error: 0 }); c.hit({ pad: 4, beat: 3, error: 0 }); expect(c.done).toBe(true);
  });
  it('a missed count only means another count', () => { const s = new Staging('normal', 1); let beat = 0; for (; beat < 20; beat += STEP) s.step(tick(beat)); expect(s.done).toBe(false); for (; Math.abs(s.left(beat)) > 0.01; beat += STEP) s.step(tick(beat)); s.hit({ pad: 8, beat, error: 0 }); expect(s.done).toBe(true); });
  it('the checklist calls again when nothing happens', () => { const c = new Checklist('normal', makeRng(1)); let calls = 0; for (let b = 0; b < 60; b += STEP) { c.step(tick(b)); calls += c.drain().filter((e) => e.type === 'call').length; } expect(calls).toBeGreaterThan(2); });
});
