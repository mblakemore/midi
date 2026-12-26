/** Studio view preferences and edit helpers that outlive switching views. Nothing here is part of the project. */
import { create } from 'zustand';
import { toast } from '../../bus';
import { getState } from '../../store';
import type { NoteEvent, Project } from '../../types';

export type StudioMode = 'make' | 'arrange' | 'mix';
export type StepTool = 'draw' | 'velocity' | 'chance';
export type RollTool = 'draw' | 'select' | 'erase';

interface StudioState {
  mode: StudioMode; magic: boolean; follow: boolean;
  stepTool: StepTool; drumView: 'steps' | 'free';
  rollTool: RollTool; grid: number; zoom: number; rowHeight: number; ghosts: boolean; fold: boolean; lane: 'velocity' | 'chance';
  slotId: string | null;
  set: (p: Partial<StudioState>) => void;
}
export const useStudio = create<StudioState>()((set) => ({
  mode: 'make', magic: false, follow: true, stepTool: 'draw', drumView: 'steps',
  rollTool: 'draw', grid: 24, zoom: 1, rowHeight: 20, ghosts: true, fold: false, lane: 'velocity', slotId: null,
  set: (p) => set(p),
}));

/** Notes copied from any editor, relative to the first one. */
export const clipboard: { notes: NoteEvent[]; span: number } = { notes: [], span: 0 };

/** One undo step for a whole drag, however long it takes. */
export function gesture() {
  let first = true;
  return (recipe: (p: Project) => void) => {
    const before = getState().past.length, project = getState().project;
    getState().edit(recipe, first ? {} : { undo: false });
    if (getState().past.length !== before || getState().project !== project) first = false;
  };
}

/** Undoable edit announced with an Undo toast. */
export function editWithToast(recipe: (p: Project) => void, text: string, kind: 'info' | 'fun' | 'success' = 'info') {
  const before = getState().project;
  getState().edit(recipe);
  if (getState().project === before) return;
  toast(text, kind, { label: 'Undo', run: () => {
    if (getState().past.at(-1) === before) getState().undo();
    else toast('You have changed things since then. Use the Undo button to step back.');
  } });
}

export const setNotes = (patternId: string, trackId: string, change: (n: NoteEvent[]) => NoteEvent[], apply: (r: (p: Project) => void) => void = getState().edit) =>
  apply((p) => {
    const pat = p.patterns.find((x) => x.id === patternId);
    if (!pat) return;
    const cur = pat.notes[trackId] ?? [], next = change(cur);
    if (next !== cur) pat.notes[trackId] = next;
  });
