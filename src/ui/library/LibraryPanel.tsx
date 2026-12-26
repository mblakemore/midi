import { useDeferredValue, useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { toast } from '../../bus';
import { noteName } from '../../music/theory';
import { cleanText } from '../../persist/validate';
import { useStore } from '../../store';
import type { SampleMeta } from '../../types';
import { Button, Icon } from '../common';
import { setInstrumentDrag } from '../common/dnd';
import { audition, stopAudition } from './audition';
import { pickAudioFile } from './intake';
import { PadPicker } from './PadPicker';
import { ALL, CATEGORIES, defaultNote, fitsTrack, kitPieces, noteRecent, padName, putKitOnBank, putOnPad, putOnTrack, sampleEntry, searchSounds, toggleFavorite, undoThis, type Entry } from './sounds';
import './library.css';

type Filter = 'all' | 'favorites' | 'recent' | 'mine' | (string & {});
const TABS: { id: Filter; label: string }[] = [{ id: 'all', label: 'All' }, { id: 'favorites', label: 'Favourites' }, { id: 'recent', label: 'Recent' }, { id: 'mine', label: 'Mine' }];

export default function LibraryPanel() {
  const [query, setQuery] = useState('');
  const search = useDeferredValue(query.trim());
  const [filter, setFilter] = useState<Filter>('all');
  const [selected, setSelected] = useState<Entry | null>(null);
  const [openKit, setOpenKit] = useState<string | null>(null);
  const samples = useStore((s) => s.project.samples);
  const favorites = useStore((s) => s.settings.favorites);
  const set = useStore((s) => s.set);
  // Frozen while the tab is open, so rows do not jump about as you listen.
  const [recent, setRecent] = useState<string[]>([]);
  const list = useRef<HTMLDivElement>(null);

  useEffect(() => stopAudition, []);
  useEffect(() => { list.current?.scrollTo(0, 0); }, [search, filter]);

  const mine = useMemo(() => samples.map(sampleEntry), [samples]);
  const entries = useMemo(() => {
    if (search) return searchSounds(search, mine);
    const every = [...mine, ...ALL];
    if (filter === 'all') return every;
    if (filter === 'favorites') return every.filter((e) => favorites.includes(e.id));
    if (filter === 'recent') return recent.flatMap((id) => every.find((e) => e.id === id) ?? []);
    if (filter === 'mine') return mine;
    return ALL.filter((e) => e.category === filter);
  }, [search, filter, mine, favorites, recent]);

  const choose = (e: Entry) => { setSelected(e); noteRecent(e.id); void audition(e); };
  const show = (f: Filter) => { if (f === 'recent') setRecent(useStore.getState().settings.recentSounds); setFilter(f); setQuery(''); };

  const onArrows = (e: KeyboardEvent) => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    const rows = [...(list.current?.querySelectorAll<HTMLElement>('.lib-hit') ?? [])];
    const at = rows.indexOf(document.activeElement as HTMLElement);
    const next = rows[at < 0 ? 0 : at + (e.key === 'ArrowDown' ? 1 : -1)];
    if (next) { e.preventDefault(); next.focus(); }
  };

  const grouped = filter === 'all' && !search;
  let heading = '';
  const rows: ReactNode[] = [];
  for (const e of entries) {
    if (grouped && e.category !== heading) { heading = e.category; rows.push(<h3 key={'h:' + heading} className="lib-heading">{heading}</h3>); }
    const sample = e.kind === 'sample' ? samples.find((s) => s.id === e.id) : undefined;
    rows.push(<Row key={e.key} entry={e} selected={selected?.key === e.key} favorite={favorites.includes(e.id)} onChoose={choose} sample={filter === 'mine' ? sample : undefined}
      kitOpen={e.kind === 'drumkit' && e.note === undefined ? openKit === e.id : undefined} onKit={() => setOpenKit(openKit === e.id ? null : e.id)} />);
    if (openKit === e.id && e.note === undefined) rows.push(
      <div key={e.key + ':pieces'} className="lib-pieces" role="group" aria-label={e.name + ' drums'}>
        {/* Same layout as the pads: kick bottom left. */}
        {[12, 13, 14, 15, 8, 9, 10, 11, 4, 5, 6, 7, 0, 1, 2, 3].map((i) => kitPieces(e)[i]).map((p) => (
          <div key={p.key} role="button" tabIndex={0} className="lib-hit lib-piece" aria-pressed={selected?.key === p.key} draggable
            onDragStart={(ev) => setInstrumentDrag(ev.dataTransfer, p.id, p.note)} onClick={() => choose(p)} onKeyDown={(ev) => press(ev, () => choose(p))}>
            <span>{p.emoji}</span>{p.name}
          </div>
        ))}
      </div>);
  }

  return (
    <div className="lib" onKeyDown={onArrows}>
      <header className="lib-head">
        <h2>Sounds</h2>
        <Button small onClick={() => set({ dialog: 'sampler' })}><Icon name="mic" size={16} />Record</Button>
        <Button variant="ghost" icon aria-label="Close sound library" onClick={() => set({ libraryOpen: false })}><Icon name="close" /></Button>
      </header>
      <div className="lib-search">
        <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5" /><path d="m15.5 15.5 5 5" /></svg>
        <input className="sj-input" type="search" placeholder="Search: laser, bass, silly…" aria-label="Search sounds" value={query} onChange={(e) => setQuery(e.target.value)} />
      </div>
      <div className="lib-tabs" role="group" aria-label="Show">
        {TABS.map((t) => <button type="button" key={t.id} aria-pressed={!search && filter === t.id} onClick={() => show(t.id)}>{t.label}</button>)}
      </div>
      <div className="lib-chips" role="group" aria-label="Categories">
        {CATEGORIES.map((c) => (
          <button type="button" key={c.name} style={{ ['--c' as string]: c.color }} aria-pressed={!search && filter === c.name} onClick={() => show(filter === c.name ? 'all' : c.name)}>{c.name}</button>
        ))}
      </div>
      <div className="lib-list" ref={list}>
        {filter === 'mine' && !search && (
          <div className="lib-make">
            <Button onClick={() => set({ dialog: 'sampler' })}><Icon name="mic" size={18} />Record</Button>
            <Button onClick={() => pickAudioFile(() => set({ dialog: 'sampler' }))}><Icon name="upload" size={18} />Import audio</Button>
          </div>
        )}
        {rows}
        {!entries.length && <Empty filter={search ? 'search' : filter} query={search} onAll={() => show('all')} />}
      </div>
      {selected && <Dock key={selected.key} entry={selected} onClose={() => setSelected(null)} />}
    </div>
  );
}

