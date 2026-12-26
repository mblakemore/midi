/** The eight places, built from simple solids. Everything stands behind the crowd, from about z -30 to -80. */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export interface Mood {
  top: string; mid: string; low: string; haze: string; ground: string; wash: string; wash2: string;
  stars: number; aurora?: number; light?: number; key?: string; far?: number; indoor?: boolean;
  /** 1 = the crowd sways instead of hopping. */
  sway?: number;
  drift: { a: string; b: string; fall: number; size: number; glow?: boolean };
  confetti: string[];
}
export interface City { group: THREE.Group; mood: Mood; update(t: number, beat: number, pulse: number, dt: number): void; dispose(): void }
type Rnd = () => number;

/** Collects solids per material and joins them, so a whole castle is a few draws. */
class Kit {
  readonly group = new THREE.Group();
  private bins = new Map<THREE.Material, THREE.BufferGeometry[]>();
  private textures: THREE.Texture[] = [];
  readonly moves: ((t: number, beat: number, pulse: number, dt: number) => void)[] = [];
  constructor(readonly rnd: Rnd, readonly q: number) {}
  lit(color: string, emissive = '#000000', power = 1): THREE.MeshLambertMaterial { return new THREE.MeshLambertMaterial({ color, emissive, emissiveIntensity: power, flatShading: true }); }
  glow(color: string, power = 1.6): THREE.MeshBasicMaterial { return new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(power) }); }
  add(g: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0, o: { rx?: number; ry?: number; rz?: number; s?: number } = {}): void {
    let geo = g.index ? g.toNonIndexed() : g;
    if (geo !== g) g.dispose();
    if (o.s) geo.scale(o.s, o.s, o.s);
    geo.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(o.rx ?? 0, o.ry ?? 0, o.rz ?? 0))); geo.translate(x, y, z);
    for (const k of Object.keys(geo.attributes)) if (!['position', 'normal', 'uv'].includes(k)) geo.deleteAttribute(k);
    const bin = this.bins.get(m); if (bin) bin.push(geo); else this.bins.set(m, [geo]);
  }
  box(m: THREE.Material, x: number, y: number, z: number, w: number, h: number, d: number, o: { ry?: number; rz?: number; rx?: number } = {}): void { this.add(new THREE.BoxGeometry(w, h, d), m, x, y + h / 2, z, o); }
  cone(m: THREE.Material, x: number, y: number, z: number, r: number, h: number, sides = 8, o: { ry?: number; r2?: number } = {}): void { this.add(new THREE.CylinderGeometry(o.r2 ?? 0, r, h, sides), m, x, y + h / 2, z, { ry: o.ry }); }
  /** A turned shape from a list of radius and height pairs. */
  turn(m: THREE.Material, x: number, y: number, z: number, profile: number[][], sides = 16): void { this.add(new THREE.LatheGeometry(profile.map(([r, h]) => new THREE.Vector2(r, h)), sides), m, x, y, z); }
  /** Something that moves on its own. */
  loose<T extends THREE.Object3D>(o: T, x = 0, y = 0, z = 0): T { o.position.set(x, y, z); this.group.add(o); return o; }
  draw(w: number, h: number, paint: (g: CanvasRenderingContext2D) => void, repeat?: [number, number]): THREE.CanvasTexture {
    const c = document.createElement('canvas'); c.width = w; c.height = h; paint(c.getContext('2d') as CanvasRenderingContext2D);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat); }
    this.textures.push(t); return t;
  }
  /** Small lights, strung or scattered. twinkle makes them flicker one by one. */
  lights(points: number[][], colors: string[], size: number, twinkle = 0): THREE.Points {
    const g = new THREE.BufferGeometry(), col = new Float32Array(points.length * 3), seed = new Float32Array(points.length), c = new THREE.Color();
    points.forEach((_, i) => { c.set(colors[i % colors.length]); col.set([c.r * 1.8, c.g * 1.8, c.b * 1.8], i * 3); seed[i] = this.rnd(); });
    g.setAttribute('position', new THREE.Float32BufferAttribute(points.flat(), 3)); g.setAttribute('col', new THREE.BufferAttribute(col, 3)); g.setAttribute('seed', new THREE.BufferAttribute(seed, 1));
    const u = { t: { value: 0 }, size: { value: size }, tw: { value: twinkle }, pulse: { value: 0 } };
    const p = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: 'attribute vec3 col;attribute float seed;uniform float t,size,tw,pulse;varying vec3 vc;void main(){float k=mix(1.,step(.62,fract(seed*7.+t*(.7+seed))),tw);vc=col*k*(.75+pulse);vec4 m=modelViewMatrix*vec4(position,1.);gl_PointSize=clamp(size*900./max(1.,-m.z),2.,26.);gl_Position=projectionMatrix*m;}', fragmentShader: 'varying vec3 vc;void main(){float d=length(gl_PointCoord-.5);float a=smoothstep(.5,.0,d);gl_FragColor=vec4(vc*a*a*1.4,1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' }));
    p.frustumCulled = false; this.group.add(p);
    this.moves.push((t, _b, pulse) => { u.t.value = t; u.pulse.value = pulse; });
    return p;
  }
  /** Points along a hanging string between two places. */
  string(a: number[], b: number[], sag: number, n: number): number[][] { return Array.from({ length: n }, (_, i) => { const k = (i + 0.5) / n; return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k - sag * 4 * k * (1 - k), a[2] + (b[2] - a[2]) * k]; }); }
  /** Rows of houses with lit windows along the horizon. */
  town(o: { wall: string; window: string; from: number; to: number; z: number; min: number; max: number; roof?: string; lit?: number; gap?: [number, number] }): void {
    const { rnd } = this, tex = this.draw(128, 128, (g) => {
      g.fillStyle = '#000000'; g.fillRect(0, 0, 128, 128);
      for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { if (rnd() > (o.lit ?? 0.5)) continue; g.globalAlpha = 0.45 + rnd() * 0.55; g.fillStyle = o.window; g.fillRect(x * 32 + 9, y * 32 + 8, 13, 18); g.globalAlpha = 1; g.fillStyle = '#000000'; g.fillRect(x * 32 + 15, y * 32 + 8, 1.6, 18); }
    }, [1, 1]);
    const wall = new THREE.MeshLambertMaterial({ color: o.wall, emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: 1.1 }), roof = this.lit(o.roof ?? '#1b1830');
    for (let x = o.from; x < o.to;) {
      const w = 3.4 + rnd() * 4, h = o.min + rnd() * (o.max - o.min), z = o.z - rnd() * 5;
      if (!o.gap || x + w < o.gap[0] || x > o.gap[1]) {
        const g = new THREE.BoxGeometry(w, h, 4), uv = g.getAttribute('uv'), su = Math.max(1, Math.round(w / 3.2)) * 0.5, sv = Math.max(1, Math.round(h / 3)) * 0.5, ou = Math.floor(rnd() * 4) / 4, ov = Math.floor(rnd() * 4) / 4;
        for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * su + ou, uv.getY(i) * sv + ov);
        this.add(g, wall, x + w / 2, h / 2 - 3, z);
        if (o.roof) { const r = new THREE.CylinderGeometry(0.01, 0.72, 1, 4, 1); r.rotateY(Math.PI / 4); r.scale(w, 1.6 + rnd() * 1.6, 4.4); this.add(r, roof, x + w / 2, h - 3 + 1.2, z); }
      }
      x += w + rnd() * 0.5;
    }
  }
  /** A disc in the sky with a soft ring of light. */
  moon(x: number, y: number, r: number, color: string, soft = 1): void {
    const tex = this.draw(256, 256, (g) => {
      const f = g.createRadialGradient(128, 128, 40, 128, 128, 128); f.addColorStop(0, 'rgba(255,255,255,1)'); f.addColorStop(0.03, 'rgba(255,255,255,0.34)'); f.addColorStop(0.35, 'rgba(255,255,255,0.1)'); f.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = f; g.fillRect(0, 0, 256, 256); g.fillStyle = '#ffffff'; g.beginPath(); g.arc(128, 128, 44, 0, 7); g.fill();
      g.fillStyle = 'rgba(150,140,170,0.28)'; for (const [a, b, c] of [[112, 116, 11], [140, 108, 7], [134, 138, 14], [116, 146, 6], [152, 132, 5]]) { g.beginPath(); g.arc(a, b, c, 0, 7); g.fill(); }
    });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(r * 5.8, r * 5.8), new THREE.MeshBasicMaterial({ map: tex, color: new THREE.Color(color).multiplyScalar(1.25 * soft), transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending }));
    m.renderOrder = -9; this.loose(m, x, y, -190);
  }
  finish(mood: Mood): City {
    for (const [mat, list] of this.bins) { const g = mergeGeometries(list); list.forEach((x) => x.dispose()); if (!g) continue; g.computeVertexNormals(); this.group.add(new THREE.Mesh(g, mat)); }
    this.bins.clear();
    const { moves, textures } = this;
    return { group: this.group, mood, update(t, beat, pulse, dt) { for (const m of moves) m(t, beat, pulse, dt); }, dispose() { for (const t of textures) t.dispose(); } };
  }
}
const arc = (r: number, tube: number, part = Math.PI, seg = 24) => new THREE.TorusGeometry(r, tube, 6, seg, part);

