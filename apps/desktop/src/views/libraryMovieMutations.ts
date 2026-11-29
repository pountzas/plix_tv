import { useMutation, type QueryClient } from '@tanstack/react-query'
import type { ContinueWatchingItemDto, PlixClient } from '../api/types'
import type { PlayOptions } from '../lib/playback'
import { resolvePlayableUrl } from '../lib/playback'
import { continueWatchingResumeTitle } from './libraryResumeCopy'

type LibraryResumeMutationOptions = {
  setStreamUrl: (
    streamUrl: string | null,
    playbackStartMs?: number | null,
  ) => void
  onResumeAlert: (title: string | null) => void
}

export function useLibraryMovieScanMutation(
  client: PlixClient,
  queryClient: QueryClient,
) {
  return useMutation({
    mutationFn: (libraryId: string) => client.scanLibrary(libraryId),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['movies'] }),
        queryClient.invalidateQueries({ queryKey: ['continue-watching'] }),
      ])
    },
  })
}

export function useLibraryResumeMutation(
  client: PlixClient,
  baseUrl: string,
  _onPlay:
    | ((streamUrl: string, options?: PlayOptions) => void | Promise<void>)
    | undefined,
  { setStreamUrl, onResumeAlert }: LibraryResumeMutationOptions,
) {
  return useMutation({
    mutationFn: async (item: ContinueWatchingItemDto) => {
      const session = await client.createPlaybackSession({
        mediaId: item.mediaId,
        mediaKind: item.mediaKind,
      })
      return { session, item }
    },
    onMutate: () => {
      onResumeAlert(null)
    },
    onError: (_error, item) => {
      onResumeAlert(continueWatchingResumeTitle(item))
      setStreamUrl(null)
    },
    onSuccess: async ({ session, item }) => {
      const absoluteUrl = resolvePlayableUrl(baseUrl, session)
      if (absoluteUrl == null) {
        onResumeAlert(continueWatchingResumeTitle(item))
        setStreamUrl(null)
        return
      }
      onResumeAlert(null)
      const startMs = item.positionMs > 0 ? item.positionMs : null
      setStreamUrl(absoluteUrl, startMs)
    },
  })
}