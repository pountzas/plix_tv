package tv.plix.greekfree

fun greekFreeTvPosterUrl(
    posterImageId: String?,
    baseUrl: String,
): String? {
    val id = posterImageId?.trim().orEmpty()
    if (id.isEmpty()) {
        return null
    }
    val base = baseUrl.trimEnd('/')
    return "$base/images/$id"
}