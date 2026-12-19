import type { RemoteKeyEvent } from '../keys/remoteKeys'

export type PlayerKeyAction =
  | 'showOverlay'
  | 'seekBack'
  | 'seekForward'
  | 'togglePlayPause'
  | 'play'
  | 'pause'
  | 'stop'

export function playerKeyAction(event: RemoteKeyEvent): PlayerKeyAction | null {
  if (event.action === 'enter' || event.action === 'up') {
    return 'showOverlay'
  }
  if (event.action === 'left' || event.action === 'rewind') {
    return 'seekBack'
  }
  if (event.action === 'right' || event.action === 'fastForward') {
    return 'seekForward'
  }
  if (event.action === 'playPause') {
    return 'togglePlayPause'
  }
  if (event.action === 'play') {
    return 'play'
  }
  if (event.action === 'pause') {
    return 'pause'
  }
  if (event.action === 'stop') {
    return 'stop'
  }
  return null
}