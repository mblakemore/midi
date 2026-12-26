import { cc, expect, hitPad, installFakeMidi, test } from './fixtures';
import type { Page } from '@playwright/test';
import { CATALOG } from '../../src/sounds/catalog';
import type { AudioEngine } from '../../src/audio/engine';
import type { bus } from '../../src/bus';
import type { useStore } from '../../src/store';
import type { Transport } from '../../src/seq/transport';

/** Things that only show up when the workstreams meet. */
interface App { store: typeof useStore; bus: typeof bus; engine: AudioEngine; transport: Transport }
const state = <T,>(page: Page, pick: (s: ReturnType<typeof useStore.getState>) => T) => page.evaluate('(' + pick.toString() + ')(window.__starjam.store.getState())') as Promise<T>;

async function open(page: Page) {
  await installFakeMidi(page);
  await page.goto('/');
  await page.getByTestId('start').click();
  await page.waitForFunction(() => (window as unknown as { __starjam: App }).__starjam.engine.ctx?.state === 'running');
  await expect(page.getByTestId('start')).toHaveCount(0);
  await page.evaluate(() => (window as unknown as { __starjam: App }).__starjam.store.getState().setSettings({ tourDone: true, countIn: 0 }));
}

test('space plays after clicking a button, but still presses a button reached with Tab', async ({ page }) => {
  await open(page);
  await page.getByTestId('tab-controller').click();
  await page.keyboard.press('Space');
  await expect.poll(() => state(page, (s) => s.playing)).toBe(true);
  await page.keyboard.press('Space');
  await expect.poll(() => state(page, (s) => s.playing)).toBe(false);
  await page.getByTestId('tab-play').focus();
  await page.keyboard.press('Tab');
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Space');
  await expect.poll(() => state(page, (s) => s.view)).toBe('play');
  expect(await state(page, (s) => s.playing)).toBe(false);
});

test('the top bar Stop button pauses a lesson, and Play carries on', async ({ page }) => {
  await open(page);
  await page.getByTestId('tab-learn').click();
  await page.locator('.lr-map button, [data-testid^="lesson-"]').first().click();
  const player = page.locator('.lr-player');
  if (!(await player.count())) await page.getByRole('button', { name: /first|start|boom/i }).first().click();
  await page.getByTestId('start-watch').click();
  await expect(player).toHaveAttribute('data-phase', 'running');
  await page.getByTestId('transport-stop').click();
  await expect(player).toHaveAttribute('data-phase', 'paused');
  await page.getByTestId('transport-play').first().click();
  await expect(player).toHaveAttribute('data-phase', 'running');
});

test('drag a sound from the library onto a pad, and onto a track', async ({ page }) => {
  await open(page);
  await page.getByTestId('tab-controller').click();
  await page.getByTestId('tab-library').click();
  await page.getByRole('searchbox').or(page.locator('.shell-drawer input')).first().fill('quack');
  const sound = page.locator('.shell-drawer .lib-hit').first();
  await expect(sound).toContainText('Quack');
  await sound.dragTo(page.locator('main [data-pad="5"]'));
  await expect.poll(() => state(page, (s) => JSON.stringify(s.project.pads[5].action))).toContain('fx:quack');
  await page.getByTestId('tab-studio').click();
  const before = await state(page, (s) => s.project.tracks.length);
  await sound.dragTo(page.locator('main').getByText('Lead', { exact: true }).first());
  await expect.poll(() => state(page, (s) => JSON.stringify(s.project.tracks.map((t) => t.instrumentId)))).toContain('fx:quack');
  expect(await state(page, (s) => s.project.tracks.length)).toBeGreaterThanOrEqual(before);
});

test('silly sounds played live land in the pads lane and play back', async ({ page }) => {
  await open(page);
  await page.evaluate(() => { const s = (window as unknown as { __starjam: App }).__starjam.store.getState(); s.set({ view: 'studio', trackId: s.project.tracks.find((t) => t.kind === 'pads')!.id }); });
  await cc(page, 62, 127); // Record on
  await expect.poll(() => state(page, (s) => s.recording)).toBe(true);
  await page.waitForTimeout(300);
  await hitPad(page, 16); await page.waitForTimeout(250); await hitPad(page, 22);
  await cc(page, 62, 0); // the unit sends 0 for the second press
  await expect.poll(() => state(page, (s) => s.recording)).toBe(false);
  const ids = () => state(page, (s) => Object.values(s.project.patterns[0].notes).flat().map((n) => n.i).sort().join());
  await expect.poll(ids).toBe('fx:boing,fx:quack');
  const heard = await page.evaluate(() => new Promise<string[]>((done) => {
    const got: string[] = [], off = (window as unknown as { __starjam: App }).__starjam.bus.on('voice', (v) => got.push(v.instrumentId));
    setTimeout(() => { off(); done(got); }, 2600);
  }));
  expect(heard).toEqual(expect.arrayContaining(['fx:boing', 'fx:quack']));
  await page.screenshot({ path: 'test-results/shots/recorded-pads.png' });
});

