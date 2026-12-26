import { readFile } from 'node:fs/promises';
import type { Download, Page } from '@playwright/test';
import { expect, test } from './fixtures';

/** The parts of the devtools handle these tests use. */
interface Handle { store: { getState(): any; setState(p: unknown): void }; engine: { ready: boolean } }
type W = Window & { __starjam: Handle };

async function start(page: Page, hash = '') {
  await page.addInitScript(() => { if (!localStorage.getItem('starjam.settings.v1')) localStorage.setItem('starjam.settings.v1', JSON.stringify({ tourDone: true })); });
  await page.goto('./' + hash);
  await begin(page);
}
async function begin(page: Page) {
  await page.getByTestId('start').click();
  await expect.poll(() => page.evaluate(() => (window as unknown as W).__starjam.engine.ready)).toBe(true);
}
const state = <T>(page: Page, pick: (s: any) => T) => page.evaluate('(' + pick.toString() + ')(window.__starjam.store.getState())') as Promise<T>;
const show = (page: Page, patch: object) => page.evaluate((p) => (window as unknown as W).__starjam.store.getState().set(p), patch);
/** Four on the floor plus a bass note. */
const addMusic = (page: Page) => page.evaluate(() => (window as unknown as W).__starjam.store.getState().edit((p: any) => {
  p.name = 'Test Jam'; p.bpm = 140;
  p.patterns[0].notes.trk_drums = [0, 96, 192, 288].map((t, i) => ({ id: 'k' + i, t, d: 24, n: 36, v: 0.9 }));
  p.patterns[0].notes.trk_bass = [{ id: 'b', t: 0, d: 300, n: 40, v: 0.8 }];
}));
const saved = (page: Page) => expect.poll(() => state(page, (s) => s.saveState), { timeout: 10_000 }).toBe('saved');
const dialog = (page: Page) => page.locator('dialog[open]');
const bytes = async (d: Download) => readFile(await d.path());

test('work is saved by itself and is back after a reload', async ({ page }) => {
  await start(page);
  await addMusic(page);
  await saved(page);
  await page.reload();
  await begin(page);
  expect(await state(page, (s) => [s.project.name, s.project.bpm, s.project.patterns[0].notes.trk_drums.length])).toEqual(['Test Jam', 140, 4]);
});

test('library: find, hear, favourite and assign a sound', async ({ page }) => {
  await start(page);
  await show(page, { libraryOpen: true });
  const lib = page.locator('.lib');
  await lib.getByLabel('Search sounds').fill('duck');
  await lib.locator('.lib-hit', { hasText: 'Quack' }).click();
  await lib.getByRole('button', { name: 'Favourite Quack' }).click();
  await lib.getByRole('button', { name: 'Put on a pad' }).click();
  await lib.getByRole('button', { name: 'Put on pad A7' }).click();
  expect(await state(page, (s) => s.project.pads[6].action)).toEqual({ type: 'sound', instrumentId: 'fx:quack', note: 60 });
  await page.getByRole('status').getByRole('button', { name: 'Undo' }).click();
  expect(await state(page, (s) => s.project.pads[6].action.instrumentId)).toBe('kit:808');
  await lib.getByRole('button', { name: 'Favourites', exact: true }).click();
  await expect(lib.locator('.lib-row')).toHaveCount(1);
  await lib.getByRole('button', { name: 'All', exact: true }).click();
  // A pad that is already selected is one click away, and a kit fills the bank.
  await show(page, { selection: { kind: 'pad', pad: 2 } });
  await lib.getByLabel('Search sounds').fill('marimba');
  await lib.locator('.lib-hit').first().click();
  await lib.getByRole('button', { name: 'G4', exact: true }).click();
  await lib.getByRole('button', { name: 'Put on pad A3' }).click();
  expect(await state(page, (s) => s.project.pads[2].action)).toEqual({ type: 'note', instrumentId: 'synth:marimba', note: 67 });
  await lib.getByLabel('Search sounds').fill('mouth crew');
  await lib.locator('.lib-hit').first().click();
  await lib.getByRole('button', { name: 'Fill bank A' }).click();
  expect(await state(page, (s) => s.project.pads.slice(0, 16).every((p: any, i: number) => p.action.instrumentId === 'kit:beatbox' && p.action.note === 36 + i))).toBe(true);
  await lib.getByRole('button', { name: 'Use for Drums' }).click();
  expect(await state(page, (s) => s.project.tracks[0].instrumentId)).toBe('kit:beatbox');
});

