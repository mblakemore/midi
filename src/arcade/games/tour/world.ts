/** Everything the eight cities share in 3D: sky, crowd, light show, stage effects and the camera. Draws only, knows no rules. */
import * as THREE from 'three';
import type { GameHost } from '../../types';
import { createStage3D, type Stage3D } from '../../kit/three';
import { buildCity, type City, type Mood } from './cities';

export const v3 = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);
const NOISE = 'float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);} float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}';
/** Shaders write linear light; this ends them the way the built-in materials end. */
const OUT = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n';

function skyDome(m: Mood): THREE.Mesh {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { top: { value: new THREE.Color(m.top) }, mid: { value: new THREE.Color(m.mid) }, low: { value: new THREE.Color(m.low) }, stars: { value: m.stars }, t: { value: 0 }, lift: { value: 0 }, aurora: { value: m.aurora ?? 0 } },
    vertexShader: 'varying vec3 p; void main(){p=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: NOISE + 'varying vec3 p;uniform vec3 top,mid,low;uniform float stars,t,lift,aurora;void main(){float h=p.y;vec3 c=mix(low,mid,smoothstep(-.02,.2,h));c=mix(c,top,smoothstep(.14,.62,h));c+=low*lift*.5*smoothstep(.35,.0,abs(h));vec2 g=vec2(atan(p.x,-p.z)*60.,h*70.);float s=step(.985,hash(floor(g)));float d=length(fract(g)-.5);c+=stars*s*smoothstep(.28,.0,d)*(.5+.5*sin(t*1.5+hash(floor(g)+3.)*40.))*smoothstep(.06,.3,h);if(aurora>0.){float a=atan(p.x,-p.z);float w=noise(vec2(a*3.+t*.05,t*.06))*.22+.2;float b=smoothstep(w-.02,w+.03,h)*smoothstep(w+.36,w+.03,h);float r=.45+.55*noise(vec2(a*26.+t*.25,t*.12));c+=aurora*b*r*mix(vec3(.05,.9,.45),vec3(.35,.15,.9),smoothstep(w,w+.3,h))*.62;}gl_FragColor=vec4(c,1.);' + OUT + '}',
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(300, 32, 20), mat);
  mesh.renderOrder = -10; mesh.frustumCulled = false;
  return mesh;
}

/** One person: a body, a head, two arms that can go up, and a phone light in some hands. part: 0 body, -1 and 1 arms, -2 and 2 phone. */
function personGeometry(low: boolean): THREE.BufferGeometry {
  const pos: number[] = [], nor: number[] = [], part: number[] = [], index: number[] = [];
  const add = (g: THREE.BufferGeometry, x: number, y: number, z: number, p: number) => {
    const at = pos.length / 3, P = g.getAttribute('position'), N = g.getAttribute('normal');
    for (let i = 0; i < P.count; i++) { pos.push(P.getX(i) + x, P.getY(i) + y, P.getZ(i) + z); nor.push(N.getX(i), N.getY(i), N.getZ(i)); part.push(p); }
    const I = g.getIndex(); if (I) for (let i = 0; i < I.count; i++) index.push(at + I.getX(i)); else for (let i = 0; i < P.count; i++) index.push(at + i);
    g.dispose();
  };
  // Without a graphics card every triangle counts.
  add(new THREE.CylinderGeometry(low ? 0.2 : 0.24, 0.3, low ? 1.34 : 1.2, low ? 5 : 7, 1, low), 0, low ? 0.67 : 0.6, 0, 0);
  if (!low) add(new THREE.SphereGeometry(0.24, 7, 5, 0, Math.PI * 2, 0, Math.PI / 2), 0, 1.18, 0, 0);
  add(low ? new THREE.SphereGeometry(0.21, 5, 4) : new THREE.SphereGeometry(0.2, 8, 6), 0, 1.62, 0, 0);
  for (const s of [-1, 1]) { add(new THREE.CylinderGeometry(0.06, 0.08, 0.72, low ? 3 : 5, 1, low), s * 0.3, 0.92, 0, s); if (!low) add(new THREE.SphereGeometry(0.09, 5, 4), s * 0.3, 0.52, 0, s); }
  add(low ? new THREE.TetrahedronGeometry(0.11) : new THREE.SphereGeometry(0.09, 5, 4), 0.3, 0.42, 0, 2);
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('part', new THREE.Float32BufferAttribute(part, 1)); g.setIndex(index);
  return g;
}

