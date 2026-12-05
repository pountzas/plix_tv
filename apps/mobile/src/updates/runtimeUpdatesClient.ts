import * as ExpoUpdates from 'expo-updates'

import { createUpdatesClient, type UpdatesPort } from './updatesClient'

function toPort(module: typeof ExpoUpdates): UpdatesPort {
  return {
    isEnabled: module.isEnabled,
    checkForUpdateAsync: () => module.checkForUpdateAsync(),
    fetchUpdateAsync: async () => {
      await module.fetchUpdateAsync()
    },
    reloadAsync: () => module.reloadAsync(),
    currentlyRunning: {
      channel: module.channel ?? undefined,
      runtimeVersion: module.runtimeVersion ?? undefined,
      updateId: module.updateId ?? undefined,
      isEmbeddedLaunch: module.isEmbeddedLaunch,
    },
  }
}

export const runtimeUpdatesClient = createUpdatesClient(toPort(ExpoUpdates))