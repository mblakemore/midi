/** Project files and share links. Both directions; everything read here is untrusted. */
import { deflateSync, Inflate, strFromU8, strToU8 } from 'fflate';
import { uid } from '../defaults';
import type { Project } from '../types';
import { storageError } from './db';
import { loadSample, saveSample, type SampleData } from './samples';
import { isInstrumentId, LIMITS, migrate } from './validate';

const FORMAT = 'starjam-project';
export const FILE_EXTENSION = '.starjam.json';
const MAX_FILE_BYTES = 256 * 1024 * 1024;

const CHUNK = 0x6000; // a multiple of 3, so encoded pieces join without padding in between
export function bytesToBase64(b: Uint8Array): string {
  let out = '';
  for (let i = 0; i < b.length; i += CHUNK) out += btoa(String.fromCharCode(...b.subarray(i, i + CHUNK)));
  return out;
}
export function base64ToBytes(s: string): Uint8Array<ArrayBuffer> {
  const bin = atob(s), out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

/** Points every use of an instrument at a new id. */
function remapInstruments(p: Project, map: Map<string, string>): Project {
  const to = (id: string) => map.get(id) ?? id;
  return {
    ...p,
    samples: p.samples.map((s) => ({ ...s, id: to(s.id) })),
    tracks: p.tracks.map((t) => ({ ...t, instrumentId: to(t.instrumentId) })),
    pads: p.pads.map((d) => ('instrumentId' in d.action ? { ...d, action: { ...d.action, instrumentId: to(d.action.instrumentId) } } : d)),
    patterns: p.patterns.map((t) => ({ ...t, notes: Object.fromEntries(Object.entries(t.notes).map(([k, lane]) => [k, lane.map((n) => (n.i ? { ...n, i: to(n.i) } : n))])) })),
  };
}

/** Single-file JSON including user recordings. */
export async function exportProjectFile(p: Project): Promise<Blob> {
  const parts: string[] = ['{"format":"' + FORMAT + '","project":' + JSON.stringify(p) + ',"samples":['];
  let first = true;
  for (const meta of p.samples) {
    const d = await loadSample(meta.id);
    if (!d) continue;
    const channels = d.channels.map((c) => bytesToBase64(new Uint8Array(c.buffer, c.byteOffset, c.byteLength)));
    parts.push((first ? '' : ',') + JSON.stringify({ id: meta.id, sampleRate: d.sampleRate, channels }));
    first = false;
  }
  parts.push(']}');
  return new Blob(parts, { type: 'application/json' });
}

function readSample(raw: unknown): { id: string; data: SampleData } {
  const s = raw as { id?: unknown; sampleRate?: unknown; channels?: unknown };
  const bad = () => new Error('This project file has a damaged recording in it.');
  if (!s || !isInstrumentId(s.id) || typeof s.sampleRate !== 'number' || !Array.isArray(s.channels) || s.channels.length < 1 || s.channels.length > 2) throw bad();
  const channels = s.channels.map((c: unknown) => {
    if (typeof c !== 'string') throw bad();
    let bytes: Uint8Array<ArrayBuffer>;
    try { bytes = base64ToBytes(c); } catch { throw bad(); }
    if (bytes.length % 4) throw bad();
    return new Float32Array(bytes.buffer);
  });
  return { id: s.id, data: { sampleRate: s.sampleRate, channels } };
}

/** Reads and checks a project file. The result is a new project with its own id, so it never overwrites an existing one. */
export async function importProjectFile(f: Blob): Promise<Project> {
  if (f.size > MAX_FILE_BYTES) throw new Error('This file is too big to be a StarJam project.');
  let raw: { format?: unknown; project?: unknown; samples?: unknown };
  try { raw = JSON.parse(await f.text()); } catch { throw new Error('This is not a StarJam project file.'); }
  if (!raw || typeof raw !== 'object' || raw.format !== FORMAT) throw new Error('This is not a StarJam project file.');
  const project = migrate(raw.project);
  const audio = Array.isArray(raw.samples) ? raw.samples : [];
  if (audio.length > LIMITS.samples) throw new Error('This project has too many recordings to open (limit ' + LIMITS.samples + ').');
  // Check every recording before storing any.
  const byId = new Map(audio.map(readSample).map((s) => [s.id, s.data]));
  const ids = new Map<string, string>();
  const samples: Project['samples'] = [];
  for (const meta of project.samples) {
    const data = byId.get(meta.id);
    if (!data) continue;
    const saved = await saveSample(meta.name, data, meta);
    ids.set(meta.id, saved.id);
    samples.push({ ...saved, id: meta.id }); // renamed with everything else below
  }
  const now = Date.now();
  return remapInstruments({ ...project, id: uid('prj'), createdAt: now, updatedAt: now, samples }, ids);
}

export const SHARE_PREFIX = '#share=';
/** Far beyond any real project, small enough that a hostile link cannot fill memory. */
const MAX_LINK_CHARS = 500_000;
const MAX_LINK_BYTES = 12 * 1024 * 1024;

/** Compressed into the URL hash. Excludes user recordings. */
export function shareLink(p: Project): string {
  // Note ids compress badly and are regenerated when the link is opened.
  const slim = {
    ...p, samples: [],
    patterns: p.patterns.map((t) => ({ ...t, notes: Object.fromEntries(Object.entries(t.notes).filter(([, l]) => l.length).map(([k, l]) => [k, l.map(({ id: _id, ...n }) => n)])) })),
  };
  const code = bytesToBase64(deflateSync(strToU8(JSON.stringify(slim)), { level: 9 })).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  return location.origin + location.pathname + location.search + SHARE_PREFIX + code;
}

/** Reads a link's hash. Returns null when there is no shared project in it; throws a readable message when it is damaged.
 *  The result is a new project with its own id. It is not saved until loaded into the store. */
export function readShareLink(hash: string = location.hash): Project | null {
  if (!hash.startsWith(SHARE_PREFIX)) return null;
  const code = hash.slice(SHARE_PREFIX.length);
  if (code.length > MAX_LINK_CHARS) throw new Error('This share link is too long to be real.');
  let raw: unknown;
  try {
    const packed = base64ToBytes(code.replace(/-/g, '+').replace(/_/g, '/'));
    const chunks: Uint8Array[] = [];
    let size = 0;
    const inflate = new Inflate((c) => {
      size += c.length;
      if (size > MAX_LINK_BYTES) throw new Error('too big');
      chunks.push(c);
    });
    // Small steps, so the size check runs before a bomb can expand.
    for (let i = 0; i < packed.length || i === 0; i += 1024) inflate.push(packed.subarray(i, i + 1024), i + 1024 >= packed.length);
    const all = new Uint8Array(size);
    chunks.reduce((at, c) => { all.set(c, at); return at + c.length; }, 0);
    raw = JSON.parse(strFromU8(all));
  } catch { throw new Error('This share link is damaged. Ask for a fresh one.'); }
  const now = Date.now();
  return { ...migrate(raw), id: uid('prj'), createdAt: now, updatedAt: now, samples: [] };
}
