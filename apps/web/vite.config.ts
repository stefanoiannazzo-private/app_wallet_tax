/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'prompt',
      workbox: {
        // Le chiamate API non vanno mai servite dalla cache del service worker.
        navigateFallbackDenylist: [/^\/api\//],
        // Gestione delle notifiche push (public/push-handler.js).
        importScripts: ['push-handler.js'],
      },
      includeAssets: ['icon.svg'],
      manifest: {
        name: 'Wallet Tax',
        short_name: 'Wallet Tax',
        description: 'Quanto mettere da parte ogni mese per tasse e contributi da forfettario.',
        lang: 'it',
        start_url: '/',
        display: 'standalone',
        background_color: '#ffffff',
        theme_color: '#0f766e',
        icons: [{ src: 'icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any maskable' }],
      },
    }),
  ],
  server: {
    proxy: { '/api': 'http://localhost:3000' },
  },
  // Usato dai test end-to-end: la PWA compilata e l'API sullo stesso dominio.
  preview: {
    proxy: { '/api': process.env.API_PROXY ?? 'http://localhost:3000' },
  },
  test: { environment: 'jsdom', setupFiles: ['./src/test/setup.ts'] },
});
