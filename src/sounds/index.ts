/** Synthesis implementations for every id in catalog.ts. All sound is generated in code. */
import type { DrumPieceSynth, MelodicSynth, OneShotSynth } from '../types';
import { shotSynth } from './core';
import { arcade, dj, scifi } from './fx-electric';
import { body, cartoon, comedy } from './fx-funny';
import { ambience, animals, bells, world } from './fx-nature';
import { kitPieces } from './kits';
import { plucked } from './plucked';
import { sustained } from './sustained';
export * from './catalog';

const melodic = new Map<string, MelodicSynth>(Object.entries({ ...plucked, ...sustained }));
const shots = new Map<string, OneShotSynth>(
  [cartoon, comedy, body, animals, bells, scifi, arcade, dj, world, ambience]
    .flatMap((family) => Object.entries(family))
    .map(([id, s]) => ['fx:' + id, shotSynth('fx:' + id, s)]),
);

export function getMelodic(id: string): MelodicSynth | undefined { return melodic.get(id); }
export function getOneShot(id: string): OneShotSynth | undefined { return shots.get(id); }
/** note 36..51 */
export function getKitPiece(kitId: string, note: number): DrumPieceSynth | undefined { return kitPieces.get(kitId + ':' + note); }
