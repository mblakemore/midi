import type { InstrumentMeta } from '../types';

/** Ids here are a contract: other modules reference them. Append freely, never rename. */

/** Every kit provides these 16 pieces on these notes. */
export const DRUM_PIECES: { note: number; key: string; name: string; emoji: string; choke?: number }[] = [
  { note: 36, key: 'kick', name: 'Kick', emoji: '🦶' },
  { note: 37, key: 'rim', name: 'Rim', emoji: '🥢' },
  { note: 38, key: 'snare', name: 'Snare', emoji: '🥁' },
  { note: 39, key: 'clap', name: 'Clap', emoji: '👏' },
  { note: 40, key: 'snare2', name: 'Snare 2', emoji: '💥' },
  { note: 41, key: 'tomlow', name: 'Low Tom', emoji: '🛢️' },
  { note: 42, key: 'hatclosed', name: 'Closed Hat', emoji: '🎩', choke: 1 },
  { note: 43, key: 'tommid', name: 'Mid Tom', emoji: '🪘' },
  { note: 44, key: 'shaker', name: 'Shaker', emoji: '🧂' },
  { note: 45, key: 'tomhigh', name: 'High Tom', emoji: '🔔' },
  { note: 46, key: 'hatopen', name: 'Open Hat', emoji: '👒', choke: 1 },
  { note: 47, key: 'perc1', name: 'Perc 1', emoji: '🪇' },
  { note: 48, key: 'perc2', name: 'Perc 2', emoji: '🔩' },
  { note: 49, key: 'crash', name: 'Crash', emoji: '🌊' },
  { note: 50, key: 'cowbell', name: 'Cowbell', emoji: '🐄' },
  { note: 51, key: 'ride', name: 'Ride', emoji: '🛎️' },
];

type Row = [id: string, name: string, emoji: string, tags: string];
const build = (kind: InstrumentMeta['kind'], prefix: string, category: string, color: string, rows: Row[]): InstrumentMeta[] =>
  rows.map(([id, name, emoji, tags]) => ({ id: prefix + id, name, kind, category, color, emoji, tags: tags.split(' ') }));

export const KITS: InstrumentMeta[] = build('drumkit', 'kit:', 'Drum Kits', '#ff4d6d', [
  ['808', '808 Classic', '🔴', 'electronic hiphop trap boom'],
  ['909', '909 House', '🏠', 'electronic house techno dance'],
  ['acoustic', 'Garage Acoustic', '🥁', 'rock natural band'],
  ['trap', 'Trap Heavy', '🔥', 'trap hiphop dark'],
  ['lofi', 'Lo-Fi Dust', '📼', 'chill vinyl hiphop'],
  ['synthwave', 'Neon 80s', '🌆', 'retro gated eighties'],
  ['chip', '8-Bit Arcade', '👾', 'chiptune game retro'],
  ['industrial', 'Scrapyard', '⚙️', 'metal noise industrial'],
  ['kitchen', 'Kitchen Sink', '🍳', 'silly household pots'],
  ['beatbox', 'Mouth Crew', '👄', 'vocal human silly'],
]);

