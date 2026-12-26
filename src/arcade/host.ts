/** Runs one game: time, input, pause, sound, results. Games see only the GameHost interface. */
import { create } from 'zustand';
import { engine } from '../audio/engine';
import { bus, toast, type InputSource } from '../bus';
import { makePad } from '../defaults';
import { useLive } from '../input/live';
import { setPadOverride } from '../input/perform';
import { useLearn } from '../learn/progress';
import { makeRng, type Rng } from '../music/rng';
import { transport } from '../seq/transport';
import { useStore } from '../store';
import type { NoteEvent } from '../types';
import { readPalette } from '../ui/learn/highway';
import { createPort } from '../ui/learn/clock';
import { reducedMotion } from '../ui/common/motion';
import { ArcadeAudio } from './audio';
import { MusicPlayer } from './music';
import { useArcade, type Recorded } from './progress';
import type { Axis, AxisSpec, Difficulty, Game, GameButton, GameHost, GameMeta, Hud, PadLook, Palette, Result } from './types';

export type Phase = 'loading' | 'running' | 'paused' | 'countdown' | 'done' | 'error';
export interface Jam { name: string; bpm: number; bars: number; notes: NoteEvent[] }
/** What the React side shows. Changes a few times a second at most. */
export interface StageState {
  phase: Phase; count: number; why: string | null; error: string | null;
  looks: Record<number, PadLook>; axes: AxisSpec[]; buttons: Partial<Record<GameButton, string | null>>;
  hud: Hud; prompt: { text: string; pads: number[]; axes: Axis[]; button?: GameButton } | null;
  caption: string | null; banner: { title: string; sub?: string; id: number } | null;
  result: Result | null; recorded: Recorded | null; jam: Jam | null;
}
const EMPTY: StageState = { phase: 'loading', count: 0, why: null, error: null, looks: {}, axes: [], buttons: {}, hud: {}, prompt: null, caption: null, banner: null, result: null, recorded: null, jam: null };
export const useStage = create<StageState>()(() => ({ ...EMPTY }));
const ui = (p: Partial<StageState>) => useStage.setState(p);

export interface RunOptions { level: string; difficulty: Difficulty; seed: number; day?: string | null }
export interface HostActions { restart(): void; leave(): void; next(): void }
const AXES: Axis[] = ['K1', 'K2', 'F1', 'F2'];
const KEYS: Record<string, [Axis, number]> = { ArrowLeft: ['K1', -1], ArrowRight: ['K1', 1], ArrowDown: ['K2', -1], ArrowUp: ['K2', 1], Comma: ['F1', -1], Period: ['F1', 1], BracketLeft: ['F2', -1], BracketRight: ['F2', 1] };
const BUTTON_KEYS: Record<string, GameButton> = { KeyG: 'A', KeyH: 'B' };
export const KEY_HINT: Record<Axis | GameButton, string> = { K1: '← →', K2: '↓ ↑', F1: ', .', F2: '[ ]', A: 'G', B: 'H' };
/** Card actions on the bottom row of pads. */
export const PAUSE_PADS: Record<number, PadLook> = { 0: { label: 'Carry on', emoji: '▶️', color: '#3ddc97' }, 1: { label: 'Restart', emoji: '↺', color: '#ffd23f' }, 3: { label: 'Leave', emoji: '🚪', color: '#ff5c79' } };
export const donePads = (canNext: boolean): Record<number, PadLook> => ({ 0: canNext ? { label: 'Next', emoji: '▶️', color: '#3ddc97' } : { label: 'Again', emoji: '↺', color: '#3ddc97' }, 1: { label: 'Again', emoji: '↺', color: '#ffd23f' }, 3: { label: 'Arcade', emoji: '🕹️', color: '#4d8dff' } });

let bannerId = 0;
const store = (game: string, key: string) => 'starjam.arcade.' + game + '.' + key;

