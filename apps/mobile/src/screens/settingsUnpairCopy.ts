import { PlixHttpError } from '../api/types'
import { UnpairServerError } from '../pairing/pairingStore'

export const UNPAIR_GENERIC_FAILURE =
  "Couldn't remove the saved token. Try again."

export function unpairServerFailureMessage(error: UnpairServerError): string {
  if (error.httpStatus !== null) {
    return `Server refused unpair (HTTP ${error.httpStatus}).`
  }
  return 'Could not reach the server.'
}
