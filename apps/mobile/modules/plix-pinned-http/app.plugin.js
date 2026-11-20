const fs = require('node:fs')
const path = require('node:path')

const {
  AndroidConfig,
  withAndroidManifest,
  withDangerousMod,
} = require('@expo/config-plugins')

const NETWORK_XML = 'plix_pinned_playback_network_security.xml'

/** @type {import('@expo/config-plugins').ConfigPlugin} */
function withPlixPinnedPlaybackNetworkSecurity(config) {
  config = withAndroidManifest(config, (config) => {
    const app = AndroidConfig.Manifest.getMainApplicationOrThrow(config.modResults)
    app.$['android:networkSecurityConfig'] = `@xml/${NETWORK_XML.replace('.xml', '')}`
    return config
  })

  config = withDangerousMod(config, [
    'android',
    async (config) => {
      const src = path.join(__dirname, 'loopback-network-security.xml')
      const destDir = path.join(config.modRequest.platformProjectRoot, 'app/src/main/res/xml')
      fs.mkdirSync(destDir, { recursive: true })
      fs.copyFileSync(src, path.join(destDir, NETWORK_XML))
      return config
    },
  ])

  return config
}

module.exports = withPlixPinnedPlaybackNetworkSecurity