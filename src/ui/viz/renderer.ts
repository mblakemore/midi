/**
 * One canvas for the whole app. It renders while it is on screen or while someone holds it for video capture.
 *   const cap = captureVisualizer(); cap.canvas.captureStream(30); ... cap.release();
 */
import { engine } from '../../audio/engine';
import { bus } from '../../bus';
import { describeInstrument } from '../../instruments';
import { getState } from '../../store';
import type { VisualId } from '../../types';
import { reducedMotion } from '../common/motion';
import { toRgb } from '../common/color';
import { currentTheme } from '../shell/themes';
import { draw2d, type Hit } from './fallback2d';
import { HITS, SCENES, VERT } from './shaders';

export const VISUALS: { id: VisualId; name: string }[] = [
  { id: 'nebula', name: 'Nebula' }, { id: 'starfield', name: 'Warp' }, { id: 'ribbons', name: 'Ribbons' }, { id: 'bars', name: 'Equaliser' },
  { id: 'tunnel', name: 'Pad tunnel' }, { id: 'fireworks', name: 'Fireworks' }, { id: 'off', name: 'Off' },
];
type Prog = { p: WebGLProgram; u: (n: string) => WebGLUniformLocation | null };
const BINS = 128, IDLE_AFTER = 6000;

let canvas: HTMLCanvasElement | null = null;
let gl: WebGLRenderingContext | null = null;
let g2d: CanvasRenderingContext2D | null = null;
let progs = new Map<string, Prog | null>();
let raf = 0, holds = 0, last = 0, lastDraw = 0, lastActive = 0, travel = 0, quality = 1, slow = 0;
let host: HTMLElement | null = null;
let hits: Hit[] = [];
let anchor: ((pad: number) => { x: number; y: number } | null) | null = null;
let recentPad = { pad: -1, at: 0 };
const smooth = { bass: 0, mid: 0, high: 0, level: 0, beat: 0 };
const texData = new Uint8Array(BINS * 2).fill(0);
let freq = new Uint8Array(0), time = new Uint8Array(0);
let subs: (() => void)[] = [];

/** Where a pad is on screen, so light comes from the pad itself. Client pixel coordinates. */
export function setPadAnchor(fn: typeof anchor): () => void { anchor = fn; return () => { if (anchor === fn) anchor = null; }; }

