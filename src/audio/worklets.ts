/** AudioWorklet processors, shipped as one inline module so they load from any path. */
export const LIMITER_LOOKAHEAD = 0.0015;

const SOURCE = `
const finite = (x) => (x > -1e6 && x < 1e6 ? x : 0);

/* Stereo-linked look-ahead limiter. Gain is a moving average of a moving minimum, so no sample can pass the ceiling. */
class Limiter extends AudioWorkletProcessor {
  static get parameterDescriptors() { return [{ name: 'ceiling', defaultValue: 0.95, minValue: 0.1, maxValue: 1, automationRate: 'k-rate' }]; }
  constructor() {
    super();
    const L = this.size = Math.round(sampleRate * ${LIMITER_LOOKAHEAD});
    this.delay = [new Float32Array(L), new Float32Array(L)];
    this.box = new Float64Array(L).fill(1);
    this.sum = L;
    this.at = 0;
    this.minV = new Float64Array(L + 1); this.minT = new Float64Array(L + 1);
    this.head = 0; this.count = 0; this.time = 0;
    this.env = 1;
    this.recover = 1 - Math.exp(-1 / (sampleRate * 0.09));
  }
  process(inputs, outputs, params) {
    const input = inputs[0], out = outputs[0], n = out[0].length, L = this.size, cap = L + 1, ceiling = params.ceiling[0] * 0.9999;
    const inL = input[0], inR = input[1] || inL, dl = this.delay[0], dr = this.delay[1];
    for (let i = 0; i < n; i++) {
      const l = inL ? finite(inL[i]) : 0, r = inR ? finite(inR[i]) : 0;
      const peak = Math.max(Math.abs(l), Math.abs(r)), want = peak > ceiling ? ceiling / peak : 1, t = this.time++;
      while (this.count && this.minV[(this.head + this.count - 1) % cap] >= want) this.count--;
      const tail = (this.head + this.count++) % cap;
      this.minV[tail] = want; this.minT[tail] = t;
      if (this.minT[this.head] <= t - L) { this.head = (this.head + 1) % cap; this.count--; }
      const floor = this.minV[this.head];
      this.env = floor < this.env ? floor : this.env + (floor - this.env) * this.recover;
      const at = this.at;
      this.sum += this.env - this.box[at];
      this.box[at] = this.env;
      dl[at] = l; dr[at] = r;
      const next = this.at = at + 1 === L ? 0 : at + 1;
      if (next === 0) { let s = 0; for (let k = 0; k < L; k++) s += this.box[k]; this.sum = s; }
      const g = this.sum / L;
      out[0][i] = dl[next] * g;
      if (out[1]) out[1][i] = dr[next] * g;
    }
    return true;
  }
}

/* Bit depth and sample-rate reduction. Amount 0 copies the input exactly. */
class Crush extends AudioWorkletProcessor {
  static get parameterDescriptors() { return [{ name: 'amount', defaultValue: 0, minValue: 0, maxValue: 1, automationRate: 'k-rate' }]; }
  constructor() { super(); this.held = [0, 0]; this.phase = [1, 1]; }
  process(inputs, outputs, params) {
    const input = inputs[0], out = outputs[0], a = params.amount[0];
    const levels = Math.pow(2, 14 - 11.5 * Math.sqrt(a)), step = 1 / (1 + a * a * 22);
    for (let c = 0; c < out.length; c++) {
      const src = input[c] || input[0], dst = out[c];
      if (!src) { dst.fill(0); continue; }
      if (a < 0.002) { dst.set(src); continue; }
      let held = this.held[c], phase = this.phase[c];
      for (let i = 0; i < dst.length; i++) {
        phase += step;
        if (phase >= 1) { phase -= 1; held = Math.round(src[i] * levels) / levels; }
        dst[i] = held;
      }
      this.held[c] = held; this.phase[c] = phase;
    }
    return true;
  }
}

/* Performance effects that need memory: stutter repeats the last slice, tape stop slows it to a halt. */
class Punch extends AudioWorkletProcessor {
  constructor() {
    super();
    this.size = Math.ceil(sampleRate * 4);
    this.ring = [new Float32Array(this.size), new Float32Array(this.size)];
    this.loop = [new Float32Array(sampleRate * 2), new Float32Array(sampleRate * 2)];
    this.write = 0; this.wet = 0; this.mode = 'off'; this.next = null; this.pos = 0; this.len = 1; this.xf = 1; this.age = 0;
    this.port.onmessage = (e) => { this.next = e.data; };
  }
  begin(m) {
    this.mode = m.mode; this.age = 0;
    if (m.mode === 'stutter') {
      const xf = this.xf = Math.round(sampleRate * 0.003);
      const len = this.len = Math.max(xf * 2, Math.min(Math.round(m.seconds * sampleRate), sampleRate * 2 - xf - 1));
      for (let c = 0; c < 2; c++) for (let i = 0; i < len + xf; i++) this.loop[c][i] = this.ring[c][(this.write - len - xf + i + this.size * 2) % this.size];
      this.pos = 0;
    } else { this.len = Math.max(1, m.seconds * sampleRate); this.pos = this.write; }
  }
  read(c) {
    if (this.mode === 'stutter') {
      const p = this.pos, b = this.loop[c], tail = p - (this.len - this.xf);
      const x = b[this.xf + p];
      if (tail <= 0) return x;
      const k = tail / this.xf;
      return x * (1 - k) + b[tail] * k;
    }
    const rate = 1 - this.age / this.len;
    if (rate <= 0) return 0;
    const at = Math.floor(this.pos), f = this.pos - at, r = this.ring[c];
    return (r[at % this.size] * (1 - f) + r[(at + 1) % this.size] * f) * Math.min(1, rate * 5);
  }
  process(inputs, outputs) {
    const input = inputs[0], out = outputs[0], n = out[0].length, fade = 1 / (sampleRate * 0.004);
    const inL = input[0], inR = input[1] || inL;
    for (let i = 0; i < n; i++) {
      const l = inL ? inL[i] : 0, r = inR ? inR[i] : 0;
      this.ring[0][this.write] = l; this.ring[1][this.write] = r;
      if (this.next) {
        this.wet = Math.max(0, this.wet - fade);
        if (this.wet === 0) { const m = this.next; this.next = null; if (m.mode === 'off') this.mode = 'off'; else this.begin(m); }
      } else if (this.mode !== 'off') this.wet = Math.min(1, this.wet + fade);
      if (this.wet === 0 && this.mode === 'off') { out[0][i] = l; if (out[1]) out[1][i] = r; }
      else {
        const w = this.wet;
        out[0][i] = l * (1 - w) + this.read(0) * w;
        if (out[1]) out[1][i] = r * (1 - w) + this.read(1) * w;
        if (this.mode === 'stutter') { if (++this.pos >= this.len) this.pos = 0; }
        else { this.pos += Math.max(0, 1 - this.age / this.len); this.age++; }
      }
      this.write = this.write + 1 === this.size ? 0 : this.write + 1;
    }
    return true;
  }
}

/* Hands raw samples to the page for lossless recording. */
class Tap extends AudioWorkletProcessor {
  constructor() {
    super();
    this.open = true; this.fill = 0; this.batch = this.fresh();
    this.port.onmessage = () => { this.flush(); this.open = false; this.port.postMessage(null); };
  }
  fresh() { return [new Float32Array(4096), new Float32Array(4096)]; }
  flush() {
    if (!this.fill) return;
    const part = this.batch.map((c) => c.slice(0, this.fill));
    this.port.postMessage(part, part.map((c) => c.buffer));
    this.fill = 0;
  }
  process(inputs) {
    if (!this.open) return false;
    const input = inputs[0], n = 128;
    for (let c = 0; c < 2; c++) {
      const src = input[c] || input[0];
      if (src) this.batch[c].set(src, this.fill); else this.batch[c].fill(0, this.fill, this.fill + n);
    }
    this.fill += n;
    if (this.fill === 4096) this.flush();
    return true;
  }
}
registerProcessor('sj-limiter', Limiter);
registerProcessor('sj-crush', Crush);
registerProcessor('sj-punch', Punch);
registerProcessor('sj-tap', Tap);
`;

let url = '';
const loaded = new WeakMap<BaseAudioContext, Promise<boolean>>();

/** Resolves false when worklets are unavailable (insecure origin, old browser); the graph then uses native nodes. */
export function loadWorklets(ctx: BaseAudioContext): Promise<boolean> {
  let p = loaded.get(ctx);
  if (!p) {
    p = (async () => {
      if (!ctx.audioWorklet || typeof AudioWorkletNode === 'undefined') return false;
      url ||= URL.createObjectURL(new Blob([SOURCE], { type: 'text/javascript' }));
      try { await ctx.audioWorklet.addModule(url); return true; } catch { return false; }
    })();
    loaded.set(ctx, p);
  }
  return p;
}

export const worklet = (ctx: BaseAudioContext, name: 'sj-limiter' | 'sj-crush' | 'sj-punch' | 'sj-tap', stereoOut = true): AudioWorkletNode =>
  new AudioWorkletNode(ctx, name, { numberOfInputs: 1, numberOfOutputs: stereoOut ? 1 : 0, ...(stereoOut ? { outputChannelCount: [2] } : {}) });
