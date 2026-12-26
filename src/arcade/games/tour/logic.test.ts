import { describe, expect, it } from 'vitest';
import type { Difficulty } from '../../types';
import { ENCORE_AT, Judge, multiplier, planShow, rehearsalParts, rehearsalSong, RULES, Show, simplify, slice, vamp, WaitRun, type ShowEvent, type TourNote } from './logic';
import { getSong, melodyOf, SONGS } from './songs';

const n = (beat: number, pad: number, id = beat * 10 + pad): TourNote => ({ id, beat, len: 1, pad, n: 60, state: 'wait' });
const spb = 0.5, errAt = (now: number) => (beat: number) => (now - beat) * spb;

/** Plays a show. late: seconds; skip: share of notes left out; extras: work the knob, the button and the stage pads. */
function perform(id: string, difficulty: Difficulty, o: { late?: (i: number) => number; skip?: (i: number) => boolean; extras?: boolean; pad?: (p: number, i: number) => number } = {}) {
  const song = getSong(id), show = new Show(planShow(song, difficulty), difficulty), events: ShowEvent[] = [], s = 60 / (song.bpm * RULES[difficulty].rate);
  const hit = new Set<number>(), cues = new Set<unknown>();
  let finale = false;
  for (let b = -1; !show.over && b < 1000; b += 0.05) {
    const now = b, err = (beat: number) => (now - beat) * s;
    if (o.extras !== undefined) {
      show.judge.next(4).forEach((x) => {
        if (hit.has(x.id) || o.skip?.(x.id)) return;
        const due = x.beat + (o.late?.(x.id) ?? 0) / s;
        if (now + 0.05 > due) { hit.add(x.id); const e = (beat: number) => (due - beat) * s; show.hit(o.pad?.(x.pad, x.id) ?? x.pad, e); }
      });
      if (o.extras) {
        for (const c of [...show.plan.cues, ...show.plan.claps]) if (!cues.has(c) && now >= c.beat) { cues.add(c); show.hit(c.pad < 0 ? 12 : c.pad, err); }
        show.turn(show.activeBuild() ? 0.03 : 0);
      }
      if (show.phase === 'end' && !finale && now >= show.finale) { finale = true; show.hit(0, err); }
    }
    events.push(...show.update(now, err, !!o.extras && !!show.activeHold()));
  }
  return { show, events, r: show.result() };
}

describe('judging', () => {
  it('takes the nearest note of the pad and names early and late', () => {
    const j = new Judge([n(1, 0), n(2, 0), n(3, 1)], 0.05, 0.12);
    expect(j.hit(0, errAt(1.05)).kind).toBe('perfect');
    expect(j.hit(0, errAt(1.7))).toMatchObject({ kind: 'early', note: null });
    expect(j.hit(0, errAt(2.2))).toMatchObject({ kind: 'good' });
    expect(j.hit(5, errAt(3)).kind).toBe('stray');
    expect(j.sweep(errAt(3.2))).toHaveLength(0);
    expect(j.sweep(errAt(3.3)).map((x) => x.pad)).toEqual([1]);
    expect(j.accuracy()).toBeCloseTo((1 + 0.75) / 3);
  });
  it('a relaxed chart keeps the beat and drops what is too close', () => {
    expect(simplify([n(0, 0), n(0.5, 1), n(1, 2), n(1.5, 3), n(3.5, 4)], 0.8).map((x) => x.beat)).toEqual([0, 1, 3.5]);
  });
  it('multiplier grows to four', () => { expect([0, 9, 10, 35, 500].map(multiplier)).toEqual([1, 1, 1.5, 2.5, 4]); });
});

describe('the plan', () => {
  it.each(SONGS.map((s) => [s.id] as const))('%s: everything is in order and in range', (id) => {
    const song = getSong(id), all = melodyOf(song).notes.length;
    for (const d of ['chill', 'normal', 'expert'] as const) {
      const p = planShow(song, d);
      expect(p.introTo).toBeLessThan(p.noise); expect(p.noise).toBeLessThan(p.build); expect(p.build).toBeLessThan(p.decide); expect(p.decide).toBeLessThan(p.mainTo);
      if (d !== 'chill') expect(p.notes).toHaveLength(all * song.passes.length); else expect(p.notes.length).toBeGreaterThan(p.main.beats * 0.2);
      for (const list of [p.notes, p.encoreNotes]) list.forEach((x, i) => { if (i) expect(x.beat).toBeGreaterThan(list[i - 1].beat); expect(x.pad).toBeLessThan(12); });
      expect(p.notes.at(-1)!.beat).toBeLessThan(p.noise);
      expect(p.encoreNotes[0].beat).toBeGreaterThan(p.decide); expect(p.encoreNotes.at(-1)!.beat).toBeLessThan(p.encoreTo);
      expect(p.cues.length).toBeGreaterThan(1); expect(p.holds.length).toBeGreaterThan(0); expect(p.builds.length).toBe(song.passes.length + 1);
      for (const c of p.cues) expect(planShow(song, 'normal').notes.some((x) => x.beat > c.beat && ((x.beat - c.beat) * 60) / song.bpm < 0.3), 'a hand is free for the cue at ' + c.beat).toBe(false);
      for (const s of [p.main, p.encore, p.bye]) for (const part of s.parts) for (const e of part.notes) { expect(e.t, part.id).toBeGreaterThanOrEqual(0); expect(e.t, part.id).toBeLessThan(s.beats * 96); expect(e.n).toBeGreaterThanOrEqual(24); expect(e.n).toBeLessThanOrEqual(100); }
      const seconds = ((p.main.beats * 60) / p.main.bpm + (p.encore.beats * 60) / p.encore.bpm) / RULES[d].rate;
      expect(seconds).toBeGreaterThan(60); expect(seconds).toBeLessThan(200);
    }
  });
});

