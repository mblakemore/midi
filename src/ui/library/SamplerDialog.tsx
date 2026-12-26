import { useCallback, useEffect, useMemo, useRef, useState, type DragEvent, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react';
import { engine } from '../../audio/engine';
import { micRecorder } from '../../audio/export';
import { toast } from '../../bus';
import { DEFAULT_PALETTE, makePad } from '../../defaults';
import { saveSample, type SampleData } from '../../persist/samples';
import { transport } from '../../seq/transport';
import { useStore } from '../../store';
import { Button, Dialog, Icon, Popover, Toggle, useFrame } from '../common';
import { decodeFile, fromBuffer, pickAudioFile, takeWaitingFile } from './intake';
import { PadPicker } from './PadPicker';
import { findSound, freshEdit, peaks, processSample, seconds, type SampleEdit } from './samplerDsp';
import { padName, undoThis } from './sounds';
import './sampler.css';

const MAX_RECORD = 30;
const EMOJI = ['🎤', '😂', '👏', '💥', '🐶', '👶', '🥁', '🔔', '🚪', '🤖', '👻', '🎉', '💨', '🦆', '⭐', '🔥'];

/** A sound that was closed without saving, so a stray click never loses a good take. */
let draft: { data: SampleData; name: string } | null = null;

type Stage = { at: 'source' } | { at: 'recording'; since: number } | { at: 'edit'; data: SampleData };

export default function SamplerDialog() {
  const [restored] = useState(() => { const d = draft; draft = null; return d; });
  const [stage, setStage] = useState<Stage>(restored ? { at: 'edit', data: restored.data } : { at: 'source' });
  const [name, setName] = useState(restored?.name ?? '');
  const shut = () => useStore.getState().set({ dialog: null });
  const close = () => {
    if (stage.at === 'edit') {
      const kept = { data: stage.data, name };
      toast('That sound was not saved.', 'info', { label: 'Get it back', run: () => { draft = kept; useStore.getState().set({ dialog: 'sampler' }); } });
    }
    shut();
  };
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const alive = useRef(true);

  const load = useCallback(async (f: File) => {
    setError(''); setBusy(true);
    try {
      const r = await decodeFile(f);
      if (!alive.current) return;
      setName(r.name); setStage({ at: 'edit', data: r.data });
      if (r.cut) toast('Long file: kept the first minute.');
    } catch (e) { if (alive.current) setError((e as Error).message); } finally { if (alive.current) setBusy(false); }
  }, []);

  useEffect(() => {
    alive.current = true;
    const f = takeWaitingFile();
    if (f) void load(f);
    return () => { alive.current = false; if (micRecorder.active) void micRecorder.stop(); };
  }, [load]);

  const record = async () => {
    setError(''); setBusy(true);
    try {
      transport.stop();
      if (!engine.ready) await engine.init();
      await micRecorder.start();
      if (!alive.current) { void micRecorder.stop(); return; }
      setStage({ at: 'recording', since: performance.now() });
    } catch (e) { if (alive.current) setError((e as Error).message || 'The microphone did not start.'); } finally { if (alive.current) setBusy(false); }
  };
  const finish = useCallback(async () => {
    const b = await micRecorder.stop().catch(() => null);
    if (!alive.current) return;
    if (!b?.length) { setError('Nothing was recorded. Check that your microphone is on, then try again.'); setStage({ at: 'source' }); return; }
    setName('My sound ' + (useStore.getState().project.samples.length + 1));
    setStage({ at: 'edit', data: fromBuffer(b) });
  }, []);

  const drop = (e: DragEvent) => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f && stage.at === 'source') void load(f); };

  return (
    <Dialog title="Make a sound" onClose={close} width={680}>
      <div className="smp" onDragOver={(e) => { if (e.dataTransfer.types.includes('Files')) e.preventDefault(); }} onDrop={drop}>
        {error && <p className="smp-error" role="alert"><Icon name="warning" />{error}</p>}
        {stage.at === 'source' && (
          <div className="smp-source">
            <button type="button" className="smp-mic" disabled={busy} onClick={() => void record()}>
              <span><Icon name="mic" size={44} /></span><b>{busy ? 'One moment…' : 'Record'}</b><small>Up to {MAX_RECORD} seconds. Stays on this device.</small>
            </button>
            <button type="button" className="smp-file" disabled={busy} onClick={() => pickAudioFile((f) => { takeWaitingFile(); void load(f); })}>
              <Icon name="upload" size={26} /><span><b>Use an audio file</b><small>Pick one or drop it here</small></span>
            </button>
          </div>
        )}
        {stage.at === 'recording' && <Recording since={stage.since} onStop={() => void finish()} />}
        {stage.at === 'edit' && <Editor data={stage.data} initialName={name} onAgain={() => setStage({ at: 'source' })} onSaved={shut} />}
      </div>
    </Dialog>
  );
}

