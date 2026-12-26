import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { encodeMp3, encodeWav, renderProject, renderStems, type RenderOptions, type Take } from '../../audio/export';
import { toast } from '../../bus';
import { exportProjectFile, FILE_EXTENSION } from '../../persist/projects';
import { flattenProject, type FlattenOptions } from '../../seq/flatten';
import { projectToMidi } from '../../seq/midifile';
import { useStore } from '../../store';
import { Button, Dialog, Icon, Segmented, Toggle, useFrame, type IconName } from '../common';
import { clockTime, download, fileSize, safeName, zipFiles } from './files';
import { startTab, startTake, stopTake, useTakes } from './takes';
import { filmProject, SHAPES, videoType, type Filming, type Shape } from './video';
import './projects.css';

type Tab = 'song' | 'live' | 'video';
const message = (e: unknown) => (e instanceof Error && e.message ? e.message : 'Something went wrong. Try again.');

export default function ExportDialog() {
  const [tab, setTab] = useState<Tab>(startTab.current);
  useEffect(() => { startTab.current = 'song'; }, []); // not while rendering: React may render twice before it shows anything
  const tabs: { value: Tab; label: string }[] = [{ value: 'song', label: 'Make a file' }, { value: 'live', label: 'Record live' }, ...(videoType() ? [{ value: 'video' as const, label: 'Video' }] : [])];
  // Tabs stay put while something is being made, so a half-finished file cannot be lost by a stray click.
  const [working, setWorking] = useState(false);
  return (
    <Dialog title="Export" width={720} onClose={() => useStore.getState().set({ dialog: null })}>
      <div className="exp">
        {!working && <Segmented label="Kind of export" value={tab} onChange={setTab} options={tabs} />}
        {tab === 'song' && <SongFile onWorking={setWorking} />}
        {tab === 'live' && <LiveTakes />}
        {tab === 'video' && <Video onWorking={setWorking} />}
      </div>
    </Dialog>
  );
}

/* ---------- what to export ---------- */

/** Rendering much longer than this can run a browser out of memory. */
const MAX_SECONDS = 20 * 60;

