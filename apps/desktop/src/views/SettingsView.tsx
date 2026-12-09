import { useQuery } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import type { PlixClient } from '../api/types'
import {
  formatDesktopAboutVersion,
  tmdbConfiguredLabel,
} from './settingsCopy'
import { SettingsWhereToWatchSection } from './SettingsWhereToWatchSection'

export type AppPathsDto = {
  databasePath: string
  logDir: string
  mediaServerPort: number
}

export type SettingsViewProps = {
  client: PlixClient
  resolveAppPaths: () => Promise<AppPathsDto>
  resolveAppVersion: () => Promise<string>
  resolveTmdbConfigured: () => Promise<boolean>
  onOpenLogFolder: () => Promise<void>
}

function SettingsRow({
  label,
  value,
  disabled = false,
}: {
  label: string
  value: ReactNode
  disabled?: boolean
}) {
  return (
    <div
      role="group"
      aria-label={label}
      aria-disabled={disabled ? true : undefined}
      className={
        disabled
          ? 'settings-row settings-row--disabled'
          : 'settings-row'
      }
    >
      <span className="settings-row__label">{label}</span>
      <span className="settings-row__value">{value}</span>
    </div>
  )
}

export function SettingsView({
  client,
  resolveAppPaths,
  resolveAppVersion,
  resolveTmdbConfigured,
  onOpenLogFolder,
}: SettingsViewProps) {
  const pathsQuery = useQuery({
    queryKey: ['desktop-app-paths'],
    queryFn: () => resolveAppPaths(),
  })
  const versionQuery = useQuery({
    queryKey: ['desktop-app-version'],
    queryFn: () => resolveAppVersion(),
  })
  const tmdbQuery = useQuery({
    queryKey: ['desktop-tmdb-configured'],
    queryFn: () => resolveTmdbConfigured(),
  })
  const serverInfoQuery = useQuery({
    queryKey: ['server-info-settings'],
    queryFn: () => client.getServerInfo(),
  })

  const paths = pathsQuery.data
  const appVersion = versionQuery.data ?? '…'
  const apiVersion = serverInfoQuery.data?.apiVersion ?? '…'
  const tmdbConfigured = tmdbQuery.data ?? false

  return (
    <section className="app-view" aria-label="Settings">
      <h1>Settings</h1>
      <p className="placeholder-copy">
        Server pairing and LAN access live under Server &amp; devices.
      </p>

      <section className="settings-section" aria-label="Server">
        <h2>Server</h2>
        <div className="settings-card">
          <SettingsRow
            label="Port"
            value={
              paths != null ? (
                <>
                  {paths.mediaServerPort}{' '}
                  <span className="settings-muted">Fixed for this version</span>
                </>
              ) : (
                '…'
              )
            }
          />
          <SettingsRow
            label="Database"
            value={paths?.databasePath ?? '…'}
          />
          <SettingsRow
            label="Keep running in the tray"
            value="Enabled (design-ahead)"
            disabled
          />
        </div>
      </section>

      <section className="settings-section" aria-label="Playback">
        <h2>Playback</h2>
        <div className="settings-card">
          <SettingsRow label="Player" value="Bundled mpv" />
          <SettingsRow label="Media probe" value="ffprobe" />
          <SettingsRow
            label="Default subtitles"
            value="Off (design-ahead)"
            disabled
          />
          <SettingsRow
            label="Conversion"
            value="Later — Direct play only for now"
            disabled
          />
        </div>
      </section>

      <SettingsWhereToWatchSection client={client} />

      <section className="settings-section" aria-label="Metadata">
        <h2>Metadata</h2>
        <div className="settings-card">
          <SettingsRow
            label="Look up titles online (TMDB)"
            value={tmdbConfiguredLabel(tmdbConfigured)}
          />
        </div>
      </section>

      <section className="settings-section" aria-label="App">
        <h2>App</h2>
        <div className="settings-card">
          <SettingsRow
            label="Start with Windows"
            value="Off (design-ahead)"
            disabled
          />
          <SettingsRow
            label="Version"
            value={formatDesktopAboutVersion(appVersion, apiVersion)}
          />
          <div className="settings-row settings-row--logs">
            <span className="settings-row__label">Logs</span>
            <span className="settings-row__value settings-row__value--stacked">
              <span className="settings-path">{paths?.logDir ?? '…'}</span>
              <button
                type="button"
                className="settings-open-folder"
                disabled={pathsQuery.isLoading}
                onClick={() => {
                  void onOpenLogFolder()
                }}
              >
                Open folder
              </button>
            </span>
          </div>
        </div>
      </section>
    </section>
  )
}