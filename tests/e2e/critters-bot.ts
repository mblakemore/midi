/** Plays Critter Grid through the MIDI input. Goes into the page as text, so it uses nothing from outside itself. */
import type { Io } from './arcade';

export interface Skill { /** Share of critters it misses, 0..1. */ slip: number; /** Seconds before it reacts. */ delay: number }
export const GOOD: Skill = { slip: 0, delay: 0.15 };
export const bot = (io: Io, skill: Skill): void => {
  const { s, time, mem } = io, wait = (key: string, seconds: number) => { if (time < (mem[key] ?? 0)) return false; mem[key] = time + seconds; return true; };
  mem.seen ??= {};
  if (s.party && s.party.state !== 'turn') { if (wait('party', 1.2)) io.hit(s.party.state === 'join' ? 2 : 5); return; }
  if (s.bell && wait('bell', 1)) io.button('A');
  if (s.duel && s.duel.act !== 'raid') {
    if (s.duel.want !== null && s.duel.song >= s.duel.due - 0.05 && wait('duel', 0.12)) io.hit(Math.random() < skill.slip * 0.4 ? (s.duel.want === 5 ? 6 : 5) : s.duel.want);
    return;
  }
  for (const c of s.critters) {
    if (c.kind === 'baby' || c.state !== 'up') continue;
    const seen = (mem.seen[c.id] ??= { t: time, skip: Math.random() < skill.slip });
    if (seen.skip || time < seen.t + skill.delay) continue;
    if (c.kind === 'frog' && Math.abs(s.beat - Math.round(s.beat)) > 0.09) continue;
    if (wait('hit' + c.id + ':' + c.knocks, 0.4)) io.hit(c.pad, 100, c.kind === 'pig' ? 800 : 40);
  }
};
