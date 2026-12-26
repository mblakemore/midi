/** Arcade contracts. Every game is written against this file; see docs/ARCADE.md. */
import type { InputSource } from '../bus';
import type { FxId, NoteEvent, PadAction } from '../types';
import type { Rng } from '../music/rng';

export type Difficulty = 'chill' | 'normal' | 'expert';
export type Axis = 'K1' | 'K2' | 'F1' | 'F2';
export type GameButton = 'A' | 'B';
export type GameKind = 'simulator' | 'puzzle' | 'game' | 'music';
export type Stars = 0 | 1 | 2 | 3;

/* ---------- the cabinet ---------- */
export interface LevelMeta { id: string; name: string; blurb: string; emoji: string; /** Always open and not needed to open the next one (free play, endless). */ extra?: boolean }
export interface AchievementMeta { id: string; name: string; how: string; emoji: string }
/** Loaded with the hub, so keep it light: no three.js, no game code. */
export interface GameMeta {
  id: string; title: string; tagline: string; kind: GameKind; emoji: string;
  /** Identity colours, hex. */
  color: string; color2: string;
  /** Typical minutes for one level. */
  minutes: number;
  needs3d?: boolean;
  /** Two or three sentences for the lobby. */
  story: string;
  skills: string[];
  /** What each control does, shortest useful wording. */
  controls: { what: 'Pads' | Axis | GameButton; does: string }[];
  levels: LevelMeta[];
  achievements: AchievementMeta[];
  /** One frame of animated cabinet art. t in seconds. Ten of these run at once. */
  poster(g: CanvasRenderingContext2D, w: number, h: number, t: number): void;
  load(): Promise<{ default: CreateGame }>;
}

/* ---------- one run ---------- */
export interface PadLook {
  label?: string; emoji?: string; color: string;
  /** Played by the host the moment the pad is hit, with the least delay possible. Leave out to make the sound yourself in pad(). */
  sound?: PadAction;
  volume?: number;
  /** gate = melodic sound lasts while held. Default oneshot. */
  hold?: boolean;
  /** Draw attention to it. */
  glow?: boolean;
  /** Shown but not usable now. */
  off?: boolean;
}
export interface PadHit {
  /** 0..15, 0 = bottom left. */
  pad: number;
  /** 0.35..1, already evened out: light touches still count. */
  power: number;
  /** Seconds since the hit happened. Pass it to host.music.error and beatAgo. */
  ago: number;
  source: InputSource;
}
export interface AxisSpec { id: Axis; label: string; /** 0..1 until the player touches it. */ initial?: number }
export interface Result {
  win: boolean; stars: Stars; score: number;
  headline?: string;
  stats?: { label: string; value: string }[];
  /** One friendly, specific suggestion. */
  tip?: string;
}

export interface Song {
  bpm: number;
  /** Length in beats. */
  beats: number;
  /** Beats per bar, default 4. */
  bar?: number;
  /** Notes use ticks, 96 per beat (PPQ). */
  parts: { id: string; instrumentId: string; volume: number; pan?: number; reverb?: number; delay?: number; notes: NoteEvent[] }[];
}
export interface MusicClock {
  readonly playing: boolean;
  /** Beats since play(), as the player hears them now. Negative during a count-in. Keeps rising through loops and queued songs. */
  readonly beat: number;
  /** Beat inside the current song, 0..song.beats. */
  readonly songBeat: number;
  readonly song: Song | null;
  readonly bpm: number;
  play(song: Song, o?: { loop?: boolean; countIn?: number; onEnd?: () => void }): void;
  /** Change song without a gap, at the next bar or when this one ends. */
  queue(song: Song, o?: { at?: 'bar' | 'end'; loop?: boolean; onEnd?: () => void }): void;
  stop(): void;
  /** 0..1.5 for one part (default 1), heard within a sixth of a second. For building and thinning the band. */
  level(partId: string, value: number): void;
  setRate(rate: number): void;
  /** The heard beat at the moment of a hit. */
  beatAgo(ago: number): number;
  /** Seconds a hit was late (+) or early (-) for a beat. */
  error(ago: number, targetBeat: number): number;
  /** Audio time at which a beat is due, for host.audio.play({ time }). */
  timeOf(beat: number): number;
  /** Called once per beat, when it is heard. Returns an unsubscribe function. */
  onBeat(fn: (beat: number) => void): () => void;
}

