import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import {
  WATCH_PROVIDERS_V1_REPO_PATH,
  getWatchProvider,
  watchProvidersMapV1,
} from './providersMap.js'

const here = path.dirname(fileURLToPath(import.meta.url))
const packageRoot = path.resolve(here, '..')
const repoRoot = path.resolve(packageRoot, '../..')

describe('watchProvidersMapV1', () => {
  it('exports the canonical JSON path for Android TV Gradle consumers', () => {
    expect(WATCH_PROVIDERS_V1_REPO_PATH).toBe('packages/watch-providers/providers.v1.json')
    const absolute = path.join(repoRoot, WATCH_PROVIDERS_V1_REPO_PATH)
    expect(readFileSync(absolute, 'utf8')).toContain('"schemaVersion": 1')
  })

  it('loads the same provider entries as providers.v1.json (no drift)', () => {
    const fromDisk = JSON.parse(
      readFileSync(path.join(packageRoot, 'providers.v1.json'), 'utf8'),
    ) as typeof watchProvidersMapV1
    expect(watchProvidersMapV1).toEqual(fromDisk)
  })

  it('covers launch-capable Greek operator and global streaming entries from the issue spec', () => {
    const requiredIds = [
      8, // Netflix
      337, // Disney+
      119, // Prime Video
      1899, // Max
      350, // Apple TV+
      192, // YouTube
      1063, // ERTFLIX (GR TMDB id)
      688, // Vodafone TV (GR)
      447, // Nova (GR)
    ]
    for (const id of requiredIds) {
      expect(getWatchProvider(id), `missing provider ${id}`).toBeDefined()
    }
    expect(getWatchProvider(1063)?.packages.phone).toBe('com.ertflix.app')
    expect(getWatchProvider(688)?.packageVerificationNote).toBeUndefined()
    expect(getWatchProvider(999_001)?.packageVerificationNote).toMatch(/device/i)
  })
})