import type { DeviceDto } from '../api/types'

export function pickTv(
  devices: DeviceDto[],
  selectedId?: string,
): DeviceDto | undefined {
  const tvs = devices.filter((device) => device.kind === 'tv')
  if (selectedId !== undefined && selectedId !== '') {
    const chosen = tvs.find((device) => device.id === selectedId)
    if (chosen !== undefined) {
      return chosen
    }
  }
  if (tvs.length === 1) {
    return tvs[0]
  }
  return undefined
}
