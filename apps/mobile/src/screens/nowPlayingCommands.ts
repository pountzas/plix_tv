import type { PlaybackCommand } from '../api/types'

const SEEK_STEP_MS = 15_000
const REPORT_INTERVAL_MS = 5_000

export type NowPlayingAction = 'pause' | 'resume' | 'stop' | 'seek'

export type LastSeek = { positionMs: number; atMs: number }

export type NowPlayingClient = {
  sendPlaybackCommand: (sessionId: string, command: PlaybackCommand) => Promise<void>
  getSessionPosition: (sessionId: string) => Promise<number | null>
}

export async function performNowPlayingAction(opts: {
  action: NowPlayingAction
  client: NowPlayingClient
  sessionId: string
  lastSeek?: LastSeek | null
  nowMs?: number
}): Promise<{ leave: boolean; seek?: LastSeek }> {
  const nowMs = opts.nowMs ?? Date.now()
  const command = await commandFor({ ...opts, nowMs })
  await opts.client.sendPlaybackCommand(opts.sessionId, command)
  return {
    leave: opts.action === 'stop',
    seek:
      command.type === 'Seek'
        ? { positionMs: command.positionMs, atMs: nowMs }
        : undefined,
  }
}

async function commandFor(opts: {
  action: NowPlayingAction
  client: NowPlayingClient
  sessionId: string
  lastSeek?: LastSeek | null
  nowMs: number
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
      const lastSeek = opts.lastSeek
      if (
        lastSeek != null &&
        opts.nowMs - lastSeek.atMs < REPORT_INTERVAL_MS + 1_000
      ) {
        return {
          type: 'Seek',
          positionMs: Math.max(reported, lastSeek.positionMs) + SEEK_STEP_MS,
        }
      }
      return { type: 'Seek', positionMs: reported + SEEK_STEP_MS }
    }
    default: {
      const unreachable: never = opts.action
      return unreachable
    }
  }
}
