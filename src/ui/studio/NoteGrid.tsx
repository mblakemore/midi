/** Canvas note editor. The piano roll, the pads lane and the free-timing drum view are the same editor with different rows. */
import { useCallback, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState, type Ref } from 'react';
import { transport } from '../../seq/transport';
import { useStore } from '../../store';
import { TICKS_PER_BAR, TICKS_PER_STEP, type NoteEvent, type Pattern } from '../../types';
import { useFrame } from '../common';
import { byTime, clamp, dedupe, newNote, patternTicks, quantiseNotes } from './notes';
import { useCoarse, useSize } from './parts';
import { clipboard, setNotes, useStudio } from './state';

export interface GridRow {
  key: string; label: string; emoji?: string; color?: string;
  /** Black piano key */
  dark?: boolean;
  /** In the project scale. Undefined when scales do not apply. */
  inKey?: boolean; root?: boolean;
  /** What a note on this row plays. */
  tpl: Pick<NoteEvent, 'n' | 'i' | 'x'>;
}
export interface NoteGridHandle {
  selectAll(): void; remove(): void; copy(): void; paste(): void; duplicate(): void;
  quantise(): void; shiftRows(rows: number): void; edit(fn: (n: NoteEvent[]) => NoteEvent[]): void;
}
interface Props {
  ref?: Ref<NoteGridHandle>;
  pattern: Pattern; trackId: string; label: string; color: string;
  rows: GridRow[]; rowOf: (n: NoteEvent) => number;
  /** Nearest row a note may land on (scale lock). */
  legal?: (row: number) => number;
  /** Move a note a number of steps up (positive), honouring the scale. */
  nudge: (row: number, steps: number) => number;
  ghosts?: NoteEvent[];
  audition: (row: GridRow, velocity: number) => () => void;
  piano?: boolean; keysWidth: number;
  onStatus?: (selected: number) => void;
}

const RULER = 24, LANE = 74;
const NONE: NoteEvent[] = [];
type Drag =
  | { kind: 'move' | 'resize'; id: string; tick: number; row: number; base: NoteEvent[]; moved: boolean; collapse: boolean }
  | { kind: 'new'; id: string; tick: number }
  | { kind: 'marquee'; x: number; y: number; x2: number; y2: number; keep: Set<string> }
  | { kind: 'pan'; x: number; y: number; left: number; top: number; moved: boolean; tick: number; row: number }
  | { kind: 'erase' };

const rounded = (g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) => { g.beginPath(); g.roundRect(x, y, w, h, Math.min(r, w / 2, h / 2)); };

