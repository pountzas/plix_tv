import type { MediaKindDto, PlixClient } from '../api/types'
import { startCast } from '../cast/startCast'

type CastClient = Pick<
  PlixClient,
  | 'createPlaybackSession'
  | 'sendPlaybackCommand'
  | 'deletePlaybackSession'
  | 'listDevices'
  | 'putProgress'
>

export async function castFromPlayerPosition(input: {
  client: CastClient
  mediaId: string
  progressMediaId?: string
  mediaKind: MediaKindDto
  positionMs: number
  localSessionId: string | null
  selectedTvId?: string | null
  pausePlayer?: () => void
}): Promise<{ tvName: string; sessionId: string }> {
  input.pausePlayer?.()
  const progressMediaId = input.progressMediaId ?? input.mediaId
  await input.client.putProgress(progressMediaId, input.positionMs)
  const started = await startCast(
    input.client,
    input.mediaId,
    input.mediaKind,
    input.selectedTvId,
  )
  if (input.positionMs > 0) {
    await input.client.sendPlaybackCommand(started.sessionId, {
      type: 'Seek',
      positionMs: input.positionMs,
    })
  }
  if (input.localSessionId !== null && input.localSessionId !== '') {
    await input.client
      .deletePlaybackSession(input.localSessionId)
      .catch(() => undefined)
  }
  return started
}