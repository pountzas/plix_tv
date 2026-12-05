import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { PlayerOverlay } from './PlayerOverlay'
import { initialMpvPlaybackState } from './mpvPlayerTypes'

const { invokeMock, listenMock } = vi.hoisted(() => ({
  invokeMock: vi.fn().mockResolvedValue(undefined),
  listenMock: vi.fn().mockResolvedValue(() => {}),
}))

vi.mock('@tauri-apps/api/core', () => ({
  invoke: invokeMock,
}))

vi.mock('@tauri-apps/api/event', () => ({
  listen: listenMock,
}))

vi.mock('@tauri-apps/api/window', () => ({
  getCurrentWindow: () => ({
    isFullscreen: vi.fn().mockResolvedValue(false),
    setFullscreen: vi.fn().mockResolvedValue(undefined),
  }),
}))

describe('PlayerOverlay', () => {
  it('renders transport controls and toggles play/pause via invoke', async () => {
    const onStop = vi.fn()
    render(
      <motionStage>
        <PlayerOverlay
          baseUrl="http://127.0.0.1:32400"
          context={{
            mediaId: 'movie-heat',
            mediaKind: 'movie',
            title: 'Heat',
            year: 1995,
            playbackMode: 'direct_play',
            videoHeight: 1080,
          }}
          playback={{ ...initialMpvPlaybackState(), paused: false, durationMs: 120_000 }}
          onStop={onStop}
        />
      </motionStage>,
    )

    expect(screen.getByText(/Heat · 1995 · Direct play · 1080p/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Pause' }))
    expect(invokeMock).toHaveBeenCalledWith('player_pause')
  })
})

function motionStage({ children }: { children: React.ReactNode }) {
  return <div className="player-stage">{children}</div>
}