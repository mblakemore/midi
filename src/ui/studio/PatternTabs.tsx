/** Pattern tabs with a menu for name, colour and length. */
import { useEffect, useRef, useState } from 'react';
import { bus } from '../../bus';
import { DEFAULT_PALETTE, makePattern, uid } from '../../defaults';
import { getState, useStore } from '../../store';
import type { Pattern } from '../../types';
import { Button, Icon, Segmented } from '../common';
import { cloneNotes, doublePattern, nextName, patternTicks } from './notes';
import { NameField, Popover, Swatches } from './parts';
import { editWithToast } from './state';

/** While something plays, the sound moves to the newly selected pattern at the next bar. */
export const selectPattern = (patternId: string) => getState().set({ patternId });

export function addPattern() {
  const { project, patternId, edit, set } = getState(), cur = project.patterns.find((p) => p.id === patternId);
  const made = makePattern(nextName('Pattern', project.patterns.map((p) => p.name)), cur?.bars ?? 1, DEFAULT_PALETTE[(project.patterns.length * 3) % DEFAULT_PALETTE.length]);
  edit((p) => { p.patterns.push(made); });
  set({ patternId: made.id });
}

export function duplicatePattern(id: string) {
  const { project, edit, set } = getState(), at = project.patterns.findIndex((p) => p.id === id), src = project.patterns[at];
  if (!src) return;
  const made: Pattern = { ...src, id: uid('pat'), name: nextName(src.name, project.patterns.map((p) => p.name)), color: DEFAULT_PALETTE[(DEFAULT_PALETTE.indexOf(src.color) + 3) % DEFAULT_PALETTE.length], notes: cloneNotes(src.notes) };
  edit((p) => { p.patterns.splice(at + 1, 0, made); });
  set({ patternId: made.id });
}

export default function PatternTabs() {
  const patterns = useStore((s) => s.project.patterns), current = useStore((s) => s.patternId), playing = useStore((s) => s.playing);
  const [menu, setMenu] = useState<Element | null>(null), [sounding, setSounding] = useState('');
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => bus.on('step', (e) => setSounding(e.patternId)), []);
  useEffect(() => { list.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }, [current]);
  const active = patterns.find((p) => p.id === current);
  const step = (e: React.KeyboardEvent, i: number) => {
    const to = e.key === 'ArrowRight' ? i + 1 : e.key === 'ArrowLeft' ? i - 1 : -1;
    if (!patterns[to]) return;
    e.preventDefault(); selectPattern(patterns[to].id);
    requestAnimationFrame(() => list.current?.querySelector<HTMLElement>('[aria-selected="true"]')?.focus());
  };
  return (
    <div className="st-tabs">
      <div ref={list} className="st-tablist" role="tablist" aria-label="Patterns">
        {patterns.map((p, i) => (
          <button type="button" role="tab" key={p.id} aria-selected={p.id === current} tabIndex={p.id === current ? 0 : -1} className={'st-tab' + (playing && sounding === p.id ? ' live' : '')}
            style={{ ['--c' as string]: p.color }} onClick={() => selectPattern(p.id)} onDoubleClick={(e) => setMenu(e.currentTarget)} onKeyDown={(e) => step(e, i)}>
            <i aria-hidden="true" /><span>{p.name}</span><small>{p.bars === 1 ? '1 bar' : p.bars + ' bars'}</small>
          </button>
        ))}
      </div>
      <Button icon variant="ghost" aria-label="Pattern settings" title="Name, colour, length" onClick={(e) => setMenu(e.currentTarget)}><Icon name="edit" size={18} /></Button>
      <Button icon variant="ghost" aria-label="New pattern" title="New pattern" onClick={addPattern}><Icon name="plus" size={18} /></Button>
      {menu && active && <PatternMenu anchor={menu} pattern={active} index={patterns.indexOf(active)} count={patterns.length} onClose={() => setMenu(null)} />}
    </div>
  );
}

function PatternMenu({ anchor, pattern, index, count, onClose }: { anchor: Element; pattern: Pattern; index: number; count: number; onClose: () => void }) {
  const { editPattern, edit } = useStore.getState();
  const hidden = Object.values(pattern.notes).some((list) => list.some((e) => e.t >= patternTicks(pattern)));
  const swap = (by: number) => edit((p) => { const [x] = p.patterns.splice(index, 1); p.patterns.splice(index + by, 0, x); });
  const remove = () => {
    onClose();
    editWithToast((p) => { p.patterns = p.patterns.filter((x) => x.id !== pattern.id); p.song = p.song.filter((s) => s.patternId !== pattern.id); }, pattern.name + ' deleted');
  };
  return (
    <Popover anchor={anchor} onClose={onClose} title="Pattern" width={330}>
      <NameField label="Pattern name" value={pattern.name} onSave={(name) => editPattern(pattern.id, (p) => { p.name = name; })} />
      <Swatches value={pattern.color} onChange={(c) => editPattern(pattern.id, (p) => { p.color = c; }, 'patcol' + pattern.id)} />
      <div className="st-field"><span>Length in bars</span>
        <Segmented label="Length in bars" value={pattern.bars} options={[1, 2, 3, 4, 5, 6, 7, 8].map((b) => ({ value: b, label: b }))} onChange={(b) => editPattern(pattern.id, (p) => { p.bars = b; })} />
        {hidden && <small className="sj-dim">Notes past the end are kept, just not played.</small>}</div>
      <div className="st-menu">
        <Button disabled={pattern.bars > 4} onClick={() => editPattern(pattern.id, doublePattern)} title="Twice as long, with the notes copied">Double it</Button>
        <Button onClick={() => { duplicatePattern(pattern.id); onClose(); }}>Duplicate</Button>
        <Button disabled={index === 0} onClick={() => swap(-1)}>← Move left</Button>
        <Button disabled={index === count - 1} onClick={() => swap(1)}>Move right →</Button>
        <Button onClick={() => { onClose(); editWithToast((p) => { const x = p.patterns.find((y) => y.id === pattern.id); if (x) x.notes = {}; }, pattern.name + ' cleared'); }}>Clear notes</Button>
        <Button variant="danger" disabled={count < 2} onClick={remove}>Delete</Button>
      </div>
    </Popover>
  );
}
