/** OWNER: E. The frame around every view: top bar, navigation, library drawer, dialogs, toasts, start screen and tour. */
import { lazy, Suspense, useEffect, useState } from 'react';
import { registerSW } from 'virtual:pwa-register';
import { toast } from '../../bus';
import { installKeyboard } from '../../input/keyboard';
import { runCommand } from '../../input/commands';
import { initPersistence } from '../../persist/projects';
import { getState, useStore, type DialogId, type ViewId } from '../../store';
import { Dialog, Icon, type IconName } from '../common';
import PerformView from '../perform/PerformView';
import ControllerView from '../controller/ControllerView';
import LibraryPanel from '../library/LibraryPanel';
import { openSetup } from '../controller/setupTab';
import CheatSheet from '../controller/CheatSheet';
import Visualizer from '../viz/Visualizer';
import { FileDrop, ShareLink } from './Arrivals';
import { ErrorBoundary } from './ErrorBoundary';
import StartScreen from './StartScreen';
import { applyTheme } from './themes';
import Toasts from './Toasts';
import TopBar, { MenuItem } from './TopBar';
import Tour from './Tour';
import './shell.css';

const VIEW_LOADERS = { studio: () => import('../studio/StudioView'), learn: () => import('../learn/LearnView'), arcade: () => import('../arcade/ArcadeView') };
const StudioView = lazy(VIEW_LOADERS.studio), LearnView = lazy(VIEW_LOADERS.learn), ArcadeView = lazy(VIEW_LOADERS.arcade);
const VIEWS: Record<ViewId, { label: string; short?: string; icon: IconName; View: React.ComponentType }> = {
  play: { label: 'Play', icon: 'pads', View: PerformView },
  controller: { label: 'Controller', short: 'Pads', icon: 'controller', View: ControllerView },
  studio: { label: 'Studio', icon: 'studio', View: StudioView },
  learn: { label: 'Learn', icon: 'learn', View: LearnView },
  arcade: { label: 'Arcade', icon: 'arcade', View: ArcadeView },
};
const LOADERS = {
  projects: () => import('../projects/ProjectsDialog'), export: () => import('../projects/ExportDialog'), settings: () => import('./SettingsDialog'),
  themes: () => import('./ThemeDialog'), help: () => import('./HelpDialog'), midi: () => import('../controller/MidiSetupDialog'),
  sampler: () => import('../library/SamplerDialog'), backing: () => import('../studio/BackingDialog'), lights: () => import('../controller/LightsDialog'),
} satisfies Record<Exclude<DialogId, null>, () => Promise<{ default: React.ComponentType }>>;
const DIALOGS = Object.fromEntries(Object.entries(LOADERS).map(([k, load]) => [k, lazy(load)])) as Record<string, React.ComponentType>;
const TOOLS: { id: Exclude<DialogId, null>; label: string; icon: IconName }[] = [
  { id: 'backing', label: 'Backing', icon: 'backing' }, { id: 'sampler', label: 'Sampler', icon: 'mic' }, { id: 'themes', label: 'Themes', icon: 'themes' },
  { id: 'settings', label: 'Settings', icon: 'settings' }, { id: 'help', label: 'Help', icon: 'help' },
];

function useBoot() {
  const themeId = useStore((s) => s.settings.themeId), custom = useStore((s) => s.settings.customThemes), motion = useStore((s) => s.settings.reducedMotion);
  useEffect(() => { void initPersistence(); return installKeyboard(); }, []);
  useEffect(() => {
    // A short address to type on another machine: …/midi/#debug
    const read = () => { if (location.hash === '#debug') openSetup('debug'); else if (location.hash.startsWith('#arcade')) getState().set({ view: 'arcade' }); }; // #arcade/<game>/<level> opens a game
    read();
    addEventListener('hashchange', read);
    return () => removeEventListener('hashchange', read);
  }, []);
  useEffect(() => applyTheme(themeId), [themeId, custom]);
  useEffect(() => {
    if (motion === 'auto') delete document.documentElement.dataset.motion;
    else document.documentElement.dataset.motion = motion === 'on' ? 'reduced' : 'full';
  }, [motion]);
  useEffect(() => {
    const reload = { label: 'Update now', run: () => location.reload() };
    // The new version is already installed. Reloading is left to the player, so an update never cuts a jam short.
    registerSW({ onNeedReload: () => toast('A new version of StarJam is ready.', 'info', reload), onOfflineReady: () => toast('StarJam now works offline too.', 'success') });
    const failed = (e: Event) => { e.preventDefault(); toast('That part of StarJam was updated. Reload to use it.', 'info', reload); };
    addEventListener('vite:preloadError', failed);
    // Fetch the other screens once things are quiet, so they open instantly.
    const t = setTimeout(() => [...Object.values(VIEW_LOADERS), ...Object.values(LOADERS)].forEach((load) => void load().catch(() => {})), 4000);
    return () => { clearTimeout(t); removeEventListener('vite:preloadError', failed); };
  }, []);
}

