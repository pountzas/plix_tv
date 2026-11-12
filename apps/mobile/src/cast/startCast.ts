import type { DeviceDto, MediaKindDto, PlixClient } from '../api/types'
import { castSessionBody } from './castSessionBody'
import { pickTv } from './pickTv'

type CastClient = Pick<PlixClient, 'listDevices' | 'createPlaybackSession'>

export async function startCast(
  client: CastClient,
  mediaId: string,
  mediaKind: MediaKindDto,
  selectedId?: string | null,
): Promise<{ tvName: string; sessionId: string }> {
  const tv = pickTv(await client.listDevices(), selectedId ?? undefined)
  if (tv === undefined) {
    throw new Error('No paired TV')
  }
  const session = await client.createPlaybackSession(
    castSessionBody(mediaId, mediaKind, tv.id, tv.capabilities),
  )
  if (session.sessionId === undefined || session.sessionId === null || session.sessionId === '') {
    throw new Error('Server did not return sessionId')
  }
  return { tvName: tv.name, sessionId: session.sessionId }
}

export type PreparedCast =
  | { type: 'started'; tvName: string; sessionId: string; tvs: DeviceDto[] }
  | { type: 'choose'; tvs: DeviceDto[] }
  | { type: 'none' }

export async function prepareCast(input: {
  client: CastClient
  mediaId: string
  mediaKind: MediaKindDto
  selectedId: string | null
}): Promise<PreparedCast> {
  const devices = await input.client.listDevices()
  const tvs = devices.filter((device) => device.kind === 'tv')
  const tv = pickTv(devices, input.selectedId ?? undefined)
  if (tv === undefined) {
    if (tvs.length === 0) {
      return { type: 'none' }
    }
    return { type: 'choose', tvs }
  }
  const started = await startCast(
    input.client,
    input.mediaId,
    input.mediaKind,
    tv.id,
  )
  return {
    type: 'started',
    tvName: started.tvName,
    sessionId: started.sessionId,
    tvs,
  }
}
