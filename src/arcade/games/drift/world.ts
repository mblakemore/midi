/** Everything you see in Neon Drift: a road of light, the city that rises beside it, weather, cars and sparks. */
import * as THREE from 'three';
import type { Rng } from '../../../music/rng';
import { clamp, damp, ease, lerp, Shake } from '../../kit/draw';
import { createStage3D, type Stage3D } from '../../kit/three';
import type { GameHost } from '../../types';
import { makeCar, makeGhost, type Car } from './car';
import { AIR, laneX, WALL_AFTER, type Race } from './logic';
import { HALF, LANE, makeFrame, ribbon, RoadPath, type Frame } from './path';
import * as S from './shaders';
import type { Track } from './tracks';

const CARS: [string, string][] = [['#ff2e93', '#22d3ee'], ['#7b2cff', '#c58bff'], ['#ffb21c', '#ffe08a'], ['#1fc7a0', '#8dffd9']];
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), V2 = new THREE.Vector3(), ONE = new THREE.Vector3(1, 1, 1), BASIS = new THREE.Matrix4();
type Uniforms = Record<string, THREE.IUniform>;
export interface Tag { x: number; y: number; near: number; show: boolean }

export class World {
  readonly stage: Stage3D; readonly path: RoadPath;
  private u: Uniforms; private car: Car; private rivals: Car[]; private ghost: THREE.Mesh | null = null;
  private orbs: THREE.InstancedMesh; private walls: THREE.InstancedMesh; private strips: THREE.InstancedMesh; private lows: THREE.InstancedMesh; private gates: THREE.InstancedMesh;
  private ring: THREE.Mesh; private target: THREE.Mesh; private sky: THREE.Mesh; private ground: THREE.Mesh; private key: THREE.DirectionalLight;
  private falls: { m: THREE.ShaderMaterial; o: THREE.Object3D; streak: boolean }[] = [];
  private bits: { x: number; y: number; z: number; vx: number; vy: number; vz: number; age: number; life: number; size: number; r: number; g: number; b: number; fall: number }[] = [];
  private spark: THREE.BufferGeometry; private sparkM: THREE.ShaderMaterial;
  private env: THREE.WebGLRenderTarget | null = null;
  private f: Frame = makeFrame(); private g: Frame = makeFrame(); private cam = new THREE.Vector3(); private look = new THREE.Vector3(); private camReady = false;
  private shake: Shake; private fov = 60; private yaw = 0; private roll = 0; private flash = 0; private lastX = 0; private open = 0.35; private smashed = new Set<number>(); private bump = 0;
  private bands = [0.4, 0.4, 0.4, 0.4]; private finishGate: THREE.Group;
  readonly carTag: Tag = { x: 0, y: 0, near: 0, show: false }; readonly tags: Tag[];

