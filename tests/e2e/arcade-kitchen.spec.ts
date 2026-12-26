import { expect, test } from './fixtures';
import { openLevel, peek, playBot, type Io } from './arcade';

const cook = ({ s, beat, hit, axis, mem }: Io) => {
  if (s.heat !== null) axis('K1', s.heat);
  if (s.salt !== null) axis('K2', s.salt);
  for (const i of s.items) if (beat >= i.at && !mem[i.id]) { mem[i.id] = true; hit(i.pad); }
};

test('a cook in time finishes Breakfast on normal, and the band joins in', async ({ page }) => {
  test.setTimeout(150_000);
  await openLevel(page, 'kitchen', 'breakfast');
  const r = await playBot(page, cook, 90);
  expect(r.error).toBeNull();
  expect(r.phase).toBe('done');
  expect(r.result?.win).toBe(true);
  expect(r.time).toBeLessThan(90);
  expect(r.peek.served).toBe(6);
  expect(r.peek.layers).toBeGreaterThanOrEqual(3);
});

test('doing nothing loses the plates', async ({ page }) => {
  test.setTimeout(150_000);
  await openLevel(page, 'kitchen', 'breakfast');
  const r = await playBot(page, () => {}, 90);
  expect(r.phase).toBe('done');
  expect(r.result?.win).toBe(false);
  expect(r.peek.refused).toBe(4);
});

test('every shift opens, and leaving cleans up', async ({ page }) => {
  test.setTimeout(150_000);
  for (const level of ['breakfast', 'lunch', 'dinner', 'critic', 'festival', 'rush']) {
    await openLevel(page, 'kitchen', level);
    await expect.poll(async () => (await peek(page)).beat, { timeout: 15_000 }).toBeGreaterThan(-3);
    expect((await peek(page)).orders).toBeGreaterThan(0);
  }
  await page.evaluate(() => { location.hash = 'arcade'; });
  await expect(page.getByTestId('arcade-stage')).toHaveCount(0);
  const left = await page.evaluate(() => { const h = (window as any).__starjam.arcade; return { game: h.game, tones: h.audio.tones.size, music: h.music.playing }; });
  expect(left).toEqual({ game: null, tones: 0, music: false });
});
