package tv.plix

import android.content.pm.PackageManager
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import androidx.activity.ComponentActivity
import androidx.activity.compose.BackHandler
import androidx.activity.compose.setContent
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.ui.unit.dp
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.platform.LocalContext
import androidx.tv.material3.MaterialTheme
import androidx.tv.material3.Text
import tv.plix.ui.theme.PlixTvTheme
import tv.plix.ui.theme.TvScreen
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import tv.plix.api.ContinueWatchingItemDto
import tv.plix.api.EpisodeDto
import tv.plix.api.MemoryItemDto
import tv.plix.api.MediaVersionDto
import tv.plix.api.MovieDetailDto
import tv.plix.api.MovieDto
import tv.plix.api.PlixApi
import tv.plix.api.PlixClients
import tv.plix.api.ShowDetailDto
import tv.plix.api.ShowDto
import tv.plix.api.WatchProvidersDto
import tv.plix.ui.continueWatchingResumeTitle
import tv.plix.ui.episodeRowTitle
import tv.plix.ui.episodeStartPositionMs
import tv.plix.ui.findEpisodeById
import tv.plix.capabilities.TvCapabilities
import tv.plix.discovery.PlixNsdBrowser
import tv.plix.BuildConfig
import tv.plix.device.isAndroidEmulator
import tv.plix.pairing.fallbackBaseUrl
import tv.plix.pairing.DeviceNamePolicy
import tv.plix.pairing.UnpairServerException
import tv.plix.pairing.PinEntryState
import tv.plix.pairing.PrefsTokenStore
import tv.plix.pairing.ServerUrlSelection
import tv.plix.pairing.hostFromServerUrl
import tv.plix.pairing.pairingNameSuffix
import tv.plix.pairing.serverCardLabel
import tv.plix.pairing.TokenStore
import tv.plix.pairing.logCapabilityReportFailure
import tv.plix.pairing.resolveServerUrl
import tv.plix.playback.PlaybackDecision
import tv.plix.playback.PlaybackFailureDescription
import tv.plix.playback.StateScreenAction
import tv.plix.playback.describeLoadFailure
import tv.plix.playback.describePlaybackFailure
import tv.plix.playback.mapSession
import tv.plix.playback.moviePlaybackMediaId
import tv.plix.playback.pickDefaultMovieVersionId
import tv.plix.player.Media3Player
import tv.plix.player.MediaPlayer
import tv.plix.player.RemotePlayerController
import tv.plix.player.reportSessionProgress
import tv.plix.ui.EpisodePlayRow
import tv.plix.ui.shouldRequestPlayback
import tv.plix.ui.HomeScreen
import tv.plix.ui.HomeTab
import tv.plix.ui.HomeTopTabs
import tv.plix.ui.MemoriesBrowseScreen
import tv.plix.ui.MemoryPhotoScreen
import tv.plix.ui.memoryDisplayTitle
import tv.plix.ui.memoryVideoPlaybackMediaKind
import tv.plix.ui.PairingScreen
import tv.plix.ui.PlayerScreen
import tv.plix.ui.SettingsCategory
import tv.plix.ui.SettingsContent
import tv.plix.ui.SettingsScreen
import tv.plix.ui.StateScreen
import tv.plix.ui.CAST_PLAYER_TITLE
import tv.plix.ui.buildPlayerHeader
import tv.plix.ui.nextEpisodeMediaRequest
import tv.plix.ui.playbackModeJsonFromStreamUrl
import tv.plix.ui.playbackModeLabel
import tv.plix.ui.MovieDetailScreen
import tv.plix.ui.ShowEpisodesScreen
import tv.plix.ui.watchOnFocusHint
import tv.plix.ui.showExpectedEpisodeCount
import tv.plix.ui.movieStartPositionMs
import tv.plix.ui.buildSettingsContent
import tv.plix.ui.buildSettingsPlaybackContent
import tv.plix.watch.SettingsProviderOption
import tv.plix.watch.fallbackSettingsProviderOptions
import tv.plix.api.WatchProviderDto
import tv.plix.watch.probeSettingsWatchProviders
import tv.plix.watch.mergeSettingsProviderOptions
import tv.plix.watch.toggleSubscribedProviderId
import tv.plix.watch.writeWatchOnPreferences
import tv.plix.updates.ApkDownloader
import tv.plix.updates.ApkInstaller
import tv.plix.updates.FileUpdatesDir
import tv.plix.updates.TvSelfUpdate
import tv.plix.updates.TvSelfUpdateOutcome
import tv.plix.updates.UpdateBanner
import tv.plix.updates.UpdateCheckPrefs
import tv.plix.updates.SettingsUpdateEvent
import tv.plix.updates.SettingsUpdateRunner
import tv.plix.updates.SettingsUpdateUiState
import tv.plix.updates.initialSettingsUpdateState
import tv.plix.updates.readInstalledVersionCode
import tv.plix.updates.reduceSettingsUpdate
import tv.plix.updates.updateNoticeForOutcome
import tv.plix.watch.WatchHandoffStatus
import tv.plix.watch.executeWatchHandoffAction
import tv.plix.watch.fetchWatchProvidersOrNull
import tv.plix.watch.loadWatchProviderCatalog
import tv.plix.watch.readWatchOnPreferences
import tv.plix.watch.splitWatchProvidersForDisplay
import tv.plix.watch.watchHandoffActionForProvider
import tv.plix.watch.watchTitleSearchHint
import tv.plix.api.GreekFreeTvChannelDto
import tv.plix.api.GreekFreeTvPlayerSelectorConfigDto
import tv.plix.api.ProgressWriteDto
import tv.plix.greekfree.GreekFreeTvPlaybackPath
import tv.plix.greekfree.GreekFreeTvShowGroup
import tv.plix.greekfree.greekChannelDisplayName
import tv.plix.greekfree.greekFreeTvLibraryVisible
import tv.plix.greekfree.handoffPackageForChannel
import tv.plix.greekfree.officialPagePlaySelectorForChannel
import tv.plix.greekfree.resolveGreekFreeTvPlaybackPath
import tv.plix.greekfree.resolveLibraryPlaybackPath
import tv.plix.greekfree.resumeGreekFreeTvEpisodeId
import tv.plix.greekfree.splitContinueWatching
import tv.plix.ui.GreekFreeTvBrowserFallbackScreen
import tv.plix.ui.GreekFreeTvHandoffScreen
import tv.plix.ui.GreekFreeTvHomeScreen
import tv.plix.ui.GreekFreeTvShowScreen
import tv.plix.ui.MarkWatchedPromptDialog
import tv.plix.ui.OfficialPageWebViewScreen
import tv.plix.ui.openOfficialPageInBrowser
import tv.plix.watch.WatchHandoffAction
import tv.plix.R

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val tokenStore = PrefsTokenStore(this)
        val baseUrl = resolveServerUrl(
            intentBaseUrl = intent?.getStringExtra(EXTRA_BASE_URL),
            storedBaseUrl = tokenStore.read()?.baseUrl,
            defaultBaseUrl = fallbackBaseUrl(
                isEmulator = isAndroidEmulator(),
                isDebug = BuildConfig.DEBUG,
            ),
        )
        setContent {
            PlixTvTheme {
                PlixTvApp(
                    baseUrl = baseUrl,
                    tokenStore = tokenStore,
                )
            }
        }
    }

    companion object {
        const val EXTRA_BASE_URL = "baseUrl"
    }
}

private sealed interface AppRoute {
    data object Pairing : AppRoute

    data object Home : AppRoute

    data class Episodes(val show: ShowDto) : AppRoute

    data class MovieDetail(val movie: MovieDto) : AppRoute

    data class Player(
        val url: String,
        val sessionId: String?,
        val startPositionMs: Long = 0L,
        val returnTo: AppRoute = AppRoute.Home,
        val title: String? = null,
        val playbackMode: String? = null,
        val episodeId: String? = null,
    ) : AppRoute

