/** Visualiser video: plays the music for real and films a canvas made of the live visuals, the pads and the title. */
import { engine } from '../../audio/engine';
import { bus } from '../../bus';
import { describePad } from '../../input/perform';
import { transport } from '../../seq/transport';
import { flattenProject, type FlattenOptions } from '../../seq/flatten';
import { getState } from '../../store';
import { captureVisualizer } from '../viz/Visualizer';

export type Shape = 'wide' | 'tall' | 'square';
export const SHAPES: Record<Shape, { label: string; w: number; h: number }> = {
  wide: { label: 'Wide 16:9', w: 1280, h: 720 }, tall: { label: 'Tall 9:16', w: 720, h: 1280 }, square: { label: 'Square', w: 1080, h: 1080 },
};
const TYPES = ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm', 'video/mp4'];
export const videoType = (): string | null =>
  typeof MediaRecorder === 'undefined' || !('captureStream' in HTMLCanvasElement.prototype) ? null : TYPES.find((t) => MediaRecorder.isTypeSupported(t)) ?? null;

const RING_OUT = 1.5;

export interface Filming { canvas: HTMLCanvasElement; /** Resolves with the video, or null when cancelled. */ done: Promise<Blob | null>; finish: () => void; cancel: () => void }

export async function filmProject(o: { shape: Shape; flatten: FlattenOptions; onProgress: (f: number) => void }): Promise<Filming> {
  const type = videoType();
  if (!type) throw new Error('This browser cannot record video. Chrome, Edge and Firefox can.');
  await engine.init();
  const sound = engine.stream();
  if (!sound) throw new Error('Sound is not running yet. Press start first.');
  const { w, h } = SHAPES[o.shape], canvas = Object.assign(document.createElement('canvas'), { width: w, height: h });
  const g = canvas.getContext('2d') as CanvasRenderingContext2D;
  const before = { songMode: getState().songMode, patternId: getState().patternId };
  transport.stop();
  getState().set({ songMode: o.flatten.mode === 'song', ...(o.flatten.patternId && { patternId: o.flatten.patternId }) });
  const project = getState().project, { duration } = flattenProject(project, o.flatten);
  const visuals = captureVisualizer(), pads = project.pads.slice(0, 16).map((p) => ({ ...describePad(p), color: p.color, action: p.action, glow: 0 }));
  const font = getComputedStyle(document.documentElement).getPropertyValue('--font-display') || 'sans-serif';
  const back = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim() || '#0b0a1a';

  const light = (i: number, v: number) => { const p = pads[i]; if (p) p.glow = Math.max(p.glow, v); };
  const offs = [
    bus.on('pad:down', (e) => { if (e.pad < 16) light(e.pad, 1); }),
    // Notes from the song light the pad that makes the same sound, or else a steady stand-in.
    bus.on('voice', (v) => {
      const at = pads.findIndex(({ action: a }) => 'instrumentId' in a && a.instrumentId === v.instrumentId && ('note' in a ? a.note : 60) === v.note);
      light(at >= 0 ? at : v.instrumentId.startsWith('kit:') ? v.note - 36 : v.note % 16, 0.35 + v.velocity * 0.65);
    }),
  ];

  let raf = 0, started = 0, stoppedAt = 0, last = performance.now(), over = false;
  const box = o.shape === 'wide' ? { x: 700, y: 110, s: 500 } : o.shape === 'tall' ? { x: 79, y: 560, s: 580 } : { x: 256, y: 380, s: 580 };
  const draw = (now: number) => {
    raf = requestAnimationFrame(draw);
    const dt = Math.min(0.1, (now - last) / 1000); last = now;
    g.fillStyle = back; g.fillRect(0, 0, w, h);
    const v = visuals.canvas, k = Math.max(w / v.width, h / v.height);
    if (v.width && getState().settings.visual !== 'off') g.drawImage(v, (w - v.width * k) / 2, (h - v.height * k) / 2, v.width * k, v.height * k);
    const shade = g.createLinearGradient(0, 0, 0, h);
    shade.addColorStop(0, back + '66'); shade.addColorStop(1, back + 'b3');
    g.fillStyle = shade; g.fillRect(0, 0, w, h);
    const cell = box.s / 4, size = cell * 0.88;
    pads.forEach((p, i) => {
      p.glow *= Math.exp(-dt * 7);
      const x = box.x + (i % 4) * cell, y = box.y + (3 - Math.floor(i / 4)) * cell;
      g.save();
      g.beginPath(); g.roundRect(x, y, size, size, size * 0.16);
      g.fillStyle = '#0c0a18'; g.globalAlpha = 0.72; g.fill();
      g.shadowColor = p.color; g.shadowBlur = 8 + p.glow * 46;
      g.fillStyle = p.color; g.globalAlpha = 0.12 + p.glow * 0.8; g.fill();
      g.globalAlpha = 0.65 + p.glow * 0.35; g.lineWidth = 3; g.strokeStyle = p.color; g.stroke();
      g.restore();
      g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = size * (0.36 + p.glow * 0.08) + 'px ' + font;
      g.fillStyle = '#ffffff'; g.fillText(p.emoji, x + size / 2, y + size / 2);
    });
    const tx = o.shape === 'wide' ? 80 : w / 2, ty = o.shape === 'wide' ? h / 2 - 30 : box.y / 2 + 14;
    g.textAlign = o.shape === 'wide' ? 'left' : 'center'; g.textBaseline = 'middle'; g.fillStyle = '#ffffff';
    g.shadowColor = '#000000'; g.shadowBlur = 24;
    g.font = '90px ' + font; g.fillText(project.emoji, tx, ty - 80);
    const room = o.shape === 'wide' ? 560 : w - 120;
    let px = 68; do { g.font = '800 ' + px + 'px ' + font; px -= 3; } while (px > 22 && g.measureText(project.name).width > room);
    g.fillText(project.name, tx, ty + 24);
    g.font = '600 26px ' + font; g.globalAlpha = 0.8; g.fillText(Math.round(project.bpm) + ' BPM, made with StarJam', tx, ty + 84);
    g.globalAlpha = 1; g.shadowBlur = 0;
    if (started && !stoppedAt) {
      const t = engine.now() - started;
      o.onProgress(Math.min(1, t / duration));
      if (t >= duration || !getState().playing) { transport.stop(); stoppedAt = engine.now(); }
    } else if (stoppedAt && engine.now() - stoppedAt >= RING_OUT) finish();
  };
  raf = requestAnimationFrame(draw);

  const picture = canvas.captureStream(30);
  const media = new MediaRecorder(new MediaStream([...picture.getVideoTracks(), ...sound.getAudioTracks()]), { mimeType: type, videoBitsPerSecond: 8_000_000, audioBitsPerSecond: 192_000 });
  const chunks: Blob[] = [];
  media.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
  let cancelled = false;
  const clean = () => {
    if (over) return;
    over = true;
    cancelAnimationFrame(raf); offs.forEach((off) => off()); visuals.release(); transport.stop();
    picture.getTracks().forEach((t) => t.stop());
    getState().set({ songMode: before.songMode, ...(getState().project.patterns.some((p) => p.id === before.patternId) && { patternId: before.patternId }) });
  };
  const finish = () => { if (media.state !== 'inactive') media.stop(); };
  const done = new Promise<Blob | null>((resolve, reject) => {
    media.onstop = () => { clean(); resolve(cancelled ? null : new Blob(chunks, { type: type.split(';')[0] })); };
    media.onerror = () => { clean(); reject(new Error('The video could not be recorded.')); };
  });
  media.start(1000);
  transport.play();
  started = engine.now();
  return { canvas, done, finish, cancel: () => { cancelled = true; finish(); } };
}
