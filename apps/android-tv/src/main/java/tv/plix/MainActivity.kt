package tv.plix

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.BackHandler
import androidx.activity.compose.setContent
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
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
import androidx.compose.ui.unit.dp
import androidx.tv.material3.Button
import androidx.tv.material3.MaterialTheme
import androidx.tv.material3.Text
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.launch
import tv.plix.api.MovieDto
import tv.plix.api.PlixClients
import tv.plix.capabilities.TvCapabilities
import tv.plix.discovery.PlixNsdBrowser
import tv.plix.pairing.PrefsTokenStore
import tv.plix.pairing.ServerUrlSelection
import tv.plix.pairing.TokenStore
import tv.plix.pairing.logCapabilityReportFailure
import tv.plix.pairing.resolveServerUrl
import tv.plix.playback.PlaybackDecision
import tv.plix.playback.mapSession
import tv.plix.player.Media3Player
import tv.plix.player.MediaPlayer
import tv.plix.player.RemotePlayerController
import tv.plix.player.reportSessionProgress
import tv.plix.ui.HomeScreen
import tv.plix.ui.PairingScreen
import tv.plix.ui.PlayerScreen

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
            PlixTvApp(
                baseUrl = baseUrl,
                tokenStore = tokenStore,
            )
        }
    }

    companion object {
        const val EXTRA_BASE_URL = "baseUrl"
    }
}

private sealed interface AppRoute {
    data object Pairing : AppRoute

    data object Home : AppRoute

    data class Player(
        val url: String,
        val sessionId: String?,
        val startPositionMs: Long = 0L,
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
    var pin by remember { mutableStateOf("") }
    var pairingError by remember { mutableStateOf<String?>(null) }
    var pairingBusy by remember { mutableStateOf(false) }
    var movies by remember { mutableStateOf<List<MovieDto>>(emptyList()) }
    var homeError by remember { mutableStateOf<String?>(null) }

    val clients =
        remember(tokenStore) {
            PlixClients(
                initialBaseUrl = baseUrl,
                tokenStore = tokenStore,
                capabilities = TvCapabilities::detect,
            )
        }
    val api =
        remember(serverUrl) {
            clients.applyServerUrl(serverUrl)
            clients.api
        }
    val eventClient = clients.events
    val pairingRepository = clients.pairing
    DisposableEffect(route) {
        if (route != AppRoute.Pairing) {
            return@DisposableEffect onDispose {}
        }
        val browser =
            PlixNsdBrowser(context) { found ->
                selection.onDiscovered(found)
                serverUrl = selection.url
            }
        browser.start()
        onDispose { browser.stop() }
    }
    val remote =
        remember {
            RemotePlayerController(
                onPlay = { url, sessionId, startPositionMs ->
                    route = AppRoute.Player(url, sessionId, startPositionMs)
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

                override fun stop() {
                    scope.launch { remote.stop() }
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
                onServerUrlChange = { value ->
                    selection.onManual(value)
                    serverUrl = selection.url
                },
                pin = pin,
                onPinChange = {
                    pin = it
                    pairingError = null
                },
                onSubmit = {
                    selection.beginPairing()
                    val repo = pairingRepository
                    scope.launch {
                        pairingBusy = true
                        pairingError = null
                        try {
                            repo.pair(pin)
                            tokenStore.read()?.baseUrl?.let { stored ->
                                selection.onPaired(stored)
                                serverUrl = selection.url
                            }
                            route = AppRoute.Home
                        } catch (e: Exception) {
                            selection.pairingFailed()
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
                try {
                    movies = api.listMovies()
                    homeError = null
                } catch (e: Exception) {
                    homeError = e.message ?: "Failed to load movies"
                    movies = emptyList()
                }
            }
            MaterialTheme {
                Column(modifier = Modifier.fillMaxSize()) {
                    if (homeError != null) {
                        Column(
                            modifier = Modifier.padding(24.dp),
                            verticalArrangement = Arrangement.spacedBy(12.dp),
                        ) {
                            Text(text = homeError!!, style = MaterialTheme.typography.bodyLarge)
                            Button(
                                onClick = {
                                    tokenStore.clear()
                                    homeError = null
                                    selection.reset()
                                    route = AppRoute.Pairing
                                },
                            ) {
                                Text("Re-pair")
                            }
                        }
                    }
                    HomeScreen(
                        movies = movies,
                        baseUrl = clients.baseUrl,
                        token = tokenStore.read()?.token.orEmpty(),
                        onPlay = { movie ->
                            scope.launch {
                                try {
                                    val session =
                                        api.createPlaybackSession(
                                            mediaId = movie.id,
                                            mediaKind = "movie",
                                        )
                                    when (
                                        val decision =
                                            mapSession(
                                                jsonMode = session.mode,
                                                url = session.url,
                                                reason = session.reason,
                                                baseUrl = clients.baseUrl,
                                            )
                                    ) {
                                        is PlaybackDecision.DirectPlay -> {
                                            homeError = null
                                            route = AppRoute.Player(decision.url, session.sessionId)
                                        }
                                        is PlaybackDecision.Transcode -> {
                                            homeError = null
                                            route = AppRoute.Player(decision.url, session.sessionId)
                                        }
                                        is PlaybackDecision.Unavailable -> {
                                            homeError = decision.reason
                                        }
                                        is PlaybackDecision.Unsupported -> {
                                            homeError = decision.reason
                                        }
                                    }
                                } catch (e: Exception) {
                                    homeError = e.message ?: "Playback session failed"
                                }
                            }
                        },
                    )
                }
            }
        }

        is AppRoute.Player -> {
            val mediaPlayer = remember { Media3Player(context, tokenStore.read()?.token) }
            DisposableEffect(mediaPlayer) {
                onDispose {
                    remote.detach(mediaPlayer)
                    mediaPlayer.release()
                }
            }
            BackHandler { route = AppRoute.Home }
            LaunchedEffect(current.url, current.sessionId, current.startPositionMs) {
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
                modifier = Modifier.fillMaxSize(),
            )
        }
    }
}
