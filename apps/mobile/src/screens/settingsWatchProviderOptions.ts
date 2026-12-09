import { watchProvidersMapV1 } from '@plix/watch-providers'
import type { WatchProviderDto } from '../api/types'

export type SettingsProviderOption = {
  providerId: number
  name: string
}

const REGIONAL_TMDB_PROVIDERS: SettingsProviderOption[] = [
  { providerId: 531, name: 'Cosmote TV' },
  { providerId: 1904, name: 'ERTFLIX' },
]

export function fallbackSettingsProviderOptions(): SettingsProviderOption[] {
  const fromMap = Object.entries(watchProvidersMapV1.providers).map(([id, entry]) => ({
    providerId: Number(id),
    name: entry.name,
  }))
  return sortProviderOptions(
    mergeProviderOptionsById(fromMap, REGIONAL_TMDB_PROVIDERS),
  )
}

export function mergeSettingsProviderOptions(
  fromServer: WatchProviderDto[],
  fallback: SettingsProviderOption[],
): SettingsProviderOption[] {
  const serverOptions = fromServer.map((provider) => ({
    providerId: provider.providerId,
    name: provider.name,
  }))
  return sortProviderOptions(mergeProviderOptionsById(serverOptions, fallback))
}

function mergeProviderOptionsById(
  ...lists: SettingsProviderOption[][]
): SettingsProviderOption[] {
  const byId = new Map<number, SettingsProviderOption>()
  for (const list of lists) {
    for (const option of list) {
      if (!byId.has(option.providerId)) {
        byId.set(option.providerId, option)
      }
    }
  }
  return [...byId.values()]
}

function sortProviderOptions(options: SettingsProviderOption[]): SettingsProviderOption[] {
  return [...options].sort((left, right) => left.name.localeCompare(right.name))
}