test('every sound in the catalogue plays through the live engine without complaint', async ({ page }) => {
  test.setTimeout(180_000);
  const warnings: string[] = [];
  page.on('console', (m) => { if (m.type() === 'warning' && m.text().includes('StarJam')) warnings.push(m.text()); });
  await open(page);
  const silent = await page.evaluate(async (ids) => {
    const { engine, store } = (window as unknown as { __starjam: App }).__starjam;
    store.getState().setSettings({ visual: 'off' });
    const bad: string[] = [];
    for (const id of ids) {
      await engine.preload([id]);
      const h = engine.trigger({ instrumentId: id, note: id.startsWith('kit:') ? 38 : 60, velocity: 1 });
      let peak = 0;
      for (let i = 0; i < 100 && peak < 0.02; i++) { await new Promise((r) => setTimeout(r, 20)); peak = Math.max(peak, engine.level('pads')); }
      h.stop();
      if (peak < 0.02) bad.push(id + ' ' + peak);
    }
    return bad;
  }, CATALOG.map((m) => m.id));
  expect(silent).toEqual([]);
  expect(warnings).toEqual([]);
});

test('Escape closes a small menu first, then the window around it', async ({ page }) => {
  await open(page);
  await page.evaluate(() => (window as unknown as { __starjam: App }).__starjam.store.getState().set({ dialog: 'projects' }));
  const dialog = page.locator('dialog[open]');
  await dialog.locator('.sj-pop > button').first().click();
  await expect(dialog.locator('.sj-pop-panel')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog.locator('.sj-pop-panel')).toHaveCount(0);
  await expect(dialog).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
});

test('audio recorded from a controller button shows up in Your takes', async ({ page }) => {
  await open(page);
  await page.evaluate(() => (window as unknown as { __starjam: App }).__starjam.store.getState().edit((p) => { p.controls.A = { type: 'command', command: 'captureStart' }; }));
  const press = async () => { await cc(page, 26, 127); await cc(page, 26, 0); };
  await press();
  await expect(page.locator('.take-pill')).toBeVisible();
  await hitPad(page, 0); await page.waitForTimeout(500);
  await press();
  await page.getByRole('button', { name: 'Listen' }).click();
  await expect(page.locator('dialog[open]')).toContainText(/take/i);
  await expect(page.locator('dialog[open]')).toContainText('0:0');
});

for (const width of [1440, 1024]) test('nothing on Play is cut off with the sounds drawer open at ' + width, async ({ page }) => {
  await page.setViewportSize({ width, height: 900 });
  await open(page);
  await page.getByTestId('tab-library').click();
  await expect(page.locator('.shell-drawer')).toBeVisible();
  const cut = () => page.locator('.perform-dock button, .perform-dock select').evaluateAll((all) => all.filter((e) => (e as HTMLElement).offsetParent && (e.getBoundingClientRect().right > innerWidth + 1 || e.scrollWidth > e.clientWidth + 2)).map((e) => e.textContent));
  await expect.poll(cut).toEqual([]);
  const overlap = () => page.evaluate(() => document.querySelector('.perform-dock')!.getBoundingClientRect().top - document.querySelector('.perform-unit')!.getBoundingClientRect().bottom);
  await expect.poll(overlap).toBeGreaterThanOrEqual(0);
  await page.screenshot({ path: 'test-results/shots/drawer-' + width + '.png' });
});

test('steps stay in time on the Play screen with the visuals running', async ({ page }) => {
  await open(page);
  const late = await page.evaluate(async () => {
    const { bus, transport } = (window as unknown as { __starjam: App }).__starjam, at: number[] = [];
    const off = bus.on('step', () => at.push(performance.now()));
    transport.play();
    await new Promise((r) => setTimeout(r, 5000));
    off(); transport.stop();
    const step = 60000 / 110 / 4, base = Math.min(...at.map((t, i) => t - i * step));
    return at.map((t, i) => t - i * step - base).sort((a, b) => a - b);
  });
  const median = late[Math.floor(late.length / 2)], worst = late[late.length - 1];
  test.info().annotations.push({ type: 'timing', description: 'median ' + median.toFixed(0) + ' ms, worst ' + worst.toFixed(0) + ' ms' });
  console.log('step lateness on Play: median ' + median.toFixed(0) + ' ms, worst ' + worst.toFixed(0) + ' ms');
  expect(late.length).toBeGreaterThan(30);
  expect(median).toBeLessThan(80);
});
