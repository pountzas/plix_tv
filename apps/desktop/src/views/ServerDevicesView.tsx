import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import type { PlixClient } from '../api/types'
import {
  deviceKindLabel,
  formatDeviceLastSeen,
  formatHealthLine,
  formatLocalAddress,
  formatPinExpiry,
  serverSummaryLine,
  splitPairingPin,
} from './serverDevicesCopy'
import { ServerPinQr } from './ServerPinQr'

export type ServerDevicesViewProps = {
  client: PlixClient
  baseUrl: string
  lanEnabled: boolean
  onLanEnabledChange: (enabled: boolean) => void
  lanToggleDisabled?: boolean
  lanChangeError?: string | null
  lanAddress?: string | null
  nowMs?: number
}

type PairingState = {
  pin: string
  expiresAt: string
}

export function ServerDevicesView({
  client,
  baseUrl,
  lanEnabled,
  onLanEnabledChange,
  lanToggleDisabled = false,
  lanChangeError = null,
  lanAddress = null,
  nowMs,
}: ServerDevicesViewProps) {
  const queryClient = useQueryClient()
  const [clockMs] = useState(() => Date.now())
  const effectiveNowMs = nowMs ?? clockMs
  const [pairing, setPairing] = useState<PairingState | null>(null)
  const [removeTargetId, setRemoveTargetId] = useState<string | null>(null)

  const serverInfoQuery = useQuery({
    queryKey: ['server-info', baseUrl],
    queryFn: () => client.getServerInfo(),
  })

  const healthQuery = useQuery({
    queryKey: ['health', baseUrl],
    queryFn: () => client.checkHealth(),
    refetchInterval: 30_000,
  })

  const devicesQuery = useQuery({
    queryKey: ['devices', baseUrl],
    queryFn: () => client.listDevices(),
  })

  const startPairingMutation = useMutation({
    mutationFn: () => client.startPairing(),
    onSuccess: (result) => {
      setPairing({ pin: result.pin, expiresAt: result.expiresAt })
    },
  })

  const deleteDeviceMutation = useMutation({
    mutationFn: (deviceId: string) => client.deleteDevice(deviceId),
    onSuccess: async () => {
      setRemoveTargetId(null)
      await queryClient.invalidateQueries({ queryKey: ['devices', baseUrl] })
    },
  })

  const healthy = healthQuery.data === true
  const summary =
    serverInfoQuery.data != null
      ? serverSummaryLine(serverInfoQuery.data, healthy)
      : 'Loading server…'
  const localAddress = formatLocalAddress(baseUrl)
  const healthLine = formatHealthLine(healthy)
  const pinDigits =
    pairing != null ? splitPairingPin(pairing.pin) : []
  const pinExpiry =
    pairing != null ? formatPinExpiry(pairing.expiresAt, effectiveNowMs) : null

  return (
    <section className="app-view" aria-label="Server & devices">
      <h1>Server &amp; devices</h1>

      <div className="server-devices-card">
        <p className="server-devices-summary">{summary}</p>
        <dl className="server-devices-addresses">
          <div>
            <dt>Local address</dt>
            <dd>{localAddress}</dd>
          </div>
          <div>
            <dt>Health</dt>
            <dd>{healthLine}</dd>
          </div>
          <div>
            <dt>LAN address</dt>
            <dd>
              {lanEnabled && lanAddress != null && lanAddress !== ''
                ? lanAddress
                : 'LAN off'}
            </dd>
          </div>
        </dl>

        <label className="server-devices-toggle">
          <input
            type="checkbox"
            checked={lanEnabled}
            disabled={lanToggleDisabled}
            onChange={(event) => {
              onLanEnabledChange(event.target.checked)
            }}
          />{' '}
          Allow devices on my network
        </label>
        {lanChangeError != null && lanChangeError !== '' ? (
          <p className="server-devices-lan-error" role="alert">
            {lanChangeError}
          </p>
        ) : null}

        <p className="server-devices-toggle server-devices-toggle--static">
          <input type="checkbox" checked readOnly disabled /> Keep server
          running in the tray
        </p>
      </div>

      <section className="server-devices-section" aria-label="Pair a phone or TV">
        <h2>Pair a phone or TV</h2>
        <div className="server-devices-pin">
          {pinDigits.length > 0 ? (
            <div className="server-devices-pin-digits" aria-label="Pairing PIN">
              {pinDigits.map((digit, index) => (
                <span key={`${digit}-${index}`} className="server-devices-pin-digit">
                  {digit}
                </span>
              ))}
            </div>
          ) : (
            <p className="placeholder-copy">Generate a PIN to pair a device.</p>
          )}
          {pinExpiry != null ? (
            <p className="server-devices-pin-expiry">{pinExpiry}</p>
          ) : null}
          {pairing != null &&
          lanEnabled &&
          lanAddress != null &&
          lanAddress !== '' ? (
            <ServerPinQr lanBaseUrl={lanAddress} pin={pairing.pin} />
          ) : null}
          <button
            type="button"
            className="server-devices-pin-new"
            disabled={!lanEnabled || startPairingMutation.isPending}
            onClick={() => {
              startPairingMutation.mutate()
            }}
          >
            {pairing != null ? 'New PIN' : 'Show PIN'}
          </button>
          {startPairingMutation.isError ? (
            <p role="alert">Failed to start pairing</p>
          ) : null}
        </div>
      </section>

      <section className="server-devices-section" aria-label="Paired devices">
        <h2>Paired devices</h2>
        {devicesQuery.isError ? (
          <p role="alert">Could not load devices</p>
        ) : null}
        <ul className="server-devices-list">
          {(devicesQuery.data ?? []).map((device) => {
            const lastSeen = formatDeviceLastSeen(
              device.lastSeenAt,
              effectiveNowMs,
            )
            const isConfirming = removeTargetId === device.id
            return (
              <li key={device.id} className="server-devices-row">
                <div className="server-devices-row__main">
                  <span className="server-devices-row__name">{device.name}</span>
                  <span className="server-devices-row__meta">
                    {deviceKindLabel(device.kind)} · Paired · {lastSeen}
                  </span>
                </div>
                {isConfirming ? (
                  <span className="server-devices-row__confirm">
                    <button
                      type="button"
                      onClick={() => {
                        deleteDeviceMutation.mutate(device.id)
                      }}
                      disabled={deleteDeviceMutation.isPending}
                    >
                      Confirm remove
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setRemoveTargetId(null)
                      }}
                    >
                      Cancel
                    </button>
                  </span>
                ) : (
                  <button
                    type="button"
                    className="server-devices-row__remove"
                    onClick={() => {
                      setRemoveTargetId(device.id)
                    }}
                  >
                    Remove
                  </button>
                )}
              </li>
            )
          })}
        </ul>
        {devicesQuery.data?.length === 0 ? (
          <p className="placeholder-copy">No paired devices yet.</p>
        ) : null}
      </section>
    </section>
  )
}