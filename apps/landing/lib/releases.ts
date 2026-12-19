export const RELEASES_FALLBACK_URL =
  'https://github.com/pountzas/plix_tv/releases' as const

const PLIX_RELEASE_ASSET_URL_PREFIX =
  'https://github.com/pountzas/plix_tv/releases/download/' as const

const PLIX_RELEASE_PAGE_URL_PREFIX =
  'https://github.com/pountzas/plix_tv/releases/' as const

type GitHubReleaseAsset = {
  name: string
  browser_download_url: string
}

export type GitHubRelease = {
  tag_name: string
  draft: boolean
  prerelease: boolean
  html_url: string
  assets: GitHubReleaseAsset[]
}

export type DownloadAppKey = 'desktop' | 'mobile' | 'androidTv'

export type AppDownload = {
  version: string
  releasePageUrl: string
  assetUrl: string | null
}

export type DownloadsResult = Record<DownloadAppKey, AppDownload>

const TAG_PREFIXES = {
  desktop: 'desktop-v',
  mobile: 'mobile-v',
  androidTv: 'android-tv-v',
} as const satisfies Record<DownloadAppKey, string>

const DOWNLOAD_APP_ORDER: readonly DownloadAppKey[] = [
  'desktop',
  'mobile',
  'androidTv',
] as const

export function downloadHref(download: AppDownload): string {
  return download.assetUrl ?? download.releasePageUrl
}

export function createFallbackDownloads(): DownloadsResult {
  const entry: AppDownload = {
    version: '',
    releasePageUrl: RELEASES_FALLBACK_URL,
    assetUrl: null,
  }
  return {
    desktop: { ...entry },
    mobile: { ...entry },
    androidTv: { ...entry },
  }
}

function isAllowedAssetUrl(url: string): boolean {
  return url.startsWith(PLIX_RELEASE_ASSET_URL_PREFIX)
}

function parseVersion(tagName: string, prefix: string): string | null {
  if (!tagName.startsWith(prefix)) return null
  const rest = tagName.slice(prefix.length)
  const match = /^v?(\d+\.\d+\.\d+(?:[-+][\w.-]+)?)/.exec(rest)
  return match ? match[1] : null
}

function compareVersions(a: string, b: string): number {
  const normalize = (version: string): number[] =>
    (version.split(/[+-]/)[0] ?? '')
      .split('.')
      .map((part) => Number.parseInt(part, 10))

  const aParts = normalize(a)
  const bParts = normalize(b)
  const length = Math.max(aParts.length, bParts.length)

  for (let index = 0; index < length; index += 1) {
    const aPart = aParts[index] ?? 0
    const bPart = bParts[index] ?? 0
    if (aPart !== bPart) return aPart > bPart ? 1 : -1
  }
  return 0
}

function pickNewestRelease(
  releases: GitHubRelease[],
  prefix: string,
): GitHubRelease | null {
  let newest: GitHubRelease | null = null
  let newestVersion: string | null = null

  for (const candidate of releases) {
    if (candidate.draft || candidate.prerelease) continue
    const version = parseVersion(candidate.tag_name, prefix)
    if (!version) continue

    if (!newest || !newestVersion || compareVersions(version, newestVersion) > 0) {
      newest = candidate
      newestVersion = version
    }
  }

  return newest
}

function pickDesktopAsset(release: GitHubRelease): string | null {
  const allowed = release.assets.filter((asset) =>
    isAllowedAssetUrl(asset.browser_download_url),
  )
  const setup = allowed.find((asset) =>
    asset.name.toLowerCase().endsWith('-setup.exe'),
  )
  if (setup) return setup.browser_download_url

  const msi = allowed.find((asset) => asset.name.toLowerCase().endsWith('.msi'))
  if (msi) return msi.browser_download_url

  return null
}

function pickMobileAsset(release: GitHubRelease): string | null {
  const match = release.assets.find(
    (asset) =>
      isAllowedAssetUrl(asset.browser_download_url) &&
      /^plix-mobile-.+\.apk$/i.test(asset.name),
  )
  return match?.browser_download_url ?? null
}

function pickAndroidTvAsset(release: GitHubRelease): string | null {
  const match = release.assets.find(
    (asset) =>
      isAllowedAssetUrl(asset.browser_download_url) &&
      (asset.name === 'android-tv-release.apk' ||
        /^android-tv.+\.apk$/i.test(asset.name)),
  )
  return match?.browser_download_url ?? null
}

function releasePageUrl(htmlUrl: string): string {
  return htmlUrl.startsWith(PLIX_RELEASE_PAGE_URL_PREFIX)
    ? htmlUrl
    : RELEASES_FALLBACK_URL
}

function pickAssetUrl(
  app: DownloadAppKey,
  release: GitHubRelease,
): string | null {
  switch (app) {
    case 'desktop':
      return pickDesktopAsset(release)
    case 'mobile':
      return pickMobileAsset(release)
    case 'androidTv':
      return pickAndroidTvAsset(release)
    default: {
      const unhandled: never = app
      return unhandled
    }
  }
}

function missingAppDownload(): AppDownload {
  return {
    version: '',
    releasePageUrl: RELEASES_FALLBACK_URL,
    assetUrl: null,
  }
}

export function selectDownloads(releases: GitHubRelease[]): DownloadsResult {
  const result = {} as DownloadsResult

  for (const app of DOWNLOAD_APP_ORDER) {
    const prefix = TAG_PREFIXES[app]
    const release = pickNewestRelease(releases, prefix)
    if (!release) {
      result[app] = missingAppDownload()
      continue
    }

    const version = parseVersion(release.tag_name, prefix)
    result[app] = {
      version: version ?? '',
      releasePageUrl: releasePageUrl(release.html_url),
      assetUrl: pickAssetUrl(app, release),
    }
  }

  return result
}