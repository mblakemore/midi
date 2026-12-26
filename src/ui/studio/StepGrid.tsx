/** Drum step sequencer: 16 sounds by up to 128 steps. */
import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { engine } from '../../audio/engine';
import { bus } from '../../bus';
import { runCommand } from '../../input/commands';
import { euclid } from '../../music/generate';
import { transport } from '../../seq/transport';
import { DRUM_PIECES } from '../../sounds/catalog';
import { getState, useStore } from '../../store';
import { TICKS_PER_STEP, type NoteEvent, type Pattern, type Track } from '../../types';
import { Button, Segmented, useFrame, useReducedMotion } from '../common';
import { cellsFor, clamp, fillRow, humanise, patchStep, patternTicks, rollStep, rotateRow, setStep, STEPS_PER_BAR } from './notes';
import { Popover, Slider, useCoarse, useSize } from './parts';
import { gesture, setNotes, useStudio, type StepTool } from './state';

const NONE: NoteEvent[] = [];
const NOTE_BY_ROW = DRUM_PIECES.map((p) => p.note);

/** One bar of one row. The signature string holds everything drawn, so an edit repaints only the bar it touches. */
const BarCells = memo(function BarCells({ sig, row, bar }: { sig: string; row: number; bar: number }) {
  const on = new Map(sig.split(';').filter(Boolean).map((c) => { const [s, v, p, k, o] = c.split(',').map(Number); return [s, { v, p, k, o }]; }));
  return (
    <div className="st-bar">
      {Array.from({ length: STEPS_PER_BAR }, (_, i) => {
        const step = bar * STEPS_PER_BAR + i, c = on.get(step);
        const say = DRUM_PIECES[row].name + ', bar ' + (bar + 1) + ' step ' + (i + 1) + (c ? ', loudness ' + c.v + '%' + (c.p < 100 ? ', chance ' + c.p + '%' : '') + (c.k > 1 ? ', ' + c.k + ' hits' : '') : '');
        return (
          <button type="button" key={i} className={'st-cell' + (c ? ' on' : '')} data-s={step} data-r={row} aria-pressed={!!c} aria-label={say} tabIndex={row === 0 && step === 0 ? 0 : -1}>
            <span className={'st-well' + (c && c.p < 100 ? ' maybe' : '')}>
              {c && <i style={{ height: 24 + c.v * 0.76 + '%', opacity: 0.45 + c.v * 0.0055, transform: c.o ? 'translateX(' + (c.o / TICKS_PER_STEP) * 100 + '%)' : undefined }} />}
              {c && c.k > 1 && <em>{'•'.repeat(c.k)}</em>}
              {c && c.p < 100 && <b>{c.p}</b>}
            </span>
          </button>
        );
      })}
    </div>
  );
});

type Drag = { row: number; step: number; was: boolean; x: number; y: number; v0: number; mode: 'wait' | 'paint' | 'value'; seen: Set<number>; edit: ReturnType<typeof gesture> };
type CellMenu = { row: number; step: number; at: Element };

