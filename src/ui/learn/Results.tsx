import type { LearnLesson } from '../../learn/dsl';
import { FULL_SPEED, type LessonMode, type Tally } from '../../learn/judge';
import { Button } from '../common';
import { Stars } from './CourseMap';

export interface Outcome { mode: LessonMode; stars: 0 | 1 | 2 | 3; tally: Tally; total: number; accuracy: number; speed: number; tendency: number | null; newBest: boolean; moreStars: boolean }

function headline(o: Outcome): string {
  if (o.mode === 'watch') return 'Your turn!';
  if (o.mode === 'practice') return o.stars === 2 ? 'You learned it!' : 'You got through it!';
  return ['Good warm-up!', 'You are getting it!', 'That was great!', 'Superstar!'][o.stars];
}
function advice(o: Outcome): string {
  if (o.mode === 'watch') return 'Practice waits for every hit, so you can take all the time you need.';
  if (o.mode === 'practice') return 'Now try it in time with the band. Slower speeds are fine.';
  if (o.tendency !== null && Math.abs(o.tendency) > 0.045) return o.tendency > 0 ? 'You tend to play a touch late. Aim for the moment the ring closes.' : 'You tend to rush a little. Wait for the ring to touch the pad.';
  if (o.stars === 3) return 'Every bit of that was in the pocket. Ready for something new?';
  if (o.speed < FULL_SPEED) return 'Nicely done at this speed. Go to ' + FULL_SPEED * 100 + '% or more for the third star.';
  if (o.tally.miss > o.total * 0.3) return 'Drop the speed to 70% and it will click. Everybody does it.';
  return 'Loop the tricky bars, then come back for the last star.';
}

export default function Results({ lesson, outcome: o, next, onAgain, onNext, onExit }: {
  lesson: LearnLesson; outcome: Outcome; next: LearnLesson | undefined; onAgain: (m: LessonMode, speed: number) => void; onNext: () => void; onExit: () => void;
}) {
  const slower = o.mode === 'play' && o.stars < 2 && o.speed > 0.7;
  const timed = o.mode === 'play';
  return (
    <div className="lr-card lr-results" role="dialog" aria-label="Results" data-testid="results" data-stars={o.stars}>
      {o.mode !== 'watch' && <Stars n={o.stars} className="big" />}
      <h2>{headline(o)}</h2>
      {timed && <p className="lr-percent"><b>{Math.round(o.accuracy * 100)}%</b> {o.tally.points.toLocaleString()} points{o.newBest ? ' · new best!' : ''}</p>}
      {timed && (
        <dl className="lr-tally">
          {([['Perfect', o.tally.perfect], ['Good', o.tally.good], ['Early', o.tally.early], ['Late', o.tally.late], ['Missed', o.tally.miss], ['Best run', o.tally.best]] as const).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
        </dl>
      )}
      <p className="sj-dim">{advice(o)}</p>
      <div className="lr-actions">
        {o.mode === 'watch' && <Button variant="primary" autoFocus onClick={() => onAgain('practice', o.speed)}>Practice it</Button>}
        {o.mode === 'practice' && <Button variant="primary" autoFocus onClick={() => onAgain('play', o.speed)}>Play it in time</Button>}
        {timed && o.stars >= 2 && <Button variant="primary" autoFocus onClick={onNext}>{next ? 'Next: ' + next.title : 'Back to the map'}</Button>}
        {slower && <Button variant="primary" autoFocus onClick={() => onAgain('play', 0.7)}>Try it at 70%</Button>}
        <Button onClick={() => onAgain(o.mode, o.speed)}>↺ Again</Button>
        {!(timed && o.stars >= 2) && next && o.mode !== 'watch' && <Button onClick={onNext}>Next lesson</Button>}
        {timed && o.stars < 2 && !slower && <Button onClick={() => onAgain('practice', 1)}>Practice</Button>}
        <Button variant="ghost" onClick={onExit}>All lessons</Button>
      </div>
      <span className="lr-sr">{lesson.title}</span>
    </div>
  );
}
