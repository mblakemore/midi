import { beforeEach, describe, expect, it } from 'vitest';
import { cleanName, dailyChallenge, isOpen, levelKey, parseArcade, today, useArcade } from './progress';
import { ARCADE } from './registry';

const game = ARCADE[0], [first, second] = game.levels.map((l) => l.id);
beforeEach(() => { localStorage.clear(); useArcade.setState(parseArcade(null)); });
describe('arcade progress', () => {
  it('survives any stored rubbish', () => {
    for (const raw of ['', 'null', '[]', '{"levels":7,"prefs":[],"tickets":"x"}', JSON.stringify({ levels: { [levelKey(game.id, first)]: { stars: 99, scores: [{ score: 'a' }, { score: 5, name: '<b>' }] } }, tickets: 1e99 })]) {
      const s = parseArcade(raw);
      expect(s.prefs.difficulty).toBe('normal'); expect(s.tickets).toBeLessThanOrEqual(1e7);
      for (const l of Object.values(s.levels)) { expect(l.stars).toBeLessThanOrEqual(3); for (const x of l.scores) expect(x.name).toBe('B'); }
    }
  });
  it('keeps the best, opens the next level and pays tickets', () => {
    const a = useArcade.getState();
    expect(isOpen(a, game, second)).toBe(false);
    const r = a.record(game, first, 'normal', { win: true, stars: 2, score: 100 });
    expect(r).toMatchObject({ opened: second, moreStars: true, rank: 1 }); expect(r.tickets).toBeGreaterThan(0);
    expect(isOpen(useArcade.getState(), game, second)).toBe(true);
    expect(a.record(game, first, 'normal', { win: false, stars: 0, score: 40 })).toMatchObject({ newBest: false, rank: 2, opened: null });
    expect(a.record(game, first, 'normal', { win: true, stars: 1, score: 400 }).newBest).toBe(true);
    expect(useArcade.getState().levels[levelKey(game.id, first)]).toMatchObject({ stars: 2, plays: 3, wins: 2 });
    useArcade.getState().sign(game.id, first, 400, 'mike');
    expect(parseArcade(localStorage.getItem('starjam.arcade.v1')).levels[levelKey(game.id, first)].scores[0].name).toBe('MIK');
  });
  it('has one daily challenge per day for everyone', () => {
    expect(dailyChallenge('2026-12-26')).toEqual(dailyChallenge('2026-12-26'));
    expect(new Set(Array.from({ length: 40 }, (_, i) => dailyChallenge('2027-01-' + i).game.id)).size).toBeGreaterThan(5);
    expect(today(new Date(2026, 0, 5))).toBe('2026-01-05'); expect(cleanName('')).toBe('YOU');
  });
  it('has complete, unique cabinets', () => {
    expect(new Set(ARCADE.map((g) => g.id)).size).toBe(10);
    for (const g of ARCADE) { expect(new Set(g.levels.map((l) => l.id)).size).toBe(g.levels.length); expect(g.color).toMatch(/^#[0-9a-f]{6}$/); expect(g.color2).toMatch(/^#[0-9a-f]{6}$/); }
  });
});
