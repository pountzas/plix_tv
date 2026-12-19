import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import type { LibraryKindDto, PlixClient, ScanSummaryDto } from '../api/types'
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
    value === 'memories'
  )
}

function libraryVisibilityLabel(name: string, hidden: boolean): string {
  return hidden ? `Show ${name} in browse` : `Hide ${name} from browse`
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
  const [lastScanByLibraryId, setLastScanByLibraryId] = useState<
    Partial<Record<string, ScanSummaryDto>>
  >({})
  const [toastMessage, setToastMessage] = useState<string | null>(null)
  const [scanningLibraryId, setScanningLibraryId] = useState<string | null>(
    null,
  )
  const [visibilityError, setVisibilityError] = useState<string | null>(null)

  const librariesQuery = useQuery({
    queryKey: ['libraries'],
    queryFn: () => client.listLibraries(),
  })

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
    mutationFn: () =>
      client.createLibrary({
        name,
        kind,
        path,
      }),
    onSuccess: async () => {
      setName('')
      setPath('')
      setKind('movies')
      setShowAddPanel(false)
      await queryClient.invalidateQueries({ queryKey: ['libraries'] })
    },
  })

  const browsePending = createLibraryMutation.isPending
  const visibilityPending = setLibraryHiddenMutation.isPending

  return (
    <section className="app-view libraries-view" aria-label="Libraries">
      <header className="libraries-header">
        <h1>Libraries</h1>
        {!showAddPanel ? (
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

      <ul className="library-card-list">
        {(librariesQuery.data ?? []).map((library) => {
          const lastScan = lastScanByLibraryId[library.id]
          const isScanning =
            scanLibraryMutation.isPending && scanningLibraryId === library.id
          const scanProgress =
            scanningLibraryId === library.id
              ? scanProgressQuery.data
              : undefined

          return (
            <li
              key={library.id}
              className={
                library.hidden
                  ? 'library-card library-card--hidden'
                  : 'library-card'
              }
              style={library.hidden ? { opacity: 0.55 } : undefined}
              aria-label={`${library.name}, ${libraryKindLabel(library.kind)}, ${library.path}`}
            >
              <div className="library-card__main">
                <h2
                  className="library-card__name"
                  style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}
                >
                  {library.name}
                </h2>
                <p className="library-card__meta">
                  <span>{libraryKindLabel(library.kind)}</span>
                  <span className="library-card__path">{library.path}</span>
                </p>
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
                  Scan {library.name}
                </button>
              </div>
            </li>
          )
        })}
      </ul>

      {showAddPanel ? (
        <section className="library-add-panel" aria-label="Add library">
          <h2>Add library</h2>
          <p className="library-add-panel__hint">
            Give the folder a short name you will recognize in the sidebar.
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
            <label>
              Kind
              <select
                value={kind}
                onChange={(event) => {
                  const next = event.target.value
                  if (isLibraryKind(next)) {
                    setKind(next)
                  }
                }}
              >
                <option value="movies">Movies</option>
                <option value="tv">TV shows</option>
                <option value="music">Music</option>
                <option value="memories">Memories</option>
              </select>
            </label>
            <div className="library-add-form__actions">
              <button type="submit" disabled={createLibraryMutation.isPending}>
                Add library
              </button>
              <button
                type="button"
                className="library-add-form__cancel"
                onClick={() => {
                  setName('')
                  setPath('')
                  setKind('movies')
                  setShowAddPanel(false)
                }}
              >
                Cancel
              </button>
            </div>
          </form>
          {createLibraryMutation.isError ? (
            <p className="library-add-panel__error" role="alert">
              Could not add library
            </p>
          ) : null}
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