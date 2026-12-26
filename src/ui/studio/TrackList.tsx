/** Tracks: a column on wide screens, a strip of chips with one control row on narrow ones. */
import { useEffect, useRef, useState } from 'react';
import { bus } from '../../bus';
import { DEFAULT_PALETTE, makeTrack, uid } from '../../defaults';
import { describeInstrument } from '../../instruments';
import { getState, useStore } from '../../store';
import type { Track } from '../../types';
import { Button, Icon } from '../common';
import { canDrop, readDrop } from '../common/dnd';
import InstrumentDialog from './InstrumentDialog';
import { cloneNotes, nextName } from './notes';
import { NameField, Popover, Swatches } from './parts';
import { editWithToast } from './state';

export function addTrack(kind: 'drum' | 'melodic', instrumentId?: string): string {
  const { project, edit, set } = getState(), id = instrumentId ?? (kind === 'drum' ? 'kit:909' : 'synth:marimba'), meta = describeInstrument(id, project);
  const names = project.tracks.map((t) => t.name), base = kind === 'drum' ? 'Drums' : meta.name;
  const free = DEFAULT_PALETTE.find((c) => !project.tracks.some((t) => t.color === c)) ?? DEFAULT_PALETTE[project.tracks.length % 8];
  const track = makeTrack({ name: names.includes(base) ? nextName(base, names) : base, kind, instrumentId: id, emoji: meta.emoji, color: free, reverb: kind === 'drum' ? 0.05 : 0.15 });
  edit((p) => { const pads = p.tracks.findIndex((t) => t.kind === 'pads'); p.tracks.splice(pads < 0 ? p.tracks.length : pads, 0, track); });
  set({ trackId: track.id });
  return track.id;
}

/** A dropped sound goes on the track when it fits, otherwise it gets a track of its own. */
function dropSound(dt: DataTransfer, track?: Track) {
  const d = readDrop(dt); if (!d) return;
  const { project, editTrack, set } = getState(), action = d.kind === 'pad' ? project.pads[d.pad]?.action : undefined;
  const id = d.kind === 'instrument' ? d.id : action && 'instrumentId' in action ? action.instrumentId : undefined;
  if (!id) return;
  const meta = describeInstrument(id, project), kind = meta.kind === 'drumkit' ? 'drum' : 'melodic';
  if (track?.kind === kind) { editTrack(track.id, { instrumentId: id, emoji: meta.emoji }); set({ trackId: track.id }); }
  else addTrack(kind, id);
}

