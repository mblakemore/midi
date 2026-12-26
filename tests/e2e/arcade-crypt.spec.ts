import { expect, test } from './fixtures';
import { openLevel, peek, playBot, type Io } from './arcade';

const echo = ({ s, beat, time, hit, mem }: Io) => {
  if (s.next !== null) { if (time > (mem.wait ?? 0)) { mem.wait = time + 0.32; hit(s.next); } return; }
  for (const r of s.runes) {
    if (s.spells.length ? r.use === 'strike' && s.runes.some((q: any) => q.use === 'spell' && Math.abs(q.at - r.at) < 0.1) : r.use === 'spell') continue;
    if (beat >= r.at && !mem[r.id]) { mem[r.id] = true; hit(r.pad); }
  }
};

test('a player who echoes in time clears the Gate on normal', async ({ page }) => {
  test.setTimeout(150_000);
  await openLevel(page, 'crypt', 'gate');
  const r = await playBot(page, echo, 90);
  expect(r.error).toBeNull();
  expect(r.phase).toBe('done');
  expect(r.result?.win).toBe(true);
  expect(r.time).toBeLessThan(90);
  expect(r.peek.spells).toContain('light');
});

test('doing nothing never wins', async ({ page }) => {
  test.setTimeout(150_000);
  await openLevel(page, 'crypt', 'gate');
  const r = await playBot(page, () => {}, 90);
  expect(r.result?.win ?? false).toBe(false);
});

test('every floor opens, and leaving cleans up', async ({ page }) => {
  test.setTimeout(150_000);
  for (const level of ['gate', 'bones', 'chapel', 'throne', 'endless']) {
    await openLevel(page, 'crypt', level);
    await expect.poll(async () => (await peek(page)).beat, { timeout: 15_000 }).toBeGreaterThan(0.5);
    expect((await peek(page)).hearts).toBeGreaterThan(0);
  }
  await page.evaluate(() => { location.hash = 'arcade'; });
  await expect(page.getByTestId('arcade-stage')).toHaveCount(0);
  const left = await page.evaluate(() => { const h = (window as any).__starjam.arcade; return { game: h.game, tones: h.audio.tones.size, music: h.music.playing }; });
  expect(left).toEqual({ game: null, tones: 0, music: false });
});