    data class MemoryPhoto(
        val itemId: String,
        val title: String,
    ) : AppRoute

    data class GreekFreeTvShow(
        val group: GreekFreeTvShowGroup,
    ) : AppRoute

    data class OfficialPagePlayer(
        val episode: GreekFreeTvChannelDto,
        val playSelector: String,
    ) : AppRoute

    data class GreekFreeTvBrowserFallback(
        val episode: GreekFreeTvChannelDto,
    ) : AppRoute

    data class GreekFreeTvHandoff(
        val episode: GreekFreeTvChannelDto,
    ) : AppRoute
}

@Composable
fun PlixTvApp(
    baseUrl: String,
    tokenStore: TokenStore,
) {
    val scope = rememberCoroutineScope()
    val context = LocalContext.current
    var route by remember {
        mutableStateOf<AppRoute>(
            if (tokenStore.read()?.token.isNullOrBlank()) AppRoute.Pairing else AppRoute.Home,
        )
    }
    val selection = remember { ServerUrlSelection(baseUrl) }
    var serverUrl by remember { mutableStateOf(selection.url) }
    var pinEntry by remember { mutableStateOf(PinEntryState()) }
    val systemDeviceName =
        remember {
            Settings.Global.getString(context.contentResolver, Settings.Global.DEVICE_NAME)
        }
    val suggestedDeviceName = remember(systemDeviceName) { DeviceNamePolicy.suggestedName(systemDeviceName) }
    val pairingNameSuffix = remember { pairingNameSuffix() }
    var pairingError by remember { mutableStateOf<String?>(null) }
    var pairingBusy by remember { mutableStateOf(false) }
    var movies by remember { mutableStateOf<List<MovieDto>>(emptyList()) }
    var shows by remember { mutableStateOf<List<ShowDto>>(emptyList()) }
    var continueWatching by remember { mutableStateOf<List<ContinueWatchingItemDto>>(emptyList()) }
    var greekContinueWatching by remember { mutableStateOf<List<ContinueWatchingItemDto>>(emptyList()) }
    var greekCatalog by remember { mutableStateOf<List<GreekFreeTvChannelDto>>(emptyList()) }
    var greekTitleIds by remember { mutableStateOf<Set<String>>(emptySet()) }
    var greekSelectorConfig by remember {
        mutableStateOf<GreekFreeTvPlayerSelectorConfigDto?>(null)
    }
    var greekLoadKey by remember { mutableIntStateOf(0) }
    var greekMarkWatchedFailed by remember { mutableStateOf(false) }
    var pendingMarkWatched by remember { mutableStateOf<GreekFreeTvChannelDto?>(null) }
    var memories by remember { mutableStateOf<List<MemoryItemDto>>(emptyList()) }
    var episodeList by remember { mutableStateOf<List<EpisodeDto>>(emptyList()) }
    var showDetail by remember { mutableStateOf<ShowDetailDto?>(null) }
    var movieDetail by remember { mutableStateOf<MovieDetailDto?>(null) }
    var movieVersions by remember { mutableStateOf<List<MediaVersionDto>>(emptyList()) }
    var movieSelectedVersionId by remember { mutableStateOf<String?>(null) }
    var episodesLoading by remember { mutableStateOf(false) }
    var movieDetailLoading by remember { mutableStateOf(false) }
    var homeLoadKey by remember { mutableIntStateOf(0) }
    var episodesLoadKey by remember { mutableIntStateOf(0) }
    var movieDetailLoadKey by remember { mutableIntStateOf(0) }
    var movieWatchProviders by remember { mutableStateOf<WatchProvidersDto?>(null) }
    var showWatchProviders by remember { mutableStateOf<WatchProvidersDto?>(null) }
    var movieWatchProvidersLoading by remember { mutableStateOf(false) }
    var showWatchProvidersLoading by remember { mutableStateOf(false) }
    var watchHandoffStatus by remember { mutableStateOf<WatchHandoffStatus?>(null) }
    var watchFocusHint by remember { mutableStateOf<String?>(null) }
    val watchCatalog = remember { loadWatchProviderCatalog(context) }
    var watchPrefs by remember { mutableStateOf(readWatchOnPreferences(context)) }
    var settingsProviderOptions by remember {
        mutableStateOf<List<SettingsProviderOption>>(fallbackSettingsProviderOptions(watchCatalog))
    }
    var settingsRegionPickerOpen by remember { mutableStateOf(false) }
    val isTvPackageInstalled =
        remember(context) {
            { packageName: String ->
                try {
                    context.packageManager.getPackageInfo(packageName, 0)
                    true
                } catch (_: PackageManager.NameNotFoundException) {
                    false
                }
            }
        }
    var failureScreen by remember { mutableStateOf<FailureScreenState?>(null) }
    var homeTab by remember { mutableStateOf(HomeTab.Home) }
    var settingsCategory by remember { mutableStateOf(SettingsCategory.Server) }
    var settingsContent by remember { mutableStateOf<SettingsContent?>(null) }
    var settingsLoading by remember { mutableStateOf(false) }
    var unpairBusy by remember { mutableStateOf(false) }
    var unpairServerError by remember { mutableStateOf(false) }
    var updateBanner by remember { mutableStateOf<String?>(null) }
    val apkInstaller = remember(context) { ApkInstaller(context, context.packageName) }
    var settingsUpdateState by remember {
        mutableStateOf(
            initialSettingsUpdateState(
                installedVersionName = BuildConfig.VERSION_NAME,
                installedVersionCode = readInstalledVersionCode(context),
                canInstallUnknownApps = apkInstaller.canRequestPackageInstalls(),
            ),
        )
    }
    val clients =
        remember(tokenStore) {
            PlixClients(
                initialBaseUrl = baseUrl,
                tokenStore = tokenStore,
                capabilities = TvCapabilities::detect,
            )
        }
    LaunchedEffect(serverUrl) {
        clients.applyServerUrl(serverUrl)
    }
    val api = clients.api
    val settingsUpdateRunner =
        remember(api, context) {
            SettingsUpdateRunner(
                api = api,
                installedVersionCode = { readInstalledVersionCode(context) },
                deviceSdk = { Build.VERSION.SDK_INT },
                downloader =
                    ApkDownloader(
                        api = api,
                        updatesDir = FileUpdatesDir(context.cacheDir),
                    ),
                installer = apkInstaller,
            )
        }
    val serverDisplayName = serverCardLabel(clients.baseUrl, selection.discoveredName)
    val eventClient = clients.events
    val pairingRepository = clients.pairing
    DisposableEffect(route) {
        if (route != AppRoute.Pairing) {
            return@DisposableEffect onDispose {}
        }
        val browser =
            PlixNsdBrowser(context) { found ->
                selection.onDiscovered(
                    found = found,
                    displayName = hostFromServerUrl(found),
                )
                serverUrl = selection.url
            }
        browser.start()
        onDispose { browser.stop() }
    }
    val remote =
        remember {
            RemotePlayerController(
                onPlay = { url, sessionId, startPositionMs ->
                    route =
                        AppRoute.Player(
                            url = url,
                            sessionId = sessionId,
                            startPositionMs = startPositionMs,
                            title = CAST_PLAYER_TITLE,
                            playbackMode = playbackModeJsonFromStreamUrl(url),
                        )
                },
                onStop = {
                    if (route is AppRoute.Player) {
                        route = AppRoute.Home
                    }
                },
            )
        }
    val mainThreadRemote =
        remember(remote) {
            object : MediaPlayer {
                override fun load(url: String, sessionId: String?, startPositionMs: Long) {
                    scope.launch { remote.load(url, sessionId, startPositionMs) }
                }

                override fun pause() {
                    scope.launch { remote.pause() }
                }

                override fun resume() {
                    scope.launch { remote.resume() }
                }

                override fun seekMs(positionMs: Long) {
                    scope.launch { remote.seekMs(positionMs) }
                }

                override fun stop(sessionId: String?) {
                    scope.launch { remote.stop(sessionId) }
                }
            }
        }

    val pairedDeviceId = tokenStore.read()?.deviceId
    LaunchedEffect(pairedDeviceId, clients.baseUrl) {
        val stored = tokenStore.read()
        if (stored == null || stored.deviceId.isBlank()) {
            return@LaunchedEffect
        }
        launch {
            try {
                pairingRepository.publishReportedCapabilities()
            } catch (cancelled: CancellationException) {
                throw cancelled
            } catch (error: Exception) {
                logCapabilityReportFailure(error)
            }
        }
        eventClient.collect(
            deviceId = stored.deviceId,
            token = stored.token,
            player = mainThreadRemote,
        )
    }

    when (val current = route) {
        AppRoute.Pairing -> {
            PairingScreen(
                serverUrl = serverUrl,
                serverLabel = serverCardLabel(serverUrl, selection.discoveredName),
                manualServerEntry = selection.manual,
                onManualServerEntry = {
                    selection.onManual(serverUrl)
                    serverUrl = selection.url
                },
                onServerUrlChange = { value ->
                    selection.onManual(value)
                    serverUrl = selection.url
                },
                pinEntry = pinEntry,
                onPinDigit = { digit ->
                    pinEntry = pinEntry.appendDigit(digit)
                    pairingError = null
                },
                onPinBackspace = {
                    pinEntry = pinEntry.backspace()
                    pairingError = null
                },
                suggestedDeviceName = suggestedDeviceName,
                systemDeviceName = systemDeviceName,
                nameSuffix = pairingNameSuffix,
                onPairWithName = { deviceName ->
                    selection.beginPairing()
                    val repo = pairingRepository
                    val pin = pinEntry.digits
                    scope.launch {
                        pairingBusy = true
                        pairingError = null
                        try {
                            repo.pair(pin = pin, deviceName = deviceName)
                            clients.refreshTlsFromStore()
                            tokenStore.read()?.baseUrl?.let { stored ->
                                selection.onPaired(stored)
                                serverUrl = selection.url
                            }
                            route = AppRoute.Home
                        } catch (e: Exception) {
                            selection.pairingFailed()
                            pinEntry = PinEntryState()
                            pairingError = e.message ?: "Pairing failed"
                        } finally {
                            pairingBusy = false
                        }
                    }
                },
                error = pairingError,
                busy = pairingBusy,
            )
        }

        AppRoute.Home -> {
            LaunchedEffect(clients.baseUrl, tokenStore.read()?.token) {
                val token = tokenStore.read()?.token
                if (token.isNullOrBlank()) {
                    return@LaunchedEffect
                }
                val apkInstaller = ApkInstaller(context, context.packageName)
                val runner =
                    TvSelfUpdate(
                        api = api,
                        installedVersionCode = { readInstalledVersionCode(context) },
                        deviceSdk = { Build.VERSION.SDK_INT },
                        downloader =
                            ApkDownloader(
                                api = api,
                                updatesDir = FileUpdatesDir(context.cacheDir),
                            ),
                        installer = apkInstaller,
                        checkPrefs = UpdateCheckPrefs(context),
                    )
                when (val outcome = runner.runIfDue()) {
                    is TvSelfUpdateOutcome.Installing ->
                        updateBanner =
                            context.getString(
                                tv.plix.R.string.update_available_banner,
                                outcome.manifestVersion,
                            )
                    TvSelfUpdateOutcome.NeedsUnknownSources -> {
                        updateBanner = updateNoticeForOutcome(outcome)
                        apkInstaller.openUnknownSourcesSettings()
                    }
                    else -> updateNoticeForOutcome(outcome)?.let { notice -> updateBanner = notice }
                }
            }
            val homeFailure = failureScreen?.takeIf { it.returnTo == AppRoute.Home }
            val onRePairFromFailure = {
                tokenStore.clear()
                failureScreen = null
                selection.reset()
                route = AppRoute.Pairing
            }
            LaunchedEffect(watchPrefs.region) {
                if (!greekFreeTvLibraryVisible(watchPrefs.region) && homeTab == HomeTab.GreekFreeTv) {
                    homeTab = HomeTab.Home
                }
            }
            LaunchedEffect(clients.baseUrl, homeLoadKey, watchPrefs.region, greekLoadKey) {
                val failures = mutableListOf<Throwable>()
                try {
                    movies = api.listMovies()
                } catch (cancelled: CancellationException) {
                    throw cancelled
                } catch (e: Exception) {
                    failures += e
                    movies = emptyList()
                }
                try {
                    shows = api.listShows()
                } catch (cancelled: CancellationException) {
                    throw cancelled
                } catch (e: Exception) {
                    failures += e
                    shows = emptyList()
                }
                if (greekFreeTvLibraryVisible(watchPrefs.region)) {
                    try {
                        greekCatalog = api.listGreekFreeTvChannels(watchPrefs.region)
                    } catch (cancelled: CancellationException) {
                        throw cancelled
                    } catch (_: Exception) {
                        greekCatalog = emptyList()
                    }
                    try {
                        greekSelectorConfig = api.getGreekFreeTvPlayerSelectorConfig()
                    } catch (cancelled: CancellationException) {
                        throw cancelled
                    } catch (_: Exception) {
                        greekSelectorConfig = null
                    }
                } else {
                    greekCatalog = emptyList()
                    greekSelectorConfig = null
                }
                greekTitleIds = greekCatalog.map { row -> row.id }.toSet()
                try {
                    val split =
                        splitContinueWatching(
                            api.listContinueWatching(),
                            greekTitleIds,
                            greekFreeTvLibraryVisible(watchPrefs.region),
                        )
                    continueWatching = split.local
                    greekContinueWatching = split.greekOfficial
                } catch (cancelled: CancellationException) {
                    throw cancelled
                } catch (_: Exception) {
                    continueWatching = emptyList()
                    greekContinueWatching = emptyList()
                }
                try {
                    memories = api.listMemories()
                } catch (cancelled: CancellationException) {
                    throw cancelled
                } catch (_: Exception) {
                    memories = emptyList()
                }
                val first = failures.firstOrNull()
                failureScreen =
                    if (first != null) {
                        FailureScreenState(
                            description = describeLoadFailure(first, serverDisplayName),
                            returnTo = AppRoute.Home,
                            onRetry = {
                                failureScreen = null
                                homeLoadKey++
                            },
                        )
                    } else if (failureScreen?.returnTo == AppRoute.Home) {
                        null
                    } else {
                        failureScreen
                    }
            }
            LaunchedEffect(homeTab, settingsCategory) {
                if (homeTab != HomeTab.Settings) {
                    return@LaunchedEffect
                }
                settingsUpdateState =
                    reduceSettingsUpdate(
                        settingsUpdateState,
                        SettingsUpdateEvent.PermissionChanged(
                            canInstallUnknownApps = apkInstaller.canRequestPackageInstalls(),
                        ),
                    )
            }
            // First-title probe results per region; reset when the server URL changes.
            val settingsWatchProvidersByRegion =
                remember(clients.baseUrl) { mutableStateMapOf<String, List<WatchProviderDto>>() }
            LaunchedEffect(homeTab, settingsCategory, watchPrefs.region, clients.baseUrl) {
                if (homeTab != HomeTab.Settings || settingsCategory != SettingsCategory.Playback) {
                    return@LaunchedEffect
                }
                val regionKey = watchPrefs.region.uppercase()
                val fromServer =
                    settingsWatchProvidersByRegion[regionKey]
                        ?: run {
                            val probe = probeSettingsWatchProviders(api, regionKey)
                            if (probe.cacheable) {
                                settingsWatchProvidersByRegion[regionKey] = probe.providers
                            }
                            probe.providers
                        }
                settingsProviderOptions = mergeSettingsProviderOptions(fromServer, watchCatalog)
            }
            val settingsPlaybackContent =
                remember(watchPrefs, settingsProviderOptions) {
                    buildSettingsPlaybackContent(watchPrefs, settingsProviderOptions)
                }
            LaunchedEffect(clients.baseUrl, homeTab) {
                if (homeTab != HomeTab.Settings) {
                    return@LaunchedEffect
                }
                settingsLoading = true
                unpairServerError = false
                val stored = tokenStore.read()
                var serverInfo: tv.plix.api.ServerInfoDto? = null
                var ownDevice: tv.plix.api.DeviceDto? = null
                var serverReachable = false
                try {
                    serverInfo = api.serverInfo()
                    serverReachable = true
                } catch (cancelled: CancellationException) {
                    throw cancelled
                } catch (_: Exception) {
                    serverReachable = false
                }
                if (serverReachable) {
                    try {
                        ownDevice =
                            api.listDevices().find { device -> device.id == stored?.deviceId }
                    } catch (cancelled: CancellationException) {
                        throw cancelled
                    } catch (_: Exception) {
                        ownDevice = null
                    }
                }
                settingsContent =
                    buildSettingsContent(
                        serverUrl = clients.baseUrl,
                        serverInfo = serverInfo,
                        ownDevice = ownDevice,
                        appVersion = BuildConfig.VERSION_NAME,
                        hasToken = !stored?.token.isNullOrBlank(),
                        serverReachable = serverReachable,
                    )
                settingsLoading = false
            }
            TvScreen {
                Box(modifier = Modifier.fillMaxSize()) {
                    Column(modifier = Modifier.fillMaxSize()) {
                    updateBanner?.let { bannerMessage ->
                        UpdateBanner(message = bannerMessage)
                    }
                    val greekTabLabel = stringResource(R.string.greek_free_tv_tab)
                    HomeTopTabs(
                        selectedTab = homeTab,
                        showGreekFreeTvTab = greekFreeTvLibraryVisible(watchPrefs.region),
                        greekFreeTvTabLabel = greekTabLabel,
                        onSelect = { tab ->
                            homeTab = tab
                            if (tab == HomeTab.Settings) {
                                unpairServerError = false
                            }
                        },
                    )
                    when (homeTab) {
                        HomeTab.Home,
                        HomeTab.Movies,
                        HomeTab.TvShows,
                        ->
                            HomeScreen(
                                browseTab = homeTab,
                                movies = movies,
                                shows = shows,
                                continueWatching = continueWatching,
                                baseUrl = clients.baseUrl,
                                token = tokenStore.read()?.token.orEmpty(),
                                certSha256 = tokenStore.read()?.certSha256,
                                onResumeContinue = { item ->
                                    if (item.progressMode == "opened" ||
                                        resolveLibraryPlaybackPath(item.mediaId, greekTitleIds) !=
                                        GreekFreeTvPlaybackPath.LibraryMedia3
                                    ) {
                                        greekCatalog.find { row -> row.id == item.mediaId }?.let { episode ->
                                            playGreekFreeTvEpisode(
                                                scope = scope,
                                                api = api,
                                                episode = episode,
                                                selectorConfig = greekSelectorConfig,
                                                watchRegion = watchPrefs.region,
                                                onRoute = { next -> route = next },
                                            )
                                        }
                                    } else {
                                        playMedia(
                                            scope = scope,
                                            api = api,
                                            baseUrl = clients.baseUrl,
                                            mediaId = item.mediaId,
                                            mediaKind = item.mediaKind,
                                            title = continueWatchingResumeTitle(item),
                                            startPositionMs = item.positionMs ?: 0L,
                                            onPlayer = { url, sessionId, playbackMode, title, startPositionMs ->
                                                failureScreen = null
                                                route =
                                                    AppRoute.Player(
                                                        url = url,
                                                        sessionId = sessionId,
                                                        startPositionMs = startPositionMs,
                                                        title = title,
                                                        playbackMode = playbackMode,
                                                        episodeId =
                                                            if (item.mediaKind == "episode") {
                                                                item.mediaId
                                                            } else {
                                                                null
                                                            },
                                                    )
                                            },
                                            onFailure = { failure -> failureScreen = failure },
                                            returnTo = AppRoute.Home,
                                            serverDisplayName = serverDisplayName,
                                        )
                                    }
                                },
                                onPlay = { movie ->
                                    movieDetail = null
                                    movieDetailLoading = true
                                    failureScreen = null
                                    movieDetailLoadKey = 0
                                    route = AppRoute.MovieDetail(movie)
                                },
                                onOpenShow = { show ->
                                    episodeList = emptyList()
                                    episodesLoading = true
                                    failureScreen = null
                                    episodesLoadKey = 0
                                    route = AppRoute.Episodes(show)
                                },
                            )
                        HomeTab.GreekFreeTv -> {
                            Column(modifier = Modifier.fillMaxSize()) {
                            if (greekMarkWatchedFailed) {
                                Text(
                                    text = stringResource(R.string.greek_free_tv_mark_watched_failed),
                                    color = MaterialTheme.colorScheme.error,
                                    modifier = Modifier.padding(horizontal = 16.dp, vertical = 8.dp),
                                )
                            }
                            GreekFreeTvHomeScreen(
                                catalog = greekCatalog,
                                continueWatching = greekContinueWatching,
                                baseUrl = clients.baseUrl,
                                token = tokenStore.read()?.token.orEmpty(),
                                certSha256 = tokenStore.read()?.certSha256,
                                onOpenShow = { group ->
                                    route = AppRoute.GreekFreeTvShow(group)
                                },
                                onPlayEpisode = { episode ->
                                    playGreekFreeTvEpisode(
                                        scope = scope,
                                        api = api,
                                        episode = episode,
                                        selectorConfig = greekSelectorConfig,
                                        watchRegion = watchPrefs.region,
                                        onRoute = { next -> route = next },
                                    )
                                },
                                onMarkWatched = { episode ->
                                    markGreekEpisodeWatched(
                                        scope = scope,
                                        api = api,
                                        episode = episode,
                                        onDone = {
                                            greekMarkWatchedFailed = false
                                            greekLoadKey++
                                        },
                                        onError = { greekMarkWatchedFailed = true },
                                    )
                                },
                                modifier = Modifier.weight(1f).fillMaxWidth(),
                            )
                            }
                        }
                        HomeTab.Memories ->
                            MemoriesBrowseScreen(
                                items = memories,
                                baseUrl = clients.baseUrl,
                                token = tokenStore.read()?.token.orEmpty(),
                                certSha256 = tokenStore.read()?.certSha256,
                                onOpenPhoto = { item ->
                                    failureScreen = null
                                    route =
                                        AppRoute.MemoryPhoto(
                                            itemId = item.id,
                                            title = memoryDisplayTitle(item),
                                        )
                                },
                                onPlayVideo = { item ->
                                    playMedia(
                                        scope = scope,
                                        api = api,
                                        baseUrl = clients.baseUrl,
                                        mediaId = item.id,
                                        mediaKind = memoryVideoPlaybackMediaKind(),
                                        title = memoryDisplayTitle(item),
                                        onPlayer = { url, sessionId, playbackMode, title, startPositionMs ->
                                            failureScreen = null
                                            route =
                                                AppRoute.Player(
                                                    url = url,
                                                    sessionId = sessionId,
                                                    startPositionMs = startPositionMs,
                                                    title = title,
                                                    playbackMode = playbackMode,
                                                )
                                        },
                                        onFailure = { failure -> failureScreen = failure },
                                        returnTo = AppRoute.Home,
                                        serverDisplayName = serverDisplayName,
                                    )
                                },
                                modifier = Modifier.fillMaxSize(),
                            )
                        HomeTab.Settings -> {
                            val content = settingsContent
                            if (settingsLoading || content == null) {
                                Text(text = "Loading settings…", style = MaterialTheme.typography.bodyLarge)
                            } else {
                                SettingsScreen(
                                    content = content,
                                    playback = settingsPlaybackContent,
                                    regionPickerOpen = settingsRegionPickerOpen,
                                    onOpenRegionPicker = { settingsRegionPickerOpen = true },
                                    onDismissRegionPicker = { settingsRegionPickerOpen = false },
                                    onSelectRegion = { region ->
                                        val next = watchPrefs.copy(region = region.uppercase())
                                        watchPrefs = next
                                        writeWatchOnPreferences(context, next)
                                    },
                                    onTogglePlaybackProvider = { providerId ->
                                        val next =
                                            watchPrefs.copy(
                                                subscribedProviderIds =
                                                    toggleSubscribedProviderId(
                                                        watchPrefs.subscribedProviderIds,
                                                        providerId,
                                                    ),
                                            )
                                        watchPrefs = next
                                        writeWatchOnPreferences(context, next)
                                    },
                                    onToggleShowAllServices = {
                                        val next =
                                            watchPrefs.copy(
                                                showAllServices = !watchPrefs.showAllServices,
                                            )
                                        watchPrefs = next
                                        writeWatchOnPreferences(context, next)
                                    },
                                    category = settingsCategory,
                                    onCategory = { settingsCategory = it },
                                    updateState = settingsUpdateState,
                                    onCheckForUpdates = {
                                        settingsUpdateState =
                                            reduceSettingsUpdate(
                                                settingsUpdateState,
                                                SettingsUpdateEvent.CheckRequested,
                                            )
                                        scope.launch {
                                            val event = settingsUpdateRunner.checkForUpdates()
                                            settingsUpdateState = reduceSettingsUpdate(settingsUpdateState, event)
                                        }
                                    },
                                    onDownloadAndInstall = {
                                        val manifest =
                                            (settingsUpdateState as? SettingsUpdateUiState.Available)?.manifest
                                                ?: return@SettingsScreen
                                        settingsUpdateState =
                                            reduceSettingsUpdate(
                                                settingsUpdateState,
                                                SettingsUpdateEvent.DownloadAndInstallRequested,
                                            )
                                        scope.launch {
                                            val event =
                                                settingsUpdateRunner.downloadAndInstall(manifest) {
                                                    downloadedBytes,
                                                    totalBytes,
                                                    ->
                                                    scope.launch(Dispatchers.Main.immediate) {
                                                        settingsUpdateState =
                                                            reduceSettingsUpdate(
                                                                settingsUpdateState,
                                                                SettingsUpdateEvent.DownloadProgress(
                                                                    downloadedBytes = downloadedBytes,
                                                                    totalBytes = totalBytes,
                                                                ),
                                                            )
                                                    }
                                                }
                                            settingsUpdateState = reduceSettingsUpdate(settingsUpdateState, event)
                                        }
                                    },
                                    onOpenUnknownSourcesSettings = {
                                        apkInstaller.openUnknownSourcesSettings()
                                    },
                                    onUnpair = {
                                        scope.launch {
                                            unpairBusy = true
                                            unpairServerError = false
                                            try {
                                                pairingRepository.unpair()
                                                clients.refreshTlsFromStore()
                                                selection.reset()
                                                homeTab = HomeTab.Home
                                                route = AppRoute.Pairing
                                            } catch (cancelled: CancellationException) {
                                                throw cancelled
                                            } catch (_: UnpairServerException) {
                                                unpairServerError = true
                                            } finally {
                                                unpairBusy = false
                                            }
                                        }
                                    },
                                    unpairBusy = unpairBusy,
                                    unpairServerError = unpairServerError,
                                    onForgetOnThisTv = {
                                        pairingRepository.forgetOnThisTv()
                                        clients.refreshTlsFromStore()
                                        selection.reset()
                                        unpairServerError = false
                                        homeTab = HomeTab.Home
                                        route = AppRoute.Pairing
                                    },
                                )
                            }
                        }
                    }
                    }
                    if (homeFailure != null) {
                        FailureStateScreen(
                            state = homeFailure,
                            onDismiss = { failureScreen = null },
                            onRePair = onRePairFromFailure,
                            modifier = Modifier.fillMaxSize(),
                        )
                    }
                    pendingMarkWatched?.let { episode ->
                        MarkWatchedPromptDialog(
                            onConfirm = {
                                pendingMarkWatched = null
                                markGreekEpisodeWatched(
                                    scope = scope,
                                    api = api,
                                    episode = episode,
                                    onDone = {
                                        greekMarkWatchedFailed = false
                                        greekLoadKey++
                                    },
                                    onError = { greekMarkWatchedFailed = true },
                                )
                            },
                            onDismiss = { pendingMarkWatched = null },
                            modifier = Modifier.fillMaxSize(),
                        )
                    }
                }
            }
        }

        is AppRoute.GreekFreeTvShow -> {
            val group = current.group
            BackHandler { route = AppRoute.Home }
            GreekFreeTvShowScreen(
                group = group,
                continueWatchingIds = greekContinueWatching.map { it.mediaId }.toSet(),
                resumeEpisodeId =
                    resumeGreekFreeTvEpisodeId(
                        group,
                        greekContinueWatching.map { it.mediaId },
                    ),
                baseUrl = clients.baseUrl,
                token = tokenStore.read()?.token.orEmpty(),
                certSha256 = tokenStore.read()?.certSha256,
                onPlay = { episode ->
                    playGreekFreeTvEpisode(
                        scope = scope,
                        api = api,
                        episode = episode,
                        selectorConfig = greekSelectorConfig,
                        watchRegion = watchPrefs.region,
                        onRoute = { next -> route = next },
                    )
                },
                onMarkWatched = { episode ->
                    markGreekEpisodeWatched(
                        scope = scope,
                        api = api,
                        episode = episode,
                        onDone = {
                            greekMarkWatchedFailed = false
                            greekLoadKey++
                        },
                        onError = { greekMarkWatchedFailed = true },
                    )
                },
                onBack = { route = AppRoute.Home },
                modifier = Modifier.fillMaxSize(),
            )
        }

        is AppRoute.OfficialPagePlayer -> {
            val episode = current.episode
            OfficialPageWebViewScreen(
                officialPageUrl = episode.officialPageUrl,
                playSelector = current.playSelector,
                onRequestClose = {
                    pendingMarkWatched = episode
                    route = AppRoute.Home
                    homeTab = HomeTab.GreekFreeTv
                },
                onLoadFailed = {
                    route = AppRoute.GreekFreeTvBrowserFallback(episode)
                },
                onAutoplayTimedOut = {
                    route = AppRoute.GreekFreeTvBrowserFallback(episode)
                },
                modifier = Modifier.fillMaxSize(),
            )
        }

        is AppRoute.GreekFreeTvBrowserFallback -> {
            val episode = current.episode
            BackHandler { route = AppRoute.Home }
            GreekFreeTvBrowserFallbackScreen(
                officialPageUrl = episode.officialPageUrl,
                onOpenBrowser = {
                    openOfficialPageInBrowser(context, episode.officialPageUrl)
                },
                onTryAgain = {
                    route =
                        AppRoute.OfficialPagePlayer(
                            episode,
                            officialPagePlaySelectorForChannel(
                                episode.channelId,
                                greekSelectorConfig,
                            ),
                        )
                },
                onBack = { route = AppRoute.Home },
                modifier = Modifier.fillMaxSize(),
            )
        }

        is AppRoute.GreekFreeTvHandoff -> {
            val episode = current.episode
            val packageName =
                handoffPackageForChannel(episode.channelId, greekSelectorConfig)
            BackHandler { route = AppRoute.Home }
            GreekFreeTvHandoffScreen(
                providerName = greekChannelDisplayName(episode.channelId),
                packageName = packageName,
                officialPageUrl = episode.officialPageUrl,
                isAppInstalled = isTvPackageInstalled,
                onLaunchApp = { pkg ->
                    executeWatchHandoffAction(
                        context,
                        WatchHandoffAction.LaunchPackage(
                            packageName = pkg,
                            searchHint = null,
                            providerName = greekChannelDisplayName(episode.channelId),
                        ),
                    )
                },
                onOpenBrowser = { url -> openOfficialPageInBrowser(context, url) },
                onBack = { route = AppRoute.Home },
                modifier = Modifier.fillMaxSize(),
            )
        }

        is AppRoute.MovieDetail -> {
            val listing = current.movie
            val movieReturn = AppRoute.MovieDetail(listing)
            val movieFailure = failureScreen?.takeIf { it.returnTo == movieReturn }
            val onRePairFromFailure = {
                tokenStore.clear()
                failureScreen = null
                selection.reset()
                route = AppRoute.Pairing
            }
            LaunchedEffect(listing.id, movieDetailLoadKey) {
                watchHandoffStatus = null
                watchFocusHint = null
                movieDetailLoading = true
                movieVersions = emptyList()
                movieSelectedVersionId = null
                try {
                    movieDetail = api.getMovie(listing.id)
                    if (failureScreen?.returnTo == movieReturn) {
                        failureScreen = null
                    }
                } catch (cancelled: CancellationException) {
                    throw cancelled
                } catch (e: Exception) {
                    movieDetail = null
                    movieVersions = emptyList()
                    movieSelectedVersionId = null
                    failureScreen =
                        FailureScreenState(
                            description = describeLoadFailure(e, serverDisplayName),
                            returnTo = movieReturn,
                            onRetry = {
                                failureScreen = null
                                movieDetailLoadKey++
                            },
                        )
                } finally {
                    movieDetailLoading = false
                }
                val versions =
                    try {
                        api.listMovieVersions(listing.id)
                    } catch (cancelled: CancellationException) {
                        throw cancelled
                    } catch (_: Exception) {
                        emptyList()
                    }
                movieVersions = versions
                val defaultVersionId = pickDefaultMovieVersionId(versions, TvCapabilities.detect())
                movieSelectedVersionId = defaultVersionId
            }
            LaunchedEffect(listing.id, movieDetailLoadKey, watchPrefs.region) {
                movieWatchProvidersLoading = true
                movieWatchProviders = null
                movieWatchProviders =
                    fetchWatchProvidersOrNull {
                        api.getMovieWatchProviders(listing.id, region = watchPrefs.region)
                    }
                movieWatchProvidersLoading = false
            }
            BackHandler { route = AppRoute.Home }
            val storedDevice = tokenStore.read()
            val detail = movieDetail
            val movieWatchSplit =
                remember(movieWatchProviders, watchPrefs) {
                    splitWatchProvidersForDisplay(
                        movieWatchProviders?.providers.orEmpty(),
                        watchPrefs,
                    )
                }
            val movieDefaultVersionId =
                remember(movieVersions) {
                    pickDefaultMovieVersionId(movieVersions, TvCapabilities.detect())
                }
            Box(modifier = Modifier.fillMaxSize()) {
                if (detail != null) {
                    MovieDetailScreen(
                        movie = detail,
                        baseUrl = clients.baseUrl,
                        token = storedDevice?.token,
                        certSha256 = storedDevice?.certSha256,
                        loading = movieDetailLoading,
                        error = null,
                        watchVisibleProviders = movieWatchSplit.visible,
                        watchHiddenProviderNames = movieWatchSplit.hiddenForNote.map { it.name },
                        watchProvidersLoading = movieWatchProvidersLoading,
                        watchHandoffStatus = watchHandoffStatus,
                        watchFocusHint = watchFocusHint,
                        isGreekOperatorProvider = watchCatalog::isGreekOperator,
                        onWatchProviderFocus = { provider ->
                            watchFocusHint = watchOnFocusHint(provider.name)
                        },
                        onWatchProviderSelect = { provider ->
                            val action =
                                watchHandoffActionForProvider(
                                    catalog = watchCatalog,
                                    provider = provider,
                                    titleSearchHint = watchTitleSearchHint(detail.title, detail.year),
                                    isPackageInstalled = isTvPackageInstalled,
                                )
                            watchHandoffStatus = executeWatchHandoffAction(context, action)
                        },
                        versions = movieVersions,
                        selectedVersionId = movieSelectedVersionId,
                        defaultVersionId = movieDefaultVersionId,
                        onVersionSelect = { version -> movieSelectedVersionId = version.id },
                        onResume = {
                            startMoviePlayback(
                                scope = scope,
                                api = api,
                                baseUrl = clients.baseUrl,
                                detail = detail,
                                versions = movieVersions,
                                selectedVersionId = movieSelectedVersionId,
                                fromStart = false,
                                movieReturn = movieReturn,
                                serverDisplayName = serverDisplayName,
                                onFailure = { failure -> failureScreen = failure },
                                onPlayer = { url, sessionId, playbackMode, title, startPositionMs ->
                                    failureScreen = null
                                    route =
                                        AppRoute.Player(
                                            url = url,
                                            sessionId = sessionId,
                                            startPositionMs = startPositionMs,
                                            returnTo = movieReturn,
                                            title = title,
                                            playbackMode = playbackMode,
                                            episodeId = null,
                                        )
                                },
                            )
                        },
                        onPlayFromStart = {
                            startMoviePlayback(
                                scope = scope,
                                api = api,
                                baseUrl = clients.baseUrl,
                                detail = detail,
                                versions = movieVersions,
                                selectedVersionId = movieSelectedVersionId,
                                fromStart = true,
                                movieReturn = movieReturn,
                                serverDisplayName = serverDisplayName,
                                onFailure = { failure -> failureScreen = failure },
                                onPlayer = { url, sessionId, playbackMode, title, startPositionMs ->
                                    failureScreen = null
                                    route =
                                        AppRoute.Player(
                                            url = url,
                                            sessionId = sessionId,
                                            startPositionMs = startPositionMs,
                                            returnTo = movieReturn,
                                            title = title,
                                            playbackMode = playbackMode,
                                            episodeId = null,
                                        )
                                },
                            )
                        },
                        modifier = Modifier.fillMaxSize(),
                    )
                }
                if (movieFailure != null) {
                    FailureStateScreen(
                        state = movieFailure,
                        onDismiss = { failureScreen = null },
                        onRePair = onRePairFromFailure,
                        modifier = Modifier.fillMaxSize(),
                    )
                }
            }
        }

        is AppRoute.Episodes -> {
            val show = current.show
            val episodesReturn = AppRoute.Episodes(show)
            val episodesFailure = failureScreen?.takeIf { it.returnTo == episodesReturn }
            val onRePairFromFailure = {
                tokenStore.clear()
                failureScreen = null
                selection.reset()
                route = AppRoute.Pairing
            }
            LaunchedEffect(show.id, episodesLoadKey) {
                watchHandoffStatus = null
                watchFocusHint = null
                episodesLoading = true
                try {
                    showDetail = api.getShow(show.id)
                    episodeList = api.listShowEpisodes(show.id)
                    if (failureScreen?.returnTo == episodesReturn) {
                        failureScreen = null
                    }
                } catch (cancelled: CancellationException) {
                    throw cancelled
                } catch (e: Exception) {
                    showDetail = null
                    episodeList = emptyList()
                    failureScreen =
                        FailureScreenState(
                            description = describeLoadFailure(e, serverDisplayName),
                            returnTo = episodesReturn,
                            onRetry = {
                                failureScreen = null
                                episodesLoadKey++
                            },
                        )
                } finally {
                    episodesLoading = false
                }
            }
            LaunchedEffect(show.id, episodesLoadKey, watchPrefs.region) {
                showWatchProvidersLoading = true
                showWatchProviders = null
                showWatchProviders =
                    fetchWatchProvidersOrNull {
                        api.getShowWatchProviders(show.id, region = watchPrefs.region)
                    }
                showWatchProvidersLoading = false
            }
            BackHandler { route = AppRoute.Home }
            val storedDevice = tokenStore.read()
            val detail = showDetail
            val screenTitle = detail?.title ?: show.title
            val resumeEpisode = findEpisodeById(episodeList, detail?.resumeEpisodeId)
            val showWatchSplit =
                remember(showWatchProviders, watchPrefs) {
                    splitWatchProvidersForDisplay(
                        showWatchProviders?.providers.orEmpty(),
                        watchPrefs,
                    )
                }
            Box(modifier = Modifier.fillMaxSize()) {
            ShowEpisodesScreen(
                showTitle = screenTitle,
                seasonCount = detail?.seasonCount ?: show.seasonCount,
                episodeCount = detail?.episodeCount ?: show.episodeCount,
                expectedEpisodeCount =
                    showExpectedEpisodeCount(
                        detailExpected = detail?.expectedEpisodeCount,
                        showExpectedEpisodeCount = show.expectedEpisodeCount,
                    ),
                posterUrl = detail?.posterUrl ?: show.posterUrl,
                baseUrl = clients.baseUrl,
                token = storedDevice?.token,
                certSha256 = storedDevice?.certSha256,
                seasons = detail?.seasons ?: emptyList(),
                resumeEpisode = resumeEpisode,
                episodes = episodeList,
                loading = episodesLoading,
                error = null,
                watchVisibleProviders = showWatchSplit.visible,
                watchHiddenProviderNames = showWatchSplit.hiddenForNote.map { it.name },
                watchProvidersLoading = showWatchProvidersLoading,
                watchHandoffStatus = watchHandoffStatus,
                watchFocusHint = watchFocusHint,
                isGreekOperatorProvider = watchCatalog::isGreekOperator,
                onWatchProviderFocus = { provider ->
                    watchFocusHint = watchOnFocusHint(provider.name)
                },
                onWatchProviderSelect = { provider ->
                    val action =
                        watchHandoffActionForProvider(
                            catalog = watchCatalog,
                            provider = provider,
                            titleSearchHint = watchTitleSearchHint(screenTitle),
                            isPackageInstalled = isTvPackageInstalled,
                        )
                    watchHandoffStatus = executeWatchHandoffAction(context, action)
                },
                onResume = { episode ->
                    playShowEpisode(
                        scope = scope,
                        api = api,
                        baseUrl = clients.baseUrl,
                        showTitle = screenTitle,
                        episode = episode,
                        startPositionMs = episodeStartPositionMs(episode, fromStart = false),
                        episodesReturn = episodesReturn,
                        serverDisplayName = serverDisplayName,
                        onPlayerReady = { failureScreen = null },
                        onRoute = { route = it },
                        onFailure = { failureScreen = it },
                    )
                },
                onPlayFromStart = { episode ->
                    playShowEpisode(
                        scope = scope,
                        api = api,
                        baseUrl = clients.baseUrl,
                        showTitle = screenTitle,
                        episode = episode,
                        startPositionMs = 0L,
                        episodesReturn = episodesReturn,
                        serverDisplayName = serverDisplayName,
                        onPlayerReady = { failureScreen = null },
                        onRoute = { route = it },
                        onFailure = { failureScreen = it },
                    )
                },
                onPlayEpisode = { row ->
                    if (!shouldRequestPlayback(row)) {
                        return@ShowEpisodesScreen
                    }
                    playMedia(
                        scope = scope,
                        api = api,
                        baseUrl = clients.baseUrl,
                        mediaId = row.mediaId,
                        mediaKind = row.mediaKind,
                        title = "$screenTitle · ${row.label}",
                        startPositionMs = row.startPositionMs,
                        onPlayer = { url, sessionId, playbackMode, title, startPositionMs ->
                            failureScreen = null
                            route =
                                AppRoute.Player(
                                    url = url,
                                    sessionId = sessionId,
                                    startPositionMs = startPositionMs,
                                    returnTo = episodesReturn,
                                    title = title,
                                    playbackMode = playbackMode,
                                    episodeId = row.mediaId,
                                )
                        },
                        onFailure = { failure -> failureScreen = failure },
                        returnTo = episodesReturn,
                        serverDisplayName = serverDisplayName,
                    )
                },
                modifier = Modifier.fillMaxSize(),
            )
                if (episodesFailure != null) {
                    FailureStateScreen(
                        state = episodesFailure,
                        onDismiss = { failureScreen = null },
                        onRePair = onRePairFromFailure,
                        modifier = Modifier.fillMaxSize(),
                    )
                }
            }
        }

        is AppRoute.MemoryPhoto -> {
            val token = tokenStore.read()?.token.orEmpty()
            BackHandler {
                route = AppRoute.Home
                homeTab = HomeTab.Memories
            }
            MemoryPhotoScreen(
                mediaId = current.itemId,
                title = current.title,
                baseUrl = clients.baseUrl,
                token = token,
                certSha256 = tokenStore.read()?.certSha256,
                onBack = {
                    route = AppRoute.Home
                    homeTab = HomeTab.Memories
                },
                modifier = Modifier.fillMaxSize(),
            )
        }

        is AppRoute.Player -> {
            val stored = tokenStore.read()
            var playerError by remember(current.url) { mutableStateOf<String?>(null) }
            var nextEpisode by remember(current.episodeId) { mutableStateOf<EpisodeDto?>(null) }
            LaunchedEffect(current.episodeId) {
                nextEpisode = null
                val episodeId = current.episodeId ?: return@LaunchedEffect
                nextEpisode =
                    runCatching { api.getNextEpisode(episodeId) }
                        .getOrNull()
            }
            val mediaPlayer =
                remember(stored?.token, stored?.certSha256) {
                    Media3Player(
                        context,
                        authToken = stored?.token,
                        certSha256 = stored?.certSha256,
                    )
                }
            DisposableEffect(mediaPlayer) {
                onDispose {
                    remote.detach(mediaPlayer)
                    mediaPlayer.release()
                }
            }
            BackHandler { route = current.returnTo }
            LaunchedEffect(current.url, current.sessionId, current.startPositionMs) {
                remote.showing(current.sessionId)
                mediaPlayer.load(current.url, current.sessionId, current.startPositionMs)
                remote.attach(mediaPlayer)
            }
            LaunchedEffect(current.sessionId, mediaPlayer) {
                val sessionId = current.sessionId
                if (sessionId.isNullOrBlank()) {
                    return@LaunchedEffect
                }
                reportSessionProgress(
                    sessionId = sessionId,
                    readPositionMs = { mediaPlayer.currentPositionMs() },
                    publish = { id, positionMs -> api.putSessionPosition(id, positionMs) },
                )
            }
            DisposableEffect(current.sessionId) {
                onDispose {
                    val sessionId = current.sessionId
                    if (!sessionId.isNullOrBlank()) {
                        scope.launch {
                            runCatching { api.deletePlaybackSession(sessionId) }
                        }
                    }
                }
            }
            PlayerScreen(
                player = mediaPlayer.player,
                mediaPlayer = mediaPlayer,
                readPositionMs = { mediaPlayer.currentPositionMs() },
                readDurationMs = { mediaPlayer.durationMs() },
                streamUrl = current.url,
                nextEpisode = nextEpisode,
                onPlayNextEpisode =
                    nextEpisode?.let { successor ->
                        {
                            val (mediaId, mediaKind) = nextEpisodeMediaRequest(successor)
                            val returnTo = current.returnTo
                            val showTitle = current.title?.substringBefore(" · ").orEmpty()
                            playMedia(
                                scope = scope,
                                api = api,
                                baseUrl = clients.baseUrl,
                                mediaId = mediaId,
                                mediaKind = mediaKind,
                                title =
                                    if (showTitle.isNotEmpty()) {
                                        "$showTitle · S${successor.seasonNumber} E${successor.episodeNumber} ${successor.title.orEmpty()}".trim()
                                    } else {
                                        "S${successor.seasonNumber} E${successor.episodeNumber} ${successor.title.orEmpty()}".trim()
                                    },
                                returnTo = returnTo,
                                serverDisplayName = serverDisplayName,
                                onPlayer = { url, sessionId, playbackMode, title, startPositionMs ->
                                    route =
                                        AppRoute.Player(
                                            url = url,
                                            sessionId = sessionId,
                                            startPositionMs = startPositionMs,
                                            returnTo = returnTo,
                                            title = title,
                                            playbackMode = playbackMode,
                                            episodeId = mediaId,
                                        )
                                },
                                onFailure = { failure ->
                                    playerError = failure.description.body
                                },
                            )
                        }
                    },
                errorMessage = playerError,
                header =
                    buildPlayerHeader(
                        title = current.title,
                        playbackMode = current.playbackMode?.let(::playbackModeLabel),
                    ),
                modifier = Modifier.fillMaxSize(),
            )
        }
    }
}

