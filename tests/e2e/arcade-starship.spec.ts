import type { Page } from '@playwright/test';
import { cc, expect, hitPad, test } from './fixtures';
import { type Io, openLevel, peek, playBot } from './arcade';

/** Plays every mission with a steady hand. Runs inside the page, so it uses nothing from outside. */
const pilot = (io: Io): void => {
  const { s, mem, beat: b } = io;
  if (s.over || b < 0.5) return;
  if (mem.stage !== s.index) { mem.stage = s.index; mem.plan = null; mem.at = b + 0.5; }
  const mid = (v: number) => 0.5 + v / 2;
  if (s.stage === 'throttle') io.axis('F1', s.target);
  else if (s.stage === 'tunnel') { if (s.ride < 0) io.axis('F1', s.blocked ? 0.2 : 1); else { io.axis('K1', mid(s.cx)); io.axis('K2', mid(s.cy)); } }
  else if (s.stage === 'dock') { io.axis('K1', mid(s.px)); if (s.axes > 1) io.axis('K2', mid(s.py)); if (s.axes > 2) io.axis('F2', mid(s.pr)); io.axis('F1', s.blocked ? 0.2 : s.aligned || s.dist > 1 - s.stop + 0.12 ? 0.95 : 0.3); }
  if (mem.plan) { if (b >= mem.plan.at) { io.hit(mem.plan.pad); mem.plan = null; mem.at = b + 0.35; } return; }
  if (b < mem.at) return;
  const soon = (pad: number, at = Math.ceil(b + 0.25)) => { mem.plan = { at, pad }; };
  if (s.stage === 'checklist') { if (s.next >= 0 && s.waited > 0.6) soon(s.next); }
  else if (s.stage === 'staging' || s.stage === 'clamps') { if (s.next > b && s.next - b < 0.6) soon(s.stage === 'clamps' ? s.n : 9, s.next); }
  else if (s.stage === 'field') { const t = s.rocks.filter((x: any) => x.kind === 'rock' && x.cell >= 0).sort((p: any, q: any) => p.z - q.z)[0]; if (t && t.z < 118) soon(t.cell); }
  else if (s.stage === 'giant' || s.stage === 'repair') { if (s.turn === 'you') soon(s.run[s.got]); }
  else if (s.stage === 'chord') soon(s.rest[0]);
};
/** Pause, leave, and make sure nothing plays on. */
const leave = async (page: Page) => {
  await cc(page, 60, 127); await cc(page, 60, 0); await expect(page.getByTestId('arcade-stage')).toHaveAttribute('data-phase', 'paused');
  await hitPad(page, 3); await expect(page.getByTestId('arcade-lobby')).toBeVisible();
  expect(await page.evaluate(() => { const s = (window as any).__starjam; return [s.arcade.game, s.transport.position().playing]; })).toEqual([null, false]);
};

test('a steady pilot launches in under 90 seconds', async ({ page }) => {
  test.setTimeout(150_000);
  await openLevel(page, 'starship', 'launch');
  const r = await playBot(page, pilot, 110);
  expect(r).toMatchObject({ phase: 'done', error: null, result: { win: true } });
  expect(r.result!.stars).toBeGreaterThanOrEqual(2); expect(r.time).toBeLessThan(90);
  await expect(page.getByTestId('arcade-result')).toHaveAttribute('data-win', 'true');
});
test('nobody at the controls: the ship never starts, and the rocks win', async ({ page }) => {
  test.setTimeout(150_000);
  await openLevel(page, 'starship', 'launch');
  expect((await playBot(page, () => {}, 25)).peek).toMatchObject({ stage: 'checklist', over: null, score: 0 });
  await openLevel(page, 'starship', 'debris');
  expect((await playBot(page, () => {}, 100)).result).toMatchObject({ win: false, stars: 0 });
});
test('a wrong switch costs a little hull and the ship calls again', async ({ page }) => {
  await openLevel(page, 'starship', 'launch');
  const r = await playBot(page, (io) => { if (io.s.seconds > 3 && io.s.next >= 0 && !io.mem.done) { io.mem.done = true; io.hit((io.s.next + 1) % 8); } }, 10);
  expect(r.peek).toMatchObject({ wrong: 1, stage: 'checklist', index: 0 }); expect(r.peek.hull).toBeLessThan(100); expect(r.peek.hull).toBeGreaterThan(90);
  // A pause stops the ship's clock, and she goes on from the same place.
  await cc(page, 60, 127); await cc(page, 60, 0); await expect(page.getByTestId('arcade-stage')).toHaveAttribute('data-phase', 'paused');
  const before = await peek(page); await page.waitForTimeout(2500); expect((await peek(page)).seconds).toBeCloseTo(before.seconds, 1);
  await cc(page, 60, 127); await cc(page, 60, 0); await expect(page.getByTestId('arcade-stage')).toHaveAttribute('data-phase', 'running');
  await expect.poll(async () => (await peek(page)).seconds).toBeGreaterThan(before.seconds + 0.5);
});
test('docking by ear: aligned tones fall still and the clamps close', async ({ page }) => {
  test.setTimeout(150_000);
  await openLevel(page, 'starship', 'docking', { difficulty: 'chill' });
  const r = await playBot(page, pilot, 120);
  expect(r.result?.win, JSON.stringify(r.peek)).toBe(true); expect(r.peek.hull).toBeGreaterThan(65);
});
test('every mission opens at both sizes and leaves nothing behind', async ({ page }) => {
  test.setTimeout(150_000);
  for (const level of ['launch', 'debris', 'warp', 'docking', 'alert']) {
    await page.setViewportSize(level === 'debris' || level === 'docking' ? { width: 390, height: 844 } : { width: 1440, height: 900 });
    await openLevel(page, 'starship', level); await playBot(page, pilot, 5);
    expect(await peek(page)).toMatchObject({ mission: level, over: null });
  }
  await leave(page);
});
