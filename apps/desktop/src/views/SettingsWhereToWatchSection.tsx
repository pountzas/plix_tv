import { Flag } from 'svg-flags'
import { useEffect, useId, useMemo, useRef, useState } from 'react'
import type { PlixClient } from '../api/types'
import {
  filterWatchRegions,
  watchRegionDisplayName,
} from './settingsWatchRegions'
import { useSettingsWatchSection } from './useSettingsWatchSection'

type SettingsWhereToWatchSectionProps = {
  client: PlixClient
}

export function SettingsWhereToWatchSection({
  client,
}: SettingsWhereToWatchSectionProps) {
  const section = useSettingsWatchSection(client)
  const [regionPickerOpen, setRegionPickerOpen] = useState(false)
  const [regionQuery, setRegionQuery] = useState('')
  const dialogRef = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  const filteredRegions = useMemo(
    () => filterWatchRegions(regionQuery),
    [regionQuery],
  )

  useEffect(() => {
    const dialog = dialogRef.current
    if (!regionPickerOpen || dialog == null) {
      return
    }
    if (typeof dialog.showModal === 'function') {
      dialog.showModal()
    }
  }, [regionPickerOpen])

  const regionName =
    watchRegionDisplayName(section.prefs.region) ?? section.prefs.region
  const ticked = section.prefs.subscribedProviderIds

  const closeRegionPicker = () => {
    const dialog = dialogRef.current
    if (dialog != null && dialog.open && typeof dialog.close === 'function') {
      dialog.close()
      return
    }
    setRegionPickerOpen(false)
  }

  const openRegionPicker = () => {
    setRegionQuery('')
    setRegionPickerOpen(true)
  }

  return (
    <>
      <section className="settings-section" aria-label="Where to watch">
        <h2>Where to watch</h2>
        <div className="settings-card settings-card--watch">
          <button
            type="button"
            className="settings-watch-region"
            aria-label="Watch region"
            onClick={openRegionPicker}
          >
            <span className="settings-watch-region__label">Region</span>
            <span className="settings-watch-region__value">
              <span className="settings-watch-region__code">{section.prefs.region}</span>
              <Flag country={section.prefs.region.toLowerCase()} height={20} />
              <span>{regionName}</span>
            </span>
          </button>

          <p className="settings-watch-services-label">Services I subscribe to</p>
          <ul className="settings-watch-services" aria-label="Services I subscribe to">
            {section.providerOptions.map((provider) => {
              const checked = ticked.has(provider.providerId)
              return (
                <li key={provider.providerId}>
                  <label className="settings-watch-service">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => {
                        section.toggleProvider(provider.providerId)
                      }}
                    />
                    <span>{provider.name}</span>
                  </label>
                </li>
              )
            })}
          </ul>

          <label className="settings-watch-show-all">
            <span>Show all services</span>
            <input
              type="checkbox"
              role="switch"
              checked={section.prefs.showAllServices}
              onChange={(event) => {
                section.setShowAllServices(event.target.checked)
              }}
            />
          </label>

          <p className="settings-watch-attribution">{section.tmdbAttribution}</p>
        </div>
      </section>

      <dialog
        ref={dialogRef}
        className="settings-watch-region-dialog"
        aria-labelledby={titleId}
        onClose={() => {
          setRegionPickerOpen(false)
        }}
        onCancel={(event) => {
          event.preventDefault()
          closeRegionPicker()
        }}
      >
        {regionPickerOpen ? (
          <div className="settings-watch-region-dialog__body">
          <h3 id={titleId}>Watch region</h3>
          <input
            type="search"
            className="settings-watch-region-dialog__search"
            aria-label="Search regions"
            placeholder="Search by code or name"
            value={regionQuery}
            onChange={(event) => {
              setRegionQuery(event.target.value)
            }}
          />
          <ul className="settings-watch-region-dialog__list">
            {filteredRegions.map((entry) => (
              <li key={entry.code}>
                <button
                  type="button"
                  className="settings-watch-region-dialog__option"
                  aria-label={`${entry.code} ${entry.name}`}
                  onClick={() => {
                    section.setRegion(entry.code)
                    closeRegionPicker()
                  }}
                >
                  <span className="settings-watch-region-dialog__code">{entry.code}</span>
                  <Flag country={entry.code.toLowerCase()} height={24} />
                  <span className="settings-watch-region-dialog__name">{entry.name}</span>
                </button>
              </li>
            ))}
          </ul>
          {filteredRegions.length === 0 ? (
            <p className="settings-watch-region-dialog__empty">
              No regions match your search.
            </p>
          ) : null}
          <button
            type="button"
            className="settings-open-folder"
            onClick={closeRegionPicker}
          >
            Close
          </button>
          </div>
        ) : null}
      </dialog>
    </>
  )
}