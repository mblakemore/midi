/** Lets other places open Controller setup on a chosen tab. */
import { getState } from '../../store';
export type SetupTab = 'connect' | 'test' | 'teach' | 'monitor' | 'tune' | 'debug';
export const setupTab: { current: SetupTab } = { current: 'connect' };
export const openSetup = (tab: SetupTab): void => { setupTab.current = tab; getState().set({ dialog: 'midi' }); };
