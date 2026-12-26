import { describe, expect, it } from 'vitest';
import { makeRng } from '../../../music/rng';
import type { Difficulty } from '../../types';
import { BELL, Duel, duelStars, makePhrases, makePlan, neighbours, Party, PARTY_ROUNDS, PIPES, Round, starsFor, type Spawn } from './logic';
import { HOURS, NIGHT_LAPS, nightWave, PARTY, STAGES, stagePlan } from './stages';

const STORY = ['meadow', 'mud', 'tickle', 'disco', 'tunnels'], LEVELS: Difficulty[] = ['chill', 'normal', 'expert'];
const one = (o: Partial<Spawn> & Pick<Spawn, 'kind'>): Spawn => ({ id: 1, pad: 5, at: 4, up: 3, cue: 1, ...o });
const round = (d: Difficulty = 'normal', carrots = 3) => new Round({ difficulty: d, carrots, spb: 0.5 });

/** Plays a whole stage. slip = chance to ignore a critter; mash = hits everything all the time. */
function play(stage: string, difficulty: Difficulty, o: { slip?: number; mash?: boolean; idle?: boolean; delay?: number } = {}, seed = 1) {
  const s = STAGES[stage], plan = stagePlan(stage, difficulty, makeRng(seed, stage)), r = new Round({ difficulty, carrots: s.carrots, spb: 60 / s.bpm }), rng = makeRng(seed, 'bot'), seen = new Map<number, boolean>(), held = new Map<number, number>();
  r.add(plan.spawns);
  let b = 0;
  for (; b < plan.beats + 6 && !r.lost; b += 0.02) {
    r.update(b);
    if (o.idle) continue;
    if (o.mash) { if (Math.round(b * 50) % 6 === 0) r.hit(rng.int(0, 15), b); continue; }
    for (const [pad, end] of held) if (b >= end) { held.delete(pad); r.release(pad, b); }
    for (const c of [...r.live]) {
      const { kind, id, pad } = c.spawn;
      if (c.state !== 'up' || kind === 'baby' || b < c.since + (o.delay ?? 0.5)) continue;
      if (!seen.has(id)) seen.set(id, rng.chance(o.slip ?? 0));
      if (seen.get(id)) continue;
      if (kind === 'frog') { if (Math.abs(b - Math.round(b)) < 0.03) r.hit(pad, b); continue; }
      r.hit(pad, b);
      if (kind === 'pig') held.set(pad, b + 1.1);
    }
  }
  return { r, won: !r.lost, stars: starsFor(r, !r.lost), beats: b };
}

describe('replanting', () => {
  it('puts one carrot back, never more than there were, and not after the last one is gone', () => {
    const r = new Round({ difficulty: 'normal', carrots: 5, spb: 0.5 });
    expect(r.replant()).toEqual([]); r.carrots = 3; expect(r.replant()).toHaveLength(1); expect(r.carrots).toBe(4);
    r.carrots = 0; expect(r.replant()).toEqual([]); expect(r.lost).toBe(true);
  });
});

describe('plans', () => {
  it('are the same for the same seed, fit in the stage and never use a burrow twice at once', () => {
    for (const id of STORY) for (const d of LEVELS) for (const seed of [1, 2, 3]) {
      const p = stagePlan(id, d, makeRng(seed, id));
      expect(JSON.stringify(p)).toBe(JSON.stringify(stagePlan(id, d, makeRng(seed, id))));
      expect(p.spawns.length, id).toBeGreaterThan(20);
      expect(new Set(p.spawns.map((s) => s.id)).size).toBe(p.spawns.length);
      for (const s of p.spawns) {
        expect(s.pad).toBeGreaterThanOrEqual(0); expect(s.pad).toBeLessThan(16); expect(s.at - s.cue).toBeGreaterThan(0); expect(s.at + s.up).toBeLessThan(p.beats + 8);
        if (s.path) { expect(s.path.at(-1)).toBe(s.pad); s.path.slice(1).forEach((x, i) => expect(neighbours(s.path![i])).toContain(x)); }
        expect(p.spawns.some((x) => x !== s && x.pad === s.pad && x.at - x.cue <= s.at + s.up && x.at + x.up >= s.at - s.cue), id + ' ' + d + ' pad ' + s.pad).toBe(false);
      }
      for (let b = 0; b < p.beats; b++) expect(p.spawns.filter((s) => s.kind === 'baby' && s.at <= b && s.at + s.up > b).length).toBeLessThanOrEqual(2);
    }
  });
  it('introduce every critter of the stage', () => { for (const id of STORY) { const kinds = new Set(stagePlan(id, 'normal', makeRng(4, id)).spawns.map((s) => s.kind)); for (const k of STAGES[id].kinds) if (k !== 'chick') expect(kinds, id).toContain(k); } });
  it('last between one and four minutes', () => { for (const id of STORY) { const s = STAGES[id], sec = stagePlan(id, 'normal', makeRng(1)).beats * 60 / s.bpm; expect(sec).toBeGreaterThan(60); expect(sec).toBeLessThan(240); } });
  it('a hidden baby comes back to its nest', () => { const p = makePlan([PARTY[0]], { difficulty: 'normal', rng: makeRng(3), nest: 7 }); expect(p.spawns.filter((s) => s.kind === 'baby' && s.pad === 7).length).toBeGreaterThanOrEqual(3); });
  it('the night gets busier but always leaves time to hit', () => {
    expect(HOURS).toHaveLength(NIGHT_LAPS);
    const count = (lap: number) => makePlan([nightWave(lap)], { difficulty: 'normal', rng: makeRng(9) }).spawns.length;
    expect(count(15)).toBeGreaterThan(count(0) * 1.5);
    for (const s of makePlan([nightWave(19)], { difficulty: 'expert', rng: makeRng(9) }).spawns) expect(s.up * 60 / 112).toBeGreaterThan(0.55);
  });
});

