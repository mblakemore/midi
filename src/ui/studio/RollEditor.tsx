/** Toolbar and row models around NoteGrid: piano roll, pads lane, and drums with free timing. */
import { useCallback, useMemo, useRef, useState } from 'react';
import { engine } from '../../audio/engine';
import { describePad } from '../../input/perform';
import { describeInstrument } from '../../instruments';
import { chordNotes, inScale, NOTE_NAMES, noteName, SCALES, snapToScale } from '../../music/theory';
import { DRUM_PIECES } from '../../sounds/catalog';
import { useStore } from '../../store';
import type { NoteEvent, PadConfig, Pattern, Project, ScaleId, Track } from '../../types';
import { Button, Icon, Segmented } from '../common';
import { clamp, humanise, shiftInScale } from './notes';
import NoteGrid, { type GridRow, type NoteGridHandle } from './NoteGrid';
import { Popover } from './parts';
import { useStudio, type RollTool } from './state';

const NONE: NoteEvent[] = [];
const GRIDS: { v: number; name: string }[] = [{ v: 96, name: '1/4' }, { v: 48, name: '1/8' }, { v: 32, name: '1/8T' }, { v: 24, name: '1/16' }, { v: 16, name: '1/16T' }, { v: 12, name: '1/32' }, { v: 0, name: 'Free' }];
const TOOLS: { value: RollTool; label: string; title: string }[] = [
  { value: 'draw', label: 'Draw', title: 'Tap to add a note, drag to move it, drag its end to stretch it' },
  { value: 'select', label: 'Select', title: 'Drag a box around notes. Shift-drag does this in any tool.' },
  { value: 'erase', label: 'Erase', title: 'Tap or sweep over notes to remove them' },
];

const soundKey = (e: Pick<NoteEvent, 'n' | 'i' | 'x'>, own: string) => [e.i ?? own, e.n, e.x?.pitch ?? 0, e.x?.reverse ? 1 : 0].join('|');

function rowForSound(e: Pick<NoteEvent, 'n' | 'i' | 'x'>, track: Track, project: Project): GridRow {
  const id = e.i ?? track.instrumentId, meta = describeInstrument(id, project), piece = meta.kind === 'drumkit' ? DRUM_PIECES.find((p) => p.note === e.n) : undefined;
  const name = piece ? piece.name : meta.kind === 'melodic' ? meta.name + ' ' + noteName(e.n) : meta.name + (e.n !== 60 ? ' ' + (e.n > 60 ? '+' : '−') + Math.abs(e.n - 60) : '');
  return { key: soundKey(e, track.instrumentId), label: name + (e.x?.reverse ? ' ⏪' : ''), emoji: piece?.emoji ?? meta.emoji, color: meta.color, tpl: { n: e.n, ...(e.i !== undefined ? { i: e.i } : {}), ...(e.x ? { x: e.x } : {}) } };
}

/** The sounds a pad would record. */
function padSounds(p: PadConfig): Pick<NoteEvent, 'n' | 'i' | 'x'>[] {
  const x: NonNullable<NoteEvent['x']> = {};
  if (p.pitch) x.pitch = p.pitch; if (p.reverse) x.reverse = true; if (p.volume !== 1) x.gain = p.volume; if (p.pan) x.pan = p.pan;
  if (p.reverb) x.reverb = p.reverb; if (p.delay) x.delay = p.delay; if (p.chokeGroup) x.choke = p.chokeGroup;
  const wrap = (i: string, n: number) => ({ i, n, ...(Object.keys(x).length ? { x } : {}) });
  const a = p.action;
  if (a.type === 'sound') return [wrap(a.instrumentId, a.note ?? 60)];
  if (a.type === 'note') return [wrap(a.instrumentId, a.note)];
  if (a.type === 'chord') return chordNotes(a.root, a.quality, a.inversion).map((n) => wrap(a.instrumentId, n));
  return [];
}

