import { defineConfig } from 'vite'

export default defineConfig({
  build: {
    emptyOutDir: true,
    target: 'es2015',
    outDir: 'dist-platform',
    lib: {
      entry: 'src/platform-webos.ts',
      formats: ['iife'],
      name: 'PlixWebosBootstrap',
      fileName: 'platform-webos',
    },
  },
})