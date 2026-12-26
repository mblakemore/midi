/** What the library lists, how it searches, and what "use this sound" means for pads and tracks. */
import { toast } from '../../bus';
import { DRUM_PIECES, KITS, ONESHOTS, SYNTHS } from '../../sounds/catalog';
import { makeTrack } from '../../defaults';
import { describeInstrument } from '../../instruments';
import { getState } from '../../store';
import type { InstrumentKind, InstrumentMeta, PadAction, PadConfig, Project, SampleMeta, Track } from '../../types';

export interface Entry { key: string; id: string; /** set for one piece of a kit */ note?: number; name: string; sub: string; emoji: string; color: string; category: string; kind: InstrumentKind; words: string }

const fromMeta = (m: InstrumentMeta, sub = m.tags.join(', ')): Entry =>
  ({ key: m.id, id: m.id, name: m.name, sub, emoji: m.emoji, color: m.color, category: m.category, kind: m.kind, words: (m.tags.join(' ') + ' ' + m.category).toLowerCase() });

export const ALL: Entry[] = [...KITS, ...SYNTHS, ...ONESHOTS].map((m) => fromMeta(m, m.kind === 'drumkit' ? '16 drums · ' + m.tags.join(', ') : undefined));
export const CATEGORIES: { name: string; color: string }[] = [...new Map(ALL.map((e) => [e.category, { name: e.category, color: e.color }])).values()];
export const kitPieces = (kit: { id: string; name: string; color: string }): Entry[] => DRUM_PIECES.map((p) =>
  ({ key: kit.id + '/' + p.note, id: kit.id, note: p.note, name: p.name, sub: kit.name, emoji: p.emoji, color: kit.color, category: 'Drum Kits', kind: 'drumkit' as const, words: (kit.name + ' ' + p.key + ' drum').toLowerCase() }));
/** Single drums only turn up in searches. */
const PIECES: Entry[] = KITS.flatMap(kitPieces);

export const sampleEntry = (s: SampleMeta): Entry =>
  ({ key: s.id, id: s.id, name: s.name, sub: s.duration.toFixed(1) + ' s recording', emoji: s.emoji, color: s.color, category: 'My Sounds', kind: 'sample', words: 'my sounds recording mine' });

/** Every word must match somewhere. Names beat tags, and starts beat middles. */
export function searchSounds(query: string, samples: Entry[]): Entry[] {
  const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
  const scored: { e: Entry; score: number; i: number }[] = [];
  [...samples, ...ALL, ...PIECES].forEach((e, i) => {
    const name = e.name.toLowerCase();
    let score = 0;
    for (const t of terms) {
      const s = name === t ? 6 : name.startsWith(t) ? 5 : name.includes(' ' + t) ? 4 : name.includes(t) ? 3 : e.words.includes(' ' + t) || e.words.startsWith(t) ? 2 : e.words.includes(t) ? 1 : 0;
      if (!s) return;
      score += s;
    }
    scored.push({ e, score: score - (e.note !== undefined ? 0.5 : 0), i });
  });
  return scored.sort((a, b) => b.score - a.score || a.i - b.i).slice(0, 80).map((s) => s.e);
}

export const defaultNote = (e: Pick<Entry, 'category'>): number => (e.category === 'Bass' ? 36 : 60);
export const padName = (pad: number): string => 'ABC'[Math.floor(pad / 16)] + ((pad % 16) + 1);

export function padActionFor(e: Entry, note?: number): PadAction {
  if (e.kind === 'melodic') return { type: 'note', instrumentId: e.id, note: note ?? defaultNote(e) };
  return { type: 'sound', instrumentId: e.id, note: e.kind === 'drumkit' ? e.note ?? 36 : 60 };
}
/** A fresh sound drops the old label and emoji, so the pad shows what it plays now. Colour, volume and sends stay. */
const padPatch = (e: Entry, note?: number): Partial<PadConfig> => ({
  action: padActionFor(e, note), label: undefined, emoji: undefined, pitch: 0, reverse: false,
  mode: e.kind === 'melodic' ? 'gate' : 'oneshot', chokeGroup: (e.note !== undefined && DRUM_PIECES.find((p) => p.note === e.note)?.choke) || 0,
});
/** note omitted: a pad that already plays a melody note keeps that note. */
export function putOnPad(pad: number, e: Entry, note?: number): void {
  const old = getState().project.pads[pad].action;
  getState().editPad(pad, padPatch(e, note ?? (old.type === 'note' ? old.note : undefined)));
}
export function putKitOnBank(bank: number, kitId: string): void {
  getState().edit((p) => {
    kitPieces({ id: kitId, name: '', color: '' }).forEach((e, i) => { Object.assign(p.pads[bank * 16 + i], padPatch(e)); });
  });
}

export const fitsTrack = (kind: InstrumentKind, t: Track): boolean => (t.kind === 'pads' ? false : (kind === 'drumkit') === (t.kind === 'drum'));
/** Changes the track's sound, or adds a new track when the kinds do not match. Returns the track's name. */
export function putOnTrack(e: Entry, trackId: string): string {
  const s = getState(), t = s.project.tracks.find((x) => x.id === trackId);
  const meta = describeInstrument(e.id, s.project);
  if (t && fitsTrack(e.kind, t)) { s.editTrack(t.id, { instrumentId: e.id, emoji: meta.emoji }); return t.name; }
  const track = makeTrack({ name: meta.name, kind: e.kind === 'drumkit' ? 'drum' : 'melodic', instrumentId: e.id, emoji: meta.emoji, color: meta.color });
  s.edit((p: Project) => { p.tracks.push(track); });
  s.set({ trackId: track.id });
  return track.name;
}

/** Toast action that undoes the edit just made, and only that one. */
export function undoThis() {
  const after = getState().project;
  return { label: 'Undo', run: () => { if (getState().project === after) getState().undo(); else toast('You have changed other things since. Use the undo button to step back.'); } };
}

export function toggleFavorite(id: string): void {
  const { settings, setSettings } = getState();
  setSettings({ favorites: settings.favorites.includes(id) ? settings.favorites.filter((x) => x !== id) : [...settings.favorites, id] });
}
export function noteRecent(id: string): void {
  const { settings, setSettings } = getState();
  if (settings.recentSounds[0] !== id) setSettings({ recentSounds: [id, ...settings.recentSounds.filter((x) => x !== id)].slice(0, 24) });
}
