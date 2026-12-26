import type { Page } from '@playwright/test';
import { expect, installFakeMidi, send, test } from './fixtures';

const ready = (page: Page, settings: object = {}) => page.addInitScript((s) => { if (!localStorage.getItem('starjam.settings.v1')) localStorage.setItem('starjam.settings.v1', JSON.stringify(s)); }, { tourDone: true, ...settings });
/** pick runs in the page with the store state. */
const state = <T>(page: Page, pick: (s: any) => T) => page.evaluate('(' + pick.toString() + ')(window.__starjam.store.getState())') as Promise<T>;
const show = (page: Page, patch: object) => page.evaluate((p) => (window as any).__starjam.store.getState().set(p), patch);
const token = (page: Page, name: string) => page.evaluate((n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim(), name);
async function open(page: Page, settings: object = {}, hash = '') {
  await ready(page, settings);
  await page.goto('./' + hash);
  await page.getByTestId('start').click();
  await expect(page.getByTestId('start')).toHaveCount(0);
}
/** Share of pixels that differ clearly from the background, and the number of distinct colours, in the visualiser. */
const picture = (page: Page) => page.evaluate(() => new Promise<{ lit: number; colours: number }>((done) => {
  // Read inside a frame, straight after drawing: the drawing buffer is not kept.
  requestAnimationFrame(() => {
    const src = document.querySelector('canvas[data-visualizer]') as HTMLCanvasElement;
    const c = Object.assign(document.createElement('canvas'), { width: 96, height: 60 }), g = c.getContext('2d')!;
    g.drawImage(src, 0, 0, 96, 60);
    const d = g.getImageData(0, 0, 96, 60).data, bg = [11, 10, 26], seen = new Set<number>(); let lit = 0;
    for (let i = 0; i < d.length; i += 4) { if (Math.abs(d[i] - bg[0]) + Math.abs(d[i + 1] - bg[1]) + Math.abs(d[i + 2] - bg[2]) > 18) lit++; seen.add(((d[i] >> 4) << 8) | ((d[i + 1] >> 4) << 4) | (d[i + 2] >> 4)); }
    done({ lit: lit / (d.length / 4), colours: seen.size });
  });
}));

test('one press starts the sound and connects the controller', async ({ page }) => {
  await installFakeMidi(page);
  await open(page);
  await expect.poll(() => state(page, (s) => s.audioReady)).toBe(true);
  await expect(page.getByTestId('midi-chip')).toContainText('STARRYPAD');
  await page.getByTestId('midi-chip').click();
  expect(await state(page, (s) => s.dialog)).toBe('midi');
});

test('any key starts too, and pads hit too early get a hint', async ({ page }) => {
  await installFakeMidi(page);
  await ready(page);
  await page.goto('./');
  await page.evaluate(() => (window as any).__starjam.midi.connect());
  await send(page, [0x99, 36, 100], [0x89, 36, 0]);
  await expect(page.getByTestId('start')).toContainText('Tap here once');
  await page.keyboard.press('z');
  await expect(page.getByTestId('start')).toHaveCount(0);
  await expect.poll(() => state(page, (s) => s.audioReady)).toBe(true);
});

test('every screen and window opens without errors', async ({ page }) => {
  await open(page);
  for (const v of ['controller', 'studio', 'learn', 'play']) {
    await page.getByTestId('tab-' + v).click();
    await expect(page.getByTestId('tab-' + v)).toHaveAttribute('aria-current', 'page');
    await expect(page.locator('main')).not.toBeEmpty();
    await expect(page.locator('.shell-crash')).toHaveCount(0);
  }
  for (const d of ['projects', 'export', 'settings', 'themes', 'help', 'midi', 'sampler', 'backing', 'lights']) {
    await show(page, { dialog: d });
    await expect(page.locator('dialog[open]')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('dialog[open]')).toHaveCount(0);
  }
});

test('transport: surprise, play, stop, tempo and undo', async ({ page }) => {
  await open(page);
  await page.getByTestId('surprise').click();
  await expect.poll(() => state(page, (s) => s.playing)).toBe(true);
  expect(await state(page, (s) => s.project.patterns.some((p: any) => Object.values(p.notes).flat().length > 10))).toBe(true);
  await expect.poll(() => page.locator('.shell-pos b').textContent()).not.toBe('1.1');
  await page.getByTestId('transport-stop').click();
  await expect.poll(() => state(page, (s) => s.playing)).toBe(false);
  const tempo = page.getByTestId('tempo');
  await tempo.click();
  await page.getByRole('textbox', { name: /Tempo/ }).fill('123');
  await page.keyboard.press('Enter');
  expect(await state(page, (s) => s.project.bpm)).toBe(123);
  await tempo.press('ArrowUp');
  expect(await state(page, (s) => s.project.bpm)).toBe(124);
  const b = (await tempo.boundingBox())!;
  await page.mouse.move(b.x + 10, b.y + 20); await page.mouse.down(); await page.mouse.move(b.x + 10, b.y + 50, { steps: 4 }); await page.mouse.up();
  expect(await state(page, (s) => s.project.bpm)).toBe(114);
  await page.getByRole('button', { name: 'Undo', exact: true }).first().click();
  expect(await state(page, (s) => s.project.bpm)).not.toBe(114);
});

test('patterns launch from their tiles, on the bar while playing', async ({ page }) => {
  await open(page);
  await page.getByTestId('surprise').click();
  await expect.poll(() => state(page, (s) => s.playing)).toBe(true);
  const second = page.locator('.perform-launch .tile').nth(1), id = await second.getAttribute('data-pattern');
  await second.click();
  await expect(second).toHaveClass(/queued/);
  await expect.poll(() => state(page, (s) => s.patternId), { timeout: 15_000 }).toBe(id);
  await expect(second).toHaveClass(/live/);
});

test('effects sound only while held, latch on request, and never stick', async ({ page }) => {
  await open(page);
  await page.evaluate(() => { const w = window as any, e = w.__starjam.engine; w.calls = []; for (const k of ['fxDown', 'fxUp']) { const f = e[k].bind(e); e[k] = (x: string) => { w.calls.push(k + ':' + x); f(x); }; } });
  const calls = () => page.evaluate(() => (window as any).calls.splice(0));
  const crush = page.locator('[data-fx=crush]'), box = (await crush.boundingBox())!;
  await page.mouse.move(box.x + 20, box.y + 20); await page.mouse.down();
  await expect(crush).toHaveAttribute('aria-pressed', 'true');
  await page.mouse.move(5, 5); await page.mouse.up();
  expect(await calls()).toEqual(['fxDown:crush', 'fxUp:crush']);
  await crush.focus(); await page.keyboard.down('Enter'); await page.keyboard.up('Enter');
  expect(await calls()).toEqual(['fxDown:crush', 'fxUp:crush']);
  await page.getByRole('button', { name: 'Latch' }).click();
  await crush.click();
  expect(await calls()).toEqual(['fxDown:crush']);
  await page.getByTestId('tab-studio').click();
  expect(await calls()).toEqual(['fxUp:crush']);
});

test('themes apply at once, survive a reload, and can repaint the pads', async ({ page }) => {
  await open(page);
  await show(page, { dialog: 'themes' });
  await page.locator('[data-theme-id=riso]').click();
  expect(await token(page, '--bg')).toBe('#f6f0e2');
  const before = await state(page, (s) => s.project.pads.map((p: any) => p.color));
  await page.getByRole('button', { name: 'Match my pads' }).click();
  expect(await state(page, (s) => s.project.pads.map((p: any) => p.color))).not.toEqual(before);
  await page.getByRole('status').getByRole('button', { name: 'Undo' }).click(); // a toast stays usable over a window
  expect(await state(page, (s) => s.project.pads.map((p: any) => p.color))).toEqual(before);
  await page.reload();
  expect(await token(page, '--bg')).toBe('#f6f0e2');
});

test('theme editor previews live, cancels cleanly, saves and deletes', async ({ page }) => {
  await open(page);
  await show(page, { dialog: 'themes' });
  await page.getByRole('button', { name: 'Make my own' }).click();
  await page.getByLabel('Background').fill('#ffee00');
  await expect.poll(() => token(page, '--bg')).toBe('#ffee00');
  await page.getByRole('button', { name: 'Cancel' }).click();
  await expect.poll(() => token(page, '--bg')).toBe('#0b0a1a');
  await page.getByRole('button', { name: 'Make my own' }).click();
  await page.getByLabel('Name').fill('Banana');
  await page.getByLabel('Background').fill('#ffee00');
  await page.getByRole('button', { name: 'Save theme' }).click();
  expect(await state(page, (s) => s.settings.customThemes.map((t: any) => t.name))).toEqual(['Banana']);
  expect(await token(page, '--bg')).toBe('#ffee00');
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await expect.poll(() => token(page, '--bg')).toBe('#0b0a1a');
});

for (const mode of ['webgl', '2d']) test('all six visuals draw with ' + mode, async ({ page }) => {
  if (mode === '2d') await page.addInitScript(() => { const real = HTMLCanvasElement.prototype.getContext as any; HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, t: string, ...a: unknown[]) { return t.startsWith('webgl') ? null : real.call(this, t, ...a); } as any; });
  const warnings: string[] = []; page.on('console', (m) => { if (m.text().includes('not supported on this graphics driver')) warnings.push(m.text()); });
  await open(page);
  for (const visual of ['nebula', 'starfield', 'ribbons', 'bars', 'tunnel', 'fireworks']) {
    await page.evaluate((v) => { const s = (window as any).__starjam; s.store.getState().setSettings({ visual: v }); for (const pad of [0, 3, 9]) s.bus.emit('pad:down', { pad, velocity: 1, source: 'pointer', time: performance.now() }); }, visual);
    await expect.poll(async () => { const p = await picture(page); return p.lit > 0.03 && p.colours > 4; }, { message: visual }).toBe(true);
  }
  await page.evaluate(() => (window as any).__starjam.store.getState().setSettings({ visual: 'off' }));
  await expect(page.locator('canvas[data-visualizer]')).toHaveCount(0);
  expect(warnings).toEqual([]);
});