function useRange() {
  const project = useStore((s) => s.project), current = useStore((s) => s.patternId), songMode = useStore((s) => s.songMode);
  const [mode, setMode] = useState<'song' | 'pattern'>(songMode || project.song.length > 1 ? 'song' : 'pattern');
  const [patternId, setPatternId] = useState(current), [loops, setLoops] = useState(4), [backing, setBacking] = useState(true);
  const flatten: FlattenOptions = useMemo(() => ({ mode, patternId, loops: mode === 'pattern' ? loops : 1, includeBacking: backing }), [mode, patternId, loops, backing]);
  const { notes, duration } = useMemo(() => { const f = flattenProject(project, flatten); return { notes: f.notes.length, duration: f.duration }; }, [project, flatten]);
  const problem = !notes ? (mode === 'song' ? 'The song is empty. Add notes to its patterns first, or press Surprise me.' : 'This pattern is empty. Pick another one, or add some notes first.')
    : duration > MAX_SECONDS ? 'That is ' + Math.round(duration / 60) + ' minutes long. The limit is ' + MAX_SECONDS / 60 + ' minutes, so shorten the song or repeat it less.' : null;
  const picker = (
    <div className="exp-range">
      <div className="sj-field"><span>What to export</span>
        <Segmented label="What to export" value={mode} onChange={setMode} options={[{ value: 'pattern', label: 'One pattern' }, { value: 'song', label: 'Whole song' }]} /></div>
      {mode === 'pattern' && <>
        <label className="sj-field"><span>Pattern</span><select className="sj-input" value={patternId} onChange={(e) => setPatternId(e.target.value)}>{project.patterns.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
        <div className="sj-field"><span>Times</span><Segmented label="Times to repeat" value={loops} onChange={setLoops} options={[1, 2, 4, 8].map((n) => ({ value: n, label: n }))} /></div>
      </>}
    </div>
  );
  return { project, flatten, duration, problem, picker, backing, setBacking };
}

/* ---------- files ---------- */

type Format = 'mp3' | 'wav' | 'stems' | 'midi' | 'project';
const FORMATS: { id: Format; name: string; hint: string; ext: string }[] = [
  { id: 'mp3', name: 'MP3', hint: 'Small, plays anywhere', ext: '.mp3' },
  { id: 'wav', name: 'WAV', hint: 'Full quality', ext: '.wav' },
  { id: 'stems', name: 'Stems', hint: 'Each track, zipped', ext: ' stems.zip' },
  { id: 'midi', name: 'MIDI', hint: 'Notes for other apps', ext: '.mid' },
  { id: 'project', name: 'Project', hint: 'Open it in StarJam', ext: FILE_EXTENSION },
];
class Cancelled extends Error {}

function SongFile({ onWorking }: { onWorking: (v: boolean) => void }) {
  const { project, flatten, duration, problem, picker, backing, setBacking } = useRange();
  const [format, setFormat] = useState<Format>('mp3');
  const [tail, setTail] = useState(2), [bits, setBits] = useState<16 | 24>(16), [kbps, setKbps] = useState(192), [loud, setLoud] = useState(true);
  const [name, setName] = useState(project.name);
  const [job, setJob] = useState<{ text: string; f: number } | null>(null);
  const [result, setResult] = useState<{ blob: Blob; name: string } | null>(null), [error, setError] = useState('');
  const run = useRef<{ stop: boolean } | null>(null);
  useEffect(() => () => { if (run.current) run.current.stop = true; }, []);

  const audio = format !== 'midi' && format !== 'project', info = FORMATS.find((f) => f.id === format) as (typeof FORMATS)[number];
  const seconds = duration + tail;
  const size = format === 'mp3' ? (seconds * kbps * 1000) / 8 : format === 'wav' ? seconds * 44100 * 2 * (bits / 8) : null;

  const go = async () => {
    const me = { stop: false };
    run.current = me; setError(''); setResult(null); setJob({ text: 'Playing it through', f: 0 }); onWorking(true);
    const step = (text: string, from: number, to: number) => (f: number) => { if (me.stop) throw new Cancelled(); setJob({ text, f: from + (to - from) * f }); };
    const o = { ...flatten, tailSeconds: tail, normalize: loud } satisfies RenderOptions;
    try {
      let blob: Blob;
      if (format === 'midi') blob = new Blob([projectToMidi(project, flatten) as Uint8Array<ArrayBuffer>], { type: 'audio/midi' });
      else if (format === 'project') blob = await exportProjectFile(project);
      else if (format === 'stems') {
        const stems = await renderStems(project, { ...o, onProgress: step('Playing each track on its own', 0, 0.92) });
        const files: { name: string; blob: Blob }[] = [];
        for (const [i, s] of stems.entries()) {
          step('Packing the zip', 0.92, 1)(i / stems.length);
          files.push({ name: String(i + 1).padStart(2, '0') + ' ' + safeName(s.name, 'Track') + '.wav', blob: encodeWav(s.buffer, bits) });
          await new Promise((r) => setTimeout(r)); // let the progress bar and Cancel button work between files
        }
        blob = await zipFiles(files);
      } else {
        const b = await renderProject(project, { ...o, onProgress: step('Playing it through', 0, format === 'mp3' ? 0.7 : 0.95) });
        blob = format === 'wav' ? encodeWav(b, bits) : await encodeMp3(b, kbps, step('Making the MP3', 0.7, 1));
      }
      if (me.stop) throw new Cancelled();
      const file = safeName(name, safeName(project.name)) + info.ext;
      download(blob, file);
      setResult({ blob, name: file });
    } catch (e) { if (!(e instanceof Cancelled) && !me.stop) setError(message(e)); } finally { if (run.current === me) { run.current = null; setJob(null); onWorking(false); } }
  };
  const cancel = () => { if (run.current) run.current.stop = true; run.current = null; setJob(null); onWorking(false); };

  if (job) return <Working text={job.text} f={job.f} onCancel={cancel} />;
  if (result) return <Result result={result} onAgain={() => setResult(null)} />;
  return (
    <>
      <div className="exp-formats" role="group" aria-label="File type">
        {FORMATS.map((f) => <button type="button" key={f.id} aria-pressed={f.id === format} onClick={() => setFormat(f.id)}><b>{f.name}</b><small>{f.hint}</small></button>)}
      </div>
      {format !== 'project' && picker}
      {audio && (
        <div className="exp-options">
          {format === 'mp3'
            ? <div className="sj-field"><span>Quality</span><Segmented label="MP3 quality" value={kbps} onChange={setKbps} options={[{ value: 128, label: 'Small' }, { value: 192, label: 'Good' }, { value: 320, label: 'Best' }]} /></div>
            : <div className="sj-field"><span>Quality</span><Segmented label="WAV quality" value={bits} onChange={setBits} options={[{ value: 16, label: '16-bit' }, { value: 24, label: '24-bit' }]} /></div>}
          <div className="sj-field"><span>Let the end ring out</span><Segmented label="Let the end ring out" value={tail} onChange={setTail} options={[{ value: 0, label: 'No' }, { value: 2, label: '2 s' }, { value: 5, label: '5 s' }]} /></div>
          <Toggle label="Make it loud" checked={loud} onChange={setLoud} />
          {project.backing.id && <Toggle label="Backing track" checked={backing} onChange={setBacking} />}
        </div>
      )}
      {format === 'project' && <p className="exp-note">Everything in one file, including your recordings. Keep it as a backup, or open it on another computer.</p>}
      {error && <p className="exp-error" role="alert"><Icon name="warning" /><span>{error}</span></p>}
      {problem && format !== 'project' && <p className="exp-note" role="status">{problem}</p>}
      <div className="exp-go">
        <label className="exp-name"><input className="sj-input" aria-label="File name" maxLength={80} value={name} onChange={(e) => setName(e.target.value)} /><span>{info.ext}</span></label>
        <Button variant="primary" disabled={!!problem && format !== 'project'} onClick={() => void go()}><Icon name="export" />Export{audio && !problem && <small>{clockTime(seconds)}{size !== null && ', ' + fileSize(size)}</small>}</Button>
      </div>
    </>
  );
}

function Working({ text, f, onCancel, children }: { text: string; f: number; onCancel: () => void; children?: ReactNode }) {
  return (
    <div className="exp-working">
      {children}
      <div className="exp-bars" role="progressbar" aria-label={text} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(f * 100)}>
        {Array.from({ length: 32 }, (_, i) => <i key={i} className={i / 32 < f ? 'on' : ''} style={{ height: 30 + 70 * Math.abs(Math.sin(i * 0.9) * Math.cos(i * 0.31)) + '%' }} />)}
      </div>
      <p><b>{Math.round(f * 100)}%</b> {text}</p>
      <Button onClick={onCancel}>Cancel</Button>
    </div>
  );
}