test('projects: new, switch, duplicate, delete with undo, versions', async ({ page }) => {
  await start(page);
  await addMusic(page);
  await show(page, { dialog: 'projects' });
  await dialog(page).getByRole('button', { name: 'New project' }).click();
  await expect(dialog(page)).toHaveCount(0);
  expect(await state(page, (s) => s.project.name)).not.toBe('Test Jam');
  await show(page, { dialog: 'projects' });
  await dialog(page).getByRole('button', { name: 'More for Test Jam' }).click();
  await dialog(page).getByRole('button', { name: 'Duplicate' }).click();
  await expect(dialog(page).getByRole('button', { name: 'Open Test Jam copy' })).toBeVisible();
  await dialog(page).getByRole('button', { name: 'Open Test Jam', exact: true }).click();
  await expect(dialog(page)).toHaveCount(0);
  expect(await state(page, (s) => s.project.name)).toBe('Test Jam');
  // Deleting the open project moves on to another one, and undo brings it back.
  await show(page, { dialog: 'projects' });
  await dialog(page).getByRole('button', { name: 'More for Test Jam', exact: true }).click();
  await dialog(page).getByRole('button', { name: 'Delete' }).click();
  await expect.poll(() => state(page, (s) => s.project.name)).not.toBe('Test Jam');
  await page.getByRole('status').getByRole('button', { name: 'Undo' }).click();
  await expect.poll(() => state(page, (s) => s.project.name)).toBe('Test Jam');
  // Versions
  await dialog(page).getByRole('button', { name: 'Versions', exact: true }).click();
  await dialog(page).getByLabel('Version name').fill('Fast one');
  await dialog(page).getByRole('button', { name: 'Save version' }).click();
  await expect(dialog(page).getByText('Fast one', { exact: true })).toBeVisible();
  await page.evaluate(() => (window as unknown as W).__starjam.store.getState().edit((p: any) => { p.bpm = 70; }));
  await dialog(page).locator('li', { hasText: 'Fast one' }).getByRole('button').click();
  await expect.poll(() => state(page, (s) => s.project.bpm)).toBe(140);
});

test('a second tab on the same project is noticed, and can carry on in a copy', async ({ page, context }) => {
  await start(page);
  await addMusic(page);
  await saved(page);
  const two = await context.newPage();
  await two.goto('./');
  await begin(two);
  await show(page, { dialog: 'projects' });
  await expect(dialog(page).getByText('Also open in another tab')).toBeVisible();
  await show(two, { dialog: 'projects' });
  await dialog(two).locator('.prj-warn').getByRole('button', { name: 'Work on a copy' }).click();
  await expect.poll(() => state(two, (s) => s.project.name)).toBe('Test Jam copy');
  await expect(dialog(page).getByText('Also open in another tab')).toHaveCount(0);
  await two.close();
});

