/** What the window shows, and the cockpit round it. The camera never leaves the pilot's seat: the world moves. */
import * as THREE from 'three';
import type { Rng } from '../../../music/rng';
import { clamp, damp, ease, lerp, Shake } from '../../kit/draw';
import { createStage3D, type Stage3D } from '../../kit/three';
import type { GameHost } from '../../types';
import { cellCentre, Field, SIZE, SPREAD, type Dock, type Mission, type MissionId, type Shield, type Tunnel, MARKERS } from './logic';
import * as S from './shaders';

type U = Record<string, THREE.IUniform>;
const v = <T>(value: T): THREE.IUniform<T> => ({ value }), V = new THREE.Vector3(), V2 = new THREE.Vector3(), Q = new THREE.Quaternion(), M = new THREE.Matrix4(), E = new THREE.Euler();
export type SectorId = 'home' | 'giant' | 'ice' | 'lava' | 'belt' | 'port';
interface Sector { a: string; b: string; sun: string; dir: [number, number, number]; cloud: number; planet?: { kind: number; c1: string; c2: string; rim: string; at: [number, number, number]; r: number; ring?: boolean } }
const SECTORS: Record<SectorId, Sector> = {
  home: { a: '#1c49b8', b: '#5a2b8f', sun: '#ffe2b0', dir: [0.75, 0.32, -0.55], cloud: 1.3, planet: { kind: 0, c1: '#1b4fa0', c2: '#ffffff', rim: '#4da3ff', at: [-60, -330, -520], r: 330 } },
  giant: { a: '#c2561b', b: '#7a1f6a', sun: '#ffd0a0', dir: [-0.6, 0.45, -0.65], cloud: 7.1, planet: { kind: 1, c1: '#d98848', c2: '#f7dfb4', rim: '#ffb36b', at: [170, 60, -560], r: 125, ring: true } },
  ice: { a: '#12a2b0', b: '#2952d6', sun: '#d8f4ff', dir: [0.5, 0.55, -0.6], cloud: 12.4, planet: { kind: 2, c1: '#5fa9c9', c2: '#24507f', rim: '#a6f3ff', at: [-190, 85, -540], r: 110 } },
  lava: { a: '#b01c33', b: '#5c1fb0', sun: '#ff9a7a', dir: [-0.35, 0.5, -0.75], cloud: 21.8, planet: { kind: 3, c1: '#4a1410', c2: '#ff5a1a', rim: '#ff6a3a', at: [185, 45, -520], r: 120 } },
  belt: { a: '#2b57d9', b: '#c2481b', sun: '#ffe0b8', dir: [0.55, 0.42, -0.7], cloud: 4.6, planet: { kind: 1, c1: '#4d6fc4', c2: '#c9d6ff', rim: '#8fb0ff', at: [-230, 110, -620], r: 95, ring: true } },
  port: { a: '#173a8f', b: '#0f8a86', sun: '#fff0d0', dir: [0.45, 0.5, 0.75], cloud: 16.2, planet: { kind: 2, c1: '#3f8f9a', c2: '#173f6e', rim: '#8ff0ff', at: [-260, -140, -640], r: 190 } },
};
export interface View { /** Beat inside the music, for pulses. */ beat: number; /** Climb of the launch, 0 ground to 1 orbit. */ climb: number; fire: number; alert: number; ending: number; intro: number; speed: number }

export class Scene {
  readonly stage: Stage3D; /** Screen centre and half-size of the aiming window, css pixels. */ readonly window = { x: 0, y: 0, half: 100 };
  private mats: THREE.Material[] = []; private time = v(0); private sky: THREE.Mesh; private skyU: U; private planet: THREE.Group; private planetU: U; private haloU: U; private ringU: U; private ring: THREE.Mesh; private sunDir = v(new THREE.Vector3(0.5, 0.4, -0.7)); /** Rocks and planets are lit from further round than the sun stands, so that they are never black. */ private lit = v(new THREE.Vector3(0.5, 0.4, 0.5)); private hemi: THREE.HemisphereLight; private cA = v(new THREE.Color('#2b57d9')); private cB = v(new THREE.Color('#c2481b'));
  private key: THREE.DirectionalLight; private dust: THREE.LineSegments; private dustU: U; private run = 0; private slide = new THREE.Vector2(); private shake: Shake;
  private rocks: THREE.InstancedMesh[] = []; private rockGlow: THREE.InstancedBufferAttribute[] = []; private gems: THREE.InstancedMesh; private giant: THREE.InstancedMesh; private giantGlow: THREE.InstancedBufferAttribute; private lamps: THREE.Mesh[] = []; private lampLight = new Float32Array(16); private giantIn = 0; private giantCrack = 0;
  private beams: { m: THREE.Mesh; u: U; age: number }[] = []; private waves: { m: THREE.Mesh; u: U; age: number; life: number; size: number }[] = [];
  private bits: { p: THREE.Vector3; s: THREE.Vector3; age: number; life: number; size: number; c: THREE.Color; drag: number }[] = []; private chunks: { p: THREE.Vector3; s: THREE.Vector3; size: number; age: number; life: number; k: number; spin: number }[] = []; private spark: THREE.BufferGeometry; private sparkU: U;
  private tube: THREE.Mesh; private tubeU: U; private mouth: THREE.Mesh; private hoops: THREE.InstancedMesh; private warp = 0; private hurt = 0;
  private station: THREE.Group; private spin: THREE.Group; private port: THREE.Group; private guides: THREE.Mesh[] = []; private portLight: THREE.MeshBasicMaterial;
  private shield: THREE.Mesh; private shieldU: U; private bolts: { m: THREE.Mesh; u: U }[] = [];
  private pad: THREE.Group; private clouds: { m: THREE.Mesh; u: U; y: number }[] = []; private groundU: U; private boosters: THREE.Group[] = []; private boosterV: { x: number; y: number; r: number; t: number }[] = [];
  private cockpit: THREE.Group; private keys: THREE.InstancedMesh; private keyHot = new Float32Array(16); private keyColor: THREE.Color[] = Array.from({ length: 16 }, () => new THREE.Color('#223')); private lampBar: THREE.InstancedMesh; private deckLight: THREE.PointLight; private sways: { x: number; y: number } = { x: 0, y: 0 }; private frame3: THREE.Group; private keyPad: THREE.Group;
  private env: THREE.WebGLRenderTarget | null = null; private flash = 0;

  constructor(private host: GameHost, private mission: Mission, rng: Rng) {
    const stage = this.stage = createStage3D(host, { fov: 70, near: 0.05, far: 2200, background: '#02030a', bloom: 0.5 }), { scene } = stage, soft = stage.software, defines = S.noiseDefine(soft); stage.bloom(0.42, 0.5, 0.82);
    this.shake = new Shake(host);
    const mat = (vertexShader: string, fragmentShader: string, uniforms: U, o: THREE.ShaderMaterialParameters = {}) => { const m = new THREE.ShaderMaterial({ vertexShader, fragmentShader, uniforms, defines, ...o }); this.mats.push(m); return m; };
    const glow: THREE.ShaderMaterialParameters = { transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }, col = (h: string, k = 1) => new THREE.Color(h).multiplyScalar(k), add = <T extends THREE.Object3D>(o: T, to: THREE.Object3D = scene): T => { to.add(o); return o; };
    const mesh = (g: THREE.BufferGeometry, m: THREE.Material, to: THREE.Object3D = scene, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); to.add(o); return o; };

