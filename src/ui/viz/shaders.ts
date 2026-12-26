/** Fragment shaders for the six scenes. All share one header: palette, spectrum texture and recent hits. */
export const HITS = 10;
export const VERT = 'attribute vec2 p; void main(){ gl_Position = vec4(p, 0., 1.); }';

const HEAD = `
precision highp float;
uniform vec2 uRes; uniform float uT, uTravel, uBass, uMid, uHigh, uLevel, uBeat, uInt, uLight;
uniform vec3 uBg; uniform vec3 uC[5];
uniform vec4 uHit[${HITS}]; uniform vec3 uHitC[${HITS}]; // xy in screen-height units from the centre, z age in seconds, w strength
uniform sampler2D uSpec; // row 0 spectrum, row 1 waveform
float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }
float fbm(vec2 p){ float a = .5, s = 0.; for (int i = 0; i < 4; i++) { s += a * noise(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p + 7.1; a *= .5; } return s; }
vec3 pal(float x){ x = fract(x) * 5.; vec3 c = vec3(0.); for (int i = 0; i < 5; i++) { float d = abs(x - float(i)); d = min(d, 5. - d); c += uC[i] * max(0., 1. - d); } return c; }
float spec(float x){ return texture2D(uSpec, vec2(clamp(x, .004, .996), .25)).r; }
float wave(float x){ return texture2D(uSpec, vec2(clamp(x, .004, .996), .75)).r * 2. - 1.; }
/* Light that spills from every recent hit: a soft bloom and an expanding ring. */
vec3 hitLight(vec2 uv){
  vec3 c = vec3(0.);
  for (int i = 0; i < ${HITS}; i++) {
    float a = uHit[i].z; if (a > 2.) continue;
    float d = length(uv - uHit[i].xy), r = .08 + a * .9;
    float ring = exp(-pow((d - r) * (13. - 4. * a), 2.)) * exp(-a * 2.6) * .55;
    float bloom = exp(-d * d * 9.) * exp(-a * 4.2) * .85;
    c += uHitC[i] * (ring + bloom) * uHit[i].w;
  }
  return c;
}
/* Dark themes add light to the background. Light themes print ink on it instead, so colour stays rich. */
void finish(vec3 c, vec2 uv){
  c = max(c, 0.) * mix(.4, 1., uInt);
  float m = max(c.r, max(c.g, c.b));
  vec3 soft = c / (1. + max(0., m - .5));
  soft = max(vec3(0.), mix(vec3(dot(soft, vec3(.3, .59, .11))), soft, 1.28)); // overlapping lights stay colourful
  vec3 lit = uBg + soft * (1. - uBg * .6);
  vec3 ink = uBg * mix(vec3(1.), c / max(m, .001), clamp(m * .85, 0., .9));
  vec3 o = mix(lit, ink, uLight);
  o = mix(o, uBg, smoothstep(.55, 1.25, length(uv * vec2(.8, 1.))) * .55);
  gl_FragColor = vec4(o + (hash(gl_FragCoord.xy + fract(uT)) - .5) / 160., 1.);
}
#define UV vec2 uv = (gl_FragCoord.xy - .5 * uRes) / uRes.y;
`;

