import { COMMANDS } from '../../input/commands';
import { PAD_KEYS } from '../../input/keyboard';
import { useStore, type AppState } from '../../store';
import { Dialog, Icon, type IconName } from '../common';
import { currentTheme } from './themes';

const STARTS: { icon: IconName; title: string; text: string; go: Partial<AppState> }[] = [
  { icon: 'pads', title: 'Jam', text: 'Hit pads, launch patterns and hold effects.', go: { view: 'play' } },
  { icon: 'controller', title: 'Change the pads', text: 'Give any pad, knob or button a new job.', go: { view: 'controller' } },
  { icon: 'studio', title: 'Build a song', text: 'Draw beats and melodies, then arrange them.', go: { view: 'studio' } },
  { icon: 'learn', title: 'Take a lesson', text: 'Follow falling notes at your own speed.', go: { view: 'learn' } },
];
const QA: [string, string][] = [
  ['I hear nothing', 'Check the volume slider at the top right and your device volume. On an iPhone or iPad, switch off silent mode. Settings has a test sound.'],
  ['My Starrypad is not found', 'Use a USB cable that carries data, plug it in, then open the controller button at the top right. Close other music apps first, because on Windows only one app can use the device at a time. Web MIDI works in Chrome, Edge, Opera and Firefox. Safari does not support it.'],
  ['The pads play the wrong sounds', 'The octave or transpose setting on the device may have moved. Controller setup can detect and correct it.'],
  ['I played something great but was not recording', 'Press “Catch that!”. It turns the last few bars you played into a pattern.'],
  ['Where is my work kept?', 'In this browser, on this device. It saves by itself. Use Export, or save a project file, to keep a copy somewhere else.'],
  ['Can I use my own sounds?', 'Yes. Open the Sampler to record with a microphone or load an audio file, then put it on a pad.'],
];

export default function HelpDialog() {
  const set = useStore((s) => s.set);
  const colors = currentTheme().padPalette;
  const rows = [3, 2, 1, 0].flatMap((r) => [0, 1, 2, 3].map((c) => r * 4 + c));
  return (
    <Dialog title="Help" width={800} onClose={() => set({ dialog: null })}>
      <div className="shell-help">
        <div className="start">{STARTS.map((s) => <button type="button" key={s.title} onClick={() => set({ ...s.go, dialog: null })}><b><Icon name={s.icon} />{s.title}</b><small>{s.text}</small></button>)}</div>
        <section>
          <h3>Play with the computer keyboard</h3>
          <div className="keys">
            <div className="grid">{rows.map((i) => <span key={i} style={{ ['--c' as string]: colors[Math.floor(i / 2) % colors.length] }}><small>{i + 1}</small>{PAD_KEYS[i]}</span>)}</div>
            <dl>{Object.values(COMMANDS).filter((c) => c.shortcut).map((c) => <div key={c.name}><dt>{c.name}</dt><dd><kbd>{c.shortcut}</kbd></dd></div>)}</dl>
          </div>
        </section>
        <section><h3>Good to know</h3>{QA.map(([q, a]) => <details key={q}><summary>{q}</summary><p>{a}</p></details>)}</section>
      </div>
    </Dialog>
  );
}
