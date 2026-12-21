import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

// https://vite.dev/config/
export default defineConfig({
  base: './',
  plugins: [
    react(),
    VitePWA({
      strategies: 'injectManifest',
      srcDir: 'src',
      filename: 'sw.ts',
      registerType: 'prompt',
      injectRegister: false,
      injectManifest: {
        // Only precache static icons/manifest so HTML/JS/CSS are never stuck in a Cache-First precache
        globPatterns: ['**/*.{png,jpg,jpeg,svg,ico,webmanifest}'],
      },
      manifest: {
        name: 'West Malayan Hub',
        short_name: 'West Malayan Hub',
        description: 'West Malayan Hub — Company Workspace Portal',
        theme_color: '#09234e',
        background_color: '#f4f6fa',
        display: 'standalone',
        orientation: 'portrait-primary',
        scope: './',
        start_url: './',
        icons: [
          {
            src: 'west-malayan-192x192.png',
            sizes: '192x192',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: 'west-malayan-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: 'west-malayan-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
    }),
  ],
})
