import { useEffect, useRef } from 'react';
import { COURSES, LESSONS } from '../../learn/lessons';
import { suggested, totalStars, useLearn } from '../../learn/progress';
import { Button } from '../common';

const LEVELS = ['', 'Easy peasy', 'Easy', 'Getting warm', 'Spicy', 'Show-off'];
export const Stars = ({ n, className }: { n: number; className?: string }) => (
  <span className={'lr-stars ' + (className ?? '')} role="img" aria-label={n + ' of 3 stars'}>{[1, 2, 3].map((i) => <i key={i} className={i <= n ? 'on' : ''}>★</i>)}</span>
);

export default function CourseMap({ onOpen, focusId }: { onOpen: (id: string) => void; focusId: string | null }) {
  const lessons = useLearn((s) => s.lessons);
  const next = suggested(lessons);
  const stars = totalStars(lessons), max = LESSONS.length * 3;
  const fresh = Object.keys(lessons).length === 0;
  const root = useRef<HTMLDivElement>(null);
  // Coming back from a lesson lands on the planet it was opened from.
  useEffect(() => { if (focusId) { const el = root.current?.querySelector<HTMLElement>('[data-lesson="' + focusId + '"]'); el?.focus({ preventScroll: true }); el?.scrollIntoView?.({ block: 'center' }); } }, [focusId]);

  return (
    <div className="lr-map" ref={root}>
      <section className="lr-hero" style={{ ['--c' as string]: next.color }}>
        <div className="lr-planet lr-hero-planet" aria-hidden="true">{next.emoji}</div>
        <div className="lr-hero-text">
          <p className="lr-kicker">{fresh ? 'Never played before? Perfect.' : 'Up next'}</p>
          <h1>{next.title}</h1>
          <p className="sj-dim">{fresh ? 'You will be making music in under a minute. The first lesson waits for you, so you cannot fall behind.' : next.subtitle}</p>
          <Button variant="primary" className="lr-go" onClick={() => onOpen(next.id)}>{fresh ? 'Play my first beat' : 'Let’s go'}</Button>
        </div>
        <div className="lr-total" role="img" aria-label={stars + ' of ' + max + ' stars collected'}>
          <svg viewBox="0 0 80 80" aria-hidden="true"><circle cx="40" cy="40" r="34" /><circle className="fill" cx="40" cy="40" r="34" pathLength={1} strokeDasharray={stars / max + ' 1'} /></svg>
          <b>{stars}</b><span>of {max} ★</span>
        </div>
      </section>

      {COURSES.map((c) => {
        const list = LESSONS.filter((l) => l.course === c.id);
        return (
          <section key={c.id} className="lr-course" aria-labelledby={'lr-' + c.id} style={{ ['--c' as string]: c.color }}>
            <header>
              <span className="lr-course-emoji" aria-hidden="true">{c.emoji}</span>
              <div><h2 id={'lr-' + c.id}>{c.title}</h2><p className="sj-dim">{c.blurb}</p></div>
              <span className="lr-count">{list.reduce((n, l) => n + (lessons[l.id]?.stars ?? 0), 0)} / {list.length * 3} ★</span>
            </header>
            <ol className="lr-path">
              {list.map((l) => {
                const got = lessons[l.id]?.stars ?? 0;
                return (
                  <li key={l.id}>
                    <button type="button" data-lesson={l.id} className={'lr-node' + (got ? ' done' : '') + (l === next ? ' next' : '')} style={{ ['--c' as string]: l.color }} onClick={() => onOpen(l.id)}>
                      {l === next && <span className="lr-here">{fresh ? 'Start here' : 'Next'}</span>}
                      <span className="lr-planet" aria-hidden="true">{l.emoji}</span>
                      <strong>{l.title}</strong>
                      <Stars n={got} />
                      <small>{LEVELS[l.level]}</small>
                    </button>
                  </li>
                );
              })}
            </ol>
          </section>
        );
      })}
    </div>
  );
}
