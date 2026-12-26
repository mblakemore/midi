/** Continuous parameters, normalised 0..1. */
import { engine } from '../audio/engine';
import { getState } from '../store';
import type { MasterSettings, ParamId, Track } from '../types';
import { useLive } from './live';

const clamp01 = (v: number) => (Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0);
const pct = (v: number) => Math.round(v * 100) + '%';
const GAIN_MAX = 1.25;
const gain = (v: number) => Math.round(v * GAIN_MAX * 100) + '%';
const BPM_MIN = 60, BPM_SPAN = 127; // one controller step is one BPM

const filter = (v: number) => {
  if (Math.abs(v - 0.5) < 0.02) return 'Off';
  return v < 0.5 ? 'Low ' + Math.round((0.5 - v) * 200) : 'High ' + Math.round((v - 0.5) * 200);
};
const pan = (v: number) => {
  const p = Math.round((v - 0.5) * 200);
  return Math.abs(p) < 2 ? 'Centre' : p < 0 ? 'L' + -p : 'R' + p;
};

type Info = { name: string; short: string; emoji: string; neutral: number; format: (v: number) => string };
const info = (name: string, short: string, emoji: string, neutral: number, format: (v: number) => string = pct): Info => ({ name, short, emoji, neutral, format });

export const PARAMS: Record<ParamId, Info> = {
  'master.volume': info('Master volume', 'Volume', '🔊', 0.85 / GAIN_MAX, gain),
  'master.filter': info('DJ filter', 'Filter', '🎚️', 0.5, filter),
  'master.reverb': info('Reverb amount', 'Reverb', '🌌', 0.5),
  'master.delay': info('Echo amount', 'Echo', '🏔️', 0.4),
  'master.drive': info('Drive', 'Drive', '🔥', 0),
  'master.crush': info('Bit crush', 'Crush', '👾', 0),
  'track.volume': info('Track volume', 'Trk Vol', '📶', 0.8 / GAIN_MAX, gain),
  'track.pan': info('Track pan', 'Trk Pan', '↔️', 0.5, pan),
  'track.reverb': info('Track reverb', 'Trk Verb', '🌠', 0),
  'track.delay': info('Track echo', 'Trk Echo', '📣', 0),
  'pads.volume': info('Pads volume', 'Pads', '🎛️', 0.9 / GAIN_MAX, gain),
  'backing.volume': info('Backing volume', 'Backing', '🎧', 0.7 / GAIN_MAX, gain),
  'metronome.volume': info('Metronome volume', 'Click', '⏲️', 0.5),
  'synth.cutoff': info('Synth brightness', 'Bright', '☀️', 1),
  'synth.resonance': info('Synth squelch', 'Squelch', '🧪', 0),
  bpm: info('Tempo', 'Tempo', '💓', (110 - BPM_MIN) / BPM_SPAN, (v) => Math.round(BPM_MIN + v * BPM_SPAN) + ' BPM'),
  swing: info('Swing', 'Swing', '🎷', 0),
};
export const PARAM_IDS = Object.keys(PARAMS) as ParamId[];

const findTrack = (id?: string): Track | undefined => {
  const s = getState();
  return s.project.tracks.find((t) => t.id === (id ?? s.trackId));
};

export function getParam(id: ParamId, trackId?: string): number {
  const { project: p, settings } = getState();
  switch (id) {
    case 'master.volume': return clamp01(p.master.volume / GAIN_MAX);
    case 'pads.volume': return clamp01(p.padsVolume / GAIN_MAX);
    case 'backing.volume': return clamp01(p.backing.volume / GAIN_MAX);
    case 'metronome.volume': return clamp01(settings.metronomeVolume);
    case 'synth.cutoff': return useLive.getState().cutoff;
    case 'synth.resonance': return useLive.getState().resonance;
    case 'bpm': return clamp01((p.bpm - BPM_MIN) / BPM_SPAN);
    case 'swing': return clamp01(p.swing);
    case 'track.volume': return clamp01((findTrack(trackId)?.volume ?? 0) / GAIN_MAX);
    case 'track.pan': return clamp01(((findTrack(trackId)?.pan ?? 0) + 1) / 2);
    case 'track.reverb': return clamp01(findTrack(trackId)?.reverb ?? 0);
    case 'track.delay': return clamp01(findTrack(trackId)?.delay ?? 0);
    default: return clamp01(p.master[id.slice(7) as 'filter' | 'reverb' | 'delay' | 'drive' | 'crush']);
  }
}

/** Writes through to the store (merged undo) or engine. */
export function setParam(id: ParamId, value: number, trackId?: string): void {
  const v = clamp01(value);
  const s = getState();
  const key = 'param:' + id + ':' + (trackId ?? s.trackId);
  const track = (patch: Partial<Track>) => { const t = findTrack(trackId); if (t) s.editTrack(t.id, patch, key); };
  switch (id) {
    case 'master.volume': return s.edit((p) => { p.master.volume = v * GAIN_MAX; }, { key });
    case 'pads.volume': return s.edit((p) => { p.padsVolume = v * GAIN_MAX; }, { key });
    case 'backing.volume': return s.edit((p) => { p.backing.volume = v * GAIN_MAX; }, { key });
    case 'metronome.volume': return s.setSettings({ metronomeVolume: v });
    case 'synth.cutoff': useLive.setState({ cutoff: v }); return engine.setLive(id, v);
    case 'synth.resonance': useLive.setState({ resonance: v }); return engine.setLive(id, v);
    case 'bpm': return s.edit((p) => { p.bpm = Math.round(BPM_MIN + v * BPM_SPAN); }, { key });
    case 'swing': return s.edit((p) => { p.swing = v; }, { key });
    case 'track.volume': return track({ volume: v * GAIN_MAX });
    case 'track.pan': return track({ pan: Math.abs(v - 0.5) < 0.008 ? 0 : v * 2 - 1 });
    case 'track.reverb': return track({ reverb: v });
    case 'track.delay': return track({ delay: v });
    default: {
      const k = id.slice(7) as keyof Pick<MasterSettings, 'filter' | 'reverb' | 'delay' | 'drive' | 'crush'>;
      // A 7-bit knob cannot hit exactly 0.5, so give the filter a small off zone.
      return s.edit((p) => { p.master[k] = k === 'filter' && Math.abs(v - 0.5) < 0.012 ? 0.5 : v; }, { key });
    }
  }
}
