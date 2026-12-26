import type { GameMeta } from '../../types';
import { poster } from './art';

export const meta: GameMeta = {
  id: 'critters', title: 'Critter Grid', tagline: 'Bonk the rude ones. Never the baby.', kind: 'game', emoji: '🐹', color: '#a3e635', color2: '#fb7185', minutes: 2,
  story: 'Something rude lives under Grandma’s carrot patch, one burrow for every pad. Each critter makes its own noise a moment before it pops up, so listen first and bonk second. And whatever happens, let the baby sleep.',
  skills: ['Finding pads without looking', 'Quick ears', 'Hitting on the beat', 'Call and response'],
  controls: [
    { what: 'Pads', does: 'Bonk the critter in that burrow. Hold to tickle.' },
    { what: 'A', does: 'Dinner bell: a full bell keeps critters up longer' },
  ],
  levels: [
    { id: 'meadow', name: 'Moonlit Meadow', blurb: 'Meet Gus. Bonk Gus. Leave the baby alone.', emoji: '🌙' },
    { id: 'mud', name: 'Bucket Brigade', blurb: 'Granny Betty wears a bucket. Knock twice.', emoji: '🪣' },
    { id: 'tickle', name: 'Tickle Town', blurb: 'The pigs only want a hug. Hold on until they giggle.', emoji: '🪶' },
    { id: 'disco', name: 'Disco Burrow', blurb: 'Frogs in star glasses. They only fall on the beat.', emoji: '🪩' },
    { id: 'tunnels', name: 'Duck Under', blurb: 'Follow the digging noise to where the duck comes up.', emoji: '⛏️' },
    { id: 'toot', name: 'Baron von Toot', blurb: 'He plays a rude tune. Play it back to him.', emoji: '🎺' },
    { id: 'party', name: 'Pass the Pad', blurb: 'Two to four players, one controller, no mercy.', emoji: '🎉', extra: true },
    { id: 'endless', name: 'Night Shift', blurb: 'Everybody at once, faster and faster until sunrise.', emoji: '🌃', extra: true },
  ],
  achievements: [
    { id: 'lullaby', name: 'Sleep Tight', how: 'Win a stage that has a baby in it without waking it.', emoji: '🍼' },
    { id: 'combo', name: 'Unbonkable? No.', how: 'Reach a combo of 30.', emoji: '🔥' },
    { id: 'psychic', name: 'Psychic', how: 'Hit five critters in one stage from their noise alone, before they show.', emoji: '🔮' },
    { id: 'giggle', name: 'Doctor of Giggles', how: 'Tickle 12 pigs in one stage.', emoji: '🪶' },
    { id: 'disco', name: 'Disco Paws', how: 'Land ten perfect beats on frogs in one stage.', emoji: '🪩' },
    { id: 'baron', name: 'Out of Puff', how: 'Beat Baron von Toot.', emoji: '🎺' },
    { id: 'party', name: 'Life of the Party', how: 'Finish a party with three or more players.', emoji: '🎉' },
    { id: 'sunrise', name: 'Sunrise', how: 'Last the whole Night Shift.', emoji: '🌅' },
  ],
  poster,
  load: () => import('./index'),
};
