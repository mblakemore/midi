/** Everything you see in Abyss. Nothing is lit by the sun: a ping paints what it passes, and the paint fades. */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { makeRng } from '../../../music/rng';
import { createStage3D, type Stage3D } from '../../kit/three';
import type { GameHost } from '../../types';
import { CELL, EYE, PINGS, SPEED, TRENCH, cellPos, floorAt, trench, under, type Creature, type P2, type Plan, type Sub } from './logic';

const PINGS_KEPT = 6;
type V3 = THREE.Vector3;
const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

const VERTEX = /* glsl */ `
varying vec3 vW; varying vec3 vN; varying vec3 vTint; varying vec3 vL;
uniform float uTime; uniform vec4 uMove;
attribute float aGlow; varying float vGlow;
void main() {
  vec3 p = position, n = normal; vTint = vec3(1.0); vL = position; vGlow = aGlow;
  mat4 m = modelMatrix;
  float phase = uMove.w;
  #ifdef USE_INSTANCING
    m = modelMatrix * instanceMatrix; phase += instanceMatrix[3].x * 0.31 + instanceMatrix[3].z * 0.17;
  #endif
  #ifdef USE_INSTANCING_COLOR
    vTint = instanceColor.rgb;
  #endif
  #if MOVE == 1 // kelp in a current
    float bend = p.y * p.y * uMove.x; p.x += sin(uTime * uMove.y + p.y * uMove.z + phase) * bend; p.z += cos(uTime * uMove.y * 0.7 + p.y * uMove.z * 0.8 + phase) * bend * 0.7;
  #elif MOVE == 2 // a swimming body, tail at +z
    float tail = smoothstep(-0.35, 1.0, p.z / uMove.z); p.y += sin(uTime * uMove.y - p.z / uMove.z * 2.6 + phase) * uMove.x * tail * tail;
  #elif MOVE == 3 // wings
    p.y += sin(uTime * uMove.y - abs(p.x) * uMove.z + phase) * uMove.x * pow(abs(p.x), 1.4);
  #elif MOVE == 4 // a bell that breathes
    float beat = sin(uTime * uMove.y + phase); p.xz *= 1.0 + beat * uMove.x * smoothstep(0.4, -1.2, p.y); p.y *= 1.0 - beat * uMove.x * 0.6;
    p.x += sin(uTime * 0.9 + p.y * 0.9 + phase) * 0.16 * max(0.0, -p.y);
  #endif
  vec4 w = m * vec4(p, 1.0); vW = w.xyz; vN = normalize(mat3(m) * n);
  gl_Position = projectionMatrix * viewMatrix * w;
}`;
const SONAR = /* glsl */ `
uniform float uTime; uniform vec4 uPing[${PINGS_KEPT}]; uniform vec4 uKind[${PINGS_KEPT}]; uniform vec3 uHue[${PINGS_KEPT}];
uniform vec3 uSub; uniform vec3 uBow; uniform float uLamp; uniform vec3 uDeep;
// x: the bright front, y: the paint it leaves behind
vec3 sonar(vec3 p, vec3 n, float fine) {
  vec3 sum = vec3(0.0);
  for (int i = 0; i < ${PINGS_KEPT}; i++) {
    float age = uTime - uPing[i].w;
    if (age < 0.0 || age > 9.0) continue;
    vec3 to = uPing[i].xyz - p; float d = length(to), reach = uKind[i].x, sharp = uKind[i].y, behind = age - d / ${SPEED.toFixed(1)};
    if (d > reach) continue;
    float fall = 1.0 - smoothstep(reach * 0.45, reach, d), wide = mix(0.11, 0.032, sharp), lead = behind / wide;
    float ring = exp(-lead * lead) * uKind[i].z;
    float paint = step(0.0, behind) * exp(-behind / uKind[i].w) * (0.28 + 0.72 * max(0.0, dot(n, to / max(d, 0.01))));
    sum += uHue[i] * fall * (ring * 1.5 + paint * mix(0.62, 0.28 + fine * 1.25, sharp) * uKind[i].z);
  }
  return sum / (1.0 + dot(sum, vec3(0.13))); // many pings at once must not burn out
}
vec3 lamp(vec3 p, vec3 n) {
  vec3 to = uSub + uBow * 2.0 - p; float d = length(to); vec3 dir = to / max(d, 0.01);
  float cone = smoothstep(0.72, 0.97, dot(-dir, normalize(uBow + vec3(0.0, -0.22, 0.0))));
  return vec3(1.0, 0.78, 0.46) * uLamp * (cone * 260.0 / (60.0 + d * d) + 3.2 / (7.0 + d * d)) * (0.25 + 0.75 * max(0.0, dot(n, dir)));
}`;
const FRAGMENT = /* glsl */ `
varying vec3 vW; varying vec3 vN; varying vec3 vTint; varying vec3 vL; varying float vGlow;
uniform vec3 uColor; uniform vec3 uGlow; uniform float uSelf; uniform float uTintMix;
${SONAR}
void main() {
  vec3 n = normalize(vN); if (!gl_FrontFacing) n = -n;
  vec3 col = uColor * vTint; float fine = 0.5;
  #ifdef FLOOR
    float h = vW.y * 0.62, line = abs(fract(h) - 0.5) / max(fwidth(h), 0.0001); fine = 0.16 + 1.15 * (1.0 - smoothstep(0.0, 1.5, 0.5 / max(fwidth(h), 0.0001) - line));
    vec2 q = fract(vW.xz * 0.5) - 0.5; fine += 0.5 * (1.0 - smoothstep(0.06, 0.13, length(q)));
  #elif defined(PLAIN)
    fine = 0.4;
  #else
    float line = fract(dot(vL, vec3(1.7, 2.3, 1.1)) * 1.4), soft = clamp(1.0 - fwidth(dot(vL, vec3(1.7, 2.3, 1.1)) * 1.4) * 2.2, 0.0, 1.0); fine = 0.74 + 0.26 * smoothstep(0.2, 0.9, line) * soft - 0.1 * (1.0 - soft);
  #endif
  vec3 eye = normalize(cameraPosition - vW); float rim = pow(1.0 - abs(dot(n, eye)), 3.0), far = distance(cameraPosition, vW);
  vec3 s = sonar(vW, n, fine);
  float light = dot(s, vec3(0.42, 0.5, 0.42));
  #ifdef PLAIN
    s = min(s, vec3(0.5)); light = min(light, 0.45);
  #endif
  // Painted things keep a good part of their own colour, or the sea would be one blue.
  vec3 o = mix(s, light * col * 2.1, uTintMix) + col * lamp(vW, n) + light * rim * 0.8;
  o += col * uSelf * (0.4 + 0.6 * max(0.0, dot(n, normalize(vec3(0.3, 1.0, 0.4))))) + uGlow * (0.55 + rim) * vGlow;
  o += uDeep * (0.055 + 0.16 * rim) * exp(-far * 0.012);
  gl_FragColor = vec4(mix(uDeep * 0.12, o, exp(-far * 0.0042)), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
interface Look { color?: string; glow?: string; self?: number; tint?: number; move?: 0 | 1 | 2 | 3 | 4; swing?: [number, number, number, number]; floor?: boolean; plain?: boolean; both?: boolean }
type Skin = THREE.ShaderMaterial;

export interface Lamp { mesh: THREE.Object3D; skin: Skin; base: THREE.Color; level: number }
export interface World {
  stage: Stage3D;
  /** Where a thing is drawn, for the overlay. */
  project(p: V3): { x: number; y: number; front: boolean };
  ground(p: P2): number;
  ping(row: number, at: V3, power?: number): void;
  /** Light up something with an echo. 0..1 */
  flash(id: string, amount?: number): void;
  /** Leave something shining. */
  keep(id: string, level: number): void;
  position(id: string): V3 | null;
  place(id: string, p: V3, turn?: number): void;
  hide(id: string): void;
  /** Sleeping eye: 0 closed, 1 open. */
  eye: { open: number; look: number };
  bloomField: number;
  pod: number;
  /** Camera looks here by this much, 0..1. */
  focus: { at: V3; weight: number; back: number };
  frame(dt: number, sub: Sub, thrust: number, turn: number): void;
  resize(): void;
  dispose(): void;
}

export function createWorld(host: GameHost, plan: Plan): World {
  const deep = new THREE.Color({ reef: '#0b3f8f', kelp: '#0b5560', wreck: '#1c3f7a', whale: '#1c3aa0', hadal: '#3a1c86' }[plan.id]);
  const stage = createStage3D(host, { fov: 62, near: 0.3, far: 420, background: deep.clone().multiplyScalar(0.075), bloom: 0.75 });
  const { scene, camera } = stage, rng = makeRng(plan.seed, 'look' + plan.id), rough = stage.software || host.quality === 0;
  const shared = {
    uTime: { value: 0 }, uPing: { value: Array.from({ length: PINGS_KEPT }, () => new THREE.Vector4(0, 0, 0, -99)) }, uKind: { value: Array.from({ length: PINGS_KEPT }, () => new THREE.Vector4(1, 0, 0, 1)) },
    uHue: { value: Array.from({ length: PINGS_KEPT }, () => new THREE.Color()) }, uSub: { value: v3() }, uBow: { value: v3(0, 0, -1) }, uLamp: { value: 1 }, uDeep: { value: deep },
  };
  const skins: Skin[] = [];
  const skin = (o: Look = {}): Skin => {
    const m = new THREE.ShaderMaterial({
      vertexShader: VERTEX, fragmentShader: FRAGMENT, side: o.both ? THREE.DoubleSide : THREE.FrontSide,
      defines: { MOVE: o.move ?? 0, ...(o.floor ? { FLOOR: '' } : {}), ...(o.plain ? { PLAIN: '' } : {}) },
      uniforms: { ...shared, uColor: { value: new THREE.Color(o.color ?? '#8fb6c8') }, uGlow: { value: new THREE.Color(o.glow ?? '#000000') }, uSelf: { value: o.self ?? 0 }, uTintMix: { value: o.tint ?? 0.5 }, uMove: { value: new THREE.Vector4(...(o.swing ?? [0, 0, 1, 0])) } },
    });
    skins.push(m); return m;
  };
  /** Every shape carries aGlow: how much of the skin's own light it shows. */
  const shape = <G extends THREE.BufferGeometry>(g: G, glow = 1): G => { g.setAttribute('aGlow', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(glow), 1)); return g; };
  const at = <G extends THREE.BufferGeometry>(g: G, x = 0, y = 0, z = 0, s: [number, number, number] = [1, 1, 1], r: [number, number, number] = [0, 0, 0]): G => { g.applyMatrix4(new THREE.Matrix4().compose(v3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)), v3(...s))); return g; };
  const join = (list: THREE.BufferGeometry[]): THREE.BufferGeometry => { const flat = list.map((g) => { if (!g.attributes.aGlow) shape(g); return g.index ? g.toNonIndexed() : g; }), out = mergeGeometries(flat.map((g) => { for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'aGlow'].includes(k)) g.deleteAttribute(k); return g; })); list.forEach((g) => g.dispose()); flat.forEach((g) => g.dispose()); return out; };
  const add = (g: THREE.BufferGeometry, m: Skin, x = 0, y = 0, z = 0, parent: THREE.Object3D = scene) => { if (!g.attributes.aGlow) shape(g); const o = new THREE.Mesh(g, m); o.position.set(x, y, z); parent.add(o); return o; };
  const ground = (p: P2) => floorAt(plan.id, plan.seed, p.x, p.z);
  const onFloor = (x: number, z: number, h = 0) => v3(x, ground({ x, z }) + h, z);
  const crowd = (g: THREE.BufferGeometry, m: Skin, list: { p: V3; s: V3; r: THREE.Euler; c: THREE.Color }[]) => {
    if (!list.length) { g.dispose(); return null; }
    if (!g.attributes.aGlow) shape(g);
    const o = new THREE.InstancedMesh(g, m, list.length), M = new THREE.Matrix4(), q = new THREE.Quaternion();
    list.forEach((it, i) => { o.setMatrixAt(i, M.compose(it.p, q.setFromEuler(it.r), it.s)); o.setColorAt(i, it.c); });
    o.frustumCulled = false; scene.add(o); return o;
  };
  const lights = new Map<string, Lamp>();
  const lampOf = (id: string, mesh: THREE.Object3D, s: Skin, color: string, level = 0) => { lights.set(id, { mesh, skin: s, base: new THREE.Color(color), level }); held.set(id, level); };
  const held = new Map<string, number>(), flashes = new Map<string, number>();

  /* ---- the floor ---- */
  const long = plan.id === 'hadal' || plan.id === 'whale', mid: P2 = plan.id === 'hadal' ? { x: 0, z: -150 } : plan.id === 'whale' ? plan.stops[Math.floor(plan.stops.length / 2)] : { x: 0, z: 0 };
  const size = plan.id === 'whale' ? 460 : long ? 400 : plan.id === 'kelp' ? CELL * ((plan.maze?.n ?? 5) + 3) : 360, cells = rough ? 110 : host.quality === 1 ? 170 : 220;
  const floor = new THREE.PlaneGeometry(size, size, cells, cells); floor.rotateX(-Math.PI / 2);
  const fp = floor.attributes.position;
  for (let i = 0; i < fp.count; i++) fp.setY(i, ground({ x: fp.getX(i) + mid.x, z: fp.getZ(i) + mid.z }));
  floor.computeVertexNormals();
  // Heights are already in world units; only the plane is moved.
  add(floor, skin({ color: '#5d7f92', floor: true, tint: 0.12 }), mid.x, 0, mid.z);

  /* ---- marine snow ---- */
  const flakes = rough ? 800 : 2400, box = 64, snow = new THREE.BufferGeometry();
  snow.setAttribute('position', new THREE.BufferAttribute(new Float32Array(Array.from({ length: flakes * 3 }, () => rng.range(0, box))), 3));
  snow.setAttribute('aSize', new THREE.BufferAttribute(new Float32Array(Array.from({ length: flakes }, () => rng.range(0.7, 2.4))), 1));
  const flake = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { ...shared, uPixel: { value: 1 } },
    vertexShader: 'attribute float aSize; uniform float uTime; uniform float uPixel; varying vec3 vW; void main() { vec3 p = position + vec3(sin(uTime * 0.2 + position.y) * 1.5, -uTime * 0.7, cos(uTime * 0.17 + position.x) * 1.5); vec3 h = vec3(' + (box / 2).toFixed(1) + '); p = mod(p - cameraPosition + h, h * 2.0) - h + cameraPosition; vW = p; vec4 v = viewMatrix * vec4(p, 1.0); gl_PointSize = clamp(aSize * uPixel * 60.0 / max(1.0, -v.z), 1.0, 9.0 * uPixel); gl_Position = projectionMatrix * v; }',
    fragmentShader: 'varying vec3 vW;' + SONAR + 'void main() { float d = length(gl_PointCoord - 0.5); if (d > 0.5) discard; vec3 c = sonar(vW, vec3(0.0, 1.0, 0.0), 0.6) * 0.8 + lamp(vW, vec3(0.0, 1.0, 0.0)) * 0.45 + uDeep * 0.8; gl_FragColor = vec4(c * (1.0 - d * 2.0), 1.0);\n#include <colorspace_fragment>\n}',
  });
  const snowfall = new THREE.Points(snow, flake); snowfall.frustumCulled = false; scene.add(snowfall);

  /* ---- light left behind the sub ---- */
  const TRAIL = 72, trail = new THREE.BufferGeometry(), crumbs = new Float32Array(TRAIL * 3).fill(-999);
  trail.setAttribute('position', new THREE.BufferAttribute(crumbs, 3));
  const dot = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uPixel: { value: 1 } }, vertexShader: 'uniform float uPixel; void main() { vec4 v = modelViewMatrix * vec4(position, 1.0); gl_PointSize = clamp(uPixel * 190.0 / max(1.0, -v.z), 2.0, 26.0 * uPixel); gl_Position = projectionMatrix * v; }', fragmentShader: 'void main() { float d = length(gl_PointCoord - 0.5) * 2.0; float a = pow(max(0.0, 1.0 - d), 2.4); gl_FragColor = vec4(vec3(0.95, 0.62, 0.25) * a * 0.62, 1.0);\n#include <colorspace_fragment>\n}' });
  const breadcrumbs = new THREE.Points(trail, dot); breadcrumbs.frustumCulled = false; scene.add(breadcrumbs);
  let crumb = 0, lastCrumb = v3(999);

  /* ---- halos: the ping itself, in the water ---- */
  const halos = Array.from({ length: PINGS_KEPT }, () => {
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uColor: { value: new THREE.Color() }, uA: { value: 0 } }, vertexShader: 'varying float vR; void main() { vR = length(position.xy); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: 'varying float vR; uniform vec3 uColor; uniform float uA; void main() { float k = (vR - 0.9) / 0.1; gl_FragColor = vec4(uColor * pow(k, 3.0) * uA, 1.0);\n#include <colorspace_fragment>\n}' });
    const o = new THREE.Mesh(new THREE.RingGeometry(0.9, 1, 72, 1), m); o.rotation.x = -Math.PI / 2; o.visible = false; o.frustumCulled = false; scene.add(o); return o;
  });

  /* ---- the submarine ---- */
  const boat = new THREE.Group(), hull = skin({ color: '#f5a81c', self: 0.34, tint: 0.85, plain: true }), dark = skin({ color: '#3c4a58', self: 0.2, tint: 0.7, plain: true }), glass = skin({ color: '#ffd592', glow: '#ffb95a', self: 0.7, tint: 0.8, plain: true }), red = skin({ color: '#e0432c', self: 0.32, tint: 0.85, plain: true });
  scene.add(boat);
  add(join([at(new THREE.CapsuleGeometry(1, 2.5, 8, 22), 0, 0, 0, [1.05, 1, 1.05], [Math.PI / 2, 0, 0]), at(new THREE.CapsuleGeometry(0.44, 0.7, 4, 12), 0, 1.15, 0.15, [0.85, 0.7, 1.3], [Math.PI / 2, 0, 0])]), hull, 0, 0, 0, boat);
  add(join([at(new THREE.TorusGeometry(1.06, 0.09, 8, 26), 0, 0, -0.95), at(new THREE.TorusGeometry(1.05, 0.07, 8, 26), 0, 0, 0.95), at(new THREE.CylinderGeometry(0.05, 0.05, 1.1, 6), 0.1, 2, 0.4), at(new THREE.BoxGeometry(0.34, 0.12, 0.12), 0.1, 2.5, 0.28), at(new THREE.CapsuleGeometry(0.2, 2, 3, 8), -0.85, -1, 0, [1, 1, 1], [Math.PI / 2, 0, 0]), at(new THREE.CapsuleGeometry(0.2, 2, 3, 8), 0.85, -1, 0, [1, 1, 1], [Math.PI / 2, 0, 0]), at(new THREE.TorusGeometry(0.7, 0.055, 8, 24), 0, 0, 2.85), at(new THREE.ConeGeometry(0.34, 0.9, 12), 0, 0, 2.6, [1, 1, 1], [Math.PI / 2, 0, 0])]), dark, 0, 0, 0, boat);
  add(join([at(new THREE.BoxGeometry(2.9, 0.1, 0.7), 0, 0, 2), at(new THREE.BoxGeometry(0.1, 2.3, 0.7), 0, 0, 2)]), red, 0, 0, 0, boat);
  add(join([at(new THREE.SphereGeometry(0.74, 20, 14), 0, 0.1, -1.72, [1, 1, 0.8]), ...[-0.5, 0.35, 1.2].flatMap((z) => [-1, 1].map((s) => at(new THREE.SphereGeometry(0.25, 12, 8), s * 0.92, 0.36, z, [0.5, 1, 1]))), at(new THREE.SphereGeometry(0.2, 12, 8), 0, 1.24, 0.98, [1, 1, 0.5]), at(new THREE.SphereGeometry(0.13, 8, 6), 0.1, 2.72, 0.4)]), glass, 0, 0, 0, boat);
  const screw = add(join([0, 1, 2].map((i) => at(new THREE.BoxGeometry(0.2, 1.2, 0.05), 0, 0, 0, [1, 1, 1], [0, 0, (i * Math.PI) / 3]))), dark, 0, 0, 2.85, boat);

  /* ---- things of each dive ---- */
  const every: ((dt: number, t: number) => void)[] = [];
  const buoy = (id: string, p: V3, color: string, big = 1) => {
    const s = skin({ color: '#b9d6de', glow: color, tint: 0.3 }), o = new THREE.Group(); o.position.copy(p); scene.add(o);
    add(join([shape(new THREE.IcosahedronGeometry(0.8 * big, 1), 2.4), shape(new THREE.TorusGeometry(1.7 * big, 0.12 * big, 8, 28), 0.7), shape(at(new THREE.TorusGeometry(1.7 * big, 0.12 * big, 8, 28), 0, 0, 0, [1, 1, 1], [0, Math.PI / 2, 0]), 0.7), shape(at(new THREE.TorusGeometry(1.7 * big, 0.12 * big, 8, 28), 0, 0, 0, [1, 1, 1], [Math.PI / 2, 0, 0]), 0.7)]), s, 0, 0, 0, o);
    const depth = p.y - ground(p); add(shape(at(new THREE.CylinderGeometry(0.05, 0.05, depth, 5), 0, -depth / 2, 0), 0.12), s, 0, 0, 0, o);
    lampOf(id, o, s, color, 0.03); every.push((dt, t) => { o.children[0].rotation.y += dt * 0.5; o.position.y = p.y + Math.sin(t * 0.8 + p.x) * 0.35; });
  };
  const colour = (h: number, s: number, l: number) => new THREE.Color().setHSL(((h % 1) + 1) % 1, s, l);
  const scatter = (n: number, spread: number, make: (x: number, z: number, i: number) => { p: V3; s: V3; r: THREE.Euler; c: THREE.Color } | null) => Array.from({ length: n }, (_, i) => { const a = rng.range(0, 7), d = Math.sqrt(rng()) * spread; return make(mid.x + Math.cos(a) * d, mid.z + Math.sin(a) * d, i); }).filter((x): x is { p: V3; s: V3; r: THREE.Euler; c: THREE.Color } => !!x);
  const boulders = (n: number, spread: number, big: number) => crowd(new THREE.IcosahedronGeometry(1, 1), skin({ color: '#7d93a3', tint: 0.4 }), scatter(n, spread, (x, z) => { if (plan.id === 'hadal' && Math.abs(x - trench(z, plan.seed % 9973)) < TRENCH - 3) return null; const s = big * rng.range(0.25, 1); return { p: onFloor(x, z, s * 0.1), s: v3(s * rng.range(0.8, 1.5), s * rng.range(0.6, 1.2), s), r: new THREE.Euler(rng.range(0, 3), rng.range(0, 6), 0), c: colour(0.55, 0.2, rng.range(0.5, 0.75)) }; }));

  if (plan.id === 'reef' || plan.id === 'whale' || plan.id === 'wreck') {
    const many = (rough ? 0.45 : 1) * (plan.id === 'reef' ? 1 : 0.4), spread = plan.id === 'whale' ? 190 : 125, tilt = () => new THREE.Euler(rng.range(-0.25, 0.25), rng.range(0, 6), rng.range(-0.25, 0.25));
    const reefy = (hue: number, lo: number, hi: number, up = 0) => (x: number, z: number) => { const s = rng.range(lo, hi); return { p: onFloor(x, z, up * s), s: v3(s, s * rng.range(0.8, 1.35), s), r: tilt(), c: colour(hue + rng.range(-0.05, 0.05), 0.85, rng.range(0.48, 0.66)) }; };
    const branch = join([0, 1, 2, 3, 4].map((i) => { const a = i * 1.26, l = 1.1 + (i % 3) * 0.45; return at(new THREE.CylinderGeometry(0.05, 0.13, l, 5), Math.sin(a) * 0.3, l / 2, Math.cos(a) * 0.3, [1, 1, 1], [Math.cos(a) * 0.5, 0, -Math.sin(a) * 0.5]); }));
    crowd(branch, skin({ tint: 0.85 }), scatter(Math.round(230 * many), spread, reefy(0.95, 1.2, 3.1)));
    crowd(new THREE.SphereGeometry(1, 12, 7, 0, 7, 0, 1.7), skin({ tint: 0.8 }), scatter(Math.round(150 * many), spread, reefy(0.08, 0.7, 2.3)));
    crowd(join([0, 1, 2].map((i) => at(new THREE.CylinderGeometry(1 - i * 0.18, 0.2, 0.16, 12), i * 0.25 - 0.2, 0.5 + i * 0.5, i * 0.2))), skin({ tint: 0.8 }), scatter(Math.round(110 * many), spread, reefy(0.78, 1, 2.6)));
    crowd(new THREE.PlaneGeometry(0.16, 3, 1, 5).translate(0, 1.5, 0) as THREE.PlaneGeometry, skin({ tint: 0.8, both: true, move: 1, swing: [0.05, 1.1, 0.7, 0] }), scatter(Math.round(420 * many), spread, reefy(0.4, 0.7, 1.6)));
    boulders(rough ? 24 : 60, spread + 20, 7);
  }
  if (plan.id === 'reef') plan.beacons.forEach((b, i) => { buoy('beacon' + i, onFloor(b.x, b.z, b.h), '#ffc65c'); });

  if (plan.maze) {
    const m = plan.maze, blades: Parameters<typeof crowd>[2] = [], per = rough ? 13 : 26;
    const wall = (x: number, z: number, across: boolean) => { for (let i = 0; i < per; i++) { const k = ((i + rng()) / per - 0.5) * (CELL + 1.5), off = rng.range(-1.7, 1.7), h = rng.range(0.75, 1.3); blades.push({ p: onFloor(x + (across ? k : off), z + (across ? off : k), -0.5), s: v3(rng.range(0.8, 1.6), h, 1), r: new THREE.Euler(0, (across ? 0 : Math.PI / 2) + rng.range(-0.7, 0.7), rng.range(-0.05, 0.05)), c: colour(rng.range(0.24, 0.43), 0.75, rng.range(0.4, 0.62)) }); } };
    for (let c = 0; c < m.n * m.n; c++) { const o = cellPos(m, c), last = c >= m.n * (m.n - 1); if (!m.open[c][0]) wall(o.x, o.z - CELL / 2, true); if (!m.open[c][3]) wall(o.x - CELL / 2, o.z, false); if (last) wall(o.x, o.z + CELL / 2, true); if (c % m.n === m.n - 1) wall(o.x + CELL / 2, o.z, false); }
    const blade = new THREE.Shape(); blade.moveTo(0, 0); blade.bezierCurveTo(0.7, 0.9, 0.75, 2.6, 0.1, 5.2); blade.bezierCurveTo(-0.5, 2.8, -0.45, 1, 0, 0);
    const leaf = join([new THREE.PlaneGeometry(0.34, 34, 1, 16).translate(0, 17, 0), ...Array.from({ length: rough ? 9 : 14 }, (_, i) => at(new THREE.ShapeGeometry(blade, 4), 0, 1.5 + i * (rough ? 3.6 : 2.3), 0, [1.1, 1, 1], [0.15, i * 1.9, i % 2 ? 0.95 : -0.95]))]);
    crowd(leaf, skin({ color: '#3f5f49', tint: 0.92, both: true, move: 1, swing: [0.0022, 0.8, 0.13, 0] }), blades);
    m.drones.forEach((c, i) => { const o = cellPos(m, c); buoy('drone' + i, onFloor(o.x, o.z, 9), i ? '#ff7fb0' : '#ffc65c', 0.8); });
    const e = cellPos(m, m.exit), s = skin({ color: '#d6fff4', glow: '#6affd0', tint: 0.2 }), g = new THREE.Group(); g.position.copy(onFloor(e.x, e.z, 10)); scene.add(g);
    for (let i = 0; i < 3; i++) add(shape(new THREE.TorusGeometry(4.4 - i * 0.8, 0.16, 8, 48), 1.2), s, 0, 0, 0, g);
    lampOf('exit', g, s, '#6affd0', 0.05); every.push((dt) => { g.children.forEach((c, i) => { c.rotation.x += dt * (0.3 + i * 0.2); c.rotation.y += dt * (0.5 - i * 0.25); }); });
  }

  if (plan.id === 'wreck') {
    const w = plan.wreck, ship = new THREE.Group(), iron = skin({ color: '#b98a6c', tint: 0.55, both: true }), y = ground(w);
    ship.position.set(w.x, y, w.z); ship.rotation.y = w.turn; scene.add(ship);
    // The hull: a skin of plates with some missing, over ribs.
    const side = (t: number, a: number) => { const wide = 6.2 * Math.sin(Math.PI * Math.min(1, 0.16 + t * 0.62)) ** 0.7 * (t > 0.9 ? 1 - (t - 0.9) * 5 : 1), deepness = 9 + (t > 0.8 ? (t - 0.8) * 16 : 0); return v3(Math.sin(a) * wide, 8.6 - Math.cos(a) * deepness * (0.9 + 0.1 * Math.abs(Math.sin(a))), 0); };
    const half = (from: number, to: number) => {
      const pos: number[] = [], NT = 18, NA = 14, pt = (i: number, j: number) => { const t = from + ((to - from) * i) / NT, p = side(t, -1.75 + (3.5 * j) / NA); p.z = -(t - (from + to) / 2) * 62; return p; };
      for (let i = 0; i < NT; i++) for (let j = 0; j < NA; j++) { const ragged = (to < 0.9 && i > NT - 4) || (from > 0.1 && i < 3); if (rng.chance(ragged ? 0.6 : 0.09)) continue; const [a, b, c, d] = [pt(i, j), pt(i + 1, j), pt(i + 1, j + 1), pt(i, j + 1)]; for (const q of [a, b, c, a, c, d]) pos.push(q.x, q.y, q.z); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals();
      const ribs = Array.from({ length: 10 }, (_, i) => { const t = from + ((to - from) * (i + 0.5)) / 10, path = new THREE.CatmullRomCurve3(Array.from({ length: 9 }, (_x, j) => { const p = side(t, -1.8 + (3.6 * j) / 8); p.z = -(t - (from + to) / 2) * 62; return p.multiply(v3(0.97, 1, 1)); })); return new THREE.TubeGeometry(path, 14, 0.2, 5); });
      return join([shape(g), ...ribs.map((r) => shape(r))]);
    };
    const bow = add(half(0.56, 1), iron, 0, 0, -17, ship), stern = add(join([half(0, 0.5), at(new THREE.BoxGeometry(6, 4.4, 9), 0, 12, 4), at(new THREE.BoxGeometry(4.6, 2.6, 5), 0, 15.4, 3), at(new THREE.CylinderGeometry(1.3, 1.5, 7, 14), 0, 18, 8, [1, 1, 1], [0.2, 0, 0]), at(new THREE.BoxGeometry(9.5, 0.4, 25), 0, 9.8, 1)]), iron, 0, 0, 18, ship);
    bow.rotation.set(0.1, 0.22, 0.24); stern.rotation.set(-0.05, -0.12, -0.17);
    add(at(new THREE.CylinderGeometry(0.22, 0.4, 24, 8), 0, 11, 0, [1, 1, 1], [0, 0, 0.9]), iron, 8, 0, -14, ship);
    const lit = skin({ color: '#33251a', glow: '#ffbd63', tint: 0.4 }), row = join(Array.from({ length: 22 }, (_, i) => shape(at(new THREE.SphereGeometry(0.42, 8, 6), (i % 2 ? 1 : -1) * 5.95, 7.5, 11 - Math.floor(i / 2) * 2.1, [0.35, 1, 1]), 1.6)));
    const ports = add(row, lit, 0, 0, 18, ship); ports.rotation.copy(stern.rotation); lampOf('ports', ports, lit, '#ffbd63', 0);
    plan.crates.forEach((c, i) => {
      const s = skin({ color: '#d9803a', glow: '#ff5b3a', tint: 0.6 }), g = add(join([shape(new THREE.BoxGeometry(3, 2.2, 2.2), 0.25), ...[-1, 1].map((k) => shape(at(new THREE.BoxGeometry(0.3, 2.5, 2.5), k, 0, 0), 1.4)), shape(at(new THREE.SphereGeometry(0.4, 10, 8), 0, 1.3, 0), 2.6)]), s, c.x, ground(c) + 1.2, c.z);
      g.rotation.set(rng.range(-0.2, 0.2), rng.range(0, 3), rng.range(-0.2, 0.2)); lampOf('crate' + i, g, s, '#ff5b3a', 0);
    });
    const body = skin({ color: '#77637d', glow: '#58e0ff', tint: 0.5, move: 2, swing: [0.7, 3, 5, 0] }), fish = new THREE.Group(); scene.add(fish);
    const teeth = Array.from({ length: 16 }, (_, i) => { const a = -1.2 + (i / 15) * 2.4; return shape(at(new THREE.ConeGeometry(0.12, 0.8, 4), Math.sin(a) * 1.5, i % 2 ? 0.25 : -0.55, -1.6 - Math.cos(a) * 0.6, [1, i % 2 ? -1 : 1, 1]), 0.35); });
    add(join([shape(at(new THREE.SphereGeometry(2, 18, 12), 0, 0, 0, [0.95, 1, 1.15]), 0.03), shape(at(new THREE.ConeGeometry(1.4, 4.5, 10), 0, 0.2, 3.2, [0.7, 1, 1], [Math.PI / 2, 0, 0]), 0.03), shape(at(new THREE.BoxGeometry(0.1, 2.6, 1.6), 0, 0.2, 5.4), 0.1), ...teeth, shape(at(new THREE.SphereGeometry(0.22, 8, 6), 1.3, 0.9, -1.4), 1), shape(at(new THREE.SphereGeometry(0.22, 8, 6), -1.3, 0.9, -1.4), 1)]), body, 0, 0, 0, fish);
    const lure = skin({ color: '#bffaff', glow: '#7deeff' }); add(join([shape(at(new THREE.SphereGeometry(0.42, 10, 8), 0, 2.6, -3.6), 3), shape(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([v3(0, 1.8, -0.4), v3(0, 3.4, -1.8), v3(0, 2.6, -3.6)]), 10, 0.06, 5), 0.3)]), lure, 0, 0, 0, fish);
    body.uniforms.uGlow.value.multiplyScalar(0.5); lampOf('angler', fish, body, '#58e0ff', 0.15); fish.position.set(0, -200, 0);
  }

  /* ---- whales ---- */
  const cast = plan.id === 'whale' ? 4 : 0, family: THREE.Group[] = [];
  for (let i = 0; i < cast; i++) {
    const L = i ? 9 : 14, s = skin({ color: '#8fa9d6', glow: '#7fb8ff', tint: 0.25, move: 2, swing: [L * 0.16, 1.15, L, i * 1.7] }), profile = [[0, -1], [0.1, -0.97], [0.17, -0.8], [0.225, -0.5], [0.235, -0.2], [0.2, 0.15], [0.13, 0.5], [0.06, 0.8], [0.035, 0.95]].map(([r, z]) => new THREE.Vector2(r * L, z * L));
    const skinny = at(new THREE.LatheGeometry(profile, 26), 0, 0, 0, [1, 1, 0.86], [Math.PI / 2, 0, 0]), girth = (z: number) => { const k = Math.max(1, profile.findIndex((p) => p.y >= z * L)), a = profile[k - 1], b = profile[k]; return a.x + ((b.x - a.x) * (z * L - a.y)) / (b.y - a.y); };
    const fluke = (k: number) => { const f = new THREE.Shape(); f.moveTo(0, 0); f.quadraticCurveTo(L * 0.16, -L * 0.1, L * 0.34, L * 0.1); f.quadraticCurveTo(L * 0.18, L * 0.04, 0, L * 0.13); return at(new THREE.ExtrudeGeometry(f, { depth: L * 0.012, bevelEnabled: false, curveSegments: 8 }), 0, 0, L * 0.9, [k, 1, 1], [Math.PI / 2, 0, 0]); };
    const fin = (k: number) => { const f = new THREE.Shape(); f.moveTo(0, 0); f.quadraticCurveTo(L * 0.2, L * 0.03, L * 0.36, L * 0.26); f.quadraticCurveTo(L * 0.14, L * 0.2, 0, L * 0.15); return at(new THREE.ExtrudeGeometry(f, { depth: L * 0.02, bevelEnabled: false, curveSegments: 8 }), k * L * 0.19, -L * 0.08, -L * 0.42, [k, 1, 1], [Math.PI / 2 + 0.2, 0, 0]); };
    const spots = Array.from({ length: 30 }, (_, j) => { const k = j % 2 ? 1 : -1, z = -0.8 + (j / 30) * 1.5, up = Math.sin(j * 2.4) * 0.35, r = girth(z); return shape(at(new THREE.SphereGeometry(L * 0.0085, 6, 5), k * r * Math.cos(up) * 0.995, r * Math.sin(up) * 0.86, z * L), 7); });
    const g = new THREE.Group(); scene.add(g); family.push(g);
    s.side = THREE.DoubleSide;
    add(join([shape(skinny, 0.12), ...[1, -1].flatMap((k) => [shape(fluke(k), 0.3), shape(fin(k), 0.3)]), ...[1, -1].map((k) => shape(at(new THREE.SphereGeometry(L * 0.014, 8, 6), k * girth(-0.72) * 0.98, -L * 0.03, -L * 0.72), 5)), ...spots]), s, 0, 0, 0, g);
    lampOf(i ? 'pod' + i : 'whale', g, s, '#7fb8ff', 0.1); if (i) g.visible = false;
  }

  /* ---- the gate and the one who sleeps ---- */
  const state = { open: 0, look: 0 };
  if (plan.id === 'hadal') {
    boulders(rough ? 30 : 70, 170, 8);
    const spikes = scatter(rough ? 60 : 150, 190, (x, z) => { const off = Math.abs(x - trench(z, plan.seed % 9973)); if (off < TRENCH - 2 || off > TRENCH + 22) return null; const s = rng.range(1, 3.4); return { p: onFloor(x, z), s: v3(s * 0.7, s * 2.2, s * 0.7), r: new THREE.Euler(rng.range(-0.3, 0.3), rng.range(0, 6), rng.range(-0.3, 0.3)), c: colour(rng.range(0.7, 0.9), 0.7, 0.6) }; });
    const crystal = skin({ glow: '#a56bff', tint: 0.8 }), field = crowd(new THREE.ConeGeometry(1, 2, 5), crystal, spikes); if (field) lampOf('crystals', field, crystal, '#a56bff', 0.03);
    plan.gates.forEach((p, i) => {
      const g = new THREE.Group(); g.position.copy(onFloor(p.x, p.z)); scene.add(g);
      add(join([at(new THREE.TorusGeometry(13, 1.5, 8, 30, Math.PI), 0, 3, 0), at(new THREE.CylinderGeometry(1.6, 2.4, 9, 7), -13, -1, 0), at(new THREE.CylinderGeometry(1.6, 2.4, 9, 7), 13, -1, 0)]), skin({ color: '#8d86a8', tint: 0.35 }), 0, 0, 0, g);
      const veil = skin({ color: '#5a3bb0', glow: '#7b4dff', both: true, move: 3, swing: [0.02, 1.4, 0.5, i] }), bars = Array.from({ length: 11 }, (_, k) => { const x = -10 + k * 2, h = Math.sqrt(Math.max(1, 150 - x * x)); return shape(at(new THREE.CylinderGeometry(0.1, 0.16, h + 3, 6), x, (h + 3) / 2 - 1, 0), 1.2); });
      lampOf('gate' + i, add(join(bars), veil, 0, 0, 0, g), veil, '#7b4dff', 0.35);
      for (let k = 0; k < 8; k++) { const s = skin({ color: k < 4 ? '#2f7f96' : '#8f4f86', glow: k < 4 ? '#69e2ff' : '#ffb4f2', tint: 0.85 }), a = Math.PI * (0.5 - ((k % 4) - 1.5) * 0.17), r = k < 4 ? 15.4 : 18.4; const o = add(shape(new THREE.OctahedronGeometry(1.05, 0), 2), s, Math.cos(a) * r, 3 + Math.sin(a) * r, 0.5, g); lampOf('rune' + i + '-' + (8 + k), o, s, k < 4 ? '#69e2ff' : '#ffb4f2', 0.04); }
    });
    // The sleeper: an eye as big as a house, in a wall of coils.
    const home = new THREE.Group(); home.position.set(EYE.x, ground({ x: 0, z: EYE.z + 24 }) + 17, EYE.z - 14); scene.add(home);
    const ball = new THREE.ShaderMaterial({ uniforms: { ...shared, uOpen: { value: 0 }, uLook: { value: 0 } }, vertexShader: 'varying vec3 vP; varying vec3 vW; varying vec3 vN; void main() { vP = normalize(position); vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * w; }', fragmentShader: 'varying vec3 vP; varying vec3 vW; varying vec3 vN; uniform float uOpen; uniform float uLook;' + SONAR + `
