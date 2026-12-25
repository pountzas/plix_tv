# Changelog

## [0.7.0](https://github.com/pountzas/plix_tv/compare/android-tv-v0.6.0...android-tv-v0.7.0) (2026-12-25)


### Features

* **android-tv:** Greek free TV official WebView browse and play ([11ccde8](https://github.com/pountzas/plix_tv/commit/11ccde874552094b220b998521188485c381574d))
* **android-tv:** Greek free TV official WebView on TV ([88a081d](https://github.com/pountzas/plix_tv/commit/88a081d2eec32e6198397e97c5665c6507e8d72d))
* **android-tv:** movie version picker on detail and play ([8cd4a23](https://github.com/pountzas/plix_tv/commit/8cd4a23d47d96ea0491c24e1089ce6cf042ee7cb))
* **android-tv:** pick movie version at play time ([#194](https://github.com/pountzas/plix_tv/issues/194)) ([7b2792a](https://github.com/pountzas/plix_tv/commit/7b2792a1b9a5c1295d6e936ed0fde51c484445cb))
* **android-tv:** show read-only admin and PEGI limit in Settings ([e120735](https://github.com/pountzas/plix_tv/commit/e12073529f38a77c55e538e7e1d2fcad391f74a9))
* **android-tv:** show read-only PEGI limit in Settings ([9fc5d44](https://github.com/pountzas/plix_tv/commit/9fc5d44a62b0ecc6f9e4d16d159c83c12cc6c863))
* **ui:** add Paper settings gear icons on phone, desktop, and TV ([028ec33](https://github.com/pountzas/plix_tv/commit/028ec33a25a9994f2854af31279c4d32a66c4c54))
* **ui:** settings gear icons from Paper on phone, desktop, and TV ([0378ceb](https://github.com/pountzas/plix_tv/commit/0378ceb35b24adf51afdfdecc38a6d196ad3a438))


### Bug Fixes

* **android-tv:** address Coder verify gaps for Greek free TV ([#202](https://github.com/pountzas/plix_tv/issues/202)) ([01a7e14](https://github.com/pountzas/plix_tv/commit/01a7e148aa05062e49ea9bb058a2ae792d8e6f4b))
* **android-tv:** address PR 397 version picker review notes ([04844df](https://github.com/pountzas/plix_tv/commit/04844df8948522b2fe8cc6d75bc15f17d7fb2aa1))
* **android-tv:** address PR 407 Reviewer feedback for Greek free TV ([185ef86](https://github.com/pountzas/plix_tv/commit/185ef8641166c64b8d78553290bd3490dbcaef73))
* **android-tv:** use tv.material3.Icon for settings gear ([a89caf5](https://github.com/pountzas/plix_tv/commit/a89caf585c24ce70d58ea2f2522925f609058c17))
* **ui:** native Compose settings gear on TV; scope TabBar eslint disable ([985f4ab](https://github.com/pountzas/plix_tv/commit/985f4ab1400eeac1b57483bbddc3be294af95f90))

## [0.6.0](https://github.com/pountzas/plix_tv/compare/android-tv-v0.5.0...android-tv-v0.6.0) (2026-12-15)


### Features

* **android-tv:** browse Memories library by month on TV ([8e4be37](https://github.com/pountzas/plix_tv/commit/8e4be374176b9106265070c7784c924f0534a05a))
* **android-tv:** browse Memories library on TV ([5b98bf3](https://github.com/pountzas/plix_tv/commit/5b98bf3221106c85cc651d752c148e26c10d8c89))
* **api:** paginate GET /api/memories ([d7d24b0](https://github.com/pountzas/plix_tv/commit/d7d24b05adfeb2d0fe025e451ca7643086bb2183))
* **clients:** page GET /api/memories in listMemories helpers ([87a62c2](https://github.com/pountzas/plix_tv/commit/87a62c28ba4480726a57b788ecb600c1c19d6593)), closes [#174](https://github.com/pountzas/plix_tv/issues/174)
* load memories grid tiles from server thumbnails ([39d9e4f](https://github.com/pountzas/plix_tv/commit/39d9e4fe13fd2bee0e650ad679cd5ac5ccea8163))
* memory thumbnails endpoint and client grid tiles ([27a0acc](https://github.com/pountzas/plix_tv/commit/27a0accd08b19bb81a02935c01863543088b269f))


### Bug Fixes

* **android-tv:** address Memories browse review feedback ([597ce5d](https://github.com/pountzas/plix_tv/commit/597ce5df6d15d1aa4c4447f2e54e98b2f632fcc6))
* **android-tv:** group Memories months without java.time for minSdk 23 ([9186d3e](https://github.com/pountzas/plix_tv/commit/9186d3ed655cbe887ee12dcca919cf46b02c19d8))
* **android-tv:** local val for requestUrl in memories test ([3ed2253](https://github.com/pountzas/plix_tv/commit/3ed2253ffae1dfc42edcf557d3158c7eac1e0157)), closes [#174](https://github.com/pountzas/plix_tv/issues/174)
* **android-tv:** satisfy Kotlin null check in memories API test ([67d07bd](https://github.com/pountzas/plix_tv/commit/67d07bde9292c793b2e457ac264cf71f0eba806b)), closes [#174](https://github.com/pountzas/plix_tv/issues/174)
* DB-page /api/memories and legacy oversized client pages ([2219e52](https://github.com/pountzas/plix_tv/commit/2219e52da11464a84ab0190916e263d8eac472dc)), closes [#174](https://github.com/pountzas/plix_tv/issues/174)

## [0.5.0](https://github.com/pountzas/plix_tv/compare/android-tv-v0.4.0...android-tv-v0.5.0) (2026-12-10)


### Features

* **android-tv:** add Plix TV theme, safe area, and focus ring ([#111](https://github.com/pountzas/plix_tv/issues/111)) ([3d06671](https://github.com/pountzas/plix_tv/commit/3d06671cf12619516627d29f86defde17a8ea4fb))
* **android-tv:** add Settings screen with server info and unpair ([f53a448](https://github.com/pountzas/plix_tv/commit/f53a448a823f0fbc00ad072843abed7b3ceba28c)), closes [#117](https://github.com/pountzas/plix_tv/issues/117)
* **android-tv:** audio/subtitle pickers and next episode in player ([b4b08e1](https://github.com/pountzas/plix_tv/commit/b4b08e1484cc0d3ca5abaa0da13dbeb826fdbeae))
* **android-tv:** home tabs, continue watching row, and resume playback ([b077968](https://github.com/pountzas/plix_tv/commit/b0779687c06308ad35954e3928c552f294443f9a))
* **android-tv:** movie detail screen and getMovie API ([b6f0981](https://github.com/pountzas/plix_tv/commit/b6f0981243fb42cbac980661f5ef652b81d2a0ce)), closes [#119](https://github.com/pountzas/plix_tv/issues/119)
* **android-tv:** PIN pad pairing screen and device naming ([5a2532e](https://github.com/pountzas/plix_tv/commit/5a2532e38d0fd602e6e977944a5e939b32aaf1b5))
* **android-tv:** self-update from server APK manifest ([58deb4a](https://github.com/pountzas/plix_tv/commit/58deb4a61595910a61f6241881f834bdd66e9969))
* **android-tv:** self-update from server APK manifest ([64ed1af](https://github.com/pountzas/plix_tv/commit/64ed1afed3b9c66eaf06448040b14a782509b795))
* **android-tv:** Settings About update check, download, and install ([d73fac1](https://github.com/pountzas/plix_tv/commit/d73fac18d9d5a81fafab9a5e4a324ee01ca968e3)), closes [#127](https://github.com/pountzas/plix_tv/issues/127)
* **android-tv:** Settings update check and install ([9a4ca78](https://github.com/pountzas/plix_tv/commit/9a4ca788775ac121b22d71a2a81d498838045275))
* **android-tv:** show detail with season tabs and episode progress ([003cb42](https://github.com/pountzas/plix_tv/commit/003cb42fd5cdf058d5fbbbb2965d4a8905d39701))
* **android-tv:** show detail with season tabs and episode progress ([c06c787](https://github.com/pountzas/plix_tv/commit/c06c787985fd49e6be4c25b104d46821be35eec8))
* **android-tv:** show missing episodes on show detail ([6b26841](https://github.com/pountzas/plix_tv/commit/6b26841f05e4a20848d7c22cb54511f29c636f6b))
* **android-tv:** TV home tabs and continue watching rows ([f10c134](https://github.com/pountzas/plix_tv/commit/f10c134e01ff010c1b3f5b0ac171f006ec6171a6))
* **android-tv:** TV movie detail screen ([1500496](https://github.com/pountzas/plix_tv/commit/150049601bd5623005b5a618894550f54589cbae))
* **android-tv:** TV settings watch region and subscription ticks ([41c8f0f](https://github.com/pountzas/plix_tv/commit/41c8f0f541c7b3f851ea7ca6f73d71654c5cc735))
* **android-tv:** TV settings watch region and subscription ticks ([cc83c57](https://github.com/pountzas/plix_tv/commit/cc83c57c69635be8ff6b73a7dada86651b434993))
* **android-tv:** TV state screens for playback and home errors ([#118](https://github.com/pountzas/plix_tv/issues/118)) ([ef5c0aa](https://github.com/pountzas/plix_tv/commit/ef5c0aa37156dfef04c4e41350c9befc13464483))
* **android-tv:** Watch on row and official app hand-off ([2e33ea3](https://github.com/pountzas/plix_tv/commit/2e33ea360c427217a5f58a1566aa8cd943f7b1bc))
* **android-tv:** watch-on row and official app handoff ([28c2207](https://github.com/pountzas/plix_tv/commit/28c2207488ec43752f4e6232a6ed4a2852567a74))
* browse shows and play episodes on phone and TV ([284a137](https://github.com/pountzas/plix_tv/commit/284a137cd99a4988e88003e8b481751ed55e8bb2))
* send the TV reported capabilities when starting playback ([3018416](https://github.com/pountzas/plix_tv/commit/30184166326d54d1b2e1ff4bf6cc77f1e2e9bb29))
* TV dark theme, TV-safe margins and the purple focus ring ([#111](https://github.com/pountzas/plix_tv/issues/111)) ([01bcb42](https://github.com/pountzas/plix_tv/commit/01bcb42e79ca767394022a2d90eacfdc837631db))


### Bug Fixes

* **android-tv:** address pairing screen review feedback ([53521a2](https://github.com/pountzas/plix_tv/commit/53521a2664acdb4ca5ccbb811d02ce7d02e60195))
* **android-tv:** address PR [#148](https://github.com/pountzas/plix_tv/issues/148) review on unpair and settings UI ([eb1e706](https://github.com/pountzas/plix_tv/commit/eb1e706153c456bacc302acbd0c7d6d7a989b45f))
* **android-tv:** address watch-on review findings ([f236b7e](https://github.com/pountzas/plix_tv/commit/f236b7e9d5c80d7f1b7f40643755bf225c431855)), closes [#166](https://github.com/pountzas/plix_tv/issues/166)
* **android-tv:** align focus shape and unclip first row cards ([#111](https://github.com/pountzas/plix_tv/issues/111)) ([0687ba9](https://github.com/pountzas/plix_tv/commit/0687ba9e0aac6eca3a2decc51ebaf61237a3f1ae))
* **android-tv:** cache settings watch probe and tighten playback settings UI ([1993815](https://github.com/pountzas/plix_tv/commit/19938158b380838759cdf80740bcfb74b12fd6d4))
* **android-tv:** catch download errors and throttle update progress ([daf4002](https://github.com/pountzas/plix_tv/commit/daf40027a3dc286f2d56ad4aa8abdd99c3e5fcf0)), closes [#127](https://github.com/pountzas/plix_tv/issues/127)
* **android-tv:** do not cache settings watch probe when library is empty ([60f785d](https://github.com/pountzas/plix_tv/commit/60f785dc117898aca70eb016d661ed5f4d0a31b5))
* **android-tv:** encode API path segments with HttpUrl, not URLEncoder ([cfa158a](https://github.com/pountzas/plix_tv/commit/cfa158a027435d076ddbc41a8f136600777018fd)), closes [#155](https://github.com/pountzas/plix_tv/issues/155)
* **android-tv:** encode title ids without API 33 URLEncoder ([212e1f2](https://github.com/pountzas/plix_tv/commit/212e1f2cbd54f984dc81d845e0fc4047ab4e3f01)), closes [#166](https://github.com/pountzas/plix_tv/issues/166)
* **android-tv:** opt in Media3 UnstableApi for lint local CI ([b1dfad6](https://github.com/pountzas/plix_tv/commit/b1dfad60624a7488b923ad1bbe333a4652cc089a))
* **android-tv:** overlay focus DPAD_DOWN-only from transport ([e2151aa](https://github.com/pountzas/plix_tv/commit/e2151aa9a7a2d0e89ba0495b837f382f2f7da43b))
* **android-tv:** report hevc, ac3, and eac3 only when a decoder exists ([c2f60f9](https://github.com/pountzas/plix_tv/commit/c2f60f9c0eac59825131a2be954e50fdab7aabf1))
* **android-tv:** review feedback for player tracks and next episode ([9a46d17](https://github.com/pountzas/plix_tv/commit/9a46d176d2cdfa7acc1a807e2966005bd8acce6b))
* **android-tv:** review fixes for state screens retry, overlay, and load copy ([09a9f50](https://github.com/pountzas/plix_tv/commit/09a9f5010e3f222513906f195c6a10a0edd6ca6f))
* **android-tv:** sandbox OTA APK download path and file names ([5ccf004](https://github.com/pountzas/plix_tv/commit/5ccf004043c2c0b3eb2f6a1bc9c154474c6cc37e))
* **android-tv:** satisfy API 23 lint in watch settings helpers ([e6ac2ca](https://github.com/pountzas/plix_tv/commit/e6ac2ca420cf0759f9ac0da320b840396ef57c0d))
* **android-tv:** use playMedia failure API for play-next episode ([8dd30d3](https://github.com/pountzas/plix_tv/commit/8dd30d31bb2d00499ed0cbb378fcbfd899bb47c6))
* **android-tv:** use show list expectedEpisodeCount before detail loads ([7d89bbd](https://github.com/pountzas/plix_tv/commit/7d89bbdc5b6fc023c18efd76e60c6ff2b0834609))
* ignore a Stop that belongs to an older cast ([f30f0a7](https://github.com/pountzas/plix_tv/commit/f30f0a7e70c77e1ecaa5da279090c86f7696aebc))
* ignore a Stop that belongs to an older cast ([a4132a6](https://github.com/pountzas/plix_tv/commit/a4132a6fa9017af5a9c5386d603de03a7ac7cce1))
* keep episode browse state through play and back ([186054b](https://github.com/pountzas/plix_tv/commit/186054b991622a2cbda6932658b7be1cb336bd1c))
* match Stop to the session on screen ([69d1a95](https://github.com/pountzas/plix_tv/commit/69d1a954c67916af903cdaf5aaa3c1f0d0bdd9e8))
* **security:** LAN HTTPS with certificate pinning ([#68](https://github.com/pountzas/plix_tv/issues/68)) ([ce9ef67](https://github.com/pountzas/plix_tv/commit/ce9ef67d6f7f9359a5d1f82e4a2da2f31de34e35))