export default function RollEditor({ track, pattern, narrow, lead }: { track: Track; pattern: Pattern; narrow: boolean; lead?: React.ReactNode }) {
  const project = useStore((s) => s.project), scaleLock = useStore((s) => s.settings.scaleLock), setSettings = useStore((s) => s.setSettings), edit = useStore((s) => s.edit);
  const { rollTool, grid, zoom, rowHeight, ghosts, fold, set } = useStudio();
  const notes = pattern.notes[track.id] ?? NONE;
  const handle = useRef<NoteGridHandle>(null);
  const [picked, setPicked] = useState(0);
  const [extra, setExtra] = useState<Record<string, GridRow[]>>({});
  const [addAt, setAddAt] = useState<Element | null>(null), [more, setMore] = useState<Element | null>(null);
  const { key, scale } = project, melodic = track.kind === 'melodic';

  /* Notes outside the folded scale still need a row, so they never vanish. The signature keeps the rows stable while editing. */
  const outsiders = melodic && fold ? [...new Set(notes.filter((e) => !inScale(e.n, key, scale)).map((e) => e.n))].sort((a, b) => a - b).join() : '';
  const pitchRows = useMemo(() => {
    const out = new Set(outsiders.split(',').filter(Boolean).map(Number)), rows: GridRow[] = [];
    for (let n = 108; n >= 21; n--) {
      const ok = inScale(n, key, scale);
      if (fold && !ok && !out.has(n)) continue;
      rows.push({ key: 'n' + n, label: noteName(n), dark: [1, 3, 6, 8, 10].includes(n % 12), inKey: ok, root: n % 12 === key, tpl: { n } });
    }
    return rows;
  }, [outsiders, key, scale, fold]);
  const drumRows = useMemo(() => DRUM_PIECES.map((p): GridRow => ({ key: 'd' + p.note, label: p.name, emoji: p.emoji, tpl: { n: p.note } })), []);
  const added = extra[track.id] ?? [];
  const padSig = track.kind === 'pads' ? [...new Set(notes.map((e) => soundKey(e, track.instrumentId)))].sort().join(';') : '';
  const padRows = useMemo(() => {
    if (track.kind !== 'pads') return [];
    const map = new Map<string, GridRow>();
    for (const e of notes) { const k = soundKey(e, track.instrumentId); if (!map.has(k)) map.set(k, rowForSound(e, track, project)); }
    for (const r of added) if (!map.has(r.key)) map.set(r.key, r);
    return [...map.values()].sort((a, b) => (a.tpl.i ?? '').localeCompare(b.tpl.i ?? '') || a.tpl.n - b.tpl.n);
    // padSig stands in for notes: only the set of sounds matters here.
  }, [padSig, added, track.kind, track.instrumentId, project.samples]);

  const rows = melodic ? pitchRows : track.kind === 'drum' ? drumRows : padRows;
  const index = useMemo(() => new Map(rows.map((r, i) => [melodic || track.kind === 'drum' ? String(r.tpl.n) : r.key, i])), [rows, melodic, track.kind]);
  const rowOf = useCallback((e: NoteEvent) => index.get(track.kind === 'pads' ? soundKey(e, track.instrumentId) : String(e.n)) ?? -1, [index, track.kind, track.instrumentId]);
  const legal = (r: number) => (melodic && scaleLock ? index.get(String(snapToScale(rows[r].tpl.n, key, scale))) ?? r : r);
  const nudge = (r: number, steps: number) => {
    if (!melodic) return clamp(r - steps, 0, rows.length - 1);
    const n = rows[r].tpl.n, to = scaleLock ? shiftInScale(n, steps, key, scale) : n + steps;
    return index.get(String(to)) ?? clamp(r - steps, 0, rows.length - 1);
  };
  const others = useMemo(() => (melodic && ghosts ? project.tracks.filter((t) => t.kind === 'melodic' && t.id !== track.id).flatMap((t) => pattern.notes[t.id] ?? NONE) : NONE), [melodic, ghosts, project.tracks, pattern.notes, track.id]);
  const audition = (row: GridRow, velocity: number) => {
    const v = engine.trigger({ instrumentId: row.tpl.i ?? track.instrumentId, note: row.tpl.n, velocity, trackId: track.id, ...row.tpl.x });
    return () => v.release();
  };
  const octave = (d: number) => handle.current?.edit((list) => list.map((e) => (e.n + d * 12 >= 0 && e.n + d * 12 <= 127 ? { ...e, n: e.n + d * 12 } : e)));
  const some = picked ? 'selected notes' : 'all notes';

  return (
    <>
      <div className="st-tools" role="toolbar" aria-label="Note tools">
        {lead}
        <Segmented label="Tool" value={rollTool} options={TOOLS} onChange={(v) => set({ rollTool: v })} />
        <label className="st-pick"><span>Grid</span><select className="sj-input" value={grid} onChange={(e) => set({ grid: Number(e.target.value) })}>{GRIDS.map((g) => <option key={g.v} value={g.v}>{g.name}</option>)}</select></label>
        {melodic && <>
          <div className="st-group" role="group" aria-label="Key and scale"><select className="sj-input" aria-label="Key" value={key} onChange={(e) => edit((p) => { p.key = Number(e.target.value); })}>{NOTE_NAMES.map((n, i) => <option key={n} value={i}>{n}</option>)}</select>
            <select className="sj-input" aria-label="Scale" value={scale} onChange={(e) => edit((p) => { p.scale = e.target.value as ScaleId; })}>{Object.entries(SCALES).map(([id, s]) => <option key={id} value={id}>{s.name}</option>)}</select></div>
          <Button on={scaleLock} onClick={() => setSettings({ scaleLock: !scaleLock })} title="New and moved notes always land in the key">Stay in key</Button>
        </>}
        {track.kind === 'pads' && <Button onClick={(e) => setAddAt(e.currentTarget)}><Icon name="plus" size={17} />Add sound</Button>}
        <span className="st-gap" />
        <Button onClick={() => handle.current?.quantise()} title={'Snap ' + some + ' to the grid'}>Tidy</Button>
        <div className="st-group" role="group" aria-label="Move notes">
          <Button icon aria-label={'Move ' + some + ' up'} onClick={() => handle.current?.shiftRows(1)}><Icon name="up" size={18} /></Button>
          <Button icon aria-label={'Move ' + some + ' down'} onClick={() => handle.current?.shiftRows(-1)}><Icon name="down" size={18} /></Button>
        </div>
        <div className="st-group" role="group" aria-label="Zoom">
          <Button icon aria-label="Zoom out" disabled={zoom <= 1} onClick={() => set({ zoom: Math.max(1, zoom / 1.5) })}><Icon name="minus" size={17} /></Button>
          <Button icon aria-label="Zoom in" disabled={zoom >= 12} onClick={() => set({ zoom: Math.min(12, zoom * 1.5) })}><Icon name="plus" size={17} /></Button>
        </div>
        <Button icon className="st-more" aria-label="More note tools" onClick={(e) => setMore(e.currentTarget)}>⋯</Button>
      </div>
      {rows.length ? (
        <NoteGrid ref={handle} pattern={pattern} trackId={track.id} label={track.name + ' notes'} color={track.color} rows={rows} rowOf={rowOf} legal={legal} nudge={nudge}
          ghosts={others} audition={audition} piano={melodic} keysWidth={melodic ? (narrow ? 44 : 58) : narrow ? 104 : 150} onStatus={setPicked} />
      ) : (
        <div className="st-blank"><span className="st-blank-art" aria-hidden="true">🎛️</span><strong>Nothing jammed here yet</strong>
          <p>Press Record and play your pads, and every hit lands here. Or pick a pad and draw it in.</p>
          <Button variant="primary" onClick={(e) => setAddAt(e.currentTarget)}><Icon name="plus" size={17} />Add sound</Button></div>
      )}
      {addAt && <PadPicker anchor={addAt} onClose={() => setAddAt(null)} onPick={(sounds) => { setExtra((x) => ({ ...x, [track.id]: [...(x[track.id] ?? []), ...sounds.map((s) => rowForSound(s, track, project))] })); setAddAt(null); }} />}
      {more && (
        <Popover anchor={more} onClose={() => setMore(null)} title={picked ? picked + ' selected' : 'All notes'} width={300}>
          <div className="st-menu">
            <Button onClick={() => handle.current?.selectAll()}>Select all</Button>
            <Button onClick={() => handle.current?.copy()}>Copy</Button>
            <Button onClick={() => handle.current?.paste()}>Paste</Button>
            <Button onClick={() => handle.current?.duplicate()}>Repeat after</Button>
            {melodic && <Button onClick={() => octave(1)}>Octave up</Button>}
            {melodic && <Button onClick={() => octave(-1)}>Octave down</Button>}
            <Button onClick={() => handle.current?.edit((n) => humanise(n))}>Humanise</Button>
            <Button variant="danger" disabled={!picked} onClick={() => handle.current?.remove()}>Delete</Button>
          </div>
          <div className="st-menu one">
            {melodic && <Button on={fold} onClick={() => set({ fold: !fold })}>Only notes in key</Button>}
            {melodic && <Button on={ghosts} onClick={() => set({ ghosts: !ghosts })}>Show other tracks</Button>}
            <Button onClick={() => set({ rowHeight: rowHeight >= 28 ? 14 : rowHeight + 7 })}>Row height: {rowHeight < 20 ? 'small' : rowHeight < 28 ? 'medium' : 'large'}</Button>
          </div>
        </Popover>
      )}
    </>
  );
}

function PadPicker({ anchor, onPick, onClose }: { anchor: Element; onPick: (s: Pick<NoteEvent, 'n' | 'i' | 'x'>[]) => void; onClose: () => void }) {
  const pads = useStore((s) => s.project.pads), start = useStore((s) => s.bank), [bank, setBank] = useState<number>(start);
  return (
    <Popover anchor={anchor} onClose={onClose} title="Add a pad's sound" width={330}>
      <Segmented label="Pad bank" value={bank} options={[0, 1, 2].map((b) => ({ value: b, label: 'Bank ' + 'ABC'[b] }))} onChange={setBank} />
      <div className="st-padpick">
        {[12, 13, 14, 15, 8, 9, 10, 11, 4, 5, 6, 7, 0, 1, 2, 3].map((i) => {
          const p = pads[bank * 16 + i], s = padSounds(p), d = describePad(p);
          return <button type="button" key={i} disabled={!s.length} style={{ ['--c' as string]: p.color }} onClick={() => onPick(s)}><span aria-hidden="true">{d.emoji || '🎵'}</span><small>{d.label || 'Pad ' + (i + 1)}</small></button>;
        })}
      </div>
    </Popover>
  );
}
