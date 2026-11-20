import type { DeviceDto, DeviceKindDto } from '../api/types'

export type PairedDeviceRow = DeviceDto & {
  kindLabel: string
  isThisDevice: boolean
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
): PairedDeviceRow[] {
  return devices.map((device) => ({
    ...device,
    kindLabel: deviceKindLabel(device.kind),
    isThisDevice: device.id === thisDeviceId,
  }))
}