import { describe, expect, it } from 'vitest';
import { makePad } from '../../defaults';
import { ARCADE } from '../../arcade/registry';
import { nearestLed, validLights } from '../../midi/padLights';
import { CABINET_PADS } from '../arcade/cabinets';
import { THEMES } from '../shell/themes';
import { DESIGNS, fromPads, fromTheme, parseStored, shuffled } from './lightDesigns';

describe('light designs', () => {
  it('are all storable, and a hit always shows', () => {
    const all = [...DESIGNS.map((d) => [d.id, d.lights] as const), ...THEMES.map((t) => [t.id, fromTheme(t)] as const), ...Array.from({ length: 40 }, (_, i) => ['shuffle ' + i, shuffled()] as const)];
    for (const [id, l] of all) { expect(validLights(l), id).toBe(true); l.idle.forEach((c, i) => expect(l.hit[i], id + ' pad ' + i).not.toBe(c)); }
  });
  it('themes look different from each other', () => expect(new Set(THEMES.map((t) => JSON.stringify(fromTheme(t)))).size).toBeGreaterThanOrEqual(THEMES.length - 2));
  it('follows the pads on screen and leaves empty ones dark', () => {
    const pads = Array.from({ length: 48 }, () => makePad());
    pads[5] = makePad({ type: 'command', command: 'play' }, '#25e06a');
    const l = fromPads(pads); expect([l.idle[5], l.hit[5], l.idle[6]]).toEqual([2, 7, 0]);
  });
  it('arcade shows the colour of every cabinet, in every bank', () => {
    const l = DESIGNS.find((d) => d.id === 'arcade')!.lights;
    ARCADE.forEach((g, i) => { for (const bank of [0, 16, 32]) expect(l.idle[bank + CABINET_PADS[i]], g.id).toBe(nearestLed(g.color)); });
    expect(l.idle[1]).toBe(0); expect(new Set(l.idle).size).toBeGreaterThan(4);
  });
  it('survives damaged storage', () => {
    expect(parseStored('{oops')).toEqual({ draft: null, saved: [] });
    expect(parseStored(JSON.stringify({ draft: { idle: [9], hit: [] }, saved: [null, { id: 'a', name: 'b', lights: DESIGNS[0].lights }] })).saved).toHaveLength(1);
  });
});
