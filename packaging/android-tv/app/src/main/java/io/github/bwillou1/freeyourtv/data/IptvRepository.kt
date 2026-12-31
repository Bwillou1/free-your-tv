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
import java.util.concurrent.CountDownLatch
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicInteger

object IptvRepository {
    private const val REMOTE_CONFIG_URL = "https://bwillou1.github.io/free-your-tv/config.json"
    private const val MAX_SMALL_JSON_BYTES = 2 * 1024 * 1024

    private val PRIORITY_CATEGORIES = listOf(
        "general", "news", "entertainment", "movies", "documentary", "sports", "music", "kids", "culture", "science"
    )

    private val REGIONAL_PUBLIC_RE = Regex(
        "\\b(cbc|radio[- ]?canada|ici\\b|tva|lcn|rdi|noovo|t[eé]l[eé][- ]?qu[eé]bec|savoir|cpac|global|ctv|citynews|chch|tv5|unis|ami[- ]?t[eé]l[eé]|tvo|pbs|bbc|itv|channel\\s*4|france\\s*\\d|arte|tf1|m6|rtve|ard|zdf|dw|orf|srf|rts|rsi)\\b",
        RegexOption.IGNORE_CASE
    )

    private val LOCALE_TO_ISO3 = mapOf(
        "fr" to "fra",
        "en" to "eng",
        "es" to "spa",
        "de" to "deu"
    )

    private class ChannelMeta(
        val name: String,
        val category: String,
        val logo: String?,
        val languages: List<String>
    )