export const SYNTHS: InstrumentMeta[] = [
  ...build('melodic', 'synth:', 'Keys', '#3ddc97', [
    ['grand-piano', 'Grand Piano', '🎹', 'acoustic classic'],
    ['electric-piano', 'Electric Piano', '🎶', 'rhodes soul mellow'],
    ['organ', 'Rock Organ', '⛪', 'hammond drawbar'],
    ['harpsichord', 'Harpsichord', '🏰', 'baroque plucky'],
    ['clavinet', 'Funky Clav', '🕺', 'funk plucky'],
    ['accordion', 'Accordion', '🪗', 'folk reed'],
  ]),
  ...build('melodic', 'synth:', 'Bells & Mallets', '#ffe14d', [
    ['music-box', 'Music Box', '🎁', 'bell sweet toy'],
    ['glockenspiel', 'Glockenspiel', '✨', 'bell bright'],
    ['tubular-bells', 'Tubular Bells', '🔔', 'bell church big'],
    ['marimba', 'Marimba', '🪵', 'mallet wood'],
    ['vibraphone', 'Vibraphone', '🎷', 'mallet jazz'],
    ['steel-drum', 'Steel Drum', '🏝️', 'caribbean island'],
    ['kalimba', 'Kalimba', '👍', 'thumb plucky'],
  ]),
  ...build('melodic', 'synth:', 'Bass', '#ff9f1c', [
    ['sub-bass', 'Sub Bass', '🐋', 'deep 808'],
    ['acid-bass', 'Acid Bass', '🧪', '303 squelch'],
    ['finger-bass', 'Finger Bass', '🎸', 'electric funk'],
    ['wobble-bass', 'Wobble Bass', '🌀', 'dubstep lfo'],
    ['reese-bass', 'Reese Bass', '🦖', 'dnb detuned'],
  ]),
  ...build('melodic', 'synth:', 'Leads', '#4d8dff', [
    ['super-saw', 'Super Saw', '⚡', 'trance big'],
    ['square-lead', 'Chip Lead', '🕹️', '8bit game'],
    ['whistle', 'Whistler', '😗', 'whistle human'],
    ['theremin', 'Theremin', '👻', 'spooky scifi'],
    ['talkbox', 'Talk Box', '🤖', 'vocal funk robot'],
  ]),
  ...build('melodic', 'synth:', 'Strings & Pads', '#9b5cff', [
    ['strings', 'String Section', '🎻', 'orchestra warm'],
    ['pizzicato', 'Pizzicato', '🤏', 'plucky orchestra'],
    ['choir', 'Space Choir', '👼', 'vocal pad'],
    ['warm-pad', 'Warm Pad', '🌅', 'ambient soft'],
    ['glass-pad', 'Glass Pad', '🧊', 'ambient shimmer'],
  ]),
  ...build('melodic', 'synth:', 'Guitar & World', '#ff7a3d', [
    ['nylon-guitar', 'Nylon Guitar', '🪕', 'acoustic plucky'],
    ['power-guitar', 'Power Guitar', '🤘', 'distorted rock'],
    ['banjo', 'Banjo', '🤠', 'country plucky'],
    ['sitar', 'Sitar', '🪷', 'india drone'],
    ['koto', 'Koto', '🎋', 'japan plucky'],
  ]),
  ...build('melodic', 'synth:', 'Brass & Wind', '#ff5cc8', [
    ['brass', 'Brass Stab', '🎺', 'horn funk'],
    ['flute', 'Flute', '🪈', 'soft wind'],
    ['sax', 'Smooth Sax', '🎷', 'jazz reed'],
    ['kazoo', 'Kazoo', '🥳', 'silly buzz'],
    ['cat-piano', 'Cat Piano', '🐱', 'silly meow'],
  ]),
];

