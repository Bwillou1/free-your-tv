package io.github.bwillou1.freeyourtv.data

import android.util.JsonReader
import android.util.JsonToken
import org.json.JSONArray
import org.json.JSONObject
import java.io.ByteArrayOutputStream
import java.io.InputStreamReader
import java.net.HttpURLConnection
import java.net.URL
import java.util.Locale
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicInteger

object IptvRepository {
    private const val REMOTE_CONFIG_URL = "https://bwillou1.github.io/free-your-tv/config.json"
    private const val MAX_SMALL_JSON_BYTES = 2 * 1024 * 1024

    private val PRIORITY_CATEGORIES = listOf(
        "general", "news", "entertainment", "movies", "documentary", "sports", "music", "kids", "culture", "science"
    )

    private fun fetchText(url: String, timeoutMs: Int = 6000, maxBytes: Int = MAX_SMALL_JSON_BYTES): String? {
        var conn: HttpURLConnection? = null
        return try {
            conn = (URL(url).openConnection() as HttpURLConnection).apply {
                connectTimeout = timeoutMs
                readTimeout = timeoutMs
                instanceFollowRedirects = true
                useCaches = false
                setRequestProperty("User-Agent", "FreeYourTV/2.0 AndroidTV")
                setRequestProperty("Accept", "application/json")
            }
            if (conn.responseCode !in 200..299) return null
            conn.inputStream.use { input ->
                val out = ByteArrayOutputStream()
                val buf = ByteArray(8192)
                var total = 0
                while (true) {
                    val n = input.read(buf)
                    if (n <= 0) break
                    total += n
                    if (total > maxBytes) return null
                    out.write(buf, 0, n)
                }
                out.toString(Charsets.UTF_8.name())
            }
        } catch (_: Throwable) {
            null
        } finally {
            conn?.disconnect()
        }
    }

    private fun openJsonReader(url: String, timeoutMs: Int = 12000): Pair<HttpURLConnection, JsonReader>? {
        var conn: HttpURLConnection? = null
        return try {
            conn = (URL(url).openConnection() as HttpURLConnection).apply {
                connectTimeout = timeoutMs
                readTimeout = timeoutMs
                instanceFollowRedirects = true
                useCaches = false
                setRequestProperty("User-Agent", "FreeYourTV/2.0 AndroidTV")
                setRequestProperty("Accept", "application/json")
            }
            if (conn.responseCode !in 200..299) {
                conn.disconnect()
                return null
            }
            val reader = JsonReader(InputStreamReader(conn.inputStream, Charsets.UTF_8))
            conn to reader
        } catch (_: Throwable) {
            conn?.disconnect()
            null
        }
    }

    fun loadConfig(locale: String): RemoteConfig {
        val raw = fetchText(REMOTE_CONFIG_URL, 6000) ?: return RemoteConfig()
        return try {
            val obj = JSONObject(raw)
            val platforms = obj.optJSONObject("platforms")
            val wallpapersArr = obj.optJSONArray("wallpapers")
            val wallpapers = mutableListOf<WallpaperItem>()
            if (wallpapersArr != null) {
                for (i in 0 until wallpapersArr.length()) {
                    val w = wallpapersArr.optJSONObject(i) ?: continue
                    val u = w.optString("url")
                    if (u.startsWith("https://")) {
                        wallpapers.add(WallpaperItem(u, w.optString("caption", "Wallpaper ${i + 1}")))
                    }
                }
            }
            val blocklistUrls = mutableListOf<String>()
            val blArr = obj.optJSONArray("blocklistUrls")
            if (blArr != null) {
                for (i in 0 until blArr.length()) {
                    val u = blArr.optString(i)
                    if (u.startsWith("https://")) blocklistUrls.add(u)
                }
            }
            val upd = obj.optJSONObject("update")
            val updateInfo = if (upd != null && upd.optBoolean("enabled", true)) {
                val reasonObj = upd.optJSONObject("reason")
                val reason = reasonObj?.optString(locale)
                    ?.ifBlank { reasonObj.optString("en") }
                    .orEmpty()
                UpdateInfo(
                    latestVersion = upd.optString("latestVersion", obj.optString("version", "1.0.0")),
                    minVersion = upd.optString("minVersion", "0.0.0"),
                    forced = upd.optBoolean("force", false),
                    apkUrl = upd.optString("apkUrl").takeIf { Updater.isAllowedApkUrl(it) },
                    reason = reason
                )
            } else null

            RemoteConfig(
                enabled = obj.optBoolean("enabled", true),
                androidTvEnabled = platforms?.optBoolean("androidTv", true) ?: true,
                apiBase = obj.optString("apiBase", "https://iptv-org.github.io/api").trimEnd('/'),
                blocklistUrls = if (blocklistUrls.isNotEmpty()) blocklistUrls else RemoteConfig().blocklistUrls,
                wallpapers = wallpapers,
                update = updateInfo
            )
        } catch (_: Throwable) {
            RemoteConfig()
        }
    }

