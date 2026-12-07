import type { WatchProviderEntry, WatchProvidersMapV1 } from './types.js'

export const WATCH_PROVIDERS_V1_REPO_PATH = 'packages/watch-providers/providers.v1.json'

export const watchProvidersMapV1: WatchProvidersMapV1 = {
  schemaVersion: 1,
  providers: {},
}

export function getWatchProvider(providerId: number): WatchProviderEntry | undefined {
  return watchProvidersMapV1.providers[String(providerId)]
}