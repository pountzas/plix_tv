import { useQuery } from '@tanstack/react-query'
import { useMemo, useState } from 'react'
import type {
  MediaKindDto,
  MediaVersionDto,
  PlaybackModeDto,
  PlixClient,
} from '../api/types'
import { pickDefaultVersionId, shouldShowVersionPicker } from '../player/mediaVersions'
import { probeVersionPlaybackModes } from '../player/probeVersionPlaybackModes'
import { resolveTitlePlaybackMediaId } from '../player/resolveTitlePlayback'

const EMPTY_PLAY_MODES = new Map<string, PlaybackModeDto>()

export type TitlePlayHandler = (
  playbackMediaId: string,
  mediaKind: MediaKindDto,
  title: string,
  startPositionMs: number | undefined,
  progressMediaId: string,
) => void

export function useTitleVersions(
  client: PlixClient | null,
  mediaKind: Extract<MediaKindDto, 'movie' | 'episode'>,
  titleId: string,
  initialVersions?: MediaVersionDto[],
) {
  const versionsQuery = useQuery({
    queryKey: ['titleVersions', mediaKind, titleId],
    enabled: client !== null && initialVersions === undefined,
    initialData: initialVersions,
    queryFn: async () => {
      if (client === null) {
        throw new Error('client not ready')
      }
      return mediaKind === 'movie'
        ? client.listMovieVersions(titleId)
        : client.listEpisodeVersions(titleId)
    },
  })

  const versionList = initialVersions ?? versionsQuery.data
  const showVersionPicker = shouldShowVersionPicker(versionList ?? [])
  const versionIdsKey = (versionList ?? []).map((version) => version.id).join(',')

  const modesQuery = useQuery({
    queryKey: ['titleVersionModes', mediaKind, titleId, versionIdsKey],
    enabled: client !== null && showVersionPicker,
    queryFn: async () => {
      if (client === null || versionList === undefined) {
        throw new Error('client not ready')
      }
      return probeVersionPlaybackModes(client, versionList, mediaKind)
    },
  })

  const playModeById = modesQuery.data ?? EMPTY_PLAY_MODES

  const defaultVersionId = useMemo(() => {
    if (versionList === undefined || versionList.length === 0) {
      return titleId
    }
    if (versionList.length === 1) {
      return versionList[0].id
    }
    if (!modesQuery.isSuccess) {
      return versionList[0].id
    }
    return pickDefaultVersionId(versionList, playModeById)
  }, [modesQuery.isSuccess, playModeById, titleId, versionList])

  const [userPickedVersionId, setUserPickedVersionId] = useState<string | null>(null)

  const activeVersionId = useMemo(() => {
    if (
      userPickedVersionId !== null &&
      (versionList ?? []).some((version) => version.id === userPickedVersionId)
    ) {
      return userPickedVersionId
    }
    return defaultVersionId
  }, [defaultVersionId, userPickedVersionId, versionList])

  const playTitle = (
    onPlay: TitlePlayHandler,
    title: string,
    startPositionMs?: number,
  ) => {
    const versions = versionList ?? []
    const playbackMediaId = resolveTitlePlaybackMediaId(
      titleId,
      versions,
      activeVersionId,
    )
    onPlay(playbackMediaId, mediaKind, title, startPositionMs, titleId)
  }

  return {
    versionsQuery,
    modesQuery,
    versions: versionList ?? [],
    showVersionPicker,
    playModeById,
    selectedVersionId: activeVersionId,
    setSelectedVersionId: (versionId: string) => {
      setUserPickedVersionId(versionId)
    },
    defaultVersionId,
    playTitle,
  }
}