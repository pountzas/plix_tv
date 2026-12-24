import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderHook } from '@testing-library/react'
import type { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import type { PlixClient } from '../api/types'
import { useLibraryResumeMutation } from './libraryMovieMutations'

describe('useLibraryResumeMutation', () => {
  it('refuses official-page media ids', async () => {
    const createPlaybackSession = vi.fn()
    const client = { createPlaybackSession } as unknown as PlixClient
    const queryClient = new QueryClient()
    const setStreamUrl = vi.fn()
    const onResumeAlert = vi.fn()

    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    )

    const { result } = renderHook(
      () =>
        useLibraryResumeMutation(client, 'http://127.0.0.1:32400', {
          setStreamUrl,
          onResumeAlert,
        }),
      { wrapper },
    )

    await expect(
      result.current.mutateAsync({
        mediaId: 'gftv:demo',
        mediaKind: 'movie',
        title: 'Heritage',
        posterUrl: null,
      }),
    ).rejects.toThrow(/browser/)

    expect(createPlaybackSession).not.toHaveBeenCalled()
  })
})