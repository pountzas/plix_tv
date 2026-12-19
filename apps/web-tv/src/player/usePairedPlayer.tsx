import type { MediaKindDto } from '@plix/api'
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactElement,
} from 'react'
import { subscribeDeviceEvents } from '../events/subscribe'
import {
  buildDeviceEventsPollUrl,
  buildDeviceEventsUrl,
} from '../pairing/deviceEventUrls'
import type { PlaybackRequest } from '../playback/requestPlayback'
import { setPlaybackRequestListener } from '../playback/requestPlayback'
import type { PlixPlatform, SecureFetchInit } from '../platform/types'
import { createSecureApiClient } from '../screens/HomeScreen/createSecureClient'
import { PlayerScreen } from '../screens/PlayerScreen'
import {
  accessTicketFromResponse,
  accessTicketNeedsRefresh,
  msUntilAccessTicketRefresh,
  type StoredAccessTicket,
} from './accessTicketState'
import { coerceScaffoldDeviceEvent, parseDeviceEventPayload } from './deviceEvents'
import { issueMediaAccessTicket } from './mediaAccess'
import { appendAccessTicket, withAccessTicketQuery } from './mediaTicket'
import {
  browserPlaybackDetectors,
  clientCapabilitiesForPlayback,
} from './playbackCapabilities'
import {
  CAST_PLAYER_TITLE,
  playbackModeJsonFromStreamUrl,
} from './overlayState'
import { createPollEventsFetch } from './pollFetchAdapter'
import { PROGRESS_REPORT_INTERVAL_MS } from './progressReport'
import {
  putMediaProgress,
  putSessionPosition,
} from './reportPlaybackProgress'
import { resolveStreamSrcForVideo, rewriteLanProxiedUrl } from './resolveStreamSrc'
import {
  createRemotePlayerController,
  type ActivePlayer,
} from './remotePlayerController'
import { startLocalPlaybackSession } from './startLocalPlayback'

type PlayerModel = {
  phase: 'loading' | 'unavailable' | 'playing'
  title: string
  playbackMode: string
  streamSrc: string | null
  startPositionMs: number
  sessionId: string | null
  mediaId: string | null
  mediaKind: MediaKindDto | null
  tvInitiated: boolean
  unavailableReason?: string
}

type UsePairedPlayerArgs = {
  platform: PlixPlatform
  baseUrl: string
  token: string
  deviceId: string
  secureFetch: (init: SecureFetchInit) => Promise<Response>
}

function createAuthFetch(
  platform: PlixPlatform,
  token: string,
): typeof fetch {
  return (input, init) => {
    const url =
      typeof input === 'string'
        ? input
        : input instanceof Request
          ? input.url
          : String(input)
    const headers = new Headers(init?.headers)
    headers.set('Authorization', `Bearer ${token}`)
    return platform.secureFetch({ url, ...init, headers })
  }
}

function streamUrlWithTicket(url: string, ticket: string): string {
  try {
    const parsed = new URL(url)
    if (parsed.searchParams.has('accessTicket')) {
      return url
    }
  } catch {
    return url
  }
  return appendAccessTicket(url, ticket)
}