function MoreSheet({ onClose }: { onClose: () => void }) {
  const metronome = useStore((s) => s.settings.metronome);
  const open = (dialog: DialogId) => () => { onClose(); getState().set({ dialog }); };
  const run = (id: Parameters<typeof runCommand>[0]) => () => { onClose(); runCommand(id); };
  return (
    <Dialog title="More" width={420} onClose={onClose}>
      <div className="shell-more">
        <MenuItem icon="projects" text="Projects" onClick={open('projects')} /><MenuItem icon="export" text="Export" onClick={open('export')} />
        {TOOLS.map((t) => <MenuItem key={t.id} icon={t.icon} text={t.label} onClick={open(t.id)} />)}
        <MenuItem icon="midi" text="Starrypad" onClick={open('midi')} />
        <MenuItem icon="controller" text="Cheat sheet" onClick={run('cheatSheet')} />
        <MenuItem icon="undo" text="Undo" onClick={() => runCommand('undo')} /><MenuItem icon="redo" text="Redo" onClick={() => runCommand('redo')} />
        <MenuItem icon="metronome" text="Metronome" on={metronome} onClick={() => runCommand('metronome')} /><MenuItem icon="tap" text="Tap tempo" onClick={() => runCommand('tap')} /><MenuItem icon="panic" text="Silence all" onClick={run('panic')} />
      </div>
    </Dialog>
  );
}

function Nav({ onMore }: { onMore: () => void }) {
  const view = useStore((s) => s.view), library = useStore((s) => s.libraryOpen), set = useStore((s) => s.set);
  return (
    <nav className="shell-nav" aria-label="Main" data-tour="nav">
      {(Object.keys(VIEWS) as ViewId[]).map((v) => (
        <button type="button" key={v} data-testid={'tab-' + v} aria-current={v === view ? 'page' : undefined} onClick={() => set(innerWidth <= 720 ? { view: v, libraryOpen: false } : { view: v })}>
          <Icon name={VIEWS[v].icon} size={24} /><span className={VIEWS[v].short && 'long'}>{VIEWS[v].label}</span>{VIEWS[v].short && <span className="short">{VIEWS[v].short}</span>}
        </button>
      ))}
      <hr />
      <button type="button" data-testid="tab-library" aria-label="Sounds library" aria-expanded={library} className={library ? 'open' : ''} onClick={() => set({ libraryOpen: !library })}><Icon name="library" size={24} /><span>Sounds</span></button>
      <button type="button" className="more" onClick={onMore}><Icon name="menu" size={24} /><span>More</span></button>
      <div className="tools">{TOOLS.map((t) => <button type="button" key={t.id} onClick={() => set({ dialog: t.id })}><Icon name={t.icon} size={21} /><span>{t.label}</span></button>)}</div>
    </nav>
  );
}

export default function App() {
  useBoot();
  const view = useStore((s) => s.view), dialog = useStore((s) => s.dialog), libraryOpen = useStore((s) => s.libraryOpen), cheatSheet = useStore((s) => s.cheatSheet), tourDone = useStore((s) => s.settings.tourDone);
  const [started, setStarted] = useState(false);
  const [more, setMore] = useState(false);
  const { View, label } = VIEWS[view];
  const Dlg = dialog && DIALOGS[dialog];
  const closeDialog = () => getState().set({ dialog: null });
  return (
    <div className={'shell view-' + view}>
      {view === 'play' && started && <Visualizer />}
      <TopBar />
      <Nav onMore={() => setMore(true)} />
      <div className="shell-body">
        {libraryOpen && <aside className="shell-drawer" aria-label="Sounds"><ErrorBoundary name="Sounds"><LibraryPanel /></ErrorBoundary></aside>}
        <main key={view}><ErrorBoundary name={label}><Suspense><View /></Suspense></ErrorBoundary></main>
      </div>
      {cheatSheet && <ErrorBoundary name="The cheat sheet" onClose={() => getState().set({ cheatSheet: false })}><CheatSheet /></ErrorBoundary>}
      {Dlg && <ErrorBoundary key={dialog} name="This window" onClose={closeDialog}><Suspense><Dlg /></Suspense></ErrorBoundary>}
      {more && <MoreSheet onClose={() => setMore(false)} />}
      {!started && <StartScreen onDone={() => setStarted(true)} />}
      {started && !tourDone && view === 'play' && !dialog && !libraryOpen && !cheatSheet && <Tour />}
      <ShareLink />
      <FileDrop />
      <Toasts />
    </div>
  );
}
