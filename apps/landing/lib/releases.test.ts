// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  RELEASES_FALLBACK_URL,
  selectDownloads,
  type GitHubRelease,
} from './releases'

vi.mock('server-only', () => ({}))

function release(
  tagName: string,
  options: Partial<Omit<GitHubRelease, 'tag_name'>> = {},
): GitHubRelease {
  const tag_name = tagName
  return {
    tag_name,
    draft: false,
    prerelease: false,
    html_url: `https://github.com/pountzas/plix_tv/releases/tag/${tag_name}`,
    assets: [],
    ...options,
  }
}

function plixAsset(tagName: string, fileName: string): GitHubRelease['assets'][number] {
  return {
    name: fileName,
    browser_download_url: `https://github.com/pountzas/plix_tv/releases/download/${tagName}/${fileName}`,
  }
}

describe('selectDownloads', () => {
  it('picks the newest stable release per tag prefix independently', () => {
    const releases = [
      release('android-tv-v0.7.0', {
        assets: [plixAsset('android-tv-v0.7.0', 'android-tv-release.apk')],
      }),
      release('desktop-v0.4.0', {
        assets: [plixAsset('desktop-v0.4.0', 'Plix.TV-setup.exe')],
      }),
      release('desktop-v0.3.0'),
      release('mobile-v1.3.0', {
        assets: [plixAsset('mobile-v1.3.0', 'plix-mobile-1.3.0.apk')],
      }),
      release('mobile-v1.2.0', {
        assets: [plixAsset('mobile-v1.2.0', 'plix-mobile-1.2.0.apk')],
      }),
    ]

    const result = selectDownloads(releases)

    expect(result.androidTv.version).toBe('0.7.0')
    expect(result.desktop.version).toBe('0.4.0')
    expect(result.mobile.version).toBe('1.3.0')
    expect(result.androidTv.releasePageUrl).toContain('android-tv-v0.7.0')
    expect(result.desktop.assetUrl).toContain('Plix.TV-setup.exe')
    expect(result.mobile.assetUrl).toContain('plix-mobile-1.3.0.apk')
  })

  it('ignores draft and prerelease tags when picking newest', () => {
    const releases = [
      release('desktop-v9.9.9', { prerelease: true }),
      release('desktop-v0.5.0', { draft: true }),
      release('desktop-v0.4.0', {
        assets: [plixAsset('desktop-v0.4.0', 'app-setup.exe')],
      }),
    ]

    const result = selectDownloads(releases)

    expect(result.desktop.version).toBe('0.4.0')
  })

  it('returns null assetUrl when the newest desktop release has no installer', () => {
    const releases = [
      release('desktop-v0.4.0', { assets: [] }),
      release('mobile-v1.0.0', {
        assets: [plixAsset('mobile-v1.0.0', 'plix-mobile-1.0.0.apk')],
      }),
      release('android-tv-v0.6.0', {
        assets: [plixAsset('android-tv-v0.6.0', 'android-tv-release.apk')],
      }),
    ]

    const result = selectDownloads(releases)

    expect(result.desktop.assetUrl).toBeNull()
    expect(result.desktop.releasePageUrl).toBe(
      'https://github.com/pountzas/plix_tv/releases/tag/desktop-v0.4.0',
    )
    expect(result.mobile.assetUrl).not.toBeNull()
    expect(result.androidTv.assetUrl).not.toBeNull()
  })

  it('rejects asset URLs outside the plix_tv releases download host', () => {
    const releases = [
      release('desktop-v0.4.0', {
        assets: [
          {
            name: 'evil-setup.exe',
            browser_download_url:
              'https://evil.example.com/releases/download/desktop-v0.4.0/evil-setup.exe',
          },
        ],
      }),
    ]

    const result = selectDownloads(releases)

    expect(result.desktop.assetUrl).toBeNull()
  })

  it('picks a newer desktop minor.patch when an older tag appears first in the list', () => {
    const releases = [
      release('desktop-v0.3.0', {
        assets: [plixAsset('desktop-v0.3.0', 'Plix.TV-setup.exe')],
      }),
      release('desktop-v0.4.0', {
        assets: [plixAsset('desktop-v0.4.0', 'Plix.TV-setup.exe')],
      }),
    ]

    const result = selectDownloads(releases)

    expect(result.desktop.version).toBe('0.4.0')
    expect(result.desktop.releasePageUrl).toContain('desktop-v0.4.0')
  })

  it('rejects release page URLs outside the plix_tv releases path', () => {
    const releases = [
      release('desktop-v0.4.0', {
        html_url: 'https://evil.example.com/phish',
        assets: [plixAsset('desktop-v0.4.0', 'Plix.TV-setup.exe')],
      }),
    ]

    const result = selectDownloads(releases)

    expect(result.desktop.releasePageUrl).toBe(RELEASES_FALLBACK_URL)
    expect(result.desktop.assetUrl).toContain('Plix.TV-setup.exe')
  })

  it('matches desktop installers by -setup.exe or .msi suffix', () => {
    const withMsi = selectDownloads([
      release('desktop-v0.4.0', {
        assets: [plixAsset('desktop-v0.4.0', 'Plix.TV_0.4.0_x64.msi')],
      }),
    ])
    expect(withMsi.desktop.assetUrl).toContain('.msi')

    const prefersSetup = selectDownloads([
      release('desktop-v0.4.0', {
        assets: [
          plixAsset('desktop-v0.4.0', 'Plix.TV_0.4.0_x64.msi'),
          plixAsset('desktop-v0.4.0', 'Plix.TV-setup.exe'),
        ],
      }),
    ])
    expect(prefersSetup.desktop.assetUrl).toContain('-setup.exe')
  })
})