test('project files and share links open, damaged ones explain themselves', async ({ page }) => {
  await open(page);
  const drop = (name: string, text: string) => page.evaluate(([n, t]) => { const dt = new DataTransfer(); dt.items.add(new File([t], n, { type: 'application/json' })); window.dispatchEvent(new DragEvent('dragenter', { dataTransfer: dt })); window.dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true })); }, [name, text]);
  await drop('broken.json', '{"nope":1}');
  await expect(page.getByRole('status')).toContainText('not a StarJam project');
  await expect(page.locator('.shell-drop')).toHaveCount(0);
  await page.evaluate(() => { location.hash = '#share=AAAA'; });
  await expect(page.getByRole('status')).toContainText('damaged');
});

test('a share link asks first, then opens as a new project', async ({ page, context }) => {
  await open(page);
  await page.evaluate(() => (window as any).__starjam.store.getState().edit((p: any) => { p.name = 'Linked Jam'; p.bpm = 77; }));
  await show(page, { dialog: 'projects' });
  const hash = await page.evaluate(async () => { const url = performance.getEntriesByType('resource').map((r) => r.name).find((n) => n.includes('/src/persist/projects.ts')); if (!url) return ''; const m = await import(/* @vite-ignore */ url); return new URL(m.shareLink((window as any).__starjam.store.getState().project)).hash; });
  test.skip(!hash, 'the link builder can only be reached from the dev server');
  const other = await context.newPage();
  await ready(other);
  await other.goto('./' + hash);
  await expect(other.getByRole('heading', { name: 'Linked Jam' })).toBeVisible();
  await other.getByRole('button', { name: 'Open jam' }).click();
  expect(await state(other, (s) => [s.project.name, s.project.bpm])).toEqual(['Linked Jam', 77]);
  expect(new URL(other.url()).hash).toBe('');
});

