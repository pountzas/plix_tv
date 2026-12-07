import { resolveWatchHandoff, type WatchHandoffResult } from '@plix/watch-providers'

type OpenUrl = (url: string) => Promise<boolean>

type WatchHandoffPrompt = {
  title: string
  message: string
  openHomepageLabel?: string
}

export function urlFromWatchHandoff(result: WatchHandoffResult): string | null {
  switch (result.kind) {
    case 'titleLink':
    case 'tmdbWatchUrl':
    case 'homepage':
      return result.url
    case 'launchApp':
    case 'notInstalled':
    case 'unavailable':
      return null
    default: {
      const _exhaustive: never = result
      return _exhaustive
    }
  }
}

export function watchHandoffPrompt(
  providerName: string,
  result: WatchHandoffResult,
): WatchHandoffPrompt | null {
  switch (result.kind) {
    case 'unavailable':
      return {
        title: providerName,
        message: 'This provider is not available from Plix on this device yet.',
      }
    case 'notInstalled':
      return {
        title: `${providerName} is not installed`,
        message: 'Install the official app or open the website to watch there.',
        openHomepageLabel: 'Open website',
      }
    case 'launchApp':
      return {
        title: providerName,
        message: 'Open the official app on your TV to continue.',
      }
    case 'titleLink':
    case 'tmdbWatchUrl':
    case 'homepage':
      return null
    default: {
      const _exhaustive: never = result
      return _exhaustive
    }
  }
}

export async function openWatchHandoff(input: {
  providerId: number
  providerName: string
  tmdbWatchUrl?: string | null
  serviceTitleId?: string
  openUrl: OpenUrl
  onPrompt: (prompt: WatchHandoffPrompt, homepageUrl?: string) => void
}): Promise<void> {
  const result = resolveWatchHandoff({
    providerId: input.providerId,
    platform: 'phone',
    tmdbWatchUrl: input.tmdbWatchUrl ?? undefined,
    serviceTitleId: input.serviceTitleId,
    isPackageInstalled: true,
  })

  const url = urlFromWatchHandoff(result)
  if (url !== null) {
    const opened = await input.openUrl(url)
    if (!opened) {
      input.onPrompt({
        title: input.providerName,
        message: 'Could not open the link. Try again or use JustWatch.',
      })
    }
    return
  }

  const prompt = watchHandoffPrompt(input.providerName, result)
  if (prompt !== null) {
    const homepage =
      result.kind === 'notInstalled' ? (result.homepage ?? undefined) : undefined
    input.onPrompt(prompt, homepage)
    return
  }

  input.onPrompt({
    title: input.providerName,
    message: 'Could not open this provider. Try JustWatch instead.',
  })
}