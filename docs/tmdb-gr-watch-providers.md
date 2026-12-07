# TMDB Greece (`GR`) watch provider lists

Hand-captured fixture used in CI (provider id + name only). Refresh with a v4 read token already configured on the media server host — never commit the token.

## Refresh procedure

1. Set `TMDB_API_KEY` to the TMDB v4 **API Read Access Token** in the server environment (same value used for posters).
2. From a shell on that machine, call:
   - `GET https://api.themoviedb.org/3/watch/providers/movie?watch_region=GR`
   - `GET https://api.themoviedb.org/3/watch/providers/tv?watch_region=GR`
   Authorization: `Bearer <token>`.
3. Copy each result object's `provider_id` and `provider_name` into `crates/media-server/tests/fixtures/tmdb_gr_provider_ids.json` (sorted by id).
4. Note below whether these Greek operators appear in either list: **Cosmote TV**, **Nova**, **Vodafone TV**, **ERTFLIX**.

## Fixture snapshot (2026-12-07)

See [`crates/media-server/tests/fixtures/tmdb_gr_provider_ids.json`](../crates/media-server/tests/fixtures/tmdb_gr_provider_ids.json).

| Greek operator | In movie list | In TV list |
| --- | --- | --- |
| Cosmote TV | yes (id 531) | yes (id 531) |
| Nova | no | no |
| Vodafone TV | no | no |
| ERTFLIX | yes (id 1904) | yes (id 1904) |

Names and ids match TMDB's region catalog endpoints, not title-level availability for a specific library item.