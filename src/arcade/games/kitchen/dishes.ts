/** The menu. A dish is a groove: rows name a station, one character is a sixteenth, 16 to a bar. */
export type StationId = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7;
export interface Station { name: string; emoji: string; color: string; note: number; food: Food; shape: 'round' | 'diamond' | 'triangle' | 'square' }
export type Food = 'dough' | 'carrot' | 'egg' | 'pancake' | 'pepper' | 'onion' | 'tomato' | 'fish';
/** The two rows of stations: left pan below, right pan above. */
export const STATIONS: Station[] = [
  { name: 'Slam', emoji: '👊', color: '#ff8f5c', note: 36, food: 'dough', shape: 'round' },
  { name: 'Chop', emoji: '🔪', color: '#5ce1ff', note: 38, food: 'carrot', shape: 'diamond' },
  { name: 'Whisk', emoji: '🥚', color: '#ffe14d', note: 42, food: 'egg', shape: 'triangle' },
  { name: 'Toss', emoji: '🍳', color: '#ff6f9f', note: 46, food: 'pancake', shape: 'square' },
  { name: 'Grind', emoji: '🌶️', color: '#b6e84f', note: 44, food: 'pepper', shape: 'round' },
  { name: 'Tap', emoji: '🧅', color: '#c79bff', note: 37, food: 'onion', shape: 'diamond' },
  { name: 'Ladle', emoji: '🥄', color: '#ff7a6b', note: 43, food: 'tomato', shape: 'triangle' },
  { name: 'Clang', emoji: '🐟', color: '#7fd8c8', note: 50, food: 'fish', shape: 'square' },
];
export const BELL = 8;
export type Plate = 'toast' | 'pancakes' | 'omelette' | 'salad' | 'breakfast' | 'burger' | 'fries' | 'sandwich' | 'hotdog' | 'shake' | 'soup' | 'pasta' | 'steak' | 'risotto' | 'cake' | 'taco' | 'souffle' | 'noodles' | 'skewer' | 'paella' | 'dumplings' | 'feast';
export interface Dish { id: string; name: string; plate: Plate; rows: Partial<Record<StationId, string>>; /** Where the flame should be. */ heat: number; /** 0 plain .. 3 tricky. */ level: 0 | 1 | 2 | 3 }

