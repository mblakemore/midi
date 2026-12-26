/** Shared primitives. OWNER: E may restyle; props are a contract. */
import { useEffect, useId, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { Icon } from './icons';
export { Icon, type IconName } from './icons';
export { reducedMotion, useReducedMotion, useFrame } from './motion';

type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'ghost' | 'danger'; on?: boolean; small?: boolean; icon?: boolean };
/** Icon buttons must pass aria-label. */
export function Button({ variant, on, small, icon, className, ...rest }: BtnProps) {
  const cls = ['sj-btn', variant, on && 'on', small && 'sm', icon && 'icon', className].filter(Boolean).join(' ');
  return <button type="button" className={cls} aria-pressed={on} {...rest} />;
}

export function Dialog({ title, onClose, width, className, children }: { title: string; onClose: () => void; width?: number; className?: string; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { const d = ref.current; if (d && !d.open) { d.showModal(); d.focus(); } }, []);
  return (
    <dialog ref={ref} tabIndex={-1} className={'sj-dialog' + (className ? ' ' + className : '')} aria-label={title} style={{ ['--w' as string]: (width ?? 720) + 'px' }}
      onCancel={(e) => { e.preventDefault(); onClose(); }} onClick={(e) => { if (e.target === ref.current) onClose(); }}>
      <header><h2>{title}</h2><Button variant="ghost" icon aria-label="Close" onClick={onClose}><Icon name="close" /></Button></header>
      <div className="body">{children}</div>
    </dialog>
  );
}

export function Segmented<T extends string | number>({ value, options, onChange, label }: { value: T; options: { value: T; label: ReactNode; title?: string }[]; onChange: (v: T) => void; label: string }) {
  return (
    <div className="sj-segment" role="group" aria-label={label}>
      {options.map((o) => <button type="button" key={String(o.value)} title={o.title} aria-pressed={o.value === value} onClick={() => onChange(o.value)}>{o.label}</button>)}
    </div>
  );
}

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

/** Rotary control. Drag vertically, wheel, or arrow keys; double-click resets. bipolar draws from the centre. */
export function Knob({ value, onChange, min = 0, max = 1, reset, label, format, size = 46, color = 'var(--accent)', bipolar }: {
  value: number; onChange: (v: number) => void; min?: number; max?: number; reset?: number; label: string; format?: (v: number) => string; size?: number; color?: string; bipolar?: boolean;
}) {
  const el = useRef<HTMLDivElement>(null);
  const live = useRef({ value, onChange }); live.current = { value, onChange };
  const span = max - min;
  const f = clamp((value - min) / span, 0, 1);
  const pt = (x: number) => { const a = ((-135 + 270 * x) * Math.PI) / 180; return (20 + 16 * Math.sin(a)).toFixed(2) + ' ' + (20 - 16 * Math.cos(a)).toFixed(2); };
  const arc = (a: number, b: number) => 'M' + pt(a) + 'A16 16 0 ' + (b - a > 2 / 3 ? 1 : 0) + ' 1 ' + pt(b);
  const from = bipolar ? Math.min(0.5, f) : 0, to = bipolar ? Math.max(0.5, f) : f;
  const nudge = (d: number) => live.current.onChange(clamp(live.current.value + d * span, min, max));
  useEffect(() => {
    const n = el.current; if (!n) return;
    const w = (e: WheelEvent) => { e.preventDefault(); nudge(-Math.sign(e.deltaY) * 0.03); };
    n.addEventListener('wheel', w, { passive: false });
    return () => n.removeEventListener('wheel', w);
  });
  const text = format ? format(value) : String(Math.round(f * 100));
  return (
    <div ref={el} className="sj-knob" role="slider" tabIndex={0} aria-label={label} aria-valuemin={min} aria-valuemax={max} aria-valuenow={value} aria-valuetext={text}
      onDoubleClick={() => reset !== undefined && onChange(reset)}
      onKeyDown={(e) => {
        const d = { ArrowUp: 0.02, ArrowRight: 0.02, ArrowDown: -0.02, ArrowLeft: -0.02, PageUp: 0.1, PageDown: -0.1 }[e.key];
        if (d) { e.preventDefault(); nudge(d); }
        else if (e.key === 'Home' || e.key === 'End') { e.preventDefault(); onChange(e.key === 'Home' ? min : max); }
      }}
      onPointerDown={(e) => {
        const n = e.currentTarget; n.setPointerCapture(e.pointerId);
        const y0 = e.clientY, v0 = value;
        const move = (m: PointerEvent) => live.current.onChange(clamp(v0 + ((y0 - m.clientY) / (m.shiftKey ? 600 : 160)) * span, min, max));
        const up = () => { n.removeEventListener('pointermove', move); n.removeEventListener('pointerup', up); n.removeEventListener('pointercancel', up); };
        n.addEventListener('pointermove', move); n.addEventListener('pointerup', up); n.addEventListener('pointercancel', up);
      }}>
      <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden="true">
        <path d={arc(0, 1)} fill="none" stroke="var(--line)" strokeWidth="3.4" strokeLinecap="round" />
        {to - from > 0.004 && <path d={arc(from, to)} fill="none" stroke={color} strokeWidth="3.4" strokeLinecap="round" />}
        <circle cx="20" cy="21" r="11.4" fill="rgb(0 0 0 / 0.28)" />
        <circle cx="20" cy="20" r="11.2" fill="var(--knob)" stroke="var(--line)" />
        <g transform={'rotate(' + (-135 + 270 * f) + ' 20 20)'}>
          <circle cx="20" cy="20" r="8" fill="none" stroke="var(--line)" strokeWidth="1" strokeDasharray="1.4 1.74" />
          <line x1="20" y1="10.4" x2="20" y2="16" stroke="var(--text)" strokeWidth="2.6" strokeLinecap="round" />
        </g>
      </svg>
      <span>{label}</span><span className="val">{text}</span>
    </div>
  );
}

/** On/off switch with its label. */
export function Toggle({ checked, onChange, label, hint }: { checked: boolean; onChange: (v: boolean) => void; label: ReactNode; hint?: ReactNode }) {
  const id = useId();
  return (
    <div className="sj-toggle">
      <label htmlFor={id}>{label}{hint && <small>{hint}</small>}</label>
      <button type="button" id={id} role="switch" aria-checked={checked} onClick={() => onChange(!checked)}><i /></button>
    </div>
  );
}

/** A button that opens a floating panel. Closes on outside press, Escape, or when children call close(). */
export function Popover({ label, trigger, className, panelClass, align = 'start', side = 'bottom', children }: {
  label: string; trigger: ReactNode; className?: string; panelClass?: string; align?: 'start' | 'center' | 'end'; side?: 'bottom' | 'top'; children: (close: () => void) => ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const press = (e: PointerEvent) => { if (!root.current?.contains(e.target as Node)) setOpen(false); };
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); e.preventDefault(); setOpen(false); button.current?.focus(); } };
    document.addEventListener('pointerdown', press, true);
    document.addEventListener('keydown', key, true);
    return () => { document.removeEventListener('pointerdown', press, true); document.removeEventListener('keydown', key, true); };
  }, [open]);
  return (
    <div className="sj-pop" ref={root}>
      <button ref={button} type="button" className={className ?? 'sj-btn'} aria-label={label} aria-haspopup="true" aria-expanded={open} onClick={() => setOpen(!open)}>{trigger}</button>
      {open && <div className={'sj-pop-panel ' + align + ' ' + side + (panelClass ? ' ' + panelClass : '')} role="group" aria-label={label}>{children(() => setOpen(false))}</div>}
    </div>
  );
}
