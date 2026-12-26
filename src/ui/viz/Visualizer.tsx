/** Audio-reactive background. Fills its positioned parent. */
import { useEffect, useRef } from 'react';
import { useStore } from '../../store';
import { mountVisualizer } from './renderer';
import './viz.css';
export { captureVisualizer, getVisualizerCanvas, setPadAnchor, VISUALS } from './renderer';

export default function Visualizer() {
  const off = useStore((s) => s.settings.visual === 'off');
  const el = useRef<HTMLDivElement>(null);
  useEffect(() => (el.current && !off ? mountVisualizer(el.current) : undefined), [off]);
  return <div ref={el} className={'viz' + (off ? ' viz-off' : '')} aria-hidden="true" />;
}
