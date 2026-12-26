/// <reference types="vitest/config" />
import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { fileURLToPath } from 'node:url';

const build = (process.env.GITHUB_SHA ?? 'local').slice(0, 7) + ' ' + new Date().toISOString().slice(0, 16).replace('T', ' ');

// Relative base: works at mblakemore.github.io/midi/ and from any other subpath.
export default defineConfig({
  base: './',
  define: { __BUILD__: JSON.stringify(build) },
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  // Several servers for one project each need a cache of their own.
  cacheDir: process.env.VITE_CACHE || 'node_modules/.vite',
  // NO_HMR=1: pages are never reloaded under a running test while other files change.
  server: process.env.NO_HMR ? { hmr: false } : {},
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icon.svg'],
      manifest: {
        name: 'StarJam', short_name: 'StarJam', start_url: './', scope: './', display: 'standalone',
        description: 'Beat machine and sound toy for the Donner Starrypad',
        theme_color: '#0b0a1a', background_color: '#0b0a1a',
        icons: [{ src: './icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' }],
      },
    }),
  ],
  test: { environment: 'jsdom', include: ['src/**/*.test.ts', 'src/**/*.test.tsx'] },
});
