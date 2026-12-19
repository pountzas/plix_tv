// fallow-ignore-file unused-file -- copied into staged IPK at package time
(function webosPlatformBootstrap() {
  var WEBOS_MEDIA = {
    13: 'enter',
    19: 'pause',
    413: 'stop',
    415: 'play',
    412: 'rewind',
    417: 'fastForward',
    461: 'back',
  }

  var cachedDeviceName = null

  function actionForKeyCode(keyCode) {
    if (keyCode >= 37 && keyCode <= 40) {
      return 'arrow'
    }
    if (keyCode >= 48 && keyCode <= 57) {
      return 'digit'
    }
    return WEBOS_MEDIA[keyCode] || null
  }

  function primeDeviceInfo() {
    if (!window.webOS || !window.webOS.deviceInfo) {
      return
    }
    var deviceInfo = window.webOS.deviceInfo
    if (typeof deviceInfo === 'function') {
      deviceInfo(function onDeviceInfo(info) {
        if (info && info.modelName) {
          cachedDeviceName = info.modelName
        }
      })
      return
    }
    if (deviceInfo.modelName) {
      cachedDeviceName = deviceInfo.modelName
    }
  }

  function readDeviceName() {
    primeDeviceInfo()
    return cachedDeviceName
  }

  function closeApp() {
    if (window.PalmSystem && typeof window.PalmSystem.platformBack === 'function') {
      window.PalmSystem.platformBack()
      return
    }
    window.close()
  }

  window.addEventListener('keydown', function onKeyDown(event) {
    // webOS remotes still expose legacy keyCode on Chromium 53 builds.
    var action = actionForKeyCode(event.keyCode)
    if (!action) {
      return
    }
    if (action === 'back') {
      event.preventDefault()
      closeApp()
    }
  })

  primeDeviceInfo()

  window.__plixWebos = {
    readDeviceName: readDeviceName,
    closeApp: closeApp,
  }
})()