export const RELEASES_FALLBACK_URL =
  'https://github.com/pountzas/plix_tv/releases' as const

export type GitHubReleaseAsset = {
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

export function selectDownloads(_releases: GitHubRelease[]): DownloadsResult {
  throw new Error('selectDownloads is not implemented')
}