function useUrl(blob: Blob): string {
  const [url, setUrl] = useState('');
  useEffect(() => { const u = URL.createObjectURL(blob); setUrl(u); return () => URL.revokeObjectURL(u); }, [blob]);
  return url;
}
function Result({ result, onAgain }: { result: { blob: Blob; name: string }; onAgain: () => void }) {
  const url = useUrl(result.blob), kind = result.blob.type;
  return (
    <div className="exp-result">
      <span className="exp-tick"><Icon name="check" size={34} /></span>
      <h3>Done!</h3>
      <p><b>{result.name}</b> ({fileSize(result.blob.size)}) is in your downloads.</p>
      {url && kind.startsWith('video/') && <video controls src={url} />}
      {url && (kind === 'audio/mpeg' || kind === 'audio/wav') && <audio controls src={url} />}
      <div className="sj-row"><Button onClick={() => download(result.blob, result.name)}><Icon name="export" size={18} />Download again</Button><Button variant="primary" onClick={onAgain}>Export something else</Button></div>
    </div>
  );
}

/* ---------- live ---------- */

function LiveTakes() {
  const { takes, since } = useTakes();
  const [error, setError] = useState(''), clock = useRef<HTMLSpanElement>(null);
  useFrame((now) => { if (clock.current && since !== null) clock.current.textContent = clockTime(Math.max(0, now - since) / 1000); }, since !== null);
  const start = async () => {
    setError('');
    try { await startTake(); useStore.getState().set({ dialog: null }); } catch (e) { setError(message(e)); }
  };
  return (
    <div className="exp-live">
      <button type="button" className={'exp-rec' + (since !== null ? ' on' : '')} onClick={() => void (since !== null ? stopTake().catch((e: unknown) => setError(message(e))) : start())}>
        <span><Icon name={since !== null ? 'stop' : 'record'} size={44} /></span>
        <b>{since !== null ? <>Stop <span ref={clock}>0:00</span></> : 'Start recording'}</b>
        <small>{since !== null ? 'Everything you hear is being recorded.' : 'This window closes so you can play. Pads, effects, knob twists: everything you hear is recorded.'}</small>
      </button>
      {error && <p className="exp-error" role="alert"><Icon name="warning" /><span>{error}</span></p>}
      {takes.length > 0 && <>
        <h3>Your takes</h3>
        <ul>{takes.map((t) => <TakeRow key={t.id} take={t} />)}</ul>
        <p className="exp-note">Takes are kept until you close this tab. Download the good ones.</p>
      </>}
    </div>
  );
}
function TakeRow({ take }: { take: Take }) {
  const url = useUrl(take.blob);
  const small = (icon: IconName, label: string, go: () => void) => <Button icon variant="ghost" aria-label={label} onClick={go}><Icon name={icon} size={19} /></Button>;
  const remove = () => {
    useTakes.setState((s) => ({ takes: s.takes.filter((t) => t.id !== take.id) }));
    toast('Take removed.', 'info', { label: 'Undo', run: () => useTakes.setState((s) => ({ takes: [...s.takes, take].sort((a, b) => b.createdAt - a.createdAt) })) });
  };
  return (
    <li>
      <div><b>{take.name}</b><small>{clockTime(take.duration)}, {fileSize(take.blob.size)}</small></div>
      {url && <audio controls src={url} />}
      {small('export', 'Download ' + take.name, () => download(take.blob, safeName(take.name) + '.wav'))}
      {small('trash', 'Remove ' + take.name, remove)}
    </li>
  );
}

