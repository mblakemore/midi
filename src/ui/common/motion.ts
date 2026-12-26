import { useEffect, useState } from 'react';
import { getState, useStore } from '../../store';

const query = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null;
const resolve = (s: 'auto' | 'on' | 'off') => (s === 'auto' ? !!query?.matches : s === 'on');

/** True when movement should be kept to a minimum: the app setting first, then the system preference. */
export const reducedMotion = (): boolean => resolve(getState().settings.reducedMotion);

export function useReducedMotion(): boolean {
  const setting = useStore((s) => s.settings.reducedMotion);
  const [, bump] = useState(0);
  useEffect(() => {
    const fn = () => bump((n) => n + 1);
    query?.addEventListener('change', fn);
    return () => query?.removeEventListener('change', fn);
  }, []);
  return resolve(setting);
}

/** Runs fn on every animation frame while mounted. Keep it cheap and write to refs, not state. */
export function useFrame(fn: (now: number) => void, active = true): void {
  useEffect(() => {
    if (!active) return;
    let id = requestAnimationFrame(function tick(now) { fn(now); id = requestAnimationFrame(tick); });
    return () => cancelAnimationFrame(id);
  });
}
