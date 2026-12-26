/** Every look in the app. A theme is a short recipe; makeTheme fills in the complete token list and guarantees readable text. */
import type { Theme } from '../../types';
import { BANK_COLORS, DEFAULT_PALETTE, uid } from '../../defaults';
import { getState } from '../../store';
import { inkOn, luminance, mix, readable } from '../common/color';

const ROUND = "ui-rounded, 'SF Pro Rounded', 'Arial Rounded MT Bold', 'Nunito', 'Segoe UI', system-ui, sans-serif";
const PLAIN = "'Inter', 'Helvetica Neue', 'Segoe UI', system-ui, sans-serif";
const PIXEL = "ui-monospace, 'SF Mono', 'Cascadia Mono', Menlo, 'DejaVu Sans Mono', monospace";
const SERIF = "'Rockwell', 'Roboto Slab', 'Georgia', 'DejaVu Serif', serif";
export const FONTS = { round: ROUND, plain: PLAIN, mono: PIXEL, slab: SERIF } as const;

export interface Recipe {
  id: string; name: string; bg: string; accent: string; accent2: string; pads: string[]; viz: string[];
  bg2?: string; surface?: string; surface2?: string; line?: string; text?: string; dim?: string;
  /** corner radius in px */ radius?: number; glow?: number; font?: keyof typeof FONTS;
}

export function makeTheme(r: Recipe): Theme {
  const dark = luminance(r.bg) < 0.25;
  const up = dark ? mix('#ffffff', r.accent, 0.35) : '#ffffff';
  const bg2 = r.bg2 ?? (dark ? mix(r.bg, up, 0.035) : mix(r.bg, '#000000', 0.045));
  const surface = r.surface ?? mix(r.bg, up, dark ? 0.08 : 0.6);
  const surface2 = r.surface2 ?? (dark ? mix(r.bg, up, 0.145) : mix(r.bg, up, 0.25));
  const line = r.line ?? (dark ? mix(r.bg, up, 0.25) : mix(r.bg, '#1a1430', 0.2));
  const all = [r.bg, bg2, surface, surface2];
  const text = readable(r.text ?? (dark ? mix('#ffffff', r.accent, 0.06) : mix('#000000', r.accent, 0.15)), all, 7);
  const dim = readable(r.dim ?? mix(text, r.bg, 0.32), all);
  const status = (d: string, l: string) => readable(dark ? d : l, all);
  const radius = r.radius ?? 14;
  return {
    id: r.id, name: r.name, dark, padPalette: r.pads, viz: r.viz,
    vars: {
      bg: r.bg, 'bg-2': bg2, surface, 'surface-2': surface2, line, text, 'text-dim': dim,
      accent: r.accent, 'accent-2': readable(r.accent2, all, 3), 'on-accent': inkOn(r.accent), 'accent-text': readable(r.accent, all),
      good: status('#3ddc97', '#0b7a4b'), warn: status('#ffb020', '#8a5a00'), bad: status('#ff5c79', '#c21f43'),
      knob: dark ? mix(surface2, up, 0.07) : mix(surface, '#000000', 0.03),
      glow: String(r.glow ?? (dark ? 1 : 0.45)),
      radius: radius + 'px', 'radius-sm': Math.round(radius * 0.64) + 'px', 'radius-lg': Math.round(radius * 1.55) + 'px',
      font: r.font === 'mono' ? PIXEL : "'Nunito Sans', " + (r.font === 'plain' || r.font === 'slab' ? PLAIN : ROUND),
      'font-display': FONTS[r.font ?? 'round'],
      shadow: dark ? '0 14px 40px rgb(0 0 0 / 0.45)' : '0 12px 32px rgb(40 30 60 / 0.18)',
    },
  };
}