/* ---------- 1. Edinburgh: castle rock, spires, northern lights ---------- */
function edinburgh(k: Kit): City {
  const stone = k.lit('#4d4a63', '#1a1430'), rock = k.lit('#2a2a40', '#0a0c1c'), win = k.glow('#ffc15e', 1.9), roof = k.lit('#23253f');
  const hill = new THREE.ConeGeometry(23, 15, 26, 7), p = hill.getAttribute('position');
  for (let i = 0; i < p.count; i++) { const y = p.getY(i), n = Math.sin(p.getX(i) * 1.7 + y) * Math.cos(p.getZ(i) * 1.3 + y * 2); if (y < 7) p.setXYZ(i, p.getX(i) * 1.15 + n * 1.5, Math.min(3.4, y + n * 0.8), p.getZ(i) * 0.6 + n); else p.setY(i, 3.4); }
  k.add(hill, rock, -19, 3.6, -66);
  const top = 6.7, tower = (x: number, w: number, h: number, z = -62) => {
    k.box(stone, x, top, z, w, h, w); const n = Math.max(3, Math.round(w / 0.9));
    for (let i = 0; i < n; i++) for (const s of [-1, 1]) k.box(stone, x - w / 2 + ((i + 0.5) * w) / n, top + h, z + (s * w) / 2, (w / n) * 0.55, 0.7, 0.5);
    for (let r = 0; r < Math.floor(h / 2.4); r++) for (let c = 0; c < Math.floor(w / 1.7); c++) if (k.rnd() < 0.6) k.box(win, x - w / 2 + 1 + c * 1.6, top + 1.1 + r * 2.3, z + w / 2, 0.45, 0.95, 0.12);
  };
  tower(-29, 4, 5); tower(-24.5, 5.4, 7.6); tower(-19, 4.4, 11.2); tower(-14.6, 5, 6.4); tower(-9.6, 3.6, 4.6);
  k.box(stone, -19, top - 1, -60, 26, 3.4, 2); for (let i = 0; i < 17; i++) k.box(stone, -31 + i * 1.5, top + 2.4, -59.2, 0.8, 0.8, 0.5);
  k.cone(roof, -14.6, top + 6.4, -62, 3, 3.6, 4, { ry: Math.PI / 4 });
  k.cone(stone, -19, top + 11, -62, 0.12, 5, 5, { r2: 0.08 });
  // The tall monument on the right, a stack of pointed arches.
  for (const [w, y, h] of [[6, -3, 9], [4.2, 6, 6], [2.8, 12, 5]]) { for (const sx of [-1, 1]) { k.box(stone, 21 + (sx * w) / 2, y, -58, 1, h, 1); k.cone(stone, 21 + (sx * w) / 2, y + h, -58, 0.7, 2.4, 4, { ry: Math.PI / 4 }); } k.box(stone, 21, y + h - 1, -58, w, 1, 1.4); k.box(win, 21, y + 1, -58.5, w * 0.4, h * 0.5, 0.2); }
  k.cone(stone, 21, 17, -58, 1.5, 7, 6);
  k.town({ wall: '#322f4a', window: '#ffb95a', from: -70, to: 70, z: -56, min: 4, max: 9, roof: '#1d1c33', lit: 0.55, gap: [-6, 4] });
  k.lights([...k.string([-34, 13, -30], [0, 9, -34], 3, 34), ...k.string([0, 9, -34], [34, 13, -30], 3, 34)], ['#ffd9a0'], 0.32);
  // The flag on the high tower, a white cross on blue.
  const flag = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 2.6, 10, 1), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, map: k.draw(128, 80, (g) => { g.fillStyle = '#1f63d6'; g.fillRect(0, 0, 128, 80); g.strokeStyle = '#ffffff'; g.lineWidth = 15; g.beginPath(); g.moveTo(0, 0); g.lineTo(128, 80); g.moveTo(128, 0); g.lineTo(0, 80); g.stroke(); }) }));
  k.loose(flag, -16.8, top + 14.6, -62);
  const fp = flag.geometry.getAttribute('position'), rest = Array.from({ length: fp.count }, (_, i) => fp.getX(i));
  k.moves.push((t) => { for (let i = 0; i < fp.count; i++) fp.setZ(i, Math.sin(rest[i] * 1.8 - t * 5) * 0.32 * ((rest[i] + 2.2) / 4.4)); fp.needsUpdate = true; });
  return k.finish({ top: '#050a24', mid: '#122a5c', low: '#3f4d8f', haze: '#1c2a5e', ground: '#121433', wash: '#3dbcff', wash2: '#3ddc97', stars: 1, aurora: 1, light: 1.5, key: '#a8c4ff', drift: { a: '#ffffff', b: '#bcd4ff', fall: 0.9, size: 0.12 }, confetti: ['#4d8dff', '#ffffff', '#3ddc97', '#ffd23f'] });
}

