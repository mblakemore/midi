import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { toast } from '../../bus';
import { createProject, uid } from '../../defaults';
import { DEMOS } from '../../music/demos';
import {
  adoptProject, deleteProject, duplicateProject, exportProjectFile, FILE_EXTENSION, forkOpenProject, getProject, importProjectFile, listProjects, listSnapshots,
  openProject, renameProject, restoreSnapshot, shareLink, summarize, takeSnapshot, undeleteProject, usePersistStatus, type ProjectSummary,
} from '../../persist/projects';
import { useStore } from '../../store';
import type { Project } from '../../types';
import { Button, Dialog, Icon, Popover, Segmented, type IconName } from '../common';
import { download, safeName, timeAgo } from './files';
import { ProjectArt } from './ProjectArt';
import './projects.css';

const EMOJI = ['🌟', '🚀', '🎸', '🥁', '🎹', '🦄', '🐙', '🌈', '🔥', '🍕', '👾', '🌵', '🐸', '🌙', '⚡', '🍩', '🎷', '🦖', '🧃', '💜'];
const FIRST = ['Cosmic', 'Wobbly', 'Midnight', 'Turbo', 'Velvet', 'Sneaky', 'Golden', 'Electric', 'Fuzzy', 'Lunar'], SECOND = ['Waffle', 'Comet', 'Badger', 'Groove', 'Noodle', 'Parade', 'Rocket', 'Pickle', 'Tiger', 'Disco'];
const pick = <T,>(l: T[]): T => l[Math.floor(Math.random() * l.length)];
const count = (n: number, one: string) => n + ' ' + one + (n === 1 ? '' : 's');
const fail = (e: unknown) => toast(e instanceof Error ? e.message : 'That did not work.', 'error');
const close = () => useStore.getState().set({ dialog: null });

type Page = { at: 'list' } | { at: 'versions' | 'share'; id: string; name: string };

export default function ProjectsDialog() {
  const [page, setPage] = useState<Page>({ at: 'list' });
  const [tab, setTab] = useState<'mine' | 'demos'>('mine');
  const [list, setList] = useState<ProjectSummary[] | null>(null);
  const [busy, setBusy] = useState(false);
  const saveState = useStore((s) => s.saveState);
  const openId = useStore((s) => s.project.id);

  const refresh = useCallback(() => listProjects().then(setList, (e) => { setList([]); fail(e); }), []);
  useEffect(() => { void refresh(); }, [openId, refresh]);
  useEffect(() => { if (saveState === 'saved') void refresh(); }, [saveState, refresh]);

  const line = useRef<Promise<void>>(Promise.resolve()), waiting = useRef(0);
  /** Runs one thing after another, so a quick second click is never lost. Reports failures and refreshes the list. */
  const run = (work: () => Promise<unknown>): Promise<void> => {
    waiting.current++;
    setBusy(true);
    line.current = line.current.then(async () => {
      try { await work(); await refresh(); } catch (e) { fail(e); } finally { if (!--waiting.current) setBusy(false); }
    });
    return line.current;
  };
  const start = (p: Project, text: string) => run(async () => { await adoptProject(p); toast(text, 'success'); close(); });
  const saveFile = (id: string) => run(async () => { const p = await getProject(id); download(await exportProjectFile(p), safeName(p.name) + FILE_EXTENSION); });
  const remove = (p: { id: string; name: string }) => run(async () => {
    await deleteProject(p.id);
    toast('Deleted "' + p.name + '".', 'info', { label: 'Undo', run: () => void undeleteProject(p.id).then(refresh).catch(fail) });
  });
  const input = useRef<HTMLInputElement>(null);
  const importFile = (f: File) => run(async () => { const p = await importProjectFile(f); await adoptProject(p); toast('Opened "' + p.name + '".', 'success'); close(); });

  // Cards sit low in the window, so their menus open upwards.
  const menu = (p: { id: string; name: string }, onRename?: () => void) => (
    <Popover label={'More for ' + p.name} className="sj-btn ghost icon" align="end" side={onRename ? 'top' : 'bottom'} panelClass="prj-menu" trigger={<Dots />}>
      {(done) => {
        const item = (icon: IconName, text: string, go: () => void, cls = '') => <button type="button" className={cls} onClick={() => { done(); go(); }}><Icon name={icon} size={18} />{text}</button>;
        return <>
          {onRename && item('edit', 'Rename', onRename)}
          {item('plus', 'Duplicate', () => void run(() => duplicateProject(p.id)))}
          {item('share', 'Share link', () => setPage({ at: 'share', ...p }))}
          {item('export', 'Save as file', () => void saveFile(p.id))}
          {item('undo', 'Earlier versions', () => setPage({ at: 'versions', ...p }))}
          {item('trash', 'Delete', () => void remove(p), 'bad')}
        </>;
      }}
    </Popover>
  );

  if (page.at !== 'list') return (
    <Dialog title={page.at === 'share' ? 'Share "' + page.name + '"' : 'Earlier versions'} width={620} onClose={close}>
      <Button variant="ghost" small className="prj-back" onClick={() => setPage({ at: 'list' })}><Icon name="left" size={16} />All projects</Button>
      {page.at === 'share' ? <Share id={page.id} onFile={() => void saveFile(page.id)} /> : <Versions id={page.id} name={page.name} />}
    </Dialog>
  );

  const others = list?.filter((p) => p.id !== openId) ?? [];
  return (
    <Dialog title="Projects" width={1000} onClose={close}>
      <div className="prj">
        <Current menu={menu} onVersions={(p) => setPage({ at: 'versions', ...p })} onShare={(p) => setPage({ at: 'share', ...p })} onFile={(id) => void saveFile(id)} />
        <div className="prj-tools">
          <Segmented label="Show" value={tab} onChange={setTab} options={[{ value: 'mine', label: 'My projects' }, { value: 'demos', label: 'Demos' }]} />
          <span />
          <Button onClick={() => input.current?.click()} disabled={busy}><Icon name="upload" size={18} />Open file</Button>
          <Button variant="primary" disabled={busy} onClick={() => { const p = createProject(pick(FIRST) + ' ' + pick(SECOND)); p.emoji = pick(EMOJI); void start(p, 'New project: ' + p.name); }}><Icon name="plus" size={18} />New project</Button>
          <input ref={input} type="file" accept=".json,application/json" hidden data-testid="import-project" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void importFile(f); }} />
        </div>
        {tab === 'mine' && (
          <div className="prj-grid" aria-busy={busy}>
            {others.map((p) => <Card key={p.id} project={p} menu={menu} onOpen={() => void run(async () => { await openProject(p.id); close(); })} onRename={(name) => void run(() => renameProject(p.id, name))} />)}
            {list && !others.length && <div className="prj-none"><b>Your other projects will show up here</b><p>Start a new one, or open a demo to see how a finished jam is built.</p><Button onClick={() => setTab('demos')}>See the demos</Button></div>}
          </div>
        )}
        {tab === 'demos' && <Demos onOpen={(p) => void start(p, p.name + ' is open. Press play!')} />}
      </div>
    </Dialog>
  );
}