private data class FailureScreenState(
    val description: PlaybackFailureDescription,
    val returnTo: AppRoute,
    val onRetry: (() -> Unit)?,
)

@Composable
private fun FailureStateScreen(
    state: FailureScreenState,
    onDismiss: () -> Unit,
    onRePair: () -> Unit,
    modifier: Modifier = Modifier,
) {
    StateScreen(
        description = state.description,
        modifier = modifier,
        onBack = onDismiss,
        onPrimaryAction = {
            when (state.description.primaryAction) {
                StateScreenAction.Back,
                StateScreenAction.Ok,
                -> onDismiss()
                StateScreenAction.Retry -> state.onRetry?.invoke() ?: onDismiss()
            }
        },
        onSecondaryAction =
            if (state.description.showRePairSecondary) {
                onRePair
            } else {
                null
            },
    )
}

private fun playShowEpisode(
    scope: CoroutineScope,
    api: PlixApi,
    baseUrl: String,
    showTitle: String,
    episode: EpisodeDto,
    startPositionMs: Long,
    episodesReturn: AppRoute,
    serverDisplayName: String,
    onPlayerReady: () -> Unit,
    onRoute: (AppRoute) -> Unit,
    onFailure: (FailureScreenState) -> Unit,
) {
    playMedia(
        scope = scope,
        api = api,
        baseUrl = baseUrl,
        mediaId = episode.id,
        mediaKind = "episode",
        title = "$showTitle · ${episodeRowTitle(episode)}",
        startPositionMs = startPositionMs,
        onPlayer = { url, sessionId, playbackMode, title, positionMs ->
            onPlayerReady()
            onRoute(
                AppRoute.Player(
                    url = url,
                    sessionId = sessionId,
                    startPositionMs = positionMs,
                    returnTo = episodesReturn,
                    title = title,
                    playbackMode = playbackMode,
                    episodeId = episode.id,
                ),
            )
        },
        onFailure = onFailure,
        returnTo = episodesReturn,
        serverDisplayName = serverDisplayName,
    )
}

