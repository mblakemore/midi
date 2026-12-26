import { createRoot } from 'react-dom/client';
import './ui/common/base.css';
import App from './ui/shell/App';
import { currentTheme, paintTheme } from './ui/shell/themes';
import { bus } from './bus';
import { useStore } from './store';
import { engine } from './audio/engine';
import { transport } from './seq/transport';
import { midi } from './midi/midi';

// Handle for browser tests and curious people with devtools open.
(window as unknown as { __starjam: unknown }).__starjam = { store: useStore, bus, engine, transport, midi };
paintTheme(currentTheme()); // before the first paint, so there is no flash of another theme
createRoot(document.getElementById('root') as HTMLElement).render(<App />);
