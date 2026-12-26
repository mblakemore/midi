/** Browse, hear, choose and import backing tracks. */
import { useEffect, useRef, useState } from 'react';
import { engine } from '../../audio/engine';
import { BACKING_TRACKS, getBacking, importBacking } from '../../music/backing';
import { NOTE_NAMES, SCALES } from '../../music/theory';
import { transport } from '../../seq/transport';
import { describeInstrument } from '../../instruments';
import { getState, useStore } from '../../store';
import type { BackingTrack } from '../../types';
import { Button, Dialog, Icon } from '../common';
import { playLoop } from './audition';
import { Slider } from './parts';
import { editWithToast } from './state';

export default function BackingDialog() {
  const backing = useStore((s) => s.project.backing), bpm = useStore((s) => s.project.bpm), edit = useStore((s) => s.edit), set = useStore((s) => s.set);
  const [genre, setGenre] = useState(''), [focus, setFocus] = useState<string | null>(backing.id), [hearing, setHearing] = useState<string | null>(null);
  const player = useRef<ReturnType<typeof playLoop> | null>(null), list = useRef<HTMLDivElement>(null);
  const stop = () => { player.current?.stop(); player.current = null; setHearing(null); };
  useEffect(() => () => player.current?.stop(), []);
  const genres = [...new Set(BACKING_TRACKS.map((b) => b.genre))], shown = BACKING_TRACKS.filter((b) => !genre || b.genre === genre);
  const chosen = getBacking(focus), inUse = !!chosen && backing.id === chosen.id;
  const [muted, setMuted] = useState<string[]>(backing.mutedParts);
  const show = (b: BackingTrack) => { if (b.id === focus) return; stop(); setFocus(b.id); setMuted(b.id === backing.id ? backing.mutedParts : []); };
  const hear = async (b: BackingTrack) => {
    if (hearing === b.id) { stop(); return; }
    show(b); stop();
    if (getState().playing) transport.stop();
    if (!engine.ready) await engine.init();
    setHearing(b.id);
    player.current = playLoop(b, () => muteRef.current);
  };
  const muteRef = useRef(muted); muteRef.current = muted;
  const toggle = (part: string) => {
    const next = muted.includes(part) ? muted.filter((x) => x !== part) : [...muted, part];
    setMuted(next);
    if (inUse) edit((p) => { p.backing.mutedParts = next; });
  };
  const use = (b: BackingTrack, match: boolean) => {
    stop();
    editWithToast((p) => { p.backing.id = b.id; p.backing.mutedParts = muted; if (match) { p.bpm = b.bpm; p.swing = b.swing; p.key = b.key; p.scale = b.scale; } }, b.name + ' will play along with your patterns', 'success');
    set({ dialog: null });
  };
  const bring = (b: BackingTrack) => {
    stop();
    const had = new Set(getState().project.patterns.map((p) => p.id));
    editWithToast((p) => importBacking(p, b.id), b.name + ' is now yours to edit', 'success');
    const made = getState().project.patterns.find((p) => !had.has(p.id));
    set({ dialog: null, view: 'studio', ...(made ? { patternId: made.id } : {}) });
  };
  useEffect(() => { list.current?.querySelector('[aria-pressed="true"]')?.scrollIntoView({ block: 'nearest' }); }, []);

  return (
    <Dialog title="Backing tracks" width={960} onClose={() => { stop(); set({ dialog: null }); }}>
      <div className="st-back">
        <div className="st-chips" role="group" aria-label="Style"><Button small on={!genre} onClick={() => setGenre('')}>All</Button>{genres.map((g) => <Button small key={g} on={genre === g} onClick={() => setGenre(g)}>{g}</Button>)}</div>
        <div className="st-back-cols">
          <div ref={list} className="st-back-list">
            {shown.map((b) => (
              <div key={b.id} className={'st-back-item' + (b.id === focus ? ' sel' : '')} style={{ ['--c' as string]: b.color }}>
                <button type="button" className="st-back-play" aria-label={(hearing === b.id ? 'Stop ' : 'Hear ') + b.name} onClick={() => void hear(b)}><Icon name={hearing === b.id ? 'stop' : 'play'} size={20} /></button>
                <button type="button" className="st-back-name" aria-pressed={b.id === focus} onClick={() => show(b)}><span><b>{b.emoji} {b.name}</b>{b.id === backing.id && <em>In use</em>}</span><small>{b.genre}, {b.bpm} BPM, {NOTE_NAMES[b.key]} {SCALES[b.scale].name.toLowerCase()}</small></button>
              </div>
            ))}
            {!shown.length && <p className="sj-empty">No backing tracks here yet.</p>}
          </div>
          {chosen ? (
            <div className="st-back-info" style={{ ['--c' as string]: chosen.color }}>
              <h3>{chosen.emoji} {chosen.name}</h3><p>{chosen.description}</p>
              <div className="st-field"><span>Parts, tap to mute</span>
                <div className="st-parts">{chosen.parts.map((p) => <button type="button" key={p.id} aria-pressed={!muted.includes(p.id)} onClick={() => toggle(p.id)}><span aria-hidden="true">{describeInstrument(p.instrumentId, getState().project).emoji}</span>{p.name}{muted.includes(p.id) && <small>muted</small>}</button>)}</div></div>
              <Slider label="Backing volume" max={1.25} value={backing.volume} onChange={(v) => edit((p) => { p.backing.volume = v; }, { key: 'backing.volume' })} />
              <div className="st-back-do">
                {inUse ? <Button variant="danger" onClick={() => { stop(); editWithToast((p) => { p.backing.id = null; p.backing.mutedParts = []; }, 'Backing removed'); }}>Stop using it</Button>
                  : <><Button variant="primary" onClick={() => use(chosen, true)}>Play along at {chosen.bpm} BPM</Button>{bpm !== chosen.bpm && <Button onClick={() => use(chosen, false)}>Keep my {bpm} BPM</Button>}</>}
                <Button onClick={() => bring(chosen)} title="Copies every part into your tracks and patterns">Copy into my project</Button>
              </div>
            </div>
          ) : <div className="st-back-info empty"><span aria-hidden="true">💿</span><p>Pick a track to see its parts, then play along or copy it into your project.</p></div>}
        </div>
      </div>
    </Dialog>
  );
}