const d = (id: string, name: string, plate: Plate, level: Dish['level'], heat: number, rows: Dish['rows']): Dish => ({ id, name, plate, level, heat, rows });
export const DISHES = {
  // Breakfast: one line at a time.
  toast: d('toast', 'Morning Toast', 'toast', 0, 0.5, { 0: 'x...x...x...x...' }),
  salad: d('salad', 'Fruit Salad', 'salad', 0, 0.2, { 1: 'x...x...x.x.x...' }),
  pancakes: d('pancakes', 'Pancake Stack', 'pancakes', 0, 0.5, { 0: 'x.......x.......', 1: '....x.......x...' }),
  omelette: d('omelette', 'Fluffy Omelette', 'omelette', 0, 0.4, { 2: 'x.x.x...x.x.x...' }),
  waffles: d('waffles', 'Bouncy Waffles', 'pancakes', 1, 0.6, { 0: 'x.......x.x.....', 1: '....x.......x...' }),
  breakfast: d('breakfast', 'The Full Breakfast', 'breakfast', 1, 0.6, { 0: 'x.......x.......', 1: '....x.......x...', 2: '..x...x...x...x.' }),
  // Lunch: funk.
  burger: d('burger', 'Funky Burger', 'burger', 1, 0.75, { 0: 'x.....x.x.......', 1: '....x.......x...' }),
  fries: d('fries', 'Disco Fries', 'fries', 1, 0.85, { 0: 'x...x...x...x...', 3: '..x...x...x...x.' }),
  melt: d('melt', 'Cheese Melt', 'sandwich', 1, 0.4, { 0: 'x..x..x.........', 1: '............x...' }),
  hotdog: d('hotdog', 'Hot Diggity Dog', 'hotdog', 1, 0.6, { 1: 'x.x.x...x.x.x...' }),
  club: d('club', 'Club Sandwich', 'sandwich', 2, 0.3, { 0: 'x..x....x.x.....', 1: '....x.......x...' }),
  // The other pan: simple, so that it can run beside the first.
  shake: d('shake', 'Milkshake', 'shake', 0, 0.2, { 4: '....x.......x...' }),
  soup: d('soup', 'Soup of the Day', 'soup', 0, 0.5, { 6: 'x.......x.......' }),
  rings: d('rings', 'Onion Rings', 'fries', 1, 0.8, { 5: '..x.......x.....' }),
  fishy: d('fishy', 'Fish of the Day', 'skewer', 1, 0.6, { 7: '........x.......' }),
  gazpacho: d('gazpacho', 'Gazpacho', 'soup', 1, 0.3, { 4: '......x.......x.', 6: 'x...............' }),
  // Dinner: bossa nova.
  spaghetti: d('spaghetti', 'Moonlight Spaghetti', 'pasta', 1, 0.5, { 0: 'x.....x.x.....x.' }),
  steak: d('steak', 'Steak for Two', 'steak', 1, 0.9, { 0: 'x.......x.......', 3: '....x.......x...' }),
  risotto: d('risotto', 'Slow Risotto', 'risotto', 1, 0.35, { 2: 'x.x...x.x.x...x.' }),
  tiramisu: d('tiramisu', 'Tiramisu', 'cake', 2, 0.2, { 1: 'x..x..x...x..x..' }),
  carbonara: d('carbonara', 'Carbonara', 'pasta', 2, 0.55, { 0: 'x.....x.x.....x.', 1: '....x.......x...' }),
  // The critic: claves and gaps.
  ceviche: d('ceviche', 'Ceviche', 'salad', 2, 0.15, { 1: 'x..x..x...x.x...' }),
  tacos: d('tacos', 'Tacos al Pastor', 'taco', 2, 0.8, { 0: 'x..x..x.x..x..x.' }),
  souffle: d('souffle', 'A Risky Soufflé', 'souffle', 2, 0.45, { 0: 'x.......x.......', 2: '..x...x...x...x.' }),
  bouilla: d('bouilla', 'Bouillabaisse', 'soup', 3, 0.6, { 1: 'x..x...x..x.x...' }),
  offbeet: d('offbeet', 'Off-Beet Tartare', 'cake', 3, 0.2, { 0: 'x.....x...x.....', 1: '..x.x.......x.x.' }),
  mousse: d('mousse', 'Cocoa Mousse', 'cake', 2, 0.25, { 2: '..x...x.x...x...' }),
  // Festival: all of the above, dancing.
  skewer: d('skewer', 'Street Skewers', 'skewer', 1, 0.9, { 0: 'x...x...x...x...', 3: '..x...x...x...x.' }),
  dumplings: d('dumplings', 'Dancing Dumplings', 'dumplings', 2, 0.6, { 0: 'x...x...x...x...', 1: '....x.......x.x.' }),
  paella: d('paella', 'Parade Paella', 'paella', 2, 0.7, { 0: 'x.....x...x.....', 1: '....x.......x...' }),
  noodles: d('noodles', 'Dragon Noodles', 'noodles', 2, 0.95, { 0: 'x..x..x.....x...', 1: '........x.......' }),
  churros: d('churros', 'Samba Churros', 'fries', 2, 0.8, { 2: 'x.x...x.x.x...x.' }),
  feast: d('feast', 'The Midnight Feast', 'feast', 3, 0.75, { 0: 'x...x...x...x...', 1: '....x.......x...', 3: '..x...x...x...x.' }),
} satisfies Record<string, Dish>;
export type DishId = keyof typeof DISHES;
/** Dishes for the second pan only. */
export const SIDES: DishId[] = ['shake', 'soup', 'rings', 'fishy', 'gazpacho'];
