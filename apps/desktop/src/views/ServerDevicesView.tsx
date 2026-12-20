import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import type { PlixClient } from '../api/types'
import {
  formatHealthLine,
  formatLocalAddress,
  serverSummaryLine,
} from './serverDevicesCopy'
import { ServerPairingPinSection } from './ServerPairingPinSection'
import { invokeErrorMessage } from '../lib/invokeErrorMessage'
import { ServerPairedDeviceRow } from './ServerPairedDeviceRow'

type ServerDevicesViewProps = {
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

  const patchAdminMutation = useMutation({
    mutationFn: ({
      deviceId,
      isAdmin,
    }: {
      deviceId: string
      isAdmin: boolean
    }) => client.patchDeviceAdmin(deviceId, isAdmin),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['devices', baseUrl] })
    },
  })

  const patchPegiMutation = useMutation({
    mutationFn: ({
      deviceId,
      maxPegi,
    }: {
      deviceId: string
      maxPegi: number | null
    }) => client.patchDeviceParentalLimit(deviceId, maxPegi),
    onSuccess: async () => {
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
  const devicePatchError =
    patchAdminMutation.isError || patchPegiMutation.isError
      ? invokeErrorMessage(
          patchAdminMutation.error ?? patchPegiMutation.error,
          'Could not update device settings',
        )
      : null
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
        <ServerPairingPinSection
          pin={pairing?.pin ?? ''}
          expiresAt={pairing?.expiresAt ?? ''}
          effectiveNowMs={effectiveNowMs}
          lanEnabled={lanEnabled}
          lanAddress={lanAddress}
          showPinDisabled={!lanEnabled}
          showPinPending={startPairingMutation.isPending}
          showPinError={startPairingMutation.isError}
          hasPin={pairing !== null}
          onShowPin={() => {
            startPairingMutation.mutate()
          }}
        />
      </section>

      <section className="server-devices-section" aria-label="Paired devices">
        <h2>Paired devices</h2>
        {devicesQuery.isError ? (
          <p role="alert">Could not load devices</p>
        ) : null}
        {devicePatchError != null ? (
          <p className="server-devices-lan-error" role="alert">
            {devicePatchError}
          </p>
        ) : null}
        <ul className="server-devices-list">
          {(devicesQuery.data ?? []).map((device) => (
            <ServerPairedDeviceRow
              key={device.id}
              device={device}
              effectiveNowMs={effectiveNowMs}
              removeConfirming={removeTargetId === device.id}
              removePending={deleteDeviceMutation.isPending}
              adminPatchPending={patchAdminMutation.isPending}
              pegiPatchPending={patchPegiMutation.isPending}
              onRequestRemove={() => {
                setRemoveTargetId(device.id)
              }}
              onConfirmRemove={() => {
                deleteDeviceMutation.mutate(device.id)
              }}
              onCancelRemove={() => {
                setRemoveTargetId(null)
              }}
              onPatchAdmin={(deviceId, isAdmin) => {
                patchPegiMutation.reset()
                patchAdminMutation.mutate({ deviceId, isAdmin })
              }}
              onPatchPegi={(deviceId, maxPegi) => {
                patchAdminMutation.reset()
                patchPegiMutation.mutate({ deviceId, maxPegi })
              }}
            />
          ))}
        </ul>
        {devicesQuery.data?.length === 0 ? (
          <p className="placeholder-copy">No paired devices yet.</p>
        ) : null}
      </section>
    </section>
  )
}