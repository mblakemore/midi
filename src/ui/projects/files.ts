/** Saving files to the player's computer. */
import { zipSync } from 'fflate';

/** Works as a file name on every system. */
export function safeName(name: string, fallback = 'StarJam'): string {
  const s = name.replace(/[\p{C}<>:"/\\|?*]+/gu, ' ').replace(/\s+/g, ' ').trim().replace(/^[. ]+|[. ]+$/g, '').slice(0, 80).trim();
  if (!s) return fallback;
  return /^(con|prn|aux|nul|com\d|lpt\d)$/i.test(s) ? s + ' jam' : s;
}
export function download(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob), a = document.createElement('a');
  a.href = url; a.download = name;
  // Inside the open dialog when there is one: a modal makes the rest of the page inert.
  const host = [...document.querySelectorAll('dialog[open]')].at(-1) ?? document.body;
  host.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
/** Stored, not squeezed: audio does not compress, and this is fast. */
export async function zipFiles(files: { name: string; blob: Blob }[]): Promise<Blob> {
  const entries: Record<string, Uint8Array> = {};
  for (const f of files) entries[f.name] = new Uint8Array(await f.blob.arrayBuffer());
  return new Blob([zipSync(entries, { level: 0 }) as Uint8Array<ArrayBuffer>], { type: 'application/zip' });
}
export const clockTime = (s: number): string => Math.floor(Math.round(s) / 60) + ':' + String(Math.round(s) % 60).padStart(2, '0');
export const fileSize = (bytes: number): string => (bytes < 1e6 ? Math.max(1, Math.round(bytes / 1e3)) + ' KB' : (bytes / 1e6).toFixed(bytes < 1e7 ? 1 : 0) + ' MB');
export function timeAgo(at: number, now = Date.now()): string {
  const m = Math.floor((now - at) / 60_000);
  if (m < 1) return 'just now';
  if (m < 60) return m + ' min ago';
  if (m < 60 * 24) { const h = Math.round(m / 60); return h + (h === 1 ? ' hour ago' : ' hours ago'); }
  const d = Math.round(m / 1440);
  return d === 1 ? 'yesterday' : d < 7 ? d + ' days ago' : new Date(at).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
}