export default function NoteGrid({ ref, pattern, trackId, label, color, rows, rowOf, legal = (r) => r, nudge, ghosts = NONE, audition, piano, keysWidth, onStatus }: Props) {
  const notes = pattern.notes[trackId] ?? NONE;
  const { rollTool: tool, grid, zoom, rowHeight, lane, set } = useStudio();
  const playing = useStore((s) => s.playing);
  const coarse = useCoarse();
  const scroller = useRef<HTMLDivElement>(null), body = useRef<HTMLCanvasElement>(null), keys = useRef<HTMLCanvasElement>(null);
  const ruler = useRef<HTMLCanvasElement>(null), low = useRef<HTMLCanvasElement>(null), line = useRef<HTMLDivElement>(null);
  const { w, h } = useSize(scroller);
  const len = patternTicks(pattern), base = coarse ? Math.max(24, rowHeight) : rowHeight;
  /* A handful of sounds gets taller rows; a keyboard keeps its size. */
  const rh = piano ? base : clamp(Math.floor(h / rows.length), base, 44);
  const ppt = Math.max((w - 2) / len, (w < 520 ? 250 : 118) / TICKS_PER_BAR) * zoom;
  const snap = grid || 1;

  const [selected, setSelectedState] = useState<Set<string>>(() => new Set());
  const [caret, setCaret] = useState(0);
  const [cursor, setCursor] = useState<{ tick: number; row: number } | null>(null);
  const [say, setSay] = useState('');
  const work = useRef<NoteEvent[] | null>(null), drag = useRef<Drag | null>(null), lastLen = useRef(TICKS_PER_STEP), lastVel = useRef(0.85), stopSound = useRef<(() => void) | null>(null);
  const setSelected = useCallback((s: Set<string>) => { setSelectedState(s); onStatus?.(s.size); }, [onStatus]);
  const shown = () => work.current ?? notes;
  const commit = (next: NoteEvent[], keep: Set<string> = selected) => { work.current = null; setNotes(pattern.id, trackId, () => dedupe(next, keep).sort(byTime)); };
  const hear = (row: number, v = 0.85, ms = 220) => { stopSound.current?.(); const stop = audition(rows[row], v); stopSound.current = stop; window.setTimeout(stop, ms); };
  useEffect(() => { setSelected(new Set()); setCursor(null); }, [pattern.id, trackId, setSelected]);
  useEffect(() => () => stopSound.current?.(), []);

  /* ---- drawing ---- */
  const byRow = useMemo(() => ghosts.map((e) => ({ e, r: rowOf(e) })).filter((g) => g.r >= 0), [ghosts, rowOf]);
  const paint = () => {
    const sc = scroller.current; if (!sc || !w) return;
    const css = getComputedStyle(document.documentElement), v = (n: string) => css.getPropertyValue(n).trim();
    const C = { bg: v('--bg-2'), row: v('--surface'), key: v('--surface-2'), line: v('--line'), text: v('--text'), dim: v('--text-dim'), accent: v('--accent'), hot: v('--accent-2') };
    const font = v('--font') || 'sans-serif', dpr = Math.min(2, devicePixelRatio || 1);
    const prep = (c: HTMLCanvasElement | null, cw: number, ch: number) => {
      if (!c) return null;
      const pw = Math.round(cw * dpr), ph = Math.round(ch * dpr);
      if (c.width !== pw || c.height !== ph) { c.width = pw; c.height = ph; }
      const g = c.getContext('2d'); if (!g) return null;
      g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, cw, ch); g.globalAlpha = 1; g.textBaseline = 'middle';
      return g;
    };
    const sx = sc.scrollLeft, sy = sc.scrollTop, X = (t: number) => t * ppt - sx, end = X(len);
    const r0 = Math.floor(sy / rh), r1 = Math.min(rows.length - 1, Math.ceil((sy + h) / rh));

    const g = prep(body.current, w, h);
    if (g) {
      for (let r = r0; r <= r1; r++) {
        const row = rows[r], y = r * rh - sy;
        g.fillStyle = row.inKey ? C.key : C.row; g.globalAlpha = row.inKey === undefined ? (r % 2 ? 0.6 : 0.95) : row.inKey ? 0.72 : 0.3; g.fillRect(0, y, Math.min(w, end), rh);
        if (row.root) { g.fillStyle = color; g.globalAlpha = 0.13; g.fillRect(0, y, Math.min(w, end), rh); }
        g.globalAlpha = 0.35; g.fillStyle = C.bg; g.fillRect(0, y + rh - 1, Math.min(w, end), 1);
      }
      const sub = snap * ppt >= 7 ? snap : TICKS_PER_STEP * ppt >= 7 ? TICKS_PER_STEP : 96;
      for (let t = Math.floor(sx / ppt / sub) * sub; t <= len && X(t) <= w; t += sub) {
        const bar = t % TICKS_PER_BAR === 0, beat = t % 96 === 0;
        g.globalAlpha = bar ? 1 : beat ? 0.6 : 0.24; g.fillStyle = C.line; g.fillRect(Math.round(X(t)), 0, bar ? 2 : 1, Math.min(h, rows.length * rh - sy));
      }
      for (const { e, r } of byRow) {
        const x = X(e.t), nw = e.d * ppt, y = r * rh - sy;
        if (e.t >= len || x + nw < 0 || x > w || y < -rh || y > h) continue;
        g.globalAlpha = 0.28; g.fillStyle = C.dim; rounded(g, x + 1, y + 3, Math.max(3, nw - 2), rh - 6, 4); g.fill();
      }
      g.textAlign = 'left';
      for (const e of shown()) {
        const r = rowOf(e), x = X(e.t), nw = Math.max(5, Math.min(e.d, len - e.t) * ppt - 1.5), y = r * rh - sy;
        if (r < 0 || e.t >= len || x + nw < 0 || x > w || y < -rh || y > h) continue;
        const on = selected.has(e.id), c = rows[r].color ?? color;
        rounded(g, x + 0.5, y + 1.5, nw, rh - 3, 5);
        g.globalAlpha = 1; g.fillStyle = C.bg; g.fill();
        g.globalAlpha = 0.35 + e.v * 0.65; g.fillStyle = c; g.fill();
        g.globalAlpha = 1;
        if ((e.p ?? 1) < 1) { g.save(); g.clip(); g.strokeStyle = C.bg; g.globalAlpha = 0.45; g.lineWidth = 2; for (let q = -rh; q < nw; q += 7) { g.beginPath(); g.moveTo(x + q, y + rh); g.lineTo(x + q + rh, y); g.stroke(); } g.restore(); }
        g.strokeStyle = C.text; g.lineWidth = on ? 2 : 1; g.globalAlpha = on ? 1 : 0.28; g.stroke(); g.globalAlpha = 1;
        const name = (e.p ?? 1) < 1 ? Math.round((e.p ?? 1) * 100) + '%' : rows[r].label;
        if (rh >= 16 && nw > 30) { g.font = '700 ' + Math.min(12, rh - 7) + 'px ' + font; g.fillStyle = '#0b0a1a'; g.globalAlpha = 0.85; g.save(); g.beginPath(); g.rect(x, y, nw - 6, rh); g.clip(); g.fillText(name, x + 6, y + rh / 2 + 0.5); g.restore(); g.globalAlpha = 1; }
      }
      const d = drag.current;
      if (d?.kind === 'marquee') {
        const mx = Math.min(d.x, d.x2) - sx, my = Math.min(d.y, d.y2) - sy, mw = Math.abs(d.x2 - d.x), mh = Math.abs(d.y2 - d.y);
        g.globalAlpha = 0.18; g.fillStyle = C.hot; g.fillRect(mx, my, mw, mh); g.globalAlpha = 1; g.strokeStyle = C.hot; g.lineWidth = 1; g.strokeRect(mx + 0.5, my + 0.5, mw, mh);
      }
      if (cursor) { g.strokeStyle = C.hot; g.lineWidth = 2; g.strokeRect(X(cursor.tick) + 1, cursor.row * rh - sy + 1, Math.max(8, snap * ppt) - 2, rh - 2); }
    }

    const k = prep(keys.current, keysWidth, h);
    if (k) for (let r = r0; r <= r1; r++) {
      const row = rows[r], y = r * rh - sy;
      if (piano) {
        k.fillStyle = row.dark ? '#1a1730' : '#ece8fb'; k.fillRect(0, y, keysWidth, rh - 1);
        if (row.inKey === false) { k.globalAlpha = 0.5; k.fillStyle = C.bg; k.fillRect(0, y, keysWidth, rh - 1); k.globalAlpha = 1; }
        if (row.root) { k.fillStyle = color; k.fillRect(0, y, 5, rh - 1); }
        if (rh >= 15 || row.tpl.n % 12 === 0) { k.fillStyle = row.dark ? '#cfc8ee' : '#1a1730'; k.textAlign = 'right'; k.font = (row.tpl.n % 12 === 0 ? '800 ' : '600 ') + Math.min(11, rh - 4) + 'px ' + font; k.fillText(row.label, keysWidth - 7, y + rh / 2); }
      } else {
        k.fillStyle = C.row; k.fillRect(0, y, keysWidth, rh - 1);
        k.fillStyle = row.color ?? color; k.fillRect(0, y, 4, rh - 1);
        k.fillStyle = C.text; k.textAlign = 'left'; k.font = '650 12px ' + font; k.save(); k.beginPath(); k.rect(0, y, keysWidth - 4, rh); k.clip();
        k.fillText((row.emoji ? row.emoji + ' ' : '') + row.label, 10, y + rh / 2); k.restore();
      }
    }

    const u = prep(ruler.current, w, RULER);
    if (u) {
      u.font = '700 11px ' + font; u.textAlign = 'left';
      const beats = 96 * ppt > 34;
      for (let t = 0; t < len; t += beats ? 96 : TICKS_PER_BAR) {
        const x = X(t); if (x < -40 || x > w) continue;
        const bar = t % TICKS_PER_BAR === 0;
        u.fillStyle = C.line; u.fillRect(Math.round(x), bar ? 4 : 14, bar ? 2 : 1, RULER);
        u.fillStyle = bar ? C.text : C.dim; u.fillText(bar ? String(t / TICKS_PER_BAR + 1) : Math.floor(t / TICKS_PER_BAR) + 1 + '.' + (((t / 96) % 4) + 1), x + 6, RULER / 2);
      }
      const cx = X(caret); u.fillStyle = C.hot; u.beginPath(); u.moveTo(cx - 5, RULER - 8); u.lineTo(cx + 5, RULER - 8); u.lineTo(cx, RULER); u.fill();
    }

    const l = prep(low.current, w, LANE);
    if (l) {
      l.fillStyle = C.line; l.globalAlpha = 0.5; for (const f of [0.5, 1]) l.fillRect(0, laneY(f), Math.min(w, end), 1); l.globalAlpha = 1;
      for (const e of shown()) {
        const x = X(e.t); if (e.t >= len || x < -10 || x > w + 10) continue;
        const r = rowOf(e), f = lane === 'velocity' ? e.v : e.p ?? 1, y = laneY(f);
        l.fillStyle = selected.has(e.id) ? C.text : rows[r]?.color ?? color; l.globalAlpha = selected.size && !selected.has(e.id) ? 0.45 : 0.95;
        l.fillRect(x + 1, y, 3, LANE - 3 - y); l.beginPath(); l.arc(x + 2.5, y, 4.5, 0, 7); l.fill();
      }
      l.globalAlpha = 1;
    }
  };
  const queued = useRef(0), livePaint = useRef(paint); livePaint.current = paint;
  const redraw = useCallback(() => { if (!queued.current) queued.current = requestAnimationFrame(() => { queued.current = 0; livePaint.current(); }); }, []);
  useLayoutEffect(() => { livePaint.current(); });
  useEffect(() => {
    const mo = new MutationObserver(redraw);
    mo.observe(document.documentElement, { attributes: true });
    return () => { mo.disconnect(); cancelAnimationFrame(queued.current); queued.current = 0; };
  }, [redraw]);

  /* Open on the notes, or on a comfortable middle. */
  const rowsKey = rows.length + rows[0]?.key, ready = h > 0;
  useLayoutEffect(() => {
    const sc = scroller.current; if (!sc || !ready) return;
    const used = [...notes, ...ghosts].map(rowOf).filter((r) => r >= 0).sort((a, b) => a - b);
    const mid = used.length ? used[used.length >> 1] : rows.findIndex((r) => r.tpl.n <= 62);
    sc.scrollTop = (mid + 0.5) * rh - sc.clientHeight / 2; sc.scrollLeft = 0;
    // Only when the document or the row set changes, never while editing.
  }, [pattern.id, trackId, rowsKey, ready]);

  /* ---- pointer ---- */
  const at = (e: { clientX: number; clientY: number }) => {
    const sc = scroller.current as HTMLDivElement, b = sc.getBoundingClientRect();
    const x = e.clientX - b.left + sc.scrollLeft, y = e.clientY - b.top + sc.scrollTop;
    return { x, y, tick: x / ppt, row: clamp(Math.floor(y / rh), 0, rows.length - 1) };
  };
  const hit = (p: { x: number; row: number }) => {
    const list = shown(), slack = coarse ? 5 : 0;
    for (let i = list.length - 1; i >= 0; i--) {
      const e = list[i]; if (rowOf(e) !== p.row || e.t >= len) continue;
      const a = e.t * ppt, z = a + Math.max(5, e.d * ppt);
      if (p.x >= a - slack && p.x <= z + slack) return { note: e, edge: p.x > z - Math.min(coarse ? 14 : 8, (z - a) / 3) };
    }
    return null;
  };
  const floorSnap = (t: number) => clamp(Math.floor(t / snap) * snap, 0, len - snap);
  const add = (tick: number, row: number, v = lastVel.current) => {
    const r = legal(row), t = floorSnap(tick), e: NoteEvent = { ...newNote(t, rows[r].tpl.n, Math.min(lastLen.current, len - t), v), ...rows[r].tpl };
    if (e.i === undefined) delete e.i; if (e.x === undefined) delete e.x;
    hear(r, v); return e;
  };
  const down = (ev: React.PointerEvent) => {
    if (ev.button === 1) return;
    const p = at(ev), found = hit(p), touch = ev.pointerType === 'touch';
    (ev.currentTarget as HTMLElement).setPointerCapture(ev.pointerId);
    scroller.current?.focus({ preventScroll: true });
    setCursor(null);
    if (ev.button === 2 || tool === 'erase') {
      drag.current = { kind: 'erase' };
      if (found) { work.current = shown().filter((e) => e.id !== found.note.id); redraw(); }
      return;
    }
    if (found) {
      const id = found.note.id, multi = ev.shiftKey || ev.ctrlKey || ev.metaKey;
      if (multi) { const s = new Set(selected); if (!s.delete(id)) s.add(id); setSelected(s); return; }
      const inside = selected.has(id);
      if (!inside) setSelected(new Set([id]));
      lastLen.current = found.note.d; lastVel.current = found.note.v;
      drag.current = { kind: found.edge ? 'resize' : 'move', id, tick: p.tick, row: p.row, base: notes, moved: false, collapse: inside && selected.size > 1 };
      if (!playing) hear(p.row, found.note.v);
      return;
    }
    if (tool === 'select' || ev.shiftKey) { drag.current = { kind: 'marquee', x: p.x, y: p.y, x2: p.x, y2: p.y, keep: ev.shiftKey ? selected : new Set() }; return; }
    if (touch) { const sc = scroller.current as HTMLDivElement; drag.current = { kind: 'pan', x: ev.clientX, y: ev.clientY, left: sc.scrollLeft, top: sc.scrollTop, moved: false, tick: p.tick, row: p.row }; return; }
    const e = add(p.tick, p.row);
    work.current = [...notes, e]; setSelected(new Set([e.id])); drag.current = { kind: 'new', id: e.id, tick: e.t };
  };
  const picked = (id: string) => (selected.has(id) ? selected : new Set([id]));
  const move = (ev: React.PointerEvent) => {
    const p = at(ev), d = drag.current, sc = scroller.current as HTMLDivElement;
    if (!d) { const f = hit(p); sc.style.cursor = tool === 'erase' ? 'crosshair' : f ? (f.edge ? 'ew-resize' : 'grab') : tool === 'select' ? 'crosshair' : 'cell'; return; }
    if (d.kind === 'pan') {
      const dx = ev.clientX - d.x, dy = ev.clientY - d.y;
      if (d.moved || Math.hypot(dx, dy) > 7) { d.moved = true; sc.scrollLeft = d.left - dx; sc.scrollTop = d.top - dy; }
      return;
    }
    const b = sc.getBoundingClientRect();
    if (ev.clientX > b.right - 8) sc.scrollLeft += 12; else if (ev.clientX < b.left + 8) sc.scrollLeft -= 12;
    if (ev.clientY > b.bottom - 8) sc.scrollTop += 10; else if (ev.clientY < b.top + 8) sc.scrollTop -= 10;
    const fine = ev.altKey ? 1 : snap;
    if (d.kind === 'marquee') {
      d.x2 = p.x; d.y2 = p.y;
      const [xa, xb, ya, yb] = [Math.min(d.x, d.x2), Math.max(d.x, d.x2), Math.min(d.y, d.y2), Math.max(d.y, d.y2)];
      setSelected(new Set([...d.keep, ...notes.filter((e) => { const r = rowOf(e); return r >= 0 && e.t < len && e.t * ppt < xb && (e.t + e.d) * ppt > xa && r * rh < yb && (r + 1) * rh > ya; }).map((e) => e.id)]));
    } else if (d.kind === 'erase') {
      const f = hit(p); if (f) work.current = shown().filter((e) => e.id !== f.note.id);
    } else if (d.kind === 'new') {
      const end = Math.max(d.tick + fine, Math.ceil(p.tick / fine) * fine);
      work.current = shown().map((e) => (e.id === d.id ? { ...e, d: Math.min(end, len) - e.t } : e));
    } else if (d.kind === 'resize') {
      const lead = d.base.find((e) => e.id === d.id); if (!lead) return;
      const grow = Math.max(fine, Math.round((lead.t + lead.d + p.tick - d.tick) / fine) * fine - lead.t) - lead.d, ids = picked(d.id);
      if (grow || d.moved) { d.moved = true; work.current = d.base.map((e) => (ids.has(e.id) ? { ...e, d: clamp(e.d + grow, Math.min(fine, e.d), Math.max(1, len - e.t)) } : e)); }
    } else {
      const lead = d.base.find((e) => e.id === d.id); if (!lead) return;
      const ids = picked(d.id), group = d.base.filter((e) => ids.has(e.id));
      let dt = Math.abs(p.tick - d.tick) * ppt < 4 && !d.moved ? 0 : Math.round((lead.t + p.tick - d.tick) / fine) * fine - lead.t;
      dt = clamp(dt, -Math.min(...group.map((e) => e.t)), len - fine - Math.max(...group.map((e) => e.t)));
      let dr = p.row - d.row;
      const rs = group.map(rowOf).filter((r) => r >= 0); dr = clamp(dr, -Math.min(...rs), rows.length - 1 - Math.max(...rs));
      if (!dt && !dr && !d.moved) return;
      const before = shown().find((e) => e.id === d.id);
      d.moved = true;
      work.current = d.base.map((e) => { if (!ids.has(e.id)) return e; const r = rowOf(e); return r < 0 || !dr ? { ...e, t: e.t + dt } : retarget({ ...e, t: e.t + dt }, rows[legal(r + dr)]); });
      const after = work.current.find((e) => e.id === d.id);
      if (before && after && rowOf(before) !== rowOf(after)) hear(rowOf(after), after.v);
    }
    redraw();
  };
  const up = (ev: React.PointerEvent) => {
    const d = drag.current; drag.current = null;
    if (!d) return;
    if (ev.type === 'pointercancel') { work.current = null; redraw(); return; }
    if (d.kind === 'pan' && !d.moved) { const e = add(d.tick, d.row); setSelected(new Set([e.id])); commit([...notes, e], new Set([e.id])); }
    else if ((d.kind === 'move' || d.kind === 'resize') && !d.moved && d.collapse) setSelected(new Set([d.id]));
    else if (work.current) {
      const e = 'id' in d ? work.current.find((x) => x.id === d.id) : undefined;
      if (e) lastLen.current = e.d;
      commit(work.current, 'id' in d ? picked(d.id) : new Set());
    }
    redraw();
  };
  const dbl = (ev: React.MouseEvent) => { const f = hit(at(ev)); if (f && tool !== 'erase' && !fresh.current) commit(notes.filter((e) => e.id !== f.note.id)); };
  /* A double click that has just drawn a note must not delete it again. */
  const fresh = useRef(false), drawnAt = useRef(0);
  const downTracked = (ev: React.PointerEvent) => { const before = hit(at(ev)); if (!before) drawnAt.current = ev.timeStamp; fresh.current = ev.timeStamp - drawnAt.current < 600; down(ev); };

  useEffect(() => {
    const sc = scroller.current; if (!sc) return;
    const wheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      const next = clamp(useStudio.getState().zoom * (e.deltaY < 0 ? 1.2 : 1 / 1.2), 1, 12), x = e.clientX - sc.getBoundingClientRect().left, keep = (sc.scrollLeft + x) / useStudio.getState().zoom;
      set({ zoom: next });
      requestAnimationFrame(() => { sc.scrollLeft = keep * next - x; });
    };
    sc.addEventListener('wheel', wheel, { passive: false });
    return () => sc.removeEventListener('wheel', wheel);
  }, [set]);

  /* ---- loudness / chance lane ---- */
  const laneDrag = useRef<{ y: number; base: NoteEvent[]; group: boolean; x: number } | null>(null);
  const laneMove = (ev: React.PointerEvent) => {
    const d = laneDrag.current; if (!d) return;
    const b = (ev.currentTarget as HTMLElement).getBoundingClientRect(), x = ev.clientX - b.left + (scroller.current?.scrollLeft ?? 0), y = ev.clientY - b.top;
    const f = clamp((LANE - 3 - y) / (LANE - 13), 0.05, 1);
    const put = (e: NoteEvent, v: number): NoteEvent => { if (lane === 'velocity') return { ...e, v: clamp(v, 0.05, 1) }; const { p: _drop, ...rest } = e; const p = Math.round(clamp(v, 0.05, 1) * 20) / 20; return p >= 1 ? rest : { ...rest, p }; };
    if (d.group) { const dv = (d.y - ev.clientY) / (LANE - 13); work.current = d.base.map((e) => (selected.has(e.id) ? put(e, (lane === 'velocity' ? e.v : e.p ?? 1) + dv) : e)); }
    else {
      const [a, z] = [Math.min(d.x, x) - 7, Math.max(d.x, x) + 7];
      work.current = shown().map((e) => (e.t < len && e.t * ppt + 2 >= a && e.t * ppt + 2 <= z ? put(e, f) : e)); d.x = x;
    }
    redraw();
  };
  const laneDown = (ev: React.PointerEvent) => {
    const el = ev.currentTarget as HTMLElement, x = ev.clientX - el.getBoundingClientRect().left + (scroller.current?.scrollLeft ?? 0);
    el.setPointerCapture(ev.pointerId);
    laneDrag.current = { y: ev.clientY, base: notes, x, group: selected.size > 1 && notes.some((e) => selected.has(e.id) && Math.abs(e.t * ppt - x) < 9) };
    laneMove(ev);
  };
  const laneUp = () => { if (!laneDrag.current) return; laneDrag.current = null; if (work.current) commit(work.current); redraw(); };

  /* ---- actions ---- */
  const chosen = () => (selected.size ? notes.filter((e) => selected.has(e.id)) : notes.filter((e) => e.t < len));
  const take = () => {
    const list = chosen(); if (!list.length) return;
    const t0 = Math.floor(Math.min(...list.map((e) => e.t)) / 96) * 96, end = Math.ceil(Math.max(...list.map((e) => e.t + e.d)) / 96) * 96;
    clipboard.notes = list.map((e) => ({ ...e, t: e.t - t0 })); clipboard.span = end - t0;
    setCaret(end < len ? end : 0);
  };
  const place = (list: NoteEvent[], t0: number, span: number) => {
    const made = list.map((e) => ({ ...e, id: newNote(0, 0).id, t: e.t + t0 })).filter((e) => e.t < len);
    if (!made.length) return;
    const ids = new Set(made.map((e) => e.id));
    commit([...notes, ...made], ids); setSelected(ids); setCaret(t0 + span < len ? t0 + span : 0);
  };
  const api: NoteGridHandle = {
    selectAll: () => setSelected(new Set(notes.filter((e) => e.t < len).map((e) => e.id))),
    remove: () => { if (selected.size) { commit(notes.filter((e) => !selected.has(e.id))); setSelected(new Set()); } },
    copy: () => { take(); setSay(clipboard.notes.length + ' notes copied'); },
    paste: () => place(clipboard.notes, caret, clipboard.span),
    duplicate: () => {
      const list = chosen(); if (!list.length) return;
      const t0 = Math.floor(Math.min(...list.map((e) => e.t)) / 96) * 96, span = Math.ceil((Math.max(...list.map((e) => e.t + e.d)) - t0) / 96) * 96;
      place(list.map((e) => ({ ...e, t: e.t - t0 })), t0 + span < len ? t0 + span : 0, span);
    },
    quantise: () => commit(quantiseNotes(notes, snap > 1 ? snap : TICKS_PER_STEP, len, selected.size ? selected : undefined)),
    shiftRows: (steps) => {
      const ids = new Set(chosen().map((e) => e.id));
      const next = notes.map((e) => { const r = rowOf(e); return ids.has(e.id) && r >= 0 ? retarget(e, rows[nudge(r, steps)]) : e; });
      commit(next, ids);
      const first = next.find((e) => ids.has(e.id)); if (first && !playing) hear(rowOf(first), first.v);
    },
    edit: (fn) => commit(fn(notes)),
  };
  useImperativeHandle(ref, () => api);

  const reveal = (tick: number, row: number) => {
    const sc = scroller.current; if (!sc) return;
    const x = tick * ppt, y = row * rh;
    if (x < sc.scrollLeft || x > sc.scrollLeft + w - 30) sc.scrollLeft = x - w / 3;
    if (y < sc.scrollTop || y > sc.scrollTop + h - rh) sc.scrollTop = y - h / 2;
  };
  const key = (e: React.KeyboardEvent) => {
    const cmd = e.ctrlKey || e.metaKey, k = e.key.toLowerCase();
    const arrows: Record<string, [number, number]> = { arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, 1], arrowdown: [0, -1] };
    const go = arrows[k];
    if (cmd && k === 'a') api.selectAll();
    else if (cmd && k === 'c') api.copy();
    else if (cmd && k === 'x') { api.copy(); api.remove(); }
    else if (cmd && k === 'v') api.paste();
    else if (cmd && k === 'd') api.duplicate();
    else if (cmd) return;
    else if (go && selected.size && !cursor) {
      const [dx, dy] = go, group = notes.filter((n) => selected.has(n.id));
      if (dx && e.shiftKey) commit(notes.map((n) => (selected.has(n.id) ? { ...n, d: clamp(n.d + dx * snap, Math.min(n.d, snap), Math.max(1, len - n.t)) } : n)));
      else if (dx) { const dt = clamp(dx * snap, -Math.min(...group.map((n) => n.t)), Math.max(0, len - 1 - Math.max(...group.map((n) => n.t)))); if (dt) commit(notes.map((n) => (selected.has(n.id) ? { ...n, t: n.t + dt } : n))); }
      else if (e.shiftKey && piano) commit(notes.map((n) => (selected.has(n.id) && n.n + dy * 12 >= 0 && n.n + dy * 12 < 128 ? { ...n, n: n.n + dy * 12 } : n)));
      else api.shiftRows(dy);
    } else if (go) {
      const c = cursor ?? { tick: caret, row: clamp(Math.floor(((scroller.current?.scrollTop ?? 0) + h / 2) / rh), 0, rows.length - 1) };
      const next = cursor ? { tick: clamp(c.tick + go[0] * snap, 0, len - snap), row: clamp(c.row - go[1], 0, rows.length - 1) } : c;
      setSelected(new Set()); setCursor(next); reveal(next.tick, next.row);
      setSay(rows[next.row].label + ', bar ' + (Math.floor(next.tick / TICKS_PER_BAR) + 1) + ' step ' + (Math.floor((next.tick % TICKS_PER_BAR) / TICKS_PER_STEP) + 1));
    } else if (k === 'enter' && cursor) {
      const f = notes.find((n) => rowOf(n) === cursor.row && n.t <= cursor.tick && n.t + n.d > cursor.tick);
      if (f) commit(notes.filter((n) => n !== f)); else { const n = add(cursor.tick, cursor.row); commit([...notes, n], new Set([n.id])); }
      setSay(f ? 'Note removed' : 'Note added');
    } else if (k === 'delete' || k === 'backspace') api.remove();
    else if (k === 'escape' && (selected.size || cursor)) { setSelected(new Set()); setCursor(null); }
    else return;
    e.preventDefault(); e.stopPropagation();
  };

  /* ---- playhead ---- */
  useFrame(() => {
    const p = transport.position(), el = line.current, sc = scroller.current;
    if (!el || !sc) return;
    const x = p.tick * ppt, here = p.playing && p.patternId === pattern.id;
    if (here && useStudio.getState().follow && !drag.current && sc.scrollWidth > sc.clientWidth + 2 && (x < sc.scrollLeft || x > sc.scrollLeft + w - 12)) sc.scrollLeft = Math.floor(p.tick / TICKS_PER_BAR) * TICKS_PER_BAR * ppt;
    const left = x - sc.scrollLeft;
    el.style.opacity = here && left >= 0 && left <= w ? '1' : '0';
    el.style.transform = 'translateX(' + left + 'px)';
  }, playing);
  useEffect(() => { if (!playing && line.current) line.current.style.opacity = '0'; }, [playing]);

  const rulerSet = (e: React.PointerEvent) => { if (e.buttons || e.type === 'pointerdown') setCaret(clamp(Math.round(((e.clientX - e.currentTarget.getBoundingClientRect().left + (scroller.current?.scrollLeft ?? 0)) / ppt) / 24) * 24, 0, len - 24)); };
  return (
    <div className="st-ng" style={{ ['--keys' as string]: keysWidth + 'px' }}>
      <div className="st-ng-corner" />
      <canvas ref={ruler} className="st-ng-ruler" style={{ height: RULER }} title="Click to set where Paste goes" onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); rulerSet(e); }} onPointerMove={rulerSet} />
      <canvas ref={keys} className="st-ng-keys" aria-hidden="true"
        onPointerDown={(e) => { const sc = scroller.current; if (!sc) return; e.currentTarget.setPointerCapture(e.pointerId); const r = Math.floor((e.clientY - e.currentTarget.getBoundingClientRect().top + sc.scrollTop) / rh); if (rows[r]) { stopSound.current?.(); stopSound.current = audition(rows[r], 0.85); } }}
        onPointerUp={() => stopSound.current?.()} onPointerCancel={() => stopSound.current?.()} />
      <div className="st-ng-body">
        <canvas ref={body} aria-hidden="true" />
        <div ref={scroller} className="st-ng-scroll" tabIndex={0} role="application" aria-label={label + '. Arrow keys move, Enter adds or removes a note, Delete removes the selection.'}
          onScroll={redraw} onKeyDown={key}>
          <div style={{ width: Math.max(w, len * ppt), height: rows.length * rh }} onPointerDown={downTracked} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onDoubleClick={dbl} onContextMenu={(e) => e.preventDefault()} />
        </div>
        <div ref={line} className="st-playline" />
      </div>
      <button type="button" className="st-ng-lane-pick" onClick={() => set({ lane: lane === 'velocity' ? 'chance' : 'velocity' })} title="Switch between loudness and chance" aria-label={'Showing ' + (lane === 'velocity' ? 'loudness' : 'chance') + '. Switch.'}>
        <span>{lane === 'velocity' ? 'Loud' : 'Chance'}</span><small>⇅</small></button>
      <canvas ref={low} className="st-ng-lane" style={{ height: LANE }} aria-hidden="true" onPointerDown={laneDown} onPointerMove={laneMove} onPointerUp={laneUp} onPointerCancel={laneUp} />
      <span className="st-sr" aria-live="polite">{say}</span>
    </div>
  );
}
const laneY = (f: number) => LANE - 3 - f * (LANE - 13);

/** Give a note the sound of another row. */
function retarget(e: NoteEvent, row: GridRow): NoteEvent {
  const { i: _i, x: _x, ...rest } = e;
  return { ...rest, n: row.tpl.n, ...(row.tpl.i !== undefined ? { i: row.tpl.i } : {}), ...(row.tpl.x ? { x: row.tpl.x } : {}) };
}
