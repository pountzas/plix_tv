import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import type {
  GreekFreeTvChannelId,
  LastScanDto,
  LibraryDto,
  LibraryKindDto,
  PlixClient,
  ScanSummaryDto,
} from '../api/types'
import { pickLibraryFolder } from '../lib/pickLibraryFolder'
import {
  formatLastScanLine,
  formatScanProgressLabel,
  libraryKindLabel,
  scanToastMessage,
} from './librariesScanCopy'

export type LibrariesViewProps = {
  client: PlixClient
  pickFolder?: () => Promise<string | null>
}

const GREEK_FREE_TV_V1_CHANNELS: readonly {
  id: GreekFreeTvChannelId
  label: string
}[] = [
  { id: 'mega', label: 'Mega' },
  { id: 'open', label: 'Open' },
  { id: 'alpha', label: 'Alpha' },
  { id: 'star', label: 'Star' },
  { id: 'skai', label: 'Skai' },
  { id: 'ant1', label: 'ANT1' },
  { id: 'ertflix', label: 'ERTFLIX' },
]

function allGreekFreeTvChannelIds(): GreekFreeTvChannelId[] {
  return GREEK_FREE_TV_V1_CHANNELS.map((channel) => channel.id)
}

function desktopUiLocale(): string | undefined {
  if (typeof navigator === 'undefined') {
    return undefined
  }
  return navigator.language
}

function isGreekDesktopLocale(): boolean {
  return desktopUiLocale()?.toLowerCase().startsWith('el') === true
}

function libraryActionErrorMessage(
  error: unknown,
  fallback: string,
): string {
  if (error instanceof Error && error.message === 'Select at least one channel') {
    return error.message
  }
  return fallback
}

function greekFreeTvKindOptionLabel(): string {
  return isGreekDesktopLocale()
    ? 'Δωρεάν ελληνική TV'
    : 'Greek free TV'
}

function defaultGreekFreeTvLibraryName(): string {
  return greekFreeTvKindOptionLabel()
}

function formatGreekChannelBadgeLabel(channelId: string): string {
  const match = GREEK_FREE_TV_V1_CHANNELS.find(
    (channel) => channel.id === channelId,
  )
  return match?.label ?? channelId
}

function lastScanFromLibrary(library: LibraryDto): ScanSummaryDto | undefined {
  const last = library.lastScan
  if (last == null) {
    return undefined
  }
  return {
    filesSeen: last.filesSeen,
    moviesUpserted: last.moviesUpserted,
    episodesUpserted: last.episodesUpserted,
    tracksUpserted: last.tracksUpserted,
  }
}

function formatServerLastRefresh(lastScan: LastScanDto): string {
  return `Last refresh: ${lastScan.finishedAt}`
}

/** Paper desktop library visibility eye (`16U-0`). Matches Lucide `eye` / `eye-off`. */
const LIBRARY_EYE_OPEN_PATH =
  'M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0'

const LIBRARY_EYE_OFF_PATHS = [
  'M10.733 5.076a10.744 10.744 0 0 1 11.205 6.575 1 1 0 0 1 0 .696 10.747 10.747 0 0 1-1.444 2.49',
  'M14.084 14.158a3 3 0 0 1-4.242-4.242',
  'M17.479 17.499a10.75 10.75 0 0 1-15.417-5.151 1 1 0 0 1 0-.696 10.75 10.75 0 0 1 4.446-5.143',
  'm2 2 20 20',
] as const

function LibraryVisibilityEyeIcon({ hidden }: { hidden: boolean }) {
  return (
    <svg
      data-testid="library-visibility-eye"
      data-eye-path={hidden ? LIBRARY_EYE_OFF_PATHS[0] : LIBRARY_EYE_OPEN_PATH}
      width="18"
      height="18"
      viewBox="0 0 24 24"
      aria-hidden="true"
      style={{ flexShrink: 0 }}
    >
      {hidden ? (
        LIBRARY_EYE_OFF_PATHS.map((path) => (
          <path
            key={path}
            d={path}
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        ))
      ) : (
        <>
          <path
            d={LIBRARY_EYE_OPEN_PATH}
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle
            cx="12"
            cy="12"
            r="3"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </>
      )}
    </svg>
  )
}

function isLibraryKind(value: string): value is LibraryKindDto {
  return (
    value === 'movies' ||
    value === 'tv' ||
    value === 'music' ||
    value === 'memories' ||
    value === 'greekFreeTv'
  )
}

