import type { DeviceDto, DeviceKindDto } from '../api/types'
import {
  adminStatusLabel,
  canEditPegiOnDevice,
  deviceShowsPegiLimit,
  viewerIsAdmin,
} from './deviceParental'
import { formatPegiLimitLabel } from './devicePegi'

// fallow-ignore-next-line unused-type -- Devices tab row view model
export type PairedDeviceRow = DeviceDto & {
  kindLabel: string
  isThisDevice: boolean
  adminStatusLabel: string
  pegiLimitVisible: boolean
  pegiLimitLabel: string
  pegiLimitEditable: boolean
}

export function deviceKindLabel(kind: DeviceKindDto): string {
  switch (kind) {
    case 'phone':
      return 'Phone'
    case 'tv':
      return 'Android TV app'
    case 'desktop':
      return 'Desktop'
    default: {
      const _exhaustive: never = kind
      return _exhaustive
    }
  }
}

export function pairedDeviceRows(
  devices: DeviceDto[],
  thisDeviceId: string,
  viewerIsAdminFlag: boolean = viewerIsAdmin(devices, thisDeviceId),
): PairedDeviceRow[] {
  return devices.map((device) => {
    const pegiVisible = deviceShowsPegiLimit({ isAdmin: device.isAdmin === true })
    return {
      ...device,
      kindLabel: deviceKindLabel(device.kind),
      isThisDevice: device.id === thisDeviceId,
      adminStatusLabel: adminStatusLabel(device.isAdmin === true),
      pegiLimitVisible: pegiVisible,
      pegiLimitLabel: formatPegiLimitLabel(device.maxPegi),
      pegiLimitEditable:
        pegiVisible &&
        canEditPegiOnDevice(viewerIsAdminFlag, { isAdmin: device.isAdmin === true }),
    }
  })
}