    this.skyU = { uA: this.cA, uB: this.cB, uSunDir: this.sunDir, uSunC: v(col('#ffffff')), uAir: v(0), uTime: this.time, uPitch: v(0), uCloud: v(1), uAlert: v(0) };
    this.sky = mesh(new THREE.SphereGeometry(1000, 32, 20), mat(S.skyVert, S.skyFrag, this.skyU, { side: THREE.BackSide, depthWrite: false })); this.sky.frustumCulled = false; this.sky.renderOrder = -10;
    this.planetU = { uKind: v(0), uTime: this.time, uSunDir: this.lit, uC1: v(col('#ffffff')), uC2: v(col('#ffffff')), uRim: v(col('#ffffff')) }; this.haloU = { uRim: this.planetU.uRim, uSunDir: this.lit }; this.ringU = { uC1: this.planetU.uC1, uC2: this.planetU.uC2 };
    this.planet = add(new THREE.Group()); mesh(new THREE.SphereGeometry(1, soft ? 40 : 96, soft ? 24 : 64), mat(S.planetVert, S.planetFrag, this.planetU), this.planet); mesh(new THREE.SphereGeometry(1.09, 48, 32), mat(S.planetVert, S.haloFrag, this.haloU, { ...glow, side: THREE.BackSide }), this.planet);
    this.ring = mesh(new THREE.RingGeometry(1.45, 2.5, 96, 1), mat(S.planetVert, S.ringFrag, this.ringU, { transparent: true, side: THREE.DoubleSide, depthWrite: false }), this.planet); this.ring.rotation.set(1.25, 0.25, 0);
    this.key = add(new THREE.DirectionalLight('#ffffff', 2.6)); this.hemi = add(new THREE.HemisphereLight('#a9c0ff', '#2a2048', 0.8));

