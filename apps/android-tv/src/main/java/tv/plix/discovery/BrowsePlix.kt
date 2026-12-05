package tv.plix.discovery

private val plixInstance = Regex("^Plix( \\(\\d+\\))?$")
private const val plixType = "_plix._tcp"

fun browsePlix(records: String): List<String> =
    records
        .lineSequence()
        .map { it.trim() }
        .filter { it.isNotEmpty() }
        .mapNotNull { parseRecordLine(it) }
        .filter { plixInstance.matches(it.name) && it.serviceType == plixType }
        .map { "https://${it.host}:${it.port}" }
        .toList()

private data class DiscoveredService(
    val name: String,
    val host: String,
    val port: Int,
    val serviceType: String,
)

private fun parseRecordLine(line: String): DiscoveredService? {
    val parts = line.split('|')
    if (parts.size != 4) {
        return null
    }
    val port = parts[2].toIntOrNull() ?: return null
    val serviceType = parts[3].trimEnd('.')
    return DiscoveredService(
        name = parts[0],
        host = parts[1],
        port = port,
        serviceType = serviceType,
    )
}
