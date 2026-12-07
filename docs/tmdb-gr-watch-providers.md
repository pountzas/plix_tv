# TMDB Greece (`GR`) watch provider lists

**Illustrative sample only.** The JSON fixture below is not a live TMDB capture. No test reads it. AC6 (a verified GR provider list) remains open for Nikos.

## Refresh procedure (when verifying AC6)

1. Set `TMDB_API_KEY` to the TMDB v4 **API Read Access Token** on the media server host — never commit the token.
2. Call:
   - `GET https://api.themoviedb.org/3/watch/providers/movie?watch_region=GR`
   - `GET https://api.themoviedb.org/3/watch/providers/tv?watch_region=GR`
   Authorization: `Bearer <token>`.
3. Copy each result object's `provider_id` and `provider_name` into `crates/media-server/tests/fixtures/tmdb_gr_provider_ids.json` (sorted by id).
4. Record whether **Cosmote TV**, **Nova**, **Vodafone TV**, and **ERTFLIX** appear in either list.

## Sample fixture (unverified)

See [`crates/media-server/tests/fixtures/tmdb_gr_provider_ids.json`](../crates/media-server/tests/fixtures/tmdb_gr_provider_ids.json).

The operator table in that file is **unverified** placeholder text, not output from the procedure above.