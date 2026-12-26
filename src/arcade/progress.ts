/** Stars, scores, achievements and tickets. Kept in this browser. */
import { create } from 'zustand';
import { makeRng } from '../music/rng';
import { ARCADE } from './registry';
import type { Difficulty, GameMeta, Result, Stars } from './types';

export interface Score { name: string; score: number; at: number }
export interface LevelRecord { stars: Stars; plays: number; wins: number; scores: Score[] }
export interface ArcadePrefs { difficulty: Difficulty; captions: boolean; openAll: boolean; name: string; bigLegend: boolean }
export interface ArcadeSave { levels: Record<string, LevelRecord>; achievements: Record<string, number>; tickets: number; daily: Record<string, number>; prefs: ArcadePrefs }
const KEY = 'starjam.arcade.v1', TOP = 5;
export const levelKey = (game: string, level: string): string => game + '/' + level;

const num = (v: unknown, lo: number, hi: number, fallback: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : fallback);
const obj = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? v as Record<string, unknown> : {});
export const cleanName = (v: unknown): string => (typeof v === 'string' ? v.toUpperCase().replace(/[^A-Z0-9 ★♥]/g, '').trim().slice(0, 3) : '') || 'YOU';

/** Anything can be in storage; only well-formed values get through. */
export function parseArcade(raw: string | null): ArcadeSave {
  let data: Record<string, unknown> = {};
  try { data = obj(JSON.parse(raw ?? '{}')); } catch { /* start fresh */ }
  const levels: ArcadeSave['levels'] = {}, achievements: ArcadeSave['achievements'] = {}, daily: ArcadeSave['daily'] = {};
  const savedLevels = obj(data.levels), savedAch = obj(data.achievements), prefs = obj(data.prefs);
  for (const g of ARCADE) {
    for (const l of g.levels) {
      const k = levelKey(g.id, l.id);
      if (!savedLevels[k]) continue;
      const r = obj(savedLevels[k]);
      const scores = (Array.isArray(r.scores) ? r.scores : []).map(obj).filter((s) => typeof s.score === 'number' && Number.isFinite(s.score))
        .map((s) => ({ name: cleanName(s.name), score: num(s.score, 0, 1e9, 0), at: num(s.at, 0, 1e14, 0) })).sort((a, b) => b.score - a.score).slice(0, TOP);
      levels[k] = { stars: Math.round(num(r.stars, 0, 3, 0)) as Stars, plays: num(r.plays, 0, 1e6, 0), wins: num(r.wins, 0, 1e6, 0), scores };
    }
    for (const a of g.achievements) { const k = levelKey(g.id, a.id); if (savedAch[k]) achievements[k] = num(savedAch[k], 1, 1e14, 1); }
  }
  for (const [k, v] of Object.entries(obj(data.daily)).slice(-60)) if (/^\d{4}-\d\d-\d\d$/.test(k)) daily[k] = num(v, 0, 1e9, 0);
  return {
    levels, achievements, daily, tickets: Math.round(num(data.tickets, 0, 1e7, 0)),
    prefs: { difficulty: (['chill', 'normal', 'expert'] as const).find((d) => d === prefs.difficulty) ?? 'normal', captions: prefs.captions !== false, openAll: prefs.openAll === true, name: cleanName(prefs.name), bigLegend: prefs.bigLegend === true },
  };
}
const read = () => { try { return localStorage.getItem(KEY); } catch { return null; } };

