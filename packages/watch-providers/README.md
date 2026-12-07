# @plix/watch-providers

Shared TMDB watch-provider metadata and a pure resolver for where to hand off playback (title deep link, TMDB watch page, or official app launch).

## Data source

`providers.v1.json` is the single source of truth (`schemaVersion: 1`, keyed by TMDB `provider_id`). Phone and desktop import the TypeScript helpers; Android TV should read the same file from the repo path exported as `WATCH_PROVIDERS_V1_REPO_PATH` (`packages/watch-providers/providers.v1.json`) so Gradle does not maintain a hand-edited fork.

Title URL patterns are **community-sourced** best efforts (Netflix `/title/` + TV `source=30`, Disney+ entity URLs, Prime `gti`, YouTube watch URLs). They must degrade gracefully if a streaming app update breaks them—never invent title ids and never use unofficial stream URLs.

Greek operator package names marked with `packageVerificationNote` still need confirmation on real devices before install detection is treated as authoritative.

## Resolver

`resolveWatchHandoff` picks a hand-off in this order:

1. **titleLink** when a caller-supplied service title id matches a known pattern (Netflix never uses `/watch/`).
2. **tmdbWatchUrl** on phone/desktop when no title id exists (TMDB watch URL when provided, else official homepage).
3. **launchApp** on TV when the official app is installed and no title id exists (optional `titleSearchHint` from the caller).
4. **notInstalled** on TV when the package is not installed.
5. **unavailable** for unknown provider ids.

No scraping, no paid title-id APIs, and no secrets in this package.