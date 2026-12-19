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

  function actionForKeyCode(keyCode) {
    if (keyCode >= 37 && keyCode <= 40) {
      return 'arrow'
    }
    if (keyCode >= 48 && keyCode <= 57) {
      return 'digit'
    }
    return WEBOS_MEDIA[keyCode] || null
  }

  function readDeviceName() {
    if (window.webOS && window.webOS.deviceInfo && window.webOS.deviceInfo.modelName) {
      return window.webOS.deviceInfo.modelName
    }
    return null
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
    event.preventDefault()
    if (action === 'back') {
      closeApp()
    }
  })

  window.__plixWebos = {
    readDeviceName: readDeviceName,
    closeApp: closeApp,
  }
})()