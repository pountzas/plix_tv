import { useMutation, useQuery } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import type { MemoryItemDto, PlixClient } from '../api/types'
import type { PlayOptions } from '../lib/playback'
import { resolvePlayableUrl } from '../lib/playback'
import { joinStreamUrl } from '../lib/urls'
import {
  filterMemoriesByKind,
  groupMemoriesByMonth,
  memoryItemStreamPath,
  memoryItemThumbnailPath,
  memoryTileLabel,
  type MemoryMediaFilter,
} from './memoriesBrowse'

type MemoriesViewProps = {
  client: PlixClient
  baseUrl: string
  onPlay?: (streamUrl: string, options?: PlayOptions) => void | Promise<void>
}

function MemoriesTile({
  item,
  baseUrl,
  onSelect,
}: {
  item: MemoryItemDto
  baseUrl: string
  onSelect: (item: MemoryItemDto) => void
}) {
  const thumbUrl =
    item.mediaKind === 'photo'
      ? joinStreamUrl(baseUrl, memoryItemThumbnailPath(item.id))
      : joinStreamUrl(baseUrl, memoryItemStreamPath(item.id))
  const label = memoryTileLabel(item)

  return (
    <button
      type="button"
      className="memories-tile"
      aria-label={label}
      onClick={() => { onSelect(item); }}
    >
      {item.mediaKind === 'photo' ? (
        <img className="memories-tile__thumb" src={thumbUrl} alt="" />
      ) : (
        <span className="memories-tile__video">
          <video
            className="memories-tile__thumb"
            src={thumbUrl}
            preload="metadata"
            muted
            playsInline
            aria-label={`${label} preview`}
          />
          <span className="memories-tile__badge" aria-hidden>
            ▶
          </span>
        </span>
      )}
    </button>
  )
}

export function MemoriesView({
  client,
  baseUrl,
  onPlay,
}: MemoriesViewProps) {
  const [filter, setFilter] = useState<MemoryMediaFilter>('all')
  const [previewPhoto, setPreviewPhoto] = useState<MemoryItemDto | null>(null)
  const [playbackError, setPlaybackError] = useState<string | null>(null)
  const lightboxRef = useRef<HTMLDialogElement>(null)

  const memoriesQuery = useQuery({
    queryKey: ['memories'],
    queryFn: () => client.listMemories(),
  })

  const playVideoMutation = useMutation({
    mutationFn: (item: MemoryItemDto) =>
      client.createPlaybackSession({
        mediaId: item.id,
        mediaKind: 'movie',
      }),
    onMutate: () => {
      setPlaybackError(null)
    },
    onError: () => {
      setPlaybackError('Could not start playback')
    },
    onSuccess: async (session) => {
      const absoluteUrl = resolvePlayableUrl(baseUrl, session)
      if (absoluteUrl == null) {
        setPlaybackError('Playback is unavailable for this video')
        return
      }
      await onPlay?.(absoluteUrl)
    },
  })

  useEffect(() => {
    const dialog = lightboxRef.current
    if (previewPhoto == null || dialog == null) {
      return
    }
    if (typeof dialog.showModal === 'function') {
      dialog.showModal()
    }
  }, [previewPhoto])

  const visibleItems = filterMemoriesByKind(memoriesQuery.data ?? [], filter)
  const monthGroups = groupMemoriesByMonth(visibleItems)

  const handleItemSelect = (item: MemoryItemDto) => {
    if (item.mediaKind === 'photo') {
      setPreviewPhoto(item)
      return
    }
    playVideoMutation.mutate(item)
  }

  const closeLightbox = () => {
    const dialog = lightboxRef.current
    if (dialog != null && dialog.open && typeof dialog.close === 'function') {
      dialog.close()
    }
    setPreviewPhoto(null)
  }

  return (
    <section className="app-view memories-view" aria-label="Memories">
      <header className="memories-header">
        <h1>Memories</h1>
        <div
          className="memories-filters"
          role="tablist"
          aria-label="Media type"
        >
          {(
            [
              ['all', 'All'],
              ['photo', 'Photos'],
              ['video', 'Videos'],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              role="tab"
              aria-selected={filter === value}
              className={
                filter === value
                  ? 'memories-filters__tab memories-filters__tab--active'
                  : 'memories-filters__tab'
              }
              onClick={() => { setFilter(value); }}
            >
              {label}
            </button>
          ))}
        </div>
      </header>

      {playbackError != null ? (
        <p className="memories-error" role="alert">
          {playbackError}
        </p>
      ) : null}

      {memoriesQuery.isPending ? (
        <p className="placeholder-copy">Loading memories…</p>
      ) : null}
      {memoriesQuery.isError ? (
        <p className="memories-error" role="alert">
          Failed to load memories
        </p>
      ) : null}

      {!memoriesQuery.isPending &&
      !memoriesQuery.isError &&
      monthGroups.length === 0 ? (
        <p className="placeholder-copy">No memories yet. Scan a Memories library.</p>
      ) : null}
      {!memoriesQuery.isPending && !memoriesQuery.isError && monthGroups.length > 0 ? (
        monthGroups.map((group) => (
          <section
            key={group.key}
            className="memories-month"
            aria-label={group.label}
          >
            <h2 className="memories-month__title">{group.label}</h2>
            <ul className="memories-grid">
              {group.items.map((item) => (
                <li key={item.id}>
                  <MemoriesTile
                    item={item}
                    baseUrl={baseUrl}
                    onSelect={handleItemSelect}
                  />
                </li>
              ))}
            </ul>
          </section>
        ))
      ) : null}

      <dialog
        ref={lightboxRef}
        className="memories-lightbox"
        aria-label="Photo preview"
        onCancel={(event) => {
          event.preventDefault()
          closeLightbox()
        }}
      >
        {previewPhoto != null ? (
          <figure className="memories-lightbox__body">
            <img
              src={joinStreamUrl(
                baseUrl,
                memoryItemStreamPath(previewPhoto.id),
              )}
              alt={memoryTileLabel(previewPhoto)}
            />
            <figcaption>{memoryTileLabel(previewPhoto)}</figcaption>
            <button
              type="button"
              className="memories-lightbox__close"
              onClick={closeLightbox}
            >
              Close
            </button>
          </figure>
        ) : null}
      </dialog>
    </section>
  )
}