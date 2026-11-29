package tv.plix

import android.os.Bundle
import android.provider.Settings
import androidx.activity.ComponentActivity
import androidx.activity.compose.BackHandler
import androidx.activity.compose.setContent
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.ui.unit.dp
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.tv.material3.Button
import androidx.tv.material3.MaterialTheme
import androidx.tv.material3.Text
import tv.plix.ui.theme.PlixDesignTokens
import tv.plix.ui.theme.PlixTvTheme
import tv.plix.ui.theme.TvScreen
import tv.plix.ui.theme.plixButtonBorder
import tv.plix.ui.theme.plixButtonGlow
import tv.plix.ui.theme.plixButtonScale
import tv.plix.ui.theme.plixButtonShape
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.launch
import tv.plix.api.EpisodeDto
import tv.plix.api.MovieDto
import tv.plix.api.PlixApi
import tv.plix.api.PlixClients
import tv.plix.api.ShowDto
import tv.plix.capabilities.TvCapabilities
import tv.plix.discovery.PlixNsdBrowser
import tv.plix.BuildConfig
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
import tv.plix.playback.mapSession
import tv.plix.player.Media3Player
import tv.plix.player.MediaPlayer
import tv.plix.player.RemotePlayerController
import tv.plix.player.reportSessionProgress
import tv.plix.ui.EpisodePlayRow
import tv.plix.ui.HomeScreen
import tv.plix.ui.HomeTab
import tv.plix.ui.HomeTopTabs
import tv.plix.ui.PairingScreen
import tv.plix.ui.PlayerScreen
import tv.plix.ui.SettingsCategory
import tv.plix.ui.SettingsContent
import tv.plix.ui.SettingsScreen
import tv.plix.ui.CAST_PLAYER_TITLE
import tv.plix.ui.buildPlayerHeader
import tv.plix.ui.nextEpisodeMediaRequest
import tv.plix.ui.playbackModeJsonFromStreamUrl
import tv.plix.ui.playbackModeLabel
import tv.plix.ui.ShowEpisodesScreen
import tv.plix.ui.buildSettingsContent

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val tokenStore = PrefsTokenStore(this)
        val baseUrl = resolveServerUrl(
            intentBaseUrl = intent?.getStringExtra(EXTRA_BASE_URL),
            storedBaseUrl = tokenStore.read()?.baseUrl,
            defaultBaseUrl = BuildConfig.DEFAULT_BASE_URL,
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

    data class Player(
        val url: String,
        val sessionId: String?,
        val startPositionMs: Long = 0L,
        val returnTo: AppRoute = AppRoute.Home,
        val title: String? = null,
        val playbackMode: String? = null,
        val episodeId: String? = null,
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
    var episodeList by remember { mutableStateOf<List<EpisodeDto>>(emptyList()) }
    var episodesLoading by remember { mutableStateOf(false) }
    var homeError by remember { mutableStateOf<String?>(null) }
    var homeTab by remember { mutableStateOf(HomeTab.Library) }
    var settingsCategory by remember { mutableStateOf(SettingsCategory.Server) }
    var settingsContent by remember { mutableStateOf<SettingsContent?>(null) }
    var settingsLoading by remember { mutableStateOf(false) }
    var unpairBusy by remember { mutableStateOf(false) }
    var unpairServerError by remember { mutableStateOf(false) }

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
            LaunchedEffect(clients.baseUrl) {
                val failures = mutableListOf<String>()
                try {
                    movies = api.listMovies()
                } catch (cancelled: CancellationException) {
                    throw cancelled
                } catch (e: Exception) {
                    failures += e.message ?: "Failed to load movies"
                    movies = emptyList()
                }
                try {
                    shows = api.listShows()
                } catch (cancelled: CancellationException) {
                    throw cancelled
                } catch (e: Exception) {
                    failures += e.message ?: "Failed to load shows"
                    shows = emptyList()
                }
                homeError = failures.firstOrNull()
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
                Column(modifier = Modifier.fillMaxSize()) {
                    HomeTopTabs(
                        selectedTab = homeTab,
                        onSelect = { tab ->
                            homeTab = tab
                            if (tab == HomeTab.Settings) {
                                unpairServerError = false
                            }
                        },
                    )
                    if (homeTab == HomeTab.Library && homeError != null) {
                        Column(
                            verticalArrangement = Arrangement.spacedBy(PlixDesignTokens.SpaceMd.dp),
                        ) {
                            Text(text = homeError!!, style = MaterialTheme.typography.bodyLarge)
                            Button(
                                onClick = {
                                    tokenStore.clear()
                                    homeError = null
                                    selection.reset()
                                    route = AppRoute.Pairing
                                },
                                scale = plixButtonScale(),
                                shape = plixButtonShape(),
                                border = plixButtonBorder(),
                                glow = plixButtonGlow(),
                            ) {
                                Text("Re-pair")
                            }
                        }
                    }
                    when (homeTab) {
                        HomeTab.Library ->
                            HomeScreen(
                                movies = movies,
                                shows = shows,
                                baseUrl = clients.baseUrl,
                                token = tokenStore.read()?.token.orEmpty(),
                                certSha256 = tokenStore.read()?.certSha256,
                                onPlay = { movie ->
                                    playMedia(
                                        scope = scope,
                                        api = api,
                                        baseUrl = clients.baseUrl,
                                        mediaId = movie.id,
                                        mediaKind = "movie",
                                        title = movie.title,
                                        onPlayer = { url, sessionId, playbackMode, title ->
                                            homeError = null
                                            route =
                                AppRoute.Player(
                                    url = url,
                                    sessionId = sessionId,
                                    title = title,
                                    playbackMode = playbackMode,
                                    episodeId = null,
                                )
                                        },
                                        onError = { homeError = it },
                                    )
                                },
                                onOpenShow = { show ->
                                    episodeList = emptyList()
                                    episodesLoading = true
                                    homeError = null
                                    route = AppRoute.Episodes(show)
                                },
                            )
                        HomeTab.Settings -> {
                            val content = settingsContent
                            if (settingsLoading || content == null) {
                                Text(text = "Loading settings…", style = MaterialTheme.typography.bodyLarge)
                            } else {
                                SettingsScreen(
                                    content = content,
                                    category = settingsCategory,
                                    onCategory = { settingsCategory = it },
                                    onUnpair = {
                                        scope.launch {
                                            unpairBusy = true
                                            unpairServerError = false
                                            try {
                                                pairingRepository.unpair()
                                                clients.refreshTlsFromStore()
                                                selection.reset()
                                                homeTab = HomeTab.Library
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
                                        homeTab = HomeTab.Library
                                        route = AppRoute.Pairing
                                    },
                                )
                            }
                        }
                    }
                }
            }
        }

        is AppRoute.Episodes -> {
            val show = current.show
            LaunchedEffect(show.id) {
                episodesLoading = true
                try {
                    episodeList = api.listShowEpisodes(show.id)
                    homeError = null
                } catch (cancelled: CancellationException) {
                    throw cancelled
                } catch (e: Exception) {
                    episodeList = emptyList()
                    homeError = e.message ?: "Failed to load episodes"
                } finally {
                    episodesLoading = false
                }
            }
            BackHandler { route = AppRoute.Home }
            ShowEpisodesScreen(
                showTitle = show.title,
                episodes = episodeList,
                loading = episodesLoading,
                error = homeError,
                onPlay = { episode: EpisodePlayRow ->
                    playMedia(
                        scope = scope,
                        api = api,
                        baseUrl = clients.baseUrl,
                        mediaId = episode.mediaId,
                        mediaKind = episode.mediaKind,
                        title = "${show.title} · ${episode.label}",
                        onPlayer = { url, sessionId, playbackMode, title ->
                            homeError = null
                            route =
                                AppRoute.Player(
                                    url = url,
                                    sessionId = sessionId,
                                    returnTo = AppRoute.Episodes(show),
                                    title = title,
                                    playbackMode = playbackMode,
                                    episodeId = episode.mediaId,
                                )
                        },
                        onError = { homeError = it },
                    )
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
                                onPlayer = { url, sessionId, playbackMode, title ->
                                    route =
                                        AppRoute.Player(
                                            url = url,
                                            sessionId = sessionId,
                                            returnTo = returnTo,
                                            title = title,
                                            playbackMode = playbackMode,
                                            episodeId = mediaId,
                                        )
                                },
                                onError = { playerError = it },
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

private fun playMedia(
    scope: CoroutineScope,
    api: PlixApi,
    baseUrl: String,
    mediaId: String,
    mediaKind: String,
    title: String,
    onPlayer: (url: String, sessionId: String?, playbackMode: String, title: String) -> Unit,
    onError: (String) -> Unit,
) {
    scope.launch {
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
                        onError(decision.reason)
                        null
                    }
                    is PlaybackDecision.Unsupported -> {
                        onError(decision.reason)
                        null
                    }
                }
            if (streamUrl != null) {
                onPlayer(streamUrl, session.sessionId, session.mode, title)
            }
        } catch (cancelled: CancellationException) {
            throw cancelled
        } catch (error: Exception) {
            onError(error.message ?: "Playback session failed")
        }
    }
}
