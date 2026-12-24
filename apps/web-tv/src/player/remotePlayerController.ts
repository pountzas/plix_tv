import type { ParsedDeviceEvent } from './deviceEvents'
import { absolutePlaybackUrl, shouldIgnoreStop } from './deviceEvents'

export type ActivePlayer = {
  pause: () => void
  resume: () => void
  seekMs: (positionMs: number) => void
  stop: () => void
}

export type RemotePlayerController = {
  load: (url: string, sessionId: string | null, startPositionMs: number) => void
  attach: (player: ActivePlayer) => void
  detach: (player: ActivePlayer) => void
  showing: (sessionId: string | null) => void
  pause: () => void
  resume: () => void
  seekMs: (positionMs: number) => void
  stop: (sessionId?: string) => void
  handleDeviceEvent: (event: ParsedDeviceEvent, serverBase: string) => void
}

export function createRemotePlayerController(handlers: {
  onPlay: (url: string, sessionId: string | null, startPositionMs: number) => void
  onStop: () => void
}): RemotePlayerController {
  let active: ActivePlayer | null = null
  let currentSessionId: string | null = null
  let pendingSeekMs: number | null = null
  let pendingPaused: boolean | null = null

  function clearPending(): void {
    pendingSeekMs = null
    pendingPaused = null
  }

  return {
    load(url, sessionId, startPositionMs) {
      active = null
      clearPending()
      currentSessionId = sessionId
      handlers.onPlay(url, sessionId, startPositionMs)
    },
    showing(sessionId) {
      currentSessionId = sessionId
    },
    attach(player) {
      active = player
      if (pendingSeekMs != null) {
        player.seekMs(pendingSeekMs)
      }
      if (pendingPaused === true) {
        player.pause()
      } else if (pendingPaused === false) {
        player.resume()
      }
      clearPending()
    },
    detach(player) {
      if (active === player) {
        active = null
        currentSessionId = null
      }
    },
    pause() {
      if (active != null) {
        active.pause()
      } else {
        pendingPaused = true
      }
    },
    resume() {
      if (active != null) {
        active.resume()
      } else {
        pendingPaused = false
      }
    },
    seekMs(positionMs) {
      if (active != null) {
        active.seekMs(positionMs)
      } else {
        pendingSeekMs = positionMs
      }
    },
    stop(sessionId) {
      if (shouldIgnoreStop(currentSessionId, sessionId)) {
        return
      }
      active?.stop()
      clearPending()
      currentSessionId = null
      handlers.onStop()
    },
    handleDeviceEvent(event, serverBase) {
      switch (event.type) {
        case 'Play':
          this.load(
            absolutePlaybackUrl(serverBase, event.url),
            event.sessionId,
            event.startPositionMs,
          )
          break
        case 'Pause':
          this.pause()
          break
        case 'Resume':
          this.resume()
          break
        case 'Seek':
          this.seekMs(event.positionMs)
          break
        case 'Stop':
          this.stop(event.sessionId)
          break
        default: {
          const exhaustive: never = event
          return exhaustive
        }
      }
    },
  }
}