function libraryVisibilityLabel(name: string, hidden: boolean): string {
  return hidden ? `Show ${name} in browse` : `Hide ${name} from browse`
}

function libraryCardAriaLabel(library: LibraryDto): string {
  const kind = libraryKindLabel(library.kind, desktopUiLocale())
  if (library.kind === 'greekFreeTv') {
    const channels =
      library.enabledChannels?.map(formatGreekChannelBadgeLabel).join(', ') ??
      ''
    return `${library.name}, ${kind}, ${channels}`
  }
  return `${library.name}, ${kind}, ${library.path}`
}

type GreekChannelPickerProps = {
  selected: ReadonlySet<GreekFreeTvChannelId>
  onToggle: (channelId: GreekFreeTvChannelId) => void
  disabled?: boolean
  inputNamePrefix: string
}

function GreekChannelPicker({
  selected,
  onToggle,
  disabled = false,
  inputNamePrefix,
}: GreekChannelPickerProps) {
  return (
    <fieldset className="library-add-form" style={{ border: 'none', padding: 0 }}>
      <legend>Channels</legend>
      <div
        style={{
          display: 'grid',
          gap: 'var(--space-2)',
          gridTemplateColumns: 'repeat(auto-fill, minmax(8rem, 1fr))',
        }}
      >
        {GREEK_FREE_TV_V1_CHANNELS.map((channel) => (
          <label key={channel.id} style={{ display: 'flex', gap: 'var(--space-2)' }}>
            <input
              type="checkbox"
              name={`${inputNamePrefix}-${channel.id}`}
              checked={selected.has(channel.id)}
              disabled={disabled}
              onChange={() => {
                onToggle(channel.id)
              }}
            />
            <span>{channel.label}</span>
          </label>
        ))}
      </div>
    </fieldset>
  )
}

