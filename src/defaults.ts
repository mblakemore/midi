import { DRUM_PIECES, KITS } from './sounds/catalog';
import {
  PAD_COUNT, SCHEMA_VERSION, type ButtonControlId, type ControlId, type ControlTarget, type DeviceProfile, type PadAction,
  type PadConfig, type Pattern, type Project, type Settings, type Track,
} from './types';

export const uid = (prefix = 'id'): string => prefix + '_' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);

export const BANK_COLORS = ['#ff3355', '#22e06b', '#3b82ff'] as const;
export const DEFAULT_PALETTE = ['#ff4d6d', '#ff9f1c', '#ffe14d', '#3ddc97', '#22d3ee', '#4d8dff', '#9b5cff', '#ff5cc8'];

/** Factory Starrypad mapping. Sources are listed in docs/PLAN.md section 1. */
export const STARRYPAD_PROFILE: DeviceProfile = {
  id: 'starrypad', name: 'Donner Starrypad', match: ['starrypad', 'starry pad'], builtin: true,
  pads: Array.from({ length: PAD_COUNT }, (_, i) => ({ kind: 'note' as const, num: 36 + i })),
  cc: {
    'K1:0': 28, 'K2:0': 9, 'K1:1': 12, 'K2:1': 13, 'K1:2': 14, 'K2:2': 15,
    'F1:0': 20, 'F2:0': 21, 'F1:1': 22, 'F2:1': 23, 'F1:2': 24, 'F2:2': 25,
    A: 26, B: 27, PLAY: 60, REC: 62,
  },
  buttonMode: { A: 'momentary', B: 'momentary', PLAY: 'momentary', REC: 'toggle' },
};

export const makePad = (action: PadAction = { type: 'none' }, color = '#4b4b6b', extra: Partial<PadConfig> = {}): PadConfig => ({
  action, color, mode: 'oneshot', repeatRate: '1/16', volume: 1, pan: 0, pitch: 0, reverse: false, chokeGroup: 0,
  fixedVelocity: false, reverb: 0, delay: 0, ...extra,
});

export const defaultControls = (): Record<ControlId, ControlTarget> => {
  const p = (param: Extract<ControlTarget, { type: 'param' }>['param']): ControlTarget => ({ type: 'param', param });
  const c = (command: Extract<ControlTarget, { type: 'command' }>['command']): ControlTarget => ({ type: 'command', command });
  return {
    'K1:0': p('master.filter'), 'K2:0': p('master.delay'), 'F1:0': p('master.volume'), 'F2:0': p('pads.volume'),
    'K1:1': p('track.pan'), 'K2:1': p('track.reverb'), 'F1:1': p('track.volume'), 'F2:1': p('backing.volume'),
    'K1:2': p('synth.cutoff'), 'K2:2': p('synth.resonance'), 'F1:2': p('master.reverb'), 'F2:2': p('bpm'),
    A: c('tap'), B: c('catch'), PLAY: c('play'), REC: c('record'),
  };
};

export const makeTrack = (t: Partial<Track> & Pick<Track, 'name' | 'instrumentId' | 'kind'>): Track => ({
  id: uid('trk'), color: '#9b5cff', emoji: '🎵', volume: 0.8, pan: 0, mute: false, solo: false, reverb: 0.1, delay: 0, ...t,
});
export const makePattern = (name = 'Pattern 1', bars = 1, color = '#9b5cff'): Pattern => ({ id: uid('pat'), name, bars, color, notes: {} });

const SFX_BANK = [
  'fx:boing', 'fx:airhorn', 'fx:fart', 'fx:laser', 'fx:slide-up', 'fx:slide-down', 'fx:quack', 'fx:rimshot-joke',
  'fx:bike-bell', 'fx:train-whistle', 'fx:record-scratch', 'fx:magic-wand', 'fx:sad-trombone', 'fx:ta-da', 'fx:explosion', 'fx:crowd-cheer',
];

export function defaultPads(): PadConfig[] {
  const kit = KITS[0].id;
  const pads: PadConfig[] = DRUM_PIECES.map((piece, i) =>
    makePad({ type: 'sound', instrumentId: kit, note: piece.note }, DEFAULT_PALETTE[Math.floor(i / 2) % 8], { label: piece.name, emoji: piece.emoji, chokeGroup: piece.choke ?? 0 }));
  SFX_BANK.forEach((id, i) => pads.push(makePad({ type: 'sound', instrumentId: id, note: 60 }, DEFAULT_PALETTE[(i * 3) % 8])));
  const pent = [0, 3, 5, 7, 10];
  for (let i = 0; i < 16; i++) {
    const note = 48 + 12 * Math.floor(i / 5) + pent[i % 5];
    pads.push(makePad({ type: 'note', instrumentId: 'synth:super-saw', note }, DEFAULT_PALETTE[i % 5], { mode: 'gate' }));
  }
  return pads;
}

export function createProject(name = 'My First Jam'): Project {
  const now = Date.now();
  const drums = makeTrack({ id: 'trk_drums', name: 'Drums', kind: 'drum', instrumentId: KITS[0].id, emoji: '🥁', color: '#ff4d6d' });
  const bass = makeTrack({ id: 'trk_bass', name: 'Bass', kind: 'melodic', instrumentId: 'synth:sub-bass', emoji: '🎸', color: '#ff9f1c' });
  const keys = makeTrack({ id: 'trk_keys', name: 'Chords', kind: 'melodic', instrumentId: 'synth:electric-piano', emoji: '🎹', color: '#3ddc97', reverb: 0.25 });
  const lead = makeTrack({ id: 'trk_lead', name: 'Lead', kind: 'melodic', instrumentId: 'synth:super-saw', emoji: '✨', color: '#4d8dff', reverb: 0.2, delay: 0.2 });
  const pads = makeTrack({ id: 'trk_pads', name: 'Pad Jam', kind: 'pads', instrumentId: KITS[0].id, emoji: '🎛️', color: '#9b5cff' });
  const pattern = makePattern('Pattern 1', 1);
  return {
    schemaVersion: SCHEMA_VERSION, id: uid('prj'), name, emoji: '🌟', createdAt: now, updatedAt: now,
    bpm: 110, swing: 0, key: 0, scale: 'minorPentatonic',
    tracks: [drums, bass, keys, lead, pads], patterns: [pattern], song: [{ id: uid('slot'), patternId: pattern.id, repeats: 1 }],
    pads: defaultPads(), controls: defaultControls(),
    master: { volume: 0.85, filter: 0.5, reverb: 0.5, delay: 0.4, drive: 0, crush: 0, reverbSize: 0.5, delayTime: '1/8', delayFeedback: 0.35 },
    padsVolume: 0.9, backing: { id: null, volume: 0.7, mutedParts: [] }, samples: [],
  };
}

export const DEFAULT_SETTINGS: Settings = {
  themeId: 'cosmic', customThemes: [], visual: 'nebula', visualIntensity: 0.7, reducedMotion: 'auto', velocityCurve: 'linear',
  deviceProfileId: 'auto', customProfiles: [], softTakeover: true, ledEcho: false, midiChannel: 'all', noteOffset: 0,
  metronome: false, metronomeVolume: 0.5, countIn: 1, quantize: '1/16', overdub: true, followController: true, scaleLock: true,
  favorites: [], recentSounds: [], tourDone: false, masterCeiling: 0.95,
};

export const BUTTON_IDS: ButtonControlId[] = ['A', 'B', 'PLAY', 'REC'];
