import type { PlaybackCommand } from '../api/types'

const SEEK_STEP_MS = 15_000

export type NowPlayingAction = 'pause' | 'resume' | 'stop' | 'seek'

export type NowPlayingClient = {
  sendPlaybackCommand: (sessionId: string, command: PlaybackCommand) => Promise<void>
  getSessionPosition: (sessionId: string) => Promise<number | null>
}

export async function performNowPlayingAction(opts: {
  action: NowPlayingAction
  client: NowPlayingClient
  sessionId: string
}): Promise<{ leave: boolean }> {
  const command = await commandFor(opts)
  await opts.client.sendPlaybackCommand(opts.sessionId, command)
  return { leave: opts.action === 'stop' }
}

async function commandFor(opts: {
  action: NowPlayingAction
  client: NowPlayingClient
  sessionId: string
}): Promise<PlaybackCommand> {
  switch (opts.action) {
    case 'pause':
      return { type: 'Pause' }
    case 'resume':
      return { type: 'Resume' }
    case 'stop':
      return { type: 'Stop' }
    case 'seek': {
      const reported = await opts.client.getSessionPosition(opts.sessionId)
      if (reported === null) {
        throw new Error(
          'The TV has not reported its position yet. Try again in a few seconds.',
        )
      }
      const positionMs = reported + SEEK_STEP_MS
      return { type: 'Seek', positionMs }
    }
    default: {
      const unreachable: never = opts.action
      return unreachable
    }
  }
}
