# Slice 6 final-review fixes

Branch `feat/slice-6-transcode`. Did not revert `799fc20`. Did not push.

## RED

1. Probe seam (`cargo test -p media-server --lib state::tests`)
   - Compile failed: `FfprobeRunner` was not defined. `DefaultFileProbe` ignored the path and returned canned h264/aac/mp4.

2. TV profile (`apps/mobile` vitest `castSessionBody.test.ts`)
   - Expected video `['h264']` and containers `['mp4']`. Received video `['h264','hevc']` and containers `['mp4','mkv']`.

3. Phone local playback (`createPlayback.test.ts`)
   - Session request was only `{ mediaId, mediaKind }`. Expected `clientCapabilities` video `['h264']`, audio `['aac']`, containers `['mp4']`.

4. Android TV (`OkHttpPlixApiTest.createPlaybackSession_postsMediaFieldsWithBearer`)
   - Body was `{"mediaId":"m1","mediaKind":"movie"}`. Expected the same h264/aac/mp4 `clientCapabilities` object.

5. HLS segment (`cargo test -p media-server --test hls transcode_session_serves_segment`)
   - `GET /transcode/{sessionId}/seg0.ts` returned 404. Expected 200 and body `seg`.

## GREEN

- `cargo test -p media-server`: all suites passed (lib 5, api 5, bind 7, cors 1, decide_http 1, events 2, hls 3, hub 3, pairing 5, playback 8, progress 2, scan_api 1, stream 1).
- `cargo test -p media-core`: decide 4, events 1, filename 5, pairing 4, playback 2, probe 2, scan 2.
- `npm test` in `apps/mobile`: 7 files, 22 tests passed.
- `.\gradlew.bat :android-tv:testDebugUnitTest --tests tv.plix.api.OkHttpPlixApiTest --tests tv.plix.playback.SessionMapperTest`: BUILD SUCCESSFUL.

## What changed

- `DefaultFileProbe` runs an `FfprobeRunner` and parses stdout with `probe_result_from_ffprobe_json`. Production runner shells out to `ffprobe`. Runner failure is `ProbeError::Ffprobe`. Unit tests inject stdout and do not require the binary.
- Cast, phone local playback, and Android `createPlaybackSession` send video `h264`, audio `aac`, containers `mp4`.
- `GET /transcode/{sessionId}/{segment}` serves the segment file. Names containing `..` or a path separator return 404. `master.m3u8` stays on its own route. `FakeFfmpeg` writes `#EXTM3U`, a `seg0.ts` line, and `seg0.ts` bytes `seg`.
- OpenAPI path entries: delete playback session, get master playlist, get one segment. One-line summaries only.
