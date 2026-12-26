/** Pick what a track plays. Every tap switches the sound straight away, so it can be tried while the music runs. */
import { useMemo, useRef, useState } from 'react';
import { previewAction } from '../../input/perform';
import { describeInstrument } from '../../instruments';
import { KITS, ONESHOTS, SYNTHS } from '../../sounds/catalog';
import { getState, useStore } from '../../store';
import type { InstrumentMeta, Track } from '../../types';
import { Button, Dialog } from '../common';
import { gesture } from './state';

export default function InstrumentDialog({ track, onClose }: { track: Track; onClose: () => void }) {
  const samples = useStore((s) => s.project.samples), favorites = useStore((s) => s.settings.favorites);
  const [query, setQuery] = useState(''), [cat, setCat] = useState('');
  const apply = useRef(gesture()), stop = useRef<(() => void) | null>(null);
  const all = useMemo<InstrumentMeta[]>(() => (track.kind === 'drum' ? KITS : [...SYNTHS, ...samples.map((s) => describeInstrument(s.id, getState().project)), ...ONESHOTS]), [track.kind, samples]);
  const cats = [...new Set(all.map((m) => m.category))], q = query.trim().toLowerCase();
  const seen = all.filter((m) => (!cat || (cat === '★' ? favorites.includes(m.id) : m.category === cat)) && (!q || (m.name + ' ' + m.category + ' ' + m.tags.join(' ')).toLowerCase().includes(q)));
  const pick = (m: InstrumentMeta) => {
    apply.current((p) => { const t = p.tracks.find((x) => x.id === track.id); if (t) { t.instrumentId = m.id; t.emoji = m.emoji; } });
    stop.current?.();
    if (!getState().playing) stop.current = previewAction(m.kind === 'drumkit' ? { type: 'sound', instrumentId: m.id, note: 38 } : { type: 'note', instrumentId: m.id, note: m.category === 'Bass' ? 36 : 60 });
  };
  const groups = cats.map((c) => ({ c, list: seen.filter((m) => m.category === c) })).filter((g) => g.list.length);
  return (
    <Dialog title={'Sound for ' + track.name} onClose={onClose} width={860}>
      <div className="st-inst">
        <input className="sj-input" type="search" placeholder="Search sounds" aria-label="Search sounds" value={query} onChange={(e) => setQuery(e.target.value)} />
        {cats.length > 1 && (
          <div className="st-chips" role="group" aria-label="Categories">
            <Button small on={!cat} onClick={() => setCat('')}>All</Button>
            {favorites.some((f) => all.some((m) => m.id === f)) && <Button small on={cat === '★'} onClick={() => setCat('★')}>★ Favourites</Button>}
            {cats.map((c) => <Button small key={c} on={cat === c} onClick={() => setCat(c)}>{c}</Button>)}
          </div>
        )}
        <div className="st-inst-list">
          {groups.map((g) => (
            <section key={g.c}>{cats.length > 1 && <h3>{g.c}</h3>}
              <div className="st-inst-grid">
                {g.list.map((m) => <button type="button" key={m.id} aria-pressed={m.id === track.instrumentId} style={{ ['--c' as string]: m.color }} onClick={() => pick(m)}><span aria-hidden="true">{m.emoji}</span><b>{m.name}</b></button>)}
              </div>
            </section>
          ))}
          {!groups.length && <p className="sj-empty">No sounds match. Try a shorter word.</p>}
        </div>
        <div className="st-inst-foot"><span className="sj-dim">Tap to switch. It plays right away, even in a running loop.</span><Button variant="primary" onClick={onClose}>Done</Button></div>
      </div>
    </Dialog>
  );
}
