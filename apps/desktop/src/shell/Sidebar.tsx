import { useQuery } from '@tanstack/react-query'
import type { AppViewId } from '../stores/appViewStore'
import { useAppViewStore } from '../stores/appViewStore'
import type { PlixClient } from '../api/types'
import { formatServerAddress } from '../lib/urls'
import {
  greekFreeTvSectionLabel,
  shouldHideGreekFreeTvSection,
} from '../api/officialPagePlayback'
import { useWatchOnPreferencesStore } from '../stores/watchOnPreferencesStore'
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

/** Paper desktop sidebar settings icon (`141-0`). */
const SETTINGS_GEAR_OUTLINE_PATH =
  'M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z'

function SettingsGearIcon() {
  return (
    <svg
      data-testid="sidebar-settings-gear"
      data-gear-path={SETTINGS_GEAR_OUTLINE_PATH}
      width="18"
      height="18"
      viewBox="0 0 24 24"
      aria-hidden="true"
      style={{ flexShrink: 0 }}
    >
      <path
        d={SETTINGS_GEAR_OUTLINE_PATH}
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
    </svg>
  )
}

function NavItemLabel({ item }: { item: NavItem }) {
  if (item.id !== 'settings') {
    return <>{navButtonLabel(item)}</>
  }
  return (
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 'var(--space-2)',
      }}
    >
      <SettingsGearIcon />
      {navButtonLabel(item)}
    </span>
  )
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

  const showTvShowsBrowse =
    librariesQuery.data == null ||
    librariesQuery.data.some(
      (library) => library.kind === 'tv' && !library.hidden,
    )

  const watchRegion = useWatchOnPreferencesStore((state) => state.prefs.region)
  const showGreekFreeTvBrowse = !shouldHideGreekFreeTvSection(watchRegion)

  const greekCountQuery = useQuery({
    queryKey: ['greek-free-tv-channels', watchRegion],
    queryFn: () => client.listGreekFreeTvChannels(watchRegion),
    enabled: showGreekFreeTvBrowse,
  })

  const greekSectionLabel = greekFreeTvSectionLabel(
    typeof navigator !== 'undefined' ? navigator.language : undefined,
  )

  const items: NavItem[] = [
    {
      id: 'movies',
      label: 'Movies',
      section: 'browse',
      count: moviesQuery.data?.length ?? 0,
    },
    ...(showTvShowsBrowse
      ? [
          {
            id: 'tv-shows' as const,
            label: 'TV Shows',
            section: 'browse' as const,
            count: showsQuery.data?.length ?? 0,
          },
        ]
      : []),
    ...(showGreekFreeTvBrowse
      ? [
          {
            id: 'greek-free-tv' as const,
            label: greekSectionLabel,
            section: 'browse' as const,
            count: greekCountQuery.data?.length ?? 0,
          },
        ]
      : []),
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
                <NavItemLabel item={item} />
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
                <NavItemLabel item={item} />
              </button>
            </li>
          ))}
        </ul>
      </nav>

      <footer className="app-sidebar__footer mono">{serverStatus}</footer>
    </aside>
  )
}