    fun buildGuard(config: RemoteConfig): StreamGuard {
        val guard = StreamGuard(config)
        for (url in config.blocklistUrls) {
            val raw = fetchText(url, 6000) ?: continue
            runCatching {
                val arr = JSONArray(raw)
                for (i in 0 until arr.length()) {
                    val item = arr.optJSONObject(i) ?: continue
                    val ch = item.optString("channel")
                    val dom = item.optString("domain")
                    if (ch.isNotBlank()) guard.addBlockedChannel(ch)
                    if (dom.isNotBlank()) guard.addBlockedDomain(dom)
                }
            }
        }
        return guard
    }

    /**
     * Streams channels.json, logos.json, and streams.json using JsonReader to keep heap usage tiny
     * (avoids 90+ MB JSONArray DOM spikes on low-RAM Android TV / Fire TV Stick devices).
     */
    fun fetchVerifiedChannels(
        config: RemoteConfig,
        guard: StreamGuard,
        region: String,
        maxActive: Int = 36,
        isCancelled: () -> Boolean = { false },
        onChannelFound: (ChannelItem) -> Unit
    ): List<ChannelItem> {
        val targetCountry = region.uppercase(Locale.ROOT)

        // 1. Stream channels.json -> only keep entries for target country
        val metaMap = HashMap<String, Triple<String, String, String?>>()
        if (!readChannelsStreaming(config, targetCountry, metaMap, isCancelled)) {
            return emptyList()
        }
        if (metaMap.isEmpty() || isCancelled()) return emptyList()

        // 2. Stream logos.json -> attach crisp PNG/JPG/WebP logo URLs (skip .svg)
        val logoMap = HashMap<String, String>()
        readLogosStreaming(config, metaMap.keys, logoMap, isCancelled)
        if (isCancelled()) return emptyList()

        // 3. Stream streams.json -> collect candidate streams matching target country
        val candidates = ArrayList<ChannelItem>()
        readStreamsStreaming(config, guard, targetCountry, metaMap, logoMap, candidates, isCancelled)
        if (candidates.isEmpty() || isCancelled()) return emptyList()

        // Prioritize mainstream categories and channels with logos so the dock looks rich immediately
        candidates.sortBy { ch ->
            val catIdx = PRIORITY_CATEGORIES.indexOf(ch.category.lowercase(Locale.ROOT))
            val catScore = if (catIdx >= 0) catIdx else PRIORITY_CATEGORIES.size + 5
            val logoPenalty = if (ch.logoUrl != null) 0 else 20
            catScore + logoPenalty
        }
        val poolCandidates = candidates.take(120)

        // 4. Verify manifests concurrently and stream verified channels to UI
        val verified = mutableListOf<ChannelItem>()
        val count = AtomicInteger(0)
        val pool = Executors.newFixedThreadPool(6)
        val lock = Any()
        try {
            val tasks = poolCandidates.map { candidate ->
                pool.submit {
                    if (isCancelled() || Thread.currentThread().isInterrupted || count.get() >= maxActive) return@submit
                    if (guard.verifyLiveManifest(candidate.streamUrl, 4500)) {
                        if (!isCancelled() && count.incrementAndGet() <= maxActive) {
                            synchronized(lock) { verified.add(candidate) }
                            onChannelFound(candidate)
                        }
                    }
                }
            }
            tasks.forEach { runCatching { it.get() } }
        } finally {
            pool.shutdownNow()
        }
        return verified
    }

    private fun readChannelsStreaming(
        config: RemoteConfig,
        targetCountry: String,
        metaMap: MutableMap<String, Triple<String, String, String?>>,
        isCancelled: () -> Boolean
    ): Boolean {
        val pair = openJsonReader("${config.apiBase}/channels.json") ?: return false
        val (conn, reader) = pair
        return try {
            reader.use { r ->
                r.beginArray()
                while (r.hasNext() && !isCancelled()) {
                    var id = ""
                    var name = ""
                    var country = ""
                    var isNsfw = false
                    var cat = "general"
                    var logo: String? = null
                    r.beginObject()
                    while (r.hasNext()) {
                        when (r.nextName()) {
                            "id" -> id = nextStringOrNull(r).orEmpty()
                            "name" -> name = nextStringOrNull(r).orEmpty()
                            "country" -> country = nextStringOrNull(r).orEmpty()
                            "is_nsfw" -> isNsfw = nextBooleanOrFalse(r)
                            "logo" -> logo = nextStringOrNull(r)?.takeIf { it.startsWith("https://") && !it.lowercase(Locale.ROOT).endsWith(".svg") }
                            "categories" -> {
                                if (r.peek() == JsonToken.BEGIN_ARRAY) {
                                    r.beginArray()
                                    if (r.hasNext()) cat = nextStringOrNull(r) ?: "general"
                                    while (r.hasNext()) r.skipValue()
                                    r.endArray()
                                } else {
                                    r.skipValue()
                                }
                            }
                            else -> r.skipValue()
                        }
                    }
                    r.endObject()
                    if (!isNsfw &&
                        country.uppercase(Locale.ROOT) == targetCountry &&
                        id.isNotBlank() && name.isNotBlank() &&
                        cat.lowercase(Locale.ROOT) !in config.blockedCategories
                    ) {
                        metaMap[id] = Triple(name, cat, logo)
                    }
                }
                if (!isCancelled()) r.endArray()
            }
            true
        } catch (_: Throwable) {
            false
        } finally {
            conn.disconnect()
        }
    }

