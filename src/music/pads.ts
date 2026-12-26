/** Keep the pads in tune with the project they belong to. */
import { getMeta } from '../sounds/catalog';
import type { Project } from '../types';
import { diatonicChords, scaleNotes } from './theory';

/** Kit pads switch to the new kit. Each bank's single-note pads become a run up the project's scale, in the same order and register. */
export function retunePads(draft: Project, kitId: string, leadId: string): void {
  for (let bank = 0; bank < 3; bank++) {
    const pads = draft.pads.slice(bank * 16, bank * 16 + 16);
    for (const pad of pads) if (pad.action.type === 'sound' && getMeta(pad.action.instrumentId)?.kind === 'drumkit') pad.action.instrumentId = kitId;
    const chords = pads.filter((pad) => pad.action.type === 'chord');
    if (chords.length) {
      const roots = chords.map((pad) => (pad.action.type === 'chord' ? pad.action.root : 60));
      const family = diatonicChords(draft.key, draft.scale, Math.floor(Math.min(...roots) / 12) * 12);
      chords.forEach((pad, i) => {
        const next = family[i % family.length];
        if (pad.action.type !== 'chord' || !next) return;
        pad.action.root = next.root + 12 * Math.floor(i / family.length);
        pad.action.quality = next.quality;
        delete pad.label; // the old name belongs to the old key
      });
    }
    const notes = pads.flatMap((pad) => (pad.action.type === 'note' ? [pad.action] : []));
    if (!notes.length) continue;
    const floor = Math.min(60, Math.floor(Math.min(...notes.map((a) => a.note)) / 12) * 12);
    const run = scaleNotes(draft.key, draft.scale, floor, notes.length);
    [...notes].sort((a, b) => a.note - b.note).forEach((a, i) => { a.note = run[i] ?? a.note; a.instrumentId = leadId; });
  }
}
