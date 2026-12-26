import { describe, expect, it } from 'vitest';
import { createProject, DEFAULT_PALETTE } from '../../defaults';
import { chordNotes, inScale } from '../../music/theory';
import { getMeta } from '../../sounds/catalog';
import type { ScaleId } from '../../types';
import { buildLayout, fillColor, keyChords, LAYOUTS, SFX_SETS, type FillId } from './layouts';

const o = { kitId: 'kit:909', instrumentId: 'synth:organ', sfx: 'Best of', palette: DEFAULT_PALETTE };
describe('layouts', () => {
  it('always give sixteen valid pads', () => {
    for (const l of LAYOUTS) {
      const pads = buildLayout(l.id, createProject(), o);
      expect(pads, l.id).toHaveLength(16);
      for (const p of pads) { expect(p.color).toMatch(/^#[0-9a-f]{6}$/i); if ('instrumentId' in p.action) expect(getMeta(p.action.instrumentId), JSON.stringify(p.action)).toBeTruthy(); }
    }
    for (const sfx of SFX_SETS) expect(buildLayout('sfx', createProject(), { ...o, sfx })).toHaveLength(16);
  });
  it('stay in key', () => {
    for (const scale of ['minorPentatonic', 'blues', 'hirajoshi', 'major'] as ScaleId[]) {
      const p = { ...createProject(), key: 2, scale };
      for (const pad of buildLayout('scale', p, o)) if (pad.action.type === 'note') expect(inScale(pad.action.note, 2, scale)).toBe(true);
      expect(keyChords(p).length).toBeGreaterThan(0);
    }
    for (const c of keyChords({ key: 0, scale: 'major' })) for (const n of chordNotes(c.root, c.quality)) expect(inScale(n, 0, 'major')).toBe(true);
  });
  it('fills colours', () => {
    const p = createProject();
    for (const id of ['palette', 'rows', 'rainbow', 'category', 'hardware'] as FillId[]) p.pads.forEach((pad, i) => expect(fillColor(id, i, pad, DEFAULT_PALETTE), id).toMatch(/^#[0-9a-f]{6}$/i));
  });
});