export class Crowd {
  readonly mesh: THREE.Mesh;
  readonly u = { beat: { value: 0 }, hype: { value: 0.4 }, wave: { value: -9 }, swing: { value: 0 }, wash: { value: new THREE.Color() }, wash2: { value: new THREE.Color() }, haze: { value: new THREE.Color() }, glow: { value: 0.4 }, dim: { value: 0 }, time: { value: 0 } };
  constructor(count: number, mood: Mood, rnd: () => number, low: boolean) {
    const g = personGeometry(low) as THREE.InstancedBufferGeometry, where = new Float32Array(count * 3), info = new Float32Array(count * 4);
    for (let i = 0; i < count; i++) {
      // Rows fan out from the stage; the people at the front are the ones you see best.
      const f = (i * 0.6180339887) % 1, z = -7.6 - 40 * f ** 1.5 - rnd() * 1.1, half = 8 + (-z) * 0.6;
      where.set([(rnd() * 2 - 1) * half, -2.9 + (-z - 8) * 0.055, z], i * 3);
      info.set([rnd(), 0.88 + rnd() * 0.3, rnd(), rnd()], i * 4);
    }
    g.setAttribute('where', new THREE.InstancedBufferAttribute(where, 3)); g.setAttribute('info', new THREE.InstancedBufferAttribute(info, 4));
    g.instanceCount = count;
    this.u.wash.value.set(mood.wash); this.u.wash2.value.set(mood.wash2); this.u.haze.value.set(mood.haze); this.u.swing.value = mood.sway ?? 0;
    const mat = new THREE.ShaderMaterial({
      uniforms: this.u,
      vertexShader: 'attribute float part;attribute vec3 where;attribute vec4 info;uniform float beat,hype,wave,swing,time;varying vec3 vn;varying vec3 vi;varying float vz,vh,vp;void main(){vec3 p=position;float a=abs(part);float w=exp(-pow((where.x-wave)*.22,2.));float up=clamp(smoothstep(info.x*.85,info.x*.85+.25,hype)+w,0.,1.);if(a>.5){float s=sign(part);vec2 q=vec2(p.x-s*.27,p.y-1.24);float ang=s*mix(.22,2.72+.22*sin(beat*3.1416+info.x*6.),up);float c=cos(ang),n=sin(ang);p.x=s*.27+c*q.x-n*q.y;p.y=1.24+n*q.x+c*q.y;if(a>1.5&&(info.w<.55||up<.4))p=vec3(0.,.8,0.);}float hop=abs(sin(3.1416*(beat*.5*2.+info.x*.12)))*(.03+.34*hype)*(1.-swing*.7)+w*.55;p.y*=info.y;p.x+=p.y*.12*sin(3.1416*beat*mix(1.,.6667,swing)+info.x*1.4)*(.3+swing+hype*.5);p.y+=hop;p+=where;vn=normal;vi=vec3(info.z,info.x,w);vh=position.y;vp=a;vec4 m=modelViewMatrix*vec4(p,1.);vz=-m.z;gl_Position=projectionMatrix*m;}',
      fragmentShader: 'uniform vec3 wash,wash2,haze;uniform float hype,glow,dim;varying vec3 vn;varying vec3 vi;varying float vz,vh,vp;void main(){vec3 n=normalize(vn);vec3 base=mix(vec3(.05,.045,.09),mix(wash2,wash,vi.x)*.32,step(.45,vi.x)*.8);float front=max(0.,n.z)*.75+max(0.,n.y)*.8;float back=max(0.,-n.z*.4+n.y*.6);float rimv=pow(1.-abs(n.z),2.);vec3 c=base*(.3+.75*front)+mix(wash,wash2,vi.y)*(back*.18+rimv*.5+front*.07)*(.3+glow*1.1);if(vh>1.4&&vp<.5)c+=vec3(.32,.2,.14)*(.25+.5*front)*(.5+glow*.5);c*=1.-.45*dim;if(vp>1.5)c=vec3(1.7,1.6,1.3)*(1.-.5*dim);c=mix(c,haze,smoothstep(16.,66.,vz)*.86);gl_FragColor=vec4(c,1.);' + OUT + '}',
    });
    this.mesh = new THREE.Mesh(g, mat); this.mesh.frustumCulled = false;
  }
}