const Dots = () => <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="2" /><circle cx="12" cy="12" r="2" /><circle cx="19" cy="12" r="2" /></svg>;

type Ref = { id: string; name: string };
/** The open project, large, with everything you can do to it. */
function Current({ menu, onVersions, onShare, onFile }: { menu: (p: Ref) => ReactNode; onVersions: (p: Ref) => void; onShare: (p: Ref) => void; onFile: (id: string) => void }) {
  const p = useStore((s) => s.project), saveState = useStore((s) => s.saveState), edit = useStore((s) => s.edit), otherTab = usePersistStatus((s) => s.otherTab);
  const art = useMemo(() => summarize(p), [p]);
  const [name, setName] = useState(p.name);
  useEffect(() => setName(p.name), [p.name]);
  const rename = () => { const n = name.trim(); if (n && n !== p.name) void renameProject(p.id, n); else setName(p.name); };
  return (
    <section className="prj-current" aria-label="Open project">
      <ProjectArt art={art.art} emoji={p.emoji} color={art.color} />
      <div className="prj-about">
        <div className="prj-title">
          <Popover label="Project picture" className="prj-emoji" panelClass="prj-emojis" trigger={p.emoji}>
            {(done) => EMOJI.map((e) => <button type="button" key={e} aria-label={'Use ' + e} aria-pressed={e === p.emoji} onClick={() => { edit((d) => { d.emoji = e; }); done(); }}>{e}</button>)}
          </Popover>
          <input aria-label="Project name" className="prj-name" maxLength={60} value={name} onChange={(e) => setName(e.target.value)} onBlur={rename} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }} />
        </div>
        <p className="prj-facts">{Math.round(p.bpm)} BPM, {count(p.tracks.length, 'track')}, {count(p.patterns.length, 'pattern')}{p.samples.length > 0 && ', ' + count(p.samples.length, 'recording')}<br />
          <span className={'prj-saved ' + saveState}>{{ saved: 'Saved on this device', saving: 'Saving…', dirty: 'Saving soon…', error: 'Not saved. Save it as a file to be safe.' }[saveState]}</span></p>
        <div className="prj-actions">
          <Button onClick={() => onFile(p.id)}><Icon name="export" size={18} />Save as file</Button>
          <Button onClick={() => onShare(p)}><Icon name="share" size={18} />Share link</Button>
          <Button onClick={() => onVersions(p)}><Icon name="undo" size={18} />Versions</Button>
          {menu({ id: p.id, name: p.name })}
        </div>
      </div>
      {otherTab && <p className="prj-warn"><Icon name="warning" size={18} /><span>Also open in another tab. The last one to save wins.</span><Button small onClick={() => void forkOpenProject().then(() => toast('You are now working on a copy.', 'success'), fail)}>Work on a copy</Button></p>}
    </section>
  );
}

