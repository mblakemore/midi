/** Studio: make patterns, arrange them into a song, mix the result. */
import { useMemo, useRef } from 'react';
import { useStore } from '../../store';
import { Button, Icon, Segmented } from '../common';
import MagicPanel from './MagicPanel';
import Mixer from './Mixer';
import { useSize } from './parts';
import PatternTabs from './PatternTabs';
import RollEditor from './RollEditor';
import SongArranger from './SongArranger';
import { useStudio, type StudioMode } from './state';
import StepGrid, { STEP_TOOLS } from './StepGrid';
import TrackList from './TrackList';
import './studio.css';

export default function StudioView() {
  const root = useRef<HTMLDivElement>(null), { w } = useSize(root), narrow = w > 0 && w < 760;
  const { mode, magic, drumView, stepTool, follow, set } = useStudio();
  const tracks = useStore((s) => s.project.tracks), patterns = useStore((s) => s.project.patterns), trackId = useStore((s) => s.trackId), patternId = useStore((s) => s.patternId);
  const backing = useStore((s) => s.project.backing.id), open = useStore((s) => s.set);
  const track = tracks.find((t) => t.id === trackId) ?? tracks[0], pattern = patterns.find((p) => p.id === patternId) ?? patterns[0];
  const empty = useMemo(() => !!pattern && !Object.values(pattern.notes).some((n) => n.length), [pattern]);

  const lead = <>
    {track?.kind === 'drum' && <Segmented label="Drum view" value={drumView} options={[{ value: 'steps', label: 'Steps', title: 'A square for every sixteenth' }, { value: 'free', label: 'Free', title: 'Put hits anywhere, even between steps' }]} onChange={(v) => set({ drumView: v })} />}
  </>;
  const steps = track?.kind === 'drum' && drumView === 'steps';
  return (
    <div ref={root} className={'st-root' + (narrow ? ' narrow' : '')}>
      {w > 0 && <>
        <div className="st-top">
          <Segmented label="Studio screen" value={mode} options={[{ value: 'make', label: 'Make' }, { value: 'arrange', label: 'Arrange' }, { value: 'mix', label: 'Mix' }] satisfies { value: StudioMode; label: string }[]} onChange={(v) => set({ mode: v })} />
          {mode === 'make' ? <PatternTabs /> : <span className="st-gap" />}
          <div className="st-top-right">
            <Button on={!!backing} aria-label="Backing tracks" onClick={() => open({ dialog: 'backing' })}><Icon name="backing" size={18} /><span className="st-wide">Backing</span></Button>
            <Button className="st-magic-btn" on={magic && mode === 'make'} aria-label="Magic" onClick={() => set(mode === 'make' ? { magic: !magic } : { mode: 'make', magic: true })}><Icon name="sparkle" size={18} /><span className="st-wide">Magic</span></Button>
          </div>
        </div>
        {mode === 'make' && track && pattern && (
          <div className="st-make">
            <TrackList narrow={narrow} />
            <div className="st-editor">
              {steps ? <>
                <div className="st-tools" role="toolbar" aria-label="Step tools">
                  {lead}
                  <Segmented label="Tool" value={stepTool} options={STEP_TOOLS} onChange={(v) => set({ stepTool: v })} />
                  {!narrow && <span className="st-hint">{STEP_TOOLS.find((t) => t.value === stepTool)?.title}</span>}
                  <span className="st-gap" />
                  {pattern.bars > 1 && <Button on={follow} onClick={() => set({ follow: !follow })} title="Scroll along with the music">Follow</Button>}
                </div>
                <StepGrid track={track} pattern={pattern} narrow={narrow} />
              </> : <RollEditor key={track.kind} track={track} pattern={pattern} narrow={narrow} lead={lead} />}
              {empty && !magic && track.kind !== 'pads' && (
                <div className="st-start"><span>{steps ? 'Tap squares to build a beat, then press play.' : 'Tap the grid to draw notes, then press play.'}</span>
                  <Button variant="primary" onClick={() => set({ magic: true })}><Icon name="sparkle" size={17} />Make one for me</Button></div>
              )}
            </div>
            {magic && <MagicPanel onClose={() => set({ magic: false })} />}
          </div>
        )}
        {mode === 'arrange' && <SongArranger narrow={narrow} />}
        {mode === 'mix' && <Mixer />}
      </>}
    </div>
  );
}