/* ---------- 2. Kyoto: a great gate, a pagoda, blossom and the moon ---------- */
function kyoto(k: Kit): City {
  const red = k.lit('#e2382f', '#6a0c10', 0.9), dark = k.lit('#241a2c'), wood = k.lit('#5a2a2e', '#1f0a10'), paper = k.glow('#ffc46b', 1.7), bark = k.lit('#3a2230'), pink = [k.lit('#ff9fc6', '#8a2858', 0.75), k.lit('#ffc2dc', '#a03a6e', 0.7), k.lit('#f27fb0', '#701a48', 0.75)];
  k.moon(9, 62, 17, '#ffe2c4');
  // The gate stands over the middle of the crowd.
  const z = -35;
  for (const s of [-1, 1]) { k.add(new THREE.CylinderGeometry(0.75, 0.95, 17, 14), red, s * 10.5, 5.3, z, { rz: s * 0.03 }); k.cone(dark, s * 10.7, -3.2, z, 1.35, 1.6, 14, { r2: 1.2 }); }
  k.box(red, 0, 9.4, z, 24.5, 1.1, 1); k.box(red, 0, 12.7, z, 28, 0.9, 1.5);
  const lid = new THREE.BoxGeometry(31, 1.1, 2.2, 16, 1, 1), lp = lid.getAttribute('position');
  for (let i = 0; i < lp.count; i++) lp.setY(i, lp.getY(i) + (Math.abs(lp.getX(i)) / 15.5) ** 2.4 * 1.5);
  k.add(lid, dark, 0, 14.1, z); k.box(dark, 0, 10.4, z + 0.3, 2.2, 2.6, 0.9); k.box(paper, 0, 10.8, z + 0.8, 1.5, 1.8, 0.1);
  // Pagoda.
  for (let i = 0; i < 5; i++) {
    const y = -2 + i * 4.5, w = 7.4 - i * 0.85;
    k.box(wood, -23, y, -58, w * 0.74, 3.4, w * 0.74); for (const c of [-1, 0, 1]) k.box(paper, -23 + c * w * 0.21, y + 0.7, -58 + w * 0.375, w * 0.13, 1.7, 0.1);
    const roof = new THREE.CylinderGeometry(w * 0.34, w * 0.98, 1.5, 4, 3), rp = roof.getAttribute('position'); for (let j = 0; j < rp.count; j++) { const r = Math.hypot(rp.getX(j), rp.getZ(j)) / (w * 0.98); rp.setY(j, rp.getY(j) + r ** 4 * 0.8); }
    k.add(roof, dark, -23, y + 4, -58, { ry: Math.PI / 4 });
  }
  k.cone(red, -23, 20.6, -58, 0.28, 6, 6);
  const tree = (x: number, tz: number, s: number) => {
    k.add(new THREE.CylinderGeometry(0.28 * s, 0.6 * s, 5 * s, 6), bark, x, -3 + 2.5 * s, tz, { rz: 0.08 * Math.sign(x) });
    for (const a of [0.5, -0.6]) k.add(new THREE.CylinderGeometry(0.14 * s, 0.28 * s, 3.4 * s, 5), bark, x + a * 1.6 * s, -3 + 5.4 * s, tz, { rz: -a });
    for (let i = 0; i < 13; i++) { const a = k.rnd() * 7, r = Math.sqrt(k.rnd()) * 3.4 * s; k.add(new THREE.IcosahedronGeometry((1 + k.rnd() * 0.9) * s, 1), pink[i % 3], x + Math.cos(a) * r, -3 + (6.8 + k.rnd() * 2.6 - r * 0.24) * s, tz + Math.sin(a) * r * 0.6); }
  };
  tree(18, -42, 1.45); tree(-15.5, -46, 1.1); tree(27, -52, 1.6); tree(-33, -48, 1.4); tree(12.5, -60, 1.1); tree(-9.5, -64, 0.9); tree(36, -44, 1.3);
  // Hills and a line of lanterns.
  const hill = k.lit('#4a2a5c', '#241038'); for (const [x, r, h] of [[-48, 34, 13], [-8, 30, 9], [34, 40, 15], [70, 30, 12]]) k.cone(hill, x, -4, -110, r, h + 4, 9);
  const lamps = [...k.string([-24, 10, -22], [-9.6, 8.4, z], 2, 9), ...k.string([24, 10, -22], [9.6, 8.4, z], 2, 9)];
  for (const [x, y, lz] of lamps) k.add(new THREE.SphereGeometry(0.42, 8, 6), paper, x, y, lz);
  k.lights(lamps, ['#ff9d4d'], 1.1);
  return k.finish({ top: '#160a33', mid: '#5b2a78', low: '#f08aa8', haze: '#7a3f7e', ground: '#2a1636', wash: '#ff6fae', wash2: '#ffb066', stars: 0.6, light: 2, key: '#ffd9e8', drift: { a: '#ffb3d4', b: '#ffe3ee', fall: 1.1, size: 0.24 }, confetti: ['#ff9fc6', '#ffffff', '#ff4d6d', '#ffd9a0'] });
}