export class Host implements GameHost {
  readonly level: string; readonly difficulty: Difficulty; readonly seed: number; readonly rng: Rng;
  readonly music: MusicPlayer; readonly audio: ArcadeAudio;
  size = { w: 1, h: 1, dpr: 1 };
  safe = { x: 0, y: 0, w: 1, h: 1 };
  quality: 0 | 1 | 2 = 2;
  palette: Palette;
  time = 0;
  game: Game | null = null;
  phase: Phase = 'loading';
  readonly canNext: boolean;
  /** The result of this run once it is over. */
  last: Result | null = null;

  private looks: Record<number, PadLook> = {};
  private looksKey = '';
  private axes = new Map<Axis, { at: number; target: number }>(AXES.map((a) => [a, { at: 0.5, target: 0.5 }]));
  private touched = new Set<Axis>();
  private keys = new Set<string>();
  private timers = new Set<{ at: number; every: number; fn: () => void }>();
  private clearCaption: (() => void) | null = null;
  private clearBanner: (() => void) | null = null;
  private offs: (() => void)[] = [];
  private raf = 0;
  private lastFrame = 0;
  private countdown = 0;
  private slow = 0;
  private fast = 0;
  private doneAt = 0;
  private hudKey = '';
  private lock: { release(): Promise<void> } | null = null;
  private gone = false;

  constructor(readonly meta: GameMeta, private o: RunOptions, readonly stage: HTMLElement, private act: HostActions) {
    this.level = o.level; this.difficulty = o.difficulty; this.seed = o.seed; this.rng = makeRng(o.seed, meta.id + o.level);
    const at = meta.levels.findIndex((l) => l.id === o.level);
    this.canNext = !o.day && at >= 0 && at < meta.levels.length - 1;
    const p = readPalette(), css = getComputedStyle(document.documentElement);
    this.palette = { ...p, accent: css.getPropertyValue('--accent').trim(), accent2: css.getPropertyValue('--accent-2').trim() };
    const port = createPort();
    this.music = new MusicPlayer({
      now: port.now, latency: () => port.latency() + useLearn.getState().prefs.calibration, trigger: port.trigger, click: port.click,
      cancel: () => { engine.cancelScheduled('backing'); engine.stopAll('backing'); },
    });
    this.audio = new ArcadeAudio((s, fn) => this.after(s, fn));
    if ((navigator.hardwareConcurrency ?? 8) <= 4) this.quality = 1;
    ui({ ...EMPTY });
  }
  get calm(): boolean { return reducedMotion(); }

  async start(): Promise<void> {
    transport.stop();
    engine.setGameMix({ bpm: 120, filter: 0.5 });
    useLive.setState({ captured: true });
    setPadOverride({});
    this.listen();
    this.measure();
    void this.stayAwake();
    try {
      const { default: createGame } = await this.meta.load();
      if (this.gone) return;
      const game = await createGame(this);
      if (this.gone) { game.destroy?.(); return; }
      this.game = game;
      this.setPhase('running');
      if (document.hidden) this.pause('The window was hidden');
    } catch (e) { this.fail(e); }
  }
  destroy(): void {
    this.gone = true;
    cancelAnimationFrame(this.raf);
    this.offs.forEach((f) => f()); this.offs = [];
    this.music.stop(); this.audio.end();
    try { this.game?.destroy?.(); } catch (e) { console.error(e); }
    this.game = null;
    this.stage.replaceChildren();
    engine.stopAll(); engine.setGameMix(null);
    setPadOverride(null);
    useLive.setState({ captured: false });
    void this.lock?.release().catch(() => {});
  }
  private fail(e: unknown): void {
    console.error(e);
    this.music.stop(); this.audio.sleep(true);
    ui({ error: e instanceof Error ? e.message : String(e) });
    this.setPhase('error');
  }
  private setPhase(phase: Phase): void {
    this.phase = phase;
    ui({ phase });
    this.applyPads();
  }
  private async stayAwake(): Promise<void> {
    try { const l = await (navigator as Navigator & { wakeLock?: { request(t: 'screen'): Promise<{ release(): Promise<void> }> } }).wakeLock?.request('screen'); if (this.gone) void l?.release(); else this.lock = l ?? null; } catch { /* not allowed: the screen may dim */ }
  }

