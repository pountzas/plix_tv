import { expect, test } from 'vitest'
import { browsePlix } from './browsePlix'

test('browsePlix returns http URLs for Plix and Plix (2) on _plix._tcp, including a trailing-dot type', () => {
  const urls = browsePlix(
    [
      'Plix|192.168.1.2|9000|_other._tcp',
      'Plix (2)|192.168.1.10|8080|_plix._tcp',
      'Plix|192.168.1.11|8081|_plix._tcp.',
      'Printer|192.168.1.12|8082|_plix._tcp',
    ].join('\n'),
  )
  expect(urls).toEqual(['https://192.168.1.10:8080', 'https://192.168.1.11:8081'])
})

test('browsePlix drops a line whose port is empty, zero, or above 65535', () => {
  expect(browsePlix('Plix|192.168.1.10||_plix._tcp')).toEqual([])
  expect(browsePlix('Plix|192.168.1.10|0|_plix._tcp')).toEqual([])
  expect(browsePlix('Plix|192.168.1.10|70000|_plix._tcp')).toEqual([])
})

test('browsePlix returns no URLs when records are empty', () => {
  expect(browsePlix('')).toEqual([])
})
