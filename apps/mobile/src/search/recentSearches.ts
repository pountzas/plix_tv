import type { KeyValueStore } from '../pairing/pairingStore'

export const RECENT_SEARCHES_KEY = 'plix.search.recent'
export const MAX_RECENT_SEARCHES = 10

function parseRecent(raw: string | null): string[] {
  if (raw === null || raw === '') {
    return []
  }
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    return []
  }
  if (!Array.isArray(parsed)) {
    return []
  }
  return parsed.filter((entry): entry is string => typeof entry === 'string')
}

export async function loadRecentSearches(store: KeyValueStore): Promise<string[]> {
  const raw = await store.getItem(RECENT_SEARCHES_KEY)
  return parseRecent(raw)
}

async function saveRecentSearches(
  queries: string[],
  store: KeyValueStore,
): Promise<void> {
  await store.setItem(RECENT_SEARCHES_KEY, JSON.stringify(queries))
}

export async function pushRecentSearch(
  query: string,
  store: KeyValueStore,
): Promise<string[]> {
  const trimmed = query.trim()
  if (trimmed === '') {
    return loadRecentSearches(store)
  }
  const current = await loadRecentSearches(store)
  const without = current.filter((entry) => entry !== trimmed)
  const next = [trimmed, ...without].slice(0, MAX_RECENT_SEARCHES)
  await saveRecentSearches(next, store)
  return next
}

export async function clearRecentSearches(store: KeyValueStore): Promise<void> {
  if (store.deleteItem) {
    await store.deleteItem(RECENT_SEARCHES_KEY)
    return
  }
  await store.setItem(RECENT_SEARCHES_KEY, '')
}