import 'server-only'

import {
  createFallbackDownloads,
  selectDownloads,
  type DownloadsResult,
  type GitHubRelease,
} from './releases'

const GITHUB_RELEASES_URL =
  'https://api.github.com/repos/pountzas/plix_tv/releases?per_page=100'

const FETCH_TIMEOUT_MS = 2_000

/** Set only for local PR screenshot capture (`LANDING_DOWNLOAD_FIXTURE=windows-fallback`). */
function screenshotFixtureDownloads(): DownloadsResult | null {
  if (process.env.LANDING_DOWNLOAD_FIXTURE !== 'windows-fallback') {
    return null
  }

  return selectDownloads([
    {
      tag_name: 'desktop-v0.4.0',
      draft: false,
      prerelease: false,
      html_url:
        'https://github.com/pountzas/plix_tv/releases/tag/desktop-v0.4.0',
      assets: [],
    },
    {
      tag_name: 'mobile-v1.2.0',
      draft: false,
      prerelease: false,
      html_url:
        'https://github.com/pountzas/plix_tv/releases/tag/mobile-v1.2.0',
      assets: [
        {
          name: 'plix-mobile-1.2.0.apk',
          browser_download_url:
            'https://github.com/pountzas/plix_tv/releases/download/mobile-v1.2.0/plix-mobile-1.2.0.apk',
        },
      ],
    },
    {
      tag_name: 'android-tv-v0.6.0',
      draft: false,
      prerelease: false,
      html_url:
        'https://github.com/pountzas/plix_tv/releases/tag/android-tv-v0.6.0',
      assets: [
        {
          name: 'android-tv-release.apk',
          browser_download_url:
            'https://github.com/pountzas/plix_tv/releases/download/android-tv-v0.6.0/android-tv-release.apk',
        },
      ],
    },
  ])
}

export async function getDownloads(): Promise<DownloadsResult> {
  const fixture = screenshotFixtureDownloads()
  if (fixture) {
    return fixture
  }
  const controller = new AbortController()
  const timeoutId = setTimeout(() => {
    controller.abort()
  }, FETCH_TIMEOUT_MS)

  try {
    const response = await fetch(GITHUB_RELEASES_URL, {
      signal: controller.signal,
      headers: {
        Accept: 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2022-11-28',
      },
      next: { revalidate: 3600 },
    })

    if (!response.ok) {
      return createFallbackDownloads()
    }

    const payload: unknown = await response.json()
    if (!Array.isArray(payload)) {
      return createFallbackDownloads()
    }

    return selectDownloads(payload as GitHubRelease[])
  } catch {
    return createFallbackDownloads()
  } finally {
    clearTimeout(timeoutId)
  }
}