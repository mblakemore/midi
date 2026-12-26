import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { Project } from '../types';

export interface ProjectRecord { id: string; /** Changes on every write, so a second tab can be noticed. */ rev: string; updatedAt: number; project: Project }
export interface SnapshotRecord { id: string; projectId: string; at: number; label: string; project: Project }
export interface SampleRecord { id: string; sampleRate: number; channels: Float32Array[]; createdAt: number }

interface StarJamDB extends DBSchema {
  projects: { key: string; value: ProjectRecord };
  snapshots: { key: string; value: SnapshotRecord; indexes: { projectId: string } };
  samples: { key: string; value: SampleRecord };
  meta: { key: string; value: string };
}
export type Database = IDBPDatabase<StarJamDB>;

let opening: Promise<Database> | null = null;
export function db(): Promise<Database> {
  opening ??= openDB<StarJamDB>('starjam', 1, {
    upgrade(d) {
      d.createObjectStore('projects', { keyPath: 'id' });
      d.createObjectStore('snapshots', { keyPath: 'id' }).createIndex('projectId', 'projectId');
      d.createObjectStore('samples', { keyPath: 'id' });
      d.createObjectStore('meta');
    },
    // A newer version of the app in another tab needs to upgrade: let go and reopen on next use.
    blocking(_cur, _next, e) { (e.target as IDBDatabase).close(); opening = null; },
    terminated() { opening = null; },
  }).catch((err: unknown) => { opening = null; throw err; });
  return opening;
}

/** Turns storage failures into something a person can act on. */
export function storageError(err: unknown): Error {
  const name = (err as { name?: string } | null)?.name;
  if (name === 'QuotaExceededError') return new Error('Your browser is out of storage space. Delete old projects or recordings, then try again.');
  return new Error('Your browser would not save this. Private windows often block storage.');
}
