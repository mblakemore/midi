/** Projects in IndexedDB: autosave, versions, and noticing a second tab. Files and links are in files.ts, validation in validate.ts. */
import { create } from 'zustand';
import { toast } from '../bus';
import { createProject, uid } from '../defaults';
import { transport } from '../seq/transport';
import { useStore } from '../store';
import { TICKS_PER_STEP, type Project } from '../types';
import { db, storageError, type ProjectRecord, type SnapshotRecord } from './db';
import { collectUnusedSamples } from './samples';
import { cleanEmoji, cleanText, migrate } from './validate';

export { exportProjectFile, FILE_EXTENSION, importProjectFile, readShareLink, SHARE_PREFIX, shareLink } from './files';
export { migrate } from './validate';

export interface ProjectSummary {
  id: string; name: string; emoji: string; updatedAt: number; bpm: number; color: string; trackCount: number; patternCount: number;
  art: ProjectArt;
}
/** Enough of a project to draw its cover: bank A colours and which sixteenths each track plays on. */
export interface ProjectArt { pads: string[]; lanes: { color: string; hits: number[] }[] }

const SAVE_DELAY = 800;
/** Nonstop editing still saves this often. */
const SAVE_MAX_WAIT = 5000;
const SNAPSHOT_EVERY = 5 * 60_000;
const KEEP_SNAPSHOTS = 10;
const LAST = 'lastProject';

/** otherTab: the open project is also open in another tab. */
export const usePersistStatus = create<{ otherTab: boolean }>()(() => ({ otherTab: false }));

/* ---------- writing ---------- */
let queue: Promise<unknown> = Promise.resolve();
/** Runs database work one piece at a time, in order. */
function enqueue<T>(work: () => Promise<T>): Promise<T> {
  const run = queue.then(work);
  queue = run.catch(() => {});
  return run;
}

/** The revision this tab last read or wrote, per project. */
const revs = new Map<string, string>();
/** The project object on disk, or on its way there. */
let stored: Project | null = null;
let pending: Project | null = null;
let timer: ReturnType<typeof setTimeout> | undefined;
let pendingSince = 0;
let warned = false;

const snapshotRecord = (project: Project, label: string, at = Date.now()): SnapshotRecord => ({ id: uid('snap'), projectId: project.id, at, label, project });

/** Saves the project. The version it replaces is kept when the last kept one is old enough, or when another tab wrote it. */
async function put(project: Project, o: { snapshot?: string; makeLast?: boolean } = {}): Promise<void> {
  const tx = (await db()).transaction(['projects', 'snapshots', 'meta'], 'readwrite');
  const projects = tx.objectStore('projects'), snapshots = tx.objectStore('snapshots');
  const old = await projects.get(project.id);
  const kept = (await snapshots.index('projectId').getAll(project.id)).sort((a, b) => a.at - b.at);
  if (old) {
    const known = revs.get(project.id);
    const foreign = known !== undefined && known !== old.rev;
    const label = o.snapshot ?? (foreign ? 'From another tab' : Date.now() - (kept.at(-1)?.at ?? 0) > SNAPSHOT_EVERY ? 'Autosave' : null);
    if (label) {
      const s = snapshotRecord(old.project, label, label === 'Autosave' ? old.updatedAt : Date.now());
      await snapshots.put(s);
      kept.push(s);
    }
  }
  for (const s of kept.slice(0, Math.max(0, kept.length - KEEP_SNAPSHOTS))) await snapshots.delete(s.id);
  const rev = uid('rev');
  await projects.put({ id: project.id, rev, updatedAt: project.updatedAt, project });
  if (o.makeLast !== false) await tx.objectStore('meta').put(project.id, LAST);
  await tx.done;
  revs.set(project.id, rev);
}

function flush(): Promise<void> {
  clearTimeout(timer);
  const project = pending;
  if (!project) return queue.then(() => {});
  pending = null;
  stored = project; // from here on, so that undoing back to the previous save counts as a change
  const { set } = useStore.getState();
  set({ saveState: 'saving' });
  return enqueue(() => put(project)).then(() => {
    warned = false;
    if (!pending) set({ saveState: 'saved' });
    if (!persistAsked) { persistAsked = true; void navigator.storage?.persist?.().catch(() => false); }
  }, (err: unknown) => {
    if (stored === project) stored = null;
    pending ??= project;
    set({ saveState: 'error' });
    const e = storageError(err);
    if (!warned) toast(e.message + ' Use "Save as file" in Projects to keep your work.', 'error');
    warned = true;
    throw e;
  });
}
let persistAsked = false;

function schedule(project: Project): void {
  const now = Date.now();
  if (!pending) pendingSince = now;
  pending = project;
  if (useStore.getState().saveState !== 'error') useStore.getState().set({ saveState: 'dirty' });
  clearTimeout(timer);
  timer = setTimeout(() => void flush().catch(() => {}), Math.max(0, Math.min(SAVE_DELAY, pendingSince + SAVE_MAX_WAIT - now)));
}

