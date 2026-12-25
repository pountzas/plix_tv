/// <reference types="vitest/config" />
import legacy from '@vitejs/plugin-legacy'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [
    react(),
    legacy({
      targets: ['chrome 53'],
      additionalLegacyPolyfills: ['regenerator-runtime/runtime'],
      polyfills: true,
    }),
  ],
  build: {
    target: 'es2015',
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test/setup.ts'],
    fileParallelism: false,
    maxWorkers: 1,
    unstubGlobals: true,
  },
})