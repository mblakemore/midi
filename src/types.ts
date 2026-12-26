/** Shared contracts. Change only by adding optional fields; every workstream depends on this file. */

/** Ticks per quarter note. A sixteenth is 24 ticks, a 4/4 bar is 384. */
export const PPQ = 96;
export const TICKS_PER_STEP = PPQ / 4;
export const TICKS_PER_BAR = PPQ * 4;
export const SCHEMA_VERSION = 1;
export const PADS_PER_BANK = 16;
export const PAD_COUNT = 48;

export type BankIndex = 0 | 1 | 2;

/* ---------- instruments ---------- */
export type InstrumentKind = 'melodic' | 'drumkit' | 'oneshot' | 'sample';

/** Pure metadata, always available (see sounds/catalog.ts). */
export interface InstrumentMeta {
  id: string; // 'synth:…', 'kit:…', 'fx:…' (one-shot), 'sample:…' (user recording)
  name: string;
  kind: InstrumentKind;
  category: string;
  tags: string[];
  emoji: string;
  color: string;
}

export interface Voice {
  /** Begin the natural release at context time t. */
  release(t: number): void;
  /** Hard stop with a short fade. */
  stop(t: number): void;
  /** Context time after which the voice is silent, once known. */
  endTime?: number;
}

/** Builds nodes in any BaseAudioContext so live playback and offline export share code. */
export interface MelodicSynth {
  play(ctx: BaseAudioContext, out: AudioNode, o: { note: number; velocity: number; time: number }): Voice;
}
export interface OneShotSynth {
  /** Seconds, including tail. */
  duration: number;
  render(ctx: BaseAudioContext, out: AudioNode, t: number): void;
}
/** Drum kit pieces sit on notes 36..51, in DRUM_PIECES order. */
export interface DrumPieceSynth extends OneShotSynth { name: string; choke?: number }

/* ---------- pads ---------- */
export type ChordQuality =
  | 'maj' | 'min' | 'dim' | 'aug' | 'sus2' | 'sus4' | '7' | 'maj7' | 'min7' | 'm7b5' | 'dim7' | 'add9' | 'maj9' | 'min9' | '6' | 'min6' | '5';
export type FxId = 'stutter' | 'tapestop' | 'filterdown' | 'filterup' | 'echoout' | 'reverbwash' | 'crush' | 'gate' | 'wobble';

export type PadAction =
  | { type: 'none' }
  /** A one-shot, user sample, or one piece of a kit (note 36..51). note 60 = natural pitch for one-shots. */
  | { type: 'sound'; instrumentId: string; note?: number }
  | { type: 'note'; instrumentId: string; note: number }
  | { type: 'chord'; instrumentId: string; root: number; quality: ChordQuality; inversion?: number; strumMs?: number }
  | { type: 'pattern'; patternId: string }
  | { type: 'fx'; fx: FxId }
  | { type: 'command'; command: CommandId };

export type RepeatRate = '1/4' | '1/8' | '1/8T' | '1/16' | '1/16T' | '1/32';
export type PadMode = 'oneshot' | 'gate' | 'toggle' | 'repeat';

export interface PadConfig {
  action: PadAction;
  label?: string; // falls back to a label derived from the action
  emoji?: string;
  color: string; // css hex
  mode: PadMode;
  repeatRate: RepeatRate;
  volume: number; // 0..1.5
  pan: number; // -1..1
  pitch: number; // semitones
  reverse: boolean;
  chokeGroup: number; // 0 = none
  fixedVelocity: boolean;
  reverb: number; // extra send 0..1
  delay: number;
}

/* ---------- controls ---------- */
export type ControlBase = 'K1' | 'K2' | 'F1' | 'F2';
export type ContinuousControlId = `${ControlBase}:${BankIndex}`;
export type ButtonControlId = 'A' | 'B' | 'PLAY' | 'REC';
export type ControlId = ContinuousControlId | ButtonControlId;

export type ParamId =
  | 'master.volume' | 'master.filter' | 'master.reverb' | 'master.delay' | 'master.drive' | 'master.crush'
  | 'track.volume' | 'track.pan' | 'track.reverb' | 'track.delay'
  | 'pads.volume' | 'backing.volume' | 'metronome.volume' | 'synth.cutoff' | 'synth.resonance'
  | 'bpm' | 'swing';

export type ControlTarget =
  | { type: 'none' }
  /** trackId omitted = the selected track */
  | { type: 'param'; param: ParamId; trackId?: string }
  | { type: 'command'; command: CommandId };

export type CommandId =
  | 'play' | 'stop' | 'record' | 'tap' | 'metronome' | 'undo' | 'redo' | 'panic' | 'catch'
  | 'nextPattern' | 'prevPattern' | 'nextTrack' | 'prevTrack' | 'muteTrack' | 'soloTrack'
  | 'bankA' | 'bankB' | 'bankC' | 'nextBank' | 'octaveUp' | 'octaveDown' | 'fullLevel' | 'noteRepeat'
  | 'surprise' | 'nextTheme' | 'nextVisual' | 'cheatSheet' | 'captureStart' | 'restartLesson';

/* ---------- song data ---------- */
export interface NoteEvent {
  id: string;
  t: number; // tick from pattern start
  d: number; // ticks
  n: number; // midi note
  v: number; // 0..1
  p?: number; // probability 0..1, default 1
  i?: string; // instrument override (pad recordings of mixed sounds)
  x?: { pitch?: number; reverse?: boolean; gain?: number; pan?: number; reverb?: number; delay?: number; choke?: number };
}

