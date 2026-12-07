const path = require('path')
const { getDefaultConfig } = require('expo/metro-config')
const { resolve } = require('metro-resolver')

const projectRoot = __dirname
const watchProvidersRoot = path.resolve(projectRoot, '../../packages/watch-providers')

const config = getDefaultConfig(projectRoot)

config.watchFolders = [watchProvidersRoot]

const defaultResolveRequest = config.resolver.resolveRequest
config.resolver.resolveRequest = (context, moduleName, platform) => {
  const origin = context.originModulePath ?? ''
  if (
    origin.replace(/\\/g, '/').includes('packages/watch-providers/') &&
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