private fun startMoviePlayback(
    scope: CoroutineScope,
    api: PlixApi,
    baseUrl: String,
    detail: MovieDetailDto,
    versions: List<MediaVersionDto>,
    selectedVersionId: String?,
    fromStart: Boolean,
    movieReturn: AppRoute,
    serverDisplayName: String,
    onPlayer: (
        url: String,
        sessionId: String?,
        playbackMode: String,
        title: String,
        startPositionMs: Long,
    ) -> Unit,
    onFailure: (FailureScreenState) -> Unit,
) {
    val mediaId =
        moviePlaybackMediaId(
            catalogId = detail.id,
            versions = versions,
            selectedVersionId = selectedVersionId,
            caps = TvCapabilities.detect(),
        )
    playMedia(
        scope = scope,
        api = api,
        baseUrl = baseUrl,
        mediaId = mediaId,
        mediaKind = "movie",
        title = detail.title,
        startPositionMs = movieStartPositionMs(detail, fromStart),
        onPlayer = onPlayer,
        onFailure = onFailure,
        returnTo = movieReturn,
        serverDisplayName = serverDisplayName,
    )
}

private fun playGreekFreeTvEpisode(
    scope: CoroutineScope,
    api: PlixApi,
    episode: GreekFreeTvChannelDto,
    selectorConfig: GreekFreeTvPlayerSelectorConfigDto?,
    watchRegion: String,
    onRoute: (AppRoute) -> Unit,
) {
    if (!greekFreeTvLibraryVisible(watchRegion)) {
        return
    }
    scope.launch {
        try {
            val config =
                try {
                    api.getGreekFreeTvPlayerSelectorConfig()
                } catch (cancelled: CancellationException) {
                    throw cancelled
                } catch (_: Exception) {
                    selectorConfig ?: throw IllegalStateException("Selector config unavailable")
                }
            api.putProgress(
                episode.id,
                ProgressWriteDto(opened = true),
            )
            val path =
                resolveGreekFreeTvPlaybackPath(
                    watchRegion = watchRegion,
                    channelId = episode.channelId,
                    selectorConfig = config,
                )
            val next =
                when (path) {
                    GreekFreeTvPlaybackPath.OfficialWebView ->
                        AppRoute.OfficialPagePlayer(
                            episode,
                            officialPagePlaySelectorForChannel(episode.channelId, config),
                        )
                    GreekFreeTvPlaybackPath.OfficialHandoff ->
                        AppRoute.GreekFreeTvHandoff(episode)
                    GreekFreeTvPlaybackPath.BrowserFallback ->
                        AppRoute.GreekFreeTvBrowserFallback(episode)
                    GreekFreeTvPlaybackPath.Hidden,
                    GreekFreeTvPlaybackPath.LibraryMedia3,
                    -> return@launch
                }
            onRoute(next)
        } catch (cancelled: CancellationException) {
            throw cancelled
        } catch (_: Exception) {
            onRoute(AppRoute.GreekFreeTvBrowserFallback(episode))
        }
    }
}

