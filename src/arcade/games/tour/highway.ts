/** The note road in 3D: a wall of frames that mirrors the pads, and blocks that fly into them. A block's height above the road is its pad row. */
import * as THREE from 'three';
import type { LearnLesson } from '../../../learn/dsl';
import { v3 } from './world';

export interface Item { id: string; beat: number; len: number; pad: number; kind: 'note' | 'cue' | 'clap' | 'finale'; state: 'wait' | 'hit' | 'miss' }
export interface Lane { from: number; to: number; side: -1 | 1; fill: number; live: boolean }
const W = 1.3, H = 0.98, X = 1.42, Y = 1.1, SPEED = 10.5, VIEW = 30;
export const cellAt = (pad: number): THREE.Vector3 => v3(((pad % 4) - 1.5) * X, 0.95 + Math.floor(pad / 4) * Y, 0);
export const CUE_NAMES = ['Fire', 'Laser', 'Party', 'Wave'];

function rounded(w: number, h: number, r: number): THREE.Shape {
  const s = new THREE.Shape(), x = -w / 2, y = -h / 2;
  s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r); s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h); s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r); s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
  return s;
}
const frameShape = (w: number, h: number, r: number, t: number) => { const s = rounded(w, h, r); s.holes.push(rounded(w - t * 2, h - t * 2, Math.max(0.02, r - t))); return new THREE.ShapeGeometry(s, 5); };

interface Block { group: THREE.Group; body: THREE.Mesh<THREE.BufferGeometry, THREE.MeshLambertMaterial>; rim: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>; face: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>; stem: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>; tail: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>; foot: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial> }
interface Cell { pad: number; text: THREE.MeshBasicMaterial; frame: THREE.MeshBasicMaterial; glass: THREE.MeshBasicMaterial; ring: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>; color: THREE.Color; flash: number; good: boolean }

