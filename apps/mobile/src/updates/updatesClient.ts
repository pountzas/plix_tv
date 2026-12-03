export type CurrentlyRunningUpdate = {
  channel?: string
  runtimeVersion?: string
}

export type UpdatesPort = {
  isEnabled: boolean
  checkForUpdateAsync(): Promise<{ isAvailable: boolean }>
  fetchUpdateAsync(): Promise<void>
  reloadAsync(): Promise<void>
  currentlyRunning: CurrentlyRunningUpdate
}

export function createUpdatesClient(updates: UpdatesPort) {
  const disabled = !updates.isEnabled

  return {
    async checkForUpdate(): Promise<{ isAvailable: boolean }> {
      if (disabled) {
        return { isAvailable: false }
      }
      return updates.checkForUpdateAsync()
    },
    async fetchUpdate(): Promise<void> {
      if (disabled) {
        return
      }
      await updates.fetchUpdateAsync()
    },
    async reload(): Promise<void> {
      if (disabled) {
        return
      }
      await updates.reloadAsync()
    },
    currentlyRunning(): CurrentlyRunningUpdate | null {
      if (disabled) {
        return null
      }
      return updates.currentlyRunning
    },
  }
}