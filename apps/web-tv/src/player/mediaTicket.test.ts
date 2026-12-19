import { describe, expect, test } from 'vitest'
import { appendAccessTicket } from './mediaTicket'

describe('mediaTicket', () => {
  test('appendAccessTicket adds query param', () => {
    expect(appendAccessTicket('https://host/stream/a', 'tok')).toBe(
      'https://host/stream/a?accessTicket=tok',
    )
    expect(
      appendAccessTicket('https://host/stream/a?foo=1', 'tok'),
    ).toBe('https://host/stream/a?foo=1&accessTicket=tok')
  })
})