export default function StepGrid({ track, pattern, narrow }: { track: Track; pattern: Pattern; narrow: boolean }) {
  const notes = pattern.notes[track.id] ?? NONE;
  const tool = useStudio((s) => s.stepTool), playing = useStore((s) => s.playing);
  const coarse = useCoarse(), calm = useReducedMotion();
  const box = useRef<HTMLDivElement>(null), line = useRef<HTMLDivElement>(null);
  const { w } = useSize(box);
  const [cellMenu, setCellMenu] = useState<CellMenu | null>(null);
  const [rowMenu, setRowMenu] = useState<{ row: number; at: Element } | null>(null);
  const steps = pattern.bars * STEPS_PER_BAR, label = narrow ? 100 : 164;
  const cell = clamp(Math.floor((w - label - 2) / steps), coarse || narrow ? 38 : 27, 68);

  const sigs = useMemo(() => NOTE_BY_ROW.map((n) => {
    const bars = Array.from({ length: pattern.bars }, () => '');
    for (const c of [...cellsFor(notes, n).values()].sort((a, b) => a.step - b.step)) {
      const b = Math.floor(c.step / STEPS_PER_BAR);
      if (b < bars.length) bars[b] += [c.step, Math.round(c.velocity * 100), Math.round(c.chance * 100), c.count, c.offset].join(',') + ';';
    }
    return bars;
  }), [notes, pattern.bars]);

  const notesNow = () => getState().project.patterns.find((p) => p.id === pattern.id)?.notes[track.id] ?? NONE;
  const change = (fn: (n: NoteEvent[]) => NoteEvent[], apply?: Drag['edit']) => setNotes(pattern.id, track.id, fn, apply);
  const hear = (row: number, velocity = 0.85) => engine.trigger({ instrumentId: track.instrumentId, note: NOTE_BY_ROW[row], velocity, trackId: track.id });
  const put = (row: number, step: number, on: boolean, apply?: Drag['edit']) => {
    change((n) => setStep(n, NOTE_BY_ROW[row], step, on), apply);
    if (on && !getState().playing) hear(row);
  };
  const cellAt = (row: number, step: number) => cellsFor(notesNow(), NOTE_BY_ROW[row]).get(step);

  /* ---- pointer ---- */
  const drag = useRef<Drag | null>(null), touch = useRef({ last: '', timer: 0, held: false, keys: false });
  const find = (t: EventTarget) => {
    const el = (t as Element).closest<HTMLElement>('.st-cell');
    return el ? { el, row: Number(el.dataset.r), step: Number(el.dataset.s) } : null;
  };
  const openCell = (row: number, step: number, at: Element) => {
    if (!cellAt(row, step)) put(row, step, true);
    setCellMenu({ row, step, at });
  };
  const down = (e: React.PointerEvent) => {
    const hit = find(e.target); touch.current.last = e.pointerType; touch.current.held = touch.current.keys = false;
    if (!hit || e.button !== 0) return;
    if (e.pointerType === 'touch' && tool === 'draw') {
      clearTimeout(touch.current.timer);
      touch.current.timer = window.setTimeout(() => { touch.current.held = true; openCell(hit.row, hit.step, hit.el); }, 480);
      return;
    }
    hit.el.focus({ preventScroll: true });
    const c = cellAt(hit.row, hit.step), edit = gesture();
    const d: Drag = { row: hit.row, step: hit.step, was: !!c, x: e.clientX, y: e.clientY, v0: tool === 'chance' ? c?.chance ?? 1 : c?.velocity ?? 0.85, mode: 'wait', seen: new Set([hit.step]), edit };
    if (!c) put(hit.row, hit.step, true, edit);
    drag.current = d;
    box.current?.setPointerCapture(e.pointerId);
  };
  const move = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const dx = e.clientX - d.x, dy = d.y - e.clientY;
    if (d.mode === 'wait') {
      if (Math.abs(dy) > 5 && Math.abs(dy) > Math.abs(dx)) d.mode = 'value';
      else if (tool === 'draw' && Math.abs(dx) > 5) d.mode = 'paint';
    }
    if (d.mode === 'value') {
      const v = clamp(d.v0 + dy / 90, 0.05, 1);
      change((n) => patchStep(n, NOTE_BY_ROW[d.row], d.step, tool === 'chance' ? { chance: Math.round(v * 20) / 20 } : { velocity: v }), d.edit);
    } else if (d.mode === 'paint') {
      const left = box.current?.querySelector('.st-row .st-bar')?.getBoundingClientRect().left ?? 0;
      const to = clamp(Math.floor((e.clientX - left) / cell), 0, steps - 1);
      const from = [...d.seen].at(-1) ?? d.step;
      if (d.was) put(d.row, d.step, false, d.edit);
      for (let s = from; ; s += Math.sign(to - from)) { if (!d.seen.has(s)) { d.seen.add(s); put(d.row, s, !d.was, d.edit); } if (s === to) break; }
    }
  };
  const up = (e: React.PointerEvent) => {
    clearTimeout(touch.current.timer);
    const d = drag.current; drag.current = null;
    if (!d || e.type === 'pointercancel' || d.mode !== 'wait' || !d.was) return;
    if (tool === 'draw') put(d.row, d.step, false, d.edit);
    else {
      const cycle = tool === 'velocity' ? [1, 0.75, 0.5, 0.3] : [1, 0.75, 0.5, 0.25];
      const next = cycle.find((v) => v < d.v0 - 0.02) ?? 1;
      change((n) => patchStep(n, NOTE_BY_ROW[d.row], d.step, tool === 'velocity' ? { velocity: next } : { chance: next }), d.edit);
      if (tool === 'velocity' && !playing) hear(d.row, next);
    }
  };
  const click = (e: React.MouseEvent) => {
    const hit = find(e.target);
    if (!hit || (e.detail !== 0 && !(touch.current.last === 'touch' && tool === 'draw' && !touch.current.held))) return;
    put(hit.row, hit.step, !cellAt(hit.row, hit.step));
  };
  const menu = (e: React.MouseEvent) => {
    const hit = find(e.target); if (!hit) return;
    e.preventDefault();
    clearTimeout(touch.current.timer);
    if (!touch.current.held) { touch.current.held = true; openCell(hit.row, hit.step, hit.el); }
  };
  const key = (e: React.KeyboardEvent) => {
    const hit = find(e.target); if (!hit || e.ctrlKey || e.metaKey || e.altKey) return;
    const go = ({ ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [-1, 0], ArrowDown: [1, 0] } as Record<string, number[]>)[e.key];
    const note = NOTE_BY_ROW[hit.row], bump = e.key === '+' || e.key === '=' ? 0.1 : e.key === '-' ? -0.1 : 0;
    if (go) touch.current.keys = true;
    if (go) box.current?.querySelector<HTMLElement>('[data-r="' + clamp(hit.row + go[0], 0, 15) + '"][data-s="' + clamp(hit.step + go[1], 0, steps - 1) + '"]')?.focus();
    else if (bump) { const c = cellAt(hit.row, hit.step); if (c) change((n) => patchStep(n, note, hit.step, { velocity: clamp(c.velocity + bump, 0.05, 1) })); }
    else if (e.key === 'Delete' || e.key === 'Backspace') change((n) => setStep(n, note, hit.step, false));
    // After a mouse click Space still means play; after moving here with the keys it means toggle.
    else if (e.key === ' ' && touch.current.last && !touch.current.keys) runCommand('play');
    else if (e.key === 'Enter' || e.key === ' ') put(hit.row, hit.step, !cellAt(hit.row, hit.step));
    else return;
    e.preventDefault(); e.stopPropagation();
  };
  const focusIn = (e: React.FocusEvent) => {
    const hit = find(e.target); if (!hit) return;
    box.current?.querySelectorAll<HTMLElement>('.st-cell[tabindex="0"]').forEach((c) => { c.tabIndex = -1; });
    hit.el.tabIndex = 0;
  };

  /* ---- playback ---- */
  useFrame(() => {
    const p = transport.position(), el = line.current, b = box.current;
    if (!el || !b) return;
    const here = p.playing && p.patternId === pattern.id;
    el.style.opacity = here ? '1' : '0';
    if (!here) return;
    const x = (p.tick / TICKS_PER_STEP) * cell;
    el.style.transform = 'translateX(' + x + 'px)';
    if (useStudio.getState().follow && !drag.current && b.scrollWidth > b.clientWidth + 2) {
      const view = b.clientWidth - label;
      if (x < b.scrollLeft || x > b.scrollLeft + view - cell) b.scrollLeft = Math.floor(x / cell / 4) * 4 * cell;
    }
  }, playing);
  useEffect(() => { if (!playing && line.current) line.current.style.opacity = '0'; }, [playing]);
  useEffect(() => bus.on('step', (e) => {
    if (calm || e.patternId !== pattern.id) return;
    box.current?.querySelectorAll('.st-cell.on[data-s="' + (e.step % steps) + '"] i').forEach((c) =>
      c.animate([{ filter: 'brightness(1.9)', scale: '1.12' }, { filter: 'none', scale: '1' }], { duration: 220, easing: 'ease-out' }));
  }), [pattern.id, steps, calm]);

  return (
    <>
      <div ref={box} className={'st-steps tool-' + tool} style={{ ['--cell' as string]: cell + 'px', ['--label' as string]: label + 'px', ['--c' as string]: track.color }}
        role="group" aria-label={track.name + ' step sequencer'} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onClick={click} onContextMenu={menu} onKeyDown={key} onKeyUp={(e) => { if (e.key === ' ' && find(e.target)) e.preventDefault(); }} onFocus={focusIn}
        onScroll={() => clearTimeout(touch.current.timer)}>
        <div className="st-steps-in" style={{ width: label + steps * cell }}>
          <div className="st-head"><span className="st-head-corner" />
            {Array.from({ length: pattern.bars * 4 }, (_, b) => <span key={b} className={b % 4 === 0 ? 'bar' : ''}>{Math.floor(b / 4) + 1}{b % 4 !== 0 && <small>.{(b % 4) + 1}</small>}</span>)}
          </div>
          {DRUM_PIECES.map((p, r) => (
            <div className="st-row" key={p.note}>
              <div className="st-row-label">
                <button type="button" className="st-row-name" onClick={() => hear(r)} title={'Hear ' + p.name}><span aria-hidden="true">{p.emoji}</span><span>{p.name}</span></button>
                <button type="button" className="st-row-tools" aria-label={p.name + ' row tools'} onClick={(e) => setRowMenu({ row: r, at: e.currentTarget })}>⋯</button>
              </div>
              {sigs[r].map((sig, b) => <BarCells key={b} sig={sig} row={r} bar={b} />)}
            </div>
          ))}
          <div ref={line} className="st-playline" />
        </div>
      </div>
      {cellMenu && <CellPanel {...cellMenu} notes={notes} change={change} onClose={() => setCellMenu(null)} />}
      {rowMenu && <RowPanel {...rowMenu} length={patternTicks(pattern)} change={change} onClose={() => setRowMenu(null)} />}
    </>
  );
}

