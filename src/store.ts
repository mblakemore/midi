import { create } from 'zustand';
import { produce } from 'immer';
import { createProject, DEFAULT_SETTINGS } from './defaults';
import type { BankIndex, ControlId, PadConfig, Pattern, Project, Settings, Track } from './types';

export type ViewId = 'play' | 'controller' | 'studio' | 'learn' | 'arcade';
export type DialogId = 'projects' | 'export' | 'settings' | 'midi' | 'themes' | 'sampler' | 'backing' | 'help' | 'lights' | null;
export type Selection = { kind: 'pad'; pad: number } | { kind: 'control'; id: ControlId } | null;

const SETTINGS_KEY = 'starjam.settings.v1';
const HISTORY_LIMIT = 100;
const COALESCE_MS = 600;

function loadSettings(): Settings {
  try {
    const raw = JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? '{}');
    return { ...DEFAULT_SETTINGS, ...(raw && typeof raw === 'object' ? raw : {}) };
  } catch { return { ...DEFAULT_SETTINGS }; }
}

export interface MidiStatus {
  state: 'unsupported' | 'idle' | 'pending' | 'denied' | 'ready';
  deviceName: string | null; // connected input currently in use
  inputs: { id: string; name: string }[];
}

export interface AppState {
  project: Project;
  past: Project[];
  future: Project[];
  lastEdit: { key: string; at: number };
  settings: Settings;

  view: ViewId;
  dialog: DialogId;
  libraryOpen: boolean;
  cheatSheet: boolean;
  bank: BankIndex;
  selection: Selection;
  trackId: string;
  patternId: string;
  playing: boolean;
  recording: boolean;
  songMode: boolean; // false = loop the selected pattern
  fullLevel: boolean;
  noteRepeat: boolean;
  octave: number;
  audioReady: boolean;
  midi: MidiStatus;
  saveState: 'saved' | 'saving' | 'dirty' | 'error';

  set: (patch: Partial<AppState>) => void;
  /** Mutate the project through an immer recipe. Undoable by default; edits sharing a key within 600 ms merge into one step (knob drags). */
  edit: (recipe: (p: Project) => void, o?: { key?: string; undo?: boolean }) => void;
  editPad: (pad: number, patch: Partial<PadConfig>, key?: string) => void;
  editTrack: (id: string, patch: Partial<Track>, key?: string) => void;
  editPattern: (id: string, recipe: (p: Pattern) => void, key?: string) => void;
  loadProject: (p: Project) => void;
  undo: () => void;
  redo: () => void;
  setSettings: (patch: Partial<Settings>) => void;
}

const initial = createProject();

/** Selections that no longer exist after undo or load fall back to the first item. */
const fixRefs = (s: AppState, p: Project): Partial<AppState> => ({
  trackId: p.tracks.some((t) => t.id === s.trackId) ? s.trackId : p.tracks[0]?.id ?? '',
  patternId: p.patterns.some((t) => t.id === s.patternId) ? s.patternId : p.patterns[0]?.id ?? '',
});

export const useStore = create<AppState>()((set, get) => ({
  project: initial, past: [], future: [], lastEdit: { key: '', at: 0 }, settings: loadSettings(),
  view: 'play', dialog: null, libraryOpen: false, cheatSheet: false, bank: 0, selection: null,
  trackId: initial.tracks[0].id, patternId: initial.patterns[0].id,
  playing: false, recording: false, songMode: false, fullLevel: false, noteRepeat: false, octave: 0, audioReady: false,
  midi: { state: 'idle', deviceName: null, inputs: [] }, saveState: 'saved',

  set: (patch) => set(patch),
  edit: (recipe, o = {}) => set((s) => {
    const project = produce(s.project, (d) => { recipe(d as Project); });
    if (project === s.project) return {};
    const stamped = { ...project, updatedAt: Date.now() };
    if (o.undo === false) return { project: stamped, ...fixRefs(s, stamped) };
    const now = Date.now();
    const merge = !!o.key && o.key === s.lastEdit.key && now - s.lastEdit.at < COALESCE_MS;
    return {
      project: stamped, future: [], lastEdit: { key: o.key ?? '', at: now },
      past: merge ? s.past : [...s.past.slice(-HISTORY_LIMIT + 1), s.project], ...fixRefs(s, stamped),
    };
  }),
  editPad: (pad, patch, key) => get().edit((p) => { Object.assign(p.pads[pad], patch); }, { key }),
  editTrack: (id, patch, key) => get().edit((p) => { const t = p.tracks.find((x) => x.id === id); if (t) Object.assign(t, patch); }, { key }),
  editPattern: (id, recipe, key) => get().edit((p) => { const t = p.patterns.find((x) => x.id === id); if (t) recipe(t); }, { key }),
  loadProject: (project) => set((s) => ({ project, past: [], future: [], lastEdit: { key: '', at: 0 }, selection: null, songMode: false, ...fixRefs(s, project) })),
  undo: () => set((s) => {
    const prev = s.past.at(-1);
    return prev ? { project: prev, past: s.past.slice(0, -1), future: [s.project, ...s.future], lastEdit: { key: '', at: 0 }, ...fixRefs(s, prev) } : {};
  }),
  redo: () => set((s) => {
    const next = s.future[0];
    return next ? { project: next, past: [...s.past, s.project], future: s.future.slice(1), lastEdit: { key: '', at: 0 }, ...fixRefs(s, next) } : {};
  }),
  setSettings: (patch) => set((s) => {
    const settings = { ...s.settings, ...patch };
    try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); } catch { /* private mode or quota: keep in memory */ }
    return { settings };
  }),
}));

export const getState = useStore.getState;