export class Highway {
  readonly group = new THREE.Group();
  private blocks: Block[] = []; private cells = new Map<number, Cell>(); private labels = new Map<string, THREE.CanvasTexture>(); private road: THREE.ShaderMaterial;
  private lanes: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>[] = []; private link: THREE.LineSegments; private linkPos: THREE.BufferAttribute; private linkCol: THREE.BufferAttribute;
  private top: THREE.Object3D[] = []; private shade: THREE.ShaderMaterial;
  /** Units per beat. */
  scale = 6;
  constructor(scene: THREE.Scene, private pads: LearnLesson['pads'], private colors: [string, string], private font: string) {
    scene.add(this.group);
    this.road = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { beat: { value: 0 }, scale: { value: 6 }, bar: { value: 4 }, a: { value: new THREE.Color(colors[0]) }, b: { value: new THREE.Color(colors[1]) }, pulse: { value: 0 }, len: { value: VIEW + 5 } },
      vertexShader: 'varying vec2 q;void main(){q=vec2(position.x,-position.y);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: 'varying vec2 q;uniform float beat,scale,bar,pulse,len;uniform vec3 a,b;float ln(float d,float w){return smoothstep(w,0.,abs(d));}void main(){float z=q.y+len*.5-3.;float fade=smoothstep(len-3.,len*.45,z);float bt=beat+z/scale;float near=abs(fract(bt+.5)-.5)*scale;float isbar=step(abs(bt/bar-floor(bt/bar+.5))*bar,.3);float g=ln(near,.05+.03*isbar)*(.28+.6*isbar);float x=q.x/1.42+2.;float l=ln((x-floor(x+.5))*1.42,.035)*(.38+.2*pulse);float edge=ln(abs(q.x)-2.92,.07);vec3 c=mix(vec3(.018,.014,.05),mix(a,b,clamp(z/len,0.,1.)),clamp(g*.6+l*.65,0.,1.));c+=mix(a,b,clamp(z/len,0.,1.))*edge*1.4;float body=step(abs(q.x),2.98);gl_FragColor=vec4(c,(body*.74+edge*.2)*fade*smoothstep(-3.2,-1.6,z));\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}',
    });
    const road = new THREE.Mesh(new THREE.PlaneGeometry(6.4, VIEW + 5), this.road); road.rotation.x = -Math.PI / 2; road.position.set(0, 0.1, -(VIEW + 5) / 2 + 3); road.renderOrder = 1; this.group.add(road);

    // A soft shade behind the notes keeps them readable in front of any city. It is drawn after the scenery and before the road.
    this.shade = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false, uniforms: { k: { value: 0.66 } }, vertexShader: 'varying vec2 q;void main(){q=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec2 q;uniform float k;void main(){vec2 a=abs(q);float d=length(max(a-vec2(.52,.5),0.)/vec2(.48,.5));gl_FragColor=vec4(.012,.008,.035,k*smoothstep(1.,.0,d));}' });
    const shade = new THREE.Mesh(new THREE.PlaneGeometry(11, 7.4), this.shade); shade.position.set(0, 2.5, -0.5); shade.renderOrder = 0.5; this.group.add(shade);
    // The wall of frames.
    const frame = frameShape(W + 0.06, H + 0.04, 0.2, 0.05), glass = new THREE.ShapeGeometry(rounded(W, H, 0.18), 5), ring = frameShape(W + 0.14, H + 0.12, 0.23, 0.07);
    const all = [...Object.entries(pads).map(([p, l]) => ({ pad: Number(p), color: l.color, label: l.label })), ...CUE_NAMES.map((label, i) => ({ pad: 12 + i, color: '#ffedc2', label }))];
    for (const c of all) {
      const at = cellAt(c.pad), color = new THREE.Color(c.color), stage = c.pad > 11;
      const fm = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.6, depthWrite: false }), gm = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.08, depthWrite: false }), rm = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0, depthWrite: false });
      const f = new THREE.Mesh(frame, fm), g = new THREE.Mesh(glass, gm), r = new THREE.Mesh(ring, rm);
      const t = new THREE.Mesh(new THREE.PlaneGeometry(1.16, 0.29), new THREE.MeshBasicMaterial({ map: this.label(c.label, true), transparent: true, depthWrite: false, opacity: stage ? 0.6 : 0.9 }));
      f.position.copy(at); g.position.copy(at); r.position.copy(at); t.position.set(at.x, at.y - H * 0.29, 0.02);
      f.renderOrder = 6; g.renderOrder = 5; r.renderOrder = 7; t.renderOrder = 8;
      this.group.add(f, g, r, t); if (stage) this.top.push(f, g, t); this.cells.set(c.pad, { pad: c.pad, text: t.material, frame: fm, glass: gm, ring: r, color, flash: 0, good: true });
    }

    // Blocks, reused.
    const solid = new THREE.ExtrudeGeometry(rounded(W * 0.8, H * 0.78, 0.17), { depth: 0.26, bevelEnabled: true, bevelSize: 0.045, bevelThickness: 0.045, bevelSegments: 2, curveSegments: 4 }); solid.translate(0, 0, -0.18);
    const rim = frameShape(W * 0.86, H * 0.86, 0.19, 0.05), face = new THREE.PlaneGeometry(1.24, 0.62), stick = new THREE.PlaneGeometry(0.05, 1); stick.translate(0, 0.5, 0);
    const tail = new THREE.PlaneGeometry(0.56, 1); tail.rotateX(-Math.PI / 2); tail.translate(0, 0, -0.5);
    const foot = new THREE.PlaneGeometry(1, 0.24); foot.rotateX(-Math.PI / 2);
    for (let i = 0; i < 40; i++) {
      const flat = (o = 1) => new THREE.MeshBasicMaterial({ transparent: true, opacity: o, depthWrite: false });
      const b: Block = { group: new THREE.Group(), body: new THREE.Mesh(solid, new THREE.MeshLambertMaterial({ transparent: true })), rim: new THREE.Mesh(rim, flat(0.95)), face: new THREE.Mesh(face, flat()), stem: new THREE.Mesh(stick, flat(0.4)), tail: new THREE.Mesh(tail, flat(0.4)), foot: new THREE.Mesh(foot, flat(0.55)) };
      b.rim.position.z = 0.14; b.face.position.z = 0.15; b.body.renderOrder = 3; b.rim.renderOrder = 4; b.face.renderOrder = 4; b.stem.renderOrder = 2; b.tail.renderOrder = 2; b.foot.renderOrder = 2;
      b.group.add(b.body, b.rim, b.face, b.stem, b.tail, b.foot); b.group.visible = false; this.blocks.push(b); this.group.add(b.group);
    }
    // Strips beside the road: left for the effect button, right for the knob.
    for (let i = 0; i < 4; i++) { const g = new THREE.PlaneGeometry(0.62, 1); g.rotateX(-Math.PI / 2); g.translate(0, 0, -0.5); const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })); m.renderOrder = 2; m.visible = false; this.lanes.push(m); this.group.add(m); }
    // A line from note to note shows where the tune goes next.
    const lg = new THREE.BufferGeometry(); this.linkPos = new THREE.BufferAttribute(new Float32Array(40 * 6), 3); this.linkCol = new THREE.BufferAttribute(new Float32Array(40 * 6), 3); lg.setAttribute('position', this.linkPos); lg.setAttribute('color', this.linkCol);
    this.link = new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false })); this.link.frustumCulled = false; this.link.renderOrder = 2; this.group.add(this.link);
  }
  private label(text: string, wide = false): THREE.CanvasTexture {
    const key = text + wide, old = this.labels.get(key);
    if (old) return old;
    const c = document.createElement('canvas'); c.width = 256; c.height = wide ? 64 : 128;
    const g = c.getContext('2d') as CanvasRenderingContext2D; let size = wide ? 44 : text.length < 3 ? 104 : 66;
    do { g.font = '850 ' + size + 'px ' + this.font; size -= 3; } while (g.measureText(text).width > 236 && size > 12);
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; g.lineWidth = Math.max(9, size * 0.22); g.strokeStyle = 'rgba(8,6,24,0.92)'; g.strokeText(text, 128, c.height / 2 + 4); g.fillStyle = '#e9e6f4'; g.fillText(text, 128, c.height / 2 + 4);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; this.labels.set(key, t);
    return t;
  }
  setTempo(bpm: number, bar: number): void { this.scale = (SPEED * 60) / bpm; this.road.uniforms.scale.value = this.scale; this.road.uniforms.bar.value = bar; }
  /** The top row belongs to the show; rehearsal has no use for it. */
  stageRow(on: boolean): void { for (const o of this.top) o.visible = on; }
  press(pad: number, good: boolean): void { const c = this.cells.get(pad); if (c) { c.flash = 1; c.good = good; } }

  frame(items: Item[], lanes: Lane[], beat: number, dt: number, pulse: number): void {
    const s = this.scale, u = this.road.uniforms; u.beat.value = beat; u.pulse.value = pulse;
    const shown = items.filter((n) => n.state !== 'hit' && (n.beat - beat) * s < VIEW && (n.beat - beat) * s > -5).slice(0, this.blocks.length);
    const next = shown.find((n) => n.state === 'wait' && n.kind === 'note');
    this.blocks.forEach((b, i) => {
      const n = shown[i]; b.group.visible = !!n; if (!n) return;
      const d = (n.beat - beat) * s, wide = n.kind === 'clap' || n.kind === 'finale', at = wide ? v3(0, n.kind === 'finale' ? 2.6 : 0.95, 0) : cellAt(n.pad), gone = n.state === 'miss';
      const color = n.kind === 'note' ? (this.pads[n.pad]?.color ?? '#ffffff') : n.kind === 'cue' ? '#ffffff' : this.colors[Math.round(n.beat) % 2], alpha = Math.min(1, (VIEW - d) / 6) * (d < 0 ? Math.max(0, 1 + d / 4) : 1) * (gone ? 0.35 : 1);
      b.group.position.set(at.x, at.y, -d);
      const big = n === next && !wide ? 1 + 0.06 * pulse : 1; b.body.scale.set(wide ? 5 : big, wide ? (n.kind === 'finale' ? 2.4 : 0.8) : big, 1); b.rim.scale.copy(b.body.scale);
      b.body.material.color.set(gone ? '#6d6a80' : color).multiplyScalar(n.kind === 'cue' ? 0.3 : 0.4); b.body.material.emissive.set(gone ? '#22202e' : color); b.body.material.emissiveIntensity = n.kind === 'cue' ? 0.1 : 0.34; b.body.material.opacity = alpha;
      b.rim.material.color.set(gone ? '#8a87a0' : n.kind === 'cue' ? this.colors[0] : color).lerp(new THREE.Color('#ffffff'), 0.35).multiplyScalar(gone ? 0.6 : 1.15); b.rim.material.opacity = alpha * 0.95;
      const text = n.kind === 'note' ? (this.pads[n.pad]?.label ?? '') : n.kind === 'cue' ? CUE_NAMES[n.pad - 12] : n.kind === 'clap' ? 'CLAP' : 'BIG FINISH', map = this.label(text);
      if (b.face.material.map !== map) { b.face.material.map = map; b.face.material.needsUpdate = true; }
      b.face.scale.setScalar(n.kind === 'finale' ? 2.6 : n.kind === 'clap' ? 1.1 : 0.98); b.face.material.opacity = alpha;
      const lone = !wide; b.stem.visible = b.foot.visible = lone;
      if (lone) { const h = at.y - 0.12 - H * 0.4; b.stem.position.set(0, -(at.y - 0.12), 0); b.stem.scale.y = Math.max(0.01, h); b.stem.material.color.set(color); b.stem.material.opacity = alpha * 0.42; b.foot.position.y = -(at.y - 0.12); b.foot.material.color.set(color); b.foot.material.opacity = alpha * 0.6; }
      const long = n.kind === 'note' ? Math.max(0, n.len * s - 1.1) : 0; b.tail.visible = long > 0.6;
      if (b.tail.visible) { b.tail.scale.z = Math.min(long, VIEW - d); b.tail.position.set(0, -0.05, -0.2); b.tail.material.color.set(color); b.tail.material.opacity = alpha * 0.36; }
    });
    // Thread between the notes.
    const melody = shown.filter((n) => n.kind === 'note' && n.state === 'wait'), c = new THREE.Color(); let k = 0;
    for (let i = 0; i + 1 < melody.length && k < 40; i++) { const a = melody[i], b = melody[i + 1]; if (b.beat - a.beat > 3.5) continue; [a, b].forEach((n, j) => { const p = cellAt(n.pad); this.linkPos.setXYZ(k * 2 + j, p.x, p.y, -(n.beat - beat) * s - 0.2); c.set(this.pads[n.pad]?.color ?? '#ffffff'); const f = Math.max(0, 1 - ((n.beat - beat) * s) / VIEW); this.linkCol.setXYZ(k * 2 + j, c.r * f, c.g * f, c.b * f); }); k++; }
    this.link.geometry.setDrawRange(0, k * 2); this.linkPos.needsUpdate = this.linkCol.needsUpdate = true;
    // Frames: glow when pressed, a closing ring for the notes that come.
    const due = new Map<number, number>(); for (const n of shown) if (n.state === 'wait' && (n.kind === 'note' || n.kind === 'cue')) { const d = ((n.beat - beat) * s) / SPEED; if (d < (n.kind === 'cue' ? 2.4 : 0.9) && d > -0.15 && !due.has(n.pad)) due.set(n.pad, d); }
    for (const cell of this.cells.values()) {
      cell.flash = Math.max(0, cell.flash - dt * 4.5);
      const d = due.get(cell.pad), close = d === undefined ? 0 : 1 - Math.max(0, d) / (cell.pad > 11 ? 2.4 : 0.9), f = cell.flash;
      cell.frame.opacity = Math.min(1, (cell.pad > 11 ? 0.1 : 0.55) + close * 0.6 + f); if (cell.pad > 11) cell.text.opacity = Math.min(1, 0.16 + close + f); cell.frame.color.copy(cell.color).multiplyScalar(cell.pad > 11 ? 0.75 + f * 0.5 : 0.85 + close * 0.35 + f * 0.9);
      cell.glass.opacity = 0.05 + close * 0.12 + f * (cell.good ? 0.6 : 0.2); cell.ring.visible = d !== undefined;
      if (d !== undefined) { cell.ring.scale.setScalar(1 + Math.max(0, d) * 0.6); cell.ring.material.opacity = 0.15 + close * 0.85; }
    }
    this.lanes.forEach((m, i) => {
      const l = lanes[i], a = l ? Math.max((l.from - beat) * s, 0) : 0, b = l ? Math.min((l.to - beat) * s, VIEW) : 0; m.visible = !!l && b > a; if (!l || b <= a) return;
      m.position.set(l.side * 3.42, 0.14, -a); m.scale.z = b - a; m.material.color.set(l.side < 0 ? this.colors[1] : this.colors[0]).multiplyScalar(l.live ? 1.5 : 0.9); m.material.opacity = (l.live ? 0.55 + 0.35 * l.fill : 0.42) * Math.min(1, (VIEW - a) / 8);
    });
  }
  dispose(): void { for (const t of this.labels.values()) t.dispose(); }
}