export function usePairedPlayer({
  platform,
  baseUrl,
  token,
  deviceId,
  secureFetch,
}: UsePairedPlayerArgs): { playerElement: ReactElement | null } {
  const [model, setModel] = useState<PlayerModel | null>(null)
  const modelRef = useRef<PlayerModel | null>(null)
  const [accessTicket, setAccessTicket] = useState<StoredAccessTicket | null>(
    null,
  )
  const authFetch = useMemo(
    () => createAuthFetch(platform, token),
    [platform, token],
  )
  const pollFetch = useMemo(
    () => createPollEventsFetch(authFetch),
    [authFetch],
  )
  const client = useMemo(
    () => createSecureApiClient(baseUrl, token, secureFetch),
    [baseUrl, secureFetch, token],
  )
  const sessionProgressGoneRef = useRef(false)
  const playbackStateRef = useRef({
    positionMs: 0,
    durationMs: 0,
    isPlaying: false,
  })
  const playbackGenerationRef = useRef(0)
  const boundPlayerRef = useRef<ActivePlayer | null>(null)

  const deleteTvInitiatedSession = useCallback(
    async (fromModel: PlayerModel | null) => {
      if (fromModel?.tvInitiated && fromModel.sessionId) {
        try {
          await client.deletePlaybackSession(fromModel.sessionId)
        } catch {
          // Session may already be gone.
        }
      }
    },
    [client],
  )

  const ensureAccessTicket = useCallback(async (): Promise<string | null> => {
    if (baseUrl.length === 0) {
      return null
    }
    if (!accessTicketNeedsRefresh(accessTicket)) {
      return accessTicket?.ticket ?? null
    }
    try {
      const issued = await issueMediaAccessTicket(authFetch, baseUrl)
      const stored = accessTicketFromResponse(issued)
      setAccessTicket(stored)
      return stored.ticket
    } catch {
      setAccessTicket(null)
      return null
    }
  }, [accessTicket, authFetch, baseUrl])

  const closePlayer = useCallback(
    async (deleteSession: boolean) => {
      playbackGenerationRef.current += 1
      const current = modelRef.current
      if (current?.sessionId && deleteSession && current.tvInitiated) {
        try {
          await client.deletePlaybackSession(current.sessionId)
        } catch {
          // Session may already be gone.
        }
      }
      modelRef.current = null
      setModel(null)
      sessionProgressGoneRef.current = false
    },
    [client],
  )

  const remote = useMemo(() => {
    /* eslint-disable react-hooks/refs -- stable remote control wiring */
    const controller = createRemotePlayerController({
      onPlay: (url, sessionId, startPositionMs) => {
        void (async () => {
          await deleteTvInitiatedSession(modelRef.current)
          const ticket = await ensureAccessTicket()
          if (ticket == null) {
            return
          }
          const ticketedUrl = streamUrlWithTicket(url, ticket)
          const streamSrc = resolveStreamSrcForVideo(
            platform.storage,
            ticketedUrl,
          )
          const next: PlayerModel = {
            phase: 'playing',
            title: CAST_PLAYER_TITLE,
            playbackMode: playbackModeJsonFromStreamUrl(url),
            streamSrc,
            startPositionMs,
            sessionId,
            mediaId: null,
            mediaKind: null,
            tvInitiated: false,
          }
          modelRef.current = next
          setModel(next)
          controller.showing(sessionId)
        })()
      },
      onStop: () => {
        void closePlayer(false)
      },
    })
    /* eslint-enable react-hooks/refs */
    return controller
  }, [closePlayer, deleteTvInitiatedSession, ensureAccessTicket, platform.storage])

  const beginLocalPlayback = useCallback(
    async (request: PlaybackRequest) => {
      const generation = playbackGenerationRef.current + 1
      playbackGenerationRef.current = generation
      sessionProgressGoneRef.current = false
      const loading: PlayerModel = {
        phase: 'loading',
        title: request.title ?? 'Playing',
        playbackMode: 'direct_play',
        streamSrc: null,
        startPositionMs: request.positionMs,
        sessionId: null,
        mediaId: request.mediaId,
        mediaKind: request.mediaKind,
        tvInitiated: true,
      }
      modelRef.current = loading
      setModel(loading)

      const isStale = () => generation !== playbackGenerationRef.current

      try {
        const ticket = await ensureAccessTicket()
        if (isStale()) {
          return
        }
        if (ticket == null) {
          throw new Error('media-access unavailable')
        }
        const capabilities = clientCapabilitiesForPlayback(browserPlaybackDetectors())
        const plan = await startLocalPlaybackSession({
          client,
          baseUrl,
          mediaId: request.mediaId,
          mediaKind: request.mediaKind,
          capabilities,
          accessTicket: ticket,
        })
        if (isStale()) {
          if (plan.kind === 'ready' && plan.sessionId) {
            try {
              await client.deletePlaybackSession(plan.sessionId)
            } catch {
              // Best-effort cleanup for a cancelled load.
            }
          }
          return
        }
        if (plan.kind === 'unavailable') {
          const unavailable: PlayerModel = {
            phase: 'unavailable',
            title: request.title ?? 'Unable to play',
            playbackMode: 'unavailable',
            streamSrc: null,
            startPositionMs: 0,
            sessionId: null,
            mediaId: request.mediaId,
            mediaKind: request.mediaKind,
            tvInitiated: true,
            unavailableReason: plan.reason,
          }
          modelRef.current = unavailable
          setModel(unavailable)
          return
        }
        const streamSrc = resolveStreamSrcForVideo(
          platform.storage,
          plan.streamUrl,
        )
        const playing: PlayerModel = {
          phase: 'playing',
          title: request.title ?? 'Playing',
          playbackMode: plan.playbackMode,
          streamSrc,
          startPositionMs: request.positionMs,
          sessionId: plan.sessionId,
          mediaId: request.mediaId,
          mediaKind: request.mediaKind,
          tvInitiated: true,
        }
        modelRef.current = playing
        setModel(playing)
        remote.showing(plan.sessionId)
      } catch {
        if (isStale()) {
          return
        }
        const unavailable: PlayerModel = {
          phase: 'unavailable',
          title: request.title ?? 'Unable to play',
          playbackMode: 'unavailable',
          streamSrc: null,
          startPositionMs: 0,
          sessionId: null,
          mediaId: request.mediaId,
          mediaKind: request.mediaKind,
          tvInitiated: true,
          unavailableReason: 'Playback failed to start',
        }
        modelRef.current = unavailable
        setModel(unavailable)
      }
    },
    [baseUrl, client, ensureAccessTicket, platform.storage, remote],
  )

  useEffect(() => {
    modelRef.current = model
  }, [model])

  useEffect(() => {
    setPlaybackRequestListener((request) => {
      void beginLocalPlayback(request)
    })
    return () => {
      setPlaybackRequestListener(null)
    }
  }, [beginLocalPlayback])

  useEffect(() => {
    if (baseUrl.length === 0 || deviceId.length === 0) {
      return
    }
    let cancelled = false
    void issueMediaAccessTicket(authFetch, baseUrl)
      .then((issued) => {
        if (!cancelled) {
          setAccessTicket(accessTicketFromResponse(issued))
        }
      })
      .catch(() => {
        if (!cancelled) {
          setAccessTicket(null)
        }
      })
    return () => {
      cancelled = true
    }
  }, [authFetch, baseUrl, deviceId])

  useEffect(() => {
    if (accessTicket == null) {
      return
    }
    const delayMs = msUntilAccessTicketRefresh(accessTicket)
    const timer = setTimeout(() => {
      void ensureAccessTicket()
    }, delayMs)
    return () => {
      clearTimeout(timer)
    }
  }, [accessTicket, ensureAccessTicket])

  useEffect(() => {
    if (baseUrl.length === 0 || deviceId.length === 0 || accessTicket == null) {
      return
    }
    const ticket = accessTicket.ticket
    const eventSourceUrl = rewriteLanProxiedUrl(
      platform.storage,
      withAccessTicketQuery(buildDeviceEventsUrl(baseUrl, deviceId), ticket),
    )
    const pollUrl = rewriteLanProxiedUrl(
      platform.storage,
      withAccessTicketQuery(
        buildDeviceEventsPollUrl(baseUrl, deviceId),
        ticket,
      ),
    )
    const subscription = subscribeDeviceEvents({
      eventSourceUrl,
      pollUrl,
      fetchImpl: pollFetch,
      onEvent: (event) => {
        const parsed =
          parseDeviceEventPayload(event) ?? coerceScaffoldDeviceEvent(event)
        if (parsed) {
          remote.handleDeviceEvent(parsed, baseUrl)
        }
      },
    })
    return () => {
      subscription.stop()
    }
  }, [accessTicket, baseUrl, deviceId, platform.storage, pollFetch, remote])

  useEffect(() => {
    return () => {
      void closePlayer(true)
    }
  }, [closePlayer])

  const reportProgressNow = useCallback(async () => {
    const current = modelRef.current
    if (!current) {
      return
    }
    const { positionMs, durationMs } = playbackStateRef.current
    if (current.sessionId && !sessionProgressGoneRef.current) {
      const result = await putSessionPosition(
        authFetch,
        baseUrl,
        current.sessionId,
        positionMs,
      )
      if (result === 'gone') {
        sessionProgressGoneRef.current = true
      }
    }
    if (current.mediaId) {
      try {
        await putMediaProgress(
          authFetch,
          baseUrl,
          current.mediaId,
          positionMs,
          durationMs > 0 ? durationMs : null,
        )
      } catch {
        // Best-effort continue watching sync.
      }
    }
  }, [authFetch, baseUrl])

  useEffect(() => {
    if (model?.phase !== 'playing') {
      return
    }
    const timer = setInterval(() => {
      void reportProgressNow()
    }, PROGRESS_REPORT_INTERVAL_MS)
    return () => {
      clearInterval(timer)
    }
  }, [model?.phase, reportProgressNow])

  const onPlaybackStateChange = useCallback(
    (state: { positionMs: number; durationMs: number; isPlaying: boolean }) => {
      playbackStateRef.current = state
      if (!state.isPlaying && modelRef.current?.phase === 'playing') {
        void reportProgressNow()
      }
    },
    [reportProgressNow],
  )

  const onBindPlayer = useCallback(
    (player: ActivePlayer | null) => {
      if (player) {
        if (boundPlayerRef.current != null && boundPlayerRef.current !== player) {
          remote.detach(boundPlayerRef.current)
        }
        boundPlayerRef.current = player
        remote.attach(player)
        return
      }
      if (boundPlayerRef.current != null) {
        remote.detach(boundPlayerRef.current)
        boundPlayerRef.current = null
      }
    },
    [remote],
  )

  const onExit = useCallback(() => {
    void reportProgressNow().finally(() => {
      void closePlayer(true)
    })
  }, [closePlayer, reportProgressNow])

  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') {
        void closePlayer(true)
      }
    }
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [closePlayer])

  if (model == null) {
    return { playerElement: null }
  }

  return {
    playerElement: (
      <PlayerScreen
        title={model.title}
        playbackMode={model.playbackMode}
        streamSrc={model.streamSrc}
        startPositionMs={model.startPositionMs}
        phase={model.phase}
        unavailableReason={model.unavailableReason}
        onExit={onExit}
        onBindPlayer={onBindPlayer}
        onPlaybackStateChange={onPlaybackStateChange}
      />
    ),
  }
}