/** Points that fly on the graphics card: confetti, fireworks, sparks. */
class Burst {
  readonly points: THREE.Points;
  private u = { t: { value: 99 }, at: { value: v3(0, 0, 0) }, size: { value: 60 }, fall: { value: 5 }, drag: { value: 1.2 }, life: { value: 2.5 }, flutter: { value: 0 }, px: { value: 1 } };
  private col: THREE.BufferAttribute; private vel: THREE.BufferAttribute;
  constructor(private count: number, private rnd: () => number) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3));
    this.vel = new THREE.BufferAttribute(new Float32Array(count * 3), 3); this.col = new THREE.BufferAttribute(new Float32Array(count * 3), 3);
    g.setAttribute('vel', this.vel); g.setAttribute('col', this.col);
    this.points = new THREE.Points(g, new THREE.ShaderMaterial({
      uniforms: this.u, transparent: true, depthWrite: false,
      vertexShader: 'attribute vec3 vel;attribute vec3 col;uniform float t,size,fall,drag,life,flutter,px;uniform vec3 at;varying vec3 vc;varying float va;void main(){float k=(1.-exp(-drag*t))/drag;vec3 p=at+vel*k;p.y-=fall*(t-k)/drag*1.4;p.x+=flutter*sin(t*4.+vel.y*9.);vc=col*(flutter>0.?.55+.45*abs(sin(t*7.+vel.x*5.)):1.);va=smoothstep(life,life*.55,t);vec4 m=modelViewMatrix*vec4(p,1.);gl_PointSize=size*px*va/max(1.,-m.z);gl_Position=projectionMatrix*m;}',
      fragmentShader: 'uniform float flutter;varying vec3 vc;varying float va;void main(){vec2 q=gl_PointCoord-.5;float a=flutter>0.?step(abs(q.y),.3):smoothstep(.5,.0,length(q));if(a*va<.02)discard;gl_FragColor=vec4(vc,a*va);' + OUT + '}',
    }));
    this.points.frustumCulled = false; this.points.visible = false;
  }
  fire(at: THREE.Vector3, colors: string[], o: { kind: 'confetti' | 'shell'; speed: number; dir?: THREE.Vector3 }, px: number): void {
    const c = new THREE.Color(), confetti = o.kind === 'confetti', { rnd } = this;
    for (let i = 0; i < this.count; i++) {
      const a = rnd() * Math.PI * 2, u = rnd() * 2 - 1, r = Math.sqrt(1 - u * u), s = o.speed * (confetti ? 0.4 + rnd() * 0.7 : 0.82 + rnd() * 0.18), d = o.dir;
      if (d) this.vel.setXYZ(i, (d.x + Math.cos(a) * r * 0.5) * s, (d.y + u * 0.4) * s, (d.z + Math.sin(a) * r * 0.5) * s); else this.vel.setXYZ(i, Math.cos(a) * r * s, u * s, Math.sin(a) * r * s);
      c.set(colors[Math.floor(rnd() * colors.length)]); const l = confetti ? 1.1 : 2.2; this.col.setXYZ(i, c.r * l, c.g * l, c.b * l);
    }
    this.vel.needsUpdate = this.col.needsUpdate = true;
    this.u.at.value.copy(at); this.u.t.value = 0; this.u.px.value = px; this.u.size.value = confetti ? 0.2 : 0.62; this.u.fall.value = confetti ? 2.2 : 3.4; this.u.drag.value = confetti ? 1.5 : 1.9; this.u.life.value = confetti ? 5 : 2.1; this.u.flutter.value = confetti ? 0.35 : 0;
    this.points.visible = true;
    (this.points.material as THREE.ShaderMaterial).blending = confetti ? THREE.NormalBlending : THREE.AdditiveBlending;
  }
  update(dt: number): void { if (!this.points.visible) return; this.u.t.value += dt; if (this.u.t.value > this.u.life.value) this.points.visible = false; }
}

