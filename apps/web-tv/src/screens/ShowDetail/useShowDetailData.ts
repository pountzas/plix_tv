import type { EpisodeDto, ShowDetailDto } from '@plix/api'
import { useEffect, useState } from 'react'
import { createSecureApiClient } from '../HomeScreen/createSecureClient'
import type { SecureFetchInit } from '../../platform/types'

type ShowDetailLoadState = {
  detail: ShowDetailDto | null
  episodes: EpisodeDto[]
  loading: boolean
  error: string | null
}

export function useShowDetailData(
  showId: string,
  baseUrl: string,
  token: string,
  secureFetch: (init: SecureFetchInit) => Promise<Response>,
): ShowDetailLoadState {
  const [detail, setDetail] = useState<ShowDetailDto | null>(null)
  const [episodes, setEpisodes] = useState<EpisodeDto[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    const client = createSecureApiClient(baseUrl, token, secureFetch)
    const load = async () => {
      setLoading(true)
      setError(null)
      try {
        const [showDetail, episodeList] = await Promise.all([
          client.getShow(showId),
          client.listShowEpisodes(showId),
        ])
        if (!cancelled) {
          setDetail(showDetail)
          setEpisodes(episodeList)
          setLoading(false)
        }
      } catch {
        if (!cancelled) {
          setError('Unable to load show')
          setLoading(false)
        }
      }
    }
    void load()
    return () => {
      cancelled = true
    }
  }, [baseUrl, secureFetch, showId, token])

  return { detail, episodes, loading, error }
}