import fs from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { expect, test } from 'vitest'

const require = createRequire(import.meta.url)
const mobileRoot = path.dirname(fileURLToPath(import.meta.url))
const metroResolve = require('metro-resolver').resolve as MetroResolve
const metroConfig = require('./metro.config.js') as MetroConfig

type MetroResolve = (
  context: MetroContext,
  moduleName: string,
  platform: string | null,
) => MetroResolution

type MetroResolution = {
  type: string
  filePath?: string
}

type ResolveRequest = (
  context: MetroContext,
  moduleName: string,
  platform: string | null,
) => MetroResolution

type MetroConfig = {
  resolver: {
    resolveRequest: ResolveRequest
    sourceExts: string[]
    assetExts: string[]
    resolverMainFields?: string[]
    nodeModulesPaths?: string[]
    extraNodeModules?: Record<string, string>
    disableHierarchicalLookup?: boolean
    unstable_enablePackageExports?: boolean
    unstable_conditionNames?: string[]
    unstable_conditionsByPlatform?: Record<string, string[]>
  }
}

type MetroContext = {
  originModulePath: string
  resolveRequest: MetroResolve
  sourceExts: string[]
  assetExts: Set<string>
  preferNativePlatform: boolean
  mainFields: string[]
  nodeModulesPaths?: string[]
  extraNodeModules?: Record<string, string>
  disableHierarchicalLookup: boolean
  unstable_enablePackageExports?: boolean
  unstable_conditionNames?: string[]
  unstable_conditionsByPlatform?: Record<string, string[]>
  allowHaste: boolean
  customResolverOptions: Record<string, never>
  doesFileExist: (filePath: string) => boolean
  getPackage: (packageJsonPath: string) => unknown
  getPackageForModule: () => null
  resolveAsset: () => null
  redirectModulePath: (modulePath: string) => string
  fileSystemLookup: (filePath: string) =>
    | { exists: true; type: 'f' | 'd'; realPath: string }
    | { exists: false }
}

function doesFileExist(filePath: string): boolean {
  try {
    return fs.statSync(filePath).isFile()
  } catch {
    return false
  }
}

function isDirectory(filePath: string): boolean {
  try {
    return fs.statSync(filePath).isDirectory()
  } catch {
    return false
  }
}

function resolveFrom(originModulePath: string, moduleName: string): MetroResolution {
  const resolver = metroConfig.resolver
  const context: MetroContext = {
    originModulePath,
    resolveRequest: metroResolve,
    sourceExts: resolver.sourceExts,
    assetExts: new Set(resolver.assetExts),
    preferNativePlatform: true,
    mainFields: resolver.resolverMainFields ?? ['react-native', 'browser', 'main'],
    nodeModulesPaths: resolver.nodeModulesPaths,
    extraNodeModules: resolver.extraNodeModules,
    disableHierarchicalLookup: resolver.disableHierarchicalLookup ?? false,
    unstable_enablePackageExports: resolver.unstable_enablePackageExports,
    unstable_conditionNames: resolver.unstable_conditionNames,
    unstable_conditionsByPlatform: resolver.unstable_conditionsByPlatform,
    allowHaste: false,
    customResolverOptions: {},
    doesFileExist,
    getPackage: (packageJsonPath) => {
      try {
        return JSON.parse(fs.readFileSync(packageJsonPath, 'utf8')) as unknown
      } catch {
        return null
      }
    },
    getPackageForModule: () => null,
    resolveAsset: () => null,
    redirectModulePath: (modulePath) => modulePath,
    fileSystemLookup: (filePath) => {
      if (doesFileExist(filePath)) {
        return { exists: true, type: 'f', realPath: filePath }
      }
      if (isDirectory(filePath)) {
        return { exists: true, type: 'd', realPath: filePath }
      }
      return { exists: false }
    },
  }
  return resolver.resolveRequest(context, moduleName, 'android')
}

test('metro resolves @plix/api .js imports to the TypeScript sources', () => {
  const origin = path.resolve(mobileRoot, '../../packages/plix-api/src/index.ts')
  const resolved = resolveFrom(origin, './client.js')
  expect(resolved.filePath).toBe(
    path.resolve(mobileRoot, '../../packages/plix-api/src/client.ts'),
  )
})
