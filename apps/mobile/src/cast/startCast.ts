import type { DeviceDto, MediaKindDto, PlixClient } from '../api/types'
import { saveSelectedTv, type KeyValueStore } from '../pairing/pairingStore'
import { castSessionBody } from './castSessionBody'
import { pickTv } from './pickTv'

type CastClient = Pick<PlixClient, 'listDevices' | 'createPlaybackSession'>

async function castTo(
  client: CastClient,
  tv: DeviceDto,
  mediaId: string,
  mediaKind: MediaKindDto,
): Promise<{ tvName: string; sessionId: string }> {
  const session = await client.createPlaybackSession(
    castSessionBody(mediaId, mediaKind, tv.id, tv.capabilities),
  )
  if (session.sessionId === undefined || session.sessionId === null || session.sessionId === '') {
    throw new Error('Server did not return sessionId')
  }
  return { tvName: tv.name, sessionId: session.sessionId }
}

export async function startCast(
  client: CastClient,
  mediaId: string,
  mediaKind: MediaKindDto,
  selectedId?: string | null,
): Promise<{ tvName: string; sessionId: string }> {
  const devices = await client.listDevices()
  const explicit =
    selectedId !== undefined && selectedId !== null && selectedId !== ''
  const tv = explicit
    ? devices.find((device) => device.kind === 'tv' && device.id === selectedId)
    : pickTv(devices)
  if (tv === undefined) {
    throw new Error(explicit ? 'That TV is no longer paired' : 'No paired TV')
  }
  return castTo(client, tv, mediaId, mediaKind)
}

export type PreparedCast =
  | { type: 'started'; tvId: string; tvName: string; sessionId: string; tvs: DeviceDto[] }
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
  const started = await castTo(input.client, tv, input.mediaId, input.mediaKind)
  return {
    type: 'started',
    tvId: tv.id,
    tvName: started.tvName,
    sessionId: started.sessionId,
    tvs,
  }
}

export async function switchCast(input: {
  client: Pick<PlixClient, 'listDevices' | 'createPlaybackSession' | 'deletePlaybackSession'>
  store: KeyValueStore
  mediaId: string
  mediaKind: MediaKindDto
  tvId: string
  current: { tvId: string; sessionId: string } | null
}): Promise<{ tvId: string; tvName: string; sessionId: string } | 'unchanged'> {
  if (input.current !== null && input.current.tvId === input.tvId) {
    return 'unchanged'
  }
  const started = await startCast(
    input.client,
    input.mediaId,
    input.mediaKind,
    input.tvId,
  )
  await saveSelectedTv(input.tvId, input.store)
  if (input.current !== null && input.current.sessionId !== started.sessionId) {
    await input.client.deletePlaybackSession(input.current.sessionId).catch(() => undefined)
  }
  return { tvId: input.tvId, ...started }
}
