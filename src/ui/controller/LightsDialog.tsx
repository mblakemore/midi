/** Design the colours of the real pads and send them to the Starrypad. */
import { useEffect, useMemo, useRef, useState } from 'react';
import { bus, toast } from '../../bus';
import { uid } from '../../defaults';
import { useLive } from '../../input/live';
import { loadBackup, readLights, restoreAll, sendLights } from '../../midi/lightsDevice';
import { LEDS, lightsOf, type Lights } from '../../midi/padLights';
import { getState, useStore } from '../../store';
import { Button, Dialog, Segmented } from '../common';
import { inkOn } from '../common/color';
import { currentTheme, THEMES } from '../shell/themes';
import { BANK_LETTERS } from './assign';
import { DESIGNS, fromPads, fromTheme, loadDesigns, shuffled, storeDesigns } from './lightDesigns';
import './lights.css';

type Side = keyof Lights;
const ORDER = [12, 13, 14, 15, 8, 9, 10, 11, 4, 5, 6, 7, 0, 1, 2, 3];
const same = (a: Lights, b: Lights) => a.idle.join() === b.idle.join() && a.hit.join() === b.hit.join();
const Mini = ({ lights }: { lights: Lights }) => <span className="li-mini" aria-hidden="true">{ORDER.map((i) => <i key={i} style={{ background: LEDS[lights.idle[i]].hex }} />)}</span>;

