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

export async function getDownloads(): Promise<DownloadsResult> {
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