/** Small pieces shared by the studio screens. */
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { DEFAULT_PALETTE } from '../../defaults';
import type { NoteEvent, Pattern } from '../../types';
import { Button, Icon } from '../common';
import { currentTheme } from '../shell/themes';
import { patternTicks } from './notes';

export function useSize(ref: RefObject<HTMLElement | null>) {
  const [size, setSize] = useState({ w: 0, h: 0 });
  useLayoutEffect(() => {
    const el = ref.current; if (!el) return;
    const read = () => setSize((s) => (s.w === el.clientWidth && s.h === el.clientHeight ? s : { w: el.clientWidth, h: el.clientHeight }));
    read();
    const ro = new ResizeObserver(read); ro.observe(el);
    return () => ro.disconnect();
  }, [ref]);
  return size;
}

export function useCoarse() {
  const [coarse, set] = useState(() => matchMedia('(pointer: coarse)').matches);
  useEffect(() => { const m = matchMedia('(pointer: coarse)'), f = () => set(m.matches); m.addEventListener('change', f); return () => m.removeEventListener('change', f); }, []);
  return coarse;
}

/** Anchored panel on desktop, bottom sheet on a phone. Closes on Escape or an outside press and returns focus. */
export function Popover({ anchor, onClose, title, children, width = 280 }: { anchor: Element | { x: number; y: number }; onClose: () => void; title: string; children: ReactNode; width?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const close = useRef(onClose); close.current = onClose;
  useLayoutEffect(() => {
    const el = ref.current; if (!el) return;
    const place = () => {
      if (innerWidth < 600) { el.style.left = el.style.top = ''; return; }
      const a = anchor instanceof Element ? anchor.getBoundingClientRect() : { left: anchor.x, top: anchor.y, bottom: anchor.y };
      const b = el.getBoundingClientRect();
      const below = a.bottom + 6 + b.height <= innerHeight - 8;
      el.style.left = Math.max(8, Math.min(a.left, innerWidth - b.width - 8)) + 'px';
      el.style.top = Math.max(8, below ? a.bottom + 6 : Math.min(a.top - b.height - 6, innerHeight - b.height - 8)) + 'px';
    };
    place();
    const ro = new ResizeObserver(place); ro.observe(el);
    addEventListener('resize', place);
    return () => { ro.disconnect(); removeEventListener('resize', place); };
  }, [anchor]);
  useEffect(() => {
    const back = document.activeElement as HTMLElement | null;
    ref.current?.focus();
    const down = (e: PointerEvent) => { if (!ref.current?.contains(e.target as Node) && !(anchor instanceof Element && anchor.contains(e.target as Node))) close.current(); };
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); close.current(); } };
    addEventListener('pointerdown', down, true); addEventListener('keydown', key, true);
    return () => { removeEventListener('pointerdown', down, true); removeEventListener('keydown', key, true); if (back?.isConnected) back.focus({ preventScroll: true }); };
  }, [anchor]);
  return createPortal(
    <div ref={ref} className="st-pop" role="dialog" aria-label={title} tabIndex={-1} style={{ ['--pop-w' as string]: width + 'px' }}>
      <div className="st-pop-head"><strong>{title}</strong><Button small icon variant="ghost" aria-label="Close" onClick={onClose}><Icon name="close" size={16} /></Button></div>
      {children}
    </div>, document.body);
}

export function Swatches({ value, onChange, label = 'Colour' }: { value: string; onChange: (c: string) => void; label?: string }) {
  const colors = [...new Set([...currentTheme().padPalette, ...DEFAULT_PALETTE])].slice(0, 15);
  return (
    <div className="st-swatches" role="group" aria-label={label}>
      {colors.map((c) => <button type="button" key={c} style={{ background: c }} aria-label={'Colour ' + c} aria-pressed={c === value} onClick={() => onChange(c)} />)}
      <label className="st-swatch-any" title="Any colour"><input type="color" value={/^#[0-9a-f]{6}$/i.test(value) ? value : '#9b5cff'} onChange={(e) => onChange(e.target.value)} aria-label="Any colour" /></label>
    </div>
  );
}

export function Slider({ label, value, onChange, min = 0, max = 1, step = 0.01, text, ends, hideLabel }: {
  label: string; value: number; onChange: (v: number) => void; min?: number; max?: number; step?: number; text?: string; ends?: [string, string]; hideLabel?: boolean;
}) {
  return (
    <label className="st-slider">
      {!hideLabel && <span className="st-slider-top"><span>{label}</span><span className="st-num">{text ?? Math.round(value * 100) + '%'}</span></span>}
      <input type="range" className="st-range" style={{ ['--f' as string]: (value - min) / (max - min) }} aria-label={label} aria-valuetext={text} min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} />
      {ends && <span className="st-ends"><span>{ends[0]}</span><span>{ends[1]}</span></span>}
    </label>
  );
}

/** Text that saves when you leave it or press Enter, and forgets on Escape. */
export function NameField({ value, onSave, label }: { value: string; onSave: (v: string) => void; label: string }) {
  const [text, setText] = useState(value);
  const skip = useRef(false);
  useEffect(() => setText(value), [value]);
  return <input className="sj-input" aria-label={label} maxLength={40} value={text} onChange={(e) => setText(e.target.value)}
    onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); if (e.key === 'Escape') { skip.current = true; setText(value); } }}
    onBlur={() => { const v = text.trim(); if (!skip.current && v && v !== value) onSave(v); else setText(value); skip.current = false; }} />;
}

/** Tiny picture of a list of notes. Stretches to its box. */
export function NotePreview({ notes, pattern, color, drum }: { notes: NoteEvent[] | undefined; pattern: Pattern; color: string; drum: boolean }) {
  const len = patternTicks(pattern), seen = (notes ?? []).filter((e) => e.t < len);
  if (!seen.length) return null;
  let lo = drum ? 36 : 127, hi = drum ? 51 : 0;
  if (!drum) { for (const e of seen) { lo = Math.min(lo, e.n); hi = Math.max(hi, e.n); } const pad = Math.max(2, (12 - (hi - lo)) / 2); lo -= pad; hi += pad; }
  const h = 100 / (hi - lo + 1);
  return (
    <svg className="st-preview" viewBox={'0 0 ' + len + ' 100'} preserveAspectRatio="none" aria-hidden="true">
      <path style={{ fill: 'color-mix(in srgb, ' + color + ' 74%, var(--text))' }} d={seen.map((e) => { const y = clampPct((hi - e.n) * h), w = Math.max(len / 75, Math.min(e.d, len - e.t) - len / 300); return 'M' + e.t + ' ' + y.toFixed(1) + 'h' + w.toFixed(1) + 'v' + (h * 0.85).toFixed(1) + 'h-' + w.toFixed(1) + 'z'; }).join('')} />
    </svg>
  );
}
const clampPct = (v: number) => Math.min(100, Math.max(0, v));