  /* ---------- clockwork ---------- */
  private listen(): void {
    const pump = setInterval(() => this.music.pump(), 25);
    const onKey = (e: KeyboardEvent) => this.key(e, true), offKey = (e: KeyboardEvent) => this.key(e, false);
    const blur = () => { this.keys.clear(); };
    const hide = () => { if (document.hidden) this.pause('The window was hidden'); else void this.stayAwake(); };
    addEventListener('keydown', onKey); addEventListener('keyup', offKey); addEventListener('blur', blur);
    document.addEventListener('visibilitychange', hide);
    const ro = new ResizeObserver(() => this.measure()); ro.observe(this.stage);
    this.offs.push(
      () => { clearInterval(pump); removeEventListener('keydown', onKey); removeEventListener('keyup', offKey); removeEventListener('blur', blur); document.removeEventListener('visibilitychange', hide); ro.disconnect(); },
      bus.on('pad:down', (e) => { if (e.source !== 'repeat' && e.source !== 'learn') this.padDown(e.pad % 16, e.velocity, e.time, e.source); }),
      bus.on('pad:up', (e) => { if (this.phase === 'running') this.call(() => this.game?.padUp?.(e.pad % 16)); }),
      bus.on('control', (e) => {
        if (e.id.includes(':')) this.moveAxis(e.id.slice(0, 2) as Axis, e.value);
        else if (e.id === 'A' || e.id === 'B') this.press(e.id, e.value > 0);
        else if (e.value > 0) { if (e.id === 'PLAY') this.togglePause(); else this.recordButton(); }
      }),
      // Play in the top bar and similar must not start the project under a game.
      bus.on('transport:start', () => queueMicrotask(() => transport.stop())),
      useStore.subscribe((s, prev) => {
        if (s.dialog && !prev.dialog) this.pause();
        if (prev.midi.deviceName && !s.midi.deviceName) this.pause('The controller was unplugged');
      }),
    );
    const loop = (now: number) => { this.raf = requestAnimationFrame(loop); this.frame(now); };
    this.raf = requestAnimationFrame(loop);
  }
  private frame(now: number): void {
    const real = Math.max(0, (now - this.lastFrame) / 1000), dt = Math.min(0.05, real);
    this.lastFrame = now;
    if (this.phase === 'countdown') {
      this.countdown -= Math.min(real, 0.2);
      const n = Math.ceil(this.countdown / 0.55);
      if (n !== useStage.getState().count && n > 0) { ui({ count: n }); engine.click(engine.now(), false); }
      if (this.countdown <= 0) { this.audio.sleep(false); this.music.resume(); this.setPhase('running'); }
    }
    const going = this.phase === 'running' || this.phase === 'done';
    if (!this.game || this.phase === 'error') return;
    if (going) {
      this.time += dt;
      this.call(() => {
        for (const t of [...this.timers]) if (this.time >= t.at && this.timers.has(t)) { if (t.every) t.at += t.every; else this.timers.delete(t); t.fn(); }
        this.music.tick();
      });
      for (const k of this.keys) { const m = KEYS[k]; if (m) { const a = this.axes.get(m[0])!; this.moveAxis(m[0], Math.min(1, Math.max(0, a.target + m[1] * dt * 0.8))); } }
      for (const a of this.axes.values()) a.at += (a.target - a.at) * (1 - Math.exp(-dt * 16));
      this.watchSpeed(real);
    }
    this.call(() => this.game?.frame(going ? dt : 0));
  }
  private call(fn: () => void): void { if (this.phase === 'error') return; try { fn(); } catch (e) { this.fail(e); } }
  private watchSpeed(real: number): void {
    if (real > 0.25) return; // a hiccup, not a slow machine
    if (real > 0.027) { this.slow += real; this.fast = 0; } else { this.slow = Math.max(0, this.slow - real * 0.5); this.fast += real; }
    if (this.slow > 2.5 && this.quality > 0) { this.quality = (this.quality - 1) as 0 | 1; this.slow = 0; this.measure(); this.call(() => this.game?.quality?.(this.quality)); }
  }
  /** Called when the stage or the legend changes size. */
  measure(): void {
    const r = this.stage.getBoundingClientRect(), legend = document.querySelector('.ar-legend')?.getBoundingClientRect(), top = 64;
    this.size = { w: Math.max(1, r.width), h: Math.max(1, r.height), dpr: Math.min([1, 1.5, 2][this.quality], window.devicePixelRatio || 1) };
    let w = r.width, h = r.height;
    if (legend) { if (legend.width > r.width * 0.7) h = Math.min(h, legend.top - r.top); else w = Math.min(w, legend.left - r.left - 8); }
    this.safe = { x: 0, y: top, w: Math.max(1, w), h: Math.max(1, h - top) };
    this.call(() => this.game?.resize?.());
  }

