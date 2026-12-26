/** Stars, best scores and lesson preferences. Kept per browser, separate from projects. */
import { create } from 'zustand';
import { LESSONS } from './lessons';

export interface LessonRecord { stars: 0 | 1 | 2 | 3; best: number; plays: number }
export interface LearnPrefs { calibration: number; backing: number; metronome: boolean }
interface Saved { lessons: Record<string, LessonRecord>; prefs: LearnPrefs }
const KEY = 'starjam.learn.v1';
const DEFAULT_PREFS: LearnPrefs = { calibration: 0, backing: 1, metronome: false };
const num = (v: unknown, min: number, max: number, fallback: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fallback);

/** Anything could be in storage, so only well-formed values get through. */
export function parseProgress(raw: string | null): Saved {
  const out: Saved = { lessons: {}, prefs: { ...DEFAULT_PREFS } };
  try {
    const data = JSON.parse(raw ?? '{}') as Partial<Saved> | null;
    for (const { id } of LESSONS) {
      const r = data?.lessons?.[id];
      if (r) out.lessons[id] = { stars: Math.round(num(r.stars, 0, 3, 0)) as LessonRecord['stars'], best: num(r.best, 0, 1e7, 0), plays: num(r.plays, 0, 1e6, 0) };
    }
    out.prefs = { calibration: num(data?.prefs?.calibration, -0.3, 0.3, 0), backing: num(data?.prefs?.backing, 0, 1.5, 1), metronome: data?.prefs?.metronome === true };
  } catch { /* unreadable: start fresh */ }
  return out;
}
const read = () => { try { return localStorage.getItem(KEY); } catch { return null; } };

interface LearnState extends Saved {
  record(id: string, stars: LessonRecord['stars'], points: number): { newBest: boolean; moreStars: boolean };
  setPrefs(p: Partial<LearnPrefs>): void;
}
export const useLearn = create<LearnState>()((set, get) => {
  const save = () => { const { lessons, prefs } = get(); try { localStorage.setItem(KEY, JSON.stringify({ lessons, prefs })); } catch { /* storage full or blocked: progress lasts for this visit */ } };
  return {
    ...parseProgress(read()),
    record(id, stars, points) {
      const old = get().lessons[id] ?? { stars: 0, best: 0, plays: 0 };
      set((s) => ({ lessons: { ...s.lessons, [id]: { stars: Math.max(old.stars, stars) as LessonRecord['stars'], best: Math.max(old.best, points), plays: old.plays + 1 } } }));
      save();
      return { newBest: points > old.best && old.plays > 0, moreStars: stars > old.stars };
    },
    setPrefs(p) { set((s) => ({ prefs: { ...s.prefs, ...p } })); save(); },
  };
});

export const totalStars = (lessons: Record<string, LessonRecord>): number => LESSONS.reduce((n, l) => n + (lessons[l.id]?.stars ?? 0), 0);
/** The first lesson, in map order, that has no star yet; when all have one, the first below three. */
export const suggested = (lessons: Record<string, LessonRecord>) =>
  LESSONS.find((l) => !lessons[l.id]?.stars) ?? LESSONS.find((l) => (lessons[l.id]?.stars ?? 0) < 3) ?? LESSONS[0];