describe('a show', () => {
  it.each(SONGS.map((s) => [s.id] as const))('%s: a good player earns three stars and the encore', (id) => {
    for (const d of ['chill', 'normal', 'expert'] as const) {
      const { r, show, events } = perform(id, d, { extras: true });
      expect(r).toMatchObject({ win: true, stars: 3 }); expect(show.encore).toBe(true); expect(show.misses).toBe(0); expect(show.finaleHit).toBe('perfect');
      expect(events.filter((e) => e.type === 'drop').every((e) => e.type === 'drop' && e.build.fill === 1)).toBe(true);
      expect(show.plan.cues.every((c) => c.done)).toBe(true);
    }
  });
  it('notes alone, without effects, still reach the encore', () => { for (const s of SONGS) expect(perform(s.id, 'normal', { extras: false }).show.encore, s.id).toBe(true); });
  it('doing nothing loses on normal and expert, and quickly', () => {
    for (const s of SONGS) for (const d of ['normal', 'expert'] as const) { const { r, show, events } = perform(s.id, d); expect(r.win).toBe(false); expect(events.some((e) => e.type === 'warning')).toBe(true); expect(show.beat).toBeLessThan(show.plan.noise); }
  });
  it('chill can not be lost', () => { for (const s of SONGS) { const { r, show } = perform(s.id, 'chill'); expect(r.win).toBe(true); expect(r.stars).toBe(1); expect(show.stopped).toBe(false); } });
  it('a clumsy player does badly', () => {
    for (const s of SONGS) { const { r } = perform(s.id, 'normal', { extras: false, skip: (i) => i % 3 === 0, late: (i) => (i % 5 === 0 ? 0.2 : 0.08) }); expect(r.stars, s.id).toBeLessThan(2); }
  });
  it('mashing one pad does not pay', () => { const { r } = perform('edinburgh', 'normal', { extras: false, pad: () => 0 }); expect(r.win).toBe(false); });
  it('without enough cheer there is a polite ending instead of an encore', () => {
    const { show, r } = perform('kyoto', 'normal', { extras: false, skip: (i) => i % 10 < 3 });
    expect(show.encore).toBe(false); expect(show.beat).toBeLessThan(show.plan.mainTo + 3 * show.plan.bar); expect(r.stars).toBeLessThan(3);
  });
  it('a full build doubles the points for a while', () => {
    const show = new Show(planShow(getSong('edinburgh'), 'normal'), 'normal'), b = show.plan.builds[0];
    show.update(b.from + 0.1, (x) => (b.from + 0.1 - x) * 0.001, false); show.turn(0.5); show.turn(-0.5);
    show.update(b.to, (x) => (b.to - x) * 0.001, false);
    expect(b.fill).toBe(1); expect(show.feverTo).toBeGreaterThan(b.to);
  });
  it('the encore line is above where the crowd starts', () => expect(new Show(planShow(getSong('paris'), 'normal'), 'normal').hype).toBeLessThan(ENCORE_AT));
});

describe('rehearsal', () => {
  it.each(SONGS.map((s) => [s.id] as const))('%s: the parts cover the tune exactly', (id) => {
    const s = getSong(id), parts = rehearsalParts(s);
    expect(parts.flatMap((p) => p.notes.map((x) => x.beat * 96))).toEqual(melodyOf(s).notes.map((x) => x.t));
    const song = rehearsalSong(s);
    for (const p of parts) { const cut = slice(song, p.start, p.end); expect(cut.beats).toBeCloseTo(p.end - p.start); for (const part of cut.parts) for (const e of part.notes) { expect(e.t).toBeGreaterThanOrEqual(0); expect(e.t).toBeLessThan(cut.beats * 96); } }
    expect(vamp(s).parts.length).toBeGreaterThan(2);
  });
  it('waits for the right pad, however long it takes', () => {
    const run = new WaitRun(rehearsalParts(getSong('edinburgh'))[0]), first = run.next!;
    for (let i = 0; i < 100; i++) run.advance(0.1);
    expect(run.pos).toBe(first.beat); expect(run.waiting).toBe(true);
    expect(run.hit(first.pad + 1)).toBe('wrong'); expect(run.hit(first.pad)).toBe('right');
    expect(run.hit(run.next!.pad)).toBe('early');
    while (!run.done) { run.advance(0.2); if (run.waiting) expect(run.hit(run.next!.pad)).toBe('right'); }
    expect(run.wrong).toBe(1); expect(run.part.notes.every((x) => x.state === 'perfect')).toBe(true);
  });
});