export const THEMES: Theme[] = ([
  { id: 'cosmic', name: 'Cosmic', bg: '#0b0a1a', bg2: '#13112a', surface: '#1b1838', surface2: '#262150', line: '#39336b', text: '#f4f1ff', dim: '#b3abd9', accent: '#8a4dff', accent2: '#22d3ee', pads: DEFAULT_PALETTE, viz: ['#8a4dff', '#ff5cc8', '#22d3ee', '#4d6bff', '#ffb35c'] },
  { id: 'hardware', name: 'Hardware', bg: '#121314', surface: '#1e2022', surface2: '#2a2d30', line: '#43474b', accent: '#e02447', accent2: '#4d94ff', text: '#f3f4f4', radius: 8, font: 'plain', pads: ['#ff3355', '#ff3355', '#ff3355', '#22e06b', '#22e06b', '#3b82ff', '#3b82ff', '#3b82ff'], viz: [...BANK_COLORS, '#ffffff'] },
  { id: 'campfire', name: 'Campfire', bg: '#1a0f0a', accent: '#ff8a3d', accent2: '#ffd166', text: '#fff1e2', radius: 18, pads: ['#ff5a36', '#ff8a3d', '#ffb347', '#ffd166', '#f25f7a', '#c8553d', '#ff9f80', '#e8c07d'], viz: ['#ff4b1f', '#ff8a3d', '#ffd166', '#8f2d1c'] },
  { id: 'reef', name: 'Deep Reef', bg: '#04161c', accent: '#14b8a6', accent2: '#ff8f70', text: '#e6fbfa', radius: 20, pads: ['#2dd4bf', '#ff7f6b', '#38bdf8', '#ffd38a', '#5eead4', '#f472b6', '#22d3ee', '#a3e635'], viz: ['#0ea5a3', '#38bdf8', '#ff7f6b', '#0b5e78'] },
  { id: 'sunset', name: 'Sunset Drive', bg: '#1d0b2e', accent: '#ff4f8b', accent2: '#ffb84d', text: '#ffeef8', radius: 12, pads: ['#ff4f8b', '#ff7a59', '#ffb84d', '#ffe066', '#c44dff', '#7a5cff', '#4dc9ff', '#ff8ad1'], viz: ['#ff4f8b', '#ff9a3d', '#7a3cff', '#ffd23f'] },
  { id: 'firefly', name: 'Firefly', bg: '#0a1710', accent: '#d7f25c', accent2: '#7ae0a5', text: '#f0f8e6', radius: 16, pads: ['#d7f25c', '#8fe388', '#4cc38a', '#ffd95c', '#74d3ae', '#f6f7a1', '#a8e05f', '#ffb454'], viz: ['#d7f25c', '#2f9e63', '#ffd95c', '#14532d'] },
  { id: 'toybox', name: 'Toy Box', bg: '#123a9c', bg2: '#0f3187', surface: '#1a46b4', surface2: '#2253c9', line: '#4a7bf0', accent: '#ffd23f', accent2: '#ff9f6b', text: '#ffffff', dim: '#d3e0ff', radius: 24, glow: 0.6, pads: ['#ff5449', '#ffd23f', '#2ed573', '#ff8fc7', '#ff9f1c', '#6fe3ff', '#c59bff', '#ffffff'], viz: ['#ffd23f', '#ff5449', '#2ed573', '#6fe3ff'] },
  { id: 'moonlight', name: 'Moonlight', bg: '#0e0f11', accent: '#e6e8ec', accent2: '#9fb4d0', text: '#f2f3f5', radius: 10, glow: 0.5, font: 'plain', pads: ['#f8fafc', '#cbd5e1', '#94a3b8', '#e2e8f0', '#a8b8cc', '#d5dbe3', '#b7c0cc', '#7f90a8'], viz: ['#f1f5f9', '#94a3b8', '#475569'] },
  { id: 'handheld', name: 'Pocket 1989', bg: '#b9c48c', surface: '#c9d39e', surface2: '#adb97e', line: '#77855a', accent: '#2f4a2b', accent2: '#4b5d1c', text: '#1b2a17', radius: 3, glow: 0, font: 'mono', pads: ['#2f4a2b', '#4d6b35', '#6d8740', '#8a3a4a', '#3a5a6b', '#5c4a78', '#7a6428', '#1f3a34'], viz: ['#2f4a2b', '#4d6b35', '#7f9452'] },
  { id: 'riso', name: 'Riso Print', bg: '#f6f0e2', accent: '#1f45d1', accent2: '#e0402a', text: '#1c2350', radius: 4, glow: 0.15, font: 'slab', pads: ['#ff5a4a', '#2450e0', '#ff7ac0', '#00a28a', '#ffb000', '#7a4be0', '#f0532d', '#1a7fb8'], viz: ['#2450e0', '#ff5a4a', '#ffb000', '#00a28a'] },
  { id: 'lolly', name: 'Ice Lolly', bg: '#fde9f1', accent: '#c92a72', accent2: '#0e8f8a', text: '#4a1736', radius: 22, glow: 0.35, pads: ['#ff6fa8', '#ff9e6d', '#f7c843', '#4fcfa5', '#4bb8f0', '#9a86f5', '#f58fd6', '#7fd4e8'], viz: ['#ff6fa8', '#4bb8f0', '#f7c843', '#4fcfa5'] },
  { id: 'daylight', name: 'Workbench', bg: '#e6e7e4', surface: '#f4f4f2', surface2: '#dcddd9', line: '#b4b6b0', accent: '#c93f00', accent2: '#0b6aa8', text: '#1d1f1e', radius: 7, glow: 0.2, font: 'plain', pads: ['#ff5a1f', '#1f8fd6', '#f5b700', '#16a37b', '#e2447a', '#6b6fe0', '#3a3d40', '#8f9a3a'], viz: ['#ff5a1f', '#1f8fd6', '#f5b700', '#6b7280'] },
  { id: 'contrast', name: 'High Contrast', bg: '#000000', bg2: '#000000', surface: '#0c0c0c', surface2: '#1c1c1c', line: '#a3a3a3', accent: '#ffe600', accent2: '#00e5ff', text: '#ffffff', dim: '#e2e2e2', radius: 8, glow: 0.3, font: 'plain', pads: ['#ffe600', '#00e5ff', '#ff5fd2', '#5dff5d', '#ffffff', '#ff8a00', '#8ab4ff', '#ff6b6b'], viz: ['#ffe600', '#00e5ff', '#ff5fd2'] },
  { id: 'colorsafe', name: 'Colour Safe', bg: '#10141c', accent: '#3d9be0', accent2: '#f0e442', text: '#f4f7fb', radius: 12, font: 'plain', pads: ['#e69f00', '#56b4e9', '#009e73', '#f0e442', '#0072b2', '#d55e00', '#cc79a7', '#f5f5f5'], viz: ['#56b4e9', '#e69f00', '#009e73', '#cc79a7'] },
] satisfies Recipe[]).map(makeTheme);