export const SCENES: Record<string, { scale: number; frag: string }> = {
  nebula: { scale: 0.5, frag: HEAD + `
void main(){ UV
  vec2 p = uv * 1.35; float t = uTravel * .05;
  vec2 q = vec2(fbm(p + t), fbm(p + vec2(5.2, 1.3) - t * .8));
  vec2 r = vec2(fbm(p + 2.6 * q + vec2(1.7, 9.2) + t * .6), fbm(p + 2.6 * q + vec2(8.3, 2.8) - t * .5));
  float f = fbm(p + 2.4 * r);
  float cloud = smoothstep(.22, .8, f + .16 * uBass);
  vec3 c = pal(q.x * .9 + r.y * .55 + t * .35) * cloud * cloud * 1.75;
  c += pal(r.x + .3) * pow(max(0., r.y), 3.) * (1.1 + .8 * uMid);
  c *= .8 + .5 * uLevel + .12 * uBeat;
  vec2 g = uv * 34.; vec2 id = floor(g); float h = hash(id);
  float star = smoothstep(.09, .0, length(fract(g) - .5 - (vec2(hash(id + 3.), hash(id + 9.)) - .5) * .6)) * step(.9, h);
  c += mix(vec3(1.), pal(h * 7.), .3) * star * (.35 + .65 * sin(uT * (1. + h * 2.) + h * 40.) * .5 + uHigh * .5) * (1. - uLight * .6);
  finish(c + hitLight(uv), uv);
}` },
  starfield: { scale: 1, frag: HEAD + `
void main(){ UV
  vec3 c = pal(.1 + uv.y * .25) * .12 * (1. - length(uv)) + pal(uTravel * .02) * exp(-dot(uv, uv) * 7.) * (.12 + .4 * uBass);
  float ang = atan(uv.y, uv.x), rad = length(uv);
  for (int i = 0; i < 6; i++) {
    float fi = float(i), z = fract(fi / 6. + uTravel * .055), fade = smoothstep(0., .25, z) * smoothstep(1., .82, z);
    vec2 p = uv * mix(16., .9, z) + fi * 17.3; vec2 id = floor(p); float h = hash(id + fi);
    vec2 o = (vec2(hash(id + 1.7), hash(id + 5.1)) - .5) * .7; vec2 d = fract(p) - .5 - o;
    vec2 dir = normalize(uv + .0001); float along = dot(d, dir), side = length(d - along * dir);
    float len = .03 + .22 * uBass * z + .05 * z;
    float s = smoothstep(.05, .0, side) * smoothstep(len + .03, .0, abs(along)) * step(.62, h);
    c += mix(vec3(1.), pal(h * 3.3), .65) * s * fade * (.7 + uHigh);
  }
  float ray = noise(vec2(ang * 9., uTravel * .3)); c += pal(ang / 6.283 + .5) * ray * ray * smoothstep(.0, .7, rad) * .16 * (.3 + uMid);
  finish(c + hitLight(uv), uv);
}` },
  ribbons: { scale: 0.85, frag: HEAD + `
void main(){ UV
  vec3 c = pal(.6) * .05; float w = uRes.x / uRes.y;
  for (int i = 0; i < 6; i++) {
    float fi = float(i), k = fi / 5., x = uv.x;
    float env = cos(x / w * 2.6), amp = (.09 + .2 * uLevel + .05 * k) * env;
    float y = amp * sin(x * (1.7 + k * 1.3) + uTravel * (.42 + k * .25) + fi * 1.1) + amp * .5 * sin(x * (4.1 - k) - uTravel * .33 + fi * 2.3);
    y += wave(x / w + .5) * .24 * env * (1. - k * .7) + (k - .5) * .34;
    float d = abs(uv.y - y), th = .004 + .008 * (.5 + .5 * sin(x * 2.2 + uTravel * .5 + fi));
    vec3 col = pal(k * .8 + x * .1 + uTravel * .012);
    c += col * (smoothstep(th + .004, th, d) * .85 + exp(-d * 17.) * .32 * (.7 + uBass) + exp(-max(0., y - uv.y) * 7.) * step(uv.y, y) * .085);
  }
  finish(c + hitLight(uv), uv);
}` },
  bars: { scale: 1, frag: HEAD + `
void main(){ UV
  float w = uRes.x / uRes.y, n = floor(clamp(w * 20., 12., 40.)), horizon = -.2;
  float u = uv.x / w, cell = (u + .5) * n, id = floor(cell), fx = fract(cell) - .5;
  float k = abs(id + .5 - n * .5) / (n * .5);
  float h = .035 + pow(spec(k * k * .62 + k * .1 + .012), 1.35) * .6 + .012 * sin(uT * 1.1 + id * .6);
  float y = uv.y - horizon, refl = step(y, 0.); y = abs(y) * mix(1., 1.7, refl);
  float seg = smoothstep(.44, .38, abs(fract(y * 34.) - .5)), body = smoothstep(.41, .37, abs(fx)) * step(y, h) * seg;
  float glow = exp(-abs(fx) * 2.2) * exp(-max(0., y - h) * 13.) * .2;
  vec3 col = pal(k * .7 + y * .35 + uTravel * .012);
  vec3 c = col * (body * (.55 + .55 * y / h) + glow) * mix(1., .3 * exp(-y * 3.), refl);
  c += pal(.2) * exp(-abs(uv.y - horizon) * 60.) * .35 + pal(.75) * exp(-dot(uv - vec2(0., horizon), uv - vec2(0., horizon)) * 4.) * (.08 + .22 * uBass);
  finish(c + hitLight(uv), uv);
}` },
  tunnel: { scale: 0.8, frag: HEAD + `
void main(){ UV
  uv += .05 * vec2(sin(uTravel * .21), cos(uTravel * .17));
  vec2 a = abs(uv); float r = max(a.x, a.y) * 1.02 + .0005; // square tube, tiled with pads
  float z = .55 / r, depth = z + uTravel * .55;
  float side = a.x > a.y ? uv.y / a.x : uv.x / a.y, wall = a.x > a.y ? step(0., uv.x) : 2. + step(0., uv.y);
  vec2 g = vec2((side * .5 + .5) * 4., depth * 1.6), id = floor(g), f = abs(fract(g) - .5);
  float h = hash(id + wall * 13.7), e = length(max(f - .27, 0.)) - .11, px = 3.2 * z / uRes.y * 4.;
  float edge = smoothstep(.055 + px, .0, abs(e)), fill = smoothstep(px, -px, e);
  float lit = pow(spec(h * .55 + .02), 1.6) * 1.5 + .12;
  vec3 col = pal(h * .6 + id.y * .045 + wall * .11);
  float fog = smoothstep(.0, .34, r) ;
  vec3 c = col * (edge * (.3 + lit) + fill * lit * .42) * fog + pal(uTravel * .02) * exp(-r * 9.) * (.45 + .7 * uBass);
  finish(c + hitLight(uv) * .8, uv);
}` },
  fireworks: { scale: 1, frag: HEAD + `
void main(){ UV
  vec3 c = pal(.55) * .1 * smoothstep(.6, -.6, uv.y) + pal(.8) * .05;
  vec2 g = uv * 26.; float s = hash(floor(g)); c += vec3(.5) * smoothstep(.07, 0., length(fract(g) - .5)) * step(.955, s) * (1. - uLight);
  for (int i = 0; i < ${HITS}; i++) {
    float a = uHit[i].z; if (a > 2.4) continue;
    float seed = hash(uHit[i].xy * 17. + float(i)), size = (.28 + .3 * uHit[i].w) * (.8 + .4 * seed);
    vec2 q = uv - uHit[i].xy; q.y += .12 * a * a; float ease = 1. - exp(-a * 2.7), life = exp(-a * 1.45) * smoothstep(2.4, 1.6, a);
    c += uHitC[i] * exp(-dot(q, q) * 20.) * exp(-a * 5.) * .7;
    float ang = atan(q.y, q.x) / 6.28318 + .5, rad = length(q);
    for (int k = 0; k < 3; k++) {
      float fk = float(k), n = 26. - fk * 7., sec = ang * n + fk * .5 + seed, id = floor(sec), rnd = hash(vec2(id, fk + seed));
      float R = size * ease * (1. - fk * .27) * (.86 + .28 * rnd), across = (fract(sec) - .5) / n * 6.28318 * rad, d = rad - R;
      float trail = smoothstep(-.16 * exp(-a * 1.2) - .012, .0, d) * smoothstep(.007, .0, d);
      float spark = exp(-(across * across + d * d) * 26000. / (1. + a)) + exp(-across * across * 60000.) * trail * .55;
      c += mix(uHitC[i], vec3(1.), exp(-a * 4.) * .7) * spark * life * (.75 + .5 * sin(a * 9. + rnd * 40.)) * 1.7;
    }
  }
  finish(c, uv);
}` },
};
