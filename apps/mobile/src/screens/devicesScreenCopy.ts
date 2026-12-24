export const DEVICES_SCREEN_SUBTITLE = 'Everything paired with your Plix server'

export const AGE_LIMIT_LABEL = 'Age limit'

export const devicesPegiUpdateFailedMessage =
  'Could not update the age limit. Check your connection and try again.'

export const pairAnotherDeviceInstructions =
  'On the PC, open Server & devices and enter the 6-digit PIN on the new device. ' +
  'To set up a Samsung or LG TV, open Set up a TV and scan the QR on the TV.'

export function devicesAdminFootnote(viewerIsAdmin: boolean): string {
  const base =
    'Admin status is changed on the PC. Non-admin devices see their limit but cannot change it.'
  if (viewerIsAdmin) {
    return `${base} You are an admin on this phone, so you can set age limits on non-admin devices.`
  }
  return base
}