import { expect, test } from 'vitest'
import { PLIX_SERVICE_TYPE, pickServer } from './pickServer'

test('pickServer returns the first service named Plix', () => {
  const server = pickServer([
    { name: 'Other', host: '192.168.1.2', port: 9000 },
    { name: 'Plix', host: '192.168.1.10', port: 8080 },
    { name: 'Plix', host: '192.168.1.11', port: 8081 },
  ])
  expect(server).toEqual({ name: 'Plix', host: '192.168.1.10', port: 8080 })
})

test('pickServer is undefined when no service is named Plix', () => {
  expect(pickServer([{ name: 'Other', host: '192.168.1.2', port: 9000 }])).toBeUndefined()
})

test('PLIX_SERVICE_TYPE is the Bonjour type for Plix', () => {
  expect(PLIX_SERVICE_TYPE).toBe('_plix._tcp')
})
