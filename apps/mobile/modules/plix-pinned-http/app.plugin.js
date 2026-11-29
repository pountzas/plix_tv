const fs = require('node:fs')
const path = require('node:path')

const {
  AndroidConfig,
  withAndroidManifest,
  withDangerousMod,
} = require('@expo/config-plugins')

const NETWORK_XML_RESOURCE = 'plix_pinned_playback_network_security.xml'

const DEBUG_NETWORK_SECURITY_XML = `<?xml version="1.0" encoding="utf-8"?>
<network-security-config>
  <base-config cleartextTrafficPermitted="true" />
</network-security-config>
`

/**
 * @param {string} projectRoot Expo app project root (apps/mobile).
 */
function loopbackNetworkSecuritySourcePath(projectRoot) {
  return path.join(projectRoot, 'modules/plix-pinned-http/loopback-network-security.xml')
}

/**
 * @param {{ $: Record<string, string | undefined> }} app Main Android application manifest entry.
 */
function applyNetworkSecurityManifest(app) {
  const value = `@xml/${NETWORK_XML_RESOURCE.replace('.xml', '')}`
  const existing = app.$['android:networkSecurityConfig']
  if (existing !== undefined && existing !== value) {
    throw new Error(
      `plix-pinned-http: android:networkSecurityConfig already set to ${existing}; merge the loopback domain-config into it`,
    )
  }
  app.$['android:networkSecurityConfig'] = value
}

/**
 * @param {string} platformProjectRoot Generated android/ directory.
 * @param {string} projectRoot Expo app project root.
 */
function writeAndroidNetworkSecurityResources(platformProjectRoot, projectRoot) {
  const src = loopbackNetworkSecuritySourcePath(projectRoot)
  const mainDir = path.join(platformProjectRoot, 'app/src/main/res/xml')
  fs.mkdirSync(mainDir, { recursive: true })
  fs.copyFileSync(src, path.join(mainDir, NETWORK_XML_RESOURCE))

  for (const variant of ['debug', 'debugOptimized']) {
    const dir = path.join(platformProjectRoot, `app/src/${variant}/res/xml`)
    fs.mkdirSync(dir, { recursive: true })
    fs.writeFileSync(path.join(dir, NETWORK_XML_RESOURCE), DEBUG_NETWORK_SECURITY_XML)
  }
}

/** @type {import('@expo/config-plugins').ConfigPlugin} */
function withPlixPinnedPlaybackNetworkSecurity(config) {
  config = withAndroidManifest(config, (config) => {
    const app = AndroidConfig.Manifest.getMainApplicationOrThrow(config.modResults)
    applyNetworkSecurityManifest(app)
    return config
  })

  config = withDangerousMod(config, [
    'android',
    async (config) => {
      writeAndroidNetworkSecurityResources(
        config.modRequest.platformProjectRoot,
        config.modRequest.projectRoot,
      )
      return config
    },
  ])

  return config
}

module.exports = withPlixPinnedPlaybackNetworkSecurity
module.exports.applyNetworkSecurityManifest = applyNetworkSecurityManifest
module.exports.DEBUG_NETWORK_SECURITY_XML = DEBUG_NETWORK_SECURITY_XML
module.exports.loopbackNetworkSecuritySourcePath = loopbackNetworkSecuritySourcePath
module.exports.NETWORK_XML_RESOURCE = NETWORK_XML_RESOURCE
module.exports.writeAndroidNetworkSecurityResources = writeAndroidNetworkSecurityResources