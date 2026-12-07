export type WatchPlatform = 'phone' | 'desktop' | 'tv'

export type WatchHandoffResult =
  | { kind: 'titleLink'; url: string }
  | { kind: 'tmdbWatchUrl'; url: string }
  | { kind: 'homepage'; url: string }
  | { kind: 'launchApp'; packageName: string; searchTitleHint?: string }
  | { kind: 'notInstalled'; homepage?: string; packageName: string }
  | { kind: 'unavailable' }

export type ResolveWatchHandoffInput = {
  providerId: number
  platform: WatchPlatform
  serviceTitleId?: string
  tmdbWatchUrl?: string
  isPackageInstalled?: boolean
  /** Shown in launchApp payloads when no service title id exists (TV). */
  titleSearchHint?: string
}

export type ProviderTitleLinks = {
  pattern: string
  tvPattern?: string
}

export type WatchProviderEntry = {
  name: string
  packages: {
    /** Omit when the phone package is not yet verified on a device. */
    phone?: string
    tv: string
  }
  homepage: string
  titleLinks?: ProviderTitleLinks
  launchOnly?: boolean
  packageVerificationNote?: string
}

export type WatchProvidersMapV1 = {
  schemaVersion: 1
  providers: Record<string, WatchProviderEntry>
  /** Launch metadata for operator apps without a confirmed TMDB provider_id in GR. */
  pendingProviders?: WatchProviderEntry[]
}