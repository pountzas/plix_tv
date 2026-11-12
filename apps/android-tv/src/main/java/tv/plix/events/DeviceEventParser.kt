package tv.plix.events

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.longOrNull
import kotlinx.serialization.json.jsonPrimitive
import tv.plix.player.MediaPlayer

fun parseDeviceEvent(type: String, body: JsonObject): DeviceEvent? =
    when (type) {
        "Play" -> {
            val sessionId = body["sessionId"]?.jsonPrimitive?.contentOrNull ?: return null
            val url = body["url"]?.jsonPrimitive?.contentOrNull ?: return null
            val startPositionMs = body["startPositionMs"]?.jsonPrimitive?.longOrNull ?: 0L
            DeviceEvent.Play(sessionId = sessionId, url = url, startPositionMs = startPositionMs)
        }
        "Pause" -> DeviceEvent.Pause
        "Resume" -> DeviceEvent.Resume
        "Seek" -> {
            val positionMs = body["positionMs"]?.jsonPrimitive?.longOrNull ?: return null
            DeviceEvent.Seek(positionMs = positionMs)
        }
        "Stop" ->
            DeviceEvent.Stop(
                sessionId = body["sessionId"]?.jsonPrimitive?.contentOrNull,
            )
        else -> null
    }

fun parseSseDataLine(line: String): DeviceEvent? {
    val trimmed = line.trim()
    if (!trimmed.startsWith("data:")) {
        return null
    }
    val payload = trimmed.removePrefix("data:").trim()
    if (payload.isEmpty()) {
        return null
    }
    val obj =
        runCatching { Json.parseToJsonElement(payload).jsonObject }.getOrNull() ?: return null
    val type = obj["type"]?.jsonPrimitive?.contentOrNull ?: return null
    return parseDeviceEvent(type, obj)
}

fun absolutePlaybackUrl(serverBase: String, eventUrl: String): String {
    if (eventUrl.startsWith("http://") || eventUrl.startsWith("https://")) {
        return eventUrl
    }
    val base = serverBase.trimEnd('/')
    return if (eventUrl.startsWith("/")) "$base$eventUrl" else "$base/$eventUrl"
}

fun onDeviceEvent(player: MediaPlayer, serverBase: String, event: DeviceEvent) {
    when (event) {
        is DeviceEvent.Play ->
            player.load(
                absolutePlaybackUrl(serverBase, event.url),
                sessionId = event.sessionId,
                startPositionMs = event.startPositionMs,
            )
        DeviceEvent.Pause -> player.pause()
        DeviceEvent.Resume -> player.resume()
        is DeviceEvent.Seek -> player.seekMs(event.positionMs)
        is DeviceEvent.Stop -> player.stop(event.sessionId)
    }
}