export interface Recorded { newBest: boolean; moreStars: boolean; tickets: number; rank: number | null; opened: string | null }
interface ArcadeState extends ArcadeSave {
  record(game: GameMeta, level: string, difficulty: Difficulty, r: Result, day?: string | null): Recorded;
  /** Change the initials on a score that was just made. */
  sign(game: string, level: string, score: number, name: string): void;
  achieve(game: string, id: string): boolean;
  setPrefs(p: Partial<ArcadePrefs>): void;
}
export const useArcade = create<ArcadeState>()((set, get) => {
  const save = () => { const { levels, achievements, tickets, daily, prefs } = get(); try { localStorage.setItem(KEY, JSON.stringify({ levels, achievements, tickets, daily, prefs })); } catch { /* kept for this visit */ } };
  return {
    ...parseArcade(read()),
    record(game, level, difficulty, r, day) {
      const k = levelKey(game.id, level), old = get().levels[k] ?? { stars: 0, plays: 0, wins: 0, scores: [] };
      const score = Math.max(0, Math.round(r.score)), entry: Score = { name: get().prefs.name, score, at: Date.now() };
      const scores = score > 0 ? [...old.scores, entry].sort((a, b) => b.score - a.score || a.at - b.at).slice(0, TOP) : old.scores;
      const index = scores.indexOf(entry), stars = Math.max(old.stars, r.stars) as Stars;
      const tickets = Math.round((5 + r.stars * 10 + Math.max(0, r.stars - old.stars) * 15) * (difficulty === 'expert' ? 1.5 : 1)) + (day && get().daily[day] === undefined ? 50 : 0);
      const next = game.levels[game.levels.findIndex((l) => l.id === level) + 1];
      const opened = r.stars > 0 && old.stars === 0 && next && !next.extra ? next.id : null;
      set((s) => ({ levels: { ...s.levels, [k]: { stars, plays: old.plays + 1, wins: old.wins + (r.win ? 1 : 0), scores } }, tickets: s.tickets + tickets, daily: day ? { ...s.daily, [day]: Math.max(score, s.daily[day] ?? 0) } : s.daily }));
      save();
      return { newBest: index === 0 && old.scores.length > 0, moreStars: r.stars > old.stars, tickets, rank: index < 0 ? null : index + 1, opened };
    },
    sign(game, level, score, name) {
      const k = levelKey(game, level), rec = get().levels[k];
      if (!rec) return;
      const last = rec.scores.filter((s) => s.score === Math.round(score)).sort((a, b) => b.at - a.at)[0], clean = cleanName(name);
      set((s) => ({ levels: { ...s.levels, [k]: { ...rec, scores: rec.scores.map((x) => (x === last ? { ...x, name: clean } : x)) } }, prefs: { ...s.prefs, name: clean } }));
      save();
    },
    achieve(game, id) {
      const k = levelKey(game, id);
      if (get().achievements[k]) return false;
      set((s) => ({ achievements: { ...s.achievements, [k]: Date.now() }, tickets: s.tickets + 25 }));
      save();
      return true;
    },
    setPrefs(p) { set((s) => ({ prefs: { ...s.prefs, ...p } })); save(); },
  };
});

export function isOpen(s: Pick<ArcadeSave, 'levels' | 'prefs'>, game: GameMeta, level: string): boolean {
  const i = game.levels.findIndex((l) => l.id === level);
  if (i <= 0 || s.prefs.openAll || game.levels[i].extra) return i >= 0;
  return (s.levels[levelKey(game.id, game.levels[i - 1].id)]?.stars ?? 0) > 0;
}
export const gameStars = (s: Pick<ArcadeSave, 'levels'>, game: GameMeta): number => game.levels.reduce((n, l) => n + (s.levels[levelKey(game.id, l.id)]?.stars ?? 0), 0);

/** Local calendar day, for example 2026-12-26. */
export const today = (d = new Date()): string => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
/** The same challenge for everyone on a given day. */
export function dailyChallenge(day: string): { game: GameMeta; level: string; seed: number } {
  const seed = [...day].reduce((n, c) => Math.imul(n, 31) + c.charCodeAt(0) | 0, 7) >>> 0, rng = makeRng(seed, 'daily');
  const game = rng.pick(ARCADE);
  return { game, level: rng.pick(game.levels.filter((l) => !l.extra).slice(0, 3)).id, seed };
}