export interface Track {
  id: string;
  name: string;
  color: string;
  emoji: string;
  instrumentId: string;
  /** 'pads' is the catch-all lane live pad recording writes to when sounds are mixed. */
  kind: 'drum' | 'melodic' | 'pads';
  volume: number; // 0..1.25
  pan: number;
  mute: boolean;
  solo: boolean;
  reverb: number;
  delay: number;
}

export interface Pattern {
  id: string;
  name: string;
  color: string;
  bars: number; // 1..8
  notes: Record<string, NoteEvent[]>; // by track id
}
export interface SongSlot { id: string; patternId: string; repeats: number }

export type ScaleId =
  | 'major' | 'minor' | 'majorPentatonic' | 'minorPentatonic' | 'blues' | 'dorian' | 'mixolydian' | 'phrygian'
  | 'lydian' | 'harmonicMinor' | 'hungarian' | 'hirajoshi' | 'chromatic';

export interface MasterSettings {
  volume: number; // 0..1.25
  filter: number; // 0..1, 0.5 = off, below = low-pass, above = high-pass
  reverb: number; // return level 0..1
  delay: number;
  drive: number;
  crush: number;
  reverbSize: number; // 0..1
  delayTime: RepeatRate;
  delayFeedback: number;
}

export interface SampleMeta { id: string; name: string; emoji: string; color: string; duration: number; createdAt: number }

export interface Project {
  schemaVersion: number;
  id: string;
  name: string;
  emoji: string;
  createdAt: number;
  updatedAt: number;
  bpm: number;
  swing: number; // 0..1 (0.66 is roughly triplet)
  key: number; // 0..11, C = 0
  scale: ScaleId;
  tracks: Track[];
  patterns: Pattern[];
  song: SongSlot[];
  pads: PadConfig[]; // length 48
  controls: Record<ControlId, ControlTarget>;
  master: MasterSettings;
  padsVolume: number;
  backing: { id: string | null; volume: number; mutedParts: string[] };
  samples: SampleMeta[];
  notesText?: string;
}

/* ---------- theme ---------- */
export interface Theme {
  id: string;
  name: string;
  dark: boolean;
  /** Written to :root as --name. See ui/common/base.css for the complete list. */
  vars: Record<string, string>;
  /** Used for auto-colouring pads. */
  padPalette: string[];
  /** Visualiser colours, 3 to 5 hex values. */
  viz: string[];
}

/* ---------- device ---------- */
export interface DeviceProfile {
  id: string;
  name: string;
  /** Case-insensitive substrings of the MIDI port name. */
  match: string[];
  /** index = pad 0..47 (0 = pad 1, bottom-left, bank A). A pad is a note, or a CC when learned that way. */
  pads: ({ kind: 'note' | 'cc'; num: number } | null)[];
  cc: Partial<Record<ControlId, number>>;
  buttonMode: Record<ButtonControlId, 'momentary' | 'toggle'>;
  builtin?: boolean;
}

/* ---------- settings (per browser, not per project) ---------- */
export type VisualId = 'nebula' | 'starfield' | 'ribbons' | 'bars' | 'tunnel' | 'fireworks' | 'off';
export interface Settings {
  themeId: string;
  customThemes: Theme[];
  visual: VisualId;
  visualIntensity: number; // 0..1
  reducedMotion: 'auto' | 'on' | 'off';
  velocityCurve: 'soft' | 'linear' | 'hard' | 'fixed';
  deviceProfileId: string;
  customProfiles: DeviceProfile[];
  softTakeover: boolean;
  ledEcho: boolean;
  midiChannel: 'all' | number;
  noteOffset: number; // corrects hardware octave/transpose shift, semitones
  metronome: boolean;
  metronomeVolume: number;
  countIn: 0 | 1 | 2;
  quantize: RepeatRate | 'off';
  overdub: boolean;
  followController: boolean;
  scaleLock: boolean;
  favorites: string[]; // instrument ids
  recentSounds: string[];
  tourDone: boolean;
  masterCeiling: number;
}

/* ---------- playback ---------- */
export interface TriggerOptions {
  instrumentId: string;
  note: number;
  velocity: number; // 0..1
  /** Context time; default now. */
  time?: number;
  /** Seconds; when given the release is scheduled automatically. */
  duration?: number;
  /** Mixer strip. Default is the pads bus. 'backing' is the backing bus, 'preview' bypasses the mixer sends. */
  trackId?: string;
  pitch?: number;
  reverse?: boolean;
  gain?: number;
  pan?: number;
  reverb?: number;
  delay?: number;
  choke?: number;
}
export interface VoiceHandle { id: number; release(time?: number): void; stop(time?: number): void }

/** A note at absolute seconds, ready for either context. */
export interface ScheduledNote extends TriggerOptions { time: number; duration: number }

export interface BackingPart { id: string; name: string; instrumentId: string; volume: number; pan?: number; notes: NoteEvent[]; reverb?: number }
export interface BackingTrack {
  id: string; name: string; genre: string; emoji: string; color: string; description: string;
  bpm: number; swing: number; key: number; scale: ScaleId; bars: number; parts: BackingPart[];
}

/* ---------- learning ---------- */
export interface LessonNote { t: number; pad: number; d?: number; hint?: string }
export interface Lesson {
  id: string; title: string; subtitle: string; emoji: string; color: string;
  course: string; level: 1 | 2 | 3 | 4 | 5; bpm: number; bars: number;
  /** Pad index 0..15 to the sound it plays during the lesson. Unlisted pads are dimmed. */
  pads: Record<number, { action: PadAction; label: string; color: string }>;
  notes: LessonNote[];
  backingParts?: BackingPart[];
  intro: string; tips: string[];
}
