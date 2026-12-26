import { getKitPiece, getMelodic, getOneShot } from '../sounds';
import { loadSample } from '../persist/samples';

/** Where instruments come from. The engine looks here on every use, so tests can swap in known signals. */
export const sources = { melodic: getMelodic, oneShot: getOneShot, kitPiece: getKitPiece, sample: loadSample };

export const isMelodic = (id: string): boolean => id.startsWith('synth:');
