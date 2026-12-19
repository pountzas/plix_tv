import type {
  ContinueWatchingItemDto,
  MovieDto,
  ShowDto,
} from '@plix/api'
import { useEffect, useMemo, useState } from 'react'
import { PLIX_STORAGE_KEYS } from '../../platform/storageKeys'
import type { PlixPlatform } from '../../platform/types'
import { createSecureApiClient } from './createSecureClient'
import { loadHomeLibraryData } from './homeData'
import type { HomeTab } from './homeTab'
import type { HomeNavigationTarget } from './homeNavigation'

export type PairedHomeSession = {
  browseTab: HomeTab
  setBrowseTab: (tab: HomeTab) => void
  movies: MovieDto[]
  shows: ShowDto[]
  continueWatching: ContinueWatchingItemDto[]
  baseUrl: string
  token: string
  secureFetch: PlixPlatform['secureFetch']
  statusMessage: string | null
  onNavigate: (target: HomeNavigationTarget) => void
}

export function readPairedCredentials(
  storage: PlixPlatform['storage'],
): { baseUrl: string; token: string } | null {
  const baseUrl = storage.getItem(PLIX_STORAGE_KEYS.pairingBaseUrl)
  const token = storage.getItem(PLIX_STORAGE_KEYS.pairingToken)
  if (baseUrl == null || token == null || baseUrl.length === 0 || token.length === 0) {
    return null
  }
  return { baseUrl, token }
}

export function usePairedHomeScreen(platform: PlixPlatform): PairedHomeSession | null {
  const creds = useMemo(() => readPairedCredentials(platform.storage), [platform])
  const [browseTab, setBrowseTab] = useState<HomeTab>('home')
  const [movies, setMovies] = useState<MovieDto[]>([])
  const [shows, setShows] = useState<ShowDto[]>([])
  const [continueWatching, setContinueWatching] = useState<ContinueWatchingItemDto[]>([])
  const [statusMessage, setStatusMessage] = useState<string | null>(null)

  useEffect(() => {
    if (creds == null) {
      return
    }
    let cancelled = false
    const client = createSecureApiClient(
      creds.baseUrl,
      creds.token,
      platform.secureFetch,
    )
    const load = async () => {
      try {
        const data = await loadHomeLibraryData(client)
        if (!cancelled) {
          setMovies(data.movies)
          setShows(data.shows)
          setContinueWatching(data.continueWatching)
          setStatusMessage(null)
        }
      } catch {
        if (!cancelled) {
          setStatusMessage('Unable to load library')
        }
      }
    }
    void load()
    return () => {
      cancelled = true
    }
  }, [creds, platform.secureFetch])

  const onNavigate = useMemo(
    () => (_target: HomeNavigationTarget) => {
      // Detail / player routes land in later issues (#214+).
    },
    [],
  )

  if (creds == null) {
    return null
  }

  return {
    browseTab,
    setBrowseTab,
    movies,
    shows,
    continueWatching,
    baseUrl: creds.baseUrl,
    token: creds.token,
    secureFetch: platform.secureFetch,
    statusMessage,
    onNavigate,
  }
}