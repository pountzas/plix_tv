import { useState } from 'react'
import type { DeviceDto } from '../api/types'
import {
  deviceKindLabel,
  formatDeviceLastSeen,
} from './serverDevicesCopy'
import {
  devicePegiAccessLabel,
  PEGI_LIMIT_OPTIONS,
  pegiFromSelectValue,
  pegiLimitOptionLabel,
  pegiSelectValue,
} from './deviceParental'

type PendingAdmin = {
  deviceId: string
  nextIsAdmin: boolean
}

type PendingPegi = {
  deviceId: string
  nextMaxPegi: number | null
}

type ServerPairedDeviceRowProps = {
  device: DeviceDto
  effectiveNowMs: number
  removeConfirming: boolean
  removePending: boolean
  adminPatchPending: boolean
  pegiPatchPending: boolean
  onRequestRemove: () => void
  onConfirmRemove: () => void
  onCancelRemove: () => void
  onPatchAdmin: (deviceId: string, isAdmin: boolean) => void
  onPatchPegi: (deviceId: string, maxPegi: number | null) => void
}

export function ServerPairedDeviceRow({
  device,
  effectiveNowMs,
  removeConfirming,
  removePending,
  adminPatchPending,
  pegiPatchPending,
  onRequestRemove,
  onConfirmRemove,
  onCancelRemove,
  onPatchAdmin,
  onPatchPegi,
}: ServerPairedDeviceRowProps) {
  const [pendingAdmin, setPendingAdmin] = useState<PendingAdmin | null>(null)
  const [pendingPegi, setPendingPegi] = useState<PendingPegi | null>(null)

  const lastSeen = formatDeviceLastSeen(device.lastSeenAt, effectiveNowMs)
  const isAdmin = device.isAdmin
  const pegiLabel = devicePegiAccessLabel(isAdmin, device.maxPegi)
  const selectValue =
    pendingPegi?.deviceId === device.id
      ? pegiSelectValue(pendingPegi.nextMaxPegi)
      : pegiSelectValue(device.maxPegi)

  const confirmingAdmin = pendingAdmin?.deviceId === device.id
  const confirmingPegi = pendingPegi?.deviceId === device.id
  const adminChecked = confirmingAdmin ? pendingAdmin.nextIsAdmin : isAdmin
  const showPegiPicker = !isAdmin && !confirmingAdmin
  const showAdminNoLimit = isAdmin && !confirmingAdmin

  return (
    <li className="server-devices-row">
      <div className="server-devices-row__main">
        <span className="server-devices-row__name">{device.name}</span>
        <span className="server-devices-row__meta">
          {deviceKindLabel(device.kind)} · Paired · {lastSeen}
        </span>
      </div>
      <div className="server-devices-row__controls">
        <label className="server-devices-row__admin">
          <input
            type="checkbox"
            checked={adminChecked}
            disabled={adminPatchPending}
            aria-label={`Admin for ${device.name}`}
            onChange={() => {
              if (confirmingAdmin) {
                setPendingAdmin(null)
                return
              }
              setPendingPegi(null)
              setPendingAdmin({
                deviceId: device.id,
                nextIsAdmin: !isAdmin,
              })
            }}
          />{' '}
          Admin
        </label>
        {confirmingAdmin ? (
          <span className="server-devices-row__confirm">
            <button
              type="button"
              onClick={() => {
                const next = pendingAdmin.nextIsAdmin
                setPendingAdmin(null)
                onPatchAdmin(device.id, next)
              }}
              disabled={adminPatchPending}
            >
              Confirm admin
            </button>
            <button
              type="button"
              onClick={() => {
                setPendingAdmin(null)
              }}
            >
              Cancel
            </button>
          </span>
        ) : null}
        {showAdminNoLimit ? (
          <p className="server-devices-row__pegi-static">{pegiLabel}</p>
        ) : null}
        {showPegiPicker ? (
          <label className="server-devices-row__pegi">
            PEGI{' '}
            <select
              value={selectValue}
              disabled={pegiPatchPending || confirmingPegi}
              aria-label={`PEGI limit for ${device.name}`}
              onChange={(event) => {
                const nextMaxPegi = pegiFromSelectValue(event.target.value)
                setPendingAdmin(null)
                setPendingPegi({
                  deviceId: device.id,
                  nextMaxPegi,
                })
              }}
            >
              {PEGI_LIMIT_OPTIONS.map((option) => (
                <option
                  key={option ?? 'none'}
                  value={pegiSelectValue(option)}
                >
                  {pegiLimitOptionLabel(option)}
                </option>
              ))}
            </select>
          </label>
        ) : null}
        {confirmingPegi ? (
          <span className="server-devices-row__confirm">
            <button
              type="button"
              onClick={() => {
                const next = pendingPegi.nextMaxPegi
                setPendingPegi(null)
                onPatchPegi(device.id, next)
              }}
              disabled={pegiPatchPending}
            >
              Confirm PEGI
            </button>
            <button
              type="button"
              onClick={() => {
                setPendingPegi(null)
              }}
            >
              Cancel
            </button>
          </span>
        ) : null}
      </div>
      {removeConfirming ? (
        <span className="server-devices-row__confirm">
          <button
            type="button"
            onClick={onConfirmRemove}
            disabled={removePending}
          >
            Confirm remove
          </button>
          <button type="button" onClick={onCancelRemove}>
            Cancel
          </button>
        </span>
      ) : (
        <button
          type="button"
          className="server-devices-row__remove"
          onClick={onRequestRemove}
        >
          Remove
        </button>
      )}
    </li>
  )
}