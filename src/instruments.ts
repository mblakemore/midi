import { getMeta } from './sounds/catalog';
import type { InstrumentMeta, Project } from './types';
/** Metadata for any instrument id, including the user's own recordings. Never undefined. */
export function describeInstrument(id: string, project: Project): InstrumentMeta {
  const meta = getMeta(id);
  if (meta) return meta;
  const s = project.samples.find((x) => x.id === id);
  if (s) return { id, name: s.name, kind: 'sample', category: 'My Sounds', tags: ['mine'], emoji: s.emoji, color: s.color };
  return { id, name: 'Missing sound', kind: 'oneshot', category: 'Missing', tags: [], emoji: '❓', color: '#64748b' };
}
