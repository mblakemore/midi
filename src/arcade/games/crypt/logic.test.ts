import { describe, expect, it } from 'vitest';
import { makeRng } from '../../../music/rng';
import type { Difficulty } from '../../types';
import { Crypt, nextInput, planRooms, type LevelId } from './logic';
import { noteName, SPELLS } from './tunes';

interface Skill { /** Standard deviation in seconds. */ jitter: number; /** Chance to leave a note out. */ drop: number; spells?: boolean; potion?: boolean; lazy?: boolean }
const PERFECT: Skill = { jitter: 0, drop: 0 }, DECENT: Skill = { jitter: 0.035, drop: 0.08, potion: true }, CLUMSY: Skill = { jitter: 0.08, drop: 0.25 };

/** Plays a level from start to end, as fast as the computer can. */
function play(level: LevelId, difficulty: Difficulty, seed: number, skill: Skill, limit = 1400): { c: Crypt; beats: number } {
  const c = new Crypt(level, difficulty, makeRng(seed, 'crypt' + level)), rng = makeRng(seed, 'player'), spb = 0.58, plan = new Map<number, { at: number; pad: number; drop: boolean }>();
  let beat = 0, ready = 0, page = -1;
  for (; beat < limit && !c.over; beat += 0.02) {
    c.tick(beat, spb); c.take();
    if (skill.lazy) continue;
    const n = nextInput(c);
    if (n && n.at === -Infinity) { if (beat > ready) { c.hit(n.pad, beat, spb); ready = beat + 0.6; } continue; }
    if (skill.potion && c.hearts <= 2) { c.hit(12, beat, spb); if (c.spells.includes('heal') && c.spell !== 'heal' && c.phase === 'attack') c.turnPage(1, beat); }
    else if (skill.spells !== false && c.phase === 'attack' && page !== c.room) { page = c.room; if (c.spell === 'heal') c.turnPage(1, beat); }
    // A person plays either the beat or the tune, not both: the tune when there is one.
    const singing = c.phase === 'turn' && c.spells.length > 0 && skill.spells !== false;
    for (const r of c.runes) {
      if (r.judged || (singing && r.use === 'strike' && !(skill === PERFECT)) || (!singing && r.use === 'spell')) continue;
      let p = plan.get(r.id);
      if (!p) { p = { at: r.at + (rng() + rng() + rng() - 1.5) * 2 * skill.jitter / spb, pad: r.pad, drop: rng.chance(skill.drop) }; plan.set(r.id, p); }
      if (beat >= p.at && !p.drop) { p.drop = true; c.hit(p.pad, beat, spb); }
    }
  }
  return { c, beats: beat };
}
const LEVELS: LevelId[] = ['gate', 'bones', 'chapel', 'throne'], SEEDS = Array.from({ length: 60 }, (_, i) => i * 7919 + 1);

describe('the melodies', () => {
  const tones = (id: keyof typeof SPELLS) => SPELLS[id].notes.map((n) => noteName(n.n)).join(' ');
  it('are the real tunes, note by note', () => {
    expect(tones('light')).toBe('A C D E F E D B G A B C');
    expect(tones('heal')).toBe('E E F G G F E D');
    expect(tones('troll')).toBe('A B C D E C E E♭ B E♭ D B♭ D');
    expect(tones('frost')).toBe('E E♭ E E♭ E B D C A C E A B');
    expect(tones('ward')).toBe('C B C A B G A A');
    expect(tones('storm')).toBe('E D E D C B A A♭ A');
  });
  it('move in the right direction', () => {
    const steps = (id: keyof typeof SPELLS) => SPELLS[id].notes.slice(1).map((n, i) => n.n - SPELLS[id].notes[i].n);
    expect(steps('light')).toEqual([3, 2, 2, 1, -1, -2, -3, -4, 2, 2, 1]);
    expect(steps('troll')).toEqual([2, 1, 2, 2, -4, 4, -1, -4, 4, -1, -4, 4]);
    expect(steps('frost')).toEqual([-1, 1, -1, 1, -5, 3, -2, -3, -9, 4, 5, 2]);
    expect(steps('ward')).toEqual([-1, 1, -3, 2, -4, 2, 0]);
    expect(steps('storm')).toEqual([-2, 2, -2, -2, -1, -2, -1, 1]);
  });
  it('fit on eight pads and in two bars', () => {
    for (const s of Object.values(SPELLS)) {
      expect(s.scale).toHaveLength(8); expect([...s.scale].sort((a, b) => a - b)).toEqual(s.scale);
      expect(s.chords.reduce((n, c) => n + c.d, 0)).toBe(8);
    }
  });
});