function Card({ project: p, menu, onOpen, onRename }: { project: ProjectSummary; menu: (p: Ref, onRename: () => void) => ReactNode; onOpen: () => void; onRename: (name: string) => void }) {
  const [name, setName] = useState<string | null>(null);
  const done = () => { if (name?.trim() && name.trim() !== p.name) onRename(name.trim()); setName(null); };
  return (
    <article className="prj-card">
      <button type="button" className="prj-open" aria-label={'Open ' + p.name} onClick={onOpen}><ProjectArt art={p.art} emoji={p.emoji} color={p.color} /></button>
      <div className="prj-card-foot">
        {name === null
          ? <div><b>{p.emoji} {p.name}</b><small>{Math.round(p.bpm)} BPM, {timeAgo(p.updatedAt)}</small></div>
          : <input className="sj-input" autoFocus aria-label="New name" maxLength={60} value={name} onFocus={(e) => e.target.select()} onChange={(e) => setName(e.target.value)} onBlur={done}
              onKeyDown={(e) => { if (e.key === 'Enter') done(); if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); setName(null); } }} />}
        {menu(p, () => setName(p.name))}
      </div>
    </article>
  );
}

function Demos({ onOpen }: { onOpen: (p: Project) => void }) {
  const demos = useMemo(() => DEMOS.map((d) => { const project = d.build(); return { ...d, project, art: summarize(project).art }; }), []);
  return (
    <div className="prj-grid">
      {demos.map((d) => (
        <article className="prj-card" key={d.id}>
          <button type="button" className="prj-open" aria-label={'Open demo ' + d.name} onClick={() => { const now = Date.now(); onOpen({ ...d.project, id: uid('prj'), createdAt: now, updatedAt: now }); }}><ProjectArt art={d.art} emoji={d.emoji} color={d.color} /></button>
          <div className="prj-card-foot"><div><b>{d.emoji} {d.name}</b><small className="long">{d.description}</small></div></div>
        </article>
      ))}
    </div>
  );
}

function Versions({ id, name }: Ref) {
  const [list, setList] = useState<{ id: string; at: number; label: string }[] | null>(null);
  const [text, setText] = useState('');
  const isOpen = useStore((s) => s.project.id === id);
  const load = useCallback(() => listSnapshots(id).then(setList, fail), [id]);
  useEffect(() => { void load(); }, [load]);
  return (
    <div className="prj-versions">
      <p>StarJam keeps the last 10 versions of "{name}" as you work.</p>
      {isOpen && (
        <form className="sj-row" onSubmit={(e) => { e.preventDefault(); void takeSnapshot(text || 'Saved by you').then(() => { setText(''); toast('Version saved.', 'success'); return load(); }).catch(fail); }}>
          <input className="sj-input" aria-label="Version name" placeholder="Name this version, like: before the big drop" maxLength={40} value={text} onChange={(e) => setText(e.target.value)} />
          <Button type="submit" variant="primary">Save version</Button>
        </form>
      )}
      {list?.length === 0 && <p className="sj-dim">No earlier versions yet. The first one appears a few minutes into a jam.</p>}
      <ul>{list?.map((v) => (
        <li key={v.id}><div><b>{v.label}</b><small>{timeAgo(v.at)}, {new Date(v.at).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}</small></div>
          <Button onClick={() => void restoreSnapshot(v.id).then(() => { toast('Went back to "' + v.label + '". The newer one is kept too.', 'success'); close(); }, fail)}>Go back to this</Button></li>
      ))}</ul>
    </div>
  );
}

/** Some chat apps cut links longer than this. */
const LONG_LINK = 8000;
function Share({ id, onFile }: { id: string; onFile: () => void }) {
  const [link, setLink] = useState(''), [recordings, setRecordings] = useState(0), [copied, setCopied] = useState(false);
  const field = useRef<HTMLInputElement>(null);
  useEffect(() => { getProject(id).then((p) => { setLink(shareLink(p)); setRecordings(p.samples.length); }, fail); }, [id]);
  const copy = async () => {
    try { await navigator.clipboard.writeText(link); setCopied(true); } catch { field.current?.select(); toast('Press Ctrl+C or Cmd+C to copy the link.'); }
  };
  return (
    <div className="prj-share">
      <p>The whole project is packed into the link itself. Anyone who opens it gets their own copy, and nothing is uploaded.</p>
      <div className="sj-row">
        <input ref={field} className="sj-input" readOnly aria-label="Share link" value={link} onFocus={(e) => e.target.select()} />
        <Button variant="primary" disabled={!link} onClick={() => void copy()}><Icon name={copied ? 'check' : 'share'} size={18} />{copied ? 'Copied' : 'Copy link'}</Button>
      </div>
      {recordings > 0 && <p className="prj-warn"><Icon name="warning" size={18} /><span>{recordings === 1 ? 'Your recording is' : 'Your ' + recordings + ' recordings are'} too big for a link and will be silent. A project file includes {recordings === 1 ? 'it' : 'them'}.</span><Button small onClick={onFile}>Save as file</Button></p>}
      {link.length > LONG_LINK && <p className="prj-warn"><Icon name="warning" size={18} /><span>This link is long ({Math.round(link.length / 1000)}k characters). Some chat apps cut long links. If it does not open, send the project file.</span><Button small onClick={onFile}>Save as file</Button></p>}
    </div>
  );
}
