import { useQuery } from '@tanstack/react-query'
import type { AppViewId } from '../stores/appViewStore'
import { useAppViewStore } from '../stores/appViewStore'
import type { PlixClient } from '../api/types'
import { formatServerAddress } from '../lib/urls'
import './Sidebar.css'

export type SidebarProps = {
  client: PlixClient
  baseUrl: string
}

type NavItem = {
  id: AppViewId
  label: string
  section: 'browse' | 'manage'
  count?: number
}

function navButtonLabel(item: NavItem): string {
  return item.count == null ? item.label : `${item.label} ${item.count}`
}

export function Sidebar({ client, baseUrl }: SidebarProps) {
  const view = useAppViewStore((state) => state.view)
  const setView = useAppViewStore((state) => state.setView)

  const moviesQuery = useQuery({
    queryKey: ['movies'],
    queryFn: () => client.listMovies(),
  })
  const showsQuery = useQuery({
    queryKey: ['shows'],
    queryFn: () => client.listShows(),
  })
  const librariesQuery = useQuery({
    queryKey: ['libraries'],
    queryFn: () => client.listLibraries(),
  })
  const memoriesQuery = useQuery({
    queryKey: ['memories'],
    queryFn: () => client.listMemories(),
  })
  const healthQuery = useQuery({
    queryKey: ['health', baseUrl],
    queryFn: () => client.checkHealth(),
    refetchInterval: 30_000,
  })

  const items: NavItem[] = [
    {
      id: 'movies',
      label: 'Movies',
      section: 'browse',
      count: moviesQuery.data?.length ?? 0,
    },
    {
      id: 'tv-shows',
      label: 'TV Shows',
      section: 'browse',
      count: showsQuery.data?.length ?? 0,
    },
    {
      id: 'memories',
      label: 'Memories',
      section: 'browse',
      count: memoriesQuery.data?.length ?? 0,
    },
    {
      id: 'libraries',
      label: 'Libraries',
      section: 'manage',
      count: librariesQuery.data?.length ?? 0,
    },
    { id: 'server-devices', label: 'Server & devices', section: 'manage' },
    { id: 'settings', label: 'Settings', section: 'manage' },
  ]

  const browseItems = items.filter((item) => item.section === 'browse')
  const manageItems = items.filter((item) => item.section === 'manage')
  const serverAddress = formatServerAddress(baseUrl)
  const serverStatus = healthQuery.isPending
    ? `Checking server · ${serverAddress}`
    : healthQuery.data === true
      ? `Server running · ${serverAddress}`
      : `Server unavailable · ${serverAddress}`

  return (
    <aside className="app-sidebar">
      <nav className="app-sidebar__nav" aria-label="Plix TV">
        <p className="app-sidebar__brand">Plix TV</p>

        <p className="app-sidebar__section">Browse</p>
        <ul className="app-sidebar__list">
          {browseItems.map((item) => (
            <li key={item.id}>
              <button
                type="button"
                className={
                  view === item.id
                    ? 'app-sidebar__item app-sidebar__item--active'
                    : 'app-sidebar__item'
                }
                aria-current={view === item.id ? 'page' : undefined}
                onClick={() => { setView(item.id); }}
              >
                {navButtonLabel(item)}
              </button>
            </li>
          ))}
        </ul>

        <p className="app-sidebar__section">Manage</p>
        <ul className="app-sidebar__list">
          {manageItems.map((item) => (
            <li key={item.id}>
              <button
                type="button"
                className={
                  view === item.id
                    ? 'app-sidebar__item app-sidebar__item--active'
                    : 'app-sidebar__item'
                }
                aria-current={view === item.id ? 'page' : undefined}
                onClick={() => { setView(item.id); }}
              >
                {navButtonLabel(item)}
              </button>
            </li>
          ))}
        </ul>
      </nav>

      <footer className="app-sidebar__footer mono">{serverStatus}</footer>
    </aside>
  )
}