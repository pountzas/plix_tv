import { describe, expect, test } from 'vitest'
import { ServerUrlSelection } from './serverUrlSelection'

describe('ServerUrlSelection', () => {
  test('manual entry locks out discovery', () => {
    const selection = new ServerUrlSelection('https://a:32400')
    selection.onManual('https://b:32400')
    selection.onDiscovered('https://c:32400', 'C')
    expect(selection.url).toBe('https://b:32400')
    expect(selection.manual).toBe(true)
  })

  test('pairing flag blocks manual changes', () => {
    const selection = new ServerUrlSelection('https://a:32400')
    selection.beginPairing()
    selection.onManual('https://b:32400')
    expect(selection.url).toBe('https://a:32400')
    selection.pairingFailed()
    selection.onManual('https://b:32400')
    expect(selection.url).toBe('https://b:32400')
  })
})