/** Enter and Space for elements that act as buttons but must stay draggable (Firefox will not drag real buttons). */
const press = (e: KeyboardEvent, run: () => void) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (!e.repeat) run(); } };

function Row({ entry: e, selected, favorite, onChoose, kitOpen, onKit, sample }: {
  entry: Entry; selected: boolean; favorite: boolean; onChoose: (e: Entry) => void; kitOpen?: boolean; onKit: () => void; sample?: SampleMeta;
}) {
  const [renaming, setRenaming] = useState(false);
  if (sample && renaming) return <Rename sample={sample} onDone={() => setRenaming(false)} />;
  return (
    <div className={'lib-row' + (selected ? ' on' : '')} style={{ ['--c' as string]: e.color }}>
      <div role="button" tabIndex={0} className="lib-hit" aria-pressed={selected} draggable onDragStart={(ev) => setInstrumentDrag(ev.dataTransfer, e.id, e.note)}
        onClick={() => onChoose(e)} onKeyDown={(ev) => press(ev, () => onChoose(e))}>
        <span className="lib-tile" key={selected ? 'on' : 'off'}>{e.emoji}</span>
        <span className="lib-text"><b>{e.name}</b><small>{e.sub}</small></span>
      </div>
      {sample && <>
        <Button variant="ghost" icon aria-label={'Rename ' + e.name} onClick={() => setRenaming(true)}><Icon name="edit" size={17} /></Button>
        <Button variant="ghost" icon aria-label={'Remove ' + e.name} onClick={() => removeSample(sample)}><Icon name="trash" size={17} /></Button>
      </>}
      {kitOpen !== undefined && <Button variant="ghost" icon aria-expanded={kitOpen} aria-label={'Show drums in ' + e.name} onClick={onKit}><Icon name={kitOpen ? 'up' : 'down'} size={18} /></Button>}
      <button type="button" className={'lib-star' + (favorite ? ' on' : '')} aria-pressed={favorite} aria-label={'Favourite ' + e.name} onClick={() => toggleFavorite(e.id)}>
        <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="m12 3.6 2.6 5.3 5.8.8-4.2 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8-4.2-4.1 5.8-.8z" /></svg>
      </button>
    </div>
  );
}

function Rename({ sample, onDone }: { sample: SampleMeta; onDone: () => void }) {
  const [name, setName] = useState(sample.name);
  const save = () => {
    const clean = cleanText(name, 40, sample.name);
    if (clean !== sample.name) useStore.getState().edit((p) => { const s = p.samples.find((x) => x.id === sample.id); if (s) s.name = clean; });
    onDone();
  };
  return (
    <form className="lib-row lib-rename" onSubmit={(e) => { e.preventDefault(); save(); }}>
      <input className="sj-input" autoFocus aria-label="Sound name" maxLength={40} value={name} onChange={(e) => setName(e.target.value)} onFocus={(e) => e.target.select()}
        onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); onDone(); } }} />
      <Button type="submit" variant="primary">Save</Button>
    </form>
  );
}

function removeSample(sample: SampleMeta): void {
  const { project, edit } = useStore.getState();
  const uses = project.pads.filter((p) => 'instrumentId' in p.action && p.action.instrumentId === sample.id).length;
  edit((p) => { p.samples = p.samples.filter((x) => x.id !== sample.id); });
  toast('Removed "' + sample.name + '"' + (uses ? ', which was on ' + uses + (uses === 1 ? ' pad' : ' pads') : '') + '.', 'info', {
    label: 'Undo', run: () => useStore.getState().edit((p) => { if (!p.samples.some((x) => x.id === sample.id)) p.samples.push(sample); }),
  });
}

