import { useMutation, type QueryClient } from '@tanstack/react-query'
import { isOfficialPageMediaId } from '../api/officialPagePlayback'
import type { ContinueWatchingItemDto, PlixClient } from '../api/types'
import { resolvePlayableUrl } from '../lib/playback'
import { continueWatchingResumeTitle } from './libraryResumeCopy'

import type { PlaybackContext } from '../stores/playerChromeStore'

type LibraryResumeMutationOptions = {
  setStreamUrl: (
    streamUrl: string | null,
    options?: {
      playbackStartMs?: number | null
      context?: PlaybackContext | null
    },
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
  { setStreamUrl, onResumeAlert }: LibraryResumeMutationOptions,
) {
  return useMutation({
    mutationFn: async (item: ContinueWatchingItemDto) => {
      if (isOfficialPageMediaId(item.mediaId)) {
        throw new Error('Official-page titles open in the browser, not local playback')
      }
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
    onSuccess: ({ session, item }) => {
      const absoluteUrl = resolvePlayableUrl(baseUrl, session)
      if (absoluteUrl == null) {
        onResumeAlert(continueWatchingResumeTitle(item))
        setStreamUrl(null)
        return
      }
      onResumeAlert(null)
      const startMs =
        item.positionMs != null && item.positionMs > 0
          ? item.positionMs
          : null
      setStreamUrl(absoluteUrl, {
        playbackStartMs: startMs,
        context: {
          mediaId: item.mediaId,
          mediaKind: item.mediaKind,
          title: item.title,
          playbackMode: session.mode,
        },
      })
    },
  })
}