  /* ---------- pause, end ---------- */
  pause(why: string | null = null): void {
    if (this.phase !== 'running' && this.phase !== 'countdown') return;
    const counting = this.phase === 'countdown';
    ui({ why });
    if (!counting) { this.music.pause(); this.audio.sleep(true); }
    this.setPhase('paused');
  }
  resume(): void { if (this.phase !== 'paused') return; this.countdown = 3 * 0.55; ui({ count: 0 }); this.setPhase('countdown'); }
  togglePause(): void {
    if (this.phase === 'paused') this.resume();
    else if (this.phase === 'done') this.cardPad(0);
    else this.pause();
  }
  private recordButton(): void { if (this.phase === 'running' || this.phase === 'countdown') this.pause(); else if (this.phase === 'done' ? performance.now() - this.doneAt > 1300 : this.phase !== 'loading') this.act.restart(); }
  /** Keep the result card deaf to pads and Record until this moment (performance.now()), for example while initials are written. */
  holdCard(until: number): void { this.doneAt = until - 1300; }
  private cardPad(pad: number): void {
    const { phase } = this;
    if (phase === 'paused') { if (pad === 0) this.resume(); else if (pad === 1) this.act.restart(); else if (pad === 3) this.act.leave(); }
    // Someone finishing a drum roll must not skip the result card.
    else if ((phase === 'done' && performance.now() - this.doneAt > 1300) || phase === 'error') { if (pad === 0 && phase === 'done' && this.canNext && (useStage.getState().result?.stars ?? 0) > 0) this.act.next(); else if (pad === 0 || pad === 1) this.act.restart(); else if (pad === 3) this.act.leave(); }
  }
  finish(r: Result): void {
    if (this.phase === 'done') return;
    const stars = r.win ? (Math.max(1, r.stars) as Result['stars']) : r.stars;
    const result = { ...r, stars }, recorded = useArcade.getState().record(this.meta, this.level, this.difficulty, result, this.o.day);
    this.doneAt = performance.now(); this.last = result;
    ui({ result, recorded, prompt: null });
    this.setPhase('done');
  }

  /* ---------- input ---------- */
  private padDown(pad: number, velocity: number, time: number, source: InputSource): void {
    if (this.phase === 'running') {
      const hit = { pad, power: Math.min(1, Math.max(0.35, velocity)), ago: Math.min(0.2, Math.max(0, (performance.now() - time) / 1000)), source };
      this.call(() => this.game?.pad?.(hit));
    } else this.cardPad(pad);
  }
  moveAxis(id: Axis, value: number): void {
    const a = this.axes.get(id)!, delta = value - a.target;
    a.target = value; this.touched.add(id);
    if (this.phase === 'running' && delta) this.call(() => this.game?.axis?.(id, value, delta));
  }
  /** Where the control stands, without smoothing. For the on-screen legend. */
  rawAxis(id: Axis): number { return this.axes.get(id)!.target; }
  press(id: GameButton, down: boolean): void { if (this.phase === 'running') this.call(() => this.game?.button?.(id, down)); }
  private key(e: KeyboardEvent, down: boolean): void {
    const el = e.target as HTMLElement | null;
    if (useStore.getState().dialog || (el?.tagName === 'INPUT' && (el as HTMLInputElement).type === 'text') || e.ctrlKey || e.metaKey || e.altKey) return;
    if (!down) { this.keys.delete(e.code); const b = BUTTON_KEYS[e.code]; if (b) this.press(b, false); return; }
    const playing = this.phase === 'running';
    if (e.key === 'Escape' || (e.key === ' ' && (playing || !el?.matches('button, a')))) { e.preventDefault(); if (!e.repeat) this.togglePause(); return; }
    if (!playing || e.repeat) { if (playing && KEYS[e.code]) e.preventDefault(); return; }
    if (KEYS[e.code]) { e.preventDefault(); this.keys.add(e.code); }
    else if (BUTTON_KEYS[e.code]) this.press(BUTTON_KEYS[e.code], true);
  }