  constructor(private host: GameHost, private track: Track, private race: Race, rng: Rng) {
    const look = track.look, chart = race.chart, stage = this.stage = createStage3D(host, { fov: 60, near: 0.3, far: 1600, background: look.top, bloom: 0.62 }), { scene } = stage, soft = stage.software;
    stage.bloom(0.3, 0.45, 0.92);
    this.shake = new Shake(host);
    const path = this.path = new RoadPath(chart, track, rng), c = (h: string, k = 1) => new THREE.Color(h).multiplyScalar(k), fog = c(look.horizon).lerp(c(look.middle), 0.55).multiplyScalar(0.55);
    const u: Uniforms = this.u = { uBeat: { value: 0 }, uTime: { value: 0 }, uKick: { value: 0 }, uFlow: { value: 0.4 }, uOpen: { value: 0.35 }, uDrive: { value: 0 }, uFogC: { value: fog }, uFogD: { value: soft ? 0.0042 : 0.0031 }, uLeft: { value: c(look.left) }, uRight: { value: c(look.right) }, uOrb: { value: c(look.orb) } };
    this.fogs[0].copy(fog);
    const mat = (vertexShader: string, fragmentShader: string, own: Uniforms = {}, o: THREE.ShaderMaterialParameters = {}) => new THREE.ShaderMaterial({ vertexShader, fragmentShader, uniforms: { ...u, ...own }, ...o });
    const v = (value: unknown): THREE.IUniform => ({ value }), sunDir = new THREE.Vector3(look.scenery === 'sky' ? -0.35 : 0.05, look.scenery === 'sky' ? 0.2 : 0.13, -1).normalize();

    this.sky = new THREE.Mesh(new THREE.SphereGeometry(900, 40, 24), mat(S.skyVert, S.skyFrag, { uTop: v(c(look.top)), uMiddle: v(c(look.middle)), uHorizon: v(c(look.horizon)), uSun: v(c(look.sun ?? '#000000')), uSunOn: v(look.sun ? (look.scenery === 'harbor' ? 2 : 1) : 0), uSunDir: v(sunDir), uStars: v(look.stars), uAurora: v(soft ? 0 : look.aurora), uDawn: v(0), uSpace: this.space }, { side: THREE.BackSide, depthWrite: false }));
    this.sky.frustumCulled = false; this.sky.renderOrder = -10; scene.add(this.sky);
    if (!soft) { const p = new THREE.PMREMGenerator(stage.renderer), small = new THREE.Scene(); small.add(this.sky.clone()); this.env = p.fromScene(small, 0.02, 1, 2000); scene.environment = this.env.texture; p.dispose(); }
    scene.add(new THREE.HemisphereLight(c(look.middle).lerp(c('#ffffff'), 0.4), c(look.ground), soft ? 2.6 : 0.9));
    this.key = new THREE.DirectionalLight(c(look.sun ?? look.right).lerp(c('#ffffff'), 0.45), 2.1); scene.add(this.key, this.key.target);

    const floor = path.low - (look.scenery === 'sky' ? 46 : 13);
    this.ground = new THREE.Mesh(new THREE.PlaneGeometry(3200, 3200, 1, 1), mat(S.groundVert, S.groundFrag, { uGround: v(c(look.ground)), uHorizon: v(c(look.horizon)), uSun: v(c(look.sun ?? '#000000')), uSunDir: v(sunDir), uSpace: this.space, uKind: v({ harbor: 0, night: 0, market: 1, canyon: 2, sky: 3 }[look.scenery]) }));
    this.ground.rotation.x = -Math.PI / 2; this.ground.position.y = floor; this.ground.frustumCulled = false; scene.add(this.ground);

    // The road, in pieces that can be culled.
    const wide = v(HALF), unit = v(track.unit), wet = v(look.rain ? 1 : 0.25), last = path.beats, per = soft ? 2 : 4;
    const road = mat(S.roadVert, S.roadFrag, { uWide: wide, uUnit: unit, uWet: wet }, { transparent: true }), skirt = mat(S.roadVert, S.skirtFrag, { uUnit: unit }, { transparent: true, side: THREE.DoubleSide });
    const rail = [look.left, look.right].map((h) => mat(S.roadVert, S.railFrag, { uColor: v(c(h)) }, { transparent: true, side: THREE.DoubleSide }));
    const put = (from: number, to: number, profile: [number, number][], m: THREE.Material, p = per) => { const o = new THREE.Mesh(ribbon(path, from, to, profile, p), m); scene.add(o); return o; };
    for (let b = 0; b < last; b += 16) {
      const to = Math.min(last, b + 16);
      put(b, to, [[-HALF, 0], [0, 0], [HALF, 0]], road).renderOrder = 1; put(b, to, [[-HALF - 0.25, 0.1], [-HALF + 0.8, -1.3], [HALF - 0.8, -1.3], [HALF + 0.25, 0.1]], skirt);
      put(b, to, [[-HALF - 0.28, 0.02], [-HALF - 0.32, 0.62], [-HALF - 0.06, 0.62], [-HALF - 0.04, 0.02]], rail[0]); put(b, to, [[HALF + 0.04, 0.02], [HALF + 0.06, 0.62], [HALF + 0.32, 0.62], [HALF + 0.28, 0.02]], rail[1]);
    }
    // Every build is a tunnel whose mouth is the drop.
    for (const s of chart.sections) if (s.kind === 'build' || s.kind === 'build2') {
      const arch: [number, number][] = Array.from({ length: 15 }, (_, i) => { const a = Math.PI * (1.08 - 1.16 * (i / 14)); return [Math.cos(a) * 11.5, Math.sin(a) * 10.2 - 0.3]; }), from = s.from + (s.to - s.from) * 0.25;
      put(from, s.to, arch, mat(S.roadVert.replace('p.y += -14.*pow(smoothstep(19.,27.,ahead),2.);', ''), S.tunnelFrag, { uFrom: v(from), uTo: v(s.to) }, { side: THREE.DoubleSide }));
    }
    this.buildCity(rng, mat, v, floor, soft);

    // Things on the road.
    const pool = (g: THREE.BufferGeometry, m: THREE.Material, n: number) => { const o = new THREE.InstancedMesh(g, m, n); o.frustumCulled = false; o.count = 0; scene.add(o); return o; };
    this.orbs = pool(new THREE.OctahedronGeometry(0.62, 0), new THREE.MeshStandardMaterial({ color: look.orb, emissive: look.orb, emissiveIntensity: 1.5, metalness: 0.2, roughness: 0.3, flatShading: true }), 48);
    const sign = (mode: number) => mat(S.signVert, S.signFrag, { uMode: v(mode) }, { transparent: true, side: THREE.DoubleSide, depthWrite: mode === 2 });
    this.walls = pool(new THREE.PlaneGeometry(3.15, 2.6), sign(0), 64); this.strips = pool(new THREE.PlaneGeometry(HALF * 2, 7), sign(1), 8); this.lows = pool(new THREE.PlaneGeometry(HALF * 2, 1.15), sign(2), 8);
    this.walls.renderOrder = this.strips.renderOrder = this.lows.renderOrder = 2;
    const sides = { harbor: 4, market: 8, canyon: 6, sky: 56, night: 3 }[look.scenery];
    this.gates = pool(new THREE.TorusGeometry(11.6, 0.2, 5, sides), new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: true }), 12);
    this.gates.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(12 * 3).fill(1), 3);

    this.finishGate = this.makeFinish(look.left, look.right); scene.add(this.finishGate); this.finishGate.visible = !race.o.endless;
    if (!race.o.endless) { path.at(chart.finish, this.f); this.finishGate.position.copy(this.f.p); this.finishGate.quaternion.copy(this.face(this.f)); }

    const env = soft ? 0 : 0.5;
    this.car = makeCar(...CARS[0], 0, env); scene.add(this.car.group);
    this.rivals = race.rivals.map((_, i) => { const r = makeCar(...CARS[i + 1], i + 1, env); scene.add(r.group); return r; });
    this.tags = race.rivals.map(() => ({ x: 0, y: 0, near: 0, show: false }));
    if (race.o.ghost?.d.length) { this.ghost = makeGhost('#9fe8ff'); scene.add(this.ghost); }
    const ringM = (power: number) => new THREE.ShaderMaterial({ vertexShader: S.glowVert, fragmentShader: S.ringFrag, uniforms: { uColor: v(c('#ffffff')), uPower: v(power) }, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
    this.ring = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), ringM(1)); this.target = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), ringM(0.5)); this.ring.renderOrder = this.target.renderOrder = 3; scene.add(this.ring, this.target);

    this.spark = new THREE.BufferGeometry();
    for (const [name, n] of [['position', 3], ['aColor', 3], ['aSize', 1]] as const) this.spark.setAttribute(name, new THREE.BufferAttribute(new Float32Array(700 * n), n).setUsage(THREE.DynamicDrawUsage));
    this.sparkM = new THREE.ShaderMaterial({ vertexShader: S.sparkVert, fragmentShader: S.sparkFrag, uniforms: { uScale: v(600) }, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
    const sparks = new THREE.Points(this.spark, this.sparkM); sparks.frustumCulled = false; sparks.renderOrder = 5; scene.add(sparks);
    if (look.rain) this.fall(rng, soft ? 500 : 1500, true, '#7fb8c8', 0.32, [0, -46, 0], [0.05, 0.9, 0], [70, 40, 90]);
    if (look.snow) this.fall(rng, soft ? 250 : 900, false, '#d8f6ff', 0.75, [3, -3.5, 5], [0, 0, 0], [90, 45, 110]);
    if (!host.calm) this.fall(rng, soft ? 90 : 260, true, '#cfe8ff', 0, [0, 0, 0], [0, 0, 1], [46, 26, 90], true);
    this.resize();
  }
  private fall(rng: Rng, n: number, lines: boolean, color: string, power: number, speed: number[], tail: number[], box: number[], streak = false): void {
    const g = new THREE.BufferGeometry(), seed: number[] = [], end: number[] = [], k = lines ? 2 : 1;
    for (let i = 0; i < n; i++) { const s = [rng(), rng(), rng()]; for (let e = 0; e < k; e++) { seed.push(...s); end.push(e); } }
    g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(n * k * 3), 3)); g.setAttribute('aSeed', new THREE.Float32BufferAttribute(seed, 3)); g.setAttribute('aEnd', new THREE.Float32BufferAttribute(end, 1));
    const m = new THREE.ShaderMaterial({ vertexShader: S.fallVert, fragmentShader: S.fallFrag, uniforms: { uTime: this.u.uTime, uCam: { value: this.cam }, uPower: { value: power }, uFall: { value: new THREE.Vector3(...speed) }, uTail: { value: new THREE.Vector3(...tail) }, uBox: { value: new THREE.Vector3(...box) }, uColor: { value: new THREE.Color(color) } }, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
    const o = lines ? new THREE.LineSegments(g, m) : new THREE.Points(g, m); o.frustumCulled = false; o.renderOrder = 4; this.stage.scene.add(o); this.falls.push({ m, o, streak });
  }
  private makeFinish(left: string, right: string): THREE.Group {
    const g = new THREE.Group(), lit = (h: string) => new THREE.MeshBasicMaterial({ color: new THREE.Color(h).multiplyScalar(1.7) }), canvas = document.createElement('canvas'), dark = new THREE.MeshStandardMaterial({ color: '#17132e', metalness: 0.6, roughness: 0.4 });
    canvas.width = 512; canvas.height = 64; const p = canvas.getContext('2d') as CanvasRenderingContext2D;
    for (let y = 0; y < 4; y++) for (let x = 0; x < 32; x++) { p.fillStyle = (x + y) % 2 ? '#ffffff' : '#0a0818'; p.fillRect(x * 16, y * 16, 16, 16); }
    const map = new THREE.CanvasTexture(canvas); map.colorSpace = THREE.SRGBColorSpace;
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(20, 2.5), new THREE.MeshBasicMaterial({ map, side: THREE.DoubleSide })); sign.position.y = 10.6; g.add(sign);
    for (const s of [-1, 1]) { const post = new THREE.Mesh(new THREE.BoxGeometry(1.1, 13, 1.1), dark), strip = new THREE.Mesh(new THREE.BoxGeometry(0.2, 12, 0.2), lit(s < 0 ? left : right)); post.position.set(s * 10.4, 6, 0); strip.position.set(s * 9.75, 6, 0.4); g.add(post, strip); }
    for (const y of [9.1, 12.1]) { const bar = new THREE.Mesh(new THREE.BoxGeometry(20, 0.18, 0.2), lit(y < 10 ? left : right)); bar.position.y = y; g.add(bar); }
    const carpet = new THREE.Mesh(new THREE.PlaneGeometry(HALF * 2, 1.9), new THREE.MeshBasicMaterial({ map })); carpet.rotation.x = -Math.PI / 2; carpet.position.y = 0.06; carpet.renderOrder = 2; g.add(carpet);
    return g;
  }
  private buildCity(rng: Rng, mat: (v: string, f: string, own?: Uniforms, o?: THREE.ShaderMaterialParameters) => THREE.ShaderMaterial, v: (x: unknown) => THREE.IUniform, floor: number, soft: boolean): void {
    const { look, unit } = this.track, { path, f } = this, kind = look.scenery, [a, b, c] = look.lights.map((h) => new THREE.Color(h)), rocks = kind === 'canyon', sky = kind === 'sky';
    const m = mat(S.cityVert, S.cityFrag, { uWall: v(new THREE.Color(look.wall)), uL0: v(a), uL1: v(b), uL2: v(c), uMode: v(rocks ? 1 : 0), uBands: v(this.bandVec) });
    const box = rocks ? new THREE.CylinderGeometry(0.16, 0.5, 1, 6, 1).toNonIndexed() : sky ? new THREE.CylinderGeometry(0.5, 0.12, 1, 8, 1) : new THREE.BoxGeometry(1, 1, 1); if (rocks) box.computeVertexNormals();
    type Spot = { m: THREE.Matrix4; info: number[]; size: number[] };
    let spots: Spot[] = [], at = 0; const chunk = 24;
    const flush = () => {
      if (spots.length) {
        const g = box.clone(), o = new THREE.InstancedMesh(g, m, spots.length);
        g.setAttribute('aInfo', new THREE.InstancedBufferAttribute(new Float32Array(spots.flatMap((s) => s.info)), 4)); g.setAttribute('aSize', new THREE.InstancedBufferAttribute(new Float32Array(spots.flatMap((s) => s.size)), 3));
        spots.forEach((s, i) => o.setMatrixAt(i, s.m)); o.computeBoundingSphere(); this.stage.scene.add(o);
      }
      spots = [];
    };
    const rows: [number, number, number, number, number][] = kind === 'market' ? [[13, 18, 8, 13, 22], [26, 46, 12, 20, 44], [60, 110, 16, 28, 80]] : rocks ? [[15, 24, 5, 10, 24], [30, 56, 12, 22, 60], [70, 150, 26, 50, 130]] : sky ? [[22, 50, 5, 11, 44], [60, 150, 12, 26, 100]] : [[17, 28, 7, 13, 26], [36, 70, 10, 18, 58], [80, 170, 16, 32, 110]];
    const near = { harbor: 0.62, market: 1.35, canyon: 1.1, sky: 0.5, night: 0.95 }[kind];
    for (let beat = 1; beat < path.beats - 4; beat += (soft ? 2.2 : 1) * (12 / unit) / near) {
      if (beat - at > chunk) { flush(); at = beat; }
      path.at(beat, f);
      for (const s of [-1, 1]) rows.forEach(([lo, hi, w0, w1, tall], row) => {
        if (rng() > [0.8, 0.62, 0.42][row]) return;
        const d = rng.range(lo, hi), along = rng.range(-6, 6), x = f.p.x + s * d * f.r.x + f.t.x * along, z = f.p.z + s * d * f.r.z + f.t.z * along, w = rng.range(w0, w1), dep = rng.range(w0, w1);
        if (path.clear(x, z, beat, 16) < HALF + 4 + Math.max(w, dep) * 0.72) return;
        const up = f.p.y - floor, h = sky ? tall * rng.range(0.6, 1.5) : up + tall * rng.range(0.15, 1) ** 1.6 * (row ? 1 : 0.8), y = sky ? f.p.y + rng.range(-34, 6) - h * 0.2 : floor + h / 2;
        Q.setFromEuler(new THREE.Euler(rocks ? rng.range(-0.28, 0.28) : 0, rocks ? rng.range(0, 6) : Math.atan2(-f.t.x, -f.t.z) + (rng.chance(0.2) ? 0.5 : 0), rocks ? s * rng.range(-0.05, 0.34) : 0));
        spots.push({ m: new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), Q, new THREE.Vector3(w, h, dep)), info: [beat, rng(), rng(), rng()], size: [w, h, dep] });
      });
    }
    flush(); box.dispose();
    if (kind === 'market') this.lanterns(rng); if (kind === 'market' || kind === 'harbor' || kind === 'night') this.signs(rng, look.lights);
  }
  /** 0 on the ground, 1 above the air. */
  private space: THREE.IUniform<number> = { value: 0 }; private fogs: [THREE.Color, THREE.Color] = [new THREE.Color(), new THREE.Color('#0a1a4a').multiplyScalar(0.35)];
  private bandVec = new THREE.Vector4(0.4, 0.4, 0.4, 0.4);
  /** Strings of paper lanterns across the road. */
  private lanterns(rng: Rng): void {
    const { path, f } = this, spots: [THREE.Vector3, number][] = [];
    for (let b = 6; b < path.beats; b += 2) { path.at(b + 0.5, f); for (let i = 0; i < 9; i++) { const k = i / 4 - 1; spots.push([f.p.clone().addScaledVector(f.r, k * 12).addScaledVector(f.u, 8.6 + k * k * 3.2 + rng.range(-0.15, 0.15)), rng()]); } }
    const o = new THREE.InstancedMesh(new THREE.SphereGeometry(0.52, 10, 8), new THREE.MeshBasicMaterial(), spots.length), col = new THREE.Color();
    spots.forEach(([p, s], i) => { o.setMatrixAt(i, M.compose(p, Q.identity(), V.set(1, 1.25, 1))); o.setColorAt(i, col.set(s < 0.6 ? '#ff7a2a' : s < 0.85 ? '#ffc04d' : '#ff3b4e').multiplyScalar(1.5)); });
    o.computeBoundingSphere(); this.stage.scene.add(o);
  }
  /** Neon signs with invented letters and little pictures. */
  private signs(rng: Rng, colors: string[]): void {
    const canvas = document.createElement('canvas'), cells = 8; canvas.width = 1024; canvas.height = 256; const g = canvas.getContext('2d') as CanvasRenderingContext2D;
    for (let i = 0; i < cells; i++) {
      const x = i * 128, color = colors[i % colors.length]; g.save(); g.translate(x, 0); g.fillStyle = '#0b0a1c'; g.fillRect(4, 4, 120, 248); g.strokeStyle = color; g.lineWidth = 6; g.strokeRect(10, 10, 108, 236); g.lineCap = g.lineJoin = 'round'; g.lineWidth = 9;
      for (let k = 0; k < 3; k++) {
        const cy = 50 + k * 78; g.strokeStyle = k === i % 3 ? '#ffffff' : color; g.beginPath();
        if (k === 0) { const t = i % 4; if (t === 0) { g.arc(64, cy + 4, 22, 0, Math.PI); g.moveTo(38, cy + 4); g.lineTo(90, cy + 4); g.moveTo(54, cy - 8); g.lineTo(54, cy - 20); g.moveTo(72, cy - 8); g.lineTo(72, cy - 20); } else if (t === 1) { g.ellipse(58, cy, 24, 14, 0, 0, 7); g.moveTo(80, cy); g.lineTo(96, cy - 13); g.lineTo(96, cy + 13); g.closePath(); } else if (t === 2) { g.moveTo(52, cy + 16); g.lineTo(52, cy - 20); g.lineTo(84, cy - 26); g.lineTo(84, cy + 10); g.moveTo(52, cy + 16); g.arc(44, cy + 16, 8, 0, 7); g.moveTo(84, cy + 10); g.arc(76, cy + 10, 8, 0, 7); } else for (let q = 0; q < 11; q++) { const a = (q * Math.PI) / 5 - Math.PI / 2, r = q % 2 ? 11 : 27; g.lineTo(64 + Math.cos(a) * r, cy + Math.sin(a) * r); } }
        else for (let q = 0; q < 4; q++) { const h = rng.chance(0.5), p = rng.int(0, 2) * 20 - 20; g.moveTo(h ? 40 : 64 + p, h ? cy + p : cy - 24); g.lineTo(h ? 88 : 64 + p, h ? cy + p : cy + 24); }
        g.stroke();
      }
      g.restore();
    }
    const map = new THREE.CanvasTexture(canvas); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4;
    for (let i = 0; i < cells; i++) {
      const geo = new THREE.PlaneGeometry(3.6, 7.2), uv = geo.attributes.uv; for (let k = 0; k < uv.count; k++) uv.setX(k, (uv.getX(k) + i) / cells);
      const spots: THREE.Matrix4[] = [];
      for (let b = 4 + i * 0.8; b < this.path.beats; b += this.track.look.scenery === 'market' ? 5.3 : 13) { this.path.at(b, this.f); const s = rng.chance(0.5) ? -1 : 1, big = rng.range(0.8, 1.4); Q.copy(this.face(this.f)); spots.push(new THREE.Matrix4().compose(this.f.p.clone().addScaledVector(this.f.r, s * rng.range(12, 15)).addScaledVector(this.f.u, rng.range(4, 11)), Q.clone().multiply(new THREE.Quaternion().setFromAxisAngle(V.set(0, 1, 0), -s * 0.35)), new THREE.Vector3(big, big, big))); }
      const o = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({ map, side: THREE.DoubleSide, color: new THREE.Color(1.5, 1.5, 1.5) }), spots.length); spots.forEach((m, k) => o.setMatrixAt(k, m)); o.computeBoundingSphere(); this.stage.scene.add(o);
    }
  }
  /** Rotation that looks along the road. */
  private face(f: Frame): THREE.Quaternion { return Q.setFromRotationMatrix(BASIS.makeBasis(f.r, f.u, V2.copy(f.t).negate())).clone(); }

  /** Centre the picture on the part of the screen that the pads leave free. */
  resize(): void {
    const { host, stage } = this; stage.resize();
    const { w, h } = host.size, s = host.safe, cx = s.x + s.w / 2, cy = (s.y + s.y + s.h) / 2;
    stage.camera.setViewOffset(w, h, w / 2 - cx, (h / 2 - cy) * 0.9, w, h);
    this.sparkM.uniforms.uScale.value = h * 0.9 * (stage.software ? 0.6 : host.size.dpr);
  }
  private wantFov(): number {
    const { w, h } = this.host.size, s = this.host.safe, v = Math.tan((29 * Math.PI) / 180) * Math.max(1, (0.92 * s.h) / s.w); // tall windows need more height to keep the lanes in view
    return clamp((2 * Math.atan((v * h) / Math.max(s.h, h * 0.42)) * 180) / Math.PI, 50, w < h ? 100 : 84);
  }
  burst(p: THREE.Vector3, n: number, color: string, o: { speed?: number; size?: number; life?: number; up?: number; fall?: number; along?: number } = {}): void {
    const c = new THREE.Color(color), { speed = 9, size = 0.5, life = 0.7, up = 2, fall = 12, along = 0 } = o;
    for (let i = 0; i < n; i++) {
      if (this.bits.length > 690) this.bits.shift();
      const a = Math.random() * 6.283, z = Math.random() * 2 - 1, r = Math.sqrt(1 - z * z), v = speed * (0.3 + 0.7 * Math.random());
      this.bits.push({ x: p.x, y: p.y, z: p.z, vx: Math.cos(a) * r * v + this.f.t.x * along, vy: z * v + up, vz: Math.sin(a) * r * v + this.f.t.z * along, age: 0, life: life * (0.5 + 0.5 * Math.random()), size: size * (0.5 + Math.random() * 0.8), r: c.r * 1.6, g: c.g * 1.6, b: c.b * 1.6, fall });
    }
  }
  /** World position on the road. */
  place(beat: number, x: number, up: number, out = V): THREE.Vector3 { this.path.at(beat, this.g); return out.copy(this.g.p).addScaledVector(this.g.r, x * LANE).addScaledVector(this.g.u, up); }
  hitBarrier(i: number): void { this.smashed.add(i); const w = this.race.chart.barriers[i]; this.burst(this.place(w.beat + 0.1, laneX(w.lane), 1.3).clone(), 46, '#ff5a2a', { speed: 14, size: 0.7, along: 30 }); }
  hitBarrier2(i: number): void { this.smashed.add(-1 - i); this.burst(this.place(this.race.chart.jumps[i] + WALL_AFTER + 0.1, this.race.x, 0.7).clone(), 40, '#ffd0a0', { speed: 13, size: 0.6, along: 28 }); }
  crash(power = 0.7): void { this.shake.add(power); this.bump = 1; }
  boost(top: boolean): void { this.flash = top ? 1 : 0.6; const p = this.car.group.position; this.burst(p.clone().addScaledVector(this.f.t, -2), top ? 16 : 8, top ? '#fff2b0' : '#8fe9ff', { speed: 5, size: 0.4, life: 0.45, along: 12 }); }
  collect(i: number): void { const o = this.race.chart.orbs[i]; this.burst(this.place(o.beat + 0.05, laneX(o.lane), 1).clone(), 9, this.track.look.orb, { speed: 6, size: 0.4, life: 0.5, along: 26 }); }
  scrape(dir: number): void { this.burst(this.place(this.u.uBeat.value as number, this.race.x - dir * 0.3, 0.3).clone(), 4, '#ffd27a', { speed: 7, size: 0.35, life: 0.4, along: 14 }); }
  firework(color: string): void { const b = this.u.uBeat.value as number; this.burst(this.place(b + 1 + Math.random() * 2.4, (Math.random() - 0.5) * 9, 11 + Math.random() * 13).clone(), 60, color, { speed: 15, size: 1.1, life: 1.7, up: 1, fall: 7 }); }

  /** beat: the smoothed place on the road. intro 0..1 flies in, outro seconds after the finish. */
  frame(dt: number, beat: number, o: { intro: number; outro: number; dawn: number; space: number; open: number; energy: number }): void {
    const { race, u, path, f, stage, host } = this, calm = host.calm, frac = beat - Math.floor(beat), kick = Math.exp(-frac * 4.5), driving = race.driving;
    u.uBeat.value = beat; (u.uTime.value as number) += dt; const time = u.uTime.value as number;
    u.uKick.value = kick * (0.35 + 0.65 * race.flow) * o.energy; u.uFlow.value = race.flow; u.uDrive.value = damp(u.uDrive.value as number, driving ? 1 : 0, 5, dt);
    this.open = damp(this.open, o.open, 2.4, dt); u.uOpen.value = this.open; (u.uFogD.value as number) = (stage.software ? 0.0046 : 0.0036) - 0.0011 * this.open;
    (this.sky.material as THREE.ShaderMaterial).uniforms.uDawn.value = o.dawn;
    this.space.value = o.space; (u.uFogC.value as THREE.Color).copy(this.fogs[0]).lerp(this.fogs[1], o.space);
    const e = race.flow; this.bands.forEach((v, i) => { const target = (0.18 + 0.5 * e) * (0.55 + 0.45 * Math.abs(Math.sin(beat * [1.57, 3.14, 0.785, 2.36][i] + i * 1.3))) + (i === 0 ? kick * 0.35 : 0); this.bands[i] = damp(v, target, 11, dt); });
    this.bandVec.set(this.bands[0], this.bands[1], this.bands[2], this.bands[3]);

    // The car.
    path.at(beat, f);
    const air = race.air, up = 0.85 + Math.sin(time * 2.6) * 0.06 + (air >= 0 ? Math.sin(Math.PI * air) * 3.4 * (AIR > 0 ? 1 : 0) : 0), vx = (race.x - this.lastX) / Math.max(dt, 0.001); if (dt) this.lastX = race.x;
    const slide = race.drift ? race.drift.dir : 0; this.yaw = damp(this.yaw, clamp(vx * 0.05, -0.35, 0.35) + slide * 0.55, 8, dt); this.roll = damp(this.roll, clamp(vx * 0.09, -0.6, 0.6) + slide * 0.32 + f.bend * 0.4, 9, dt); this.bump = Math.max(0, this.bump - dt * 2.2);
    const cg = this.car.group; cg.position.copy(f.p).addScaledVector(f.r, race.x * LANE).addScaledVector(f.u, up);
    cg.quaternion.copy(this.face(f)).multiply(Q.setFromEuler(new THREE.Euler(air >= 0 ? Math.cos(Math.PI * air) * 0.24 : 0, -this.yaw + (calm ? 0 : Math.sin(this.bump * 22) * this.bump * 0.4), -this.roll)));
    this.flash = Math.max(0, this.flash - dt * 3.4);
    this.car.set(clamp(0.3 + race.kick * 0.8 + this.flash * 0.5 + (driving ? 0.7 : 0)) * o.energy, this.bump, time, kick);
    if (race.drift && dt && Math.random() < dt * 60) for (const s of [-1, 1]) this.burst(V.copy(cg.position).addScaledVector(f.r, s * 1.2).addScaledVector(f.t, -1.6).addScaledVector(f.u, -0.5).clone(), 1, s < 0 ? this.track.look.left : this.track.look.right, { speed: 4, size: 0.55, life: 0.5, up: 3, along: 8 });
    if (race.wide && dt && Math.random() < dt * 40) this.scrape(race.wide.dir);
    if (driving && dt && Math.random() < dt * 50) this.burst(V.copy(cg.position).addScaledVector(f.t, -2.2).clone(), 1, Math.random() < 0.5 ? '#ffe08a' : '#ff8fd6', { speed: 3, size: 0.4, life: 0.5, fall: 1, along: 14 });

    // The beat ring closes on the car and meets the still one exactly on the beat.
    const near = 1 - frac, size = 5.4 * (1 + 1.5 * near), show = race.over || o.intro < 1 ? 0 : 1, face = this.face(f).multiply(Q.setFromAxisAngle(V.set(1, 0, 0), -Math.PI / 2));
    for (const [r, s, p, hue] of [[this.ring, size, (0.12 + 0.88 * frac * frac) * show, this.flash > 0.65 ? '#ffe9a0' : '#ffffff'], [this.target, 5.4 * (1 + this.flash * 0.12), (0.4 + 1.4 * this.flash) * show, this.flash > 0.1 ? '#ffe08a' : '#9fdcff']] as const) {
      r.position.copy(f.p).addScaledVector(f.r, race.x * LANE).addScaledVector(f.u, 0.12); r.quaternion.copy(face); r.scale.set(s, s, 1);
      const m = (r.material as THREE.ShaderMaterial).uniforms; m.uPower.value = p; (m.uColor.value as THREE.Color).set(hue);
    }
    // Rivals sit at their true distance.
    const cam = stage.camera;
    race.rivals.forEach((r, i) => {
      const gap = r.d - race.d, at = beat + gap / this.track.unit, car = this.rivals[i], tag = this.tags[i]; tag.near = gap;
      car.group.visible = gap < this.track.unit * 14 && gap > -this.track.unit * 1.2 && at > 0; tag.show = car.group.visible && gap > -4;
      if (!car.group.visible) return;
      path.at(at, this.g); const hop = race.chart.jumps.some((j) => at > j && at < j + AIR) ? Math.sin(Math.PI * (at % 1)) * 3 : 0;
      // Side by side on the same patch of road: they give way.
      const beside = Math.abs(gap) < 7 ? (r.x >= race.x ? 1 : -1) * Math.max(0, 1 - Math.abs(r.x - race.x)) * (1 - Math.abs(gap) / 7) : 0;
      car.group.position.copy(this.g.p).addScaledVector(this.g.r, clamp(r.x + beside, -1.9, 1.9) * LANE).addScaledVector(this.g.u, 0.85 + hop + Math.sin(time * 2.2 + i * 2) * 0.07);
      car.group.quaternion.copy(this.face(this.g)).multiply(Q.setFromEuler(new THREE.Euler(0, -this.g.bend * 1.6, -this.g.bend * 1.2))); car.set(0.45 + 0.2 * Math.sin(beat + i), 0, time, kick);
    });
    if (this.ghost) { const gap = race.ghostGap ?? 0, run = race.o.ghost as { x: number[] }, at = beat + gap / this.track.unit; this.ghost.visible = race.over === null && Math.abs(gap) > 1 && gap < 200 && gap > -20; path.at(at, this.g); this.ghost.position.copy(this.g.p).addScaledVector(this.g.r, (run.x[clamp(Math.floor(at), 0, run.x.length - 1)] ?? 0) * LANE).addScaledVector(this.g.u, 0.9); this.ghost.quaternion.copy(this.face(this.g)); }

    this.fillPools(beat, time);
    this.updateSparks(dt);

    // The camera: a swoop in, a chase, and a slow turn round the winner.
    const pace = clamp(race.kick * 0.9 + (driving ? 0.45 : 0), -0.3, 1), back = beat - (8.6 + pace * 1.6) / this.track.unit, high = 4.1 - (driving ? 0.5 : 0);
    path.at(Math.max(0, back), this.g); const chase = V.copy(this.g.p).addScaledVector(this.g.r, race.x * LANE * 0.66).addScaledVector(this.g.u, high + (air >= 0 ? Math.sin(Math.PI * air) * 1.4 : 0)).clone();
    if (back < 0) chase.addScaledVector(this.g.t, back * this.track.unit);
    path.at(beat + 0.85, this.g); const aim = V.copy(this.g.p).addScaledVector(this.g.r, race.x * LANE * 0.42).addScaledVector(this.g.u, 1.5).clone();
    if (o.intro < 1) { const k = ease.inOut(o.intro), a = lerp(2.5, 0, k); chase.lerp(V.copy(cg.position).addScaledVector(f.r, Math.sin(a) * 27).addScaledVector(f.t, -Math.cos(a) * 15).addScaledVector(V2.set(0, 1, 0), 3 + 15 * Math.sin(o.intro * Math.PI) + 2), 1 - k); aim.lerp(cg.position, 1 - k); }
    if (o.outro > 0) { const k = ease.inOut(o.outro / 2.2), a = 0.6 + o.outro * (calm ? 0.05 : 0.22); chase.lerp(V.copy(cg.position).addScaledVector(f.r, Math.sin(a) * 9.5).addScaledVector(f.t, -Math.cos(a) * 9.5).addScaledVector(f.u, 3), k); aim.lerp(V.copy(cg.position).addScaledVector(f.u, 1.4), k); if (o.outro > 3 && host.size.w > 900) { V2.subVectors(aim, chase).cross(f.u).normalize(); aim.addScaledVector(V2, 5.2 * ease.inOut((o.outro - 3) / 1.6)); } }
    if (!this.camReady) { this.cam.copy(chase); this.look.copy(aim); this.camReady = true; }
    this.cam.copy(chase); this.look.lerp(aim, 1 - Math.exp(-dt * 16));
    this.shake.update(dt, 0.6);
    cam.position.copy(this.cam); cam.up.set(0, 1, 0); if (!calm) cam.up.lerp(f.u, 0.55).normalize(); cam.lookAt(this.look);
    if (!calm) { cam.translateX(this.shake.x); cam.translateY(this.shake.y); cam.rotateZ(this.shake.roll - this.roll * 0.05); }
    this.fov = damp(this.fov, this.wantFov() + (calm ? 0 : pace * 9), 5, dt || 0.016); if (Math.abs(cam.fov - this.fov) > 0.02) { cam.fov = this.fov; cam.updateProjectionMatrix(); }
    this.sky.position.copy(cam.position); this.ground.position.x = cam.position.x; this.ground.position.z = cam.position.z;
    this.key.target.position.copy(cg.position); this.key.position.copy(cg.position).add(V.set(-8, 16, 10));
    for (const w of this.falls) { if (w.streak) { w.m.uniforms.uPower.value = damp(w.m.uniforms.uPower.value as number, clamp(pace * 0.42 - 0.04) * o.energy, 6, dt); (w.m.uniforms.uTail.value as THREE.Vector3).copy(f.t).multiplyScalar(5); } }
    cam.updateMatrixWorld(); this.project(cg.position, this.carTag, 1.6); race.rivals.forEach((_, i) => { if (this.tags[i].show) this.project(this.rivals[i].group.position, this.tags[i], 1.7); });
    stage.render();
  }
  private project(p: THREE.Vector3, tag: Tag, up: number): void { V.copy(p); V.y += up; V.project(this.stage.camera); const { w, h } = this.host.size; tag.x = (V.x * 0.5 + 0.5) * w; tag.y = (0.5 - V.y * 0.5) * h; if (V.z > 1) tag.show = false; else if (tag === this.carTag) tag.show = true; }
  private fillPools(beat: number, time: number): void {
    const { chart } = this.race, { path, g } = this, ahead = 21, rise = (b: number) => ease.back(clamp((ahead - (b - beat)) / 1.6));
    const each = <T>(mesh: THREE.InstancedMesh, list: T[], at: (x: T) => number, back: number, set: (x: T, i: number) => boolean) => { let n = 0; list.forEach((x, i) => { const b = at(x); if (b < beat - back || b > beat + ahead || n >= mesh.instanceMatrix.count) return; path.at(b, g); if (set(x, i)) mesh.setMatrixAt(n++, M); }); mesh.count = n; mesh.instanceMatrix.needsUpdate = true; };
    each(this.orbs, chart.orbs, (o) => o.beat, 0.3, (o, i) => { if (this.race.got.has(i)) return false; const s = rise(o.beat) * (1 + 0.18 * (this.u.uKick.value as number)); Q.setFromAxisAngle(V.set(0, 1, 0), time * 2.4 + i); M.compose(V.copy(g.p).addScaledVector(g.r, laneX(o.lane) * LANE).addScaledVector(g.u, 1.05), Q, V2.set(s, s, s)); return s > 0.02; });
    each(this.walls, chart.barriers, (o) => o.beat, 0.3, (o, i) => { if (this.smashed.has(i)) return false; const s = rise(o.beat); M.compose(V.copy(g.p).addScaledVector(g.r, laneX(o.lane) * LANE).addScaledVector(g.u, 1.34 * s), this.face(g), V2.set(1, Math.max(0.01, s), 1)); return true; });
    each(this.strips, chart.jumps, (b) => b, 0.5, () => { M.compose(V.copy(g.p).addScaledVector(g.u, 0.07), this.face(g).multiply(Q.setFromAxisAngle(V2.set(1, 0, 0), -Math.PI / 2)), ONE); return true; });
    each(this.lows, chart.jumps, (b) => b + WALL_AFTER, 0.4, (b, i) => { if (this.smashed.has(-1 - i)) return false; const s = rise(b); M.compose(V.copy(g.p).addScaledVector(g.u, 0.6 * s), this.face(g), V2.set(1, Math.max(0.01, s), 1)); return true; });
    let n = 0; const col = new THREE.Color(), kick = this.u.uKick.value as number;
    for (let b = Math.max(4, Math.floor(beat / 4) * 4); b < beat + ahead && n < 12; b += 4) {
      if (b === chart.finish && !this.race.o.endless) continue;
      const big = chart.sections.some((s) => s.from === b), tunnel = chart.sections.some((s) => (s.kind === 'build' || s.kind === 'build2') && b >= s.from + (s.to - s.from) * 0.25 && b < s.to); if (tunnel) continue;
      path.at(b, g); const s = rise(b) * (big ? 1.25 : 1), turn = { harbor: Math.PI / 4, market: Math.PI / 8, canyon: 0, sky: 0, night: Math.PI / 2 }[this.track.look.scenery];
      M.compose(V.copy(g.p).addScaledVector(g.u, this.track.look.scenery === 'night' ? 4.6 : 3.6), this.face(g).multiply(Q.setFromAxisAngle(V2.set(0, 0, 1), turn)), V2.set(s, s, 1 + kick)); this.gates.setMatrixAt(n, M);
      const past = clamp(1 - Math.abs(b - beat) / 2); col.set((b / 4) % 2 ? this.track.look.left : this.track.look.right).multiplyScalar(0.75 + 1.1 * kick * past + (big ? 0.7 : 0) + past * 0.5); if (big) col.lerp(new THREE.Color(1.5, 1.5, 1.5), 0.5); this.gates.setColorAt(n++, col);
    }
    this.gates.count = n; this.gates.instanceMatrix.needsUpdate = true; if (this.gates.instanceColor) this.gates.instanceColor.needsUpdate = true;
  }
  private updateSparks(dt: number): void {
    const p = this.spark.attributes.position.array as Float32Array, c = this.spark.attributes.aColor.array as Float32Array, s = this.spark.attributes.aSize.array as Float32Array; let n = 0;
    for (const b of this.bits) { b.age += dt; if (b.age >= b.life) continue; b.vy -= b.fall * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; const k = 1 - b.age / b.life; p[n * 3] = b.x; p[n * 3 + 1] = b.y; p[n * 3 + 2] = b.z; c[n * 3] = b.r * k; c[n * 3 + 1] = b.g * k; c[n * 3 + 2] = b.b * k; s[n] = b.size * (0.5 + k * 0.5); this.bits[n++] = b; }
    this.bits.length = n; this.spark.setDrawRange(0, n); for (const a of ['position', 'aColor', 'aSize']) this.spark.attributes[a].needsUpdate = true;
  }
  dispose(): void { this.env?.dispose(); this.stage.scene.environment = null; this.stage.dispose(); }
}