export default function TrackList({ narrow }: { narrow: boolean }) {
  const tracks = useStore((s) => s.project.tracks), current = useStore((s) => s.trackId), set = useStore((s) => s.set);
  const [adding, setAdding] = useState<Element | null>(null), [menu, setMenu] = useState<{ id: string; at: Element } | null>(null), [sound, setSound] = useState<string | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const byId = (id: string | null | undefined) => tracks.find((t) => t.id === id);
  /* Activity lights, straight to the DOM. */
  useEffect(() => bus.on('voice', (v) => {
    const el = v.trackId && root.current?.querySelector('[data-track="' + CSS.escape(v.trackId) + '"] .st-led');
    if (el) el.animate([{ opacity: 1, transform: 'scale(1.5)' }, { opacity: 0.35, transform: 'none' }], { duration: 260, easing: 'ease-out' });
  }), []);
  useEffect(() => { root.current?.querySelector('[data-track="' + CSS.escape(current) + '"]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }, [current]);

  const dropProps = (t?: Track) => ({
    onDragOver: (e: React.DragEvent) => { if (canDrop(e.dataTransfer)) { e.preventDefault(); e.stopPropagation(); setOver(t?.id ?? '*'); } },
    onDragLeave: () => setOver(null),
    onDrop: (e: React.DragEvent) => { if (canDrop(e.dataTransfer)) { e.preventDefault(); e.stopPropagation(); setOver(null); dropSound(e.dataTransfer, t); } },
  });
  const controls = (t: Track) => <TrackControls track={t} onSound={() => { set({ trackId: t.id }); setSound(t.id); }} onMenu={(at) => { set({ trackId: t.id }); setMenu({ id: t.id, at }); }} />;
  const active = byId(current), menuTrack = byId(menu?.id), soundTrack = byId(sound);

  return (
    <div ref={root} className={'st-tracks' + (narrow ? ' narrow' : '') + (over === '*' ? ' over' : '')} {...dropProps()}>
      <div className="st-tracklist" role="listbox" aria-label="Tracks" aria-orientation={narrow ? 'horizontal' : 'vertical'}>
        {tracks.map((t) => (
          <div key={t.id} data-track={t.id} className={'st-track' + (t.id === current ? ' sel' : '') + (over === t.id ? ' over' : '') + (t.mute ? ' muted' : '')} style={{ ['--c' as string]: t.color }} {...dropProps(t)}>
            <button type="button" role="option" aria-selected={t.id === current} className="st-track-main" onClick={() => set({ trackId: t.id })}>
              <span className="st-track-emoji" aria-hidden="true">{t.emoji}<i className="st-led" /></span>
              <span className="st-track-name">{t.name}</span>
            </button>
            {!narrow && controls(t)}
          </div>
        ))}
        <Button className="st-add-track" onClick={(e) => setAdding(e.currentTarget)}><Icon name="plus" size={17} />{narrow ? 'Track' : 'Add track'}</Button>
      </div>
      {narrow && active && <div className="st-track-bar" style={{ ['--c' as string]: active.color }}>{controls(active)}</div>}

      {adding && (
        <Popover anchor={adding} onClose={() => setAdding(null)} title="Add a track" width={250}>
          <div className="st-menu one">
            <Button onClick={() => { setAdding(null); setSound(addTrack('drum')); }}>🥁 Drums</Button>
            <Button onClick={() => { setAdding(null); setSound(addTrack('melodic')); }}>🎹 Instrument</Button>
          </div>
        </Popover>
      )}
      {menu && menuTrack && <TrackMenu anchor={menu.at} track={menuTrack} index={tracks.indexOf(menuTrack)} count={tracks.length} onClose={() => setMenu(null)} />}
      {soundTrack && <InstrumentDialog track={soundTrack} onClose={() => setSound(null)} />}
    </div>
  );
}

function TrackControls({ track: t, onSound, onMenu }: { track: Track; onSound: () => void; onMenu: (at: Element) => void }) {
  const editTrack = useStore((s) => s.editTrack), project = useStore((s) => s.project), meta = describeInstrument(t.instrumentId, project);
  return (
    <div className="st-track-ctl">
      {t.kind === 'pads' ? <span className="st-sound-name sj-dim">Your live pads</span>
        : <button type="button" className="st-sound-name" onClick={onSound} aria-label={'Sound: ' + meta.name + '. Change.'}><span>{meta.name}</span><Icon name="down" size={14} /></button>}
      <button type="button" className="st-ms m" aria-pressed={t.mute} aria-label={'Mute ' + t.name} title="Mute" onClick={() => editTrack(t.id, { mute: !t.mute })}>M</button>
      <button type="button" className="st-ms s" aria-pressed={t.solo} aria-label={'Solo ' + t.name} title="Solo" onClick={() => editTrack(t.id, { solo: !t.solo })}>S</button>
      <button type="button" className="st-ms more" aria-label={t.name + ' options'} onClick={(e) => onMenu(e.currentTarget)}>⋯</button>
      <input className="st-range st-vol" type="range" style={{ ['--f' as string]: t.volume / 1.25 }} min={0} max={1.25} step={0.01} value={t.volume} aria-label={t.name + ' volume'} title={'Volume ' + Math.round(t.volume * 100) + '%'} onChange={(e) => editTrack(t.id, { volume: Number(e.target.value) }, 'vol' + t.id)} />
    </div>
  );
}

function TrackMenu({ anchor, track, index, count, onClose }: { anchor: Element; track: Track; index: number; count: number; onClose: () => void }) {
  const { edit, editTrack, set } = useStore.getState();
  const move = (by: number) => edit((p) => { const [x] = p.tracks.splice(index, 1); p.tracks.splice(index + by, 0, x); });
  const copy = () => {
    const id = uid('trk'), name = nextName(track.name, getState().project.tracks.map((t) => t.name));
    edit((p) => { p.tracks.splice(index + 1, 0, { ...track, id, name }); for (const pat of p.patterns) { const own = pat.notes[track.id]; if (own) pat.notes[id] = cloneNotes({ own: own.map((e) => ({ ...e })) }).own; } });
    set({ trackId: id }); onClose();
  };
  const remove = () => { onClose(); editWithToast((p) => { p.tracks = p.tracks.filter((t) => t.id !== track.id); for (const pat of p.patterns) delete pat.notes[track.id]; }, track.name + ' deleted'); };
  const clear = () => { onClose(); editWithToast((p) => { const pat = p.patterns.find((x) => x.id === getState().patternId); if (pat) delete pat.notes[track.id]; }, track.name + ' cleared in this pattern'); };
  return (
    <Popover anchor={anchor} onClose={onClose} title="Track" width={310}>
      <NameField label="Track name" value={track.name} onSave={(name) => editTrack(track.id, { name })} />
      <Swatches value={track.color} onChange={(color) => editTrack(track.id, { color }, 'trkcol' + track.id)} />
      <div className="st-menu">
        <Button disabled={index === 0} onClick={() => move(-1)}>↑ Move up</Button>
        <Button disabled={index === count - 1} onClick={() => move(1)}>↓ Move down</Button>
        {track.kind !== 'pads' && <Button onClick={copy}>Duplicate</Button>}
        <Button onClick={clear}>Clear notes</Button>
        {track.kind !== 'pads' && <Button variant="danger" disabled={count < 2} onClick={remove}>Delete track</Button>}
      </div>
    </Popover>
  );
}
