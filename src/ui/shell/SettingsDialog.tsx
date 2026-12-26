import type { ReactNode } from 'react';
import { engine } from '../../audio/engine';
import { toast } from '../../bus';
import { useStore } from '../../store';
import type { Settings } from '../../types';
import { Button, Dialog, Segmented, Toggle } from '../common';
import { VISUALS } from '../viz/Visualizer';
import { currentTheme } from './themes';

const Row = ({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) => <div className="row"><span>{label}{hint && <small>{hint}</small>}</span>{children}</div>;
const pct = (v: number) => Math.round(v * 100) + '%';

export default function SettingsDialog() {
  const s = useStore((x) => x.settings), set = useStore((x) => x.setSettings), app = useStore((x) => x.set);
  const slide = (label: string, k: 'metronomeVolume' | 'visualIntensity') => <input type="range" min={0} max={1} step={0.05} value={s[k]} aria-label={label} aria-valuetext={pct(s[k])} onChange={(e) => set({ [k]: +e.target.value })} />;
  return (
    <Dialog title="Settings" width={620} onClose={() => app({ dialog: null })}>
      <div className="shell-set">
        <section>
          <h3>Playing</h3>
          <Row label="Pad feel" hint="How hard you need to hit"><Segmented label="Pad feel" value={s.velocityCurve} onChange={(velocityCurve) => set({ velocityCurve })} options={[{ value: 'soft', label: 'Light' }, { value: 'linear', label: 'Natural' }, { value: 'hard', label: 'Heavy' }, { value: 'fixed', label: 'Always full' }]} /></Row>
          <Toggle checked={s.scaleLock} onChange={(scaleLock) => set({ scaleLock })} label="Scale lock" hint="Keeps notes in the project's key, so nothing sounds wrong" />
          <Toggle checked={s.softTakeover} onChange={(softTakeover) => set({ softTakeover })} label="Smooth knob pickup" hint="A knob waits until it matches the screen, so values never jump" />
          <Toggle checked={s.followController} onChange={(followController) => set({ followController })} label="Follow the controller" hint="Touching a pad or knob selects it in the Controller view" />
        </section>
        <section>
          <h3>Recording</h3>
          <Row label="Snap to the grid" hint="Tidies your timing as you record">
            <select className="sj-input" aria-label="Snap to the grid" value={s.quantize} onChange={(e) => set({ quantize: e.target.value as Settings['quantize'] })}>
              <option value="off">Off, keep my timing</option><option value="1/4">1/4</option><option value="1/8">1/8</option><option value="1/8T">1/8 triplet</option><option value="1/16">1/16</option><option value="1/16T">1/16 triplet</option><option value="1/32">1/32</option>
            </select>
          </Row>
          <Row label="Count-in"><Segmented label="Count-in" value={s.countIn} onChange={(countIn) => set({ countIn })} options={[{ value: 0, label: 'None' }, { value: 1, label: '1 bar' }, { value: 2, label: '2 bars' }]} /></Row>
          <Toggle checked={s.overdub} onChange={(overdub) => set({ overdub })} label="Keep earlier notes" hint="New takes are layered on top instead of replacing" />
          <Toggle checked={s.metronome} onChange={(metronome) => set({ metronome })} label="Metronome" />
          <Row label="Metronome volume">{slide('Metronome volume', 'metronomeVolume')}</Row>
        </section>
        <section>
          <h3>Looks</h3>
          <Row label="Theme" hint={currentTheme().name}><Button onClick={() => app({ dialog: 'themes' })}>Choose theme</Button></Row>
          <Row label="Visuals"><select className="sj-input" aria-label="Visuals" value={s.visual} onChange={(e) => set({ visual: e.target.value as Settings['visual'] })}>{VISUALS.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}</select></Row>
          <Row label="Visual strength">{slide('Visual strength', 'visualIntensity')}</Row>
          <Row label="Movement"><Segmented label="Movement" value={s.reducedMotion} onChange={(reducedMotion) => set({ reducedMotion })} options={[{ value: 'auto', label: 'Like my device' }, { value: 'on', label: 'Calm' }, { value: 'off', label: 'Full' }]} /></Row>
        </section>
        <section>
          <h3>Help and sound check</h3>
          <Row label="Controller"><Button onClick={() => app({ dialog: 'midi' })}>Set up Starrypad</Button></Row>
          <Row label="Sound check" hint="Plays one bell"><Button onClick={() => { engine.trigger({ instrumentId: 'synth:electric-piano', note: 72, velocity: 0.8, duration: 0.5, trackId: 'preview' }); }}>Play a test sound</Button></Row>
          <Row label="Quick tour"><Button onClick={() => { set({ tourDone: false }); app({ dialog: null, view: 'play', libraryOpen: false }); toast('Here we go again!', 'fun'); }}>Show it again</Button></Row>
        </section>
      </div>
    </Dialog>
  );
}
