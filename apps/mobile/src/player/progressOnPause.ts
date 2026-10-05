import type { PlixClient } from '../api/types'
import type { MediaPlayer } from './MediaPlayer'

export function wireProgressOnPause(opts: {
  client: PlixClient
  player: MediaPlayer
  mediaId: string
}): () => void | Promise<void> {
  return async () => {
    const positionMs = opts.player.getPositionMs()
    await opts.client.putProgress(opts.mediaId, positionMs)
  }
}