/* ---------- 3. Mexico City: cathedral, paper banners, marigolds ---------- */
function mexico(k: Kit): City {
  const wall = k.lit('#c9825e', '#5a2230', 0.8), trim = k.lit('#f0b27e', '#6a2c30', 0.8), tile = k.lit('#f4a62a', '#8a3a10', 0.7), dark = k.lit('#4a1a34'), win = k.glow('#ffd36b', 1.7);
  k.moon(-34, 26, 13, '#ffb35a', 1.2);
  const zc = -60;
  k.box(wall, 0, -3, zc, 17, 12, 8); k.box(trim, 0, 8.6, zc + 0.4, 18, 0.8, 8.4); k.cone(trim, 0, 9.4, zc + 3.4, 5, 3, 3, { ry: Math.PI });
  for (const s of [-1, 1]) {
    const x = s * 11;
    k.box(wall, x, -3, zc + 1, 6.4, 15, 6.4); k.box(trim, x, 11.6, zc + 1, 7.2, 0.8, 7.2);
    for (const cx of [-1, 1]) for (const cz of [-1, 1]) k.box(trim, x + cx * 2, 12.4, zc + 1 + cz * 2, 1.1, 4.6, 1.1);
    k.box(win, x, 12.8, zc + 1, 1.7, 3, 1.7); k.box(trim, x, 16.8, zc + 1, 6, 0.8, 6);
    k.turn(tile, x, 17.6, zc + 1, [[2.7, 0], [2.7, 0.7], [2.2, 2], [1.1, 3], [0.4, 3.4], [0.4, 4.4], [0, 5]], 10);
    for (const r of [0, 1]) k.box(win, x, 1 + r * 5, zc + 4.3, 1.3, 2.6, 0.1);
  }
  k.turn(tile, 0, 10, zc - 3, [[5.6, 0], [5.6, 2.2], [5.1, 4.2], [3.7, 6.3], [1.6, 7.7], [0.9, 8], [0.9, 9.8], [0, 11]], 14);
  k.add(new THREE.CylinderGeometry(2.2, 2.2, 0.3, 20), win, 0, 5.6, zc + 4.1, { rx: Math.PI / 2 }); k.box(dark, 0, -3, zc + 4.1, 3.4, 5.2, 0.3); k.add(new THREE.CylinderGeometry(1.7, 1.7, 0.3, 18), dark, 0, 2.2, zc + 4.1, { rx: Math.PI / 2 });
  // Arcades left and right.
  for (const s of [-1, 1]) for (let i = 0; i < 6; i++) { const x = s * (19 + i * 4.4); k.box(i % 2 ? wall : trim, x, 2.6, zc + 6, 4.4, 5.4, 3); k.box(wall, x - 1.8, -3, zc + 6, 0.8, 6, 3); k.box(win, x, 4.4, zc + 7.6, 1.2, 2, 0.1); k.box(dark, x + 0.4, -3, zc + 6, 3, 5.6, 2.2); }
  // Paper banners with cut-out patterns, strung across the plaza.
  const COLORS = ['#ff2d78', '#ffd23f', '#22d3ee', '#ff7a1c', '#7ee787', '#b06bff'];
  const tex = COLORS.map((c, i) => k.draw(96, 112, (g) => {
    g.fillStyle = c; g.fillRect(0, 0, 96, 96); for (let x = 0; x < 6; x++) { g.beginPath(); g.arc(8 + x * 16, 96, 8, 0, 7); g.fill(); }
    g.globalCompositeOperation = 'destination-out'; g.translate(48, 48);
    for (let a = 0; a < 8; a++) { g.save(); g.rotate((a * Math.PI) / 4); g.beginPath(); g.ellipse(0, -19, 4.5, 10, 0, 0, 7); g.fill(); g.restore(); }
    g.beginPath(); g.arc(0, 0, 6, 0, 7); g.fill(); for (const [x, y] of [[-36, -34], [36, -34], [-36, 32], [36, 32]]) { g.beginPath(); if (i % 2) g.arc(x, y, 6, 0, 7); else { g.moveTo(x, y - 8); g.lineTo(x + 8, y); g.lineTo(x, y + 8); g.lineTo(x - 8, y); } g.fill(); }
  }));
  const flags: THREE.Mesh[] = [], cloth = new THREE.PlaneGeometry(2.1, 2.45); cloth.translate(0, -1.2, 0);
  const mats = tex.map((map) => new THREE.MeshBasicMaterial({ map, transparent: true, side: THREE.DoubleSide, alphaTest: 0.4 }));
  const line = k.lit('#2a1020');
  for (const [z, y, w, n] of [[-15, 12.6, 19, 13], [-25, 14.6, 25, 15], [-37, 17.5, 31, 17]]) k.string([-w, y + 1.5, z], [w, y + 1.5, z], 1.9, n).forEach(([x, fy, fz], i) => { const f = new THREE.Mesh(cloth, mats[(i + n) % 6]); f.scale.setScalar(z < -30 ? 1.15 : 0.95); flags.push(k.loose(f, x, fy, fz)); k.box(line, x, fy - 0.03, fz, 2.9, 0.06, 0.06); });
  k.moves.push((t, _b, pulse) => flags.forEach((f, i) => { f.rotation.x = Math.sin(t * 2.2 + i * 0.7) * 0.2 + pulse * 0.25; f.rotation.y = Math.sin(t * 1.3 + i) * 0.1; }));
  const bulbs = [-20, -31].flatMap((z) => k.string([-26, 11, z], [26, 11, z], 2.4, 44));
  k.lights(bulbs, ['#ffe0a0', '#ff9f6b'], 0.34);
  k.town({ wall: '#8a3f4c', window: '#ffc861', from: -80, to: -44, z: -62, min: 5, max: 10, lit: 0.6 }); k.town({ wall: '#7a3a5a', window: '#ffc861', from: 44, to: 80, z: -62, min: 5, max: 10, lit: 0.6 });
  return k.finish({ top: '#2b0f52', mid: '#c2306e', low: '#ffa14a', haze: '#a83a5c', ground: '#40182f', wash: '#ff9f1c', wash2: '#ff2d78', stars: 0.35, light: 2.2, key: '#ffcf9a', drift: { a: '#ffb02e', b: '#ff6a2a', fall: -0.5, size: 0.13, glow: true }, confetti: COLORS });
}

/* ---------- 4. London: the bridge, the clock tower, fog on the river ---------- */
function london(k: Kit): City {
  const stone = k.lit('#7d8096', '#22263e'), dark = k.lit('#2b3350', '#0c1024'), blue = k.lit('#4fa3d8', '#123a5e'), win = k.glow('#ffd98a', 1.7), gold = k.lit('#d8a848', '#5a3a10');
  k.moon(23, 47, 11, '#cfe0ff', 1);
  const z = -58;
  for (const s of [-1, 1]) {
    const x = s * 9;
    k.box(stone, x, -4, z, 6.4, 3, 7); k.box(stone, x, -1, z, 4.8, 17, 4.8);
    for (const cx of [-1, 1]) for (const cz of [-1, 1]) { k.add(new THREE.CylinderGeometry(0.62, 0.7, 19.5, 8), stone, x + cx * 2.4, 8.7, z + cz * 2.4); k.cone(dark, x + cx * 2.4, 18.4, z + cz * 2.4, 0.95, 3.2, 8); }
    k.cone(dark, x, 16, z, 3.3, 6.6, 4, { ry: Math.PI / 4 }); k.cone(gold, x, 22.4, z, 0.2, 1.8, 5);
    for (let r = 0; r < 4; r++) for (const c of [-1, 0, 1]) k.box(win, x + c * 1.25, 2.2 + r * 3.4, z + 2.42, 0.6, 1.9, 0.1);
    // Road to the banks, hung from a curved chain.
    k.box(blue, s * 26, 0.6, z, 30, 1, 3.6);
    for (let i = 0; i <= 13; i++) { const u = i / 13, cy = 14.4 - 13 * Math.sin((u * Math.PI) / 2) ** 0.8 + 1.2; k.box(blue, s * (11.4 + u * 22), 1.4, z + 1.7, 0.16, Math.max(0.2, cy - 1.4), 0.16); }
    const chain = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length: 9 }, (_, i) => { const u = i / 8; return new THREE.Vector3(s * (11.4 + u * 22), 15.6 - 13 * Math.sin((u * Math.PI) / 2) ** 0.8, z + 1.7); })), 24, 0.28, 5); k.add(chain, blue);
  }
  k.box(blue, 0, 11.6, z, 13.4, 1.1, 2.6); k.box(blue, 0, 13.6, z, 13.4, 0.5, 2.6); for (let i = 0; i < 8; i++) k.box(blue, -5.6 + i * 1.6, 12.2, z + 1.2, 0.18, 1.7, 0.18, { rz: i % 2 ? 0.6 : -0.6 });
  // The bascules are half up tonight.
  for (const s of [-1, 1]) k.box(blue, s * 4.4, 1.6, z, 6, 0.8, 3.4, { rz: -s * 0.42 });
  // Clock tower.
  const cx = -27, cz = -50;
  k.box(stone, cx, -3, cz, 5, 21, 5); for (const c of [-1.5, -0.5, 0.5, 1.5]) k.box(dark, cx + c, -1, cz + 2.52, 0.3, 17, 0.1); k.box(stone, cx, 18, cz, 6, 6, 6);
  const face = k.loose(new THREE.Mesh(new THREE.CircleGeometry(2.4, 32), new THREE.MeshBasicMaterial({ map: k.draw(256, 256, (g) => { g.fillStyle = '#fff3cf'; g.fillRect(0, 0, 256, 256); g.translate(128, 128); g.strokeStyle = '#2a2a40'; g.lineWidth = 9; g.beginPath(); g.arc(0, 0, 118, 0, 7); g.stroke(); for (let i = 0; i < 12; i++) { g.save(); g.rotate((i * Math.PI) / 6); g.fillStyle = '#2a2a40'; g.fillRect(-4, -108, 8, i % 3 ? 16 : 28); g.restore(); } g.lineCap = 'round'; g.lineWidth = 11; g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -92); g.stroke(); g.lineWidth = 14; g.beginPath(); g.moveTo(0, 0); g.lineTo(-30, -52); g.stroke(); }) })), cx, 21, cz + 3.05);
  face.material.color.multiplyScalar(1.15);
  k.box(gold, cx, 24, cz, 6.4, 0.5, 6.4); k.cone(dark, cx, 24.5, cz, 4.3, 7.5, 4, { ry: Math.PI / 4, r2: 0.9 }); k.box(win, cx, 26.4, cz + 2.8, 1.6, 1.2, 0.3); k.cone(gold, cx, 32, cz, 0.8, 4.5, 4, { ry: Math.PI / 4 });
  k.town({ wall: '#39405e', window: '#ffce7a', from: -80, to: -32, z: -64, min: 5, max: 12, lit: 0.45, roof: '#20263c' }); k.town({ wall: '#343b58', window: '#ffce7a', from: 34, to: 82, z: -64, min: 6, max: 15, lit: 0.45, roof: '#20263c' });
  k.lights([...Array.from({ length: 34 }, (_, i) => [-40 + i * 2.4, 2, z + 2]), ...k.string([-34, 9, -28], [34, 9, -28], 2, 40)], ['#ffdf9e'], 0.4);
  // Fog banks slide past.
  const fogTex = k.draw(256, 64, (g) => { for (let i = 0; i < 40; i++) { const x = k.rnd() * 256, y = 24 + k.rnd() * 26, r = 14 + k.rnd() * 22, f = g.createRadialGradient(x, y, 0, x, y, r); f.addColorStop(0, 'rgba(255,255,255,0.13)'); f.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = f; g.fillRect(0, 0, 256, 64); } });
  const banks = [[-32, 2.5], [-46, 4], [-54, 6]].map(([fz, y], i) => k.loose(new THREE.Mesh(new THREE.PlaneGeometry(130, 15), new THREE.MeshBasicMaterial({ map: fogTex, transparent: true, depthWrite: false, color: '#a9c1e8', opacity: 0.75 })), i * 6, y, fz));
  k.moves.push((t) => banks.forEach((b, i) => { b.position.x = Math.sin(t * 0.05 * (i + 1) + i * 2) * 12; }));
  return k.finish({ top: '#070d22', mid: '#1c3358', low: '#5e7fa6', haze: '#38506f', ground: '#141d33', wash: '#3ddc97', wash2: '#4d8dff', stars: 0.5, light: 1.8, key: '#c8dcff', far: 150, drift: { a: '#9dffcf', b: '#ffe9a8', fall: -0.18, size: 0.12, glow: true }, confetti: ['#3ddc97', '#4d8dff', '#ffffff', '#ff4d6d'] });
}

