/*
 * Build the tracker as a drop-in widget: one IIFE bundle and one stylesheet,
 * for host pages that want the app inside their own chrome.
 *
 * Vue stays external and is read off `window.Vue`, matching how the host loads
 * it from a CDN — the point is that a page embedding more than one Vue tool
 * ships the framework once.
 *
 * The standalone site build is the other config, vite.config.js.
 */

import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import tailwindcss from '@tailwindcss/vite'
import { resolve } from 'node:path'

export default defineConfig({
  plugins: [vue(), tailwindcss()],
  build: {
    outDir: 'dist-embed',
    emptyOutDir: true,
    // Readable output: the bundle is vendored into another repo and diffed
    // there when it is updated, so minified noise would drown the real change.
    minify: false,
    lib: {
      entry: resolve(import.meta.dirname, 'src/embed.js'),
      name: 'HackDiet',
      formats: ['iife'],
      fileName: () => 'hackdiet.iife.js',
      cssFileName: 'hackdiet',
    },
    rollupOptions: {
      external: ['vue'],
      output: {
        globals: { vue: 'Vue' },
      },
    },
  },
})