    private fun fetchText(url: String, timeoutMs: Int = 5000, maxBytes: Int = MAX_SMALL_JSON_BYTES): String? {
        var conn: HttpURLConnection? = null
        return try {
            conn = (URL(url).openConnection() as HttpURLConnection).apply {
                connectTimeout = timeoutMs
                readTimeout = timeoutMs
                instanceFollowRedirects = true
                useCaches = false
                setRequestProperty("User-Agent", "FreeYourTV/1.0.5 AndroidTV")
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

    private fun openJsonReader(url: String, timeoutMs: Int = 9000): Pair<HttpURLConnection, JsonReader>? {
        var conn: HttpURLConnection? = null
        return try {
            conn = (URL(url).openConnection() as HttpURLConnection).apply {
                connectTimeout = timeoutMs
                readTimeout = timeoutMs
                instanceFollowRedirects = true
                useCaches = false
                setRequestProperty("User-Agent", "FreeYourTV/1.0.5 AndroidTV")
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
        val raw = fetchText(REMOTE_CONFIG_URL, 5000) ?: return RemoteConfig()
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
        val latch = CountDownLatch(config.blocklistUrls.size)
        val pool = Executors.newFixedThreadPool(maxOf(1, minOf(4, config.blocklistUrls.size)))
        try {
            for (url in config.blocklistUrls) {
                pool.submit {
                    try {
                        val raw = fetchText(url, 5000) ?: return@submit
                        val arr = JSONArray(raw)
                        for (i in 0 until arr.length()) {
                            val item = arr.optJSONObject(i) ?: continue
                            val ch = item.optString("channel")
                            val dom = item.optString("domain")
                            if (ch.isNotBlank()) guard.addBlockedChannel(ch)
                            if (dom.isNotBlank()) guard.addBlockedDomain(dom)
                        }
                    } catch (_: Throwable) {
                        // Ignore optional blocklist network error
                    } finally {
                        latch.countDown()
                    }
                }
            }
            runCatching { latch.await() }
        } finally {
            pool.shutdownNow()
        }
        return guard
    }

    /**
     * Fetches channels.json, logos.json, and streams.json concurrently using streaming JsonReader.
     * Ranks regional/public broadcasters matching the user's locale first, then verifies manifests
     * concurrently with a short timeout for fast startup.
     */
    fun fetchVerifiedChannels(
        config: RemoteConfig,
        guard: StreamGuard,
        region: String,
        locale: String,
        maxActive: Int = 36,
        isCancelled: () -> Boolean = { false },
        onChannelFound: (ChannelItem) -> Unit
    ): List<ChannelItem> {
        val targetCountry = region.uppercase(Locale.ROOT)
        val metaMap = HashMap<String, ChannelMeta>()
        val logoMap = HashMap<String, String>()
        val rawStreams = ArrayList<Pair<String, String>>() // (channelId, url)

        // Download all 3 catalogs in parallel for ~3x faster cold load
        val fetchPool = Executors.newFixedThreadPool(3)
        val latch = CountDownLatch(3)
        try {
            fetchPool.submit {
                try {
                    readChannelsStreaming(config, targetCountry, metaMap, isCancelled)
                } finally {
                    latch.countDown()
                }
            }
            fetchPool.submit {
                try {
                    readLogosStreaming(config, logoMap, isCancelled)
                } finally {
                    latch.countDown()
                }
            }
            fetchPool.submit {
                try {
                    readStreamsRawStreaming(config, rawStreams, isCancelled)
                } finally {
                    latch.countDown()
                }
            }
            runCatching { latch.await() }
        } finally {
            fetchPool.shutdownNow()
        }

        if (metaMap.isEmpty() || rawStreams.isEmpty() || isCancelled()) return emptyList()

        val candidates = ArrayList<ChannelItem>()
        val seenIds = HashSet<String>()
        for ((chId, url) in rawStreams) {
            if (chId in seenIds) continue
            val meta = metaMap[chId] ?: continue
            if (guard.isRejected(url, meta.name, chId)) continue
            seenIds.add(chId)
            val logoUrl = logoMap[chId] ?: meta.logo
            candidates.add(ChannelItem(chId, meta.name, url, targetCountry, meta.category, logoUrl, meta.languages))
        }
        if (candidates.isEmpty() || isCancelled()) return emptyList()

        val wantedIso3 = LOCALE_TO_ISO3[locale.lowercase(Locale.ROOT)] ?: "eng"
        val secondaryIso3 = if (targetCountry == "CA") {
            if (wantedIso3 == "fra") "eng" else "fra"
        } else null

        candidates.sortBy { ch -> scoreChannel(ch, wantedIso3, secondaryIso3) }
        val poolCandidates = candidates.take(140)

        val verified = mutableListOf<ChannelItem>()
        val count = AtomicInteger(0)
        val probePool = Executors.newFixedThreadPool(10)
        val lock = Any()
        try {
            val tasks = poolCandidates.map { candidate ->
                probePool.submit {
                    if (isCancelled() || Thread.currentThread().isInterrupted || count.get() >= maxActive) return@submit
                    if (guard.verifyLiveManifest(candidate.streamUrl, 2800)) {
                        if (!isCancelled() && count.incrementAndGet() <= maxActive) {
                            synchronized(lock) { verified.add(candidate) }
                            onChannelFound(candidate)
                        }
                    }
                }
            }
            tasks.forEach { runCatching { it.get() } }
        } finally {
            probePool.shutdownNow()
        }
        verified.sortBy { ch -> scoreChannel(ch, wantedIso3, secondaryIso3) }
        return verified
    }

    private fun scoreChannel(ch: ChannelItem, wantedIso3: String, secondaryIso3: String?): Int {
        val cat = ch.category.lowercase(Locale.ROOT)
        val isPublic = REGIONAL_PUBLIC_RE.containsMatchIn(ch.name)
        val hasPrimaryLang = ch.languages.any { it.equals(wantedIso3, ignoreCase = true) }
        val hasSecondaryLang = secondaryIso3 != null && ch.languages.any { it.equals(secondaryIso3, ignoreCase = true) }
        val isLatinName = ch.name.all { it.code < 0x0590 || it.isWhitespace() || it.isDigit() }
        val catIdx = PRIORITY_CATEGORIES.indexOf(cat)

        var score = 0
        if (isPublic) score -= 120
        if (hasPrimaryLang) score -= 60
        else if (hasSecondaryLang) score -= 25
        else if (ch.languages.isNotEmpty()) score += 55 // de-prioritize unrelated foreign languages

        if (!isLatinName && wantedIso3 in setOf("fra", "eng", "spa", "deu")) score += 80
        if (cat == "religious") score += 90
        else if (catIdx >= 0) score += catIdx * 2
        else score += 25

        if (ch.logoUrl != null) score -= 15
        return score
    }

    private fun readChannelsStreaming(
        config: RemoteConfig,
        targetCountry: String,
        metaMap: MutableMap<String, ChannelMeta>,
        isCancelled: () -> Boolean
    ) {
        val pair = openJsonReader("${config.apiBase}/channels.json") ?: return
        val (conn, reader) = pair
        try {
            reader.use { r ->
                r.beginArray()
                while (r.hasNext() && !isCancelled()) {
                    var id = ""
                    var name = ""
                    var country = ""
                    var isNsfw = false
                    var cat = "general"
                    var logo: String? = null
                    val langs = mutableListOf<String>()
                    r.beginObject()
                    while (r.hasNext()) {
                        when (r.nextName()) {
                            "id" -> id = nextStringOrNull(r).orEmpty()
                            "name" -> name = nextStringOrNull(r).orEmpty()
                            "country" -> country = nextStringOrNull(r).orEmpty()
                            "is_nsfw" -> isNsfw = nextBooleanOrFalse(r)
                            "logo" -> logo = nextStringOrNull(r)?.takeIf {
                                it.startsWith("https://") && !it.lowercase(Locale.ROOT).endsWith(".svg")
                            }
                            "categories" -> {
                                if (r.peek() == JsonToken.BEGIN_ARRAY) {
                                    r.beginArray()
                                    if (r.hasNext()) cat = nextStringOrNull(r) ?: "general"
                                    while (r.hasNext()) r.skipValue()
                                    r.endArray()
                                } else r.skipValue()
                            }
                            "languages" -> {
                                if (r.peek() == JsonToken.BEGIN_ARRAY) {
                                    r.beginArray()
                                    while (r.hasNext()) {
                                        nextStringOrNull(r)?.let { if (it.isNotBlank()) langs.add(it.lowercase(Locale.ROOT)) }
                                    }
                                    r.endArray()
                                } else r.skipValue()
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
                        metaMap[id] = ChannelMeta(name, cat, logo, langs)
                    }
                }
                if (!isCancelled()) r.endArray()
            }
        } catch (_: Throwable) {
            // Keep partial valid metadata
        } finally {
            conn.disconnect()
        }
    }

    private fun readLogosStreaming(
        config: RemoteConfig,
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
                    if (channelId.isBlank() || url.isBlank() || !url.startsWith("https://")) continue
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
            // Optional logos
        } finally {
            conn.disconnect()
        }
    }

    private fun readStreamsRawStreaming(
        config: RemoteConfig,
        out: MutableList<Pair<String, String>>,
        isCancelled: () -> Boolean
    ) {
        val pair = openJsonReader("${config.apiBase}/streams.json") ?: return
        val (conn, reader) = pair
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
                    if (channelId.isNotBlank() && url.isNotBlank()) {
                        out.add(channelId to url)
                    }
                }
                if (!isCancelled()) r.endArray()
            }
        } catch (_: Throwable) {
            // Keep collected streams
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
