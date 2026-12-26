/** Where the road runs in space. Sampled per beat, so a place on the road is a moment in the song. */
import * as THREE from 'three';
import type { Rng } from '../../../music/rng';
import type { Chart } from './logic';
import type { Track } from './tracks';

export const LANE = 3.4, HALF = LANE * 2 + 0.7;
const PER = 8;
export interface Frame { p: THREE.Vector3; t: THREE.Vector3; r: THREE.Vector3; u: THREE.Vector3; bend: number }
export const makeFrame = (): Frame => ({ p: new THREE.Vector3(), t: new THREE.Vector3(), r: new THREE.Vector3(), u: new THREE.Vector3(), bend: 0 });

export class RoadPath {
  readonly beats: number; low = 0;
  private px: Float32Array; private py: Float32Array; private pz: Float32Array; private angle: Float32Array; private curve: Float32Array;
  constructor(chart: Chart, track: Track, rng: Rng) {
    this.beats = chart.sections.at(-1)!.to + 100;
    const n = (this.beats + 12) * PER, step = track.unit / PER, a = rng.range(0, 6), b = rng.range(0, 6), scenery = track.look.scenery;
    this.px = new Float32Array(n); this.py = new Float32Array(n); this.pz = new Float32Array(n); this.angle = new Float32Array(n); this.curve = new Float32Array(n);
    const lift = new Float32Array(n); let level = 0;
    // The bass lifts the road: drops ride high, breaks sink.
    for (let i = 0; i < n; i++) {
      const beat = i / PER, s = chart.sections.find((x) => beat >= x.from && beat < x.to), high = s?.kind === 'drop' || s?.kind === 'drop2' ? 16 : s?.kind === 'build' || s?.kind === 'build2' ? 6 : s?.kind === 'break' ? -3 : 0;
      level += (high - level) * 0.012; lift[i] = level + (scenery === 'sky' ? beat * 0.42 : 0);
    }
    let x = 0, z = 0, angle = 0, curve = 0;
    for (let i = 0; i < n; i++) {
      const beat = i / PER, bend = chart.bends.find((w) => beat >= w.from - 0.2 && beat < w.to - 0.2);
      const want = bend ? bend.dir * 0.27 : Math.sin(beat * 0.21 + a) * 0.05 - angle * 0.09;
      curve += (want - curve) * 0.16;
      angle += curve / PER;
      if (Math.abs(angle) > 1.15) angle *= 0.985;
      const y = lift[i] + (Math.sin(beat * 0.23 + b) * 3.4 + Math.sin(beat * 0.097 + a) * 3.2) * Math.min(1, beat / 8);
      this.px[i] = x; this.py[i] = y; this.pz[i] = z; this.angle[i] = angle; this.curve[i] = curve;
      x += Math.sin(angle) * step; z -= Math.cos(angle) * step;
    }
    this.low = Math.min(...this.py);
  }
  at(beat: number, out: Frame): Frame {
    const f = Math.min(this.px.length - 3, Math.max(0, beat * PER)), i = Math.floor(f), k = f - i, mix = (v: Float32Array) => v[i] + (v[i + 1] - v[i]) * k;
    out.p.set(mix(this.px), mix(this.py), mix(this.pz));
    const slope = (this.py[i + 1] - this.py[i]) * (1 - k) + (this.py[i + 2] - this.py[i + 1]) * k, run = Math.hypot(this.px[i + 1] - this.px[i], this.pz[i + 1] - this.pz[i]) || 1, a = mix(this.angle);
    out.bend = mix(this.curve);
    out.t.set(Math.sin(a), slope / run, -Math.cos(a)).normalize();
    out.r.set(Math.cos(a), 0, Math.sin(a));
    out.u.crossVectors(out.r, out.t).normalize();
    out.r.applyAxisAngle(out.t, out.bend * 0.9); out.u.applyAxisAngle(out.t, out.bend * 0.9);
    return out;
  }
  /** Distance on the ground from a point to the road near a beat. */
  clear(x: number, z: number, beat: number, span: number): number {
    let best = Infinity;
    for (let i = Math.max(0, Math.floor((beat - span) * PER)); i < Math.min(this.px.length, (beat + span) * PER); i += 2) best = Math.min(best, (this.px[i] - x) ** 2 + (this.pz[i] - z) ** 2);
    return Math.sqrt(best);
  }
}
const f = makeFrame();
/** Sweep a cross-section along the road. aB = beat, aV = 0..1 across the profile. */
export function ribbon(path: RoadPath, from: number, to: number, profile: [number, number][], per = 4): THREE.BufferGeometry {
  const rows = Math.max(1, Math.round((to - from) * per)), w = profile.length, pos: number[] = [], b: number[] = [], v: number[] = [], bend: number[] = [], index: number[] = [];
  for (let i = 0; i <= rows; i++) {
    const beat = from + ((to - from) * i) / rows; path.at(beat, f);
    profile.forEach(([x, y], k) => { pos.push(f.p.x + f.r.x * x + f.u.x * y, f.p.y + f.r.y * x + f.u.y * y, f.p.z + f.r.z * x + f.u.z * y); b.push(beat); v.push(k / (w - 1)); bend.push(f.bend); });
    if (i < rows) for (let k = 0; k < w - 1; k++) { const o = i * w + k; index.push(o, o + 1, o + w, o + 1, o + w + 1, o + w); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aB', new THREE.Float32BufferAttribute(b, 1)); g.setAttribute('aV', new THREE.Float32BufferAttribute(v, 1)); g.setAttribute('aBend', new THREE.Float32BufferAttribute(bend, 1));
  g.setIndex(index);
  return g;
}
