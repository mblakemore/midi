/** The controller, drawn beside the action: what every pad, knob and button does right now. Also the touch and mouse controls. */
import { useEffect, useRef } from 'react';
import { KEY_HINT, useStage, type Host } from '../../arcade/host';
import { useArcade } from '../../arcade/progress';
import type { AxisSpec, GameButton } from '../../arcade/types';
import { useStore } from '../../store';
import Starrypad from '../controller/Starrypad';

function AxisControl({ host, spec, pulse }: { host: Host; spec: AxisSpec; pulse: boolean }) {
  const el = useRef<HTMLDivElement>(null), drag = useRef<{ x: number; y: number; v: number } | null>(null);
  const knob = spec.id[0] === 'K';
  useEffect(() => {
    let raf = 0, shown = -1;
    const tick = () => { raf = requestAnimationFrame(tick); const v = host.rawAxis(spec.id); if (v !== shown) { shown = v; el.current?.style.setProperty('--v', v.toFixed(3)); el.current?.setAttribute('aria-valuenow', String(Math.round(v * 100))); } };
    tick();
    return () => cancelAnimationFrame(raf);
  }, [host, spec.id]);
  const move = (v: number) => host.moveAxis(spec.id, Math.min(1, Math.max(0, v)));
  return (
    <div ref={el} className={'ar-axis ' + (knob ? 'knob' : 'fader') + (pulse ? ' is-pulse' : '')} data-axis={spec.id} role="slider" tabIndex={0} aria-label={spec.label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={50}
      onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); drag.current = { x: e.clientX, y: e.clientY, v: host.rawAxis(spec.id) }; }}
      onPointerMove={(e) => { const d = drag.current; if (d) move(d.v + (knob ? e.clientX - d.x + d.y - e.clientY : d.y - e.clientY) / (knob ? 170 : 110)); }}
      onPointerUp={() => { drag.current = null; }} onPointerCancel={() => { drag.current = null; }}>
      {knob ? <svg viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="20" pathLength="360" strokeDasharray="270 360" transform="rotate(135 24 24)" /><circle className="on" cx="24" cy="24" r="20" pathLength="360" transform="rotate(135 24 24)" /><g className="cap"><circle cx="24" cy="24" r="13" /><path d="M24 12v7" /></g></svg>
        : <span className="slot"><i /></span>}
      <span className="txt"><b>{spec.id} <kbd>{KEY_HINT[spec.id]}</kbd></b>{spec.label}</span>
    </div>
  );
}

export default function Legend({ host }: { host: Host }) {
  const looks = useStage((s) => s.looks), axes = useStage((s) => s.axes), buttons = useStage((s) => s.buttons), prompt = useStage((s) => s.prompt), phase = useStage((s) => s.phase);
  const big = useArcade((s) => s.prefs.bigLegend), hardware = useStore((s) => !!s.midi.deviceName);
  const el = useRef<HTMLElement>(null);
  useEffect(() => { const ro = new ResizeObserver(() => host.measure()); if (el.current) ro.observe(el.current); return () => ro.disconnect(); }, [host]);
  const playing = phase === 'running' || phase === 'countdown' || phase === 'loading';
  const highlight: Record<number, string> = {}, dimmed = new Set<number>();
  for (const [i, l] of Object.entries(looks)) { const n = Number(i); if (l.off) dimmed.add(n); else if (l.glow || (playing && prompt?.pads.includes(n))) highlight[n] = l.glow ? '#ffffff' : l.color; }
  return (
    <aside ref={el} className={'ar-legend' + (big || !hardware ? ' is-big' : '') + (playing ? '' : ' is-card')} aria-label="Controls">
      {playing && (axes.length > 0 || Object.values(buttons).some(Boolean)) && <div className="ar-controls">
        {axes.map((a) => <AxisControl key={a.id} host={host} spec={a} pulse={!!prompt?.axes.includes(a.id)} />)}
        {(['A', 'B'] as GameButton[]).filter((b) => buttons[b]).map((b) => (
          <button type="button" key={b} className={'ar-key' + (prompt?.button === b ? ' is-pulse' : '')} data-button={b} onPointerDown={() => host.press(b, true)} onPointerUp={() => host.press(b, false)} onPointerCancel={() => host.press(b, false)}
            onClick={(e) => { if (e.detail === 0) { host.press(b, true); host.press(b, false); } }}><b>{b}</b><span>{buttons[b]}</span></button>))}
      </div>}
      <div className="ar-pads"><Starrypad mode="play" padsOnly highlight={highlight} dimmed={dimmed} /></div>
    </aside>
  );
}
