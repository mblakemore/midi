import { describe, expect, it } from 'vitest';
import { cleanName } from '../../arcade/progress';
import { ARCADE } from '../../arcade/registry';
import { CABINET_PADS, cabinetAt, hallColor, levelPads, OPEN_PAD, PRIZES, SHELF_PAD, TODAY_PADS } from './cabinets';
import { ERASE_PAD, entryLooks, LETTERS, NEXT_PAD, startEntry, tap } from './initials';

const type = (...steps: [pad: number, at: number][]) => steps.reduce((e, [pad, at]) => tap(e, pad, at), startEntry('YOU'));
describe('initials on the pads', () => {
  it('replace the old name, step through letters and move on with another pad', () => {
    expect(type([13, 0]).text).toBe('D');
    expect(type([13, 0], [13, 300], [13, 600]).text).toBe('F'); expect(type([13, 0], [13, 300], [13, 600], [13, 900]).text).toBe('D');
    expect(type([8, 0], [14, 200], [14, 400], [14, 600]).text).toBe('MI');
  });
  it('write the same letter twice after a pause or with Next', () => { expect(type([12, 0], [12, 1500]).text).toBe('AA'); expect(type([12, 0], [NEXT_PAD, 100], [12, 200]).text).toBe('AA'); });
  it('stop at three and erase', () => { const e = type([12, 0], [13, 1], [14, 2], [15, 3]); expect(e.text).toBe('ADG'); expect(tap(e, ERASE_PAD, 9).text).toBe('AD'); expect(type([ERASE_PAD, 0]).text).toBe(''); });
  it('offer only letters the score table accepts, and every letter and digit', () => {
    const all = Object.values(LETTERS).join(''); expect(new Set(all).size).toBe(38);
    for (const c of all) expect(cleanName(c + c + c)).toBe(c + c + c);
    expect(Object.keys(entryLooks(startEntry('YOU')))).toHaveLength(15);
  });
});
describe('the hall on the pads', () => {
  it('has one pad per cabinet and no pad with two meanings', () => {
    expect(CABINET_PADS).toHaveLength(ARCADE.length); const all = [...CABINET_PADS, ...TODAY_PADS, OPEN_PAD, SHELF_PAD]; expect(new Set(all).size).toBe(all.length);
    ARCADE.forEach((g, i) => { expect(cabinetAt(CABINET_PADS[i])).toBe(g); expect(hallColor(CABINET_PADS[i])).toBe(g.color); }); expect(hallColor(1)).toBeNull();
  });
  it('finds a pad for every level, away from the action pads', () => { for (const g of ARCADE) { const pads = levelPads(g.levels.length); expect(pads.length).toBeGreaterThanOrEqual(g.levels.length); for (const p of pads) expect(p).toBeGreaterThan(3); } });
  it('prizes come in rising order', () => PRIZES.forEach((p, i) => expect(p.at).toBeGreaterThan(PRIZES[i - 1]?.at ?? 0)));
});
