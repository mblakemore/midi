/** Helpers for arcade tests: open a level directly, look inside with peek(), and play it with a bot through real MIDI messages. */
import { expect, type Page } from '@playwright/test';
import { installFakeMidi } from './fixtures';

export interface OpenOptions { difficulty?: 'chill' | 'normal' | 'expert'; seed?: number; path?: string }
export async function enterApp(page: Page, path = '/') {
  await installFakeMidi(page);
  await page.addInitScript(() => { if (!localStorage.getItem('starjam.settings.v1')) localStorage.setItem('starjam.settings.v1', JSON.stringify({ tourDone: true })); });
  await page.goto(path);
  await page.getByTestId('start').click();
  await expect(page.getByTestId('start')).toHaveCount(0);
}
/** Starts the app when needed, then jumps into a level. Works again later in the same test for another level. */
export async function openLevel(page: Page, game: string, level: string, o: OpenOptions = {}) {
  if (page.url() === 'about:blank') await enterApp(page, o.path);
  await page.evaluate((h) => { location.hash = h; }, 'arcade/' + game + '/' + level + '?difficulty=' + (o.difficulty ?? 'normal') + '&seed=' + (o.seed ?? 1));
  await expect(page.getByTestId('arcade-stage')).toHaveAttribute('data-phase', 'running', { timeout: 30_000 });
}
/** What a bot can see and do. Runs inside the page. */
export interface Io {
  /** The game's own peek(). */
  s: any;
  /** Seconds of play. */
  time: number;
  /** Heard music beat. */
  beat: number;
  /** Seconds since the last call. */
  dt: number;
  /** Bot memory, starts as {}. */
  mem: any;
  hit(pad: number, velocity?: number, holdMs?: number): void;
  /** Move a knob or fader, 0..1, as the hardware does. */
  axis(id: 'K1' | 'K2' | 'F1' | 'F2', value: number): void;
  button(id: 'A' | 'B', holdMs?: number): void;
}
export interface BotResult { phase: string; result: { win: boolean; stars: number; score: number; headline?: string; stats?: { label: string; value: string }[] } | null; time: number; peek: any; error: string | null }
/**
 * Calls the bot about every 8 ms until the level ends or the time is up. The bot is sent to the page as text: it must not use anything from outside itself
 * except 'arg'. Everything it does goes through the MIDI input, as on the real controller.
 */
export async function playBot<T = null>(page: Page, bot: (io: Io, arg: T) => void, seconds = 120, arg: T = null as T): Promise<BotResult> {
  return page.evaluate(({ source, seconds: limit, arg: a }) => new Promise<any>((resolve) => {
    const w = window as any, host = w.__starjam.arcade, send = (d: number[]) => w.__fakeMidi.send(d), fn = (0, eval)('(' + source + ')');
    const nums: any = { K1: 28, K2: 9, F1: 20, F2: 21, A: 26, B: 27 }, sent: any = {}, mem = {}, begin = performance.now();
    let last = begin;
    const done = () => { clearInterval(id); let peek = null; try { peek = JSON.parse(JSON.stringify(host.game?.peek() ?? null)); } catch { /* reported as null */ } resolve({ phase: host.phase, result: host.last ?? null, time: host.time, peek, error: null }); };
    const id = setInterval(() => {
      const now = performance.now();
      if (host.phase === 'done' || host.phase === 'error' || now - begin > limit * 1000) { done(); return; }
      if (host.phase !== 'running') return;
      try {
        fn({ s: host.game.peek(), time: host.time, beat: host.music.beat, dt: (now - last) / 1000, mem,
          hit: (pad: number, v = 100, hold = 40) => { send([0x99, 36 + pad, v]); setTimeout(() => send([0x89, 36 + pad, 0]), hold); },
          axis: (k: string, v: number) => { const n = Math.round(Math.min(1, Math.max(0, v)) * 127); if (sent[k] !== n) { sent[k] = n; send([0xb0, nums[k], n]); } },
          button: (k: string, hold = 60) => { send([0xb0, nums[k], 127]); setTimeout(() => send([0xb0, nums[k], 0]), hold); } }, a);
      } catch (e) { clearInterval(id); resolve({ phase: host.phase, result: null, time: host.time, peek: null, error: String(e) }); }
      last = now;
    }, 8);
  }), { source: bot.toString(), seconds, arg });
}
export const peek = (page: Page) => page.evaluate(() => JSON.parse(JSON.stringify((window as any).__starjam.arcade.game?.peek() ?? null)));