test('a share link opens the music in another browser', async ({ page, browser }) => {
  await start(page);
  await addMusic(page);
  await show(page, { dialog: 'projects' });
  await dialog(page).getByRole('button', { name: 'Share link' }).first().click();
  const field = dialog(page).getByLabel('Share link');
  await expect(field).toHaveValue(/#share=/);
  const link = await field.inputValue();
  const other = await (await browser.newContext()).newPage();
  await other.addInitScript(() => localStorage.setItem('starjam.settings.v1', JSON.stringify({ tourDone: true })));
  await other.goto(link);
  await other.getByRole('button', { name: 'Open jam' }).click();
  await expect.poll(() => state(other, (s) => [s.project.name, s.project.patterns[0].notes.trk_drums?.length])).toEqual(['Test Jam', 4]);
  await other.context().close();
});

test('a recorded sound plays from a pad and survives a project file', async ({ page }) => {
  await start(page);
  await show(page, { dialog: 'sampler' });
  await page.locator('.smp-mic').click();
  await page.waitForTimeout(1500);
  await page.locator('.smp-stop').click();
  await dialog(page).getByLabel('Name').fill('Beep');
  await dialog(page).getByRole('button', { name: 'Choose a pad' }).click();
  await dialog(page).getByRole('button', { name: 'Use pad A1', exact: true }).click();
  await dialog(page).getByRole('button', { name: 'Save to pad A1' }).click();
  await expect(dialog(page)).toHaveCount(0);
  const sample = await state(page, (s) => s.project.samples[0]);
  expect(sample.name).toBe('Beep');
  expect(await state(page, (s) => s.project.pads[0].action.instrumentId)).toBe(sample.id);

  await show(page, { dialog: 'projects' });
  const [file] = await Promise.all([page.waitForEvent('download'), dialog(page).getByRole('button', { name: 'Save as file' }).first().click()]);
  expect(file.suggestedFilename()).toBe('My First Jam.starjam.json');
  const text = (await bytes(file)).toString();
  await page.getByTestId('import-project').setInputFiles({ name: 'x.json', mimeType: 'application/json', buffer: Buffer.from(text) });
  await expect(dialog(page)).toHaveCount(0);
  const again = await state(page, (s) => s.project.samples[0]);
  expect(again.name).toBe('Beep');
  expect(again.id).not.toBe(sample.id);
  expect(await state(page, (s) => s.project.pads[0].action.instrumentId)).toBe(again.id);
  // Bad files are refused and change nothing.
  const id = await state(page, (s) => s.project.id);
  await show(page, { dialog: 'projects' });
  await page.getByTestId('import-project').setInputFiles({ name: 'x.json', mimeType: 'application/json', buffer: Buffer.from('{"format":"starjam-project","project":{"schemaVersion":1}}') });
  await expect(page.getByText(/project is damaged/)).toBeVisible();
  expect(await state(page, (s) => s.project.id)).toBe(id);
});

test('export: WAV, MP3, stems and MIDI', async ({ page }) => {
  await start(page);
  await addMusic(page);
  await show(page, { dialog: 'export' });
  const make = async (type: string) => {
    await dialog(page).getByRole('button', { name: type }).first().click();
    if (type !== 'MIDI') await dialog(page).getByRole('group', { name: 'Let the end ring out' }).getByRole('button', { name: 'No' }).click();
    const [d] = await Promise.all([page.waitForEvent('download'), dialog(page).getByRole('button', { name: /^Export/ }).click()]);
    await dialog(page).getByRole('button', { name: 'Export something else' }).click();
    return { name: d.suggestedFilename(), data: await bytes(d) };
  };
  // Four passes of one bar at 140 BPM.
  const seconds = (4 * 4 * 60) / 140;
  const wav = await make('WAV');
  expect(wav.name).toBe('Test Jam.wav');
  expect(wav.data.subarray(0, 4).toString()).toBe('RIFF');
  expect(Math.abs(wav.data.length - 44 - seconds * 44100 * 4)).toBeLessThan(44100 * 4 * 0.05);
  let peak = 0;
  for (let i = 44; i < wav.data.length - 1; i += 2) peak = Math.max(peak, Math.abs(wav.data.readInt16LE(i)));
  expect(peak).toBeGreaterThan(20_000);
  const mp3 = await make('MP3');
  expect(mp3.data[0]).toBe(0xff);
  expect(mp3.data.length).toBeGreaterThan(seconds * 192_000 / 8 * 0.9);
  const stems = await make('Stems');
  expect(stems.name).toBe('Test Jam stems.zip');
  expect(stems.data.subarray(0, 2).toString()).toBe('PK');
  expect(stems.data.includes('01 Drums.wav') && stems.data.includes('02 Bass.wav')).toBe(true);
  const midi = await make('MIDI');
  expect(midi.data.subarray(0, 4).toString()).toBe('MThd');
});

test('live take: keeps recording while the window is closed', async ({ page }) => {
  await start(page);
  await addMusic(page);
  await show(page, { dialog: 'export' });
  await dialog(page).getByRole('button', { name: 'Record live' }).click();
  await dialog(page).getByRole('button', { name: /Start recording/ }).click();
  await expect(dialog(page)).toHaveCount(0);
  await page.getByTestId('transport-play').click();
  await page.waitForTimeout(1500);
  await page.getByRole('button', { name: 'Stop recording this take' }).click();
  await page.getByRole('button', { name: 'Listen' }).click();
  const row = dialog(page).locator('.exp-live li');
  await expect(row).toHaveCount(1);
  const [d] = await Promise.all([page.waitForEvent('download'), row.getByRole('button', { name: /^Download/ }).click()]);
  expect((await bytes(d)).length).toBeGreaterThan(200_000);
});

test('video: films the pads with sound', async ({ page }) => {
  await start(page);
  await addMusic(page);
  await show(page, { dialog: 'export' });
  await dialog(page).getByRole('button', { name: 'Video' }).click();
  await dialog(page).getByRole('group', { name: 'Times to repeat' }).getByRole('button', { name: '1' }).click();
  const [d] = await Promise.all([page.waitForEvent('download', { timeout: 30_000 }), dialog(page).getByRole('button', { name: /^Film it/ }).click()]);
  expect(d.suggestedFilename()).toMatch(/^Test Jam\.(webm|mp4)$/);
  expect((await bytes(d)).length).toBeGreaterThan(50_000);
  const v = await dialog(page).locator('video').evaluate(async (el: HTMLVideoElement) => {
    if (el.readyState < 1) await new Promise((r) => el.addEventListener('loadedmetadata', r, { once: true }));
    return [el.videoWidth, el.videoHeight];
  });
  expect(v).toEqual([1280, 720]);
  expect(await state(page, (s) => s.playing)).toBe(false);
});
