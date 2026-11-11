import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parse } from 'yaml'

const here = dirname(fileURLToPath(import.meta.url))
const specPath = join(here, 'openapi.yaml')

const SLICE1_PATHS = new Set([
  '/health',
  '/api/libraries',
  '/api/libraries/{id}/scan',
  '/api/movies',
  '/api/playback/session',
  '/stream/{id}',
])

const SLICE2_PATHS = new Set([
  '/api/pairing/start',
  '/api/pairing/complete',
  '/api/devices',
  '/api/devices/{id}',
])

const SLICE3_PATHS = new Set([
  '/api/progress/{mediaId}',
])

const REQUIRED_SCHEMAS = new Set([
  'HealthResponse',
  'LibraryDto',
  'CreateLibraryRequest',
  'ScanSummaryDto',
  'MovieDto',
  'PlaybackSessionRequest',
  'PlaybackSessionResponse',
  'PairingStartResponse',
  'PairingCompleteRequest',
  'PairingCompleteResponse',
  'DeviceDto',
  'DeviceKind',
  'ProgressDto',
])

function loadSpec() {
  const raw = readFileSync(specPath, 'utf8')
  return parse(raw)
}

test('openapi documents Slice 1–3 routes with shared DTO schemas', () => {
  const doc = loadSpec()

  assert.equal(doc.openapi?.startsWith('3.'), true, 'OpenAPI 3.x required')
  assert.equal(doc.info?.title, 'Plix TV Media Server')
  assert.match(String(doc.info?.version ?? ''), /slice3/i)
  assert.match(String(doc.info?.description ?? ''), /127\.0\.0\.1/)
  assert.match(String(doc.info?.description ?? ''), /CORS/i)
  assert.match(String(doc.info?.description ?? ''), /any origin/i)
  assert.match(String(doc.info?.description ?? ''), /Authorization|bearer/i)
  assert.match(String(doc.info?.description ?? ''), /Slice 5.*targetDeviceId/is)
  assert.match(String(doc.info?.description ?? ''), /_plix\._tcp/)
  assert.match(String(doc.info?.description ?? ''), /PUT/i)

  const paths = new Set(Object.keys(doc.paths ?? {}))
  for (const path of SLICE1_PATHS) {
    assert.equal(paths.has(path), true, `missing path ${path}`)
  }
  for (const path of SLICE2_PATHS) {
    assert.equal(paths.has(path), true, `missing path ${path}`)
  }
  for (const path of SLICE3_PATHS) {
    assert.equal(paths.has(path), true, `missing path ${path}`)
  }
  assert.equal(
    paths.size,
    SLICE1_PATHS.size + SLICE2_PATHS.size + SLICE3_PATHS.size,
    'unexpected path set size',
  )

  const schemas = doc.components?.schemas ?? {}
  for (const name of REQUIRED_SCHEMAS) {
    assert.equal(name in schemas, true, `missing schema ${name}`)
  }

  const playbackReq = schemas.PlaybackSessionRequest
  assert.deepEqual(Object.keys(playbackReq.properties ?? {}).sort(), [
    'mediaId',
    'mediaKind',
  ])

  assert.deepEqual(Object.keys(schemas.ProgressDto?.properties ?? {}), [
    'positionMs',
  ])

  assert.deepEqual(schemas.LibraryKind?.enum?.sort(), ['movies', 'tv'])
  assert.deepEqual(schemas.DeviceKind?.enum?.sort(), ['desktop', 'phone', 'tv'])

  const progressPath = doc.paths['/api/progress/{mediaId}']
  assert.equal(typeof progressPath?.get, 'object')
  assert.equal(typeof progressPath?.put, 'object')
})
