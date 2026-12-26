import { describe, expect, it } from 'vitest';
import { createProject, makePad } from '../defaults';
import { retunePads } from './pads';
import { CHORDS, inScale } from './theory';

describe('retunePads', () => {
  it('moves chord pads into the new key and drops their old names', () => {
    const p = createProject();
    for (let i = 0; i < 10; i++) p.pads[16 + i] = makePad({ type: 'chord', instrumentId: 'synth:organ', root: 60 + i, quality: 'aug' }, '#ffffff', { label: 'Old' });
    p.key = 3; p.scale = 'major';
    retunePads(p, 'kit:909', 'synth:flute');
    const chords = p.pads.slice(16, 26);
    for (const pad of chords) {
      if (pad.action.type !== 'chord') throw new Error('chord pad changed type');
      const { root, quality } = pad.action;
      expect(CHORDS[quality].steps.every((s) => inScale(root + s, 3, 'major'))).toBe(true);
      expect(pad.label).toBeUndefined();
    }
    const roots = chords.map((pad) => (pad.action.type === 'chord' ? pad.action.root : 0));
    expect(roots).toEqual([...roots].sort((a, b) => a - b));
  });
});
