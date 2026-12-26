import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { bus, type BusEvents } from '../../bus';
import { Icon, type IconName } from '../common';

type Item = BusEvents['toast'] & { id: number };
const ICON: Record<NonNullable<Item['kind']>, IconName> = { info: 'help', success: 'check', error: 'warning', fun: 'sparkle' };
let next = 1;
/** An open modal dialog makes everything outside it inert, so toasts move inside the topmost one. */
const findHost = (): Element => [...document.querySelectorAll('dialog[open]')].at(-1) ?? document.body;

export default function Toasts() {
  const [items, setItems] = useState<Item[]>([]);
  const [host, setHost] = useState<Element>(document.body);
  const drop = (id: number) => setItems((l) => l.filter((t) => t.id !== id));
  useEffect(() => bus.on('toast', (t) => { setHost(findHost()); setItems((l) => [...l.filter((x) => x.text !== t.text), { ...t, id: next++ }].slice(-3)); }), []);
  useEffect(() => {
    if (!items.length) return;
    const watch = setInterval(() => setHost(findHost()), 200);
    return () => clearInterval(watch);
  }, [items.length]);
  return createPortal(
    <div className="shell-toasts" role="status" aria-live="polite">
      {items.map((t) => <Toast key={t.id} item={t} onDone={() => drop(t.id)} />)}
    </div>, host);
}

function Toast({ item, onDone }: { item: Item; onDone: () => void }) {
  const [hold, setHold] = useState(false);
  const kind = item.kind ?? 'info';
  useEffect(() => {
    if (hold) return;
    const t = setTimeout(onDone, kind === 'error' ? 9000 : item.action ? 7000 : 3200);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hold]);
  return (
    <div className={'shell-toast ' + kind} onPointerEnter={() => setHold(true)} onPointerLeave={() => setHold(false)} onFocus={() => setHold(true)} onBlur={() => setHold(false)}>
      <Icon name={ICON[kind]} size={18} />
      <span>{item.text}</span>
      {item.action && <button type="button" className="act" onClick={() => { item.action?.run(); onDone(); }}>{item.action.label}</button>}
      <button type="button" className="x" aria-label="Dismiss" onClick={onDone}><Icon name="close" size={16} /></button>
    </div>
  );
}