    private fun readLogosStreaming(
        config: RemoteConfig,
        wantedIds: Set<String>,
        logoMap: MutableMap<String, String>,
        isCancelled: () -> Boolean
    ) {
        val pair = openJsonReader("${config.apiBase}/logos.json") ?: return
        val (conn, reader) = pair
        try {
            reader.use { r ->
                r.beginArray()
                while (r.hasNext() && !isCancelled()) {
                    var channelId = ""
                    var url = ""
                    var format = ""
                    r.beginObject()
                    while (r.hasNext()) {
                        when (r.nextName()) {
                            "channel" -> channelId = nextStringOrNull(r).orEmpty()
                            "url" -> url = nextStringOrNull(r).orEmpty()
                            "format" -> format = nextStringOrNull(r).orEmpty()
                            else -> r.skipValue()
                        }
                    }
                    r.endObject()
                    if (channelId !in wantedIds || url.isBlank()) continue
                    if (!url.startsWith("https://")) continue
                    val fmt = format.lowercase(Locale.ROOT)
                    val lowerUrl = url.lowercase(Locale.ROOT)
                    if (fmt == "svg" || lowerUrl.endsWith(".svg")) continue
                    val existing = logoMap[channelId]
                    if (existing == null || (fmt == "png" && !existing.lowercase(Locale.ROOT).endsWith(".png"))) {
                        logoMap[channelId] = url
                    }
                }
                if (!isCancelled()) r.endArray()
            }
        } catch (_: Throwable) {
            // Optional logos; ignore failures cleanly
        } finally {
            conn.disconnect()
        }
    }

    private fun readStreamsStreaming(
        config: RemoteConfig,
        guard: StreamGuard,
        targetCountry: String,
        metaMap: Map<String, Triple<String, String, String?>>,
        logoMap: Map<String, String>,
        candidates: MutableList<ChannelItem>,
        isCancelled: () -> Boolean
    ) {
        val pair = openJsonReader("${config.apiBase}/streams.json") ?: return
        val (conn, reader) = pair
        val seenIds = HashSet<String>()
        try {
            reader.use { r ->
                r.beginArray()
                while (r.hasNext() && !isCancelled()) {
                    var channelId = ""
                    var url = ""
                    r.beginObject()
                    while (r.hasNext()) {
                        when (r.nextName()) {
                            "channel" -> channelId = nextStringOrNull(r).orEmpty()
                            "url" -> url = nextStringOrNull(r).orEmpty()
                            else -> r.skipValue()
                        }
                    }
                    r.endObject()
                    if (channelId.isBlank() || channelId in seenIds || url.isBlank()) continue
                    val meta = metaMap[channelId] ?: continue
                    if (guard.isRejected(url, meta.first, channelId)) continue
                    seenIds.add(channelId)
                    val logoUrl = logoMap[channelId] ?: meta.third
                    candidates.add(ChannelItem(channelId, meta.first, url, targetCountry, meta.second, logoUrl))
                }
                if (!isCancelled()) r.endArray()
            }
        } catch (_: Throwable) {
            // Return whatever valid candidates were collected before failure
        } finally {
            conn.disconnect()
        }
    }

    private fun nextStringOrNull(r: JsonReader): String? {
        return when (r.peek()) {
            JsonToken.STRING -> r.nextString()
            JsonToken.NULL -> {
                r.nextNull()
                null
            }
            else -> {
                r.skipValue()
                null
            }
        }
    }

    private fun nextBooleanOrFalse(r: JsonReader): Boolean {
        return when (r.peek()) {
            JsonToken.BOOLEAN -> r.nextBoolean()
            JsonToken.NULL -> {
                r.nextNull()
                false
            }
            else -> {
                r.skipValue()
                false
            }
        }
    }
}
