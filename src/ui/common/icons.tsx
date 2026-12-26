/** One icon family for the whole app: 24 px grid, rounded 2 px strokes, inherits text colour. */
import type { ReactNode } from 'react';

const PATHS = {
  play: <><path d="M8 5.2v13.6a1 1 0 0 0 1.5.86l11-6.8a1 1 0 0 0 0-1.72l-11-6.8A1 1 0 0 0 8 5.2z" fill="currentColor" stroke="none"/></>,
  stop: <><rect x="6" y="6" width="12" height="12" rx="2.5" fill="currentColor" stroke="none"/></>,
  record: <><circle cx="12" cy="12" r="6.5" fill="currentColor" stroke="none"/></>,
  undo: <><path d="M9 7 4.5 11.5 9 16"/><path d="M5 11.5h9a5 5 0 0 1 0 10h-2" transform="translate(0 -1.5)"/></>,
  redo: <><path d="m15 7 4.5 4.5L15 16"/><path d="M19 11.5h-9a5 5 0 0 0 0 10h2" transform="translate(0 -1.5)"/></>,
  metronome: <><path d="M9 4h6l3.5 16h-13z"/><path d="m12 15 6-9"/><path d="M6.7 15h10.6"/></>,
  tap: <><path d="M9 12V6.5a1.8 1.8 0 0 1 3.6 0V11l4.7 1a2.5 2.5 0 0 1 2 2.8l-.6 3.4A3.5 3.5 0 0 1 15.2 21h-2.5a4 4 0 0 1-3.2-1.6L5.8 14.5a1.7 1.7 0 0 1 2.6-2.1L9 13"/><path d="M5.5 7.5a5.5 5.5 0 0 1 10.5-2"/></>,
  catch: <><path d="M4 12a8 8 0 1 0 2.6-5.9L4 8.5"/><path d="M4 4v4.5h4.5"/><path d="m12 8 1.2 2.6 2.8.3-2.1 1.9.6 2.8L12 14.2l-2.5 1.4.6-2.8L8 10.9l2.8-.3z" fill="currentColor" stroke="none"/></>,
  menu: <><path d="M4 7h16M4 12h16M4 17h10"/></>,
  down: <><path d="m6 9.5 6 6 6-6"/></>,
  left: <><path d="m14.5 6-6 6 6 6"/></>,
  right: <><path d="m9.5 6 6 6-6 6"/></>,
  up: <><path d="m6 14.5 6-6 6 6"/></>,
  plus: <><path d="M12 5v14M5 12h14"/></>,
  minus: <><path d="M5 12h14"/></>,
  close: <><path d="m6.5 6.5 11 11M17.5 6.5l-11 11"/></>,
  check: <><path d="m5 12.5 4.7 4.7L19 7.5"/></>,
  midi: <><circle cx="12" cy="12" r="8.5"/><g fill="currentColor" stroke="none"><circle cx="7.6" cy="12" r="1.3"/><circle cx="9" cy="8.6" r="1.3"/><circle cx="12" cy="7.2" r="1.3"/><circle cx="15" cy="8.6" r="1.3"/><circle cx="16.4" cy="12" r="1.3"/></g><path d="M10 20v-2.5h4V20"/></>,
  pads: <><g fill="currentColor" stroke="none"><rect x="3.5" y="3.5" width="7.5" height="7.5" rx="2"/><rect x="13" y="3.5" width="7.5" height="7.5" rx="2" opacity=".45"/><rect x="3.5" y="13" width="7.5" height="7.5" rx="2" opacity=".45"/><rect x="13" y="13" width="7.5" height="7.5" rx="2"/></g></>,
  controller: <><rect x="2.5" y="5" width="19" height="14" rx="3"/><circle cx="6.5" cy="9" r="1.2"/><path d="M6.5 13v3"/><path d="M11 9h2M15.5 9h2M11 12h2M15.5 12h2M11 15h2M15.5 15h2" strokeWidth="2.4"/></>,
  studio: <><path d="M3 6.5h7M13 6.5h3M19 6.5h2M3 12h3M9 12h8M20 12h1M3 17.5h5M11 17.5h2.5M16.5 17.5H21" strokeWidth="3"/></>,
  learn: <><path d="M12 4.5 2.5 9 12 13.5 21.5 9z"/><path d="M6.5 11.2V16c3 2.7 8 2.7 11 0v-4.8"/><path d="M21.5 9v5.5"/></>,
  arcade: <><path d="M7 3.5h10l1.5 6-1.5 3v8H7v-8l-1.5-3z"/><path d="M8.5 6.5h7l.6 3H7.9zM7 12.5h10"/><circle cx="12" cy="16.5" r="1.4" fill="currentColor" stroke="none"/></>,
  library: <><path d="M3 12h1.5M7.2 8v8M10.4 4.5v15M13.6 9v6M16.8 6.5v11M20 10.5v3" strokeWidth="2.2"/></>,
  projects: <><path d="M3 7.5A2.5 2.5 0 0 1 5.5 5h3.2l2.3 2.5h7.5A2.5 2.5 0 0 1 21 10v6.5a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 16.5z"/></>,
  export: <><path d="M12 4v10.5M7.5 10.5 12 15l4.5-4.5"/><path d="M4.5 16.5V18A2.5 2.5 0 0 0 7 20.5h10a2.5 2.5 0 0 0 2.5-2.5v-1.5"/></>,
  settings: <><path d="M4 7h8M18 7h2M4 17h2M12 17h8"/><circle cx="15" cy="7" r="2.6"/><circle cx="9" cy="17" r="2.6"/></>,
  themes: <><path d="M12 3.5a8.5 8.5 0 0 0 0 17c1.6 0 2.2-1.1 1.7-2.3-.6-1.5.3-2.7 1.8-2.7h2a3 3 0 0 0 3-3c0-5-3.8-9-8.5-9z"/><g fill="currentColor" stroke="none"><circle cx="7.8" cy="12" r="1.3"/><circle cx="9.8" cy="8" r="1.3"/><circle cx="14.5" cy="7.8" r="1.3"/></g></>,
  mic: <><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3"/></>,
  backing: <><circle cx="12" cy="12" r="8.8"/><circle cx="12" cy="12" r="2.6"/><path d="M12 6.3A5.7 5.7 0 0 1 17.7 12"/></>,
  help: <><circle cx="12" cy="12" r="8.8"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.7 2.2c-.8.5-1.2 1-1.2 1.8"/><path d="M12 16.7v.1" strokeWidth="2.6"/></>,
  repeat: <><path d="M4 11V9.5A3.5 3.5 0 0 1 7.5 6H19M16 3l3 3-3 3M20 13v1.5a3.5 3.5 0 0 1-3.5 3.5H5M8 21l-3-3 3-3"/></>,
  full: <><path d="M13 3 5.5 13.5H11L10.5 21 18.5 10H13z" fill="currentColor" strokeWidth="1.5"/></>,
  sparkle: <><path d="M11 4l1.9 5.1L18 11l-5.1 1.9L11 18l-1.9-5.1L4 11l5.1-1.9z" fill="currentColor"/><path d="M18.5 3v4M16.5 5h4M19 16v3M17.5 17.5h3"/></>,
  eye: <><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/></>,
  trash: <><path d="M4.5 7h15M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13M10.3 11v5M13.7 11v5"/></>,
  edit: <><path d="M4.5 19.5 5.5 15 16 4.5 19.5 8 9 18.5z"/></>,
  share: <><path d="M10 14a4 4 0 0 0 6 .4l3-3A4.2 4.2 0 0 0 13 5.5l-1 1"/><path d="M14 10a4 4 0 0 0-6-.4l-3 3A4.2 4.2 0 0 0 11 18.5l1-1"/></>,
  upload: <><path d="M12 15.5V5M7.5 9 12 4.5 16.5 9"/><path d="M4.5 16.5V18A2.5 2.5 0 0 0 7 20.5h10a2.5 2.5 0 0 0 2.5-2.5v-1.5"/></>,
  warning: <><path d="M12 4 2.8 19.5h18.4z"/><path d="M12 10v4.5M12 17v.1" strokeWidth="2.2"/></>,
  panic: <><path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z"/><path d="m16 9.5 5 5M21 9.5l-5 5"/></>,
} satisfies Record<string, ReactNode>;
export type IconName = keyof typeof PATHS;

export function Icon({ name, size = 20, className }: { name: IconName; size?: number; className?: string }) {
  return (
    <svg className={'sj-icon' + (className ? ' ' + className : '')} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{PATHS[name]}</svg>
  );
}
