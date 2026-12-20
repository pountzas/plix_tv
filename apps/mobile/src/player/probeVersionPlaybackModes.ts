import type {
  MediaKindDto,
  MediaVersionDto,
  PlaybackModeDto,
  PlixClient,
} from '../api/types'
import { buildPhonePlaybackSessionRequest } from './phonePlayback'

export async function probeVersionPlaybackModes(
  client: PlixClient,
  versions: MediaVersionDto[],
  mediaKind: MediaKindDto,
): Promise<Map<string, PlaybackModeDto>> {
  const modes = new Map<string, PlaybackModeDto>()
  for (const version of versions) {
    let session
    try {
      session = await client.createPlaybackSession(
        buildPhonePlaybackSessionRequest(version.id, mediaKind, 'android'),
      )
    } catch {
      modes.set(version.id, 'unavailable')
      continue
    }
    modes.set(version.id, session.mode)
    const sessionId = session.sessionId
    if (sessionId !== null && sessionId !== undefined && sessionId !== '') {
      try {
        await client.deletePlaybackSession(sessionId)
      } catch {
        // Best-effort cleanup after probe.
      }
    }
  }
  return modes
}