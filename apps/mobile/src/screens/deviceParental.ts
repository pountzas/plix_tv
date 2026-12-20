import type { DeviceDto } from '../api/types'

export function viewerIsAdmin(
  devices: Pick<DeviceDto, 'id' | 'isAdmin'>[],
  thisDeviceId: string,
): boolean {
  const self = devices.find((device) => device.id === thisDeviceId)
  return self?.isAdmin === true
}

export function adminStatusLabel(isAdmin: boolean): string {
  return isAdmin ? 'Admin' : 'Not admin'
}

/** Admin phones may change limits on non-admin devices only. */
export function canEditPegiOnDevice(
  viewerIsAdminFlag: boolean,
  target: Pick<DeviceDto, 'isAdmin'>,
): boolean {
  if (!viewerIsAdminFlag) {
    return false
  }
  return target.isAdmin !== true
}

export function deviceShowsPegiLimit(target: Pick<DeviceDto, 'isAdmin'>): boolean {
  return target.isAdmin !== true
}