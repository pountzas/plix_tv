# Changelog

## [0.4.0](https://github.com/pountzas/plix_tv/compare/desktop-v0.3.0...desktop-v0.4.0) (2026-12-15)


### Features

* **api:** paginate GET /api/memories ([d7d24b0](https://github.com/pountzas/plix_tv/commit/d7d24b05adfeb2d0fe025e451ca7643086bb2183))
* **clients:** page GET /api/memories in listMemories helpers ([87a62c2](https://github.com/pountzas/plix_tv/commit/87a62c28ba4480726a57b788ecb600c1c19d6593)), closes [#174](https://github.com/pountzas/plix_tv/issues/174)
* **desktop:** Memories kind, browse grid, and photo lightbox ([db2eaea](https://github.com/pountzas/plix_tv/commit/db2eaea476f80374a2918a3b01548ebab706114c))
* **desktop:** Memories library kind and browse view ([b962111](https://github.com/pountzas/plix_tv/commit/b962111752a0b9b5c91419d4ca83e9e013e3d4b5))
* load memories grid tiles from server thumbnails ([39d9e4f](https://github.com/pountzas/plix_tv/commit/39d9e4fe13fd2bee0e650ad679cd5ac5ccea8163))
* memory thumbnails endpoint and client grid tiles ([27a0acc](https://github.com/pountzas/plix_tv/commit/27a0accd08b19bb81a02935c01863543088b269f))


### Bug Fixes

* **clients:** avoid while(true) for eslint no-unnecessary-condition ([949bf88](https://github.com/pountzas/plix_tv/commit/949bf88e44b836e44a667659f223dec10c6a98b9)), closes [#174](https://github.com/pountzas/plix_tv/issues/174)
* DB-page /api/memories and legacy oversized client pages ([2219e52](https://github.com/pountzas/plix_tv/commit/2219e52da11464a84ab0190916e263d8eac472dc)), closes [#174](https://github.com/pountzas/plix_tv/issues/174)
* **desktop:** label video previews for Memories tile tests ([b3bf563](https://github.com/pountzas/plix_tv/commit/b3bf56336be9db88d4745b13c22fe273ff817f18))
* **desktop:** preview memory videos with metadata video tiles ([2a7f766](https://github.com/pountzas/plix_tv/commit/2a7f76699fc7f2c1735906ece96579fd0f362fa6))
* **desktop:** show loading and error states in Memories browse ([00b6085](https://github.com/pountzas/plix_tv/commit/00b6085822cec8becbc2b7097650750b31979c69))
* **desktop:** URL-encode memory ids in stream paths ([5cfee41](https://github.com/pountzas/plix_tv/commit/5cfee4112fc1ca654a84ebed5655c3cf6fe5c9a8))

## [0.3.0](https://github.com/pountzas/plix_tv/compare/desktop-v0.2.0...desktop-v0.3.0) (2026-12-10)


### Features

* **desktop:** add Watch on row to movie and show detail ([7e8aa72](https://github.com/pountzas/plix_tv/commit/7e8aa728a738d7e9a2daf7c925f2315b62a9b2f7)), closes [#165](https://github.com/pountzas/plix_tv/issues/165)
* **desktop:** add watch region and subscription settings ([94ddf2f](https://github.com/pountzas/plix_tv/commit/94ddf2f04bfaf38310f603f1450dac4c9b055ca0))
* **desktop:** show TMDB missing episodes on show detail ([9266805](https://github.com/pountzas/plix_tv/commit/92668056adc0e4f75b7f7d6af77637804840732d))
* **desktop:** Watch on row on title detail ([22ff93b](https://github.com/pountzas/plix_tv/commit/22ff93be7f53f91639c1df66f0ab8b0da4405e0b))
* **desktop:** watch region and subscription settings ([7b7e345](https://github.com/pountzas/plix_tv/commit/7b7e3459cbcac02686d6c68dc920ea1be4446175))


### Bug Fixes

* **desktop:** centralize Tauri invoke rejection messages ([dd3c8d0](https://github.com/pountzas/plix_tv/commit/dd3c8d028fc94bea7815e7d3efd03e7d93b2344e))
* **desktop:** modal region picker and cached settings providers ([ba1d160](https://github.com/pountzas/plix_tv/commit/ba1d160ad1d68e72434cea898a2cb8546548f516))
* **desktop:** scope show-detail server-info cache by baseUrl ([1bfebca](https://github.com/pountzas/plix_tv/commit/1bfebca2ce629fe83bece28bf326800abf17379e))
* merge main and drop path-dep version pins ([#170](https://github.com/pountzas/plix_tv/issues/170)) ([ec17755](https://github.com/pountzas/plix_tv/commit/ec17755a2beb2492cfa9e130b557080816f2acf2))
* require https for watch URLs before store and open ([e66a286](https://github.com/pountzas/plix_tv/commit/e66a2867fd022d63839e6696dd2e6cbd1bff850c))
* require https for watch URLs before store and open ([ad42ceb](https://github.com/pountzas/plix_tv/commit/ad42ceb042c720d99acd3a94b9921d83d1157fae)), closes [#170](https://github.com/pountzas/plix_tv/issues/170)
* satisfy desktop eslint in shell open scope test ([55d0b3b](https://github.com/pountzas/plix_tv/commit/55d0b3bb5130dcaadda4b1da7dd23a2bec340da5)), closes [#170](https://github.com/pountzas/plix_tv/issues/170)

## [0.2.0](https://github.com/pountzas/plix_tv/compare/desktop-v0.1.0...desktop-v0.2.0) (2026-12-06)


### Features

* **catalog:** persist movie posters from a TMDB scan and show them on TV ([d16bf78](https://github.com/pountzas/plix_tv/commit/d16bf786dd64ef8fda8f777ac629c57b6a090aeb))
* Desktop: dark theme and sidebar app shell ([#101](https://github.com/pountzas/plix_tv/issues/101)) ([25a0113](https://github.com/pountzas/plix_tv/commit/25a011346d651c6a898a9aeec6119ca6d604f66f))
* **desktop:** add dark theme and sidebar app shell ([#101](https://github.com/pountzas/plix_tv/issues/101)) ([d257032](https://github.com/pountzas/plix_tv/commit/d257032994e08239cde3abd0834f6b5464fa92f1))
* **desktop:** add MovieDetailView and getMovie client ([3b98d3a](https://github.com/pountzas/plix_tv/commit/3b98d3a26013efe80d943069fe14dd7adacf4b0d))
* **desktop:** bundle Windows ffmpeg, ffprobe, and mpv sidecars ([13e7cfc](https://github.com/pountzas/plix_tv/commit/13e7cfc083fc1eb59ec9b2611d5eb2c32fa781d7))
* **desktop:** libraries view with folder picker and scan feedback ([548c736](https://github.com/pountzas/plix_tv/commit/548c7360c4bbf2f25ddcc3cb2cd2768d8b93503b))
* **desktop:** libraries view with folder picker and scan status ([be6b416](https://github.com/pountzas/plix_tv/commit/be6b416f45ea77247341766f8504255e26d4a8bc))
* **desktop:** library movies grid with search and continue watching ([1c6da08](https://github.com/pountzas/plix_tv/commit/1c6da08b3bed5940e4c7ff1b5207e53efd019594))
* **desktop:** movie detail view ([c778f38](https://github.com/pountzas/plix_tv/commit/c778f3861fe55ddcb233f799d7c78b88a4708094))
* **desktop:** pin default macOS sidecar download URLs ([0687972](https://github.com/pountzas/plix_tv/commit/06879720b5bdcb04be335fdcde9e7e4b020351fc))
* **desktop:** play media through mpv IPC ([e3e26bd](https://github.com/pountzas/plix_tv/commit/e3e26bd7228512c31e4e20a6c9a5659df894c35d))
* **desktop:** player controls over embedded mpv ([6589fd7](https://github.com/pountzas/plix_tv/commit/6589fd73ac4f1b1e2509f98843e3aa1edf6b8d55))
* **desktop:** player controls over embedded mpv ([dc8ded0](https://github.com/pountzas/plix_tv/commit/dc8ded002a47d36ac7ed350dffef5b54074aecba))
* **desktop:** poll library scan progress on Libraries cards ([ba33b45](https://github.com/pountzas/plix_tv/commit/ba33b4533856b0e13e3aeaedfd7621ec3a82c47d))
* **desktop:** Server & devices view ([0c0b19a](https://github.com/pountzas/plix_tv/commit/0c0b19a353ba03940d1520be16dd1c6410d519e6))
* **desktop:** Server & devices view with pairing and device list ([dee099d](https://github.com/pountzas/plix_tv/commit/dee099dbcebbff36d5d6fe8e3042b557efe0c5ac))
* **desktop:** Settings view ([4d94980](https://github.com/pountzas/plix_tv/commit/4d94980132629d514bd0fd63fba67bfca9aacba8))
* **desktop:** Settings view with app paths and LAN URL helper ([8ddb707](https://github.com/pountzas/plix_tv/commit/8ddb7079b7f464c24f3d7fb85feb676844dc9cd8))
* **desktop:** show detail with seasons, episodes, and resume play ([a4c80dd](https://github.com/pountzas/plix_tv/commit/a4c80dd63b86a9a24bb57a0832688d19b9c1cebb))
* **desktop:** show library scan progress on Libraries ([40ce07e](https://github.com/pountzas/plix_tv/commit/40ce07e0393e015b350d809eaf76552b36596c38))
* **desktop:** TV Shows browse grid ([#109](https://github.com/pountzas/plix_tv/issues/109)) ([39e5ea5](https://github.com/pountzas/plix_tv/commit/39e5ea545e9f7d0b9d273ef09379188e0404ab47))
* **slice-7:** LAN discovery, macOS sidecars, iOS bundle id ([4bb4535](https://github.com/pountzas/plix_tv/commit/4bb45358911f7bc26a359e6bb0479dee3be6547e))
* **slice-7:** name macOS sidecars and set the iOS bundle id ([adc42c2](https://github.com/pountzas/plix_tv/commit/adc42c2b30d7745cc8ee8e0c2dad2649909e3e9b))


### Bug Fixes

* address PR 275 LAN sidecar and desktop UI review items ([55ceb01](https://github.com/pountzas/plix_tv/commit/55ceb01e9152f353154a70cefad302e7c0984879))
* address PR 275 LAN sidecar review ([#247](https://github.com/pountzas/plix_tv/issues/247)) ([a802476](https://github.com/pountzas/plix_tv/commit/a802476192923bc846c5edda15bac1a00f002ed3))
* **ci:** pass dependency audits and keep CodeQL local ([faed344](https://github.com/pountzas/plix_tv/commit/faed34414db1f4c1fb3324cda6b2535a9e2d6ae6))
* **deps:** clear high npm and cargo audit advisories ([#70](https://github.com/pountzas/plix_tv/issues/70)) ([803de46](https://github.com/pountzas/plix_tv/commit/803de46e61a9ee6a6fca181fe5e046f8be947fce))
* **deps:** remove vendored picomatch; bump tokio and rustix ([0918f30](https://github.com/pountzas/plix_tv/commit/0918f30a1f61d40d645b487562ca907658ad7ae6))
* **desktop,#110:** review feedback for resume, durationMs, and playback errors ([52e961e](https://github.com/pountzas/plix_tv/commit/52e961ec06113b1e1eba5f60f82c6e95b6822aa3))
* **desktop:** address PR [#134](https://github.com/pountzas/plix_tv/issues/134) review feedback ([b3ba5f6](https://github.com/pountzas/plix_tv/commit/b3ba5f6ef3fb3dd91903869cd6ffc06934aa7689))
* **desktop:** address Windows sidecar download review feedback ([0e25e33](https://github.com/pountzas/plix_tv/commit/0e25e334ce32b1d852d5b3ad4d73b1cc5aad2f26))
* **desktop:** async LAN toggle, background sidecar attach, startup UI ([71a8bf0](https://github.com/pountzas/plix_tv/commit/71a8bf0ce42253ba17c8b91f87b95c7eeb9d438b))
* **desktop:** avoid non-null assertion in scan progress query ([ae253ab](https://github.com/pountzas/plix_tv/commit/ae253ab77c9b61e76b7a59b046e3aa55070a81c9))
* **desktop:** block setup on Plix health and expose sidecar startup ([b5750a1](https://github.com/pountzas/plix_tv/commit/b5750a101ba8e8fbee96752001e27342dff4b293))
* **desktop:** clear embed wid in stop_playback; always stop mpv on player_stop ([a2d4a92](https://github.com/pountzas/plix_tv/commit/a2d4a92e3c065e08445421df79be6c5e04a7e2d9))
* **desktop:** clear embed wid on stop and trim library onPlay ([93895d6](https://github.com/pountzas/plix_tv/commit/93895d6ad282d9e5adefda74ef5501a0a0c0f8c2))
* **desktop:** emit ready status when LAN pref write fails ([4e80df5](https://github.com/pountzas/plix_tv/commit/4e80df5d5e46b729e28895cea2c484cbdcd4af47)), closes [#247](https://github.com/pountzas/plix_tv/issues/247)
* **desktop:** guard LAN toggle and retry during sidecar startup ([5fe26ba](https://github.com/pountzas/plix_tv/commit/5fe26ba75781b975a76e485984f91799d28581a8)), closes [#247](https://github.com/pountzas/plix_tv/issues/247)
* **desktop:** keep rollback sidecar child after failed LAN toggle ([07e9a12](https://github.com/pountzas/plix_tv/commit/07e9a1230684d2e507dc56ad5f1c956308285f5d))
* **desktop:** loopback CORS headers and reliable media-server spawn ([661392a](https://github.com/pountzas/plix_tv/commit/661392a23887c2a6ec0f48f1b87f374ec53a96d4))
* **desktop:** mpv start property must be a string for resume ([181b790](https://github.com/pountzas/plix_tv/commit/181b7901085873a84e298f945908d322fe098404))
* **desktop:** override picomatch to patched 4.0.8 ([82fbb3b](https://github.com/pountzas/plix_tv/commit/82fbb3b6433fd75157df33d572a0025331fb45e6))
* **desktop:** override picomatch to patched 4.0.8 ([1279f01](https://github.com/pountzas/plix_tv/commit/1279f01299a6592910223928909eeac110cf2eca))
* **desktop:** pin handlebars via overrides for npm audit high ([a30f906](https://github.com/pountzas/plix_tv/commit/a30f90613f8a059fb455aaf12c3b2729f0cdf8ae))
* **desktop:** polish TV Shows empty, error, and poster states ([#109](https://github.com/pountzas/plix_tv/issues/109)) ([31fd792](https://github.com/pountzas/plix_tv/commit/31fd79201b3bc253d564c73ebe4b90a8395c7b4d))
* **desktop:** restore music player and resume/scan errors ([e253b31](https://github.com/pountzas/plix_tv/commit/e253b31fc696e9eae15a9974dceb060d5ff2d933))
* **desktop:** run player commands off the main thread ([2c98155](https://github.com/pountzas/plix_tv/commit/2c981554fc6cecc1fde43429a9f2c923b2984793))
* **desktop:** satisfy eslint for player overlay and hooks ([8b7b045](https://github.com/pountzas/plix_tv/commit/8b7b045e8ed8d96cd4b48a923e50afd3f60d1204))
* **desktop:** satisfy tauri clippy for mpv event wiring ([9f0d14b](https://github.com/pountzas/plix_tv/commit/9f0d14bc55b9ff6f8e57adf43739c95773dbb527))
* **desktop:** share playback formatters via lib ([37bc3da](https://github.com/pountzas/plix_tv/commit/37bc3da14ce2fee851c051b406de48c7fcd14806))
* **desktop:** ship mpv's dylibs and mark mac sidecars executable ([2053747](https://github.com/pountzas/plix_tv/commit/2053747806221fde2d62d8276785c6fae59fb44d))
* **desktop:** show mpv in an owned popup after WebView2 hole failed ([5bc80f1](https://github.com/pountzas/plix_tv/commit/5bc80f1611a0ffc4c4e935e95dc64c005b7f811d))
* **desktop:** shut mpv down when the app exits ([07c6b72](https://github.com/pountzas/plix_tv/commit/07c6b727fcc805e14e10ed48425219a32c2d5114))
* **desktop:** sidecar LAN restart and async startup for [#241](https://github.com/pountzas/plix_tv/issues/241) promotion ([48af36c](https://github.com/pountzas/plix_tv/commit/48af36c051873f64ac9fc80bb1f6a3d7e51d3fdb))
* **desktop:** stabilize library card queries in LibrariesView tests ([c402405](https://github.com/pountzas/plix_tv/commit/c40240554f8fe4c1df2b297366793de3e56fc368))
* **desktop:** start a new mpv after the previous one exits ([7d38a2d](https://github.com/pountzas/plix_tv/commit/7d38a2d396223d649e75ef4d076e4a17dde4d878))
* **desktop:** stop waiting for ipc after mpv exits ([3804e80](https://github.com/pountzas/plix_tv/commit/3804e80ad651f9c231dfefddfebcd3fe4efc4db8))
* **desktop:** type resume setStreamUrl with playbackStartMs ([85e4b63](https://github.com/pountzas/plix_tv/commit/85e4b639d6e0d392f70b3a8cb8b8463da3b6ef34))
* **desktop:** unpack pinned Windows sidecar archives ([972d635](https://github.com/pountzas/plix_tv/commit/972d635b914fca7752f73fcdf69f8104e7609b76))
* **desktop:** unpack pinned Windows sidecar archives in download script ([26c8d9e](https://github.com/pountzas/plix_tv/commit/26c8d9ea605d481ad67425bc6bdb8b5ea0599100)), closes [#76](https://github.com/pountzas/plix_tv/issues/76)
* **desktop:** use default health helpers in sidecar spawn ([2f05cdc](https://github.com/pountzas/plix_tv/commit/2f05cdce70e338c859c572785e04de3d483d34ab))
* **desktop:** verify sidecar downloads with SHA-256 ([9d972ab](https://github.com/pountzas/plix_tv/commit/9d972ab9693573801c75b40ca4d75050b2e3e044))
* keep LAN toggle locked through recovery and sync throws ([426ab2c](https://github.com/pountzas/plix_tv/commit/426ab2c6cb3ea945a213b9f95778510feab8dfae))
* make poster paths and CI contracts pass on Unix ([9fe7977](https://github.com/pountzas/plix_tv/commit/9fe79776f478eca874cdafa252c7728ce19e997e))
* managed_lan_rollback_mode and drop dead LAN helpers ([218db3e](https://github.com/pountzas/plix_tv/commit/218db3e4e40da9fb6a139b17972d1fcb1169704a))
* persist LAN pref when set_lan_enabled matches effective mode ([bec5553](https://github.com/pountzas/plix_tv/commit/bec555387b51cfbc06ae2d540ed34feebe174fc5))
* satisfy Linux clippy for player_mpv unix IPC ([6e1a352](https://github.com/pountzas/plix_tv/commit/6e1a35244cddc3fe513a90eed9aca2a62aa10e34))
* **security:** enforce a Host allowlist on protected routes ([#66](https://github.com/pountzas/plix_tv/issues/66)) ([5f5fad2](https://github.com/pountzas/plix_tv/commit/5f5fad24d4a801be13235750c23ea28a500266e3))
* **security:** enforce Host allowlist on protected routes ([#66](https://github.com/pountzas/plix_tv/issues/66)) ([71afbae](https://github.com/pountzas/plix_tv/commit/71afbaee0a1cfc2e0e85876cc7d24b9614e99241))
* show string LAN rejections and revalidate precheck under lock ([07a0aba](https://github.com/pountzas/plix_tv/commit/07a0aba46a4f07fe9073c843732ac898ef85b330))
* **slice-7:** advertise on LAN startup and keep mac sidecars off Windows ([342d5a0](https://github.com/pountzas/plix_tv/commit/342d5a0bc98aebe68e14a2c37a19d5e5a6ce99fb))