/* ---------- 5. Vienna: the golden ballroom ---------- */
function vienna(k: Kit): City {
  const cream = k.lit('#e8d3a6', '#6b4a22', 0.75), gold = k.lit('#f2bb45', '#9a5c10', 0.85), red = k.lit('#8a1f2e', '#4a0a16', 0.9), blue = k.lit('#31407e', '#141c44', 0.9), light = k.glow('#ffe6ae', 1.8), dark = k.lit('#4a2f22', '#20100a');
  for (const s of [-1, 1]) {
    for (let i = 0; i < 6; i++) {
      const z = -12 - i * 10, x = s * 23;
      k.add(new THREE.CylinderGeometry(1, 1.15, 17, 14), cream, x, 5.5, z); k.box(gold, x, 13.8, z, 3, 1.3, 3); k.box(gold, x, -3, z, 3, 1, 3);
      if (i < 5) {
        const zz = z - 5; k.box(red, s * 27, -3, zz, 1, 22, 9); k.box(gold, s * 25.2, 4.4, zz, 3.4, 0.5, 8.2); k.box(cream, s * 23.8, 4.9, zz, 0.5, 1.5, 8.2); k.box(gold, s * 23.7, 6.4, zz, 0.8, 0.3, 8.4);
        k.box(gold, s * 26.4, -1, zz, 0.3, 4.6, 4.6); k.box(light, s * 26.2, -0.6, zz, 0.2, 3.8, 3.6); k.box(light, s * 26.2, 7.4, zz, 0.2, 4, 3.2);
        for (const c of [-2, 0, 2]) k.add(new THREE.SphereGeometry(0.24, 6, 5), light, s * 23.5, 6.9, zz + c);
      }
    }
    k.box(cream, s * 24.5, 15, -37, 7, 2.2, 62); k.box(gold, s * 21, 15, -37, 0.4, 0.6, 62);
  }
  // The end of the hall: an arch, curtains and an organ of gold.
  k.box(blue, 0, -3, -70, 60, 34, 1); k.add(arc(13, 1.1, Math.PI, 30), gold, 0, 9, -68); for (const s of [-1, 1]) { k.add(new THREE.CylinderGeometry(1.1, 1.2, 13, 12), gold, s * 13, 2.5, -68); k.box(red, s * 17.5, -3, -68.4, 6, 24, 0.8); }
  const half = new THREE.CircleGeometry(12.4, 30, 0, Math.PI); k.add(half, red, 0, 9, -69.2); k.box(red, 0, -3, -69.2, 24.8, 12, 0.1);
  for (let i = -9; i <= 9; i++) { const h = 15.5 - Math.abs(i) * 0.72 + (i % 2 ? 0.9 : 0); k.add(new THREE.CylinderGeometry(0.44, 0.44, h, 9), gold, i * 1.12, 0.4 + h / 2, -68.2); k.cone(gold, i * 1.12, -0.8, -68.2, 0.44, 1.2, 9, { r2: 0.44 }); }
  k.box(dark, 0, -3, -67.4, 24, 3.4, 2);
  // Ceiling with ribs.
  k.box(cream, 0, 27, -40, 60, 1, 70); for (let i = 0; i < 6; i++) k.box(gold, 0, 26.2, -12 - i * 11, 58, 0.8, 0.9);
  // Chandeliers.
  const lamps: number[][] = [];
  for (const [x, y, z, r] of [[0, 17.8, -33, 5], [-13.5, 16.4, -44, 3.6], [13.5, 16.4, -44, 3.6], [0, 19.4, -57, 4.2]]) {
    k.box(gold, x, y + 1, z, 0.16, 27 - y, 0.16);
    for (const [f, dy] of [[1, 0], [0.66, 1.4], [0.34, 2.6]]) { const g = new THREE.TorusGeometry(r * f, 0.13, 5, 26); g.rotateX(Math.PI / 2); k.add(g, gold, x, y + dy, z); const n = Math.round(18 * f); for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; lamps.push([x + Math.cos(a) * r * f, y + dy + 0.35, z + Math.sin(a) * r * f]); lamps.push([x + Math.cos(a) * r * f * 0.96, y + dy - 0.55, z + Math.sin(a) * r * f * 0.96]); } }
    k.add(new THREE.SphereGeometry(0.7, 10, 8), light, x, y - 0.7, z);
  }
  k.lights(lamps, ['#ffe2a0', '#ffffff'], 0.56, 0);
  return k.finish({ top: '#3a2410', mid: '#6b431c', low: '#a86a2a', haze: '#6e4522', ground: '#3a2016', wash: '#ffd23f', wash2: '#5b7cff', stars: 0, light: 1.7, key: '#ffe9c0', indoor: true, sway: 1, far: 190, drift: { a: '#ffe08a', b: '#fff6d8', fall: 0.14, size: 0.1, glow: true }, confetti: ['#ffd23f', '#ffffff', '#ffe9a8', '#5b7cff'] });
}