function Recording({ since, onStop }: { since: number; onStop: () => void }) {
  const canvas = useRef<HTMLCanvasElement>(null), clock = useRef<HTMLSpanElement>(null), levels = useRef<number[]>([]), last = useRef(0), done = useRef(false);
  const stop = () => { if (!done.current) { done.current = true; onStop(); } };
  useFrame((now) => {
    const c = canvas.current, t = (now - since) / 1000;
    if (!c) return;
    if (t >= MAX_RECORD) stop();
    if (clock.current) clock.current.textContent = Math.max(0, Math.min(t, MAX_RECORD)).toFixed(1) + ' s';
    if (now - last.current < 40) return;
    last.current = now;
    levels.current.push(micRecorder.level());
    const { g, w, h } = fit(c);
    const bar = 6, count = Math.floor(w / bar);
    const css = getComputedStyle(c);
    g.fillStyle = css.color;
    levels.current.slice(-count).forEach((v, i, a) => { const y = Math.max(3, Math.min(1, v * 1.3) * h * 0.9); g.beginPath(); g.roundRect(w - (a.length - i) * bar, (h - y) / 2, bar - 2.5, y, 2); g.fill(); });
  });
  return (
    <div className="smp-recording">
      <div className="smp-clock"><i /> <span ref={clock}>0.0 s</span></div>
      <canvas ref={canvas} aria-hidden="true" />
      <Button variant="primary" className="smp-stop" autoFocus onClick={stop}><Icon name="stop" />Stop</Button>
    </div>
  );
}

/** Sizes a canvas to its box in device pixels and clears it. */
function fit(c: HTMLCanvasElement) {
  const r = Math.min(2, devicePixelRatio || 1), w = c.clientWidth, h = c.clientHeight;
  if (c.width !== Math.round(w * r) || c.height !== Math.round(h * r)) { c.width = Math.round(w * r); c.height = Math.round(h * r); }
  const g = c.getContext('2d') as CanvasRenderingContext2D;
  g.setTransform(r, 0, 0, r, 0, 0); g.clearRect(0, 0, w, h);
  return { g, w, h };
}