export default function LightsDialog() {
  const pads = useStore((s) => s.project.pads), custom = useStore((s) => s.settings.customThemes), themeId = useStore((s) => s.settings.themeId);
  const [stored, setStored] = useState(loadDesigns);
  const [lights, setLights] = useState<Lights>(() => stored.draft ?? fromTheme(currentTheme()));
  const [side, setSide] = useState<Side>('idle'), [brush, setBrush] = useState(1);
  const [pressed, setPressed] = useState<ReadonlySet<number>>(new Set());
  const [work, setWork] = useState<string | null>(null), [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const [name, setName] = useState(''), [backup, setBackup] = useState(loadBackup);
  const past = useRef<Lights[]>([]), painting = useRef(false);

  useEffect(() => { const next = { ...stored, draft: lights }; storeDesigns(next); }, [lights, stored]);
  // Hitting the real pads previews them here, without making the app play or change pages.
  useEffect(() => {
    useLive.setState({ testing: true });
    const set = (pad: number, on: boolean) => setPressed((s) => { const n = new Set(s); if (on) n.add(pad); else n.delete(pad); return n; });
    const offs = [bus.on('pad:down', (e) => e.source === 'midi' && set(e.pad, true)), bus.on('pad:up', (e) => e.source === 'midi' && set(e.pad, false))];
    const stop = () => { painting.current = false; };
    addEventListener('pointerup', stop); addEventListener('pointercancel', stop);
    return () => { offs.forEach((f) => f()); useLive.setState({ testing: false }); removeEventListener('pointerup', stop); removeEventListener('pointercancel', stop); };
  }, []);

  const keep = () => { past.current = [...past.current, lights].slice(-40); };
  const use = (l: Lights) => { if (same(l, lights)) return; keep(); setLights({ idle: [...l.idle], hit: [...l.hit] }); setNote(null); };
  const undo = () => { const l = past.current.pop(); if (l) { setLights(l); setNote(null); } };
  const paint = (list: number[]) => { setNote(null); setLights((l) => ({ ...l, [side]: l[side].map((c, i) => (list.includes(i) ? brush : c)) })); };
  const bankPads = (b: number) => Array.from({ length: 16 }, (_, i) => b * 16 + i);

  const run = async (job: (say: (t: string) => void) => Promise<string>) => {
    setNote(null); setWork('Starting…');
    try { setNote({ ok: true, text: await job(setWork) }); } catch (e) { setNote({ ok: false, text: e instanceof Error ? e.message : String(e) }); }
    setWork(null); setBackup(loadBackup());
  };
  const send = () => run(async (say) => ((await sendLights(lights, say)) ? 'Done! Your Starrypad has its new colours and keeps them.' : 'Your Starrypad already has exactly these colours.'));
  const read = () => run(async (say) => { use(await readLights(say)); return 'These are the colours in your Starrypad now.'; });
  const restore = () => run(async (say) => { await restoreAll(say); if (backup) use(lightsOf(backup.blocks)); return 'Your Starrypad is back to how StarJam first found it.'; });
  const toScreen = () => {
    getState().edit((p) => { lights.idle.forEach((c, i) => { const led = c || lights.hit[i]; if (led) p.pads[i].color = LEDS[led].hex; }); });
    toast('Your on-screen pads match now', 'success', { label: 'Undo', run: () => getState().undo() });
  };
  const save = () => {
    const title = name.trim() || 'My lights ' + (stored.saved.length + 1);
    const next = { draft: lights, saved: [{ id: uid('light'), name: title, lights }, ...stored.saved].slice(0, 60) };
    if (!storeDesigns(next)) { toast('This browser would not save the design', 'error'); return; }
    setStored(next); setName(''); toast('Saved “' + title + '”', 'success');
  };
  const remove = (id: string) => { const old = stored; setStored({ ...old, saved: old.saved.filter((s) => s.id !== id) }); toast('Design deleted', 'info', { label: 'Undo', run: () => { storeDesigns(old); setStored(old); } }); };

  const themes = useMemo(() => [...custom, ...THEMES].sort((a, b) => Number(b.id === themeId) - Number(a.id === themeId)).map((t) => ({ id: t.id, name: t.name, lights: fromTheme(t) })), [custom, themeId]);
  const mine = useMemo(() => fromPads(pads), [pads]);
  const tile = (key: string, label: string, l: Lights, onDelete?: () => void) => (
    <span className="li-tile" key={key}>
      <button type="button" aria-pressed={same(l, lights)} disabled={!!work} onClick={() => use(l)}><Mini lights={l} />{label}</button>
      {onDelete && <button type="button" className="del" aria-label={'Delete ' + label} disabled={!!work} onClick={onDelete}>×</button>}
    </span>
  );
  return (
    <Dialog title="Starrypad lights" width={1060} onClose={() => { if (!work) getState().set({ dialog: null }); }}>
      <div className="li">
        <div className="li-banks">
          {BANK_LETTERS.map((letter, b) => (
            <section key={letter} aria-label={'Bank ' + letter}>
              <header><b>Bank {letter}</b><Button small disabled={!!work} aria-label={'Fill bank ' + letter} onClick={() => { keep(); paint(bankPads(b)); }}>Fill</Button></header>
              <div className="li-pads">
                {ORDER.map((n) => {
                  const i = b * 16 + n, shown = pressed.has(i) ? lights.hit[i] : lights[side][i], other = lights[side === 'idle' ? 'hit' : 'idle'][i];
                  return (
                    <button type="button" key={n} data-light={i} data-led={shown} disabled={!!work} className={shown ? 'lit' : ''} style={{ ['--c' as string]: LEDS[shown].hex, color: inkOn(LEDS[shown].hex) }}
                      aria-label={'Bank ' + letter + ' pad ' + (n + 1) + ', ' + LEDS[lights.idle[i]].name + ' at rest, ' + LEDS[lights.hit[i]].name + ' when hit'}
                      onPointerDown={(e) => { if (e.button) return; e.currentTarget.releasePointerCapture?.(e.pointerId); painting.current = true; keep(); paint([i]); }}
                      onPointerEnter={() => { if (painting.current) paint([i]); }}
                      onClick={(e) => { if (e.detail === 0) { keep(); paint([i]); } }}>
                      {n + 1}<i style={{ background: LEDS[other].hex }} />
                    </button>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
        <div className="li-tools">
          <Segmented label="Which colour to paint" value={side} onChange={setSide} options={[{ value: 'idle', label: 'At rest' }, { value: 'hit', label: 'When hit' }]} />
          <div className="li-brushes" role="group" aria-label="Paint colour">{LEDS.map((l, i) => <button type="button" key={l.name} aria-label={l.name} title={l.name} aria-pressed={brush === i} style={{ background: l.hex }} onClick={() => setBrush(i)} />)}</div>
          <Button disabled={!!work || !past.current.length} onClick={undo}>Undo</Button>
          <Button disabled={!!work} onClick={() => use(shuffled())}>🎲 Shuffle</Button>
        </div>
        <p className="sj-dim li-help">Pick a colour and paint the pads. The corner dot is the {side === 'idle' ? 'colour when hit' : 'colour at rest'}. The Starrypad has these eight colours and no in-between shades.</p>

        <div className={'li-send ' + (note ? (note.ok ? 'good' : 'bad') : '')}>
          <Button variant="primary" disabled={!!work} onClick={() => void send()}>Send to Starrypad</Button>
          <Button disabled={!!work} onClick={() => void read()}>Read from Starrypad</Button>
          <Button disabled={!!work} onClick={toScreen}>Use on screen too</Button>
          <p role="status" data-testid="lights-status">{work ?? note?.text ?? 'Takes a few seconds. Let go of the Starrypad while it sends. It remembers the colours, so no need to send them again.'}</p>
        </div>

        <h3>Themes</h3>
        <div className="li-tiles">{tile('pads', 'My pads', mine)}{themes.map((t) => tile(t.id, t.name, t.lights))}</div>
        <h3>Designs</h3>
        <div className="li-tiles">{DESIGNS.map((d) => tile(d.id, d.emoji + ' ' + d.name, d.lights))}</div>
        <h3>Yours</h3>
        <form className="li-save" onSubmit={(e) => { e.preventDefault(); save(); }}><input className="sj-input" aria-label="Design name" placeholder="Name this design" maxLength={24} value={name} onChange={(e) => setName(e.target.value)} /><Button type="submit">Save design</Button></form>
        {stored.saved.length > 0 && <div className="li-tiles">{stored.saved.map((s) => tile(s.id, s.name, s.lights, () => remove(s.id)))}</div>}

        {backup && (
          <div className="li-backup"><p className="sj-dim">StarJam saved your Starrypad’s setup on {new Date(backup.at).toLocaleDateString()}, before changing anything.</p>
            <Button disabled={!!work} onClick={() => use(lightsOf(backup.blocks))}>Show old colours</Button><Button disabled={!!work} title="Also undoes later changes made in the Donner editor" onClick={() => void restore()}>Restore everything</Button></div>
        )}
      </div>
    </Dialog>
  );
}
