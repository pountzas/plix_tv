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

function isLibraryKind(value: string): value is LibraryKindDto {
  return (
    value === 'movies' ||
    value === 'tv' ||
    value === 'music' ||
    value === 'memories'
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
  const [lastScanByLibraryId, setLastScanByLibraryId] = useState<
    Partial<Record<string, ScanSummaryDto>>
  >({})
  const [toastMessage, setToastMessage] = useState<string | null>(null)
  const [scanningLibraryId, setScanningLibraryId] = useState<string | null>(
    null,
  )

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
              className="library-card"
              aria-label={`${library.name}, ${libraryKindLabel(library.kind)}, ${library.path}`}
            >
              <div className="library-card__main">
                <h2 className="library-card__name">{library.name}</h2>
                <p className="library-card__meta">
                  <span>{libraryKindLabel(library.kind)}</span>
                  <span className="library-card__path">{library.path}</span>
                </p>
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