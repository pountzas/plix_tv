import type { DeviceDto } from '../api/types'

export function pickTv(devices: DeviceDto[]): DeviceDto | undefined {
  return devices.find((device) => device.kind === 'tv')
}