/* ---------- 6. Moscow: painted domes in the snow ---------- */
function moscow(k: Kit): City {
  const brick = k.lit('#b8483c', '#4a1020', 0.8), white = k.lit('#e8ecff', '#38406e', 0.6), snow = k.lit('#dfe9ff', '#4a5c9a', 0.6), win = k.glow('#ffcf73', 1.8), gold = k.lit('#ffcf4a', '#a06410', 0.9), dark = k.lit('#2a2350');
  const onion = [[0.62, 0], [0.62, 0.5], [0.98, 1], [1.2, 1.7], [1.16, 2.3], [0.9, 2.95], [0.5, 3.5], [0.2, 4], [0.07, 4.6], [0, 5]];
  const swirl = (a: string, b: string, kind: number) => new THREE.MeshLambertMaterial({ map: k.draw(128, 128, (g) => {
    g.fillStyle = a; g.fillRect(0, 0, 128, 128); g.fillStyle = b;
    if (kind === 0) for (let i = -8; i < 16; i += 2) { g.beginPath(); g.moveTo(i * 16, 0); g.lineTo(i * 16 + 16, 0); g.lineTo(i * 16 + 80, 128); g.lineTo(i * 16 + 64, 128); g.fill(); }
    else if (kind === 1) for (let i = 0; i < 8; i += 2) g.fillRect(i * 16, 0, 16, 128);
    else for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) if ((x + y) % 2) { g.beginPath(); g.moveTo(x * 16 + 8, y * 16); g.lineTo(x * 16 + 16, y * 16 + 8); g.lineTo(x * 16 + 8, y * 16 + 16); g.lineTo(x * 16, y * 16 + 8); g.fill(); }
  }, [2, 1]), emissive: a, emissiveIntensity: 0.28 });
  const dome = (x: number, z: number, h: number, r: number, m: THREE.Material) => {
    k.add(new THREE.CylinderGeometry(r * 0.8, r * 0.98, h, 8), brick, x, -3 + h / 2, z); k.add(new THREE.CylinderGeometry(r * 1.08, r * 1.08, 0.5, 8), white, x, -3 + h * 0.62, z); k.add(new THREE.CylinderGeometry(r * 0.96, r * 0.96, 0.5, 8), white, x, -3 + h, z);
    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2 + Math.PI / 8; if (Math.sin(a) > -0.2) k.box(win, x + Math.cos(a) * r * 0.82, -3 + h * 0.74, z + Math.sin(a) * r * 0.82, r * 0.2, h * 0.14, r * 0.2); k.cone(white, x + Math.cos(a) * r * 0.92, -3 + h * 0.62, z + Math.sin(a) * r * 0.92, r * 0.34, r * 0.7, 4); }
    k.turn(m, x, -3 + h, z, onion.map(([a, b]) => [a * r, b * r * 0.92]), 20); k.add(new THREE.CylinderGeometry(0.07, 0.07, r * 1.1, 5), gold, x, -3 + h + r * 5, z); k.box(gold, x, -3 + h + r * 5.1, z, r * 0.6, 0.14, 0.14);
  };
  const Z = -58, X = 17;
  k.add(new THREE.CylinderGeometry(3.4, 4.2, 14, 8), brick, X, 4, Z); k.cone(brick, X, 11, Z, 3.6, 10, 8, { r2: 0.9 }); for (let i = 0; i < 8; i++) { const a = (i / 8) * 7; k.cone(white, X + Math.cos(a) * 3, 10.6, Z + Math.sin(a) * 3, 0.9, 2.2, 4); } k.turn(gold, X, 21, Z, onion.map(([a, b]) => [a * 1.25, b * 1.2]), 16); k.box(gold, X, 26.6, Z, 0.2, 2.6, 0.2); k.box(gold, X, 27.8, Z, 1.5, 0.2, 0.2);
  dome(X - 7, Z + 4, 13, 2.5, swirl('#2e8be6', '#ffffff', 0)); dome(X + 7, Z + 4, 12, 2.5, swirl('#27b36a', '#ffd23f', 0)); dome(X - 3.4, Z + 8, 8.6, 2.1, swirl('#ff5a4d', '#ffe9c0', 1)); dome(X + 3.8, Z + 8, 9.6, 2.2, swirl('#2fc2c9', '#e8463c', 2)); dome(X - 11, Z - 1, 10, 2, swirl('#ffcc33', '#2a7a4a', 2)); dome(X + 11.4, Z - 1, 10.4, 2, swirl('#e84a8a', '#ffffff', 0));
  k.box(brick, X, -3, Z + 3, 24, 4.6, 12); k.box(snow, X, 1.6, Z + 3, 24.6, 0.4, 12.6);
  // Wall and gate tower.
  for (let i = 0; i < 26; i++) { const x = -58 + i * 2.4; if (x > 2) break; k.box(brick, x, -3, -60, 2.4, 6.4, 2); k.box(brick, x, 3.4, -59.4, 1.2, 1.5, 0.8); k.box(snow, x, 4.9, -59.4, 1.3, 0.26, 0.9); }
  k.box(brick, -20, -3, -58, 7, 15, 7); k.box(white, -20, 11.6, -58, 7.8, 0.6, 7.8); k.box(brick, -20, 12.2, -58, 5.2, 5, 5.2); k.cone(k.lit('#1f7a5a', '#0a3a2a'), -20, 17.2, -58, 3.6, 9, 4, { ry: Math.PI / 4 }); k.cone(snow, -20, 17.1, -58, 3.7, 1.4, 4, { ry: Math.PI / 4, r2: 3 }); k.add(new THREE.CylinderGeometry(1.7, 1.7, 0.2, 20), win, -20, 14.8, -55.3, { rx: Math.PI / 2 });
  k.add(new THREE.SphereGeometry(0.7, 8, 6), k.glow('#ff5a5a', 1.7), -20, 27, -58);
  k.box(dark, -20, -3, -54.4, 2.6, 6, 0.2);
  // Snowy firs and strings of coloured lamps.
  const fir = k.lit('#1d4a50', '#08222a'); for (const [x, z, s] of [[-32, -44, 1.5], [-11, -50, 1], [-39, -50, 1.9], [33, -44, 1.7], [41, -50, 2], [-6, -54, 0.8]]) for (let i = 0; i < 3; i++) { k.cone(fir, x, -3 + i * 2.2 * s, z, (2.4 - i * 0.55) * s, 3.4 * s, 9); k.cone(snow, x, -3 + (i * 2.2 + 1.9) * s, z, (1.12 - i * 0.22) * s, 1.55 * s, 9); }
  k.lights([...k.string([-32, 13, -22], [0, 12, -40], 3, 34), ...k.string([32, 13, -22], [0, 12, -40], 3, 34), ...k.string([-30, 9, -34], [30, 9, -34], 3, 40)], ['#ff5a5a', '#ffd23f', '#5affc0', '#5ab4ff'], 0.42);
  return k.finish({ top: '#070b2e', mid: '#23388c', low: '#7f9ce0', haze: '#4a62b0', ground: '#7f92cc', wash: '#22d3ee', wash2: '#ff4d6d', stars: 0.5, light: 1.7, key: '#dfe9ff', drift: { a: '#ffffff', b: '#dce8ff', fall: 2.1, size: 0.22 }, confetti: ['#ffffff', '#22d3ee', '#ff4d6d', '#ffd23f'] });
}

