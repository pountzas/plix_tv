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

const REQUIRED_SCHEMAS = new Set([
  'HealthResponse',
  'LibraryDto',
  'CreateLibraryRequest',
  'ScanSummaryDto',
  'MovieDto',
  'PlaybackSessionRequest',
  'PlaybackSessionResponse',
])

function loadSpec() {
  const raw = readFileSync(specPath, 'utf8')
  return parse(raw)
}

test('openapi documents every Slice 1 route with shared DTO schemas', () => {
  const doc = loadSpec()

  assert.equal(doc.openapi?.startsWith('3.'), true, 'OpenAPI 3.x required')
  assert.equal(doc.info?.title, 'Plix TV Media Server')
  assert.match(String(doc.info?.description ?? ''), /127\.0\.0\.1/)
  assert.match(String(doc.info?.description ?? ''), /Slice 2.*pairing/is)
  assert.match(String(doc.info?.description ?? ''), /Slice 5.*targetDeviceId/is)

  const paths = new Set(Object.keys(doc.paths ?? {}))
  for (const path of SLICE1_PATHS) {
    assert.equal(paths.has(path), true, `missing path ${path}`)
  }
  assert.equal(paths.size, SLICE1_PATHS.size, 'unexpected extra paths in Slice 1 spec')

  const schemas = doc.components?.schemas ?? {}
  for (const name of REQUIRED_SCHEMAS) {
    assert.equal(name in schemas, true, `missing schema ${name}`)
  }

  const playbackReq = schemas.PlaybackSessionRequest
  assert.deepEqual(Object.keys(playbackReq.properties ?? {}).sort(), [
    'mediaId',
    'mediaKind',
  ])

  assert.deepEqual(schemas.LibraryKind?.enum?.sort(), ['movies', 'tv'])
})