describe('critters', () => {
  it('Gus takes one hit, faster is worth more', () => {
    const fast = round(), slow = round();
    for (const r of [fast, slow]) { r.add([one({ kind: 'gus' })]); expect(r.update(3).map((e) => e.type)).toEqual(['cue']); expect(r.update(4).map((e) => e.type)).toEqual(['pop']); }
    expect(fast.hit(5, 4.1)[0]).toMatchObject({ type: 'catch', kind: 'gus' }); slow.hit(5, 6.8);
    expect(fast.score).toBeGreaterThan(slow.score); expect(fast.caught).toBe(1);
  });
  it('can be hit from the noise alone', () => { const r = round(); r.add([one({ kind: 'gus' })]); r.update(3.6); expect(r.hit(5, 3.6)[0]).toMatchObject({ type: 'catch', psychic: true }); expect(r.psychics).toBe(1); });
  it('takes a carrot when it gets away, but forgives a hit that is a hair late', () => {
    const r = round(); r.add([one({ kind: 'gus' }), one({ kind: 'gus', id: 2, pad: 6, at: 20 })]); r.update(4); r.update(7.1);
    expect(r.hit(5, 7.1)[0].type).toBe('catch');
    r.update(20); r.update(23.1); expect(r.update(23.5)[0]).toMatchObject({ type: 'escape', carrot: true }); expect(r.carrots).toBe(2);
  });
  it('Betty needs two', () => { const r = round(); r.add([one({ kind: 'betty' })]); r.update(4); expect(r.hit(5, 4.2)[0].type).toBe('clank'); expect(r.caught).toBe(0); expect(r.hit(5, 4.5)[0].type).toBe('catch'); });
  it('pigs must be held; letting go early only teases them', () => {
    const r = round(); r.add([one({ kind: 'pig' })]); r.update(4);
    expect(r.hit(5, 4.2)[0].type).toBe('tickle'); expect(r.release(5, 4.5)[0].type).toBe('tease'); expect(r.caught).toBe(0);
    r.hit(5, 4.8); expect(r.update(5.9)[0]).toMatchObject({ type: 'catch', kind: 'pig' }); expect(r.tickles).toBe(1); expect(r.release(5, 6)).toEqual([]);
  });
  it('a pig being tickled never runs away', () => { const r = round(); r.add([one({ kind: 'pig', up: 2 })]); r.update(4); r.hit(5, 5.9); expect(r.update(6.5)).toEqual([]); expect(r.update(7)[0].type).toBe('catch'); });
  it('frogs fall on the beat only', () => {
    const r = round(); r.add([one({ kind: 'frog', up: 6 })]); r.update(4);
    expect(r.hit(5, 4.5)[0].type).toBe('dodge'); expect(r.hit(5, 5.04)[0]).toMatchObject({ type: 'catch', perfect: true });
    const m = round(); m.add([one({ kind: 'frog', up: 6 })]); m.update(4); for (const b of [4.4, 4.5, 5.5]) m.hit(5, b); m.update(5.6); expect(m.update(6)[0].type).toBe('escape');
  });
  it('ducks dig from burrow to burrow and come up at the end', () => {
    const r = round(); r.add([one({ kind: 'duck', pad: 10, at: 6, cue: 4, path: [4, 5, 6, 10] })]);
    expect(r.update(2)[0]).toMatchObject({ type: 'cue', pad: 4 }); expect(r.hit(5, 3)[0].type).toBe('whiff');
    expect([r.update(3.1), r.update(4.1), r.update(5.1)].map((e) => (e[0] as { pad: number }).pad)).toEqual([5, 6, 10]);
    r.update(6); expect(r.hit(10, 6.2)[0].type).toBe('catch');
  });
  it('waking the baby costs a carrot and the combo; letting it sleep costs nothing', () => {
    const r = round(); r.combo = 9; r.add([one({ kind: 'baby' }), one({ kind: 'baby', id: 2, pad: 6 })]); r.update(4);
    expect(r.hit(5, 4.5)[0].type).toBe('wake'); expect([r.carrots, r.combo, r.wakes]).toEqual([2, 0, 1]);
    r.update(7); expect(r.update(7.4)[0].type).toBe('tuck'); expect(r.carrots).toBe(2);
  });
  it('a combo grows a carrot back and fills the dinner bell', () => {
    const r = round('normal', 4); r.carrots = 2;
    r.add(Array.from({ length: BELL }, (_, i) => one({ kind: 'gus', id: i, pad: i, at: 4 }))); r.update(4);
    expect(r.ring(4)).toBe(false);
    for (let i = 0; i < BELL; i++) r.hit(i, 4.1);
    expect(r.carrots).toBe(3); expect(r.ring(4.2)).toBe(true); expect(r.bell).toBe(0);
    r.add([one({ kind: 'gus', id: 90, at: 8 })]); r.update(7); r.update(8); expect(r.live.find((c) => c.spawn.id === 90)!.until).toBeCloseTo(8 + 3 * 1.6);
  });
  it('hammering empty burrows makes the hammer dizzy, except in chill', () => {
    const r = round(), c = round('chill');
    const types = Array.from({ length: 8 }, (_, i) => r.hit(i, 1 + i * 0.1)[0].type); expect(types[5]).toBe('dizzy'); expect(types[7]).toBe('limp'); expect(r.hit(0, 5)[0].type).toBe('whiff');
    for (let i = 0; i < 20; i++) expect(c.hit(i % 16, 1 + i * 0.1)[0].type).toBe('whiff');
  });
});