    { const n = soft ? 220 : 700, g = new THREE.BufferGeometry(), seed: number[] = [], end: number[] = []; for (let i = 0; i < n; i++) { const s = [rng(), rng(), rng()]; seed.push(...s, ...s); end.push(0, 1); }
      g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(n * 6), 3)); g.setAttribute('aSeed', new THREE.Float32BufferAttribute(seed, 3)); g.setAttribute('aEnd', new THREE.Float32BufferAttribute(end, 1));
      this.dustU = { uRun: v(0), uTail: v(0.4), uPower: v(0.6), uSide: v(this.slide), uBox: v(new THREE.Vector3(90, 60, 160)), uColor: v(col('#cfe0ff')) }; this.dust = add(new THREE.LineSegments(g, mat(S.dustVert, S.flatFrag, this.dustU, glow))); this.dust.frustumCulled = false; }

    // Rocks: three lumpy shapes, shared by all.
    const lump = (detail: number, seed: number, rough: number) => { const g = new THREE.IcosahedronGeometry(1, detail), p = g.attributes.position; for (let i = 0; i < p.count; i++) { V.fromBufferAttribute(p, i); const n = Math.sin(V.x * 2.7 + seed) * Math.sin(V.y * 3.1 + seed * 2) * Math.sin(V.z * 2.3 + seed * 3), m = Math.sin(V.x * 6.3 + seed * 5) * Math.sin(V.y * 5.7 + seed) * Math.sin(V.z * 6.9); V.multiplyScalar(1 + rough * n + rough * 0.45 * m); p.setXYZ(i, V.x, V.y, V.z); } g.computeVertexNormals(); return g; };
    const rockU = { uSunDir: this.lit, uA: this.cA, uB: this.cB, uTime: this.time }, rockM = mat(S.rockVert, S.rockFrag, rockU), many = (g: THREE.BufferGeometry, m: THREE.Material, n: number) => { const o = add(new THREE.InstancedMesh(g, m, n)), a = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3); g.setAttribute('aGlow', a); o.frustumCulled = false; o.count = 0; return [o, a] as const; };
    for (let i = 0; i < 3; i++) { const [o, a] = many(lump(soft ? 1 : 2, i * 2.3 + 1, 0.42), rockM, 40); this.rocks.push(o); this.rockGlow.push(a); }
    this.gems = many(new THREE.OctahedronGeometry(1, 0), mat(S.rockVert, S.gemFrag, { uColor: v(col('#59f3ff')), uTime: this.time }), 8)[0];
    [this.giant, this.giantGlow] = many(lump(soft ? 3 : 5, 4.4, 0.3), rockM, 1);
    for (let i = 0; i < 16; i++) this.lamps.push(mesh(new THREE.PlaneGeometry(1, 1), mat(S.quadVert, S.glowFrag, { uColor: v(col('#ffb347')), uPower: v(0) }, glow))); for (const l of this.lamps) l.renderOrder = 4;

    for (let i = 0; i < 12; i++) { const u = { uColor: v(col('#59d0ff')), uPower: v(0) }, m = mesh(new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0), mat(S.quadVert, S.beamFrag, u, { ...glow, side: THREE.DoubleSide })); m.visible = false; m.frustumCulled = false; m.renderOrder = 6; this.beams.push({ m, u, age: 9 }); }
    for (let i = 0; i < 14; i++) { const u = { uColor: v(col('#ffb347')), uPower: v(0) }, m = mesh(new THREE.PlaneGeometry(1, 1), mat(S.quadVert, S.waveFrag, u, glow)); m.visible = false; m.renderOrder = 5; this.waves.push({ m, u, age: 9, life: 0.5, size: 1 }); }
    this.spark = new THREE.BufferGeometry(); for (const [name, n] of [['position', 3], ['aColor', 3], ['aSize', 1]] as const) this.spark.setAttribute(name, new THREE.BufferAttribute(new Float32Array(900 * n), n).setUsage(THREE.DynamicDrawUsage)); this.sparkU = { uScale: v(600) }; { const o = add(new THREE.Points(this.spark, mat(S.sparkVert, S.sparkFrag, this.sparkU, glow))); o.frustumCulled = false; o.renderOrder = 7; }

    // The warp: a tube whose rings are bent every frame.
    { const g = new THREE.CylinderGeometry(1, 1, 1, 28, 36, true), z = new Float32Array(g.attributes.position.count); for (let i = 0; i < z.length; i++) z[i] = 1 - g.attributes.uv.getY(i); g.setAttribute('aZ', new THREE.BufferAttribute(z, 1));
      this.tubeU = { uA: this.cA, uB: this.cB, uTime: this.time, uRun: v(0), uPower: v(1), uKick: v(0), uHurt: v(0) }; this.tube = mesh(g, mat(S.tunnelVert, S.tunnelFrag, this.tubeU, { side: THREE.BackSide, transparent: true, depthWrite: false })); this.tube.renderOrder = 1; this.tube.frustumCulled = false; this.tube.visible = false;
      this.mouth = mesh(new THREE.PlaneGeometry(1, 1), mat(S.quadVert, S.glowFrag, { uColor: v(col('#ffffff', 3)), uPower: v(1) }, glow)); this.mouth.scale.setScalar(120); this.mouth.renderOrder = 2; this.mouth.visible = false;
      this.hoops = add(new THREE.InstancedMesh(new THREE.TorusGeometry(1, 0.022, 6, 48), new THREE.MeshBasicMaterial({ color: '#ffffff' }), 14)); this.hoops.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(42).fill(1), 3); this.hoops.frustumCulled = false; this.hoops.visible = false; }

    this.portLight = new THREE.MeshBasicMaterial({ color: '#ff8a3a' }); [this.station, this.spin, this.port] = this.makeStation(mesh); scene.add(this.station); this.station.visible = false;
    for (let i = 0; i < MARKERS.length; i++) { const o = mesh(new THREE.TorusGeometry(5.4 - i * 0.35, 0.13, 6, 6), new THREE.MeshBasicMaterial({ color: '#4d8dff', transparent: true })); o.visible = false; this.guides.push(o); }

    this.shieldU = { uGrid: v(new THREE.Vector2(26, 17)), uCol: v(new THREE.Vector3()), uHit: v(new THREE.Vector4()), uTime: this.time, uPower: v(0), uColor: v(col('#4db5ff')) }; this.shield = mesh(new THREE.PlaneGeometry(1, 1), mat(S.quadVert, S.shieldFrag, this.shieldU, { ...glow, depthTest: false })); this.shield.visible = false; this.shield.renderOrder = 8;
    for (let i = 0; i < 16; i++) { const u = { uTime: this.time, uColor: v(col('#ff5cd0')) }, m = mesh(new THREE.PlaneGeometry(1, 1), mat(S.quadVert, S.boltFrag, u, glow)); m.visible = false; m.renderOrder = 5; this.bolts.push({ m, u }); }

    this.groundU = { uTime: this.time, uFire: v(0) }; this.pad = add(new THREE.Group()); this.makeLaunchPad(mesh, mat); this.pad.visible = false;
    for (let i = 0; i < 9; i++) { const u = { uTime: this.time, uPower: v(0), uSeed: v(i * 3.7) }, m = mesh(new THREE.PlaneGeometry(1, 1), mat(S.quadVert, S.cloudFrag, u, { transparent: true, depthWrite: false, side: THREE.DoubleSide })); m.visible = false; m.renderOrder = 2; this.clouds.push({ m, u, y: 0.1 + i * 0.052 }); }
    for (let i = 0; i < 3; i++) { const g = new THREE.Group(), white = new THREE.MeshStandardMaterial({ color: '#e8ecf7', metalness: 0.3, roughness: 0.45 }), dark = new THREE.MeshStandardMaterial({ color: '#2a2d3d', metalness: 0.7, roughness: 0.4 }), hot = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 0.9, 0.3) }); mesh(new THREE.CylinderGeometry(1.5, 1.5, 11, 20), white, g); mesh(new THREE.ConeGeometry(1.5, 3, 20), white, g, 0, 7, 0); mesh(new THREE.CylinderGeometry(1.2, 1.8, 1.8, 20, 1, true), dark, g, 0, -6.2, 0); mesh(new THREE.CylinderGeometry(1.53, 1.53, 1, 20), dark, g, 0, 2.6, 0); mesh(new THREE.CircleGeometry(1.1, 16), hot, g, 0, -5.6, 0).rotation.x = Math.PI / 2; g.visible = false; add(g); this.boosters.push(g); this.boosterV.push({ x: 0, y: 0, r: 0, t: -1 }); }

    if (!soft) { const p = new THREE.PMREMGenerator(stage.renderer), room = new THREE.Scene(); room.add(this.sky.clone()); const panel = new THREE.Mesh(new THREE.PlaneGeometry(500, 160), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 2, 3), side: THREE.DoubleSide })); panel.position.set(0, 420, -300); panel.lookAt(0, 0, 0); room.add(panel); this.env = p.fromScene(room, 0.03, 1, 3000); scene.environment = this.env.texture; scene.environmentIntensity = 0.55; p.dispose(); panel.geometry.dispose(); (panel.material as THREE.Material).dispose(); }
    this.cockpit = add(new THREE.Group()); this.frame3 = new THREE.Group(); this.keyPad = new THREE.Group(); this.cockpit.add(this.frame3, this.keyPad); this.deckLight = new THREE.PointLight('#6fa8ff', 0.5, 6, 1.6); this.cockpit.add(this.deckLight);
    this.keys = new THREE.InstancedMesh(new THREE.BoxGeometry(0.2, 0.05, 0.2), new THREE.MeshBasicMaterial(), 16); this.keys.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(48).fill(0.1), 3); this.lampBar = new THREE.InstancedMesh(new THREE.BoxGeometry(0.055, 0.014, 0.01), new THREE.MeshBasicMaterial(), 24); this.lampBar.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(72).fill(0.1), 3);
    this.makeCockpit(); this.sector(mission.id === 'launch' ? 'home' : mission.id === 'debris' ? 'belt' : mission.id === 'warp' ? 'giant' : mission.id === 'docking' ? 'port' : 'lava'); this.resize();
  }
  sector(id: SectorId): void {
    const s = SECTORS[id]; this.cA.value.set(s.a); this.cB.value.set(s.b); this.sunDir.value.set(...s.dir).normalize(); this.lit.value.set(s.dir[0], s.dir[1] + 0.1, 0.42).normalize(); (this.skyU.uSunC.value as THREE.Color).set(s.sun); this.skyU.uCloud.value = s.cloud; this.key.color.set(s.sun); this.key.position.copy(this.lit.value).multiplyScalar(50);
    this.planet.visible = !!s.planet; if (s.planet) { const p = s.planet; this.planet.position.set(...p.at); this.planet.scale.setScalar(p.r); this.planetU.uKind.value = p.kind; (this.planetU.uC1.value as THREE.Color).set(p.c1); (this.planetU.uC2.value as THREE.Color).set(p.c2); (this.planetU.uRim.value as THREE.Color).set(p.rim); this.ring.visible = !!p.ring; }
  }
  private makeStation(mesh: (g: THREE.BufferGeometry, m: THREE.Material, to?: THREE.Object3D, x?: number, y?: number, z?: number) => THREE.Mesh): [THREE.Group, THREE.Group, THREE.Group] {
    const paint = (fn: (g: CanvasRenderingContext2D) => void, emissive: string, k: number, color: string) => { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d') as CanvasRenderingContext2D; g.fillStyle = '#000'; g.fillRect(0, 0, 128, 128); fn(g); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return new THREE.MeshStandardMaterial({ color, metalness: 0.65, roughness: 0.4, emissive, emissiveIntensity: k, emissiveMap: t }); };
    const room = paint((g) => { for (let y = 0; y < 4; y++) for (let x = 0; x < 6; x++) { g.fillStyle = (x * 7 + y * 5) % 4 ? '#ffd9a0' : (x + y) % 3 ? '#9fdcff' : '#3a2a18'; g.fillRect(9 + x * 19, 14 + y * 28, 12, 14); } }, '#ffffff', 1.3, '#5d6884');
    const all = new THREE.Group(), spin = new THREE.Group(), port = new THREE.Group(), steel = new THREE.MeshStandardMaterial({ color: '#9aa6bd', metalness: 0.75, roughness: 0.38 }), dark = new THREE.MeshStandardMaterial({ color: '#272d40', metalness: 0.8, roughness: 0.42 }), sun = paint((g) => { g.fillStyle = '#2348c8'; g.fillRect(0, 0, 128, 128); g.fillStyle = '#16309a'; for (let i = 0; i < 8; i++) if (i % 2) g.fillRect(0, i * 16, 128, 16); g.strokeStyle = '#9fc4ff'; g.lineWidth = 2; for (let i = 0; i <= 4; i++) { g.beginPath(); g.moveTo(i * 32, 0); g.lineTo(i * 32, 128); g.stroke(); } for (let i = 0; i <= 8; i++) { g.beginPath(); g.moveTo(0, i * 16); g.lineTo(128, i * 16); g.stroke(); } }, '#ffffff', 0.55, '#24408f'), lit = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.7, 1.35, 0.8) }), blue = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.4, 1.3, 2) });
    // Front: a collar with a cross you can line up by eye.
    const ringAt = (r: number, t: number, z: number, m: THREE.Material, to: THREE.Object3D, seg = 48) => mesh(new THREE.TorusGeometry(r, t, 10, seg), m, to, 0, 0, z);
    ringAt(3.1, 0.42, 0, steel, port); ringAt(2.45, 0.16, 0.35, this.portLight, port); ringAt(3.75, 0.14, -0.4, dark, port); mesh(new THREE.CylinderGeometry(3.3, 4.4, 5, 32, 1, true), dark, port, 0, 0, -2.7).rotation.x = Math.PI / 2; mesh(new THREE.CircleGeometry(2.4, 32), dark, port, 0, 0, -0.5);
    for (const a of [0, 1, 2, 3]) { const arm = mesh(new THREE.BoxGeometry(0.16, 1.5, 0.1), a === 0 ? blue : this.portLight, port); arm.position.set(Math.sin((a * Math.PI) / 2) * 1.35, Math.cos((a * Math.PI) / 2) * 1.35, -0.3); arm.rotation.z = -(a * Math.PI) / 2; const claw = mesh(new THREE.BoxGeometry(0.7, 0.9, 1.5), steel, port); claw.position.set(Math.sin((a + 0.5) * (Math.PI / 2)) * 3.6, Math.cos((a + 0.5) * (Math.PI / 2)) * 3.6, 0.3); claw.rotation.z = -(a + 0.5) * (Math.PI / 2); }
    mesh(new THREE.CylinderGeometry(4.4, 4.4, 26, 28), steel, all, 0, 0, -18).rotation.x = Math.PI / 2; for (const z of [-8, -14, -22, -29]) ringAt(4.5, 0.35, z, dark, all, 32);
    for (let i = 0; i < 40; i++) { const a = (i / 10) * Math.PI * 2, o = mesh(new THREE.BoxGeometry(0.12, 0.5, 0.9), lit, all); o.position.set(Math.cos(a) * 4.42, Math.sin(a) * 4.42, -10.5 - Math.floor(i / 10) * 5.4); o.rotation.z = a; }
    // The wheel turns behind.
    ringAt(24, 1.9, 0, steel, spin, 72); ringAt(24, 0.5, 2, blue, spin, 72); ringAt(20.6, 0.35, 0, dark, spin, 72);
    for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2, s = mesh(new THREE.CylinderGeometry(0.55, 0.55, 19, 10), steel, spin); s.position.set(Math.cos(a) * 13, Math.sin(a) * 13, 0); s.rotation.z = a + Math.PI / 2; const hab = mesh(new THREE.BoxGeometry(6, 4.4, 5), room, spin); hab.position.set(Math.cos(a + 0.52) * 24, Math.sin(a + 0.52) * 24, 0); hab.rotation.z = a + 0.52 + Math.PI / 2; }
    const win = new THREE.InstancedMesh(new THREE.BoxGeometry(0.42, 0.42, 0.1), lit, 150); for (let i = 0; i < 150; i++) { const a = (i / 150) * Math.PI * 2, r = 24 + (i % 3 - 1) * 0.8; win.setMatrixAt(i, M.makeRotationZ(a).setPosition(Math.cos(a) * r, Math.sin(a) * r, 1.95)); } win.computeBoundingSphere(); spin.add(win); spin.position.z = -19; all.add(spin);
    for (const s of [-1, 1]) { mesh(new THREE.CylinderGeometry(0.35, 0.35, 60, 8), dark, all, s * 34, 9, -30).rotation.z = Math.PI / 2; for (let i = 0; i < 4; i++) { const p = mesh(new THREE.BoxGeometry(11, 20, 0.25), sun, all, s * (36 + i * 12.4), 9, -30); p.rotation.x = 0.25; } }
    all.add(port); return [all, spin, port];
  }
  private makeLaunchPad(mesh: (g: THREE.BufferGeometry, m: THREE.Material, to?: THREE.Object3D, x?: number, y?: number, z?: number) => THREE.Mesh, mat: (v: string, f: string, u: U, o?: THREE.ShaderMaterialParameters) => THREE.ShaderMaterial): void {
    const steel = new THREE.MeshStandardMaterial({ color: '#7a3f38', metalness: 0.5, roughness: 0.6 }), grey = new THREE.MeshStandardMaterial({ color: '#4a4c5e', metalness: 0.6, roughness: 0.5 }), red = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 0.35, 0.2) }), lamp = new THREE.MeshBasicMaterial({ color: new THREE.Color(2, 1.7, 1.1) }), p = this.pad;
    mesh(new THREE.PlaneGeometry(1600, 1600), mat(S.quadVert, S.groundFrag, this.groundU), p, 0, -46, -200).rotation.x = -Math.PI / 2;
    for (const [x, z, h] of [[-21, -34, 86], [27, -48, 72]]) {
      for (const [dx, dz] of [[-3, -3], [3, -3], [-3, 3], [3, 3]]) mesh(new THREE.BoxGeometry(0.55, h, 0.55), steel, p, x + dx, -46 + h / 2, z + dz);
      for (let y = 0; y < h; y += 6) { mesh(new THREE.BoxGeometry(6.5, 0.35, 0.35), steel, p, x, -46 + y, z + 3); mesh(new THREE.BoxGeometry(0.35, 0.35, 6.5), steel, p, x + 3, -46 + y, z); const d = mesh(new THREE.BoxGeometry(8.6, 0.28, 0.28), steel, p, x, -43 + y, z + 3); d.rotation.z = (y / 6) % 2 ? 0.76 : -0.76; if (y % 12 === 0) mesh(new THREE.SphereGeometry(0.4, 8, 6), lamp, p, x + 3, -46 + y, z + 3.6); }
      mesh(new THREE.SphereGeometry(0.75, 10, 8), red, p, x, h - 45, z); mesh(new THREE.BoxGeometry(x < 0 ? 13 : 15, 1.3, 2), grey, p, x + (x < 0 ? 8 : -9), 6, z + 2);
    }
    for (let i = 0; i < 30; i++) { const x = ((i * 137) % 460) - 230, z = -190 - ((i * 71) % 330), w = i % 4 === 1 ? 7 : 16 + (i % 5) * 7, h = i % 4 === 1 ? 34 + ((i * 13) % 26) : 7 + ((i * 37) % 13), d = 14 + (i % 3) * 8; mesh(new THREE.BoxGeometry(w, h, d), mat(S.planetVert, S.cityFrag, { uSize: v(new THREE.Vector3(w, h, d)) }), p, x, -46 + h / 2, z); if (i % 4 === 1) mesh(new THREE.SphereGeometry(0.9, 8, 6), red, p, x, -45 + h, z); if (i % 6 === 2) mesh(new THREE.SphereGeometry(9, 20, 12), grey, p, x + 24, -46, z + 12); }
    const hill = new THREE.MeshBasicMaterial({ color: '#3a1730' }); for (let i = 0; i < 12; i++) { const o = mesh(new THREE.ConeGeometry(90 + (i % 4) * 30, 40 + ((i * 29) % 45), 5), hill, p, (i - 5.5) * 115, -40, -760 - (i % 3) * 50); o.rotation.y = i; }
  }
  /** Built for a window that is 2 by 2 and then scaled to the screen. */
  private makeCockpit(): void {
    const f = this.frame3, c = document.createElement('canvas'), g2 = c.getContext('2d') as CanvasRenderingContext2D; c.width = c.height = 256; g2.fillStyle = '#c9d2ea'; g2.fillRect(0, 0, 256, 256);
    for (const [x, y, w, h, s] of [[0, 0, 128, 92, '#dfe6f8'], [128, 0, 128, 164, '#b7c1dc'], [0, 92, 128, 164, '#aab5d2'], [128, 164, 128, 92, '#d3dbf0']] as const) { g2.fillStyle = s; g2.fillRect(x + 2, y + 2, w - 4, h - 4); g2.fillStyle = '#5a6484'; for (const [rx, ry] of [[9, 9], [w - 9, 9], [9, h - 9], [w - 9, h - 9]]) { g2.beginPath(); g2.arc(x + rx, y + ry, 2.6, 0, 7); g2.fill(); } } g2.strokeStyle = '#20263c'; g2.lineWidth = 3; g2.strokeRect(0, 0, 256, 256); g2.strokeRect(128, 0, 128, 164); g2.strokeRect(0, 92, 128, 164);
    const plates = new THREE.CanvasTexture(c); plates.wrapS = plates.wrapT = THREE.RepeatWrapping; plates.repeat.set(2.6, 2.6); plates.colorSpace = THREE.SRGBColorSpace; plates.anisotropy = 4;
    const hull = new THREE.MeshStandardMaterial({ color: '#39425f', map: plates, metalness: 0.55, roughness: 0.5, side: THREE.DoubleSide }), trim = new THREE.MeshStandardMaterial({ color: '#39435f', metalness: 0.85, roughness: 0.3 }), glow = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.35, 0.8, 1.8) });
    const poly = (pts: [number, number][], z: number, depth: number, m: THREE.Material) => { const s = new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y))), g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: depth > 0.01, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 1 }); const o = new THREE.Mesh(g, m); o.position.z = z; f.add(o); return o; };
    // Roof, two pillars, and a dashboard that rises to the sides.
    poly([[-1.6, 1.5], [1.6, 1.5], [1.6, 0.9], [0.62, 0.985], [0, 1.0], [-0.62, 0.985], [-1.6, 0.9]], -1.02, 0.06, hull);
    for (const s of [-1, 1]) { poly([[s * 1.0, 1.3], [s * 1.6, 1.3], [s * 1.6, -1.3], [s * 0.995, -1.3], [s * 1.02, -0.4], [s * 0.93, 0.6]], -1.03, 0.07, hull); poly([[s * 0.60, 1.05], [s * 0.632, 1.05], [s * 0.9, -0.95], [s * 0.86, -0.95]], -1.0, 0.03, trim); }
    poly([[-1.6, -1.6], [1.6, -1.6], [1.6, -0.42], [1.02, -0.56], [0.72, -0.74], [0.42, -0.8], [-0.42, -0.8], [-0.72, -0.74], [-1.02, -0.56], [-1.6, -0.42]], -1.0, 0.1, hull);
    // A line of light along the edge, and the hull lamps under it.
    const edge: [number, number][] = [[-1.6, -0.42], [-1.02, -0.56], [-0.72, -0.74], [-0.42, -0.8], [0.42, -0.8], [0.72, -0.74], [1.02, -0.56], [1.6, -0.42]]; poly([...edge.map(([x, y]) => [x, y - 0.022] as [number, number]), ...edge.map(([x, y]) => [x, y - 0.032] as [number, number]).reverse()], -0.884, 0.004, glow);
    f.add(this.lampBar); for (let i = 0; i < 24; i++) { const x = -0.92 + (i / 23) * 1.84, a = Math.abs(x), y = a < 0.42 ? -0.8 : a < 0.72 ? -0.8 + ((a - 0.42) / 0.3) * 0.06 : -0.74 + ((a - 0.72) / 0.3) * 0.18; M.makeRotationZ(a < 0.42 ? 0 : Math.sign(x) * (a < 0.72 ? 0.2 : 0.54)).setPosition(x, y - 0.062, -0.88); this.lampBar.setMatrixAt(i, M); } this.lampBar.frustumCulled = false;
    this.keyPad.add(this.keys); const plate = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.05, 1.12), trim); plate.position.y = -0.04; this.keyPad.add(plate); this.keys.frustumCulled = false;
    for (let i = 0; i < 16; i++) this.keys.setMatrixAt(i, M.makeTranslation(((i % 4) - 1.5) * 0.26, 0, (1.5 - Math.floor(i / 4)) * 0.26));
  }
  resize(): void {
    const { host, stage } = this; stage.resize(); const { w, h } = host.size, s = host.safe, phone = s.w < 560, cx = s.x + s.w / 2, top0 = phone ? 80 : 0, cy = s.y + top0 + (s.h - top0) * (phone ? 0.46 : 0.455), half = Math.min(s.w * 0.46, (s.h - top0) * (phone ? 0.44 : 0.4));
    Object.assign(this.window, { x: cx, y: cy, half }); const focal = half / SPREAD;
    stage.camera.fov = (2 * Math.atan(h / 2 / focal) * 180) / Math.PI; stage.camera.setViewOffset(w, h, w / 2 - cx, h / 2 - cy, w, h); stage.camera.updateProjectionMatrix();
    this.sparkU.uScale.value = focal * (stage.software ? 0.6 : host.size.dpr);
    // The frame follows the free part of the screen; its right edge carries the pad map.
    const top = cy - 2, bottom = s.y + s.h - cy + (phone ? 36 : 0), up = top / focal, down = bottom / focal, mid = (up - down) / 2, hy = (up + down) / 2, left = cx / focal, right = (w - cx) / focal; this.frame3.scale.set((left + right) / 2, hy, 1); this.frame3.position.set((right - left) / 2, mid, 0);
    const k = 0.15 * (half * 2 / focal); this.keyPad.visible = !phone; this.keyPad.scale.setScalar(k); this.keyPad.position.set(-(cx - 105) / focal * 0.86, (-down + 92 / focal) * 0.86, -0.86); this.keyPad.rotation.set(1.05, 0.12, 0); this.deckLight.position.set(0, -down * 0.4, -0.4);
    this.shield.scale.set((left + right) * 1.2, (up + down) * 1.15, 1); this.shield.position.set((right - left) / 2, mid, -1.18); (this.shieldU.uGrid.value as THREE.Vector2).set(17 * this.shield.scale.x / this.shield.scale.y, 17); { const sw = this.shield.scale.x, step = (0.31 * 1.18) / sw; (this.shieldU.uCol.value as THREE.Vector3).set((-1.5 * 0.31 * 1.18 - this.shield.position.x) / sw + 0.5, step, (-0.04 - mid) / this.shield.scale.y + 0.5); }
  }

  /* ---------- events ---------- */
  burst(p: THREE.Vector3, n: number, color: string, o: { speed?: number; size?: number; life?: number; drag?: number } = {}): void { const c = new THREE.Color(color).multiplyScalar(1.7), { speed = 14, size = 1, life = 0.9, drag = 1.2 } = o; for (let i = 0; i < n; i++) { if (this.bits.length > 880) this.bits.shift(); const a = Math.random() * 6.283, z = Math.random() * 2 - 1, r = Math.sqrt(1 - z * z), k = speed * (0.25 + 0.75 * Math.random()); this.bits.push({ p: p.clone(), s: new THREE.Vector3(Math.cos(a) * r * k, Math.sin(a) * r * k, z * k), age: 0, life: life * (0.4 + 0.6 * Math.random()), size: size * (0.5 + Math.random()), c, drag }); } }
  wave(p: THREE.Vector3, size: number, color: string, life = 0.5): void { const w = this.waves.reduce((a, b) => (a.age / a.life > b.age / b.life ? a : b)); w.age = 0; w.life = life; w.size = size; w.m.position.copy(p); (w.u.uColor.value as THREE.Color).set(color).multiplyScalar(1.4); }
  /** Where a cell of the window is at a distance. */
  cell(pad: number, z = 60): THREE.Vector3 { const [x, y] = cellCentre(pad); return new THREE.Vector3(x * SPREAD * z, y * SPREAD * z, -z); }
  fire(pad: number, to: THREE.Vector3 | null, good: boolean): void {
    const end = to ?? this.cell(pad, 110); let n = 0;
    for (const s of [-1, 1]) { const b = this.beams.reduce((a, x) => (a.age > x.age ? a : x)); b.age = n++ * 0.0001; const from = V.set(s * 4.4, -3.2, -6).clone(), d = V2.subVectors(end, from), len = d.length(); b.m.position.copy(from); const y = d.normalize().clone(), x = new THREE.Vector3().crossVectors(y, from.clone().add(end).multiplyScalar(0.5)).normalize(), z = new THREE.Vector3().crossVectors(x, y); b.m.quaternion.setFromRotationMatrix(M.makeBasis(x, y, z)); b.m.scale.set(good ? 0.5 : 0.3, len, 1); (b.u.uColor.value as THREE.Color).set(good ? '#ffc04d' : '#4db5ff'); }
  }
  explode(p: THREE.Vector3, big = 1, color = '#ff9a4d', stones = 7): void { this.burst(p, Math.round(30 * big), color, { speed: 20 * big, size: 1.1 * big }); this.burst(p, Math.round(8 * big), '#fff2d0', { speed: 8 * big, size: 1.6 * big, life: 0.4 }); this.wave(p, 22 * big, color, 0.5); this.scatter(p, stones, 1.5 * big, 13 * big); }
  private scatter(p: THREE.Vector3, n: number, size: number, speed: number, life = 1.1): void { for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, z = Math.random() * 1.6 - 0.8, r = Math.sqrt(1 - z * z), k = speed * (0.4 + 0.8 * Math.random()); if (this.chunks.length > 80) this.chunks.shift(); this.chunks.push({ p: p.clone(), s: new THREE.Vector3(Math.cos(a) * r * k, Math.sin(a) * r * k, z * k + 8), size: size * (0.35 + 0.65 * Math.random()), age: 0, life: life * (1 + Math.random() * 0.8), k: i % 3, spin: 2 + Math.random() * 6 }); } }
  impact(): void { this.shake.add(0.85); this.flash = 1; this.burst(new THREE.Vector3(0, 0, -5), 50, '#ff7a4d', { speed: 9, size: 0.35, life: 0.8 }); }
  rumble(k: number): void { this.shake.add(k); }
  hurtWarp(): void { this.hurt = 1; this.shake.add(0.45); }
  lampHit(pad: number, k = 1): void { this.lampLight[pad] = k; }
  crack(left: number): void { this.giantCrack = 1 - left * 0.3; this.shake.add(0.4); this.explode(new THREE.Vector3(0, 0, -34), 1.4); }
  shatter(): void { this.shake.add(1); for (let i = 0; i < 4; i++) this.burst(new THREE.Vector3((Math.random() - 0.5) * 30, (Math.random() - 0.5) * 30, -58), 50, i % 2 ? '#ff9a4d' : '#ffd27a', { speed: 34, size: 1.6, life: 1.3 }); for (let i = 0; i < 9; i++) this.scatter(new THREE.Vector3((Math.random() - 0.5) * 46, (Math.random() - 0.5) * 46, -70), 6, 8, 52, 0.6); this.wave(new THREE.Vector3(0, 0, -50), 130, '#ffb866', 1.3); this.giantIn = 0; }
  separate(n: number): void { const g = this.boosters[n - 1], b = this.boosterV[n - 1]; if (!g) return; const s = n === 2 ? 1 : -1; g.visible = true; g.position.set(s * (n === 3 ? 0 : 7), n === 3 ? 9 : 6, -14); b.x = s * (n === 3 ? 0.4 : 4.5); b.y = n === 3 ? 6 : -8; b.r = s * 0.9; b.t = 0; this.shake.add(0.7); this.wave(new THREE.Vector3(0, 0, -22), 34, '#ffb866', 0.6); this.burst(new THREE.Vector3(s * 5, 2, -14), 50, '#ffd9a0', { speed: 12, size: 0.5, life: 0.8 }); }
  block(column: number, ok: boolean): void { const h = this.shieldU.uHit.value as THREE.Vector4, k = ['x', 'y', 'z', 'w'][column] as 'x' | 'y' | 'z' | 'w'; h[k] = ok ? 1.6 : 0; const p = new THREE.Vector3((column - 1.5) * 0.31 * 12, -0.4, -12); this.burst(p, ok ? 26 : 40, ok ? '#7fd8ff' : '#ff5cd0', { speed: ok ? 8 : 12, size: 0.35, life: 0.5 }); if (!ok) this.impact(); }
  key16(colors: (string | null)[]): void { colors.forEach((c, i) => { this.keyColor[i].set(c ?? '#0c1020').multiplyScalar(c ? 0.55 : 1); }); }
  press(pad: number): void { this.keyHot[pad] = 1; }
  firework(): void { const p = new THREE.Vector3((Math.random() - 0.5) * 60, (Math.random() - 0.15) * 34, -55 - Math.random() * 30), c = ['#ffb347', '#59d0ff', '#ff6fae', '#9dffb0'][Math.floor(Math.random() * 4)]; this.burst(p, 60, c, { speed: 17, size: 1.3, life: 1.6, drag: 1.6 }); }
  /** Screen position of a point in the world. */
  project(p: THREE.Vector3): [number, number] { const k = this.window.half / SPREAD / Math.max(0.5, -p.z); return [this.window.x + p.x * k, this.window.y - p.y * k]; }

  frame(dt: number, o: View): void {
    const { mission, host, stage } = this, s = mission.stage, calm = host.calm, t = (this.time.value += dt), kick = Math.exp(-(o.beat - Math.floor(o.beat)) * 4.5), is = (id: string) => s.id === id && !mission.over;
    this.shake.update(dt, 0.05); this.flash = Math.max(0, this.flash - dt * 2.6); this.hurt = Math.max(0, this.hurt - dt * 1.7);
    // Speed lines and the sway of the ship.
    this.run += dt * o.speed; this.dustU.uRun.value = this.run; this.dustU.uTail.value = calm ? 0.35 : 0.3 + o.speed * 0.045; this.dustU.uPower.value = 0.65 * (1 - (this.skyU.uAir.value as number));
    const field = s instanceof Field ? s : null; const sx = field && !mission.over ? field.x : 0, sy = field && !mission.over ? field.y : 0, bankX = damp(this.sways.x, sx, 5, dt), bankY = damp(this.sways.y, sy, 5, dt), dx = dt ? (bankX - this.sways.x) / dt : 0; this.sways = { x: bankX, y: bankY }; this.slide.set(bankX, bankY);
    this.skyU.uAlert.value = o.alert * (0.5 + 0.5 * Math.sin(t * 4)); const launch = mission.id === 'launch';
    this.planet.visible = !!SECTORS[this.sectorId].planet && !launch;
    this.launch(dt, launch ? o.climb : 1, launch, o.fire);
    if (this.planet.visible) { const p = SECTORS[launch ? 'home' : this.sectorNow()].planet; if (p && !launch) { this.planet.position.set(p.at[0] - bankX * 1.4, p.at[1] - bankY * 1.4 + (o.ending ? 40 * ease.inOut(o.ending / 6) : 0), p.at[2] + (o.ending ? 90 * ease.inOut(o.ending / 9) : 0)); } this.planet.rotation.y = t * 0.006; }
    this.drawRocks(field && !mission.over ? field : null, t, kick); this.drawGiant(dt, is('giant'), t, kick);
    this.drawTunnel(dt, is('tunnel') ? (s as Tunnel) : null, kick); this.drawDock(dt, mission.id === 'docking', s.id === 'dock' ? (s as Dock) : null, t, o); this.drawShield(dt, is('shield') ? (s as Shield) : null, o.beat);
    this.effects(dt);

    // The cockpit.
    const bank = calm ? 0 : clamp(dx * 0.006, -0.07, 0.07); this.cockpit.rotation.z = damp(this.cockpit.rotation.z, -bank + this.shake.roll * 0.4, 8, dt); this.cockpit.position.set(this.shake.x * 0.35, this.shake.y * 0.35, 0);
    const cam = stage.camera; cam.position.set(this.shake.x, this.shake.y, 0); cam.rotation.set(0, 0, this.shake.roll * 0.4);
    const kc = new THREE.Color(); for (let i = 0; i < 16; i++) { this.keyHot[i] = Math.max(0, this.keyHot[i] - dt * 4); kc.copy(this.keyColor[i]).multiplyScalar(1 + this.keyHot[i] * 3 + kick * 0.15); this.keys.setColorAt(i, kc); } if (this.keys.instanceColor) this.keys.instanceColor.needsUpdate = true;
    const hull = mission.hull / 100, red = new THREE.Color(1.8, 0.25, 0.2), ok = o.ending ? new THREE.Color(1.6, 1.2, 0.5) : new THREE.Color(0.25, 1.1, 1.6); for (let i = 0; i < 24; i++) { const on = i / 24 < hull; kc.copy(on ? ok : red).multiplyScalar(on ? 0.55 + 0.45 * kick : 0.35 + 0.35 * Math.sin(t * 6 + i)); this.lampBar.setColorAt(i, kc); } if (this.lampBar.instanceColor) this.lampBar.instanceColor.needsUpdate = true;
    this.deckLight.color.set(o.ending ? '#ffc878' : o.alert > 0.5 ? '#ff5a4a' : '#6fa8ff'); this.deckLight.intensity = 0.5 + 0.25 * kick + this.flash * 2.4 + o.fire * 0.8 + (o.alert > 0.5 ? 0.5 * Math.sin(t * 4) : 0) + this.warp * 0.9;
    stage.render();
  }
  private sectorId: SectorId = 'belt'; private sectorNow(): SectorId { return this.sectorId; }
  goTo(id: SectorId): void { this.sectorId = id; this.sector(id); }
  private launch(dt: number, climb: number, on: boolean, fire: number): void {
    const air = on ? 1 - ease.inOut(clamp((climb - 0.28) / 0.5)) : 0; this.skyU.uAir.value = air; this.skyU.uPitch.value = on ? climb * 1.15 : 0; this.groundU.uFire.value = fire; this.hemi.intensity = 0.8 + 1.5 * air;
    this.pad.visible = on && climb < 0.3; if (this.pad.visible) { const h = Math.max(0, climb - 0.03) / 0.27; this.pad.position.y = -900 * h * h; if (fire > 0.05 && climb < 0.2 && dt) for (let i = 0; i < 2; i++) this.burst(new THREE.Vector3((Math.random() - 0.5) * 40, -34 - 200 * h, -36 - Math.random() * 20), 1, Math.random() < 0.5 ? '#ff9a4d' : '#b98f86', { speed: 9, size: 5, life: 1.3, drag: 0.5 }); }
    for (const c of this.clouds) { const q = (climb - c.y) / 0.075; c.m.visible = on && q > -1 && q < 1.1; if (!c.m.visible) continue; const i = this.clouds.indexOf(c), z = lerp(-190, -10, clamp((q + 1) / 2)); c.m.position.set(Math.sin(i * 2.4) * 34, lerp(40, -34, clamp((q + 1) / 2)), z); c.m.rotation.set(-0.95, 0, i); c.m.scale.setScalar(190); c.u.uPower.value = 0.85 * ease.bump(clamp((q + 1) / 2.1)); }
    // Home sinks below and curves away.
    if (on) { this.planet.visible = climb > 0.42; const k = ease.inOut(clamp((climb - 0.42) / 0.58)); this.planet.position.set(-40, lerp(-540, -395, k), lerp(-360, -560, k)); this.planet.scale.setScalar(lerp(470, 340, k)); }
    this.boosters.forEach((g, i) => { const b = this.boosterV[i]; if (b.t < 0) return; b.t += dt; g.position.x += b.x * dt; g.position.y += b.y * dt; g.position.z += (i === 2 ? -16 : 5) * dt; g.rotation.z += b.r * dt; g.rotation.x += 0.35 * dt; if (b.t > 3.4) { b.t = -1; g.visible = false; } });
  }
  private drawRocks(f: Field | null, t: number, kick: number): void {
    const n = [0, 0, 0]; let gem = 0;
    for (const c of this.chunks) { const k = c.k; if (n[k] >= 40) continue; Q.setFromEuler(E.set(c.age * c.spin, c.age * c.spin * 0.7, c.spin)); M.compose(c.p, Q, V2.setScalar(c.size * clamp((1 - c.age / c.life) * 2.5))); this.rocks[k].setMatrixAt(n[k], M); this.rockGlow[k].setXYZ(n[k]++, clamp(1 - c.age / c.life) * 1.1, 0, 0.6); }
    if (f) for (const r of f.rocks) {
      const size = r.kind === 'crystal' ? 2.7 : SIZE * (0.72 + 0.14 * (r.id % 3)), pop = ease.back(clamp((130 - r.z) / 9)); Q.setFromEuler(E.set(t * (0.3 + (r.id % 5) * 0.12), t * (0.45 - (r.id % 4) * 0.13), r.id)); M.compose(V.set(r.x, r.y, -Math.max(0.5, r.z)), Q, V2.setScalar(size * pop * (r.kind === 'crystal' ? 1 + kick * 0.18 : 1)));
      if (r.kind === 'crystal') { if (gem < 8) this.gems.setMatrixAt(gem++, M); continue; }
      const k = r.id % 3; if (n[k] >= 40) continue; this.rocks[k].setMatrixAt(n[k], M); this.rockGlow[k].setXYZ(n[k]++, 0, r.kind === 'iron' ? 1 : 0, r.kind === 'iron' ? 0 : clamp((95 - r.z) / 60));
    }
    this.rocks.forEach((o, k) => { o.count = n[k]; o.instanceMatrix.needsUpdate = true; this.rockGlow[k].needsUpdate = true; }); this.gems.count = gem; this.gems.instanceMatrix.needsUpdate = true;
  }
  private drawGiant(dt: number, on: boolean, t: number, kick: number): void {
    this.giantIn = on ? damp(this.giantIn, 1, 1.5, dt) : 0; this.giant.count = this.giantIn > 0.01 ? 1 : 0; if (!on && this.mission.stage.id !== 'giant') this.giantCrack = 0;
    if (this.giant.count) { const z = lerp(-240, -78, this.giantIn); M.compose(V.set(0, 0, z), Q.setFromEuler(E.set(t * 0.05, t * 0.08, 0)), V2.setScalar(43)); this.giant.setMatrixAt(0, M); this.giantGlow.setXYZ(0, this.giantCrack * (0.8 + kick * 0.5), 0, 0.25); this.giant.instanceMatrix.needsUpdate = true; this.giantGlow.needsUpdate = true; }
    this.lamps.forEach((l, i) => { this.lampLight[i] = Math.max(0, this.lampLight[i] - dt * 2.1); l.visible = this.giantIn > 0.7; if (!l.visible) return; l.position.copy(this.cell(i, 33)); l.scale.setScalar(7 + this.lampLight[i] * 5); (l.material as THREE.ShaderMaterial).uniforms.uPower.value = 0.32 + this.lampLight[i] * 2.4; });
  }
  private drawTunnel(dt: number, s: Tunnel | null, kick: number): void {
    const riding = !!s && s.ride >= 0; this.warp = damp(this.warp, riding ? 1 : 0, riding ? 4 : 7, dt); this.tube.visible = this.hoops.visible = this.mouth.visible = this.warp > 0.02; if (this.warp > 0.35) this.planet.visible = false; if (!this.tube.visible) return;
    const at = s?.ride ?? 0, x = s?.x ?? 0, y = s?.y ?? 0, R = 11, LEN = 210, look = 11, centre = (z: number): [number, number] => { if (!s || s.ride < 0) return [0, 0]; const [px, py] = s.path(at + z * look); return [(px - x) * 11, (py - y) * 8.5]; };
    const p = this.tube.geometry.attributes.position, rows = 37, cols = 29; for (let r = 0; r < rows; r++) { const z = (r / (rows - 1)) ** 1.35, [cx, cy] = centre(z); for (let c = 0; c < cols; c++) { const a = (c / (cols - 1)) * Math.PI * 2; p.setXYZ(r * cols + c, cx + Math.cos(a) * R, cy + Math.sin(a) * R, 6 - z * LEN); } } p.needsUpdate = true;
    { const [cx, cy] = centre(1); this.mouth.position.set(cx, cy, 6 - LEN); (this.mouth.material as THREE.ShaderMaterial).uniforms.uPower.value = this.warp * (0.8 + 0.3 * kick); }
    (this.tubeU.uRun.value as number) += dt * 9; this.tubeU.uPower.value = this.warp; this.tubeU.uKick.value = kick; this.tubeU.uHurt.value = this.hurt;
    const col = new THREE.Color(); let n = 0; for (let i = 0; i < 14; i++) { const b = Math.floor(at) + 1 + i, z = (b - at) / look; if (z > 1.05 || !riding) continue; const [cx, cy] = centre(z); M.compose(V.set(cx, cy, -2 - z * LEN * 0.94), Q.identity(), V2.set(s.width * 9, s.width * 9, 1)); this.hoops.setMatrixAt(n, M); col.set(b % 4 ? '#ffd27a' : '#ffffff').multiplyScalar(1.7 * clamp(1.15 - z)); this.hoops.setColorAt(n++, col); }
    this.hoops.count = n; this.hoops.instanceMatrix.needsUpdate = true; if (this.hoops.instanceColor) this.hoops.instanceColor.needsUpdate = true;
  }
  private drawDock(dt: number, on: boolean, s: Dock | null, t: number, o: View): void {
    this.station.visible = on; if (!on) return; this.spin.rotation.z = t * 0.07;
    const FARZ = 150, dist = s ? s.dist : 0.03, ex = s ? (s.px - s.x) * 15 : 0, ey = s ? (s.py - s.y) * 15 : 0, roll = s ? (s.pr - s.roll) * 1.1 : 0, z = -9 - dist * FARZ - (o.intro < 1 ? (1 - ease.out(o.intro)) * 160 : 0);
    const k = dt ? 1 - Math.exp(-dt * 12) : 1; this.station.position.lerp(V.set(ex, ey, z), k); this.station.rotation.z += (roll - this.station.rotation.z) * k;
    this.portLight.color.set(!s || s.aligned ? '#3ddc97' : '#ff8a3a').multiplyScalar(1.5);
    this.guides.forEach((g, i) => { const gz = -7 - (dist - (1 - MARKERS[i])) * FARZ, next = !!s && i === s.marker; g.visible = !!s && gz < 2 && i >= s.marker; if (!g.visible) return; const f = clamp((-gz - 7) / FARZ); g.position.set(ex * lerp(1, 0.9, f), ey * lerp(1, 0.9, f), gz); g.rotation.z = roll + Math.PI / 6; const m = g.material as THREE.MeshBasicMaterial; m.color.set(next ? (s.aligned ? '#3ddc97' : '#ffb347') : '#4d8dff').multiplyScalar(next ? 1.7 : 0.7); m.opacity = next ? 1 : 0.55; });
  }
  private drawShield(dt: number, s: Shield | null, beat: number): void {
    const hit = this.shieldU.uHit.value as THREE.Vector4; hit.multiplyScalar(Math.exp(-dt * 4.5)); this.shieldU.uPower.value = damp(this.shieldU.uPower.value as number, s ? 1 : 0, 4, dt); this.shield.visible = (this.shieldU.uPower.value as number) > 0.02;
    let n = 0; if (s) for (const b of s.bolts) { const q = (b.beat - beat) / s.lead; if (b.state || q > 1 || q < -0.12 || n >= 16) continue; const { m } = this.bolts[n++], z = -12 - Math.max(0, q) * 95; m.visible = true; m.position.set((b.column - 1.5) * 0.31 * -z, lerp(-0.4, 13, Math.max(0, q) ** 1.2), z); m.scale.setScalar(5.4 + 4 * q); m.rotation.z = beat * 2 + b.id; }
    for (; n < 16; n++) this.bolts[n].m.visible = false;
  }
  private effects(dt: number): void {
    for (const b of this.beams) { b.age += dt; const k = 1 - b.age / 0.2; b.m.visible = k > 0; b.u.uPower.value = Math.max(0, k); }
    { let i = 0; for (const c of this.chunks) { c.age += dt; if (c.age >= c.life) continue; c.p.addScaledVector(c.s, dt); this.chunks[i++] = c; } this.chunks.length = i; }
    for (const w of this.waves) { w.age += dt; const k = w.age / w.life; w.m.visible = k < 1; if (k < 1) { w.m.scale.setScalar(w.size * ease.out(k)); w.u.uPower.value = (1 - k) ** 1.5; } }
    const p = this.spark.attributes.position.array as Float32Array, c = this.spark.attributes.aColor.array as Float32Array, z = this.spark.attributes.aSize.array as Float32Array; let n = 0;
    for (const b of this.bits) { b.age += dt; if (b.age >= b.life) continue; b.s.multiplyScalar(Math.exp(-b.drag * dt)); b.p.addScaledVector(b.s, dt); const k = 1 - b.age / b.life; p.set([b.p.x, b.p.y, b.p.z], n * 3); c.set([b.c.r * k, b.c.g * k, b.c.b * k], n * 3); z[n] = b.size * (0.4 + 0.6 * k); this.bits[n++] = b; }
    this.bits.length = n; this.spark.setDrawRange(0, n); for (const a of ['position', 'aColor', 'aSize']) this.spark.attributes[a].needsUpdate = true;
  }
  dispose(): void { this.env?.dispose(); this.stage.scene.environment = null; for (const m of this.mats) m.dispose(); this.stage.dispose(); }
}
/** Where each mission starts. */
export const FIRST: Record<MissionId, SectorId> = { launch: 'home', debris: 'belt', warp: 'giant', docking: 'port', alert: 'lava' };
