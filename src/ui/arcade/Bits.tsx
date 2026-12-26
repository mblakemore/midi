/** Small drawings used all over the arcade. */
import { useEffect, useRef } from 'react';
import type { GameMeta, Stars as Count } from '../../arcade/types';
import { useFrame, useReducedMotion } from '../common';

/** Live cabinet art. Draws only while it can be seen, slowly unless it has the focus, and holds still with reduced motion. */
export function Poster({ game, focus = false, className }: { game: GameMeta; focus?: boolean; className?: string }) {
  const canvas = useRef<HTMLCanvasElement>(null), calm = useReducedMotion();
  const s = useRef({ seen: true, w: 0, h: 0, next: 0, cost: 0, broken: false, stale: true });
  useEffect(() => {
    const c = canvas.current!, m = s.current;
    const io = new IntersectionObserver(([e]) => { m.seen = e.isIntersecting; }, { rootMargin: '60px' });
    const ro = new ResizeObserver(() => { const r = c.getBoundingClientRect(); if (r.width !== m.w || r.height !== m.h) { m.w = r.width; m.h = r.height; m.stale = true; } });
    io.observe(c); ro.observe(c);
    return () => { io.disconnect(); ro.disconnect(); };
  }, []);
  useEffect(() => { s.current.stale = true; }, [calm, game]);
  useFrame((now) => {
    const m = s.current, c = canvas.current;
    if (!c || !m.seen || m.broken || m.w < 2 || (calm && !m.stale) || (!m.stale && now < m.next)) return;
    const k = Math.min(focus ? 2 : 1.5, devicePixelRatio || 1), W = Math.round(m.w * k), H = Math.round(m.h * k), g = c.getContext('2d');
    if (!g) return;
    if (c.width !== W || c.height !== H) { c.width = W; c.height = H; }
    const begin = performance.now();
    g.save(); g.setTransform(k, 0, 0, k, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; g.clearRect(0, 0, m.w, m.h);
    try { game.poster(g, m.w, m.h, calm ? 2.4 : now / 1000); } catch (e) { m.broken = true; console.error('Poster of ' + game.id + ' failed', e); }
    g.restore();
    m.cost += (performance.now() - begin - m.cost) * 0.2; m.stale = false;
    // A costly drawing gets fewer turns, so that ten of them never slow the hall down.
    m.next = now + (focus ? 0 : 90 + m.cost * 25);
  });
  return <canvas ref={canvas} className={className} aria-hidden="true" />;
}
const STAR = 'M12 1.8l3.05 6.5 7.15.85-5.3 4.9 1.4 7.05L12 17.6l-6.3 3.5 1.4-7.05-5.3-4.9 7.15-.85z';
export const StarShape = ({ className }: { className?: string }) => <svg className={className} viewBox="0 0 24 24" aria-hidden="true"><path d={STAR} fill="currentColor" strokeLinejoin="round" /></svg>;
export const Stars = ({ n, className }: { n: Count; className?: string }) => <span className={'hub-stars ' + (className ?? '')} role="img" aria-label={n + ' of 3 stars'}>{[1, 2, 3].map((i) => <StarShape key={i} className={i <= n ? 'on' : ''} />)}</span>;
export const Ticket = () => <svg className="hub-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 7.5A1.5 1.5 0 0 1 4.5 6h15A1.5 1.5 0 0 1 21 7.5V10a2 2 0 0 0 0 4v2.5A1.5 1.5 0 0 1 19.5 18h-15A1.5 1.5 0 0 1 3 16.5V14a2 2 0 0 0 0-4z" fill="currentColor" /><path d="M14.5 8.2v7.6" stroke="#1a1030" strokeWidth="1.7" strokeDasharray="1.8 1.7" /></svg>;
export const Lock = () => <svg className="hub-ico" viewBox="0 0 24 24" aria-hidden="true"><rect x="4.5" y="10.5" width="15" height="10.5" rx="2.5" fill="currentColor" /><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" fill="none" stroke="currentColor" strokeWidth="2.4" /></svg>;
/** The cup on the trophy shelf. */
export const Cup = ({ won, emoji }: { won: boolean; emoji?: string }) => (
  <span className={'hub-cup' + (won ? ' won' : '')}><svg viewBox="0 0 48 52" aria-hidden="true">
    <path className="ears" d="M11 9H4c0 9 4 14 10 15M37 9h7c0 9-4 14-10 15" fill="none" strokeWidth="3.6" strokeLinecap="round" /><path className="bowl" d="M10 4h28c0 15-4 25-14 27C14 29 10 19 10 4z" /><path className="stem" d="M21.5 30h5l1.5 8h-8zM14 38h20v4.5H14z" /><path className="foot" d="M11 42.5h26V49H11z" /><path className="shine" d="M15 8c.5 8 2 13 5 16" fill="none" strokeWidth="2.6" strokeLinecap="round" /></svg>
    {won ? <span aria-hidden="true">{emoji}</span> : <span className="lock"><Lock /></span>}</span>
);
/** Which pad it is: the 4 by 4 with one lit, and its number. */
export const PadMark = ({ pad, pads }: { pad?: number; pads?: number[] }) => {
  const on = pads ?? (pad === undefined ? [] : [pad]);
  return <span className="hub-mark" title={'Pad ' + on.map((p) => p + 1).join(' or ')}><i aria-hidden="true">{[12, 13, 14, 15, 8, 9, 10, 11, 4, 5, 6, 7, 0, 1, 2, 3].map((p) => <b key={p} className={on.includes(p) ? 'on' : ''} />)}</i><span>Pad {on[0] + 1}</span></span>;
};
