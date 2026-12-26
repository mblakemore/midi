/** The songs of the arcade's World Tour as lessons: same notes, same pads, same band. */
import { arrange, type FormBar } from '../../arcade/games/tour/band';
import { barTicks, melodyOf, padsOf, SONGS, type Song8 } from '../../arcade/games/tour/songs';
import type { LearnLesson } from '../dsl';

const PART_NAMES: Record<string, string> = { drums: 'Drums', bass: 'Bass', chords: 'Chords', pad: 'Long chords', roll: 'Rolling chords', answer: 'Answers', riff: 'Hook' };

function lesson(s: Song8): LearnLesson {
  const { bars } = melodyOf(s), chords = s.chords.split('|');
  // The pickup bar gives the pulse, then the band grows as it does in the first time through on stage.
  const form: FormBar[] = [{ chord: s.turn, energy: 0, role: 'tune', src: 0 }, ...Array.from({ length: bars }, (_, i): FormBar => ({ chord: chords[i], energy: Number(s.passes[0][i]), role: 'tune', src: i + 1 }))];
  const { pads, notes } = padsOf(s);
  return {
    id: 'world-' + s.id, title: s.title, subtitle: s.subtitle, emoji: s.emoji, color: s.color, course: 'world', level: s.level, bpm: s.bpm, bars: bars + 1,
    barTicks: barTicks(s), beatTicks: 96, pads, notes,
    backingParts: arrange(s, form, notes).map((p) => ({ ...p, name: PART_NAMES[p.id] ?? p.id })),
    intro: s.intro, tips: s.tips,
  };
}
export const WORLD_TOUR: LearnLesson[] = SONGS.map(lesson);
