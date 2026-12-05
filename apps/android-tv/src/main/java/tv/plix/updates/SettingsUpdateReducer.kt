package tv.plix.updates

import tv.plix.api.UpdateManifestDto

data class SettingsUpdateContext(
    val installedVersionName: String,
    val installedVersionCode: Long,
    val canInstallUnknownApps: Boolean,
)

sealed interface SettingsUpdateUiState {
    val context: SettingsUpdateContext

    data class Idle(
        override val context: SettingsUpdateContext,
    ) : SettingsUpdateUiState

    data class Checking(
        override val context: SettingsUpdateContext,
    ) : SettingsUpdateUiState

    data class UpToDate(
        override val context: SettingsUpdateContext,
    ) : SettingsUpdateUiState

    data class Available(
        override val context: SettingsUpdateContext,
        val manifest: UpdateManifestDto,
    ) : SettingsUpdateUiState {
        val versionName: String get() = manifest.versionName
        val versionCode: Int get() = manifest.versionCode
        val releaseNotes: String? get() = manifest.releaseNotes
    }

    data class Downloading(
        override val context: SettingsUpdateContext,
        val versionName: String,
        val downloadedBytes: Long,
        val totalBytes: Long,
    ) : SettingsUpdateUiState {
        val progress: Float
            get() =
                if (totalBytes <= 0L) {
                    0f
                } else {
                    (downloadedBytes.toFloat() / totalBytes).coerceIn(0f, 1f)
                }
    }

    data class Ready(
        override val context: SettingsUpdateContext,
        val versionName: String,
        val statusMessage: String,
    ) : SettingsUpdateUiState

    data class Error(
        override val context: SettingsUpdateContext,
        val message: String,
    ) : SettingsUpdateUiState
}

sealed interface SettingsUpdateEvent {
    data object CheckRequested : SettingsUpdateEvent

    data class CheckResult(
        val evaluation: UpdateEvaluation,
        val manifest: UpdateManifestDto?,
    ) : SettingsUpdateEvent

    data class CheckFailed(
        val message: String,
    ) : SettingsUpdateEvent

    data object DownloadAndInstallRequested : SettingsUpdateEvent

    data class DownloadProgress(
        val downloadedBytes: Long,
        val totalBytes: Long,
    ) : SettingsUpdateEvent

    data class DownloadAndInstallFailed(
        val message: String,
    ) : SettingsUpdateEvent

    data class InstallStarted(
        val versionName: String,
        val statusMessage: String,
    ) : SettingsUpdateEvent

    data class PermissionChanged(
        val canInstallUnknownApps: Boolean,
    ) : SettingsUpdateEvent
}

fun initialSettingsUpdateState(
    installedVersionName: String,
    installedVersionCode: Long,
    canInstallUnknownApps: Boolean,
): SettingsUpdateUiState =
    SettingsUpdateUiState.Idle(
        SettingsUpdateContext(
            installedVersionName = installedVersionName,
            installedVersionCode = installedVersionCode,
            canInstallUnknownApps = canInstallUnknownApps,
        ),
    )

fun reduceSettingsUpdate(
    state: SettingsUpdateUiState,
    event: SettingsUpdateEvent,
): SettingsUpdateUiState =
    when (event) {
        is SettingsUpdateEvent.PermissionChanged -> state.withContext(
            state.context.copy(canInstallUnknownApps = event.canInstallUnknownApps),
        )
        SettingsUpdateEvent.CheckRequested ->
            when (state) {
                is SettingsUpdateUiState.Checking,
                is SettingsUpdateUiState.Downloading,
                -> state
                else -> SettingsUpdateUiState.Checking(state.context)
            }
        is SettingsUpdateEvent.CheckResult ->
            when (state) {
                is SettingsUpdateUiState.Checking ->
                    when (event.evaluation) {
                        UpdateEvaluation.NoManifest,
                        UpdateEvaluation.UpToDate,
                        -> SettingsUpdateUiState.UpToDate(state.context)
                        UpdateEvaluation.SdkTooLow ->
                            SettingsUpdateUiState.Error(
                                state.context,
                                "This TV is too old for the published update.",
                            )
                        is UpdateEvaluation.Ready ->
                            SettingsUpdateUiState.Available(state.context, event.evaluation.manifest)
                    }
                else -> state
            }
        is SettingsUpdateEvent.CheckFailed ->
            when (state) {
                is SettingsUpdateUiState.Checking -> SettingsUpdateUiState.Error(state.context, event.message)
                else -> state
            }
        SettingsUpdateEvent.DownloadAndInstallRequested ->
            when (state) {
                is SettingsUpdateUiState.Available ->
                    SettingsUpdateUiState.Downloading(
                        context = state.context,
                        versionName = state.manifest.versionName,
                        downloadedBytes = 0L,
                        totalBytes = state.manifest.size,
                    )
                else -> state
            }
        is SettingsUpdateEvent.DownloadProgress ->
            when (state) {
                is SettingsUpdateUiState.Downloading ->
                    state.copy(
                        downloadedBytes = event.downloadedBytes,
                        totalBytes = event.totalBytes,
                    )
                else -> state
            }
        is SettingsUpdateEvent.DownloadAndInstallFailed ->
            when (state) {
                is SettingsUpdateUiState.Downloading -> SettingsUpdateUiState.Error(state.context, event.message)
                else -> state
            }
        is SettingsUpdateEvent.InstallStarted ->
            when (state) {
                is SettingsUpdateUiState.Downloading ->
                    SettingsUpdateUiState.Ready(
                        context = state.context,
                        versionName = event.versionName,
                        statusMessage = event.statusMessage,
                    )
                else -> state
            }
    }

private fun SettingsUpdateUiState.withContext(context: SettingsUpdateContext): SettingsUpdateUiState =
    when (this) {
        is SettingsUpdateUiState.Idle -> copy(context = context)
        is SettingsUpdateUiState.Checking -> copy(context = context)
        is SettingsUpdateUiState.UpToDate -> copy(context = context)
        is SettingsUpdateUiState.Available -> copy(context = context)
        is SettingsUpdateUiState.Downloading -> copy(context = context)
        is SettingsUpdateUiState.Ready -> copy(context = context)
        is SettingsUpdateUiState.Error -> copy(context = context)
    }