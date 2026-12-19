import type { UnpairServerError } from './settingsUnpair'

export function unpairServerFailureMessage(error: UnpairServerError): string {
  if (error.httpStatus !== null) {
    return `Server refused unpair (HTTP ${error.httpStatus}).`
  }
  return 'Could not reach the server.'
}