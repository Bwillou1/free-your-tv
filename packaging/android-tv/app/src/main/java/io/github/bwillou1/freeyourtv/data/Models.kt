package io.github.bwillou1.freeyourtv.data

import java.io.Serializable

data class ChannelItem(
    val id: String,
    val name: String,
    val streamUrl: String,
    val country: String,
    val category: String,
    val logoUrl: String?,
    val languages: List<String> = emptyList()
) : Serializable

data class ProgrammeItem(
    val channelId: String,
    val title: String,
    val startMs: Long,
    val stopMs: Long
) : Serializable

data class WallpaperItem(
    val url: String,
    val caption: String
)

data class UpdateInfo(
    val latestVersion: String,
    val minVersion: String,
    val forced: Boolean,
    val apkUrl: String?,
    val reason: String
)

data class RemoteConfig(
    val enabled: Boolean = true,
    val androidTvEnabled: Boolean = true,
    val apiBase: String = "https://iptv-org.github.io/api",
    val blocklistUrls: List<String> = listOf(
        "https://iptv-org.github.io/api/blocklist.json",
        "https://bwillou1.github.io/free-your-tv/blocklist.json"
    ),
    val privateTokenParams: Set<String> = setOf(
        "hdnea", "hdnts", "edgeauth", "k_sig", "key-pair-id", "policy", "signature"
    ),
    val drmKeywords: Set<String> = setOf(
        "drm", "license", "widevine", "playready", "fairplay", "clearkey", "streamingkeydelivery"
    ),
    val blockedCategories: Set<String> = setOf("xxx"),
    val hardBlockStatuses: Set<Int> = setOf(401, 403, 451),
    val wallpapers: List<WallpaperItem> = emptyList(),
    val update: UpdateInfo? = null
)

data class AppPrefs(
    val locale: String = "en",
    val region: String = "US",
    val wallpaperIndex: Int = 0
)

val SUPPORTED_REGIONS: List<Pair<String, String>> = listOf(
    "CA" to "Canada",
    "US" to "United States",
    "MX" to "Mexico",
    "FR" to "France",
    "BE" to "Belgium",
    "CH" to "Switzerland",
    "GB" to "United Kingdom",
    "DE" to "Germany",
    "AT" to "Austria",
    "ES" to "Spain"
)

val SUPPORTED_LOCALES: List<Pair<String, String>> = listOf(
    "en" to "English",
    "fr" to "Français",
    "es" to "Español",
    "de" to "Deutsch"
)
