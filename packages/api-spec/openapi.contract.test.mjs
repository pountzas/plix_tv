import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parse } from 'yaml'

const here = dirname(fileURLToPath(import.meta.url))
const specPath = join(here, 'openapi.yaml')

const REQUIRED_PATHS = new Set([
  '/health',
  '/api/libraries',
  '/api/libraries/{id}',
  '/api/libraries/{id}/scan',
  '/api/movies',
  '/api/movies/{id}',
  '/api/movies/{id}/versions',
  '/api/movies/{id}/watch-providers',
  '/api/shows',
  '/api/shows/{id}',
  '/api/shows/{id}/watch-providers',
  '/api/shows/{id}/episodes',
  '/api/music/artists',
  '/api/music/albums',
  '/api/music/tracks',
  '/api/memories',
  '/api/greek-free-tv/channels',
  '/api/greek-free-tv/player-selector-config',
  '/api/playback/session',
  '/api/playback/session/{sessionId}',
  '/api/playback/{sessionId}/command',
  '/api/playback/{sessionId}/position',
  '/api/progress/{mediaId}',
  '/api/continue-watching',
  '/api/episodes/{id}',
  '/api/episodes/{id}/versions',
  '/api/episodes/{id}/next',
  '/stream/{id}',
  '/thumbnails/{id}',
  '/transcode/{sessionId}/master.m3u8',
  '/transcode/{sessionId}/{segment}',
  '/api/pairing/start',
  '/api/pairing/complete',
  '/api/server',
  '/api/devices',
  '/api/devices/{id}',
  '/api/devices/{id}/events',
  '/api/devices/{id}/events/poll',
  '/api/media-access',
  '/api/devices/{id}/capabilities',
  '/api/updates/{app}',
  '/updates/{app}/{fileName}',
])

const REQUIRED_SCHEMAS = new Set([
  'HealthResponse',
  'ServerInfoResponse',
  'LibraryDto',
  'LibraryKind',
  'MemoryItemDto',
  'MemoryMediaKind',
  'CreateLibraryRequest',
  'GreekFreeTvChannelDto',
  'GreekFreeTvPlayerSelectorConfigDto',
  'GreekFreeTvPlayerSelectorChannelDto',
  'PatchLibraryRequest',
  'PutLibraryRequest',
  'ScanSummaryDto',
  'LastScanDto',
  'LibraryScanStatusDto',
  'MovieDto',
  'MovieDetailDto',
  'WatchProvidersDto',
  'WatchProviderDto',
  'EpisodeDetailDto',
  'VideoSummaryDto',
  'AudioTrackDto',
  'SubtitleTrackDto',
  'MediaVersionDto',
  'ShowDto',
  'EpisodeDto',
  'PlaybackSessionRequest',
  'PlaybackSessionResponse',
  'PairingStartResponse',
  'PairingCompleteRequest',
  'PairingCompleteResponse',
  'DeviceDto',
  'DeviceKind',
  'ProgressDto',
  'ProgressWriteDto',
  'ContinueWatchingItemDto',
  'UpdateManifestDto',
  'MediaAccessResponse',
  'DeviceEventsPollResponse',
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
  for (const path of REQUIRED_PATHS) {
    assert.equal(paths.has(path), true, `missing path ${path}`)
  }
  assert.equal(paths.size, REQUIRED_PATHS.size, 'unexpected path set size')

  const schemas = doc.components?.schemas ?? {}
  for (const name of REQUIRED_SCHEMAS) {
    assert.equal(name in schemas, true, `missing schema ${name}`)
  }

  const playbackReq = schemas.PlaybackSessionRequest
  assert.deepEqual(Object.keys(playbackReq.properties ?? {}).sort(), [
    'clientCapabilities',
    'mediaId',
    'mediaKind',
    'targetDeviceId',
  ])

  assert.deepEqual(Object.keys(schemas.ProgressDto?.properties ?? {}), [
    'positionMs',
  ])

  assert.deepEqual(Object.keys(schemas.ShowDto?.properties ?? {}).sort(), [
    'episodeCount',
    'id',
    'libraryId',
    'posterUrl',
    'seasonCount',
    'title',
  ])
  assert.deepEqual(schemas.ShowDto.required?.sort(), [
    'episodeCount',
    'id',
    'libraryId',
    'posterUrl',
    'seasonCount',
    'title',
  ])
  assert.deepEqual(Object.keys(schemas.SeasonSummaryDto?.properties ?? {}).sort(), [
    'episodeCount',
    'expectedEpisodeCount',
    'seasonNumber',
  ])
  assert.deepEqual(Object.keys(schemas.EpisodeDto?.properties ?? {}).sort(), [
    'durationMs',
    'episodeNumber',
    'id',
    'missing',
    'progressMode',
    'progressMs',
    'seasonNumber',
    'title',
    'watched',
  ])
  assert.deepEqual(schemas.EpisodeDto.required?.sort(), [
    'durationMs',
    'episodeNumber',
    'id',
    'missing',
    'seasonNumber',
    'title',
    'watched',
  ])
  assert.deepEqual(Object.keys(schemas.ProgressWriteDto?.properties ?? {}).sort(), [
    'durationMs',
    'opened',
    'positionMs',
    'watched',
  ])

  assert.deepEqual(schemas.LibraryKind?.enum?.sort(), [
    'greekFreeTv',
    'memories',
    'movies',
    'music',
    'tv',
  ])
  const putLibrary = schemas.PutLibraryRequest
  assert.deepEqual(putLibrary.required?.sort(), ['enabledChannels'])
  assert.equal(putLibrary.properties?.enabledChannels?.minItems, 1)
  assert.deepEqual(
    putLibrary.properties?.enabledChannels?.items?.enum?.sort(),
    ['alpha', 'ant1', 'ertflix', 'mega', 'open', 'skai', 'star'],
  )
  assert.deepEqual(schemas.DeviceKind?.enum?.sort(), ['desktop', 'phone', 'tv'])

  const progressPath = doc.paths['/api/progress/{mediaId}']
  assert.equal(typeof progressPath?.get, 'object')
  assert.equal(typeof progressPath?.put, 'object')
})