export function LibrariesView({
  client,
  pickFolder = pickLibraryFolder,
}: LibrariesViewProps) {
  const queryClient = useQueryClient()
  const [showAddPanel, setShowAddPanel] = useState(true)
  const [name, setName] = useState('')
  const [path, setPath] = useState('')
  const [kind, setKind] = useState<LibraryKindDto>('movies')
  const [addGreekChannels, setAddGreekChannels] = useState<
    Set<GreekFreeTvChannelId>
  >(() => new Set(allGreekFreeTvChannelIds()))
  const [editingGreekLibraryId, setEditingGreekLibraryId] = useState<
    string | null
  >(null)
  const [editName, setEditName] = useState('')
  const [editGreekChannels, setEditGreekChannels] = useState<
    Set<GreekFreeTvChannelId>
  >(new Set())
  const [libraryActionError, setLibraryActionError] = useState<string | null>(
    null,
  )
  const [lastScanByLibraryId, setLastScanByLibraryId] = useState<
    Partial<Record<string, ScanSummaryDto>>
  >({})
  const [toastMessage, setToastMessage] = useState<string | null>(null)
  const [scanningLibraryId, setScanningLibraryId] = useState<string | null>(
    null,
  )
  const [visibilityError, setVisibilityError] = useState<string | null>(null)

  const isGreekAdd = kind === 'greekFreeTv'

  const librariesQuery = useQuery({
    queryKey: ['libraries', 'admin'],
    queryFn: () => client.listLibraries(),
  })

  const librariesQueryData = librariesQuery.data ?? []
  const editingGreekLibrary = librariesQueryData.find(
    (library) => library.id === editingGreekLibraryId,
  )

  const scanProgressQuery = useQuery({
    queryKey: ['library-scan-status', scanningLibraryId],
    queryFn: () => {
      if (scanningLibraryId == null) {
        throw new Error('scan progress poll without active library')
      }
      return client.getLibraryScanStatus(scanningLibraryId)
    },
    enabled: scanningLibraryId != null,
    refetchInterval: scanningLibraryId != null ? 500 : false,
  })

  const scanLibraryMutation = useMutation({
    mutationFn: (library: { id: string; name: string; kind: LibraryKindDto }) =>
      client.scanLibrary(library.id).then((summary) => ({ library, summary })),
    onMutate: (library) => {
      setScanningLibraryId(library.id)
    },
    onSuccess: async ({ library, summary }) => {
      setLastScanByLibraryId((current) => ({
        ...current,
        [library.id]: summary,
      }))
      setToastMessage(scanToastMessage(library.name, library.kind, summary))
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['libraries'] }),
        queryClient.invalidateQueries({ queryKey: ['movies'] }),
        queryClient.invalidateQueries({ queryKey: ['tracks'] }),
        queryClient.invalidateQueries({ queryKey: ['shows'] }),
        queryClient.invalidateQueries({ queryKey: ['memories'] }),
      ])
    },
    onSettled: () => {
      setScanningLibraryId(null)
    },
  })

  const setLibraryHiddenMutation = useMutation({
    mutationFn: (input: { libraryId: string; hidden: boolean }) =>
      client.patchLibrary(input.libraryId, { hidden: input.hidden }),
    onMutate: () => {
      setVisibilityError(null)
    },
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['libraries'] }),
        queryClient.invalidateQueries({ queryKey: ['movies'] }),
        queryClient.invalidateQueries({ queryKey: ['tracks'] }),
        queryClient.invalidateQueries({ queryKey: ['shows'] }),
        queryClient.invalidateQueries({ queryKey: ['memories'] }),
        queryClient.invalidateQueries({ queryKey: ['continue-watching'] }),
      ])
    },
    onError: () => {
      setVisibilityError('Could not update library visibility')
    },
  })

  const createLibraryMutation = useMutation({
    mutationFn: () => {
      if (kind === 'greekFreeTv') {
        if (addGreekChannels.size === 0) {
          throw new Error('Select at least one channel')
        }
        return client.createLibrary({
          name,
          kind: 'greekFreeTv',
          enabledChannels: [...addGreekChannels],
        })
      }
      return client.createLibrary({
        name,
        kind,
        path,
      })
    },
    onMutate: () => {
      setLibraryActionError(null)
    },
    onSuccess: async () => {
      setName('')
      setPath('')
      setKind('movies')
      setAddGreekChannels(new Set(allGreekFreeTvChannelIds()))
      setShowAddPanel(false)
      await queryClient.invalidateQueries({ queryKey: ['libraries'] })
    },
    onError: (error) => {
      setLibraryActionError(
        libraryActionErrorMessage(error, 'Could not add library'),
      )
    },
  })

  const updateGreekLibraryMutation = useMutation({
    mutationFn: (libraryId: string) => {
      if (editGreekChannels.size === 0) {
        throw new Error('Select at least one channel')
      }
      return client.updateGreekFreeTvLibrary(libraryId, {
        name: editName.trim() === '' ? undefined : editName,
        enabledChannels: [...editGreekChannels],
      })
    },
    onMutate: () => {
      setLibraryActionError(null)
    },
    onSuccess: async () => {
      setEditingGreekLibraryId(null)
      await queryClient.invalidateQueries({ queryKey: ['libraries'] })
    },
    onError: (error) => {
      setLibraryActionError(
        libraryActionErrorMessage(
          error,
          'Could not save Greek free TV library',
        ),
      )
    },
  })

  const deleteGreekLibraryMutation = useMutation({
    mutationFn: (libraryId: string) => client.deleteLibrary(libraryId),
    onMutate: () => {
      setLibraryActionError(null)
    },
    onSuccess: async () => {
      setEditingGreekLibraryId(null)
      await queryClient.invalidateQueries({ queryKey: ['libraries'] })
    },
    onError: () => {
      setLibraryActionError('Could not remove Greek free TV library')
    },
  })

  const browsePending = createLibraryMutation.isPending
  const visibilityPending = setLibraryHiddenMutation.isPending
  const greekEditPending =
    updateGreekLibraryMutation.isPending || deleteGreekLibraryMutation.isPending

  function toggleAddGreekChannel(channelId: GreekFreeTvChannelId) {
    setAddGreekChannels((current) => {
      const next = new Set(current)
      if (next.has(channelId)) {
        next.delete(channelId)
      } else {
        next.add(channelId)
      }
      return next
    })
  }

  function toggleEditGreekChannel(channelId: GreekFreeTvChannelId) {
    setEditGreekChannels((current) => {
      const next = new Set(current)
      if (next.has(channelId)) {
        next.delete(channelId)
      } else {
        next.add(channelId)
      }
      return next
    })
  }

  function beginEditGreekLibrary(library: LibraryDto) {
    setLibraryActionError(null)
    setEditingGreekLibraryId(library.id)
    setEditName(library.name)
    setEditGreekChannels(
      new Set(
        (library.enabledChannels ?? []).filter(
          (id): id is GreekFreeTvChannelId =>
            GREEK_FREE_TV_V1_CHANNELS.some((channel) => channel.id === id),
        ),
      ),
    )
  }

  return (
    <section className="app-view libraries-view" aria-label="Libraries">
      <header className="libraries-header">
        <h1>Libraries</h1>
        {!showAddPanel && editingGreekLibraryId == null ? (
          <button
            type="button"
            className="libraries-header__add"
            onClick={() => { setShowAddPanel(true); }}
          >
            Add library
          </button>
        ) : null}
      </header>

      {visibilityError != null ? (
        <p className="library-add-panel__error" role="alert">
          {visibilityError}
        </p>
      ) : null}

      {libraryActionError != null ? (
        <p className="library-add-panel__error" role="alert">
          {libraryActionError}
        </p>
      ) : null}

      <ul className="library-card-list">
        {librariesQueryData.map((library) => {
          const lastScan =
            lastScanByLibraryId[library.id] ?? lastScanFromLibrary(library)
          const isScanning =
            scanLibraryMutation.isPending && scanningLibraryId === library.id
          const scanProgress =
            scanningLibraryId === library.id
              ? scanProgressQuery.data
              : undefined
          const isGreek = library.kind === 'greekFreeTv'
          const scanButtonLabel = isGreek
            ? `Refresh ${library.name}`
            : `Scan ${library.name}`

          return (
            <li
              key={library.id}
              className={
                library.hidden
                  ? 'library-card library-card--hidden'
                  : 'library-card'
              }
              style={library.hidden ? { opacity: 0.55 } : undefined}
              aria-label={libraryCardAriaLabel(library)}
            >
              <div className="library-card__main">
                <h2
                  className="library-card__name"
                  style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}
                >
                  {library.name}
                </h2>
                <p className="library-card__meta">
                  <span>
                    {libraryKindLabel(library.kind, desktopUiLocale())}
                  </span>
                  {!isGreek ? (
                    <span className="library-card__path">{library.path}</span>
                  ) : null}
                </p>
                {isGreek && library.enabledChannels != null ? (
                  <p
                    className="library-card__meta"
                    style={{ marginTop: 'var(--space-2)' }}
                  >
                    {(library.enabledChannels ?? []).map((channelId) => (
                      <span
                        key={channelId}
                        style={{
                          border: '1px solid var(--color-border)',
                          borderRadius: 'var(--radius-sm)',
                          padding: '0 var(--space-2)',
                        }}
                      >
                        {formatGreekChannelBadgeLabel(channelId)}
                      </span>
                    ))}
                  </p>
                ) : null}
                {library.hidden ? (
                  <p className="library-card__hidden-label">
                    Hidden from browse
                  </p>
                ) : null}
                {lastScan != null ? (
                  <p className="library-card__last-scan">
                    {formatLastScanLine(lastScan, library.kind)}
                  </p>
                ) : null}
                {isGreek && library.lastScan != null ? (
                  <p className="library-card__last-scan">
                    {formatServerLastRefresh(library.lastScan)}
                  </p>
                ) : null}
                {isScanning ? (
                  <p className="library-card__scanning" aria-live="polite">
                    {formatScanProgressLabel(scanProgress)}
                  </p>
                ) : null}
              </div>
              <div
                className="library-card__actions"
                style={{ display: 'flex', gap: 'var(--space-2)', flexWrap: 'wrap' }}
              >
                <button
                  type="button"
                  className="library-card__scan library-card__visibility"
                  disabled={visibilityPending || scanLibraryMutation.isPending}
                  aria-label={libraryVisibilityLabel(library.name, library.hidden)}
                  onClick={() => {
                    setLibraryHiddenMutation.mutate({
                      libraryId: library.id,
                      hidden: !library.hidden,
                    })
                  }}
                >
                  <LibraryVisibilityEyeIcon hidden={library.hidden} />
                </button>
                {isGreek ? (
                  <button
                    type="button"
                    className="library-card__scan"
                    disabled={greekEditPending || scanLibraryMutation.isPending}
                    onClick={() => {
                      beginEditGreekLibrary(library)
                      setShowAddPanel(false)
                    }}
                  >
                    Edit channels
                  </button>
                ) : null}
                <button
                  type="button"
                  className="library-card__scan"
                  disabled={scanLibraryMutation.isPending}
                  onClick={() => {
                    scanLibraryMutation.mutate({
                      id: library.id,
                      name: library.name,
                      kind: library.kind,
                    })
                  }}
                >
                  {scanButtonLabel}
                </button>
              </div>
            </li>
          )
        })}
      </ul>

      {editingGreekLibrary != null ? (
        <section
          className="library-add-panel"
          aria-label="Edit Greek free TV library"
        >
          <h2>Edit Greek free TV library</h2>
          <form
            className="library-add-form"
            onSubmit={(event) => {
              event.preventDefault()
              updateGreekLibraryMutation.mutate(editingGreekLibrary.id)
            }}
          >
            <label>
              Name
              <input
                value={editName}
                onChange={(event) => { setEditName(event.target.value); }}
                required
              />
            </label>
            <GreekChannelPicker
              selected={editGreekChannels}
              onToggle={toggleEditGreekChannel}
              disabled={greekEditPending}
              inputNamePrefix="edit-gftv"
            />
            {editingGreekLibrary.lastScan != null ? (
              <p className="library-add-panel__hint">
                {formatServerLastRefresh(editingGreekLibrary.lastScan)}
              </p>
            ) : null}
            <p className="library-add-panel__hint">
              Catalog refreshes automatically every 6 hours.
            </p>
            <div className="library-add-form__actions">
              <button type="submit" disabled={greekEditPending}>
                Save
              </button>
              <button
                type="button"
                className="library-add-form__cancel"
                disabled={greekEditPending}
                onClick={() => {
                  setLibraryActionError(null)
                  setEditingGreekLibraryId(null)
                }}
              >
                Cancel
              </button>
              <button
                type="button"
                className="library-add-form__cancel"
                disabled={greekEditPending}
                onClick={() => {
                  deleteGreekLibraryMutation.mutate(editingGreekLibrary.id)
                }}
              >
                Remove
              </button>
            </div>
          </form>
        </section>
      ) : null}

      {showAddPanel && editingGreekLibraryId == null ? (
        <section className="library-add-panel" aria-label="Add library">
          <h2>Add library</h2>
          <p className="library-add-panel__hint">
            {isGreekAdd
              ? 'Pick the free Greek channels to include in this library.'
              : 'Give the folder a short name you will recognize in the sidebar.'}
          </p>
          <form
            className="library-add-form"
            onSubmit={(event) => {
              event.preventDefault()
              createLibraryMutation.mutate()
            }}
          >
            <label>
              Name
              <input
                value={name}
                onChange={(event) => { setName(event.target.value); }}
                required
              />
            </label>
            {!isGreekAdd ? (
              <label>
                Path
                <span className="library-add-form__path-row">
                  <input
                    aria-label="Path"
                    value={path}
                    onChange={(event) => { setPath(event.target.value); }}
                    required
                  />
                  <button
                    type="button"
                    disabled={browsePending}
                    onClick={() => {
                      void (async () => {
                        const picked = await pickFolder()
                        if (picked != null) {
                          setPath(picked)
                        }
                      })()
                    }}
                  >
                    Browse…
                  </button>
                </span>
              </label>
            ) : null}
            <label>
              Kind
              <select
                value={kind}
                onChange={(event) => {
                  const next = event.target.value
                  if (isLibraryKind(next)) {
                    setKind(next)
                    if (next === 'greekFreeTv') {
                      setName((current) =>
                        current.trim() === '' ? defaultGreekFreeTvLibraryName() : current,
                      )
                      setAddGreekChannels(new Set(allGreekFreeTvChannelIds()))
                    }
                  }
                }}
              >
                <option value="movies">Movies</option>
                <option value="tv">TV shows</option>
                <option value="music">Music</option>
                <option value="memories">Memories</option>
                <option value="greekFreeTv">{greekFreeTvKindOptionLabel()}</option>
              </select>
            </label>
            {isGreekAdd ? (
              <>
                <GreekChannelPicker
                  selected={addGreekChannels}
                  onToggle={toggleAddGreekChannel}
                  disabled={browsePending}
                  inputNamePrefix="add-gftv"
                />
                <p className="library-add-panel__hint">
                  Catalog refreshes automatically every 6 hours.
                </p>
              </>
            ) : null}
            <div className="library-add-form__actions">
              <button type="submit" disabled={createLibraryMutation.isPending}>
                Add library
              </button>
              <button
                type="button"
                className="library-add-form__cancel"
                onClick={() => {
                  setLibraryActionError(null)
                  setName('')
                  setPath('')
                  setKind('movies')
                  setAddGreekChannels(new Set(allGreekFreeTvChannelIds()))
                  setShowAddPanel(false)
                }}
              >
                Cancel
              </button>
            </div>
          </form>
        </section>
      ) : null}

      {toastMessage != null ? (
        <div className="libraries-toast" role="status">
          {toastMessage}
          <button
            type="button"
            className="libraries-toast__dismiss"
            aria-label="Dismiss notification"
            onClick={() => { setToastMessage(null); }}
          >
            ×
          </button>
        </div>
      ) : null}
    </section>
  )
}