/** Puts a project that is already on disk into the store without marking it as changed. */
function show(project: Project): void {
  transport.stop();
  stored = project;
  useStore.getState().loadProject(project);
  useStore.getState().set({ saveState: 'saved' });
}

/* ---------- other tabs ---------- */
type TabMessage = { type: 'open' | 'here' | 'bye'; tab: string; projectId: string };
const tabId = uid('tab');
let channel: BroadcastChannel | null = null;
const tell = (type: TabMessage['type'], projectId: string) => channel?.postMessage({ type, tab: tabId, projectId } satisfies TabMessage);

function onTabMessage(m: TabMessage): void {
  const id = useStore.getState().project.id;
  if (!m || m.tab === tabId || m.projectId !== id) return;
  if (m.type === 'bye') {
    usePersistStatus.setState({ otherTab: false });
    tell('open', id); // a third tab may still have it
    return;
  }
  if (m.type === 'open') tell('here', id);
  if (usePersistStatus.getState().otherTab) return;
  usePersistStatus.setState({ otherTab: true });
  toast('This project is open in another tab. The last one to save wins.', 'info', { label: 'Work on a copy', run: () => void forkOpenProject() });
}

/** Carry on in a separate copy, leaving the original to the other tab. */
export async function forkOpenProject(): Promise<void> {
  const p = useStore.getState().project;
  await flush();
  useStore.getState().loadProject({ ...p, id: uid('prj'), name: copyName(p.name), createdAt: Date.now() });
  await flush();
}
const copyName = (name: string) => cleanText(name.slice(0, 55) + ' copy', 60, 'Copy');

/* ---------- start-up ---------- */
let booted: Promise<void> | null = null;
/** Load the last project (or first-run default) and start autosave. Call once at boot. */
export function initPersistence(): Promise<void> {
  booted ??= boot();
  return booted;
}

async function boot(): Promise<void> {
  const initial = useStore.getState().project;
  let last: Project | null = null;
  try {
    const d = await db();
    const id = await d.get('meta', LAST);
    const record = id ? await d.get('projects', id) : undefined;
    if (record) { last = migrate(record.project); revs.set(record.id, record.rev); }
  } catch (err) {
    console.warn('Could not load the last project', err);
    toast('Your last project could not be opened, so here is a fresh one.', 'error');
  }
  // Someone may already have loaded a project (a share link, say) while the database was opening.
  if (last && useStore.getState().project === initial) show(last);

  useStore.subscribe((s, prev) => {
    if (s.project === prev.project) return;
    const switched = s.project.id !== prev.project.id;
    if (switched) {
      if (pending) void flush().catch(() => {});
      usePersistStatus.setState({ otherTab: false });
      tell('bye', prev.project.id);
      tell('open', s.project.id);
    }
    if (s.project !== stored) schedule(s.project);
    else if (pending) { // undone back to exactly what is saved
      pending = null;
      clearTimeout(timer);
      s.set({ saveState: 'saved' });
    }
  });
  if (useStore.getState().project !== stored) schedule(useStore.getState().project);

  const leave = () => { if (pending) void flush().catch(() => {}); };
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') leave(); });
  window.addEventListener('pagehide', () => { leave(); tell('bye', useStore.getState().project.id); });
  window.addEventListener('pageshow', (e) => { if (e.persisted) tell('open', useStore.getState().project.id); });
  if (typeof BroadcastChannel !== 'undefined') {
    channel = new BroadcastChannel('starjam');
    channel.onmessage = (e: MessageEvent<TabMessage>) => onTabMessage(e.data);
    tell('open', useStore.getState().project.id);
  }
  setTimeout(() => void collectUnusedSamples().catch(() => {}), 10_000);
}

/* ---------- browsing ---------- */
export function projectArt(p: Project): ProjectArt {
  const busiest = p.patterns.reduce((a, b) => (count(b) > count(a) ? b : a), p.patterns[0]);
  return {
    pads: p.pads.slice(0, 16).map((d) => d.color),
    lanes: p.tracks.flatMap((t) => {
      const hits = new Set((busiest?.notes[t.id] ?? []).map((n) => Math.floor(n.t / TICKS_PER_STEP) % 16));
      return hits.size ? [{ color: t.color, hits: [...hits].sort((a, b) => a - b) }] : [];
    }).slice(0, 5),
  };
}
const count = (p: Project['patterns'][number]) => Object.values(p.notes).reduce((n, l) => n + l.length, 0);

/** One of the project's own pad colours, picked by its id so that covers differ but never change by themselves. */
const coverColor = (p: Project) => p.pads[[...p.id].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) % 16].color;

export const summarize = (p: Project): ProjectSummary => ({
  id: p.id, name: p.name, emoji: p.emoji, updatedAt: p.updatedAt, bpm: p.bpm, color: coverColor(p),
  trackCount: p.tracks.length, patternCount: p.patterns.length, art: projectArt(p),
});

