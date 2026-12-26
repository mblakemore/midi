/** Canvas 2D version of every scene, for browsers without WebGL. Simpler, same colours and the same reactions. */
export interface Hit { x: number; y: number; age: number; v: number; color: string; band?: boolean }
export interface Frame { t: number; travel: number; bass: number; mid: number; level: number; beat: number; intensity: number; bg: string; colors: string[]; light: boolean; hits: Hit[]; spectrum: Uint8Array; wave: Uint8Array }

const rand = (n: number) => { const x = Math.sin(n * 127.1) * 43758.5453; return x - Math.floor(x); };

export function draw2d(g: CanvasRenderingContext2D, scene: string, f: Frame): void {
  const { width: w, height: h } = g.canvas, cx = w / 2, cy = h / 2, col = (i: number) => f.colors[((i % f.colors.length) + f.colors.length) % f.colors.length];
  g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; g.fillStyle = f.bg; g.fillRect(0, 0, w, h);
  g.globalCompositeOperation = f.light ? 'multiply' : 'lighter';
  const blob = (x: number, y: number, r: number, c: string, a: number) => {
    const grad = g.createRadialGradient(x, y, 0, x, y, r); grad.addColorStop(0, c); grad.addColorStop(1, f.light ? '#ffffff00' : 'transparent');
    g.globalAlpha = Math.min(1, a * f.intensity); g.fillStyle = grad; g.fillRect(x - r, y - r, r * 2, r * 2);
  };
  if (scene === 'nebula') {
    for (let i = 0; i < 7; i++) blob(cx + Math.sin(f.travel * 0.07 + i * 2.1) * w * 0.38, cy + Math.cos(f.travel * 0.09 + i * 1.7) * h * 0.34, h * (0.36 + 0.12 * f.bass), col(i), 0.4 + 0.3 * f.level);
  } else if (scene === 'starfield') {
    for (let i = 0; i < 180; i++) {
      const z = (rand(i) + f.travel * 0.05) % 1, a = rand(i + 500) * Math.PI * 2, r = (0.06 / (1.02 - z)) * h * (0.4 + rand(i + 900)), len = 1 + 24 * f.bass * z;
      g.globalAlpha = z * f.intensity; g.strokeStyle = col(i); g.lineWidth = 1 + z * 2.5; g.beginPath();
      g.moveTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); g.lineTo(cx + Math.cos(a) * (r + len + 2), cy + Math.sin(a) * (r + len + 2)); g.stroke();
    }
  } else if (scene === 'ribbons') {
    g.lineWidth = Math.max(2, h * 0.006);
    for (let i = 0; i < 6; i++) {
      g.globalAlpha = 0.8 * f.intensity; g.strokeStyle = col(i); g.beginPath();
      for (let x = 0; x <= w; x += 8) {
        const u = x / w, env = Math.sin(u * Math.PI), y = cy + (i - 2.5) * h * 0.06 + env * h * ((0.08 + 0.2 * f.level) * Math.sin(u * (4 + i) + f.travel * (0.4 + i * 0.05) + i) + ((f.wave[Math.floor(u * (f.wave.length - 1))] - 128) / 128) * 0.2);
        if (x) g.lineTo(x, y); else g.moveTo(x, y);
      }
      g.stroke();
    }
  } else if (scene === 'bars') {
    const n = Math.max(12, Math.min(40, Math.floor(w / 34))), bw = w / n, base = h * 0.7;
    for (let i = 0; i < n; i++) {
      const k = Math.abs(i + 0.5 - n / 2) / (n / 2), v = (f.spectrum[Math.floor((k * k * 0.62 + k * 0.1) * (f.spectrum.length - 1))] / 255) ** 1.35;
      g.fillStyle = col(Math.floor(k * 5)); const top = h * (0.03 + 0.6 * v);
      for (let y = 0; y < top; y += h * 0.03) { g.globalAlpha = f.intensity * (0.5 + (0.5 * y) / top); g.fillRect(i * bw + bw * 0.12, base - y - h * 0.022, bw * 0.76, h * 0.022); }
    }
  } else if (scene === 'tunnel') {
    for (let i = 0; i < 14; i++) {
      const z = (i / 14 + f.travel * 0.04) % 1, r = h * 0.05 * Math.exp(z * 3.4);
      g.globalAlpha = z * f.intensity; g.strokeStyle = col(i); g.lineWidth = 1 + z * 9 * (0.5 + f.bass); g.beginPath(); g.roundRect(cx - r, cy - r, r * 2, r * 2, r * 0.2); g.stroke();
    }
  }
  for (const hit of f.hits) {
    const x = cx + hit.x * h, y = cy - hit.y * h, fade = Math.exp(-hit.age * 2);
    if (scene === 'fireworks') {
      const r = h * (0.25 + 0.3 * hit.v) * (1 - Math.exp(-hit.age * 2.7));
      blob(x, y, h * 0.12 + r, hit.color, fade * 0.7);
      g.fillStyle = g.strokeStyle = hit.color; g.lineWidth = Math.max(1, h * 0.003);
      for (let i = 0; i < 22; i++) { const a = (i / 22) * Math.PI * 2, q = r * (0.85 + 0.3 * rand(i)), sag = h * 0.12 * hit.age ** 2; g.globalAlpha = Math.min(1, fade) * 0.6 * f.intensity; g.beginPath(); g.moveTo(x + Math.cos(a) * q * 0.55, y + Math.sin(a) * q * 0.55 + sag); g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q + sag); g.stroke(); }
      for (let i = 0; i < 44; i++) { const a = (i / 22) * Math.PI * 2, q = r * (i < 22 ? 1 : 0.6) * (0.85 + 0.3 * rand(i)); g.globalAlpha = Math.min(1, fade * 1.5) * f.intensity; g.beginPath(); g.arc(x + Math.cos(a) * q, y + Math.sin(a) * q + h * 0.12 * hit.age ** 2, Math.max(1.2, h * 0.005), 0, 7); g.fill(); }
    } else {
      blob(x, y, h * 0.3, hit.color, fade * hit.v);
      g.globalAlpha = fade * 0.6 * f.intensity; g.strokeStyle = hit.color; g.lineWidth = h * 0.012; g.beginPath(); g.arc(x, y, h * (0.08 + hit.age * 0.9), 0, 7); g.stroke();
    }
  }
  g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
}