/* ---------- 7. St. Louis: a riverboat under the arch ---------- */
function stlouis(k: Kit): City {
  const white = k.lit('#fff1dc', '#7a3c1e', 0.55), red = k.lit('#d8382e', '#6a1010', 0.8), black = k.lit('#221a26'), win = k.glow('#ffc866', 1.8), steel = k.lit('#cfd8ea', '#5a5078', 0.65), wood = k.lit('#8a4a2a', '#3a1608');
  k.moon(-25, 58, 12, '#ffd0a0', 1.1);
  // The great arch, far away.
  const curve = new THREE.CatmullRomCurve3(Array.from({ length: 21 }, (_, i) => { const u = i / 10 - 1; return new THREE.Vector3(u * 23, 39 - 3.6 * Math.cosh(u * 3.05) + 3.6, 0); }));
  k.add(new THREE.TubeGeometry(curve, 60, 1.15, 4), steel, 6, -4, -94);
  // The boat lies behind the crowd, from left to right.
  const z = -52, bx = 1;
  k.box(white, bx, -3, z, 46, 3, 9); k.box(red, bx, -0.3, z, 47, 0.5, 9.6);
  for (let d = 0; d < 3; d++) {
    const w = 42 - d * 7, y = 0.2 + d * 4;
    k.box(white, bx, y, z - 0.8, w - 4, 3.5, 6); k.box(red, bx, y + 3.5, z, w, 0.35, 9 - d * 0.6); k.box(white, bx, y + 3.85, z + 4.2 - d * 0.3, w, 0.12, 0.12); k.box(white, bx, y + 4.7, z + 4.2 - d * 0.3, w, 0.16, 0.16);
    for (let i = 0; i <= Math.floor(w / 2); i++) { const x = bx - w / 2 + i * 2; k.box(white, x, y, z + 4 - d * 0.3, 0.22, 3.6, 0.22); if (i % 2 && Math.abs(x - bx) < w / 2 - 2.6) k.box(win, x, y + 0.8, z + 2.25, 1.1, 1.9, 0.1); k.box(white, x + 0.9, y + 3.85, z + 4.2 - d * 0.3, 0.1, 0.9, 0.1); }
  }
  k.box(white, bx - 6, 12.4, z, 6, 3.6, 5); k.box(win, bx - 6, 13.6, z + 2.55, 4.8, 1.5, 0.1); k.box(red, bx - 6, 16, z, 7, 0.4, 6);
  const smoke: THREE.Mesh[] = [], puff = new THREE.IcosahedronGeometry(1, 1), grey = new THREE.MeshLambertMaterial({ color: '#d9b8c0', transparent: true, opacity: 0.42, depthWrite: false });
  for (const s of [-1, 1]) { const x = bx - 13 + s * 2.6; k.add(new THREE.CylinderGeometry(0.72, 0.8, 15, 12), black, x, 15, z); k.cone(red, x, 18.6, z, 0.95, 0.9, 12, { r2: 0.95 }); k.turn(black, x, 22, z, [[0.8, 0], [1.5, 1], [1.7, 1.2], [1.3, 1.3]], 12); for (let i = 0; i < (k.q ? 6 : 3); i++) { const p = new THREE.Mesh(puff, grey); p.userData = { x, o: i / (k.q ? 6 : 3) + (s > 0 ? 0.08 : 0) }; smoke.push(k.loose(p)); } }
  k.moves.push((t) => smoke.forEach((p) => { const u = (t * 0.13 + (p.userData.o as number)) % 1; p.position.set((p.userData.x as number) + u * 9 + Math.sin(u * 9) * 0.7, 23.6 + u * 12, z); p.scale.setScalar((0.7 + u * 3) * Math.min(1, (1 - u) * 3)); }));
  // Paddle wheel.
  const wheel = new THREE.Group(), wm = red;
  for (const s of [-1, 1]) { const ring = new THREE.Mesh(new THREE.TorusGeometry(5.2, 0.26, 6, 30), wm); ring.position.z = s * 2.6; wheel.add(ring); for (let i = 0; i < 6; i++) { const spoke = new THREE.Mesh(new THREE.BoxGeometry(10.4, 0.26, 0.26), wm); spoke.rotation.z = (i * Math.PI) / 6; spoke.position.z = s * 2.6; wheel.add(spoke); } }
  for (let i = 0; i < 12; i++) { const a = (i * Math.PI) / 6, pad = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.2, 5.6), wm); pad.position.set(Math.cos(a) * 5, Math.sin(a) * 5, 0); pad.rotation.z = a; wheel.add(pad); }
  k.loose(wheel, bx + 24.6, 2.4, z); k.moves.push((_t, _b, pulse, dt) => { wheel.rotation.z -= dt * (0.7 + pulse); });
  // Jetty lamps, strings of bulbs, the far bank.
  for (const x of [-15, -9.5, 9.5, 15]) { k.add(new THREE.CylinderGeometry(0.16, 0.2, 9, 6), black, x * 1.5, 1.5, -30); k.add(new THREE.SphereGeometry(0.62, 10, 8), win, x * 1.5, 6.4, -30); }
  k.box(wood, 0, -3, -44, 80, 1.2, 4);
  const strings = [...k.string([-20, 14.6, z + 4], [bx - 13, 21, z], 0.8, 16), ...k.string([bx - 10, 21, z], [22, 9, z + 4], 2, 30), ...[0, 1, 2].flatMap((d) => k.string([bx - 21 + d * 3.5, 4.2 + d * 4, z + 4.8], [bx + 21 - d * 3.5, 4.2 + d * 4, z + 4.8], 0, 42 - d * 7))];
  k.lights(strings, ['#ffdb94'], 0.36); k.lights(k.string([-34, 12, -26], [34, 12, -26], 3, 46), ['#ffb35a', '#ff7a59'], 0.42);
  k.town({ wall: '#5a3350', window: '#ffb95a', from: -95, to: -34, z: -78, min: 5, max: 11, lit: 0.5 }); k.town({ wall: '#5a3350', window: '#ffb95a', from: 38, to: 95, z: -78, min: 5, max: 13, lit: 0.5 });
  return k.finish({ top: '#1a0d3a', mid: '#6b2f6e', low: '#ff9a5c', haze: '#8a4560', ground: '#33192f', wash: '#ff9a4d', wash2: '#ffd23f', stars: 0.7, light: 1.9, key: '#ffdcb8', drift: { a: '#d8ff6b', b: '#ffe98a', fall: -0.12, size: 0.16, glow: true }, confetti: ['#ff7a59', '#ffd23f', '#ffffff', '#d8382e'] });
}

