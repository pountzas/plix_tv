package tv.plix.pairing

import tv.plix.api.MovieDto
import tv.plix.api.PairingComplete
import tv.plix.api.PlixApi

class FakePlixApi(
    private val response: PairingComplete,
    private val movies: List<MovieDto> = emptyList(),
) : PlixApi {
    var lastPin: String? = null
        private set
    var lastDeviceName: String? = null
        private set
    var lastDeviceKind: String? = null
        private set

    override suspend fun completePairing(
        pin: String,
        deviceName: String,
        deviceKind: String,
    ): PairingComplete {
        lastPin = pin
        lastDeviceName = deviceName
        lastDeviceKind = deviceKind
        return response
    }

    override suspend fun listMovies(): List<MovieDto> = movies
}
