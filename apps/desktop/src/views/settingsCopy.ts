export function formatDesktopAboutVersion(
  appVersion: string,
  apiVersion: string,
): string {
  return `Plix TV desktop ${appVersion} · API ${apiVersion}`
}

export function tmdbConfiguredLabel(configured: boolean): string {
  return configured ? 'Configured' : 'Not configured'
}