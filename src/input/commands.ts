import { masterRecorder } from '../audio/export';
import { bus, toast } from '../bus';
import { surpriseMe } from '../music/generate';
import { recorder, transport } from '../seq/transport';
import { getState } from '../store';
import type { BankIndex, CommandId, VisualId } from '../types';
import { startTake, stopTake } from '../ui/projects/takes';
import { THEMES, applyTheme } from '../ui/shell/themes';
import { useLive } from './live';
import { panic, releaseHeld } from './perform';

type Info = { name: string; emoji: string; group: string; shortcut?: string };
const c = (name: string, emoji: string, group: string, shortcut?: string): Info => ({ name, emoji, group, ...(shortcut ? { shortcut } : {}) });

export const COMMANDS: Record<CommandId, Info> = {
  play: c('Play / stop', '▶️', 'Transport', 'Space'),
  stop: c('Stop', '⏹️', 'Transport'),
  record: c('Record', '⏺️', 'Transport', 'K'),
  tap: c('Tap tempo', '👆', 'Transport', 'T'),
  metronome: c('Metronome', '⏲️', 'Transport', 'M'),
  catch: c('Catch that!', '🪤', 'Transport', 'G'),
  nextPattern: c('Next pattern', '⏭️', 'Patterns & tracks', '.'),
  prevPattern: c('Previous pattern', '⏮️', 'Patterns & tracks', ','),
  nextTrack: c('Next track', '⬇️', 'Patterns & tracks'),
  prevTrack: c('Previous track', '⬆️', 'Patterns & tracks'),
  muteTrack: c('Mute track', '🔇', 'Patterns & tracks'),
  soloTrack: c('Solo track', '🎯', 'Patterns & tracks'),
  bankA: c('Pad bank A', '🅰️', 'Pads'),
  bankB: c('Pad bank B', '🅱️', 'Pads'),
  bankC: c('Pad bank C', '©️', 'Pads'),
  nextBank: c('Next pad bank', '🔀', 'Pads', 'B'),
  octaveUp: c('Octave up', '🔼', 'Pads', ']'),
  octaveDown: c('Octave down', '🔽', 'Pads', '['),
  fullLevel: c('Full level', '💪', 'Pads', 'L'),
  noteRepeat: c('Note repeat', '🔁', 'Pads', 'N'),
  restartLesson: c('Restart lesson', '🔄', 'Handy'),
  undo: c('Undo', '↩️', 'Handy', 'Ctrl Z'),
  redo: c('Redo', '↪️', 'Handy', 'Ctrl Shift Z'),
  panic: c('Silence everything', '🤫', 'Handy', 'P'),
  surprise: c('Surprise me', '🎁', 'Fun'),
  nextTheme: c('Next colour theme', '🎨', 'Fun'),
  nextVisual: c('Next visual', '🔮', 'Fun'),
  captureStart: c('Record audio to file', '🎙️', 'Handy'),
  cheatSheet: c('Cheat sheet', '🗺️', 'Handy', '?'),
};
export const COMMAND_IDS = Object.keys(COMMANDS) as CommandId[];

const VISUALS: VisualId[] = ['nebula', 'starfield', 'ribbons', 'bars', 'tunnel', 'fireworks', 'off'];
const cycle = <T,>(list: T[], at: number, by: number): T | undefined => list[(((at < 0 ? 0 : at + by) % list.length) + list.length) % list.length];

function stepPattern(by: number) {
  const s = getState();
  const current = transport.queuedPatternId ?? s.patternId;
  const next = cycle(s.project.patterns, s.project.patterns.findIndex((p) => p.id === current), by);
  if (next) transport.launchPattern(next.id);
}
function stepTrack(by: number) {
  const s = getState();
  const next = cycle(s.project.tracks, s.project.tracks.findIndex((t) => t.id === s.trackId), by);
  if (!next) return;
  s.set({ trackId: next.id });
  toast(next.emoji + ' ' + next.name + ' selected');
}
const setBank = (bank: BankIndex) => { releaseHeld('pointer'); getState().set({ bank }); };
function toggleTrack(k: 'mute' | 'solo') {
  const s = getState();
  const t = s.project.tracks.find((x) => x.id === s.trackId);
  if (!t) return;
  s.editTrack(t.id, { [k]: !t[k] });
  toast(t.emoji + ' ' + t.name + (k === 'mute' ? (t.mute ? ' unmuted' : ' muted') : t.solo ? ' solo off' : ' solo on'));
}
async function capture() {
  try {
    if (masterRecorder.active) return await stopTake();
    await startTake();
    toast('Recording audio. Press again to finish.');
  } catch (e) { toast('Could not record audio: ' + (e instanceof Error ? e.message : String(e)), 'error'); }
}
/** Lessons run on their own clock, so tell them about Stop even when the project is not playing. */
function stopAnything() {
  const silent = !getState().playing;
  transport.stop();
  if (silent) bus.emit('transport:stop', {});
}

export function runCommand(id: CommandId): void {
  const s = getState();
  switch (id) {
    case 'play': return transport.toggle();
    case 'stop': return stopAnything();
    case 'record': return transport.toggleRecord();
    case 'tap': return transport.tap();
    case 'metronome': return s.setSettings({ metronome: !s.settings.metronome });
    case 'undo': return s.undo();
    case 'redo': return s.redo();
    case 'panic': stopAnything(); return panic();
    case 'catch': {
      const pattern = recorder.catchThat();
      if (!pattern) return toast('Nothing to catch yet. Play something first!');
      s.set({ patternId: pattern });
      return toast('Caught it! Saved as a new pattern.', 'success', { label: 'Open', run: () => getState().set({ view: 'studio' }) });
    }
    case 'nextPattern': return stepPattern(1);
    case 'prevPattern': return stepPattern(-1);
    case 'nextTrack': return stepTrack(1);
    case 'prevTrack': return stepTrack(-1);
    case 'muteTrack': return toggleTrack('mute');
    case 'soloTrack': return toggleTrack('solo');
    case 'bankA': return setBank(0);
    case 'bankB': return setBank(1);
    case 'bankC': return setBank(2);
    case 'nextBank': return setBank(((s.bank + 1) % 3) as BankIndex);
    case 'octaveUp': return s.set({ octave: Math.min(3, s.octave + 1) });
    case 'octaveDown': return s.set({ octave: Math.max(-3, s.octave - 1) });
    case 'fullLevel': return s.set({ fullLevel: !s.fullLevel });
    case 'noteRepeat': return s.set({ noteRepeat: !s.noteRepeat });
    case 'surprise':
      s.edit((p) => surpriseMe(p, Math.floor(Math.random() * 2 ** 31)));
      return toast('Fresh jam!', 'fun', { label: 'Undo', run: () => getState().undo() });
    case 'nextTheme': {
      const all = [...THEMES, ...s.settings.customThemes];
      const next = cycle(all, all.findIndex((t) => t.id === s.settings.themeId), 1);
      if (!next) return;
      s.setSettings({ themeId: next.id });
      applyTheme(next.id);
      return toast('Theme: ' + next.name);
    }
    case 'nextVisual': {
      const next = cycle(VISUALS, VISUALS.indexOf(s.settings.visual), 1);
      if (next) s.setSettings({ visual: next });
      return;
    }
    case 'cheatSheet': return s.set({ cheatSheet: !s.cheatSheet });
    case 'captureStart': return void capture();
    case 'restartLesson':
      // The pads are taken over exactly while a lesson is open.
      if (!useLive.getState().override) return toast('Open a lesson first. This button then starts it again.');
      return bus.emit('lesson:restart', {});
  }
}
