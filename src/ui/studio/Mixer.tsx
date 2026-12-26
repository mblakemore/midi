/** Mixer: one strip per track, then pads, backing and the master with its effects. */
import { useEffect, useRef } from 'react';
import { engine } from '../../audio/engine';
import { getBacking } from '../../music/backing';
import { getState, useStore } from '../../store';
import type { MasterSettings, RepeatRate, Track } from '../../types';
import { Button, Icon, Knob, useFrame } from '../common';
import { clamp } from './notes';
import { gesture } from './state';

const db = (gain: number) => (gain <= 0.001 ? '−∞ dB' : (gain >= 1 ? '+' : '−') + Math.abs(20 * Math.log10(gain)).toFixed(1) + ' dB');
/** Meter position for a peak, −48 dB at the bottom. */
const meterPos = (peak: number) => (peak <= 0.004 ? 0 : clamp((20 * Math.log10(peak) + 48) / 48, 0, 1));
const pan = (v: number) => (Math.abs(v) < 0.02 ? 'Centre' : (v < 0 ? 'L ' : 'R ') + Math.round(Math.abs(v) * 100));
const DELAYS: { v: RepeatRate; name: string }[] = [{ v: '1/4', name: '1/4' }, { v: '1/8', name: '1/8' }, { v: '1/8T', name: '1/8 triplet' }, { v: '1/16', name: '1/16' }, { v: '1/16T', name: '1/16 triplet' }, { v: '1/32', name: '1/32' }];

/** Vertical fader with its meter alongside. Drags relative to where it was, so a touch never makes the level jump. */
function Fader({ id, label, value, onChange, color, reset = 0.8 }: { id: string; label: string; value: number; onChange: (v: number, apply: ReturnType<typeof gesture>) => void; color: string; reset?: number }) {
  const max = 1.25, track = useRef<HTMLDivElement>(null), drag = useRef<{ y: number; v: number; h: number; apply: ReturnType<typeof gesture> } | null>(null);
  const once = (v: number) => onChange(clamp(v, 0, max), gesture());
  return (
    <div className="st-fader-row">
      <div className="st-meter" data-meter={id} aria-hidden="true"><i /><b /></div>
      <div ref={track} className="st-fader" role="slider" tabIndex={0} aria-label={label} aria-orientation="vertical" aria-valuemin={0} aria-valuemax={125} aria-valuenow={Math.round(value * 100)} aria-valuetext={db(value)} style={{ ['--v' as string]: value / max, ['--c' as string]: color }}
        onDoubleClick={() => once(reset)}
        onKeyDown={(e) => { const d = ({ ArrowUp: 0.02, ArrowRight: 0.02, ArrowDown: -0.02, ArrowLeft: -0.02, PageUp: 0.1, PageDown: -0.1 } as Record<string, number>)[e.key]; if (d) { e.preventDefault(); once(value + d); } }}
        onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); drag.current = { y: e.clientY, v: value, h: (track.current?.clientHeight ?? 160) - 28, apply: gesture() }; }}
        onPointerMove={(e) => { const d = drag.current; if (d) onChange(clamp(d.v + ((d.y - e.clientY) / d.h) * max * (e.shiftKey ? 0.25 : 1), 0, max), d.apply); }}
        onPointerUp={() => { drag.current = null; }} onPointerCancel={() => { drag.current = null; }}>
        <span className="st-fader-slot" /><span className="st-fader-unity" /><span className="st-fader-cap" />
      </div>
    </div>
  );
}

function TrackStrip({ track: t }: { track: Track }) {
  const editTrack = useStore((s) => s.editTrack), set = useStore((s) => s.set), sel = useStore((s) => s.trackId === t.id);
  const knob = (k: 'pan' | 'reverb' | 'delay') => (v: number) => editTrack(t.id, { [k]: k === 'pan' && Math.abs(v) < 0.03 ? 0 : v }, k + t.id);
  return (
    <section className={'st-strip' + (sel ? ' sel' : '') + (t.mute ? ' muted' : '')} aria-label={t.name} style={{ ['--c' as string]: t.color }} onPointerDown={() => { if (!sel) set({ trackId: t.id }); }}>
      <h3><span aria-hidden="true">{t.emoji}</span><span>{t.name}</span></h3>
      <Knob label="Pan" value={t.pan} min={-1} max={1} reset={0} bipolar format={pan} onChange={knob('pan')} color={t.color} size={42} />
      <div className="st-strip-pair">
        <Knob label="Reverb" value={t.reverb} reset={0} onChange={knob('reverb')} color={t.color} size={36} />
        <Knob label="Echo" value={t.delay} reset={0} onChange={knob('delay')} color={t.color} size={36} />
      </div>
      <Fader id={t.id} label={t.name + ' volume'} value={t.volume} color={t.color} onChange={(volume, apply) => apply((p) => { const x = p.tracks.find((y) => y.id === t.id); if (x) x.volume = volume; })} />
      <span className="st-num st-db">{db(t.volume)}</span>
      <div className="st-strip-pair">
        <button type="button" className="st-ms m" aria-pressed={t.mute} aria-label={'Mute ' + t.name} onClick={() => editTrack(t.id, { mute: !t.mute })}>M</button>
        <button type="button" className="st-ms s" aria-pressed={t.solo} aria-label={'Solo ' + t.name} onClick={() => editTrack(t.id, { solo: !t.solo })}>S</button>
      </div>
    </section>
  );
}

