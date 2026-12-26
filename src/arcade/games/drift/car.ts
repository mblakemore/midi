/** The hover cars: faceted hulls built from points, with light where the speed comes from. */
import * as THREE from 'three';
import { ConvexGeometry } from 'three/examples/jsm/geometries/ConvexGeometry.js';
import { flameFrag, flameVert, ghostFrag, ghostVert, glowVert, underFrag } from './shaders';

type P = [number, number, number];
const hull = (points: P[]) => new ConvexGeometry(points.flatMap(([x, y, z]) => (x ? [new THREE.Vector3(x, y, z), new THREE.Vector3(-x, y, z)] : [new THREE.Vector3(0, y, z)])));
const side = (points: P[], s: number) => new ConvexGeometry(points.map(([x, y, z]) => new THREE.Vector3(x * s, y, z)));

export interface Car { group: THREE.Group; set(power: number, brake: number, time: number, kick: number): void }
/** shape 0 is the player's; 1 to 3 are the rivals. The nose points to -z. */
export function makeCar(color: string, glow: string, shape: number, envIntensity: number): Car {
  const group = new THREE.Group(), w = [1, 1.08, 0.9, 1.12][shape], len = [1, 0.94, 1.1, 0.9][shape], tall = [1, 1.1, 0.85, 1.25][shape];
  const paint = new THREE.MeshStandardMaterial({ color, metalness: 0.55, roughness: 0.28, flatShading: true, envMapIntensity: envIntensity }), dark = new THREE.MeshStandardMaterial({ color: '#15122b', metalness: 0.7, roughness: 0.35, flatShading: true, envMapIntensity: envIntensity });
  const glass = new THREE.MeshStandardMaterial({ color: '#0a1230', metalness: 0.9, roughness: 0.08, envMapIntensity: envIntensity * 1.6 });
  const light = new THREE.MeshBasicMaterial({ color: new THREE.Color(glow).multiplyScalar(2.2) }), tail = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ff2a55').multiplyScalar(2) }), white = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffffff').multiplyScalar(1.6) });
  const add = (g: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); group.add(o); return o; };
  add(hull([[0.18, 0.02, -2.5], [0.72, 0, -1.4], [0.95, 0.02, 0.9], [0.8, 0.1, 1.75], [0.5, 0.42, 0.9], [0.62, 0.36, 1.7], [0.42, 0.34, -0.7], [0.12, 0.12, -2.35]]), paint);
  add(hull([[0.34, 0.34, -0.75], [0.4, 0.36, 0.85], [0.2, 0.68, 0.05], [0.18, 0.62, 0.7], [0.12, 0.3, -1.15]]), glass);
  add(hull([[1.0, -0.12, 1.6], [0.8, -0.14, -1.5], [0.15, -0.12, -2.3], [0.8, 0.06, 1.8], [0.6, 0.02, -1.5]]), dark);
  for (const s of [-1, 1]) {
    // Pontoons with a light running along them, fins and engines.
    add(side([[1.02, -0.16, -1.75], [1.36, -0.14, -0.9], [1.42, -0.14, 1.5], [1.06, -0.16, 1.7], [1.08, 0.2, -0.6], [1.34, 0.24, 0.9], [1.1, 0.3, 1.5], [1.32, 0.26, 1.55]], s), paint);
    add(new THREE.BoxGeometry(0.05, 0.05, 2.5), light, s * 1.4, 0.06, 0.2);
    add(side([[0.8, 0.1, -0.4], [1.12, 0.05, -0.5], [0.8, 0.18, 0.9], [1.12, 0.15, 0.9], [0.8, 0.02, 0.9], [1.12, 0, 0.9]], s), dark);
    add(side(shape === 2 ? [[0.62, 0.3, 0.9], [0.7, 0.3, 1.8], [0.98, 0.98, 1.95], [0.94, 0.95, 1.55], [0.66, 0.3, 1.8]] : [[1.16, 0.2, 0.7], [1.24, 0.2, 1.65], [1.3, 0.78, 1.9], [1.26, 0.74, 1.45], [1.2, 0.2, 1.65]], s), dark);
    const engine = add(new THREE.CylinderGeometry(0.2, 0.24, 0.34, 14), dark, s * 1.22, 0.04, 1.75); engine.rotation.x = Math.PI / 2;
    const core = add(new THREE.CircleGeometry(0.17, 16), light, s * 1.22, 0.04, 1.93); core.name = 'core';
    add(new THREE.BoxGeometry(0.42, 0.06, 0.05), tail, s * 0.46, 0.26, 1.74);
    add(new THREE.BoxGeometry(0.3, 0.035, 0.05), white, s * 0.36, 0.1, -2.02).rotation.y = -s * 0.42;
  }
  if (shape !== 2) { add(new THREE.BoxGeometry(2.5, 0.05, 0.34), paint, 0, 0.8, 1.72); add(new THREE.BoxGeometry(2.3, 0.025, 0.04), light, 0, 0.8, 1.9); }
  if (shape === 0) add(new THREE.BoxGeometry(0.16, 0.012, 1.5), light, 0, 0.36, -1.35).rotation.x = -0.13;
  const flames: THREE.ShaderMaterial[] = [];
  for (const s of [-1, 1]) {
    const m = new THREE.ShaderMaterial({ vertexShader: flameVert, fragmentShader: flameFrag, uniforms: { uColor: { value: new THREE.Color(glow) }, uPower: { value: 1 }, uLong: { value: 1 }, uTime: { value: 0 } }, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    const f = add(new THREE.CylinderGeometry(0.2, 0.2, 1, 12, 8, true), m, s * 1.22, 0.04, 1.93); f.rotation.x = Math.PI / 2; f.frustumCulled = false; flames.push(m);
  }
  const under = new THREE.ShaderMaterial({ vertexShader: glowVert, fragmentShader: underFrag, uniforms: { uColor: { value: new THREE.Color(glow) }, uPower: { value: 0.8 } }, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
  const pool = add(new THREE.PlaneGeometry(5.6, 7.6), under, 0, -0.62, 0.1); pool.rotation.x = -Math.PI / 2;
  group.scale.set(w, tall, len);
  return {
    group,
    set(power, brake, time, kick) {
      for (const f of flames) { f.uniforms.uLong.value = 0.5 + power * 2.6; f.uniforms.uPower.value = 0.35 + power * 0.8; f.uniforms.uTime.value = time; }
      under.uniforms.uPower.value = 0.45 + kick * 0.5 + power * 0.25; tail.color.set('#ff2a55').multiplyScalar(1.3 + brake * 3);
    },
  };
}
/** The same outline in light only: your best run. */
export function makeGhost(color: string): THREE.Mesh {
  const g = hull([[0.18, 0.02, -2.5], [1.36, -0.14, -0.9], [1.42, -0.14, 1.6], [0.5, 0.45, 0.9], [0.2, 0.7, 0.05], [1.26, 0.7, 1.7], [0.12, 0.12, -2.35]]);
  return new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader: ghostVert, fragmentShader: ghostFrag, uniforms: { uColor: { value: new THREE.Color(color) } }, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
}
