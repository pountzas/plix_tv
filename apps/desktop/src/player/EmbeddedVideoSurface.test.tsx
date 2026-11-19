import { invoke } from '@tauri-apps/api/core'
import { render, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { resizeObserverCallbacks } from '../test/setup'
import { EmbeddedVideoSurface } from './EmbeddedVideoSurface'

function loadCallCount(): number {
  return vi
    .mocked(invoke)
    .mock.calls.filter(([command]) => command === 'player_load').length
}

function setBoundsCallCount(): number {
  return vi
    .mocked(invoke)
    .mock.calls.filter(([command]) => command === 'player_set_bounds').length
}

describe('EmbeddedVideoSurface', () => {
  beforeEach(() => {
    vi.mocked(invoke).mockClear()
    resizeObserverCallbacks.length = 0
    document.documentElement.classList.remove('player-active')
  })

  afterEach(() => {
    document.documentElement.classList.remove('player-active')
  })

  it('calls player_load exactly once per streamUrl', async () => {
    render(<EmbeddedVideoSurface streamUrl="http://127.0.0.1:32400/stream/abc" />)

    await waitFor(() => {
      expect(loadCallCount()).toBe(1)
    })
    expect(invoke).toHaveBeenCalledWith('player_load', {
      url: 'http://127.0.0.1:32400/stream/abc',
    })

    for (const callback of resizeObserverCallbacks) {
      callback()
    }
    await waitFor(() => {
      expect(setBoundsCallCount()).toBeGreaterThan(0)
    })
    expect(loadCallCount()).toBe(1)
  })

  it('calls player_set_bounds on resize without calling player_load again', async () => {
    render(<EmbeddedVideoSurface streamUrl="http://127.0.0.1:32400/stream/abc" />)

    await waitFor(() => {
      expect(loadCallCount()).toBe(1)
    })
    const before = setBoundsCallCount()
    for (const callback of resizeObserverCallbacks) {
      callback()
    }

    await waitFor(() => {
      expect(setBoundsCallCount()).toBeGreaterThan(before)
    })
    expect(loadCallCount()).toBe(1)
  })

  it('calls player_stop on unmount', async () => {
    const { unmount } = render(
      <EmbeddedVideoSurface streamUrl="http://127.0.0.1:32400/stream/abc" />,
    )

    await waitFor(() => {
      expect(loadCallCount()).toBe(1)
    })
    unmount()

    await waitFor(() => {
      expect(invoke).toHaveBeenCalledWith('player_stop')
    })
    expect(document.documentElement.classList.contains('player-active')).toBe(
      false,
    )
  })
})