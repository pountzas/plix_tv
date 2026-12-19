import { render, screen } from '@testing-library/react'
import { describe, expect, test, vi } from 'vitest'
import { PlayerScreen } from './PlayerScreen'

describe('PlayerScreen', () => {
  test('renders unavailable state', () => {
    render(
      <PlayerScreen
        title="Movie"
        playbackMode="unavailable"
        streamSrc={null}
        startPositionMs={0}
        phase="unavailable"
        unavailableReason="file_not_found"
        onExit={vi.fn()}
        onBindPlayer={vi.fn()}
        onPlaybackStateChange={vi.fn()}
      />,
    )
    expect(screen.getByTestId('player-screen-unavailable')).toBeInTheDocument()
    expect(screen.getByText('file_not_found')).toBeInTheDocument()
  })

  test('overlay starts visible in playing phase', () => {
    render(
      <PlayerScreen
        title="Movie"
        playbackMode="direct_play"
        streamSrc={null}
        startPositionMs={0}
        phase="playing"
        onExit={vi.fn()}
        onBindPlayer={vi.fn()}
        onPlaybackStateChange={vi.fn()}
      />,
    )
    expect(screen.getByTestId('player-overlay')).toHaveAttribute(
      'data-visible',
      'true',
    )
  })
})