private fun markGreekEpisodeWatched(
    scope: CoroutineScope,
    api: PlixApi,
    episode: GreekFreeTvChannelDto,
    onDone: () -> Unit,
    onError: () -> Unit,
) {
    scope.launch {
        try {
            api.putProgress(
                episode.id,
                ProgressWriteDto(watched = true),
            )
            onDone()
        } catch (cancelled: CancellationException) {
            throw cancelled
        } catch (_: Exception) {
            onError()
        }
    }
}

private fun playMedia(
    scope: CoroutineScope,
    api: PlixApi,
    baseUrl: String,
    mediaId: String,
    mediaKind: String,
    title: String,
    returnTo: AppRoute,
    serverDisplayName: String,
    startPositionMs: Long = 0L,
    onPlayer: (
        url: String,
        sessionId: String?,
        playbackMode: String,
        title: String,
        startPositionMs: Long,
    ) -> Unit,
    onFailure: (FailureScreenState) -> Unit,
) {
    scope.launch {
        suspend fun attempt() {
            try {
                val session = api.createPlaybackSession(mediaId = mediaId, mediaKind = mediaKind)
                val streamUrl =
                    when (
                        val decision =
                            mapSession(
                                jsonMode = session.mode,
                                url = session.url,
                                reason = session.reason,
                                baseUrl = baseUrl,
                            )
                    ) {
                        is PlaybackDecision.DirectPlay -> decision.url
                        is PlaybackDecision.Transcode -> decision.url
                        is PlaybackDecision.Unavailable -> {
                            onFailure(
                                FailureScreenState(
                                    description = describePlaybackFailure(decision.reason),
                                    returnTo = returnTo,
                                    onRetry = null,
                                ),
                            )
                            return
                        }
                        is PlaybackDecision.Unsupported -> {
                            onFailure(
                                FailureScreenState(
                                    description = describePlaybackFailure(decision.reason),
                                    returnTo = returnTo,
                                    onRetry = null,
                                ),
                            )
                            return
                        }
                    }
                onPlayer(streamUrl, session.sessionId, session.mode, title, startPositionMs)
            } catch (cancelled: CancellationException) {
                throw cancelled
            } catch (error: Exception) {
                onFailure(
                    FailureScreenState(
                        description = describePlaybackFailure(error, serverDisplayName),
                        returnTo = returnTo,
                        onRetry = { scope.launch { attempt() } },
                    ),
                )
            }
        }
        attempt()
    }
}
