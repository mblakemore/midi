/** Searchable sound list for the inspector. Picking assigns and plays; the small button only plays. */
import { useMemo, useState } from 'react';
import { previewAction } from '../../input/perform';
import { CATALOG, DRUM_PIECES } from '../../sounds/catalog';
import { useStore } from '../../store';
import type { InstrumentMeta, SampleMeta } from '../../types';
import { Icon } from '../common/icons';

const asMeta = (s: SampleMeta): InstrumentMeta => ({ id: s.id, name: s.name, kind: 'sample', category: 'My Sounds', tags: ['mine'], emoji: s.emoji, color: s.color });

export default function SoundPicker({ melodic, value, note, onPick }: { melodic: boolean; value?: string; note?: number; onPick: (id: string, note?: number) => void }) {
  const samples = useStore((s) => s.project.samples);
  const favorites = useStore((s) => s.settings.favorites);
  const recent = useStore((s) => s.settings.recentSounds);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('All');
  const [openKit, setOpenKit] = useState<string | null>(value?.startsWith('kit:') ? value : null);

  const all = useMemo(() => (melodic ? CATALOG.filter((m) => m.kind === 'melodic') : [...samples.map(asMeta), ...CATALOG.filter((m) => m.kind !== 'melodic')]), [melodic, samples]);
  const categories = useMemo(() => {
    const has = (ids: string[]) => all.some((m) => ids.includes(m.id));
    return ['All', ...(has(favorites) ? ['Favourites'] : []), ...(has(recent) ? ['Recent'] : []), ...new Set(all.map((m) => m.category))];
  }, [all, favorites, recent]);
  const list = useMemo(() => {
    const words = query.toLowerCase().split(/\s+/).filter(Boolean);
    const pool = category === 'All' || words.length ? all
      : category === 'Favourites' ? all.filter((m) => favorites.includes(m.id))
      : category === 'Recent' ? recent.flatMap((id) => all.find((m) => m.id === id) ?? [])
      : all.filter((m) => m.category === category);
    return words.length ? pool.filter((m) => { const hay = (m.name + ' ' + m.category + ' ' + m.tags.join(' ')).toLowerCase(); return words.every((w) => hay.includes(w)); }) : pool;
  }, [all, query, category, favorites, recent]);

  const play = (id: string, n: number) => previewAction(melodic ? { type: 'note', instrumentId: id, note: n } : { type: 'sound', instrumentId: id, note: n });
  const row = (m: InstrumentMeta) => {
    const kit = m.kind === 'drumkit';
    const open = kit && openKit === m.id;
    const n = kit ? 36 : melodic ? note ?? 60 : 60;
    return (
      <li key={m.id}>
        <div className={'sc-sound' + (m.id === value ? ' on' : '')}>
          <button type="button" className="sc-sound-main" aria-pressed={kit ? undefined : m.id === value} aria-expanded={kit ? open : undefined}
            onClick={() => { if (kit) setOpenKit(open ? null : m.id); else { onPick(m.id); play(m.id, n); } }}>
            <span aria-hidden="true">{m.emoji}</span><span className="sc-sound-name">{m.name}</span><span className="sj-dim">{kit ? (open ? 'Close' : '16 drums') : m.category}</span>
          </button>
          <button type="button" className="sc-sound-play" aria-label={'Listen to ' + m.name} onClick={() => play(m.id, n)}><Icon name="play" size={16} /></button>
        </div>
        {open && (
          <div className="sc-pieces">
            {DRUM_PIECES.map((d) => (
              <button type="button" key={d.note} aria-pressed={m.id === value && d.note === note} onClick={() => { onPick(m.id, d.note); play(m.id, d.note); }}><span aria-hidden="true">{d.emoji}</span> {d.name}</button>
            ))}
          </div>
        )}
      </li>
    );
  };
  return (
    <div className="sc-picker">
      <input className="sj-input" type="search" placeholder={melodic ? 'Search instruments' : 'Search sounds: duck, whistle, boom'} aria-label="Search sounds" value={query} onChange={(e) => setQuery(e.target.value)} />
      <div className="sc-chips" role="group" aria-label="Categories">
        {categories.map((c) => <button type="button" key={c} className="sc-chip" aria-pressed={!query && c === category} onClick={() => { setCategory(c); setQuery(''); }}>{c}</button>)}
      </div>
      <ul className="sc-sounds">{list.map(row)}</ul>
      {!list.length && <p className="sj-dim sc-none">Nothing matches. Try a shorter word.</p>}
    </div>
  );
}
