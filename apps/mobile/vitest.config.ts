import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'

const here = path.dirname(fileURLToPath(import.meta.url))

export default defineConfig({
  test: {
    environment: 'node',
    setupFiles: [path.resolve(here, 'test/vitest.setup.ts')],
  },
  resolve: {
    alias: {
      'plix-pinned-http': path.resolve(here, 'test/mocks/plix-pinned-http.ts'),
      'react-native': path.resolve(here, 'test/mocks/react-native.tsx'),
      'react-native-safe-area-context': path.resolve(
        here,
        'test/mocks/react-native-safe-area.tsx',
      ),
    },
  },
})