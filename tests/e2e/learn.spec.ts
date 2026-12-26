import type { Page } from '@playwright/test';
import { cc, expect, hitPad, installFakeMidi, test } from './fixtures';

/** Straight to the Learn screen with sound on and the fake Starrypad connected. */
async function openLearn(page: Page) {
  await installFakeMidi(page);
  await page.addInitScript(() => { if (!localStorage.getItem('starjam.settings.v1')) localStorage.setItem('starjam.settings.v1', JSON.stringify({ tourDone: true })); });
  await page.goto('/');
  await page.getByTestId('start').click();
  await page.getByTestId('tab-learn').first().click();
  await expect(page.getByRole('heading', { name: 'First Beats' })).toBeVisible();
}
const lesson = (page: Page, id: string) => page.locator('[data-lesson="' + id + '"]');
const LEARN_KEY = 'starjam.learn.v1';

/**
 * Plays "Boom, Clap" the way a person would: it hears the backing hat, finds the beat and drums along
 * on the controller. late shifts every hit, in milliseconds.
 */
const drumAlong = (page: Page, late = 0) => page.evaluate((offset) => new Promise<void>((resolve) => {
  const w = window as never as { __starjam: { engine: { ctx: AudioContext }; bus: { on(t: string, f: (e: { trackId?: string; note: number; time: number }) => void): () => void } }; __fakeMidi: { send(d: number[]): void } };
  const off = w.__starjam.bus.on('voice', (e) => {
    if (e.trackId !== 'backing' || e.note !== 42) return;
    off();
    // Ears hear a sound once it has left the speaker, not when it was scheduled.
    const { ctx } = w.__starjam.engine;
    const start = performance.now() + (e.time + ctx.outputLatency - ctx.currentTime) * 1000 + offset, beat = 60000 / 92;
    for (let i = 0; i < 16; i++) {
      const pad = i % 2 ? 39 : 36;
      setTimeout(() => { w.__fakeMidi.send([0x99, pad, 100]); setTimeout(() => w.__fakeMidi.send([0x89, pad, 0]), 40); }, Math.max(0, start + i * beat - performance.now()));
    }
    setTimeout(resolve, 16 * beat + 300);
  });
}), late);

test('a beginner finishes the first lesson in practice mode, on the controller', async ({ page }) => {
  await openLearn(page);
  await page.getByRole('button', { name: 'Play my first beat' }).click();
  await expect(page.getByRole('region', { name: 'Before you start' })).toBeVisible();
  await page.getByTestId('start-practice').click();
  // The music waits: nothing is missed however long it takes, and a wrong pad only gives a hint.
  await page.waitForTimeout(2500);
  await expect(page.locator('.lr-player')).toHaveAttribute('data-phase', 'running');
  await hitPad(page, 9);
  const results = page.getByTestId('results');
  // Hits that come far too soon are simply ignored, so an eager drummer still gets there.
  await expect(async () => { await hitPad(page, 0); expect(await results.isVisible()).toBe(true); }).toPass({ intervals: [350], timeout: 30_000 });
  await expect(results).toHaveAttribute('data-stars', '2');
  await results.getByRole('button', { name: 'All lessons' }).click();
  await expect(lesson(page, 'first-boom')).toContainText('Your First Boom');
  await expect(lesson(page, 'first-boom').getByLabel('2 of 3 stars')).toBeVisible();
  await expect(lesson(page, 'boom-clap')).toHaveClass(/next/);
});

test('playing a whole lesson in time earns three stars that survive a reload', async ({ page }) => {
  await openLearn(page);
  await lesson(page, 'boom-clap').click();
  const playing = drumAlong(page);
  await page.getByTestId('start-play').click();
  await playing;
  const results = page.getByTestId('results');
  await expect(results).toBeVisible({ timeout: 10_000 });
  await expect(results).toHaveAttribute('data-stars', '3');
  await expect(results.getByRole('definition').nth(4)).toHaveText('0');
  await page.reload();
  await page.getByTestId('start').click();
  await page.getByTestId('tab-learn').first().click();
  await expect(lesson(page, 'boom-clap').getByLabel('3 of 3 stars')).toBeVisible();
});

test('late hits are called late, and doing nothing earns nothing', async ({ page }) => {
  await openLearn(page);
  await lesson(page, 'boom-clap').click();
  const playing = drumAlong(page, 185);
  await page.getByTestId('start-play').click();
  await playing;
  const results = page.getByTestId('results');
  await expect(results).toBeVisible({ timeout: 10_000 });
  expect(Number(await results.getByRole('definition').nth(3).textContent())).toBeGreaterThan(10);
  await expect(results).toContainText('late');
  await results.getByRole('button', { name: /Again/ }).click();
  await expect(results).toBeVisible({ timeout: 20_000 });
  await expect(results).toHaveAttribute('data-stars', '0');
  expect(JSON.parse(await page.evaluate((k) => localStorage.getItem(k) ?? '{}', LEARN_KEY)).lessons['boom-clap'].plays).toBe(2);
});