/** Every saved project, newest first. */
export async function listProjects(): Promise<ProjectSummary[]> {
  await queue;
  const all = await (await db()).getAll('projects');
  return all.map((r) => summarize(r.project)).sort((a, b) => b.updatedAt - a.updatedAt);
}

async function read(id: string): Promise<ProjectRecord> {
  await flush();
  const r = await (await db()).get('projects', id);
  if (!r) throw new Error('That project is no longer here.');
  return r;
}

/** A saved project without opening it, for exporting or sharing. */
export async function getProject(id: string): Promise<Project> {
  const open = useStore.getState().project;
  return open.id === id ? open : migrate((await read(id)).project);
}

export async function openProject(id: string): Promise<void> {
  const r = await read(id);
  const project = migrate(r.project);
  revs.set(id, r.rev);
  await (await db()).put('meta', id, LAST);
  show(project);
}

/** Opens a project that is not on disk yet (new, demo, imported, shared) and saves it. */
export async function adoptProject(project: Project): Promise<void> {
  await flush().catch(() => {}); // already reported; do not trap the user in the old project
  transport.stop();
  useStore.getState().loadProject(project);
  await flush();
}

export async function saveNow(): Promise<void> { await flush(); }

export async function renameProject(id: string, name: string, emoji?: string): Promise<void> {
  const clean = (p: Project) => { p.name = cleanText(name, 60, p.name); if (emoji) p.emoji = cleanEmoji(emoji, p.emoji); };
  if (useStore.getState().project.id === id) { useStore.getState().edit(clean, { key: 'project-name' }); return; }
  const project = structuredClone((await read(id)).project);
  clean(project);
  await enqueue(() => put(project, { makeLast: false }));
}

/** Adds a copy to the browser without opening it. Recordings are shared, not copied. */
export async function duplicateProject(id: string): Promise<void> {
  const p = await getProject(id), now = Date.now();
  await enqueue(() => put({ ...p, id: uid('prj'), name: copyName(p.name), createdAt: now, updatedAt: now }, { makeLast: false }));
}

const trash = new Map<string, { record: ProjectRecord; snapshots: SnapshotRecord[]; wasOpen: boolean }>();
export async function deleteProject(id: string): Promise<void> {
  const record = await read(id);
  const wasOpen = useStore.getState().project.id === id;
  const snapshots = await (await db()).getAllFromIndex('snapshots', 'projectId', id);
  trash.set(id, { record, snapshots, wasOpen });
  if (wasOpen) {
    const next = (await listProjects()).find((p) => p.id !== id);
    if (next) await openProject(next.id); else await adoptProject(createProject());
  }
  await enqueue(async () => {
    const tx = (await db()).transaction(['projects', 'snapshots'], 'readwrite');
    await tx.objectStore('projects').delete(id);
    for (const s of snapshots) await tx.objectStore('snapshots').delete(s.id);
    await tx.done;
  });
  revs.delete(id);
}
/** Undo for deleteProject, until the tab closes. */
export async function undeleteProject(id: string): Promise<void> {
  const t = trash.get(id);
  if (!t) return;
  await enqueue(async () => {
    const tx = (await db()).transaction(['projects', 'snapshots'], 'readwrite');
    await tx.objectStore('projects').put(t.record);
    for (const s of t.snapshots) await tx.objectStore('snapshots').put(s);
    await tx.done;
  });
  trash.delete(id);
  if (t.wasOpen) await openProject(id);
}

/* ---------- versions ---------- */
export async function listSnapshots(projectId: string): Promise<{ id: string; at: number; label: string }[]> {
  await queue;
  const all = await (await db()).getAllFromIndex('snapshots', 'projectId', projectId);
  return all.sort((a, b) => b.at - a.at).map(({ id, at, label }) => ({ id, at, label }));
}

/** Keeps the open project as it is right now. Call before anything risky. */
export async function takeSnapshot(label: string): Promise<void> {
  const project = useStore.getState().project;
  await flush();
  await enqueue(async () => {
    const tx = (await db()).transaction('snapshots', 'readwrite');
    await tx.store.put(snapshotRecord(project, cleanText(label, 40, 'Saved version')));
    const kept = (await tx.store.index('projectId').getAll(project.id)).sort((a, b) => a.at - b.at);
    for (const s of kept.slice(0, Math.max(0, kept.length - KEEP_SNAPSHOTS))) await tx.store.delete(s.id);
    await tx.done;
  });
}

/** Goes back to an earlier version and opens it. What was there is kept as a version too. */
export async function restoreSnapshot(id: string): Promise<void> {
  await flush();
  const snap = await (await db()).get('snapshots', id);
  if (!snap) throw new Error('That version is no longer here.');
  const project = { ...migrate(snap.project), updatedAt: Date.now() };
  await enqueue(() => put(project, { snapshot: 'Before going back' }));
  show(project);
}