test('first-run tour follows what you do and can be skipped', async ({ page }) => {
  await open(page, { tourDone: false });
  const tour = page.getByRole('region', { name: 'Quick tour' });
  await expect(tour).toContainText('Hit a few pads');
  for (const k of ['z', 'x', 'c', 'v']) await page.keyboard.press(k);
  await expect(tour).toContainText('Need a band?');
  await page.getByTestId('surprise').click();
  await expect(tour).toContainText('Hold an effect');
  await tour.getByRole('button', { name: 'Skip tour' }).click();
  await expect(tour).toHaveCount(0);
  await page.reload();
  await page.getByTestId('start').click();
  await expect(page.getByTestId('start')).toHaveCount(0);
  await expect(tour).toHaveCount(0);
});

test('calm movement switches animations off', async ({ page }) => {
  await open(page, { reducedMotion: 'on' });
  await expect(page.locator('html')).toHaveAttribute('data-motion', 'reduced');
  expect(await page.locator('.perform-surprise').evaluate((e) => parseFloat(getComputedStyle(e).transitionDuration))).toBeLessThan(0.001);
});

for (const [width, height] of [[390, 844], [768, 1024], [1024, 768], [1440, 900]]) test('fits ' + width + 'x' + height + ' with touchable controls', async ({ page }) => {
  await page.setViewportSize({ width, height });
  await open(page);
  const report = await page.evaluate(() => {
    const vis = [...document.querySelectorAll<HTMLElement>('.shell-top button, .shell-nav button, .perform button, .perform select')].filter((e) => e.offsetParent && !e.closest('.perform-stage'));
    const rect = (e: HTMLElement) => e.getBoundingClientRect(), name = (e: HTMLElement) => (e.getAttribute('aria-label') ?? e.textContent ?? '').slice(0, 30);
    return {
      small: vis.filter((e) => rect(e).width < 36 || rect(e).height < 36).map(name),
      cut: vis.filter((e) => !e.closest('.perform-launch, .perform-fx .keys') && (rect(e).right > innerWidth + 1 || rect(e).left < -1)).map(name),
      unnamed: vis.filter((e) => !name(e).trim()).length, sideways: document.documentElement.scrollWidth > innerWidth || (document.querySelector('main') as HTMLElement).scrollWidth > (document.querySelector('main') as HTMLElement).clientWidth,
    };
  });
  expect(report).toEqual({ small: [], cut: [], unnamed: 0, sideways: false });
});
