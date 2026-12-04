import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import type { LibraryKindDto, PlixClient } from '../api/types'

export type LibrariesViewProps = {
  client: PlixClient
}

function isLibraryKind(value: string): value is LibraryKindDto {
  return value === 'movies' || value === 'tv' || value === 'music'
}

export function LibrariesView({ client }: LibrariesViewProps) {
  const queryClient = useQueryClient()
  const [name, setName] = useState('')
  const [path, setPath] = useState('')
  const [kind, setKind] = useState<LibraryKindDto>('movies')

  const librariesQuery = useQuery({
    queryKey: ['libraries'],
    queryFn: () => client.listLibraries(),
  })

  const scanLibraryMutation = useMutation({
    mutationFn: (libraryId: string) => client.scanLibrary(libraryId),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['movies'] }),
        queryClient.invalidateQueries({ queryKey: ['tracks'] }),
        queryClient.invalidateQueries({ queryKey: ['shows'] }),
      ])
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
      await queryClient.invalidateQueries({ queryKey: ['libraries'] })
    },
  })

  return (
    <section className="app-view" aria-label="Libraries">
      <h1>Libraries</h1>
      <form
        className="library-form"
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
          <input
            value={path}
            onChange={(event) => { setPath(event.target.value); }}
            required
          />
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
            <option value="movies">movies</option>
            <option value="tv">tv</option>
            <option value="music">music</option>
          </select>
        </label>
        <button type="submit">Add library</button>
      </form>
      <ul className="library-list">
        {(librariesQuery.data ?? []).map((library) => (
          <li key={library.id}>
            <span>{library.name}</span>
            <span>{library.path}</span>
            <button
              type="button"
              onClick={() => { scanLibraryMutation.mutate(library.id); }}
            >
              Scan {library.name}
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}