import { describe, expect, it } from 'vitest';
import { contrast } from '../common/color';
import { useStore } from '../../store';
import { applyTheme, currentTheme, makeTheme, recolorPads, THEMES } from './themes';

const backgrounds = ['bg', 'bg-2', 'surface', 'surface-2'];
const check = (t: (typeof THEMES)[number]) => {
  for (const b of backgrounds) {
    for (const f of ['text', 'text-dim', 'accent-text', 'good', 'warn', 'bad']) expect(contrast(t.vars[f], t.vars[b]), t.id + ' ' + f + ' on ' + b).toBeGreaterThanOrEqual(4.5);
    expect(contrast(t.vars['accent-2'], t.vars[b]), t.id + ' focus ring on ' + b).toBeGreaterThanOrEqual(3);
  }
  expect(contrast(t.vars['on-accent'], t.vars.accent), t.id + ' on-accent').toBeGreaterThanOrEqual(4.5);
};

describe('themes', () => {
  it('has at least 12 distinct themes with complete, matching token lists', () => {
    expect(THEMES.length).toBeGreaterThanOrEqual(12);
    expect(new Set(THEMES.map((t) => t.id)).size).toBe(THEMES.length);
    expect(new Set(THEMES.map((t) => t.vars.bg)).size).toBe(THEMES.length);
    const keys = Object.keys(THEMES[0].vars).sort();
    for (const t of THEMES) { expect(Object.keys(t.vars).sort()).toEqual(keys); expect(t.padPalette).toHaveLength(8); expect(t.viz.length).toBeGreaterThanOrEqual(3); expect(t.viz.length).toBeLessThanOrEqual(5); }
  });
  it.each(THEMES.map((t) => [t.id, t] as const))('%s has readable text everywhere', (_id, t) => check(t));
  it('keeps any custom colours readable', () => {
    for (const bg of ['#000000', '#ffffff', '#7f7f7f', '#ff0000', '#00ff88', '#2233ff', '#888800']) for (const accent of ['#000000', '#ffffff', '#808080', '#ff00ff', '#ffee00'])
      check(makeTheme({ id: bg + accent, name: 'x', bg, accent, accent2: accent, pads: THEMES[0].padPalette, viz: THEMES[0].viz }));
  });
  it('applies tokens to the page and remembers the choice', () => {
    applyTheme('riso');
    expect(document.documentElement.style.getPropertyValue('--bg')).toBe('#f6f0e2');
    expect(currentTheme().id).toBe('riso');
    applyTheme('does-not-exist');
    expect(currentTheme().id).toBe('cosmic');
  });
  it('recolours pads in one undoable step and keeps groups', () => {
    const before = useStore.getState().project.pads;
    recolorPads(THEMES[2]);
    const after = useStore.getState().project.pads;
    expect(after[0].color).toBe(after[1].color);
    expect(after.every((p) => THEMES[2].padPalette.includes(p.color))).toBe(true);
    useStore.getState().undo();
    expect(useStore.getState().project.pads).toEqual(before);
  });
});
