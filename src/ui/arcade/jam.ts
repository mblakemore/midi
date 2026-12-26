/** Turns what was played in a game into a pattern on its own tracks in the open project. */
import type { Jam } from '../../arcade/host';
import { toast } from '../../bus';
import { makePattern, makeTrack } from '../../defaults';
import { describeInstrument } from '../../instruments';
import { getState } from '../../store';
import type { NoteEvent, Pattern } from '../../types';

export function jamToStudio(jam: Jam): void {
  const { project, edit, set } = getState();
  const byInstrument = new Map<string, NoteEvent[]>();
  for (const { i = 'kit:808', ...n } of jam.notes) byInstrument.set(i, [...(byInstrument.get(i) ?? []), n as NoteEvent]);
  const pattern: Pattern = makePattern(jam.name, jam.bars);
  edit((p) => {
    for (const [id, notes] of byInstrument) {
      const meta = describeInstrument(id, project);
      const track = p.tracks.find((t) => t.instrumentId === id && t.kind !== 'pads') ?? p.tracks[p.tracks.push(makeTrack({ name: meta.name, kind: meta.kind === 'drumkit' ? 'drum' : 'melodic', instrumentId: id, emoji: meta.emoji, color: meta.color })) - 1];
      pattern.notes[track.id] = [...(pattern.notes[track.id] ?? []), ...notes];
    }
    p.patterns.push(pattern);
    p.bpm = Math.round(jam.bpm);
  });
  set({ patternId: pattern.id });
  toast(jam.name + ' is now a pattern in your project', 'success');
}