const find = (id: string): Theme => [...THEMES, ...getState().settings.customThemes].find((t) => t.id === id) ?? THEMES[0];
export const currentTheme = (): Theme => find(getState().settings.themeId);

let written: string[] = [];
/** Paint a theme without saving the choice. Used for live preview. */
export function paintTheme(t: Theme): void {
  const root = document.documentElement;
  for (const k of written) root.style.removeProperty(k);
  written = Object.keys(t.vars).map((k) => '--' + k);
  for (const [k, v] of Object.entries(t.vars)) root.style.setProperty('--' + k, v);
  root.style.colorScheme = t.dark ? 'dark' : 'light';
  root.dataset.theme = t.id;
  root.dataset.tone = t.dark ? 'dark' : 'light';
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', t.vars.bg ?? '#0b0a1a');
}
/** Choose a theme: saves it and paints it. */
export function applyTheme(id: string): void {
  const t = find(id);
  if (getState().settings.themeId !== t.id) getState().setSettings({ themeId: t.id });
  paintTheme(t);
}

/** Give all 48 pads colours from a theme. Neighbouring pads that share a colour keep sharing one, so groups stay grouped. */
export function recolorPads(t: Theme): void {
  getState().edit((p) => {
    for (let bank = 0; bank < 3; bank++) {
      const map = new Map<string, string>();
      for (const pad of p.pads.slice(bank * 16, bank * 16 + 16)) {
        if (!map.has(pad.color)) map.set(pad.color, t.padPalette[(map.size + bank * 2) % t.padPalette.length]);
        pad.color = map.get(pad.color) as string;
      }
    }
  });
}
export const newCustomTheme = (r: Omit<Recipe, 'id'>, id = uid('theme')): Theme => makeTheme({ ...r, id });
