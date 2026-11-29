import { expect, test } from 'vitest'
import { PlixHttpError } from '../api/types'
import { UnpairServerError } from '../pairing/pairingStore'
import {
  UNPAIR_GENERIC_FAILURE,
  unpairServerFailureMessage,
} from './settingsUnpairCopy'

test('unpairServerFailureMessage includes HTTP status for PlixHttpError', () => {
  const err = new UnpairServerError(new PlixHttpError(403))
  expect(unpairServerFailureMessage(err)).toBe('Server refused unpair (HTTP 403).')
})

test('unpairServerFailureMessage uses reachability copy when status is unknown', () => {
  const err = new UnpairServerError(new Error('fetch failed'))
  expect(unpairServerFailureMessage(err)).toBe('Could not reach the server.')
})

test('UNPAIR_GENERIC_FAILURE is stable copy for unexpected errors', () => {
  expect(UNPAIR_GENERIC_FAILURE).toContain('Try again')
})