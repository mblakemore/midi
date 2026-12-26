import { unzipSync } from 'fflate';
import { expect, it } from 'vitest';
import { clockTime, fileSize, safeName, timeAgo, zipFiles } from './files';

it('makes file names that are safe everywhere', () => {
  expect(safeName('../../etc/passwd')).toBe('etc passwd');
  expect(safeName('a<b>:"c|?*')).toBe('a b c');
  expect(safeName('...')).toBe('StarJam');
  expect(safeName('CON')).toBe('CON jam');
  expect(safeName('🌟 Jam é')).toBe('🌟 Jam é');
  expect(safeName('x'.repeat(300)).length).toBe(80);
});
it('formats times and sizes', () => {
  expect(clockTime(59.7)).toBe('1:00');
  expect(clockTime(125)).toBe('2:05');
  expect(fileSize(1_500_000)).toBe('1.5 MB');
  expect(timeAgo(0, 30_000)).toBe('just now');
  expect(timeAgo(0, 3_600_000)).toBe('1 hour ago');
});
it('zips files so they come back byte for byte', async () => {
  const zip = await zipFiles([{ name: '01 Drums.wav', blob: new Blob([new Uint8Array([1, 2, 3])]) }]);
  expect(Array.from(unzipSync(new Uint8Array(await zip.arrayBuffer()))['01 Drums.wav'])).toEqual([1, 2, 3]);
});
