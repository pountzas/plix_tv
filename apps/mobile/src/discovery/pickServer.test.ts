import { expect, test } from 'vitest'
import { PLIX_SERVICE_TYPE, discoverServerUrl, pickServer } from './pickServer'

test('pickServer returns the first _plix._tcp service, including a renamed instance', () => {
  const server = pickServer([
    { name: 'Plix', host: '192.168.1.2', port: 9000, serviceType: '_other._tcp' },
    { name: 'Plix (2)', host: '192.168.1.10', port: 8080, serviceType: '_plix._tcp' },
    { name: 'Plix', host: '192.168.1.11', port: 8081, serviceType: '_plix._tcp' },
  ])
  expect(server).toEqual({
    name: 'Plix (2)',
    host: '192.168.1.10',
    port: 8080,
    serviceType: '_plix._tcp',
  })
})

test('pickServer is undefined when no Plix service has the Bonjour type', () => {
  expect(
    pickServer([{ name: 'Plix', host: '192.168.1.2', port: 9000, serviceType: '_other._tcp' }]),
  ).toBeUndefined()
})

test('PLIX_SERVICE_TYPE is the Bonjour type for Plix', () => {
  expect(PLIX_SERVICE_TYPE).toBe('_plix._tcp')
})

test('discoverServerUrl uses the picked Plix service', async () => {
  const url = await discoverServerUrl(async () => [
    { name: 'Plix (2)', host: '192.168.1.10', port: 8080, serviceType: '_plix._tcp' },
  ])
  expect(url).toBe('https://192.168.1.10:8080')
})