test('lessons borrow the pads and give them back', async ({ page }) => {
  await openLearn(page);
  const pads = () => page.evaluate(() => JSON.stringify((window as never as { __starjam: { store: { getState(): { project: { pads: unknown } } } } }).__starjam.store.getState().project.pads));
  const before = await pads();
  await lesson(page, 'tune-mary').click();
  await expect(page.getByRole('button', { name: 'Pad 1: C' })).toBeVisible();
  await page.getByRole('button', { name: 'Pad 3: E' }).click();
  expect(await pads()).toBe(before);
  await page.getByRole('button', { name: 'Back to all lessons' }).click();
  await page.getByTestId('tab-play').first().click();
  await expect(page.getByRole('button', { name: 'Pad 1: Kick' })).toBeVisible();
  expect(await pads()).toBe(before);
});

test('watch, speed, loop, pause and the controller Play button', async ({ page }) => {
  await openLearn(page);
  await lesson(page, 'tune-hotcross').click();
  const player = page.locator('.lr-player');
  await page.getByRole('slider', { name: /Speed/ }).fill('120');
  await page.getByTestId('start-watch').click();
  await expect(page.locator('[data-pad="2"]')).toHaveAttribute('data-down', '', { timeout: 6000 });
  await page.evaluate(() => { const m = (window as never as { __fakeMidi: { send(d: number[]): void } }).__fakeMidi; m.send([0xb0, 60, 127]); m.send([0xb0, 60, 0]); });
  await expect(player).toHaveAttribute('data-phase', 'paused');
  await expect(page.getByTestId('transport-play').first()).toHaveAttribute('aria-pressed', 'false');
  await page.getByTestId('lesson-toggle').click();
  await expect(player).toHaveAttribute('data-phase', 'running');
  await expect(page.getByRole('dialog', { name: 'Results' })).toContainText('Your turn', { timeout: 15_000 });
  await page.getByRole('button', { name: 'Loop some bars' }).click();
  await page.getByRole('button', { name: 'Bar 2', exact: true }).click();
  await page.getByRole('button', { name: /Practice it/ }).click();
  await expect(player).toHaveAttribute('data-phase', 'running');
  for (let i = 0; i < 3; i++) for (const pad of [2, 1, 0]) { await page.waitForTimeout(700); await hitPad(page, pad); }
  await expect(player).toHaveAttribute('data-phase', 'running');
});

test('the timing test measures a steady delay and corrects for it', async ({ page }) => {
  await openLearn(page);
  await lesson(page, 'first-boom').click();
  await page.getByRole('button', { name: 'Sound and timing' }).click();
  const start = page.getByRole('button', { name: 'Start the timing test' });
  await start.evaluate((button) => {
    const w = window as never as { __starjam: { engine: { ctx: AudioContext } }; __fakeMidi: { send(d: number[]): void } };
    (button as HTMLElement).click();
    // Clicks start 0.4 s later and come every 0.6 s. Tap along, 100 ms behind what is heard.
    for (let i = 0; i < 12; i++) setTimeout(() => { w.__fakeMidi.send([0x99, 36, 90]); w.__fakeMidi.send([0x89, 36, 0]); }, 400 + i * 600 + w.__starjam.engine.ctx.outputLatency * 1000 + 100);
  });
  await expect(page.getByText(/^Done\. Your hits are now shifted/)).toBeVisible({ timeout: 15_000 });
  const saved = await page.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? '{}').prefs.calibration as number, LEARN_KEY);
  expect(saved).toBeGreaterThan(0.04);
  expect(saved).toBeLessThan(0.18);
});

test('a controller button can be set to restart the lesson', async ({ page }) => {
  await openLearn(page);
  await page.evaluate(() => (window as never as { __starjam: { store: { getState(): { set(p: object): void } } } }).__starjam.store.getState().set({ view: 'controller' }));
  await cc(page, 27, 127); await cc(page, 27, 0);
  const panel = page.locator('.sc-panel');
  await expect(panel.getByRole('heading', { name: 'Button B' })).toBeVisible();
  await panel.getByRole('button', { name: 'Restart lesson' }).click();
  await expect(panel.getByRole('button', { name: 'Restart lesson' })).toHaveAttribute('aria-pressed', 'true');
  await cc(page, 27, 127); await cc(page, 27, 0);
  await expect(page.getByText('Open a lesson first.')).toBeVisible();

  await page.getByTestId('tab-learn').first().click();
  await lesson(page, 'first-boom').click();
  const player = page.locator('.lr-player'), points = page.locator('.lr-points');
  await page.getByTestId('start-practice').click();
  await expect(player).toHaveAttribute('data-phase', 'running');
  await page.waitForTimeout(2000); // hits during the lead-in are ignored
  await hitPad(page, 0);
  await expect(points).toContainText('points');
  await cc(page, 27, 127); await cc(page, 27, 0);
  await expect(points).toHaveText('');
  await expect(player).toHaveAttribute('data-phase', 'running');
  // From a pause it also starts from the top.
  await page.getByTestId('lesson-toggle').click();
  await expect(player).toHaveAttribute('data-phase', 'paused');
  await cc(page, 27, 127); await cc(page, 27, 0);
  await expect(player).toHaveAttribute('data-phase', 'running');
});
