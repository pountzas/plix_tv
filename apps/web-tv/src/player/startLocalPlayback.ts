import type { MediaKindDto, PlixApiClient } from '@plix/api'
import type { ClientCapabilities } from '@plix/api'
import { appendAccessTicket } from './mediaTicket'
import { mapPlaybackSession, type PlaybackDecision } from './sessionMapper'

export type LocalPlaybackPlan =
  | {
      kind: 'ready'
      streamUrl: string
      sessionId: string | null
      playbackMode: string
      usesHls: boolean
    }
  | { kind: 'unavailable'; reason: string }

export async function startLocalPlaybackSession(args: {
  client: PlixApiClient
  baseUrl: string
  mediaId: string
  mediaKind: MediaKindDto
  capabilities: ClientCapabilities
  accessTicket: string | null
}): Promise<LocalPlaybackPlan> {
  const session = await args.client.createPlaybackSession({
    mediaId: args.mediaId,
    mediaKind: args.mediaKind,
    clientCapabilities: args.capabilities,
  })

  const decision: PlaybackDecision = mapPlaybackSession(
    session.mode,
    session.url,
    session.reason,
    args.baseUrl,
  )

  if (decision.kind === 'unavailable') {
    return { kind: 'unavailable', reason: decision.reason }
  }

  let streamUrl = decision.url
  if (args.accessTicket) {
    streamUrl = appendAccessTicket(streamUrl, args.accessTicket)
  }

  return {
    kind: 'ready',
    streamUrl,
    sessionId: session.sessionId ?? null,
    playbackMode: session.mode,
    usesHls: decision.kind === 'hls',
  }
}