function Editor({ data, initialName, onAgain, onSaved }: { data: SampleData; initialName: string; onAgain: () => void; onSaved: () => void }) {
  const total = seconds(data);
  const [edit, setEdit] = useState<SampleEdit>(() => ({ ...freshEdit(data), ...findSound(data) }));
  const [name, setName] = useState(initialName), [emoji, setEmoji] = useState('🎤'), [color, setColor] = useState(DEFAULT_PALETTE[7]);
  const selection = useStore((s) => s.selection);
  const [pad, setPad] = useState<number | null>(selection?.kind === 'pad' ? selection.pad : null);
  const [saving, setSaving] = useState(false), [playing, setPlaying] = useState(false), [error, setError] = useState('');
  const canvas = useRef<HTMLCanvasElement>(null), head = useRef<HTMLDivElement>(null), wave = useRef<HTMLDivElement>(null);
  const source = useRef<{ node: AudioBufferSourceNode; at: number; length: number } | null>(null);
  const [width, setWidth] = useState(600);
  const patch = (p: Partial<SampleEdit>) => setEdit((e) => ({ ...e, ...p }));
  const length = edit.end - edit.start;
  const maxFade = Math.min(2, length);

  useEffect(() => {
    const el = wave.current; if (!el) return;
    const ro = new ResizeObserver(() => setWidth(Math.max(50, Math.round(el.clientWidth))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const shape = useMemo(() => peaks(data, width), [data, width]);
  const loudest = useMemo(() => { let m = 0.05; for (const v of shape) m = Math.max(m, Math.abs(v)); return m; }, [shape]);

  useEffect(() => {
    const c = canvas.current; if (!c) return;
    const { g, w, h } = fit(c), mid = h / 2;
    const dim = getComputedStyle(c).color;
    for (let x = 0; x < w; x++) {
      const t = (x / w) * total, inside = t >= edit.start && t <= edit.end;
      const at = edit.reverse && inside ? edit.start + (edit.end - t) : t, i = Math.min(width - 1, Math.max(0, Math.floor((at / total) * width)));
      const pos = t - edit.start, fade = inside ? Math.min(1, edit.fadeIn ? pos / edit.fadeIn : 1) * Math.min(1, edit.fadeOut ? (length - pos) / edit.fadeOut : 1) : 1;
      const k = (edit.normalize ? 0.92 / loudest : 1) * fade * mid;
      const hi = Math.max(0.75, Math.min(mid - 2, shape[i * 2 + 1] * k)), lo = Math.max(0.75, Math.min(mid - 2, -shape[i * 2] * k));
      g.fillStyle = inside ? color : dim; g.globalAlpha = inside ? 1 : 0.35;
      g.fillRect(x, mid - hi, 1.1, hi + lo);
    }
  }, [shape, width, edit, color, total, length, loudest]);

  const stop = useCallback(() => { const s = source.current; source.current = null; if (s) { s.node.onended = null; s.node.stop(); } setPlaying(false); }, []);
  useEffect(() => stop, [stop]);
  useEffect(() => { stop(); }, [edit, stop]);
  const play = async () => {
    if (source.current) { stop(); return; }
    if (!engine.ready) await engine.init();
    const ctx = engine.ctx; if (!ctx) return;
    const d = processSample(data, edit), b = ctx.createBuffer(d.channels.length, d.channels[0].length, d.sampleRate);
    d.channels.forEach((c, i) => b.copyToChannel(c as Float32Array<ArrayBuffer>, i));
    const node = ctx.createBufferSource(), gain = ctx.createGain();
    gain.gain.value = 0.8; node.buffer = b; node.connect(gain).connect(ctx.destination);
    node.onended = () => { source.current = null; setPlaying(false); };
    node.start(); source.current = { node, at: ctx.currentTime, length: b.duration }; setPlaying(true);
  };
  useFrame(() => {
    const s = source.current, el = head.current; if (!s || !el || !engine.ctx) return;
    el.style.left = ((edit.start + Math.min(s.length, engine.ctx.currentTime - s.at)) / total) * 100 + '%';
  }, playing);

  const save = async () => {
    setSaving(true); setError(''); stop();
    try {
      const meta = await saveSample(name, processSample(data, edit), { emoji, color });
      useStore.getState().edit((p) => {
        p.samples.push(meta);
        if (pad !== null) p.pads[pad] = makePad({ type: 'sound', instrumentId: meta.id, note: 60 }, color);
      });
      toast(pad === null ? '"' + meta.name + '" is in Sounds, under Mine.' : '"' + meta.name + '" is on pad ' + padName(pad) + '. Hit it!', 'fun', undoThis());
      onSaved();
    } catch (e) { setError((e as Error).message); setSaving(false); }
  };

  return (
    <div className="smp-edit" style={{ ['--c' as string]: color }}>
      <div className="smp-wave" ref={wave}>
        <canvas ref={canvas} aria-hidden="true" />
        <Handle label="Start" side="start" value={edit.start} total={total} onChange={(v) => patch({ start: Math.min(Math.max(0, v), edit.end - 0.02) })} />
        <Handle label="End" side="end" value={edit.end} total={total} onChange={(v) => patch({ end: Math.max(Math.min(total, v), edit.start + 0.02) })} />
        {playing && <div className="smp-head" ref={head} style={{ left: (edit.start / total) * 100 + '%' }} />}
      </div>
      <div className="smp-bar">
        <Button variant="primary" onClick={() => void play()}><Icon name={playing ? 'stop' : 'play'} />{playing ? 'Stop' : 'Listen'}</Button>
        <span className="smp-length">{length.toFixed(2)} s</span>
        <Button onClick={() => patch(findSound(data))}>Trim silence</Button>
        <Button onClick={() => patch({ start: 0, end: total })}>Use all</Button>
        <Button variant="ghost" onClick={onAgain}>Start over</Button>
      </div>
      <div className="smp-options">
        <Toggle label="Make it loud" checked={edit.normalize} onChange={(v) => patch({ normalize: v })} />
        <Toggle label="Reverse" checked={edit.reverse} onChange={(v) => patch({ reverse: v })} />
        <label className="smp-range"><span>Fade in</span><input type="range" min={0} max={maxFade} step={0.01} value={Math.min(edit.fadeIn, maxFade)} onChange={(e) => patch({ fadeIn: +e.target.value })} /><output>{Math.min(edit.fadeIn, maxFade).toFixed(2)} s</output></label>
        <label className="smp-range"><span>Fade out</span><input type="range" min={0} max={maxFade} step={0.01} value={Math.min(edit.fadeOut, maxFade)} onChange={(e) => patch({ fadeOut: +e.target.value })} /><output>{Math.min(edit.fadeOut, maxFade).toFixed(2)} s</output></label>
      </div>
      <div className="smp-look">
        <Popover label="Choose a picture" className="smp-emoji" trigger={emoji} side="top" panelClass="smp-emojis">
          {(done) => EMOJI.map((e) => <button type="button" key={e} aria-label={'Use ' + e} aria-pressed={e === emoji} onClick={() => { setEmoji(e); done(); }}>{e}</button>)}
        </Popover>
        <label className="sj-field smp-name"><span>Name</span><input className="sj-input" maxLength={40} value={name} placeholder="My sound" onChange={(e) => setName(e.target.value)} /></label>
        <div className="sj-field"><span>Colour</span>
          <div className="smp-colors" role="group" aria-label="Colour">{DEFAULT_PALETTE.map((c, i) => <button type="button" key={c} aria-label={'Colour ' + (i + 1)} aria-pressed={c === color} style={{ background: c }} onClick={() => setColor(c)} />)}</div>
        </div>
      </div>
      {error && <p className="smp-error" role="alert"><Icon name="warning" />{error}</p>}
      <div className="smp-save">
        <Popover label="Choose a pad" side="top" className="sj-btn" panelClass="smp-padpanel" trigger={<><Icon name="pads" />{pad === null ? 'Put on a pad' : 'Pad ' + padName(pad)}<Icon name="down" size={16} /></>}>
          {(done) => <><PadPicker verb="Use" pad={pad} onPick={(p) => { setPad(p); done(); }} />{pad !== null && <Button variant="ghost" onClick={() => { setPad(null); done(); }}>No pad, just save it</Button>}</>}
        </Popover>
        <Button variant="primary" disabled={saving} onClick={() => void save()}><Icon name="check" />{saving ? 'Saving…' : pad === null ? 'Save sound' : 'Save to pad ' + padName(pad)}</Button>
      </div>
    </div>
  );
}

function Handle({ label, side, value, total, onChange }: { label: string; side: 'start' | 'end'; value: number; total: number; onChange: (v: number) => void }) {
  const drag = (e: ReactPointerEvent<HTMLDivElement>) => {
    const el = e.currentTarget, box = (el.parentElement as HTMLElement).getBoundingClientRect(), grab = e.clientX - (box.left + (value / total) * box.width);
    el.setPointerCapture(e.pointerId);
    const move = (m: PointerEvent) => onChange(((m.clientX - grab - box.left) / box.width) * total);
    const up = () => { el.removeEventListener('pointermove', move); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up); };
    el.addEventListener('pointermove', move); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
  };
  const keys = (e: KeyboardEvent) => {
    const d = { ArrowLeft: -0.01, ArrowRight: 0.01, PageDown: -0.1, PageUp: 0.1 }[e.key];
    if (d) { e.preventDefault(); onChange(value + d * (e.shiftKey ? 10 : 1)); }
  };
  return (
    <div className={'smp-handle ' + side} role="slider" tabIndex={0} aria-label={label} aria-valuemin={0} aria-valuemax={total} aria-valuenow={value} aria-valuetext={value.toFixed(2) + ' seconds'}
      style={{ left: (value / total) * 100 + '%' }} onPointerDown={drag} onKeyDown={keys}><i /></div>
  );
}