export interface PlayOptions { note?: number; velocity?: number; gain?: number; pan?: number; pitch?: number; reverb?: number; delay?: number; duration?: number; reverse?: boolean; /** Audio time from music.timeOf. */ time?: number }
export interface ToneOptions {
  wave?: OscillatorType | 'noise';
  freq?: number;
  /** 0..1; a steady tone is comfortable around 0.1. */
  gain?: number;
  pan?: number;
  /** Low-pass in Hz. */
  cutoff?: number;
  q?: number;
  /** Cents. A second oscillator this far away, for width. Fixed at creation. */
  detune?: number;
  /** Send, fixed at creation. */
  reverb?: number;
}
/** A continuous sound you steer: engines, tuning, sonar, wind. */
export interface Tone { set(o: Pick<ToneOptions, 'freq' | 'gain' | 'pan' | 'cutoff' | 'q'>, glide?: number): void; stop(fade?: number): void }
export interface GameAudio {
  /** Any catalogue id: 'fx:…', 'kit:…' (note 36..51) or 'synth:…' (note, duration). */
  play(id: string, o?: PlayOptions): { stop(): void };
  chord(id: string, notes: number[], o?: PlayOptions & { strum?: number }): void;
  tone(o: ToneOptions): Tone;
  /** Hold a live effect on everything for some seconds. */
  fx(id: FxId, seconds: number): void;
  /** DJ filter on everything: 0.5 off, below = muffled, above = thin. Returns to 0.5 when the game ends. */
  filter(value: number): void;
  preload(ids: string[]): Promise<void>;
}

export interface Hud { score?: number; combo?: number; lives?: number; maxLives?: number; /** 0..1 */ progress?: number; /** Short goal line. */ goal?: string; /** Text such as a clock. */ note?: string }
export interface Palette { bg: string; surface: string; line: string; text: string; dim: string; accent: string; accent2: string; good: string; warn: string; bad: string; font: string }

export interface GameHost {
  readonly meta: GameMeta;
  readonly level: string;
  readonly difficulty: Difficulty;
  readonly seed: number;
  readonly rng: Rng;
  /** Add your canvases and elements here. Fills the screen; positioned. */
  readonly stage: HTMLElement;
  readonly size: { w: number; h: number; dpr: number };
  /** Part of the stage not covered by the pad legend and HUD, css pixels. Keep the action here. */
  readonly safe: { x: number; y: number; w: number; h: number };
  /** Reduced motion: no shake, roll, zoom or speed lines. */
  readonly calm: boolean;
  /** 0 low, 1 medium, 2 high. May fall during play. */
  readonly quality: 0 | 1 | 2;
  readonly palette: Palette;
  /** Seconds of play. Stands still while paused. */
  readonly time: number;
  after(seconds: number, fn: () => void): () => void;
  every(seconds: number, fn: () => void): () => void;
  readonly music: MusicClock;
  readonly audio: GameAudio;
  /** Replaces the whole map. Pads not listed are dark and silent. Cheap to call when nothing changed. */
  setPads(looks: Record<number, PadLook>): void;
  /** Which knobs and faders matter now. Others are hidden. */
  setAxes(axes: AxisSpec[]): void;
  /** Smoothed position 0..1. Real knobs jump to their true place at the first touch. */
  axis(id: Axis): number;
  /** Labels for A and B; null hides them. */
  setButtons(labels: Partial<Record<GameButton, string | null>>): void;
  hud(h: Hud): void;
  /** Coach line. Stays until replaced or null. Pads and axes named here pulse in the legend. */
  prompt(text: string | null, o?: { pads?: number[]; axes?: Axis[]; button?: GameButton }): void;
  /** Written form of a sound that matters, for players who cannot hear it. */
  caption(text: string): void;
  /** Big title for a moment. */
  banner(title: string, sub?: string, seconds?: number): void;
  achieve(id: string): void;
  /** Offers "Take it to the studio" on the result card. Notes in ticks, each with its own instrument in i. */
  offerJam(o: { name: string; bpm: number; bars: number; notes: NoteEvent[] }): void;
  /** Small values kept for this game in this browser (best ghost, tutorial seen). JSON, up to 200 kB. */
  save(key: string, value: unknown): void;
  load<T>(key: string): T | null;
  /** Ends the run. Call once. Frames, timers and music go on behind the result card, so a celebration can play: stop your own rules yourself. */
  finish(r: Result): void;
}
export interface Game {
  /** Once per animation frame. dt is at most 0.05 s, and 0 while paused. */
  frame(dt: number): void;
  pad?(hit: PadHit): void;
  padUp?(pad: number): void;
  /** Raw axis movement; delta since the last value. */
  axis?(id: Axis, value: number, delta: number): void;
  button?(id: GameButton, down: boolean): void;
  resize?(): void;
  /** The host lowered or raised quality. */
  quality?(q: 0 | 1 | 2): void;
  destroy?(): void;
  /** Everything a bot needs to win, as plain JSON. */
  peek(): Record<string, unknown>;
}
export type CreateGame = (host: GameHost) => Game | Promise<Game>;