describe('the rooms', () => {
  it('are the same for the same seed and differ between seeds', () => {
    const plan = (seed: number) => JSON.stringify(planRooms('bones', makeRng(seed, 'x')));
    expect(plan(4)).toBe(plan(4));
    expect(new Set(SEEDS.map(plan)).size).toBeGreaterThan(20);
  });
  it('end with the boss of the floor', () => {
    const boss = { gate: 'doorkeeper', bones: 'rattlebones', chapel: 'choir', throne: 'king' } as Record<LevelId, string>;
    for (const l of LEVELS) for (const s of SEEDS) expect(planRooms(l, makeRng(s, l)).at(-1)).toMatchObject({ type: 'fight', enemy: boss[l] });
  });
});

describe('every seed can be won', () => {
  for (const level of LEVELS) it(level + ' by a good player on expert, without a scratch', () => {
    for (const s of SEEDS) { const { c } = play(level, 'expert', s, PERFECT); expect(c.phase, 'seed ' + s).toBe('clear'); expect(c.lost).toBe(0); expect(c.stars).toBe(3); }
  });
  for (const level of LEVELS) it(level + ' by a decent player on normal, nearly always', () => {
    const wins = SEEDS.filter((s) => play(level, 'normal', s, DECENT).c.phase === 'clear').length;
    expect(wins).toBeGreaterThanOrEqual(level === 'throne' ? 48 : 54);
  });
  it('nobody dies on chill', () => {
    for (const level of LEVELS) for (const s of SEEDS.slice(0, 15)) expect(play(level, 'chill', s, CLUMSY, 4000).c.phase).toBe('clear');
  });
});

describe('it is a game', () => {
  it('a clumsy player struggles on normal', () => {
    for (const [level, lo, hi] of [['bones', 28, 44], ['chapel', 32, 49], ['throne', 27, 43]] as const) {
      const wins = SEEDS.filter((s) => play(level, 'normal', s, CLUMSY, 3000).c.phase === 'clear').length;
      expect(wins, level).toBeGreaterThanOrEqual(lo); expect(wins, level).toBeLessThanOrEqual(hi);
    }
    expect(SEEDS.filter((s) => play('bones', 'expert', s, CLUMSY).c.phase === 'clear').length).toBeLessThan(5);
  });
  it('someone who does nothing never wins', () => {
    for (const level of LEVELS) for (const s of SEEDS.slice(0, 10)) expect(play(level, 'normal', s, { ...PERFECT, lazy: true }, 700).c.phase).not.toBe('clear');
    expect(play('bones', 'normal', 1, { ...PERFECT, lazy: true }).c.phase).toBe('dead');
  });
  it('hammering every pad does not count as rhythm', () => {
    const c = new Crypt('bones', 'normal', makeRng(3, 'x'));
    for (let b = 0; b < 400 && !c.over; b += 0.02) { c.tick(b, 0.58); c.take(); if (Math.round(b * 50) % 6 === 0) for (const p of [0, 1, 2, 3]) c.hit(p, b, 0.58); }
    expect(c.phase).toBe('dead');
  });
  it('a level lasts between one and six minutes', () => {
    for (const level of LEVELS) { const all = SEEDS.slice(0, 20).map((s) => play(level, 'normal', s, DECENT).beats * 0.58); const mean = all.reduce((a, b) => a + b) / all.length; expect(mean).toBeGreaterThan(40); expect(mean).toBeLessThan(360); }
  });
  it('gives the last stair no end, but an end to everyone', () => {
    const { c } = play('endless', 'normal', 2, CLUMSY, 6000);
    expect(c.phase).toBe('dead');
    expect(play('endless', 'normal', 2, PERFECT, 1500).c.cleared).toBeGreaterThan(20);
    expect(play('endless', 'chill', 2, CLUMSY, 4000).c.phase).toBe('clear');
  });
});

describe('rules in detail', () => {
  const at = (c: Crypt, beat: number) => { for (let b = c.from; b < beat; b += 0.05) c.tick(b, 0.5); c.tick(beat, 0.5); };
  it('wards take a blow, hourglass skips an attack, bombs hurt', () => {
    const c = new Crypt('bones', 'normal', makeRng(1, 'x'));
    c.shield = 1; at(c, 12.1);
    expect(c.hearts).toBe(5); expect(c.shield).toBe(0); expect(c.phase).toBe('turn');
    c.items.glass = c.items.bomb = 1;
    c.hit(14, 12.5, 0.5); expect(c.enemy!.frozen).toBe(1);
    at(c, 20.2); expect(c.phase).toBe('turn');
    const hp = c.enemy!.hp; c.hit(13, 20.5, 0.5); expect(c.enemy!.hp).toBeLessThan(hp);
  });
  it('the book cannot be turned in the middle of a tune', () => {
    const c = new Crypt('chapel', 'normal', makeRng(1, 'x'));
    expect(c.turnPage(1, 0)).toBe(true); expect(c.spell).toBe('heal');
    expect(c.turnPage(-1, 0)).toBe(true); expect(c.turnPage(-1, 0)).toBe(true); expect(c.spell).toBe('troll');
  });
});