describe('stages', () => {
  it('reward a good player, get past a clumsy one now and then, and never a sleeping one', () => {
    for (const id of STORY) {
      expect(play(id, 'normal').stars, id).toBe(3); expect(play(id, 'expert', { delay: 0.3 }).stars, id).toBe(3);
      expect(play(id, 'normal', { idle: true }).won, id).toBe(false);
      for (const seed of [1, 2, 3]) expect(play(id, 'normal', { mash: true }, seed).stars, id + ' mash').toBeLessThanOrEqual(1);
      expect(play(id, 'normal', { slip: 0.3 }).stars, id + ' clumsy').toBeLessThanOrEqual(1);
    }
  });
  it('the first stage forgives a beginner', () => { for (const seed of [1, 2, 3, 4, 5]) expect(play('meadow', 'normal', { slip: 0.12, delay: 0.9 }, seed).won).toBe(true); });
  it('chill cannot be lost', () => { for (const id of STORY) expect(play(id, 'chill', { idle: true }).won, id).toBe(true); });
});

describe('the baron', () => {
  it('writes phrases that fit his pipes and get longer', () => {
    for (const d of LEVELS) for (let seed = 0; seed < 30; seed++) {
      const all = makePhrases(d, makeRng(seed)); expect(all).toHaveLength(6);
      for (const p of all) { expect(new Set(p.notes.map((n) => n.pad)).size).toBeGreaterThan(1); for (const n of p.notes) { expect(PIPES[p.phase]).toContain(n.pad); expect(n.at).toBeLessThan(p.beats - 0.5); } }
      expect(all[5].notes.length).toBeGreaterThanOrEqual(all[0].notes.length);
    }
  });
  it('is beaten by playing back all he plays, and answers wrong notes and silence', () => {
    const d = new Duel(makePhrases('normal', makeRng(2)), { spb: 0.5, difficulty: 'normal' });
    let beat = 0;
    d.begin(beat); expect(d.hit(5, 0.5)).toEqual([]);
    d.update(d.phrase.beats); expect(d.mode).toBe('answer');
    const wrong = PIPES[2].find((p) => p !== d.want)!; expect(d.hit(wrong, 5)[0].type).toBe('wrong'); expect(d.mode).toBe('rest');
    d.begin(16); d.update(20); expect(d.update(40)[0].type).toBe('slow');
    for (let i = 0; i < 6; i++) {
      beat = 64 + i * 32; d.begin(beat); const { notes, beats } = d.phrase, calls = d.update(beat + beats).filter((e) => e.type === 'call'); expect(calls.map((c) => (c as { pad: number }).pad)).toEqual(notes.map((n) => n.pad));
      const last = notes.flatMap((n) => d.hit(n.pad, beat + beats + n.at + 0.05)).at(-1); expect(last).toMatchObject({ type: 'phrase', clean: true });
    }
    expect(d.mode).toBe('over'); expect(d.flubs).toBe(2);
    expect([duelStars(0, 0, true), duelStars(2, 0, true), duelStars(3, 4, true), duelStars(0, 0, false)]).toEqual([3, 2, 1, 0]);
  });
});
describe('a party', () => {
  it('gives everybody the same number of turns and hides the baby for the next player', () => {
    for (const n of [2, 3, 4]) {
      const p = new Party(n), turns: number[] = [];
      while (!p.over) { turns.push(p.player); if (p.turn) expect(p.nest).toBe((p.turn - 1) % 16); p.end(100 * (p.player + 1), p.turn % 16); }
      expect(turns).toHaveLength(n * PARTY_ROUNDS); expect(p.ranking[0]).toBe(n - 1); expect(p.draw).toBe(false); expect(p.scores[0]).toBe(300);
    }
    const p = new Party(2); p.end(50, null); p.end(50, null); expect(p.draw).toBe(true);
  });
});