export const ONESHOTS: InstrumentMeta[] = [
  ...build('oneshot', 'fx:', 'Cartoon', '#ffe14d', [
    ['boing', 'Boing!', '🌀', 'spring bounce'], ['slide-up', 'Slide Whistle Up', '⤴️', 'whistle rise'], ['slide-down', 'Slide Whistle Down', '⤵️', 'whistle fall'],
    ['pop', 'Pop', '🫧', 'bubble'], ['bonk', 'Bonk', '🔨', 'hit head'], ['splat', 'Splat', '🍅', 'wet'], ['zip', 'Zip Away', '💨', 'fast run'],
    ['tiptoe', 'Tiptoe', '🩰', 'sneak pizzicato'], ['twang', 'Ruler Twang', '📏', 'wobble'], ['squeaky-toy', 'Squeaky Toy', '🧸', 'squeak'],
    ['cuckoo', 'Cuckoo Clock', '🕰️', 'bird clock'], ['magic-wand', 'Magic Wand', '🪄', 'sparkle chime'],
  ]),
  ...build('oneshot', 'fx:', 'Comedy', '#ff9f1c', [
    ['rimshot-joke', 'Ba Dum Tss', '🥁', 'joke drum'], ['sad-trombone', 'Sad Trombone', '😢', 'fail wah'], ['ta-da', 'Ta-Da!', '🎉', 'win fanfare'],
    ['crickets', 'Crickets', '🦗', 'awkward silence'], ['laugh-track', 'Laugh Track', '😂', 'crowd sitcom'], ['wrong-buzzer', 'Wrong!', '❌', 'buzzer quiz'],
    ['right-ding', 'Correct!', '✅', 'ding quiz'], ['dun-dun-dun', 'Dun Dun Dunnn', '😱', 'drama'], ['suspense', 'Suspense', '🫣', 'tension'], ['party-horn', 'Party Horn', '🥳', 'birthday'],
  ]),
  ...build('oneshot', 'fx:', 'Body Noises', '#a3e635', [
    ['fart', 'Fart', '💨', 'toot rude'], ['fart-long', 'Epic Fart', '🌋', 'toot rude'], ['fart-squeak', 'Squeaky Fart', '🎈', 'toot rude'], ['burp', 'Burp', '🥤', 'rude belch'],
    ['sneeze', 'Achoo!', '🤧', 'sneeze'], ['snore', 'Snore', '😴', 'sleep'], ['gulp', 'Gulp', '😳', 'swallow'], ['kiss', 'Kiss', '😘', 'smooch'], ['raspberry', 'Raspberry', '😛', 'tongue'], ['heartbeat', 'Heartbeat', '💓', 'pulse'],
  ]),
  ...build('oneshot', 'fx:', 'Animals', '#3ddc97', [
    ['quack', 'Quack', '🦆', 'duck'], ['meow', 'Meow', '🐱', 'cat'], ['woof', 'Woof', '🐶', 'dog'], ['moo', 'Moo', '🐮', 'cow'], ['oink', 'Oink', '🐷', 'pig'],
    ['frog', 'Ribbit', '🐸', 'frog'], ['chick', 'Cheep', '🐥', 'bird'], ['rooster', 'Cock-a-doodle', '🐓', 'morning'], ['owl', 'Hoot', '🦉', 'night'], ['elephant', 'Elephant', '🐘', 'trumpet'], ['bee', 'Bzzz', '🐝', 'insect'], ['wolf', 'Howl', '🐺', 'night'],
  ]),
  ...build('oneshot', 'fx:', 'Bells & Whistles', '#ffd166', [
    ['bike-bell', 'Bike Bell', '🚲', 'ring'], ['train-whistle', 'Train Whistle', '🚂', 'steam'], ['referee', 'Referee Whistle', '🏁', 'sport'], ['church-bell', 'Church Bell', '⛪', 'dong'],
    ['doorbell', 'Ding Dong', '🚪', 'door'], ['sleigh-bells', 'Sleigh Bells', '🛷', 'jingle winter'], ['gong', 'Gong', '🥇', 'big'], ['service-bell', 'Service Bell', '🛎️', 'ding'], ['wind-chimes', 'Wind Chimes', '🎐', 'sparkle'], ['triangle', 'Triangle', '🔺', 'ting'], ['alarm-clock', 'Alarm Clock', '⏰', 'ring wake'],
  ]),
  ...build('oneshot', 'fx:', 'Sci-Fi', '#22d3ee', [
    ['laser', 'Laser', '🔫', 'pew zap'], ['laser-big', 'Mega Laser', '☄️', 'beam'], ['teleport', 'Teleport', '🌌', 'beam'], ['ufo', 'UFO', '🛸', 'alien'], ['robot-talk', 'Robot Chatter', '🤖', 'beep'], ['power-up', 'Power Up', '🔋', 'rise'],
    ['power-down', 'Power Down', '🪫', 'fall'], ['force-field', 'Force Field', '🛡️', 'hum'], ['warp', 'Warp Drive', '🚀', 'whoosh'], ['computer', 'Computing', '💻', 'beep bloop'],
  ]),
  ...build('oneshot', 'fx:', 'Arcade', '#4d8dff', [
    ['coin', 'Coin', '🪙', 'collect game'], ['jump', 'Jump', '🦘', 'game'], ['level-up', 'Level Up', '⬆️', 'win game'], ['game-over', 'Game Over', '💀', 'lose game'], ['hit', 'Hit', '👊', 'damage game'], ['one-up', 'Extra Life', '💚', 'game'], ['menu-blip', 'Menu Blip', '▶️', 'ui'], ['boss', 'Boss Alert', '👹', 'warning game'],
  ]),
  ...build('oneshot', 'fx:', 'DJ & Hype', '#ff4d6d', [
    ['airhorn', 'Air Horn', '📢', 'hype reggae'], ['record-scratch', 'Record Scratch', '💿', 'vinyl'], ['scratch-2', 'Chirp Scratch', '📀', 'vinyl'], ['riser', 'Riser', '📈', 'build edm'], ['downlifter', 'Downlifter', '📉', 'fall edm'], ['sub-drop', 'Sub Drop', '🕳️', 'bass'], ['impact', 'Impact', '🧨', 'boom cinematic'],
    ['reverse-cymbal', 'Reverse Cymbal', '⏪', 'swell'], ['siren', 'Dub Siren', '🚨', 'reggae'], ['crowd-cheer', 'Crowd Cheer', '🙌', 'audience'], ['applause', 'Applause', '👏', 'audience'], ['hey', 'Hey!', '🗣️', 'chant crowd'], ['vinyl-stop', 'Vinyl Stop', '⏹️', 'tape'],
  ]),
  ...build('oneshot', 'fx:', 'Real World', '#94a3b8', [
    ['explosion', 'Explosion', '💥', 'boom'], ['glass', 'Glass Smash', '🪟', 'break'], ['car-horn', 'Car Horn', '🚗', 'beep'], ['thunder', 'Thunder', '⛈️', 'storm'], ['door-creak', 'Creaky Door', '🚪', 'horror'], ['camera', 'Camera', '📸', 'click'], ['typewriter', 'Typewriter', '⌨️', 'click ding'], ['cash', 'Ka-Ching', '💰', 'money register'],
    ['phone', 'Old Phone', '☎️', 'ring'], ['toilet', 'Flush', '🚽', 'water silly'], ['water-drop', 'Water Drop', '💧', 'plink'], ['whip', 'Whip Crack', '🐎', 'snap'], ['drumroll', 'Drum Roll', '🪘', 'suspense'], ['clock-tick', 'Tick Tock', '⏱️', 'clock'],
  ]),
  ...build('oneshot', 'fx:', 'Ambience', '#7c83ff', [
    ['rain', 'Rain', '🌧️', 'loop nature'], ['ocean', 'Ocean Wave', '🌊', 'nature'], ['wind', 'Wind', '🌬️', 'nature'], ['vinyl-crackle', 'Vinyl Crackle', '📻', 'lofi loop'], ['campfire', 'Campfire', '🔥', 'nature'], ['spooky', 'Spooky Drone', '👻', 'horror'],
  ]),
];

export const CATALOG: InstrumentMeta[] = [...KITS, ...SYNTHS, ...ONESHOTS];
const byId = new Map(CATALOG.map((m) => [m.id, m]));
/** Catalogue lookup. User samples ('sample:…') live in project.samples; use describeInstrument for those. */
export const getMeta = (id: string): InstrumentMeta | undefined => byId.get(id);