/* ---------- video ---------- */

function Video({ onWorking }: { onWorking: (v: boolean) => void }) {
  const { project, flatten, duration, problem, picker } = useRange();
  const [shape, setShape] = useState<Shape>('wide');
  const [f, setF] = useState(0), [film, setFilm] = useState<Filming | null>(null), [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ blob: Blob; name: string } | null>(null), [error, setError] = useState('');
  const stage = useRef<HTMLDivElement>(null), live = useRef<Filming | null>(null), alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; live.current?.cancel(); }; }, []);
  useEffect(() => { if (film) stage.current?.replaceChildren(film.canvas); }, [film]);

  const go = async () => {
    setError(''); setBusy(true); setF(0);
    try {
      const r = await filmProject({ shape, flatten, onProgress: (v) => { if (alive.current) setF(Math.round(v * 200) / 200); } });
      if (!alive.current) { r.cancel(); return; }
      live.current = r; setFilm(r); onWorking(true);
      const blob = await r.done;
      if (blob && alive.current) {
        const name = safeName(project.name) + (blob.type.includes('mp4') ? '.mp4' : '.webm');
        download(blob, name); setResult({ blob, name });
      }
    } catch (e) { if (alive.current) setError(message(e)); } finally { live.current = null; if (alive.current) { setFilm(null); setBusy(false); onWorking(false); } }
  };

  if (film) return <Working text="Filming in real time. Keep this tab in front." f={f} onCancel={film.cancel}><div className="exp-stage" ref={stage} /></Working>;
  if (result) return <Result result={result} onAgain={() => setResult(null)} />;
  return (
    <>
      <p className="exp-note">A video of your pads and visuals playing along with the music. Change the look first with the visual and theme you like.</p>
      {picker}
      <div className="sj-field"><span>Shape</span>
        <div className="exp-shapes" role="group" aria-label="Shape">
          {(Object.keys(SHAPES) as Shape[]).map((s) => <button type="button" key={s} aria-pressed={s === shape} onClick={() => setShape(s)}><i style={{ aspectRatio: SHAPES[s].w + '/' + SHAPES[s].h }} />{SHAPES[s].label}</button>)}
        </div>
      </div>
      {error && <p className="exp-error" role="alert"><Icon name="warning" /><span>{error}</span></p>}
      {problem && <p className="exp-note" role="status">{problem}</p>}
      <div className="exp-go end"><Button variant="primary" disabled={!!problem || busy} onClick={() => void go()}><Icon name="record" />{busy ? 'Getting ready…' : 'Film it'}{!problem && <small>takes {clockTime(duration)}</small>}</Button></div>
    </>
  );
}
