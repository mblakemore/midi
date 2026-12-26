/** Where you are in the arcade. Addresses such as #arcade/starship/launch?difficulty=chill&seed=7 open a level directly. */
import { create } from 'zustand';
import { getGame } from '../../arcade/registry';
import { useArcade } from '../../arcade/progress';
import type { Difficulty } from '../../arcade/types';

export interface Run { level: string; difficulty: Difficulty; seed: number; day: string | null }
interface ArcadeNav { game: string | null; run: Run | null; /** Changes for every run, also a repeated one. */ runId: number; last: string | null; openGame(id: string | null): void; play(run: Omit<Run, 'seed' | 'day'> & Partial<Run>): void; leaveRun(): void }
export const useArcadeNav = create<ArcadeNav>()((set, get) => ({
  game: null, run: null, runId: 0, last: null,
  openGame: (id) => set({ game: id, run: null, last: id ?? get().game }),
  play: (run) => set({ run: { seed: Math.floor(Math.random() * 1e9), day: null, ...run }, runId: get().runId + 1 }),
  leaveRun: () => set({ run: null }),
}));
/** Returns true when the address named something in the arcade. */
export function followHash(hash: string): boolean {
  const [path, query] = hash.replace(/^#/, '').split('?'), [root, id, level] = path.split('/');
  if (root !== 'arcade') return false;
  const game = getGame(id), nav = useArcadeNav.getState(), q = new URLSearchParams(query);
  nav.openGame(game?.id ?? null);
  if (game && game.levels.some((l) => l.id === level)) {
    const d = q.get('difficulty'), seed = Number(q.get('seed') ?? NaN);
    nav.play({ level, difficulty: (['chill', 'normal', 'expert'] as const).find((x) => x === d) ?? useArcade.getState().prefs.difficulty, ...(Number.isFinite(seed) ? { seed: Math.trunc(seed) } : {}) });
  }
  return true;
}
