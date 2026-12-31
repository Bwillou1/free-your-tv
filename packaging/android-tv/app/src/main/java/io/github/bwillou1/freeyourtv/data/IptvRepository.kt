package io.github.bwillou1.freeyourtv.data

import org.json.JSONArray
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.util.Locale
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicInteger

object IptvRepository {
    private const val REMOTE_CONFIG_URL = "https://bwillou1.github.io/free-your-tv/config.json"

    private fun fetchText(url: String, timeoutMs: Int = 8000): String? {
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
            if (conn.responseCode !in 200..299) null
            else conn.inputStream.bufferedReader().use { it.readText() }
        } catch (_: Throwable) {
            null
        } finally {
            conn?.disconnect()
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

    fun fetchVerifiedChannels(
        config: RemoteConfig,
        guard: StreamGuard,
        region: String,
        maxActive: Int = 36,
        onChannelFound: (ChannelItem) -> Unit
    ): List<ChannelItem> {
        val channelsJson = fetchText("${config.apiBase}/channels.json", 12000) ?: return emptyList()
        val streamsJson = fetchText("${config.apiBase}/streams.json", 12000) ?: return emptyList()
        val targetCountry = region.uppercase(Locale.ROOT)

        val metaMap = HashMap<String, Triple<String, String, String?>>() // id -> (name, category, logo)
        val chArr = JSONArray(channelsJson)
        for (i in 0 until chArr.length()) {
            val obj = chArr.optJSONObject(i) ?: continue
            if (obj.optString("country").uppercase(Locale.ROOT) != targetCountry) continue
            if (obj.optBoolean("is_nsfw", false)) continue
            val id = obj.optString("id")
            val name = obj.optString("name")
            if (id.isBlank() || name.isBlank()) continue
            val cats = obj.optJSONArray("categories")
            val cat = if (cats != null && cats.length() > 0) cats.optString(0, "general") else "general"
            if (cat.lowercase(Locale.ROOT) in config.blockedCategories) continue
            val logo = obj.optString("logo").takeIf { it.startsWith("https://") }
            metaMap[id] = Triple(name, cat, logo)
        }

        val candidates = ArrayList<ChannelItem>()
        val stArr = JSONArray(streamsJson)
        val seenIds = HashSet<String>()
        for (i in 0 until stArr.length()) {
            val obj = stArr.optJSONObject(i) ?: continue
            val chId = obj.optString("channel")
            if (chId.isBlank() || chId in seenIds) continue
            val meta = metaMap[chId] ?: continue
            val url = obj.optString("url")
            if (guard.isRejected(url, meta.first, chId)) continue
            seenIds.add(chId)
            candidates.add(ChannelItem(chId, meta.first, url, targetCountry, meta.second, meta.third))
            if (candidates.size >= 100) break
        }

        val verified = mutableListOf<ChannelItem>()
        val count = AtomicInteger(0)
        val pool = Executors.newFixedThreadPool(6)
        val lock = Any()
        try {
            val tasks = candidates.map { candidate ->
                pool.submit {
                    if (count.get() >= maxActive) return@submit
                    if (guard.verifyLiveManifest(candidate.streamUrl, 4500)) {
                        if (count.incrementAndGet() <= maxActive) {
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
}