/** Light that thins out toward the wide end. */
function faded(g: THREE.BufferGeometry): THREE.BufferGeometry { const uv = g.getAttribute('uv'), c = new Float32Array(uv.count * 3); for (let i = 0; i < uv.count; i++) c.fill(uv.getY(i) ** 2, i * 3, i * 3 + 3); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return g; }
/* ---------- 8. Paris: the tower, the red mill, searchlights ---------- */
function paris(k: Kit): City {
  const iron = k.lit('#c98a48', '#8a4a14', 0.9), lamp = k.glow('#ffd98a', 1.8), red = k.lit('#e0243a', '#8a0a1c', 0.9), dark = k.lit('#2a1a3a'), roof = k.lit('#47507a', '#1a1e40');
  // The tower: four legs that bend together, with crossed struts.
  const tx = -13, tz = -66, H = 36, half = (y: number) => 7.8 * Math.exp(-y / 11.5) + 0.55 * (1 - y / H), sparks: number[][] = [];
  const bar = (a: THREE.Vector3, b: THREE.Vector3, w: number) => { const g = new THREE.BoxGeometry(w, a.distanceTo(b), w); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize())); k.add(g, iron, (a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2); };
  const P = (sx: number, sz: number, y: number) => new THREE.Vector3(tx + sx * half(y), y - 3.5, tz + sz * half(y));
  const steps = 13;
  for (let i = 0; i < steps; i++) {
    const y0 = H * (i / steps) ** 1.15, y1 = H * ((i + 1) / steps) ** 1.15;
    for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { bar(P(sx, sz, y0), P(sx, sz, y1), 0.95 - i * 0.045); for (let j = 0; j < 3; j++) { const p = P(sx, sz, y0 + (y1 - y0) * (j / 3)); sparks.push([p.x, p.y, p.z + 0.5]); } }
    if (i > 1) { const w = 0.3; bar(P(-1, 1, y0), P(1, 1, y1), w); bar(P(1, 1, y0), P(-1, 1, y1), w); bar(P(1, 1, y0), P(1, -1, y1), w); bar(P(-1, 1, y0), P(-1, -1, y1), w); for (let j = 0; j < 4; j++) { const a = P(-1, 1, y0), b = P(1, 1, y1), u = k.rnd(); sparks.push([a.x + (b.x - a.x) * u, a.y + (b.y - a.y) * u, a.z + 0.4]); } }
  }
  for (const y of [7.6, 14.4, 32.6]) { const w = half(y) * 2 + 1.3; k.box(iron, tx, y - 3.5, tz, w, 0.9, w); k.box(lamp, tx, y - 3.3, tz + w / 2, w * 0.94, 0.28, 0.1); }
  k.add(arc(half(0) * 0.72, 0.3, Math.PI, 20), iron, tx, -2.6, tz + half(3)); k.cone(iron, tx, H - 3.5, tz, 0.5, 5, 6);
  k.lights(sparks, ['#fff2c8', '#ffd98a'], 0.5, 1);
  // Light from the top turns over the city.
  const sweep = new THREE.Mesh(faded(new THREE.ConeGeometry(4, 60, 20, 8, true)).translate(0, -30, 0).rotateZ(Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#fff0c0', vertexColors: true, transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
  k.loose(sweep, tx, H - 3, tz); k.moves.push((t) => { sweep.rotation.y = t * 0.45; });
  // The red mill.
  const mx = 18, mz = -52;
  k.add(new THREE.CylinderGeometry(3, 4.3, 13, 10), red, mx, 3.5, mz); k.cone(dark, mx, 10, mz, 3.6, 4, 10); for (const y of [1, 5]) k.box(lamp, mx, y, mz + 3.7 - y * 0.08, 1.2, 1.8, 0.3); k.box(red, mx, -3, mz + 3, 17, 4.6, 5); k.box(lamp, mx, 1.6, mz + 5.6, 17, 0.35, 0.1); k.box(lamp, mx, -0.8, mz + 5.6, 17, 0.2, 0.1); for (let i = 0; i < 5; i++) k.box(lamp, mx - 6.4 + i * 3.2, -3, mz + 5.6, 1.5, 1.9, 0.1);
  const sails = new THREE.Group(), rails: number[][] = [];
  for (let i = 0; i < 4; i++) { const g = new THREE.Group(), arm = new THREE.Mesh(new THREE.BoxGeometry(0.34, 9.4, 0.2), red); arm.position.y = 4.7; g.add(arm); for (let j = 0; j < 7; j++) { const slat = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.2, 0.12), red); slat.position.set(1.05, 2.4 + j * 1.05, 0); g.add(slat); } const rim = new THREE.Mesh(new THREE.BoxGeometry(0.16, 7, 0.12), red); rim.position.set(2.15, 5.5, 0); g.add(rim); g.rotation.z = (i * Math.PI) / 2; sails.add(g); for (let j = 0; j < 9; j++) { const a = (i * Math.PI) / 2, y = 1 + j; rails.push([-Math.sin(a) * y, Math.cos(a) * y, 0.25]); } }
  const bulbs = k.lights(rails, ['#ffe9b0'], 0.5); k.group.remove(bulbs); sails.add(bulbs); k.loose(sails, mx, 9.6, mz + 4.2); k.moves.push((_t, _b, pulse, dt) => { sails.rotation.z -= dt * (0.45 + pulse * 1.3); });
  k.town({ wall: '#6a4a72', window: '#ffc56b', from: -85, to: -20, z: -58, min: 6, max: 9.5, roof: '#3c4470', lit: 0.62 }); k.town({ wall: '#614670', window: '#ffc56b', from: 27, to: 85, z: -58, min: 6, max: 10, roof: '#3c4470', lit: 0.62 }); k.town({ wall: '#553c68', window: '#ffc56b', from: -4, to: 13, z: -74, min: 5, max: 7, roof: '#3c4470', lit: 0.6 });
  k.turn(roof, 4, 1, -84, [[4.4, 0], [4.4, 3], [4, 5], [2.9, 7], [1, 8.4], [0.7, 8.6], [0.7, 10.4], [0, 12.6]], 14);
  k.lights([...k.string([-32, 13, -22], [0, 10.5, -30], 2.5, 34), ...k.string([32, 13, -22], [0, 10.5, -30], 2.5, 34)], ['#ffe0a0', '#ff6b7f'], 0.42);
  return k.finish({ top: '#0b0730', mid: '#3a1a72', low: '#c43c7c', haze: '#54276e', ground: '#22103a', wash: '#ff2d55', wash2: '#ffd23f', stars: 0.8, light: 1.9, key: '#ffd7e6', drift: { a: '#ff6b8a', b: '#ffe08a', fall: 0.5, size: 0.14, glow: true }, confetti: ['#2d5bff', '#ffffff', '#ff2d55', '#ffd23f'] });
}

const BUILD: Record<string, (k: Kit) => City> = { edinburgh, kyoto, mexico, london, vienna, moscow, stlouis, paris };
export const buildCity = (id: string, rnd: Rnd, q: number): City => (BUILD[id] ?? edinburgh)(new Kit(rnd, q));