/** Slow drifting points over the whole place: snow, petals, dust, sparks. */
function drift(m: Mood, count: number, rnd: () => number): THREE.Points {
  const g = new THREE.BufferGeometry(), p = new Float32Array(count * 3), s = new Float32Array(count);
  for (let i = 0; i < count; i++) { p.set([(rnd() - 0.5) * 60, rnd() * 24, -rnd() * 50 + 6], i * 3); s[i] = rnd(); }
  g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('seed', new THREE.BufferAttribute(s, 1));
  const d = m.drift, points = new THREE.Points(g, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: d.glow ? THREE.AdditiveBlending : THREE.NormalBlending,
    uniforms: { t: { value: 0 }, fall: { value: d.fall }, size: { value: d.size }, px: { value: 800 }, a: { value: new THREE.Color(d.a) }, b: { value: new THREE.Color(d.b) }, power: { value: d.glow ? 1.5 : 0.95 } },
    vertexShader: 'attribute float seed;uniform float t,fall,size,px;varying float vs,va;void main(){vec3 p=position;p.y=mod(p.y-t*fall*(.6+seed*.8),24.)-3.;p.x+=sin(t*(.4+seed)+seed*40.)*1.4;p.z+=cos(t*(.3+seed*.5)+seed*20.);vs=seed;vec4 m=modelViewMatrix*vec4(p,1.);va=smoothstep(2.,8.,-m.z)*smoothstep(-3.,-1.,p.y);gl_PointSize=clamp(size*(.6+seed)*px/max(1.,-m.z),0.,26.);gl_Position=projectionMatrix*m;}',
    fragmentShader: 'uniform vec3 a,b;uniform float power;varying float vs,va;void main(){float d=length((gl_PointCoord-.5)*vec2(1.,1.+vs*.7));float k=smoothstep(.5,.12,d);if(k<.03)discard;gl_FragColor=vec4(mix(a,b,vs)*power,k*va*.85);' + OUT + '}',
  }));
  points.frustumCulled = false;
  return points;
}

const BEAM_V = 'varying vec2 vu;varying float vf;void main(){vu=uv;vec3 n=normalize(normalMatrix*normal);vec4 m=modelViewMatrix*vec4(position,1.);vf=abs(dot(n,normalize(-m.xyz)));gl_Position=projectionMatrix*m;}';
class Beam {
  readonly pivot = new THREE.Group();
  readonly color = { value: new THREE.Color() }; readonly power = { value: 0.3 };
  constructor(geometry: THREE.BufferGeometry, readonly seed: number) {
    const mat = new THREE.ShaderMaterial({ uniforms: { color: this.color, power: this.power }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, vertexShader: BEAM_V, fragmentShader: 'uniform vec3 color;uniform float power;varying vec2 vu;varying float vf;void main(){float l=pow(vu.y,1.7);gl_FragColor=vec4(color*l*pow(vf,1.6)*power,1.);' + OUT + '}' });
    const m = new THREE.Mesh(geometry, mat); m.frustumCulled = false; this.pivot.add(m);
  }
}

export interface Shot { pos: THREE.Vector3; look: THREE.Vector3 }
export const PLAY_SHOT: Shot = { pos: v3(0, 5.5, 9.6), look: v3(0, 3.05, -3) };

