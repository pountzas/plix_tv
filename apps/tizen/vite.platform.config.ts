import { defineConfig } from 'vite'

export default defineConfig({
  build: {
    emptyOutDir: true,
    target: 'es2015',
    outDir: 'dist-platform',
    lib: {
      entry: 'src/platform-tizen.ts',
      formats: ['iife'],
      name: 'PlixTizenBootstrap',
      fileName: 'platform-tizen',
    },
  },
})