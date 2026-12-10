import type { KeyValueStore } from '../pairing/pairingStore'
import {
  parseShowAllServices,
  parseSubscribedProviderIds,
  parseWatchRegion,
  SHOW_ALL_SERVICES_STORAGE_KEY,
  SUBSCRIBED_PROVIDER_IDS_STORAGE_KEY,
  WATCH_REGION_STORAGE_KEY,
  type WatchOnPreferences,
} from './watchOn'

export async function loadWatchOnPreferences(
  store: KeyValueStore,
): Promise<WatchOnPreferences> {
  const [regionRaw, subscribedRaw, showAllRaw] = await Promise.all([
    store.getItem(WATCH_REGION_STORAGE_KEY),
    store.getItem(SUBSCRIBED_PROVIDER_IDS_STORAGE_KEY),
    store.getItem(SHOW_ALL_SERVICES_STORAGE_KEY),
  ])
  return {
    region: parseWatchRegion(regionRaw),
    subscribedProviderIds: parseSubscribedProviderIds(subscribedRaw),
    showAllServices: parseShowAllServices(showAllRaw),
  }
}

export async function saveWatchRegion(
  store: KeyValueStore,
  region: string,
): Promise<void> {
  await store.setItem(WATCH_REGION_STORAGE_KEY, region.trim().toUpperCase())
}

export async function saveSubscribedProviderIds(
  store: KeyValueStore,
  providerIds: number[],
): Promise<void> {
  await store.setItem(
    SUBSCRIBED_PROVIDER_IDS_STORAGE_KEY,
    JSON.stringify(providerIds),
  )
}

export async function saveShowAllServices(
  store: KeyValueStore,
  showAll: boolean,
): Promise<void> {
  await store.setItem(SHOW_ALL_SERVICES_STORAGE_KEY, showAll ? 'true' : 'false')
}

export function toggleSubscribedProviderId(
  subscribedProviderIds: number[],
  providerId: number,
): number[] {
  if (subscribedProviderIds.includes(providerId)) {
    return subscribedProviderIds.filter((id) => id !== providerId)
  }
  return [...subscribedProviderIds, providerId].sort((left, right) => left - right)
}