export default function Mixer() {
  const tracks = useStore((s) => s.project.tracks), padsVolume = useStore((s) => s.project.padsVolume), backing = useStore((s) => s.project.backing), m = useStore((s) => s.project.master);
  const edit = useStore((s) => s.edit), set = useStore((s) => s.set);
  const root = useRef<HTMLDivElement>(null), meters = useRef(new Map<string, { bar: HTMLElement; peak: HTMLElement; v: number; p: number; hold: number }>());
  const ids = tracks.map((t) => t.id).join();
  useEffect(() => {
    meters.current.clear();
    root.current?.querySelectorAll<HTMLElement>('[data-meter]').forEach((el) => meters.current.set(el.dataset.meter ?? '', { bar: el.children[0] as HTMLElement, peak: el.children[1] as HTMLElement, v: 0, p: 0, hold: 0 }));
  }, [ids]);
  useFrame(() => meters.current.forEach((x, id) => {
    const now = meterPos(engine.level(id));
    if (!now && !x.v && !x.p) return;
    x.v = Math.max(now, x.v - 0.022); if (x.v < 0.003) x.v = 0;
    if (now >= x.p) { x.p = now; x.hold = 45; } else if (x.hold-- <= 0) x.p = Math.max(0, x.p - 0.012);
    x.bar.style.clipPath = 'inset(' + ((1 - x.v) * 100).toFixed(1) + '% 0 0 0)';
    x.peak.style.transform = 'translateY(' + ((1 - x.p) * x.bar.offsetHeight).toFixed(1) + 'px)'; x.peak.style.opacity = x.p ? '1' : '0';
  }));
  const master = (k: keyof MasterSettings) => (v: number) => edit((p) => { (p.master[k] as number) = k === 'filter' && Math.abs(v - 0.5) < 0.015 ? 0.5 : v; }, { key: 'master.' + k });
  const fx = getBacking(backing.id);
  return (
    <div ref={root} className="st-mixer">
      <div className="st-strips">
        {tracks.map((t) => <TrackStrip key={t.id} track={t} />)}
        <section className="st-strip bus" aria-label="Live pads" style={{ ['--c' as string]: 'var(--accent)' }}>
          <h3><span aria-hidden="true">🎛️</span><span>Live pads</span></h3><p className="st-strip-note">What you play by hand</p>
          <Fader id="pads" label="Live pads volume" value={padsVolume} reset={0.9} color="var(--accent)" onChange={(v, apply) => apply((p) => { p.padsVolume = v; })} />
          <span className="st-num st-db">{db(padsVolume)}</span>
        </section>
        <section className="st-strip bus" aria-label="Backing" style={{ ['--c' as string]: 'var(--accent-2)' }}>
          <h3><span aria-hidden="true">{fx?.emoji ?? '💿'}</span><span>{fx?.name ?? 'Backing'}</span></h3>
          <Button small onClick={() => set({ dialog: 'backing' })}>{fx ? 'Change' : 'Choose'}</Button>
          <Fader id="backing" label="Backing volume" value={backing.volume} reset={0.7} color="var(--accent-2)" onChange={(v, apply) => apply((p) => { p.backing.volume = v; })} />
          <span className="st-num st-db">{db(backing.volume)}</span>
        </section>
      </div>
      <section className="st-master" aria-label="Master">
        <div className="st-master-main" style={{ ['--c' as string]: 'var(--good)' }}><h3>Master</h3>
          <Fader id="master" label="Master volume" value={m.volume} reset={0.85} color="var(--text)" onChange={(v, apply) => apply((p) => { p.master.volume = v; })} />
          <span className="st-num st-db">{db(m.volume)}</span></div>
        <div className="st-master-fx">
          <div className="st-fx-row wide"><Knob label="Filter" size={64} bipolar reset={0.5} value={m.filter} onChange={master('filter')} color="var(--accent-2)" format={(v) => (v === 0.5 ? 'Off' : (v < 0.5 ? 'Dark ' : 'Thin ') + Math.round(Math.abs(v - 0.5) * 200) + '%')} />
            <Knob label="Drive" reset={0} value={m.drive} onChange={master('drive')} color="var(--warn)" /><Knob label="Crush" reset={0} value={m.crush} onChange={master('crush')} color="var(--bad)" /></div>
          <h4>Reverb</h4>
          <div className="st-fx-row"><Knob label="Amount" reset={0.5} value={m.reverb} onChange={master('reverb')} /><Knob label="Size" reset={0.5} value={m.reverbSize} onChange={master('reverbSize')} /></div>
          <h4>Echo</h4>
          <div className="st-fx-row"><Knob label="Amount" reset={0.4} value={m.delay} onChange={master('delay')} /><Knob label="Repeats" reset={0.35} max={0.95} value={m.delayFeedback} onChange={master('delayFeedback')} format={(v) => String(Math.round(v * 100))} />
            <label className="st-pick col"><span>Time</span><select className="sj-input" value={m.delayTime} onChange={(e) => edit((p) => { p.master.delayTime = e.target.value as RepeatRate; })}>{DELAYS.map((d) => <option key={d.v} value={d.v}>{d.name}</option>)}</select></label></div>
          <Button variant="ghost" onClick={() => getState().edit((p) => { Object.assign(p.master, { filter: 0.5, drive: 0, crush: 0, reverb: 0.5, reverbSize: 0.5, delay: 0.4, delayFeedback: 0.35, delayTime: '1/8' }); })}><Icon name="undo" size={16} />Reset effects</Button>
        </div>
      </section>
    </div>
  );
}