function Empty({ filter, query, onAll }: { filter: string; query: string; onAll: () => void }) {
  const text: Record<string, [string, string]> = {
    search: ['Nothing called "' + query + '"', 'Try a simpler word, like drum, bell or cat.'],
    favorites: ['No favourites yet', 'Tap the star beside any sound to keep it here.'],
    recent: ['Nothing played yet', 'Sounds you listen to turn up here.'],
    mine: ['Make your own sounds', 'Say something silly, clap, or bang a pan. Then play it on a pad.'],
  };
  const [title, hint] = text[filter] ?? ['Nothing here', ''];
  return <div className="lib-empty"><b>{title}</b><p>{hint}</p>{filter !== 'mine' && <Button small onClick={onAll}>Browse all sounds</Button>}</div>;
}

/** What to do with the chosen sound. */
function Dock({ entry: e, onClose }: { entry: Entry; onClose: () => void }) {
  const selection = useStore((s) => s.selection);
  const track = useStore((s) => s.project.tracks.find((t) => t.id === s.trackId));
  const storeBank = useStore((s) => s.bank);
  const [choosing, setChoosing] = useState(false);
  const [note, setNote] = useState<number>();
  const wholeKit = e.kind === 'drumkit' && e.note === undefined;
  const pad = selection?.kind === 'pad' ? selection.pad : null;

  const assign = (i: number) => { putOnPad(i, e, note); noteRecent(e.id); toast(e.name + ' is on pad ' + padName(i) + '.', 'success', undoThis()); };
  const target = track && fitsTrack(e.kind, track) ? track : null;

  return (
    <section className="lib-dock" aria-label={'Use ' + e.name} style={{ ['--c' as string]: e.color }}>
      <div className="lib-dock-top">
        <span className="lib-tile">{e.emoji}</span>
        <span className="lib-text"><b>{e.name}</b><small>{e.note !== undefined ? e.sub : e.kind === 'melodic' ? 'Note ' + noteName(note ?? defaultNote(e)) : e.category}</small></span>
        <Button icon aria-label={'Play ' + e.name} onClick={() => void audition(e, note)}><Icon name="play" /></Button>
        <Button variant="ghost" icon aria-label="Done with this sound" onClick={onClose}><Icon name="close" size={18} /></Button>
      </div>
      {e.kind === 'melodic' && <Keys note={note ?? defaultNote(e)} onNote={(n) => { setNote(n); void audition(e, n); }} />}
      {choosing && <PadPicker pad={pad} onPick={assign} />}
      <div className="lib-actions">
        {wholeKit
          ? <Button variant="primary" onClick={() => { putKitOnBank(storeBank, e.id); toast(e.name + ' is on bank ' + 'ABC'[storeBank] + '.', 'success', undoThis()); }}>Fill bank {'ABC'[storeBank]}</Button>
          : pad !== null && !choosing
            ? <Button variant="primary" onClick={() => assign(pad)}>Put on pad {padName(pad)}</Button>
            : <Button variant={choosing ? undefined : 'primary'} onClick={() => setChoosing(!choosing)}>{choosing ? 'Done' : 'Put on a pad'}</Button>}
        {!wholeKit && pad !== null && !choosing && <Button icon aria-label="Choose another pad" onClick={() => setChoosing(true)}><Icon name="pads" /></Button>}
        {e.note === undefined && (
          <Button className="lib-track" onClick={() => { const name = putOnTrack(e, track?.id ?? ''); toast(target ? name + ' now plays ' + e.name + '.' : 'Added a new track: ' + name + '.', 'success', undoThis()); }}>
            {target ? <><i style={{ background: target.color }} /><span>Use for {target.name}</span></> : <><Icon name="plus" size={16} /><span>New track</span></>}
          </Button>
        )}
      </div>
    </section>
  );
}

const WHITE = [0, 2, 4, 5, 7, 9, 11], BLACK: [step: number, after: number][] = [[1, 1], [3, 2], [6, 4], [8, 5], [10, 6]];
/** One octave of piano keys to pick which note goes on the pad. */
function Keys({ note, onNote }: { note: number; onNote: (n: number) => void }) {
  const base = Math.floor(note / 12) * 12;
  const key = (step: number, cls: string, left?: string) => (
    <button type="button" key={step} className={cls} style={left ? { left } : undefined} aria-label={noteName(base + step)} aria-pressed={note === base + step} onClick={() => onNote(base + step)}>{step === 0 ? noteName(base) : ''}</button>
  );
  return (
    <div className="lib-keys" role="group" aria-label="Note">
      <Button icon variant="ghost" aria-label="Octave down" disabled={base <= 12} onClick={() => onNote(note - 12)}><Icon name="left" /></Button>
      <div>{WHITE.map((s) => key(s, 'w'))}{BLACK.map(([s, after]) => key(s, 'b', (after / 7) * 100 + '%'))}</div>
      <Button icon variant="ghost" aria-label="Octave up" disabled={base >= 96} onClick={() => onNote(note + 12)}><Icon name="right" /></Button>
    </div>
  );
}
