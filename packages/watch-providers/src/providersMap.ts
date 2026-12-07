import providersJson from '../providers.v1.json' with { type: 'json' }
import type { WatchProviderEntry, WatchProvidersMapV1 } from './types.js'

export const WATCH_PROVIDERS_V1_REPO_PATH = 'packages/watch-providers/providers.v1.json'

export const watchProvidersMapV1 = providersJson as WatchProvidersMapV1

export const watchProvidersPending: WatchProviderEntry[] = watchProvidersMapV1.pendingProviders ?? []

export function getWatchProvider(providerId: number): WatchProviderEntry | undefined {
  return watchProvidersMapV1.providers[String(providerId)]
}