type Change = (fn: (n: NoteEvent[]) => NoteEvent[], apply?: Drag['edit']) => void;
const keyed = (key: string): Drag['edit'] => (r) => getState().edit(r, { key });

function CellPanel({ row, step, at, notes, change, onClose }: CellMenu & { notes: NoteEvent[]; change: Change; onClose: () => void }) {
  const piece = DRUM_PIECES[row], c = cellsFor(notes, piece.note).get(step);
  useEffect(() => { if (!c) onClose(); });
  if (!c) return null;
  const patch = (p: Parameters<typeof patchStep>[3], k: string) => change((n) => patchStep(n, piece.note, step, p), keyed('cell' + row + step + k));
  return (
    <Popover anchor={at} onClose={onClose} title={piece.emoji + ' ' + piece.name + ', step ' + (step + 1)} width={270}>
      <Slider label="Loudness" value={c.velocity} min={0.05} onChange={(velocity) => patch({ velocity }, 'v')} />
      <Slider label="Chance to play" value={c.chance} min={0.05} step={0.05} onChange={(chance) => patch({ chance }, 'p')} />
      {c.count === 1 && <Slider label="Timing" value={c.offset} min={-5} max={12} step={1} text={c.offset === 0 ? 'On the beat' : c.offset < 0 ? 'Early' : 'Late'} onChange={(offset) => patch({ offset }, 'o')} />}
      <div className="st-field"><span>Roll</span>
        <Segmented label="Roll" value={Math.min(4, c.count)} options={[1, 2, 3, 4].map((v) => ({ value: v, label: '×' + v }))} onChange={(v) => change((n) => rollStep(n, piece.note, step, v))} /></div>
      <Button variant="danger" onClick={() => { change((n) => setStep(n, piece.note, step, false)); onClose(); }}>Remove step</Button>
    </Popover>
  );
}

