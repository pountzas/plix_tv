const path = require('path')
const { getDefaultConfig } = require('expo/metro-config')
const { resolve } = require('metro-resolver')

const projectRoot = __dirname
const watchProvidersRoot = path.resolve(projectRoot, '../../packages/watch-providers')
const plixApiRoot = path.resolve(projectRoot, '../../packages/plix-api')

const config = getDefaultConfig(projectRoot)

config.watchFolders = [watchProvidersRoot, plixApiRoot]

const defaultResolveRequest = config.resolver.resolveRequest
config.resolver.resolveRequest = (context, moduleName, platform) => {
  const origin = context.originModulePath ?? ''
  const normalizedOrigin = origin.replace(/\\/g, '/')
  const fromWorkspacePackage =
    normalizedOrigin.includes('packages/watch-providers/') ||
    normalizedOrigin.includes('packages/plix-api/')
  if (
    fromWorkspacePackage &&
    moduleName.startsWith('.') &&
    moduleName.endsWith('.js')
  ) {
    return resolve(context, moduleName.replace(/\.js$/, '.ts'), platform)
  }
  if (defaultResolveRequest) {
    return defaultResolveRequest(context, moduleName, platform)
  }
  return resolve(context, moduleName, platform)
}

module.exports = config
