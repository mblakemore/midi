/** Every cabinet, in the order of the hub. */
import { meta as starship } from './games/starship/meta';
import { meta as drift } from './games/drift/meta';
import { meta as tour } from './games/tour/meta';
import { meta as crypt } from './games/crypt/meta';
import { meta as vault } from './games/vault/meta';
import { meta as abyss } from './games/abyss/meta';
import { meta as kitchen } from './games/kitchen/meta';
import { meta as signal } from './games/signal/meta';
import { meta as garden } from './games/garden/meta';
import { meta as critters } from './games/critters/meta';
import type { GameMeta } from './types';

export const ARCADE: GameMeta[] = [starship, drift, tour, crypt, vault, abyss, kitchen, signal, garden, critters];
export const getGame = (id: string | null | undefined): GameMeta | undefined => ARCADE.find((g) => g.id === id);
