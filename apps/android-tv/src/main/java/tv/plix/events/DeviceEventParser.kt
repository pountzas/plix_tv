package tv.plix.events

import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.longOrNull
import kotlinx.serialization.json.jsonPrimitive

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
        "Stop" -> DeviceEvent.Stop
        else -> null
    }
