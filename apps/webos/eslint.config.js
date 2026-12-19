import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createReactAppConfig } from '@pountzas/eslint-config/react-app'

const tsconfigRootDir = path.dirname(fileURLToPath(import.meta.url))

/** @param {import('eslint').Linter.Config[]} preset */
function useEslintTsconfig(preset) {
  return preset.map((entry) => {
    const parserOptions = entry.languageOptions?.parserOptions
    if (parserOptions == null) {
      return entry
    }
    const { projectService: _projectService, ...restParserOptions } =
      parserOptions
    return {
      ...entry,
      languageOptions: {
        ...entry.languageOptions,
        parserOptions: {
          ...restParserOptions,
          project: './tsconfig.eslint.json',
          tsconfigRootDir,
        },
      },
    }
  })
}

export default useEslintTsconfig(
  createReactAppConfig({
    tsconfigRootDir,
    extraIgnores: ['stage/**', 'dist-ipk/**', 'services/**'],
  }),
)