describe('getDownloads', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.resetModules()
  })

  async function loadGetDownloads() {
    const mod = await import('./get-downloads.ts')
    return mod.getDownloads
  }

  it('returns fallback release links when fetch fails', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockRejectedValue(new Error('network down')),
    )

    const getDownloads = await loadGetDownloads()
    const result = await getDownloads()

    for (const key of ['desktop', 'mobile', 'androidTv'] as const) {
      expect(result[key].releasePageUrl).toBe(RELEASES_FALLBACK_URL)
      expect(result[key].assetUrl).toBeNull()
    }
  })

  it('returns fallback release links when fetch times out', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation((_url: string, init?: RequestInit) => {
        return new Promise((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => {
            reject(new DOMException('Aborted', 'AbortError'))
          })
        })
      }),
    )

    const getDownloads = await loadGetDownloads()
    const result = await getDownloads()

    expect(result.desktop.releasePageUrl).toBe(RELEASES_FALLBACK_URL)
    expect(result.mobile.releasePageUrl).toBe(RELEASES_FALLBACK_URL)
    expect(result.androidTv.releasePageUrl).toBe(RELEASES_FALLBACK_URL)
  })

  it('returns fallback release links on GitHub rate limit (403)', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: false,
        status: 403,
        json: async () => ({}),
      }),
    )

    const getDownloads = await loadGetDownloads()
    const result = await getDownloads()

    expect(result.desktop.releasePageUrl).toBe(RELEASES_FALLBACK_URL)
    expect(result.mobile.releasePageUrl).toBe(RELEASES_FALLBACK_URL)
    expect(result.androidTv.releasePageUrl).toBe(RELEASES_FALLBACK_URL)
  })

  it('passes release JSON through selectDownloads on success', async () => {
    const payload = [
      release('mobile-v2.0.0', {
        assets: [plixAsset('mobile-v2.0.0', 'plix-mobile-2.0.0.apk')],
      }),
    ]
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => payload,
      }),
    )

    const getDownloads = await loadGetDownloads()
    const result = await getDownloads()

    expect(result.mobile.version).toBe('2.0.0')
    expect(result.mobile.assetUrl).toContain('plix-mobile-2.0.0.apk')
    expect(vi.mocked(fetch)).toHaveBeenCalledWith(
      'https://api.github.com/repos/pountzas/plix_tv/releases?per_page=100',
      expect.objectContaining({
        next: { revalidate: 3600 },
      }),
    )
  })
})