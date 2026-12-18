import path from "node:path";
import { fileURLToPath } from "node:url";
import { createNextAppConfig } from "@pountzas/eslint-config/next-app";

const tsconfigRootDir = path.dirname(fileURLToPath(import.meta.url));
const nextRootDir = tsconfigRootDir;

/** @param {import('eslint').Linter.Config[]} preset */
function useEslintTsconfig(preset) {
  return preset.map((entry) => {
    const parserOptions = entry.languageOptions?.parserOptions;
    if (parserOptions == null) {
      return entry;
    }
    const { projectService: _projectService, ...restParserOptions } =
      parserOptions;
    return {
      ...entry,
      languageOptions: {
        ...entry.languageOptions,
        parserOptions: {
          ...restParserOptions,
          project: "./tsconfig.eslint.json",
          tsconfigRootDir,
        },
      },
    };
  });
}

export default useEslintTsconfig(
  createNextAppConfig({
    tsconfigRootDir,
    nextRootDir,
    extraIgnores: [".next/**", "next-env.d.ts"],
  }),
);