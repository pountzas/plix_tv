export type CurrentlyRunningUpdate = {
  channel?: string
  runtimeVersion?: string
  updateId?: string
  isEmbeddedLaunch?: boolean
}

export type UpdateCheckResponse = {
  isAvailable: boolean
  reason?: string
  isRollBackToEmbedded?: boolean
}

export type UpdatesPort = {
  isEnabled: boolean
  checkForUpdateAsync(): Promise<UpdateCheckResponse>
  fetchUpdateAsync(): Promise<void>
  reloadAsync(): Promise<void>
  currentlyRunning: CurrentlyRunningUpdate
}

export type UpdatesClient = ReturnType<typeof createUpdatesClient>

export function createUpdatesClient(updates: UpdatesPort) {
  const disabled = !updates.isEnabled

  return {
    async checkForUpdate(): Promise<UpdateCheckResponse> {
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