/** Signal Lost: the first night is solved by a bot through real MIDI, a wrong count is answered kindly, and nothing stays behind. */
import { expect, test } from './fixtures';
import { openLevel, peek, playBot, type Io } from './arcade';

/** Turns the knobs to the station and hits the pad that answers. */
const operator = ({ s, time, mem, hit, axis }: Io) => {
  if (s.kind === 'tune' && s.target) {
    const k = Math.round(((s.target.f - 3) / 6) * 127) / 127;
    axis('K1', k); axis('K2', 0.5 + (s.target.f - 3 - k * 6) / 0.2); axis('F1', s.target.cut); axis('F2', s.target.gain);
  } else if (!s.busy && typeof s.answer === 'number' && time > (mem.next ?? 0)) { mem.next = time + 0.45; hit(s.answer); }
};

test('the first night can be solved', async ({ page }) => {
  test.setTimeout(150_000);
  await openLevel(page, 'signal', 'shift');
  const r = await playBot(page, operator, 90);
  expect(r.error).toBeNull();
  expect(r.result, JSON.stringify(r.peek)).toMatchObject({ win: true, stars: 3 });
  await expect(page.getByTestId('arcade-result')).toBeVisible();
});

test('silence at the desk solves nothing', async ({ page }) => {
  await openLevel(page, 'signal', 'shift');
  const r = await playBot(page, () => {}, 12);
  expect(r.result).toBeNull(); expect(r.peek).toMatchObject({ phase: 0, slips: 0 });
});

test('a wrong answer is no dead end, and a hint helps', async ({ page }) => {
  test.setTimeout(120_000);
  await openLevel(page, 'signal', 'last');
  await playBot(page, ({ s, mem, hit }: Io) => { if (!mem.done && s.kind === 'digits' && !s.busy) { mem.done = true; hit(s.pool.find((p: number) => p !== s.answer)); } }, 10);
  expect(await peek(page)).toMatchObject({ slips: 1, phase: 0 });
  await playBot(page, ({ mem, button }: Io) => { if (!mem.done) { mem.done = true; button('A'); } }, 0.5);
  expect((await peek(page)).hints).toBe(1);
  await playBot(page, ({ s, time, mem, hit }: Io) => { if (s.kind === 'digits' && !s.busy && s.answer !== null && time > (mem.next ?? 0)) { mem.next = time + 0.45; hit(s.answer); } }, 25);
  expect((await peek(page)).phase).toBeGreaterThan(0);
});

test('every chapter opens and leaves nothing behind', async ({ page }) => {
  for (const level of ['shift', 'box', 'key', 'lark', 'last']) {
    await openLevel(page, 'signal', level);
    await expect.poll(async () => (await peek(page))?.chapter).toBe(level);
  }
  await page.evaluate(() => { location.hash = 'arcade'; });
  await expect(page.getByTestId('arcade-stage')).toHaveCount(0);
  await expect(page.locator('.ar-canvas')).toHaveCount(0);
});