const FILLS: { name: string; on: (s: number) => boolean }[] = [
  { name: 'Every beat', on: (s) => s % 4 === 0 }, { name: 'Off-beats', on: (s) => s % 4 === 2 }, { name: 'Beats 2 & 4', on: (s) => s % 8 === 4 },
  { name: 'Eighths', on: (s) => s % 2 === 0 }, { name: 'Every step', on: () => true },
];

function RowPanel({ row, at, length, change, onClose }: { row: number; at: Element; length: number; change: Change; onClose: () => void }) {
  const piece = DRUM_PIECES[row], n = piece.note, steps = length / TICKS_PER_STEP;
  const [hits, setHits] = useState(5), [turn, setTurn] = useState(0);
  const spread = (h: number, r: number) => { setHits(h); setTurn(r); const on = euclid(h, 16, r); change((x) => fillRow(x, n, steps, (s) => !!on[s % 16]), keyed('euclid' + row)); };
  return (
    <Popover anchor={at} onClose={onClose} title={piece.emoji + ' ' + piece.name + ' row'} width={310}>
      <div className="st-field"><span>Fill</span><div className="st-wrap">{FILLS.map((f) => <Button small key={f.name} onClick={() => change((x) => fillRow(x, n, steps, f.on))}>{f.name}</Button>)}</div></div>
      <div className="st-field st-euclid"><span>Spread evenly</span>
        <Slider label="Hits per bar" value={hits} min={0} max={16} step={1} text={String(hits)} onChange={(h) => spread(h, turn)} />
        <Slider label="Turn" value={turn} min={0} max={15} step={1} text={String(turn)} onChange={(r) => spread(hits, r)} />
      </div>
      <div className="st-wrap">
        <Button small onClick={() => change((x) => rotateRow(x, n, length, -TICKS_PER_STEP))} aria-label="Shift row earlier">← Shift</Button>
        <Button small onClick={() => change((x) => rotateRow(x, n, length, TICKS_PER_STEP))} aria-label="Shift row later">Shift →</Button>
        <Button small onClick={() => change((x) => humanise(x, 0.3, (e) => e.n === n))}>Humanise</Button>
        <Button small variant="danger" onClick={() => { change((x) => x.filter((e) => e.n !== n)); onClose(); }}>Clear row</Button>
      </div>
    </Popover>
  );
}

export const STEP_TOOLS: { value: StepTool; label: string; title: string }[] = [
  { value: 'draw', label: 'Draw', title: 'Tap to add or remove. Drag sideways to paint, up and down for loudness.' },
  { value: 'velocity', label: 'Loudness', title: 'Tap or drag up and down to change how hard a step hits.' },
  { value: 'chance', label: 'Chance', title: 'Tap or drag to make a step play only some of the time.' },
];
