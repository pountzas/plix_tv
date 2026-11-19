import { useMutation } from '@tanstack/react-query'
import { useState } from 'react'
import type { PlixClient } from '../api/types'

export type SettingsViewProps = {
  client: PlixClient
  initialLanEnabled: boolean
  onLanEnabledChange?: (enabled: boolean) => void | Promise<void>
}

export function SettingsView({
  client,
  initialLanEnabled,
  onLanEnabledChange,
}: SettingsViewProps) {
  const [lanEnabled, setLanEnabled] = useState(initialLanEnabled)
  const [pairingPin, setPairingPin] = useState<string | null>(null)

  const showPinMutation = useMutation({
    mutationFn: () => client.startPairing(),
    onSuccess: (result) => {
      setPairingPin(result.pin)
    },
  })

  return (
    <section className="app-view" aria-label="Settings">
      <h1>Settings</h1>
      <label>
        <input
          type="checkbox"
          checked={lanEnabled}
          onChange={(event) => {
            const enabled = event.target.checked
            setLanEnabled(enabled)
            void onLanEnabledChange?.(enabled)
          }}
        />{' '}
        LAN access
      </label>
      <div className="settings-pin">
        <button
          type="button"
          onClick={() => showPinMutation.mutate()}
          disabled={!lanEnabled || showPinMutation.isPending}
        >
          Show PIN
        </button>
        {pairingPin != null ? (
          <p aria-label="Pairing PIN">{pairingPin}</p>
        ) : null}
        {showPinMutation.isError ? <p>Failed to start pairing</p> : null}
      </div>
    </section>
  )
}