import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import {
  WATCH_PROVIDERS_V1_REPO_PATH,
  getWatchProvider,
  watchProvidersMapV1,
  watchProvidersPending,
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

  it('covers TMDB-keyed global streamers and Greek launch-only pending entries from the issue spec', () => {
    const requiredIds = [
      8, // Netflix
      337, // Disney+
      119, // Prime Video
      1899, // Max (HBO Max on TMDB GR)
      350, // Apple TV
      192, // YouTube (global id; used when TMDB lists it on a title)
    ]
    for (const id of requiredIds) {
      expect(getWatchProvider(id), `missing provider ${id}`).toBeDefined()
    }

    const providerKeys = Object.keys(watchProvidersMapV1.providers)
    expect(providerKeys.some((key) => key.startsWith('999'))).toBe(false)

    const pendingNames = watchProvidersPending.map((entry) => entry.name)
    expect(pendingNames).toEqual(
      expect.arrayContaining(['ERTFLIX', 'Vodafone TV', 'Nova', 'Cosmote TV', 'EON TV']),
    )

    const cosmote = watchProvidersPending.find((entry) => entry.name === 'Cosmote TV')
    const eon = watchProvidersPending.find((entry) => entry.name === 'EON TV')
    expect(cosmote?.packageVerificationNote).toMatch(/device/i)
    expect(eon?.packageVerificationNote).toMatch(/device/i)

    const apple = getWatchProvider(350)
    expect(apple?.packages.phone).toBeUndefined()
    expect(apple?.packageVerificationNote).toMatch(/phone/i)
  })
})