export class World {
  readonly s: Stage3D; readonly crowd: Crowd; readonly mood: Mood;
  /** Set by the game every frame. */
  hype = 0.4; energy = 0.3; fever = 0; dim = 0;
  private city: City; private sky: THREE.Mesh; private bursts: Burst[] = []; private nextBurst = 0; private air: THREE.Points;
  private beams: Beam[] = []; private lasers = new THREE.Group(); private laserT = 9; private laserMat: THREE.MeshBasicMaterial;
  private flames: { mesh: THREE.Mesh; mat: THREE.ShaderMaterial; t: number; big: number }[] = []; private flameLight: THREE.PointLight;
  private wash: THREE.PointLight[] = []; private waveT = 9; private time = 0; private shot: Shot = { pos: PLAY_SHOT.pos.clone(), look: PLAY_SHOT.look.clone() }; private goal: Shot = PLAY_SHOT; private pace = 1.6; private kick = 0; private queue: { at: number; fn: () => void }[] = [];
  private bulbs: THREE.Mesh; private pools = { value: 0.4 };
  private dist = 13;
  constructor(private host: GameHost, id: string, colors: [string, string]) {
    const rnd = host.rng;
    this.s = createStage3D(host, { fov: 48, near: 0.3, far: 700, bloom: 0.62 });
    this.s.bloom(0.42, 0.5, 0.82);
    const { scene, software } = this.s, q = software ? 0 : host.quality;
    this.city = buildCity(id, rnd, q); this.mood = this.city.mood;
    const m = this.mood;
    scene.fog = new THREE.Fog(m.haze, 30, m.far ?? 170);
    this.sky = skyDome(m); scene.add(this.sky, this.city.group);
    scene.add(new THREE.HemisphereLight(m.mid, m.ground, (m.light ?? 1.6) * (software ? 1.35 : 1)));
    const key = new THREE.DirectionalLight(m.key ?? '#ffffff', 1.5); key.position.set(-14, 24, 18); scene.add(key);
    this.crowd = new Crowd(software ? 170 : [280, 620, 1000][q], m, rnd, software); scene.add(this.crowd.mesh);
    this.air = drift(m, [90, 240, 420][q], rnd); scene.add(this.air);
    for (let i = 0; i < (q ? 6 : 4); i++) { const b = new Burst(q ? 260 : 110, rnd); this.bursts.push(b); scene.add(b.points); }

    // The ground the crowd stands on, and the lip of the stage.
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(260, 200), new THREE.MeshLambertMaterial({ color: m.ground })); floor.rotation.x = -Math.PI / 2; floor.position.set(0, -2.95, -80); scene.add(floor);
    const deck = new THREE.Mesh(new THREE.BoxGeometry(26, 0.5, 12), new THREE.MeshLambertMaterial({ color: '#2a2342' })); deck.position.set(0, -0.62, 1); scene.add(deck);
    const edge = new THREE.Mesh(new THREE.BoxGeometry(26, 0.1, 0.12), new THREE.MeshBasicMaterial({ color: new THREE.Color(colors[0]).multiplyScalar(1.4) })); edge.position.set(0, -0.36, -5); scene.add(edge);
    // Planks, pools of light and two wedges, so the stage is a place and not a void.
    const seam = new THREE.MeshBasicMaterial({ color: new THREE.Color(colors[1]).multiplyScalar(0.22) }); for (let i = 0; i < 9; i++) { const l = new THREE.Mesh(new THREE.BoxGeometry(26, 0.015, 0.03), seam); l.position.set(0, -0.36, -4.4 + i * 0.85); scene.add(l); }
    [colors[0], colors[1], colors[0]].forEach((c, i) => { const pool = new THREE.Mesh(new THREE.CircleGeometry(3.6, 32), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { c: { value: new THREE.Color(c) }, k: this.pools }, vertexShader: 'varying vec2 q;void main(){q=uv-.5;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec2 q;uniform vec3 c;uniform float k;void main(){float d=length(q)*2.;gl_FragColor=vec4(c*pow(max(0.,1.-d),1.6)*k,1.);' + OUT + '}' })); pool.rotation.x = -Math.PI / 2; pool.scale.set(1.5, 0.75, 1); pool.position.set((i - 1) * 6.4, -0.35, -2); scene.add(pool); });
    const wedge = new THREE.CylinderGeometry(0.85, 0.85, 1.9, 3); wedge.rotateZ(Math.PI / 2); for (const x of [-5.4, 5.4]) { const w = new THREE.Mesh(wedge, new THREE.MeshLambertMaterial({ color: '#463c6b', emissive: colors[0], emissiveIntensity: 0.07 })); w.position.set(x, 0, -3.9); scene.add(w); }
    // Speakers frame the view.
    const dark = new THREE.MeshLambertMaterial({ color: '#332b55' }), cone = new THREE.MeshLambertMaterial({ color: '#1a1630', emissive: colors[1], emissiveIntensity: 0.2 });
    for (const x of [-11.6, 11.6]) for (let k = 0; k < 3; k++) {
      const box = new THREE.Mesh(new THREE.BoxGeometry(2.3, 2, 1.8), dark); box.position.set(x, 0.65 + k * 2.05, -4); box.rotation.y = -Math.sign(x) * 0.25;
      const c = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.5, 0.2, 18), cone); c.rotation.x = Math.PI / 2; c.position.z = 0.92; box.add(c); scene.add(box);
    }
    const bulb = new THREE.SphereGeometry(0.13, 6, 5), spots: THREE.Matrix4[] = [];
    for (let i = 0; i < 26; i++) spots.push(new THREE.Matrix4().makeTranslation(-12.5 + i, -0.22, -5));
    const bulbs = new THREE.InstancedMesh(bulb, new THREE.MeshBasicMaterial({ color: '#ffffff' }), spots.length); spots.forEach((x, i) => { bulbs.setMatrixAt(i, x); bulbs.setColorAt(i, new THREE.Color(i % 2 ? colors[0] : colors[1])); }); scene.add(bulbs); this.bulbs = bulbs;

    // Moving heads high over the crowd.
    const beam = new THREE.CylinderGeometry(0.12, 2.6, 34, 30, 1, true); beam.translate(0, -17, 0);
    for (let i = 0; i < [4, 8, 10][q]; i++) { const b = new Beam(beam, i); b.pivot.position.set((i / ([4, 8, 10][q] - 1) - 0.5) * 34, m.indoor ? 15 : 17, -16 - (i % 2) * 7); b.color.value.set(i % 2 ? m.wash : m.wash2); this.beams.push(b); scene.add(b.pivot); }
    // Lasers: thin lines that fan out from behind the stage lip.
    this.laserMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(m.wash).multiplyScalar(1.3), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
    const ray = new THREE.BoxGeometry(0.05, 0.05, 90); ray.translate(0, 0, -45);
    for (let i = 0; i < 14; i++) { const r = new THREE.Mesh(ray, this.laserMat); r.position.set(i % 2 ? 7.4 : -7.4, 0.3, -5); r.frustumCulled = false; this.lasers.add(r); }
    this.lasers.visible = false; scene.add(this.lasers);
    // Flame jets.
    const jet = new THREE.PlaneGeometry(2.6, 7); jet.translate(0, 3.5, 0);
    for (const x of [-8.6, -6.6, 6.6, 8.6]) {
      const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { t: { value: 0 }, on: { value: 0 } }, vertexShader: 'varying vec2 vu;uniform float on;void main(){vu=uv;vec3 p=position;p.y*=.35+.65*on;gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}', fragmentShader: NOISE + 'varying vec2 vu;uniform float t,on;void main(){float h=vu.y;float n=noise(vec2(vu.x*5.,h*5.-t*9.))*.65+noise(vec2(vu.x*11.,h*10.-t*14.))*.35;float w=(.1+.3*sin(min(1.,h*1.25)*2.6))*(1.-h*.55);float x=abs(vu.x-.5+(n-.5)*.34*h);float body=smoothstep(w,w*.25,x)*smoothstep(1.,.35,h+n*.45);float core=smoothstep(w*.5,0.,x)*smoothstep(.55,.0,h);vec3 c=mix(vec3(.95,.16,.03),vec3(1.1,.62,.14),clamp(body*1.3-h*.7,0.,1.))+core*vec3(.5,.45,.25);gl_FragColor=vec4(c*body*smoothstep(0.,.25,on),1.);' + OUT + '}' });
      const mesh = new THREE.Mesh(jet, mat); mesh.position.set(x, -0.35, -4.6); mesh.visible = false; mesh.frustumCulled = false; scene.add(mesh); this.flames.push({ mesh, mat, t: 9, big: 1 });
    }
    this.flameLight = new THREE.PointLight('#ff8a3a', 0, 34, 1.4); this.flameLight.position.set(0, 4, -6); if (!software) scene.add(this.flameLight);
    this.wash = [new THREE.PointLight(m.wash, 60, 60, 1.6), new THREE.PointLight(m.wash2, 60, 60, 1.6)]; this.wash[0].position.set(-13, 9, -14); this.wash[1].position.set(13, 9, -14); if (!software) scene.add(...this.wash);
    this.resize();
  }

  /** Fits the note wall into the part of the screen that is free. */
  resize(): void {
    const { w, h } = this.host.size, f = this.host.safe, cam = this.s.camera;
    this.s.resize();
    const unit = Math.min(f.w / 7.6, f.h / 7.5);
    this.dist = PLAY_SHOT.pos.distanceTo(v3(0, 2.8, 0));
    cam.aspect = w / h; cam.fov = Math.min(100, (2 * Math.atan(h / unit / 2 / this.dist) * 180) / Math.PI);
    cam.setViewOffset(w, h, w / 2 - (f.x + f.w / 2), h / 2 - (f.y + f.h / 2), w, h);
    cam.updateProjectionMatrix();
    (this.air.material as THREE.ShaderMaterial).uniforms.px.value = this.px;
  }
  private get px(): number { const c = this.s.renderer.domElement; return c.height / (2 * Math.tan((this.s.camera.fov * Math.PI) / 360)); }
  view(shot: Shot, pace = 1.6, cut = false): void { this.goal = shot; this.pace = pace; if (cut) { this.shot.pos.copy(shot.pos); this.shot.look.copy(shot.look); } }
  bump(v: number): void { if (!this.host.calm) this.kick = Math.min(1, this.kick + v); }
  private later(seconds: number, fn: () => void): void { this.queue.push({ at: this.time + seconds, fn }); }

  flame(big = 1): void { for (const f of this.flames) { f.t = 0; f.big = big; f.mesh.visible = true; } }
  laser(): void { this.laserT = 0; this.lasers.visible = true; }
  wave(): void { this.waveT = 0; }
  confetti(): void { for (const x of [-8, 8]) this.fire(v3(x, 0.5, -5), this.mood.confetti, { kind: 'confetti', speed: 15, dir: v3(-Math.sign(x) * 0.42, 1, -0.35) }); }
  firework(x: number, y: number): void { this.fire(v3(x, y, -44), [this.mood.confetti[Math.floor(this.host.rng() * this.mood.confetti.length)], '#ffffff'], { kind: 'shell', speed: 13 }); }
  fireworks(n: number, every = 0.35): void { const { rng } = this.host, top = this.mood.indoor ? 8 : 13; for (let i = 0; i < n; i++) this.later(i * every, () => this.firework(rng.range(-19, 19), top + rng.range(0, 7))); }
  private fire(at: THREE.Vector3, colors: string[], o: Parameters<Burst['fire']>[2]): void { this.bursts[this.nextBurst++ % this.bursts.length].fire(at, colors, o, this.px); }

  frame(dt: number, beat: number): void {
    this.time += dt;
    this.queue = this.queue.filter((q) => { if (q.at > this.time) return true; q.fn(); return false; });
    const { calm } = this.host, t = this.time, pulse = Math.exp(-3.2 * (((beat % 1) + 1) % 1)), e = this.energy, u = this.crowd.u;
    u.beat.value = beat; u.hype.value += (this.hype - u.hype.value) * (1 - Math.exp(-dt * 3)); u.time.value = t; u.dim.value += (this.dim - u.dim.value) * Math.min(1, dt * 3); u.glow.value = 0.25 + e * 0.6 + pulse * 0.35 * e;
    this.waveT += dt; u.wave.value = this.waveT < 2 ? -34 + this.waveT * 36 : -99;
    const sky = (this.sky.material as THREE.ShaderMaterial).uniforms; sky.t.value = t; sky.lift.value = pulse * e * 0.5 + this.fever * 0.5;
    (this.air.material as THREE.ShaderMaterial).uniforms.t.value = t;
    this.beams.forEach((b, i) => {
      const slow = Math.floor(beat / 8) % 3, k = beat * 0.3927;
      const pan = slow === 0 ? Math.sin(k + i * 0.7) * 0.75 : slow === 1 ? Math.sin(k * 2) * 0.5 * (i % 2 ? 1 : -1) : Math.sin(k + (i % 2) * Math.PI) * 0.9;
      b.pivot.rotation.z += (pan - b.pivot.rotation.z) * Math.min(1, dt * 5); b.pivot.rotation.x = -0.34 + Math.sin(k * 0.5 + i) * 0.26;
      b.power.value = (0.1 + 0.42 * e + 0.2 * pulse * e) * (1 + this.fever * 0.8);
    });
    this.pools.value = 0.22 + 0.5 * e + 0.25 * pulse * e;
    this.wash[0].intensity = this.wash[1].intensity = 50 + 260 * e + 160 * pulse * e;
    this.laserT += dt;
    if (this.lasers.visible) {
      const on = this.laserT < 2 ? Math.min(1, this.laserT * 8) * Math.min(1, (2 - this.laserT) * 3) : 0; this.laserMat.opacity = on * 0.9; if (this.laserT > 2) this.lasers.visible = false;
      this.lasers.children.forEach((r, i) => { const side = i % 2 ? 1 : -1, k = Math.floor(i / 2) - 3; r.rotation.set(0.32 + 0.16 * Math.sin(this.laserT * 2.4 + k * 0.5), side * 0.12 + k * 0.17 * Math.cos(calm ? 0.4 : this.laserT * 1.7), 0); });
    }
    let fire = 0;
    for (const f of this.flames) { if (!f.mesh.visible) continue; f.t += dt; const on = f.t < 0.9 ? Math.min(1, f.t * 9) * Math.min(1, (0.9 - f.t) * 3.4) : 0; f.mat.uniforms.t.value = t; f.mat.uniforms.on.value = on * f.big; fire = Math.max(fire, on); if (f.t > 0.9) f.mesh.visible = false; }
    this.flameLight.intensity = fire * 420;
    for (const b of this.bursts) b.update(dt);
    this.city.update(t, beat, pulse * e, dt);
    // Camera.
    const k = 1 - Math.exp(-dt * this.pace); this.shot.pos.lerp(this.goal.pos, k); this.shot.look.lerp(this.goal.look, k);
    this.kick = Math.max(0, this.kick - dt * 2.4);
    const cam = this.s.camera, sway = calm ? 0 : 1;
    cam.position.set(this.shot.pos.x + Math.sin(t * 0.31) * 0.16 * sway, this.shot.pos.y + Math.sin(t * 0.43) * 0.08 * sway, this.shot.pos.z - this.kick * this.kick * 0.55 * sway);
    cam.lookAt(this.shot.look);
  }
  render(): void { this.s.render(); }
  /** World point to css pixels. */
  project(p: THREE.Vector3): { x: number; y: number } { const q = p.clone().project(this.s.camera); return { x: ((q.x + 1) / 2) * this.host.size.w, y: ((1 - q.y) / 2) * this.host.size.h }; }
  quality(q: number): void { (this.crowd.mesh.geometry as THREE.InstancedBufferGeometry).instanceCount = Math.min((this.crowd.mesh.geometry.getAttribute('where') as THREE.BufferAttribute).count, [280, 620, 1000][q]); this.beams.forEach((b, i) => { b.pivot.visible = q > 0 || i % 2 === 0; }); this.resize(); }
  dispose(): void { this.queue = []; this.city.dispose(); this.s.dispose(); (this.bulbs as THREE.InstancedMesh).dispose(); }
}