void main() { vec3 p = vP; vec2 q = p.xy - vec2(uLook * 0.3, 0.0); float r = length(q), a = atan(q.y, q.x);
  float slit = length(q * vec2(5.2, 1.05)); float fibre = 0.6 + 0.4 * sin(a * 46.0 + sin(r * 30.0) * 2.0); float iris = smoothstep(0.62, 0.55, r) * step(0.0, p.z);
  vec3 c = mix(vec3(0.05, 0.03, 0.1), mix(vec3(1.0, 0.42, 0.08), vec3(1.0, 0.86, 0.3), smoothstep(0.55, 0.12, r)) * fibre, iris);
  c = mix(c, vec3(0.0), smoothstep(0.56, 0.48, slit) * iris); c += vec3(0.6, 0.9, 1.0) * smoothstep(0.1, 0.03, length(p.xy - vec2(-0.2, 0.26))) * uOpen;
  vec3 o = c * uOpen * 1.7 + sonar(vW, normalize(vN), 0.5) * 0.8; gl_FragColor = vec4(o, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}` });
    home.add(new THREE.Mesh(new THREE.SphereGeometry(12, 48, 32), ball));
    const hide = skin({ color: '#7a6d9c', tint: 0.3, both: true, glow: '#2c1857' }), lid = (up: number) => { const o = add(shape(new THREE.SphereGeometry(12.6, 40, 16, 0, Math.PI * 2, 0, Math.PI / 2), 0.3), hide, 0, 0, 0, home); o.userData.up = up; if (up < 0) o.rotation.z = Math.PI; return o; }, lids = [lid(1), lid(-1)];
    const coil = (r: number, x: number, y: number, z: number, thick: number, turn: number) => { const g = new THREE.TorusGeometry(r, thick, 14, 70), n = g.attributes.position, q = v3(); for (let i = 0; i < n.count; i++) { q.fromBufferAttribute(n, i); const a = Math.atan2(q.y, q.x), scale = 1 + 0.07 * Math.abs(Math.sin(a * 34)), ring = v3(Math.cos(a) * r, Math.sin(a) * r, 0); q.sub(ring).multiplyScalar(scale).add(ring); n.setXYZ(i, q.x, q.y, q.z); } g.computeVertexNormals(); return at(g, x, y, z, [1, 1, 1], [0.2, turn, 0]); };
    add(join([coil(19, 0, 0, -3, 6, 0), coil(31, 5, 3, -13, 7.5, 0.2), coil(44, -6, 4, -24, 8, -0.15), coil(17, 34, -6, 2, 4, 0.7), coil(17, -34, -4, 4, 4, -0.8)]), hide, 0, 0, 0, home);
    const crown = Array.from({ length: 9 }, (_, i) => { const a = Math.PI * (0.12 + (i / 8) * 0.76), r = 18, tip = 11 + (i % 2) * 6, d = v3(Math.cos(a), Math.sin(a), 0); return shape(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([d.clone().multiplyScalar(r), d.clone().multiplyScalar(r + tip * 0.6).add(v3(0, 1, 5)), d.clone().multiplyScalar(r + tip).add(v3(0, 4, 13))]), 14, 0.5, 6), 0.6); });
    const horn = skin({ color: '#a996e6', glow: '#8d5cff', tint: 0.4 }); lampOf('crown', add(join(crown), horn, 0, 0, 0, home), horn, '#8d5cff', 0.05);
    every.push((_dt, t) => { const breath = Math.sin((t * Math.PI) / 4) * 0.012; home.scale.setScalar(1 + breath); lids.forEach((l) => { l.rotation.x = l.userData.up * -(0.02 + state.open * 0.95); }); ball.uniforms.uOpen.value = state.open; ball.uniforms.uLook.value = state.look; });
  }

  /* ---- creatures ---- */
  const beasts: { c: Creature; o: THREE.Object3D; school?: THREE.InstancedMesh }[] = [];
  plan.creatures.forEach((c, i) => {
    const g = new THREE.Group(), y = ground(c) + c.h; g.position.set(c.x, y, c.z); scene.add(g);
    let s: Skin, color = '#7fe8ff';
    if (c.kind === 'manta') {
      s = skin({ color: '#7f9fd8', glow: color, tint: 0.4, both: true, move: 3, swing: [0.2, 1.9, 0.35, c.phase] });
      const wing = new THREE.PlaneGeometry(2, 1, 24, 8); wing.rotateX(-Math.PI / 2); const p = wing.attributes.position;
      for (let k = 0; k < p.count; k++) { const x = p.getX(k), z = p.getZ(k), a = Math.abs(x); p.setXYZ(k, x * 4.6, (0.5 - a * 0.45) * Math.max(0, 1 - (z * 2) ** 2) * 0.9, z * (4.2 * (1 - a ** 0.9) + 0.3) + a * 1.6); }
      wing.computeVertexNormals(); add(join([shape(wing, 0.2), shape(at(new THREE.CylinderGeometry(0.03, 0.12, 6, 5), 0, 0.1, 4.6, [1, 1, 1], [Math.PI / 2, 0, 0]), 0.5), ...[-1, 1].map((k) => shape(at(new THREE.ConeGeometry(0.2, 1.3, 6), k * 0.65, 0, -2.2, [1, 1, 1], [-Math.PI / 2, 0, 0]), 0.5))]), s, 0, 0, 0, g);
    } else if (c.kind === 'turtle') {
      color = '#8dffb2'; s = skin({ color: '#7fc08b', glow: color, tint: 0.6, both: true, move: 3, swing: [0.16, 1.5, 0.5, c.phase] });
      add(join([shape(at(new THREE.SphereGeometry(1.6, 16, 10), 0, 0.2, 0, [1, 0.5, 1.25]), 0.2), shape(at(new THREE.SphereGeometry(0.55, 10, 8), 0, 0.2, -2.5, [0.8, 0.8, 1.2]), 0.3), ...[-1, 1].flatMap((k) => [shape(at(new THREE.SphereGeometry(1, 10, 6), k * 2.2, 0, -1.1, [1.6, 0.12, 0.5], [0, k * 0.55, 0]), 0.3), shape(at(new THREE.SphereGeometry(0.6, 8, 5), k * 1.3, 0, 1.8, [1.1, 0.14, 0.5], [0, -k * 0.6, 0]), 0.3)])]), s, 0, 0, 0, g);
    } else if (c.kind === 'jelly') {
      color = i % 2 ? '#ff8ad8' : '#8f9dff'; s = skin({ color: '#c9b8f5', glow: color, tint: 0.5, both: true, move: 4, swing: [0.2, 1.9, 1, c.phase] });
      const bell = new THREE.LatheGeometry([[0, 1], [0.55, 0.92], [1, 0.6], [1.25, 0.1], [1.3, -0.3], [1.12, -0.42]].map(([x, z]) => new THREE.Vector2(x, z)), 20);
      add(join([shape(bell, 0.9), ...Array.from({ length: 9 }, (_, k) => { const a = (k / 9) * 6.28, l = 3 + (k % 3); return shape(at(new THREE.PlaneGeometry(0.05 + (k % 3) * 0.035, l, 1, 8), Math.cos(a) * 0.9, -l / 2 - 0.3, Math.sin(a) * 0.9, [1, 1, 1], [0, a, 0]), 0.8); })]), s, 0, 0, 0, g); g.scale.setScalar(1.5);
    } else {
      s = skin({ color: '#ffd27a', glow: '#ffd27a', tint: 0.8, move: 2, swing: [0.12, 9, 0.8, 0] }); color = '#ffd27a';
      const n = rough ? 26 : 60, body = join([at(new THREE.SphereGeometry(0.5, 8, 6), 0, 0, 0, [0.35, 0.6, 1.3]), at(new THREE.ConeGeometry(0.4, 0.6, 4), 0, 0, 0.8, [0.3, 1, 1], [-Math.PI / 2, 0, 0])]), school = new THREE.InstancedMesh(body, s, n);
      for (let k = 0; k < n; k++) school.setColorAt(k, colour(0.1 + rng.range(-0.05, 0.08), 0.9, 0.62)); school.frustumCulled = false; g.add(school); beasts.push({ c, o: g, school });
    }
    lampOf('creature' + i, g, s, color, c.kind === 'jelly' ? 0.22 : 0.02); if (c.kind !== 'fish') beasts.push({ c, o: g });
  });
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), one = v3(1, 1, 1);
  every.push((_dt, t) => {
    for (const { c, o, school } of beasts) {
      const w = { manta: 0.16, turtle: 0.11, jelly: 0.03, fish: 0.05 }[c.kind], a = c.phase + t * w, wide = c.kind === 'jelly' ? 1.5 : c.r, x = c.x + Math.cos(a) * wide, z = c.z + Math.sin(a) * wide;
      o.position.set(x, o.position.y + (ground({ x, z }) + c.h + Math.sin(t * 0.4 + c.phase) - o.position.y) * 0.05, z);
      if (school) { for (let k = 0; k < school.count; k++) { const b = t * (0.55 + (k % 5) * 0.05) + k * 2.399, r = 2.2 + (k % 9) * 0.55; school.setMatrixAt(k, M.compose(v3(Math.cos(b) * r, Math.sin(k * 1.7 + t * 0.5) * 2.3, Math.sin(b) * r), Q.setFromEuler(E.set(0, -b + Math.PI, 0)), one)); } school.instanceMatrix.needsUpdate = true; }
      else if (c.kind !== 'jelly') o.rotation.y = -a + Math.PI;
    }
  });

  /* ---- frame ---- */
  let nextPing = 0; const eyeAt = v3(plan.start.x, ground(plan.start) + 24, plan.start.z + 30), look = v3(plan.start.x, ground(plan.start) + 10, plan.start.z - 10), bow = v3(), want = v3(), aim = v3(), tmp = v3(); let began = 0;
  const resize = () => {
    stage.resize();
    const { w, h, dpr } = host.size, { safe } = host; flake.uniforms.uPixel.value = dot.uniforms.uPixel.value = (stage.software ? Math.min(0.6, dpr) : dpr) * (h / 900) ** 0.5;
    // The sub stays in the middle of the part that the pads do not cover.
    camera.setViewOffset(w, h, (w - (safe.x * 2 + safe.w)) / 2, (h - (safe.y + safe.h)) / 2, w, h); camera.fov = h > w ? 74 : 62; camera.updateProjectionMatrix();
  };
  resize();
  const world: World = {
    stage, ground, eye: state, bloomField: 0, pod: 0, focus: { at: v3(), weight: 0, back: 0 }, resize,
    project(p) { tmp.copy(p).project(camera); const { w, h } = host.size; return { x: (tmp.x * 0.5 + 0.5) * w, y: (-tmp.y * 0.5 + 0.5) * h, front: tmp.z < 1 }; },
    ping(row, from, power = 1) {
      const i = nextPing++ % PINGS_KEPT, k = PINGS[row];
      shared.uPing.value[i].set(from.x, from.y, from.z, shared.uTime.value); shared.uKind.value[i].set(k.range, k.sharp, power, 1.25 + (1 - k.sharp) * 0.8); shared.uHue.value[i].set(k.color);
      halos[i].position.copy(from); halos[i].material.uniforms.uColor.value.set(k.color); halos[i].userData = { row, born: shared.uTime.value };
    },
    flash(id, amount = 1) { flashes.set(id, Math.max(flashes.get(id) ?? 0, amount)); },
    keep(id, level) { held.set(id, level); },
    position(id) { return lights.get(id)?.mesh.getWorldPosition(v3()) ?? null; },
    place(id, p, turn) { const l = lights.get(id); if (!l) return; l.mesh.position.copy(p); if (turn !== undefined) l.mesh.rotation.y = turn; l.mesh.visible = true; },
    hide(id) { const l = lights.get(id); if (l) l.mesh.visible = false; },
    frame(dt, sub, thrust, turn) {
      shared.uTime.value += dt; const t = shared.uTime.value; began += dt;
      bow.set(Math.sin(sub.heading), 0, -Math.cos(sub.heading));
      boat.position.set(sub.x, sub.y + (host.calm ? 0 : Math.sin(t * 1.1) * 0.12), sub.z); boat.rotation.set(0, -sub.heading, 0); boat.rotateX(host.calm ? 0 : -sub.speed * 0.006); boat.rotateZ(host.calm ? 0 : -turn * 0.22);
      screw.rotation.z += dt * (1 + thrust * 16);
      shared.uSub.value.copy(boat.position); shared.uBow.value.copy(bow);
      for (const f of every) f(dt, t);
      for (const [id, l] of lights) { const goal = held.get(id) ?? 0, f = flashes.get(id) ?? 0; l.level += (goal - l.level) * (1 - Math.exp(-3 * dt)); if (f > 0) flashes.set(id, Math.max(0, f - dt * 0.9)); (l.skin.uniforms.uGlow.value as THREE.Color).copy(l.base).multiplyScalar(l.level + f * f); }
      halos.forEach((o, i) => { const age = t - (o.userData.born ?? -99), k = PINGS[o.userData.row ?? 0], r = age * SPEED; o.visible = age >= 0 && r < k.range; if (o.visible) { o.scale.set(r + 0.01, r + 0.01, 1); halos[i].material.uniforms.uA.value = (1 - r / k.range) * 0.5; } });
      if (lastCrumb.distanceTo(boat.position) > 6) { lastCrumb = boat.position.clone(); crumbs.set([sub.x - bow.x * 3, sub.y - 0.6, sub.z - bow.z * 3], (crumb++ % TRAIL) * 3); trail.attributes.position.needsUpdate = true; }
      // The camera hangs behind, never inside a hill or a wall of kelp.
      const tight = plan.id === 'kelp' ? 0.72 : 1, tall = host.size.h > host.size.w ? 1.18 : 1, back = (11.5 * tight + world.focus.back) * tall, up = (5 * tight + world.focus.back * 0.3) * tall;
      want.set(sub.x - bow.x * back, sub.y + up, sub.z - bow.z * back); want.y = Math.max(want.y, ground(want) + 2.4);
      // Beside the wreck it climbs until it can see the sub over the hull.
      if (plan.id === 'wreck') { for (const k of [0.3, 0.6, 1, 1.3]) { const top = under(plan, sub.x - bow.x * back * k, sub.z - bow.z * back * k) + 3; if (top > sub.y) want.y = Math.max(want.y, Math.min(sub.y + 24, sub.y + (top - sub.y) / k)); } eyeAt.y = Math.max(eyeAt.y, under(plan, eyeAt.x, eyeAt.z) + 2.5); }
      aim.set(sub.x + bow.x * 12, sub.y - 0.6, sub.z + bow.z * 12).lerp(world.focus.at, world.focus.weight);
      const ease = 1 - Math.exp(-dt * (began < 2.6 ? 1.3 : 3.4)); eyeAt.lerp(want, ease); look.lerp(aim, 1 - Math.exp(-dt * (began < 2.6 ? 1.6 : 4.5)));
      camera.position.copy(eyeAt); camera.lookAt(look);
      if (world.bloomField > 0) { held.set('crystals', 0.03 + world.bloomField * 0.9); held.set('crown', 0.05 + world.bloomField); }
      stage.render();
    },
    dispose() { stage.dispose(); skins.forEach((s) => s.dispose()); lights.clear(); },
  };
  return world;
}