function makeCanvas(): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.dataset.visualizer = ''; c.setAttribute('aria-hidden', 'true'); c.width = 1280; c.height = 720;
  gl = c.getContext('webgl', { alpha: false, antialias: false, powerPreference: 'low-power' });
  if (gl) {
    setupGl();
    // No graphics chip: begin small instead of stuttering through the first seconds.
    const info = gl.getExtension('WEBGL_debug_renderer_info');
    if (/swiftshader|llvmpipe|software|basic render/i.test(String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER)))) quality = 0.35;
    c.addEventListener('webglcontextlost', (e) => { e.preventDefault(); progs = new Map(); cancelAnimationFrame(raf); raf = 0; });
    c.addEventListener('webglcontextrestored', () => { setupGl(); wake(); });
  } else g2d = c.getContext('2d', { alpha: false });
  return c;
}
function setupGl(): void {
  if (!gl) return;
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  for (const [k, v] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
}
function program(id: string): Prog | null {
  const had = progs.get(id);
  if (had !== undefined || !gl) return had ?? null;
  const g = gl, p = g.createProgram();
  for (const [type, src] of [[g.VERTEX_SHADER, VERT], [g.FRAGMENT_SHADER, SCENES[id].frag]] as const) { const s = g.createShader(type) as WebGLShader; g.shaderSource(s, src); g.compileShader(s); g.attachShader(p, s); }
  g.bindAttribLocation(p, 0, 'p'); g.linkProgram(p);
  if (!g.getProgramParameter(p, g.LINK_STATUS)) {
    if (!g.isContextLost()) console.warn('Visual "' + id + '" is not supported on this graphics driver', g.getProgramInfoLog(p));
    progs.set(id, null); return null;
  }
  const cache = new Map<string, WebGLUniformLocation | null>();
  const made: Prog = { p, u: (n) => { if (!cache.has(n)) cache.set(n, g.getUniformLocation(p, n)); return cache.get(n) ?? null; } };
  progs.set(id, made); return made;
}

/** Pads always get a slot. The band is background: it may fill half the slots and shines much softer. */
function addHit(x: number, y: number, v: number, color: string, band = false): void {
  if (band && hits.filter((h) => h.band).length >= HITS / 2) return;
  hits.unshift({ x, y, v, color, age: 0, band }); hits.length = Math.min(hits.length, HITS); lastActive = performance.now();
}
function listen(): void {
  if (subs.length) return;
  subs = [
    bus.on('pad:down', (e) => {
      recentPad = { pad: e.pad, at: performance.now() };
      const color = getState().project.pads[e.pad]?.color ?? '#ffffff', at = anchor?.(e.pad), box = canvas?.getBoundingClientRect();
      if (at && box && box.height) addHit((at.x - box.left - box.width / 2) / box.height, -(at.y - box.top - box.height / 2) / box.height, 0.45 + 0.55 * e.velocity, color);
      else addHit(((e.pad % 4) - 1.5) * 0.2, (Math.floor((e.pad % 16) / 4) - 1.5) * 0.18, 0.45 + 0.55 * e.velocity, color);
    }),
    bus.on('voice', (e) => {
      if (performance.now() - recentPad.at < 60 && !e.trackId) return; // the pad hit already lit up
      const color = e.color ?? getState().project.tracks.find((t) => t.id === e.trackId)?.color ?? describeInstrument(e.instrumentId, getState().project).color;
      const ratio = canvas ? canvas.width / canvas.height : 1.6, spread = (((e.note * 7) % 24) / 24 - 0.5) * 0.9;
      addHit(spread * ratio, -0.3 + ((e.note - 30) / 60) * 0.55, e.velocity * (getState().settings.visual === 'fireworks' ? 0.6 : 0.2), color, true);
    }),
    bus.on('beat', (e) => { smooth.beat = e.beat === 0 ? 1 : 0.6; lastActive = performance.now(); }),
  ];
}

function analyse(dt: number): void {
  const a = engine.analyser;
  let bass = 0, mid = 0, high = 0, level = 0;
  if (a) {
    if (freq.length !== a.frequencyBinCount) { freq = new Uint8Array(a.frequencyBinCount); time = new Uint8Array(a.fftSize); }
    a.getByteFrequencyData(freq); a.getByteTimeDomainData(time);
    const n = freq.length;
    for (let i = 0; i < BINS; i++) {
      const from = Math.floor(n * 0.75 * (i / BINS) ** 2), to = Math.max(from + 1, Math.floor(n * 0.75 * ((i + 1) / BINS) ** 2));
      let v = 0; for (let k = from; k < to; k++) v = Math.max(v, freq[k]);
      texData[i] = Math.max(v, texData[i] * Math.exp(-dt * 7));
      texData[BINS + i] = time[Math.floor((i / BINS) * Math.min(time.length, 1024))];
      if (i < 20) bass += v / 20; else if (i < 70) mid += v / 50; else high += v / 58;
    }
    bass /= 255; mid /= 255; high /= 255;
    for (let i = 0; i < time.length; i += 8) level = Math.max(level, Math.abs(time[i] - 128) / 128);
    if (level > 0.01) lastActive = performance.now();
  } else for (let i = 0; i < BINS; i++) texData[BINS + i] = 128;
  const ease = (k: 'bass' | 'mid' | 'high' | 'level', v: number) => { smooth[k] += (v - smooth[k]) * (1 - Math.exp(-dt * (v > smooth[k] ? 22 : 5))); };
  ease('bass', bass ** 1.6); ease('mid', mid ** 1.4); ease('high', high ** 1.2); ease('level', level);
  smooth.beat *= Math.exp(-dt * 5);
}

function resize(scene: string): void {
  if (!canvas) return;
  const box = host?.getBoundingClientRect(), dpr = Math.min(devicePixelRatio || 1, 1.5), k = holds ? 1 : (gl ? SCENES[scene]?.scale ?? 1 : 1) * quality * dpr;
  const w = holds || !box ? 1280 : Math.max(160, Math.round(box.width * k)), h = holds || !box ? 720 : Math.max(160, Math.round(box.height * k));
  if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
}

function frame(now: number): void {
  raf = requestAnimationFrame(frame);
  if (!canvas || document.hidden) { last = now; return; }
  const calm = reducedMotion();
  // Nothing is sounding: half the frame rate is plenty for a slow drift.
  if (!holds && now - lastActive > IDLE_AFTER && now - lastDraw < 30) return;
  const gap = now - last, dt = Math.min(0.1, gap / 1000); last = now; lastDraw = now;
  // Count slow time rather than slow frames, so the worst machines get help first.
  if (!holds && gap > 30 && now - lastActive < IDLE_AFTER) { slow += Math.min(gap, 500) / 33; if (slow > 45 && quality > 0.2) { quality *= gap > 90 ? 0.5 : 0.75; slow = 0; } } else slow = Math.max(0, slow - 0.5);
  analyse(dt);
  const settings = getState().settings, theme = currentTheme(), scene = settings.visual === 'off' ? 'nebula' : settings.visual;
  travel += dt * (calm ? 0.2 : 1 + smooth.bass * 2.2 + smooth.level * 0.8);
  for (const h of hits) h.age += dt * (calm ? 1.6 : 1);
  hits = hits.filter((h) => h.age < 2.5);
  resize(scene);
  const strength = settings.visualIntensity * (theme.id === 'contrast' ? 0.35 : 1); // that theme is about legibility
  const soft = calm ? 0.35 : 1, light = theme.dark ? 0 : 1, bg = theme.vars.bg ?? '#0b0a1a';
  const prog = gl ? program(scene) : null;
  if (gl && prog) {
    const { u } = prog, f = (n: string, v: number) => gl?.uniform1f(u(n), v), rgb = (c: string) => toRgb(c).map((v) => v / 255);
    gl.viewport(0, 0, canvas.width, canvas.height); gl.useProgram(prog.p);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texImage2D(gl.TEXTURE_2D, 0, gl.LUMINANCE, BINS, 2, 0, gl.LUMINANCE, gl.UNSIGNED_BYTE, texData);
    gl.uniform2f(u('uRes'), canvas.width, canvas.height);
    f('uT', calm ? travel : (now / 1000) % 3600); f('uTravel', travel); f('uBass', smooth.bass * soft); f('uMid', smooth.mid * soft); f('uHigh', smooth.high * soft); f('uLevel', smooth.level * soft); f('uBeat', smooth.beat * soft); f('uInt', strength); f('uLight', light);
    gl.uniform3fv(u('uBg'), rgb(bg)); gl.uniform3fv(u('uC'), Array.from({ length: 5 }, (_, i) => rgb(theme.viz[i % theme.viz.length])).flat());
    const pos = new Float32Array(HITS * 4), col = new Float32Array(HITS * 3);
    for (let i = 0; i < HITS; i++) { const h = hits[i]; pos.set(h ? [h.x, h.y, h.age, h.v * soft] : [0, 0, 9, 0], i * 4); if (h) col.set(rgb(h.color), i * 3); }
    gl.uniform4fv(u('uHit'), pos); gl.uniform3fv(u('uHitC'), col);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  } else if (g2d) {
    draw2d(g2d, scene, { t: now / 1000, travel, bass: smooth.bass * soft, mid: smooth.mid * soft, level: smooth.level * soft, beat: smooth.beat * soft, intensity: 0.45 + 0.55 * strength, bg, colors: theme.viz, light: !!light, hits, spectrum: texData.subarray(0, BINS), wave: texData.subarray(BINS) });
  }
}
function wake(): void {
  if (raf || (!host && !holds)) return;
  listen(); last = lastActive = performance.now(); raf = requestAnimationFrame(frame);
}
function rest(): void {
  if (host || holds) return;
  cancelAnimationFrame(raf); raf = 0; subs.forEach((off) => off()); subs = []; hits = [];
}

/** Put the canvas inside an element. Returns a function that takes it out again. */
export function mountVisualizer(el: HTMLElement): () => void {
  canvas ??= makeCanvas(); host = el; el.append(canvas); wake();
  return () => { if (host === el) { host = null; canvas?.remove(); rest(); } };
}
/** Keep the visuals running at 1280x720 for recording, whichever screen is open. */
export function captureVisualizer(): { canvas: HTMLCanvasElement; release: () => void } {
  canvas ??= makeCanvas(); holds++; wake();
  let held = true;
  return { canvas, release: () => { if (held) { held = false; holds--; rest(); } } };
}
/** The live canvas, or null when visuals have never been shown. Prefer captureVisualizer for recording. */
export const getVisualizerCanvas = (): HTMLCanvasElement | null => canvas;
