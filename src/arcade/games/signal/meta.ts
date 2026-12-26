import type { GameMeta } from '../../types';

export const meta: GameMeta = {
  id: 'signal', title: 'Signal Lost', tagline: 'Something is out there, between stations.', kind: 'puzzle', emoji: '📻', color: '#7bd88f', color2: '#f2a65a', minutes: 5,
  story: 'Winter 1986, a listening station at the end of the road. The last operator left a notebook, a warm lamp and an open question. Tune through the static, work out what you hear, and decide what to answer.',
  skills: ['Tuning by ear', 'Pitch matching', 'Rhythm patterns'],
  controls: [
    { what: 'K1', does: 'Tuning knob: across the whole band' },
    { what: 'K2', does: 'Fine tuning. The whistle sinks as you get close' },
    { what: 'F1', does: 'Filter: cuts away hiss' },
    { what: 'F2', does: 'Gain: how loud the signal comes in' },
    { what: 'Pads', does: 'Notes, digits, letters: whatever the signal needs' },
    { what: 'A', does: 'A gentle hint' },
    { what: 'B', does: 'Hear it again' },
  ],
  levels: [
    { id: 'shift', name: 'Night Shift', blurb: 'First night. Three voices in the static, and one is counting.', emoji: '🌙' },
    { id: 'box', name: 'The Music Box', blurb: 'Someone is playing a lullaby, in pieces.', emoji: '🎼' },
    { id: 'key', name: 'Dots and Dashes', blurb: 'A slow hand on a morse key. It knows this room.', emoji: '✉️' },
    { id: 'lark', name: 'Lark Two', blurb: 'A pilot is lost in the snow. Bring the plane home by sound.', emoji: '✈️' },
    { id: 'last', name: 'Something Else', blurb: 'One wrong note is not a mistake. Two ways to end the night.', emoji: '✨' },
  ],
  achievements: [
    { id: 'zero-beat', name: 'Zero Beat', how: 'Hold a signal perfectly still', emoji: '🎯' },
    { id: 'by-ear', name: 'By Ear', how: 'Finish a chapter without hints or mistakes', emoji: '👂' },
    { id: 'good-fist', name: 'A Good Fist', how: 'Key the whole reply in morse without a slip', emoji: '✊' },
    { id: 'on-the-beam', name: 'On the Beam', how: 'Bring Lark Two home with a steady tone', emoji: '✈️' },
    { id: 'answer', name: 'The Answer', how: 'Find the ending where you reply', emoji: '🌌' },
    { id: 'silence', name: 'The Silence', how: 'Find the ending where you only listen', emoji: '🕯️' },
  ],
  poster(g, w, h, t) {
    g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
    g.fillStyle = '#1a100d'; g.fillRect(0, 0, w, h);
    // Window and snow.
    const night = g.createLinearGradient(0, 0, 0, h * 0.55); night.addColorStop(0, '#0b1a3a'); night.addColorStop(1, '#27497a');
    g.fillStyle = night; g.fillRect(w * 0.08, h * 0.07, w * 0.5, h * 0.42);
    g.fillStyle = '#e6f1ff';
    for (let i = 0; i < 34; i++) { const k = (i * 0.618) % 1, x = w * (0.09 + ((k + t * 0.012 * (1 + (i % 3))) % 1) * 0.48), y = h * (0.08 + ((i * 0.377 + t * (0.05 + (i % 4) * 0.018)) % 1) * 0.4); g.globalAlpha = 0.35 + (i % 3) * 0.25; g.fillRect(x, y, w * 0.007, w * 0.007); }
    g.globalAlpha = 1; g.strokeStyle = '#4b2e20'; g.lineWidth = w * 0.022; g.strokeRect(w * 0.08, h * 0.07, w * 0.5, h * 0.42); g.lineWidth = w * 0.012; g.beginPath(); g.moveTo(w * 0.33, h * 0.07); g.lineTo(w * 0.33, h * 0.49); g.stroke();
    // Lamp light.
    const flicker = 0.92 + Math.sin(t * 7) * 0.02 + Math.sin(t * 2.3) * 0.04, lamp = g.createRadialGradient(w * 0.8, h * 0.24, 0, w * 0.8, h * 0.3, w * 0.62);
    lamp.addColorStop(0, 'rgb(255 196 110 / ' + 0.75 * flicker + ')'); lamp.addColorStop(0.35, 'rgb(230 130 60 / 0.3)'); lamp.addColorStop(1, 'rgb(120 50 20 / 0)');
    g.fillStyle = lamp; g.fillRect(0, 0, w, h);
    g.fillStyle = '#35513f'; g.beginPath(); g.moveTo(w * 0.72, h * 0.08); g.lineTo(w * 0.86, h * 0.08); g.lineTo(w * 0.93, h * 0.26); g.lineTo(w * 0.65, h * 0.26); g.fill();
    g.fillStyle = '#fff0c4'; g.fillRect(w * 0.67, h * 0.255, w * 0.24, h * 0.02);
    g.fillStyle = '#3a2417'; g.fillRect(0, h * 0.86, w, h * 0.14);
    // Radio.
    const x = w * 0.13, y = h * 0.42, W = w * 0.74, H = h * 0.47, body = g.createLinearGradient(0, y, 0, y + H);
    body.addColorStop(0, '#8a5230'); body.addColorStop(1, '#4a2716');
    g.fillStyle = body; g.beginPath(); g.roundRect(x, y, W, H, w * 0.03); g.fill();
    g.fillStyle = '#07180f'; g.beginPath(); g.roundRect(x + W * 0.05, y + H * 0.12, W * 0.42, H * 0.76, w * 0.02); g.fill();
    g.strokeStyle = '#8dffaa'; g.shadowColor = '#4dff86'; g.shadowBlur = w * 0.03; g.lineWidth = w * 0.009; g.beginPath();
    const clear = 0.5 + 0.5 * Math.sin(t * 0.6);
    for (let i = 0; i <= 48; i++) { const k = i / 48, n = Math.sin(k * 90 + t * 31) * Math.sin(k * 47 - t * 17), v = Math.sin(k * 14 + t * 4) * clear + n * (1 - clear); g.lineTo(x + W * (0.07 + k * 0.38), y + H * 0.5 + v * H * 0.24 * Math.sin(Math.PI * k)); }
    g.stroke(); g.shadowBlur = 0;
    g.fillStyle = '#ffd99a'; g.beginPath(); g.roundRect(x + W * 0.53, y + H * 0.14, W * 0.42, H * 0.24, w * 0.01); g.fill();
    g.fillStyle = '#5a3216'; for (let i = 0; i < 12; i++) g.fillRect(x + W * (0.56 + i * 0.032), y + H * 0.18, w * 0.003, H * (i % 3 ? 0.07 : 0.13));
    g.fillStyle = '#e0402a'; g.fillRect(x + W * (0.74 + Math.sin(t * 0.6) * 0.16), y + H * 0.14, w * 0.007, H * 0.24);
    for (const [kx, r, a] of [[0.64, 0.17, Math.sin(t * 0.6) * 2], [0.85, 0.12, Math.sin(t * 1.4)]]) {
      const cx = x + W * kx, cy = y + H * 0.66, R = H * r;
      g.fillStyle = '#1d120d'; g.beginPath(); g.arc(cx, cy, R * 1.12, 0, 7); g.fill(); g.fillStyle = '#d9b27c'; g.beginPath(); g.arc(cx, cy, R, 0, 7); g.fill();
      g.strokeStyle = '#3a2014'; g.lineWidth = w * 0.009; g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.sin(a) * R * 0.9, cy - Math.cos(a) * R * 0.9); g.stroke();
    }
  },
  load: () => import('./index'),
};