  /* ---------- for games ---------- */
  after(seconds: number, fn: () => void): () => void { const t = { at: this.time + Math.max(0, seconds), every: 0, fn }; this.timers.add(t); return () => { this.timers.delete(t); }; }
  every(seconds: number, fn: () => void): () => void { const s = Math.max(0.01, seconds), t = { at: this.time + s, every: s, fn }; this.timers.add(t); return () => { this.timers.delete(t); }; }
  setPads(looks: Record<number, PadLook>): void {
    const key = JSON.stringify(looks);
    if (key === this.looksKey) return;
    this.looksKey = key; this.looks = looks;
    if (this.phase === 'running' || this.phase === 'loading' || this.phase === 'countdown') this.applyPads();
  }
  private applyPads(): void {
    const { phase } = this;
    const looks = phase === 'paused' ? PAUSE_PADS : phase === 'done' ? donePads(this.canNext && (useStage.getState().result?.stars ?? 0) > 0) : phase === 'error' ? { 1: PAUSE_PADS[1], 3: PAUSE_PADS[3] } : this.looks;
    const override = Object.fromEntries(Object.entries(looks).map(([i, l]) => [i, makePad(l.sound && !l.off ? l.sound : { type: 'none' }, l.color, { label: l.label ?? ' ', emoji: l.emoji ?? ' ', volume: l.volume ?? 0.9, mode: l.hold ? 'gate' : 'oneshot' })]));
    // Not setPadOverride: that lets go of held pads, and games change the map while pads are down.
    useLive.setState({ override });
    ui({ looks });
  }
  setAxes(axes: AxisSpec[]): void {
    for (const a of axes) if (!this.touched.has(a.id) && a.initial !== undefined) { const v = this.axes.get(a.id)!; v.at = v.target = a.initial; }
    ui({ axes });
  }
  axis(id: Axis): number { return this.axes.get(id)!.at; }
  setButtons(buttons: Partial<Record<GameButton, string | null>>): void { ui({ buttons }); }
  hud(h: Hud): void {
    const next = { ...useStage.getState().hud, ...h }, key = JSON.stringify(next);
    if (key !== this.hudKey) { this.hudKey = key; ui({ hud: next }); }
  }
  prompt(text: string | null, o: { pads?: number[]; axes?: Axis[]; button?: GameButton } = {}): void { ui({ prompt: text === null ? null : { text, pads: o.pads ?? [], axes: o.axes ?? [], button: o.button } }); }
  caption(text: string): void { this.clearCaption?.(); ui({ caption: text }); this.clearCaption = this.after(2.4, () => ui({ caption: null })); }
  banner(title: string, sub?: string, seconds = 2.2): void { this.clearBanner?.(); ui({ banner: { title, sub, id: ++bannerId } }); this.clearBanner = this.after(seconds, () => ui({ banner: null })); }
  achieve(id: string): void {
    const a = this.meta.achievements.find((x) => x.id === id);
    if (a && useArcade.getState().achieve(this.meta.id, id)) toast(a.emoji + ' Achievement: ' + a.name, 'fun');
  }
  offerJam(jam: Jam): void { ui({ jam }); }
  save(key: string, value: unknown): void { try { const s = JSON.stringify(value); if (s.length <= 200_000) localStorage.setItem(store(this.meta.id, key), s); } catch { /* storage full or blocked */ } }
  load<T>(key: string): T | null { try { return JSON.parse(localStorage.getItem(store(this.meta.id, key)) ?? 'null') as T | null; } catch { return null; } }
}
