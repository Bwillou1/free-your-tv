package io.github.bwillou1.freeyourtv.data

import android.content.Context
import android.net.Uri
import org.json.JSONObject
import java.io.ByteArrayOutputStream
import java.io.File
import java.net.HttpURLConnection
import java.net.URL

data class LocalProfileData(
    val sourceLabel: String = "",
    val extraBlocklist: List<String> = emptyList(),
    val hiddenChannels: Set<String> = emptySet(),
    val customChannels: List<ChannelItem> = emptyList(),
    val skippedCount: Int = 0
) {
    val isActive: Boolean
        get() = extraBlocklist.isNotEmpty() || hiddenChannels.isNotEmpty() || customChannels.isNotEmpty()
}

/**
 * Optional local or HTTPS user profile overlay (zero recompilation, survives official app updates).
 * Every custom stream strictly passes through StreamGuard; rejected entries are skipped cleanly
 * so valid entries in the profile keep working.
 */
object LocalProfile {
    private const val PREFS_NAME = "fytv_profile_prefs"
    private const val KEY_URL = "profile_url"
    private const val LOCAL_FILE_NAME = "profile.json"
    private const val MAX_BYTES = 256 * 1024
    private const val MAX_REDIRECTS = 3

    fun localFile(context: Context): File? {
        return context.getExternalFilesDir(null)?.let { File(it, LOCAL_FILE_NAME) }
    }

    fun getProfileUrl(context: Context): String {
        return context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            .getString(KEY_URL, "")
            .orEmpty()
            .trim()
    }

    fun setProfileUrl(context: Context, url: String) {
        context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            .edit()
            .putString(KEY_URL, url.trim())
            .apply()
    }

    fun clear(context: Context) {
        setProfileUrl(context, "")
        runCatching { localFile(context)?.takeIf { it.exists() }?.delete() }
    }

    fun isValidProfileUrl(rawUrl: String): Boolean {
        val trimmed = rawUrl.trim()
        if (trimmed.isEmpty()) return false
        val uri = runCatching { Uri.parse(trimmed) }.getOrNull() ?: return false
        if (!uri.scheme.equals("https", ignoreCase = true)) return false
        if (uri.userInfo != null) return false
        val host = uri.host ?: return false
        if (StreamGuard.isPrivateHost(host)) return false
        return true
    }

    /**
     * Loads profile.json from local storage first (offline), or from the saved HTTPS URL.
     * Applies StreamGuard checks to every custom stream and never disables safeguards.
     */
    fun load(context: Context, guard: StreamGuard, defaultRegion: String): LocalProfileData {
        val file = localFile(context)
        val rawFromFile = runCatching {
            if (file != null && file.exists() && file.length() in 1..MAX_BYTES.toLong()) {
                file.readText(Charsets.UTF_8)
            } else null
        }.getOrNull()

        val savedUrl = getProfileUrl(context)
        val rawJson: String?
        val sourceLabel: String
        if (!rawFromFile.isNullOrBlank()) {
            rawJson = rawFromFile
            sourceLabel = LOCAL_FILE_NAME
        } else if (savedUrl.isNotBlank() && isValidProfileUrl(savedUrl)) {
            rawJson = fetchHttpsJson(savedUrl)
            sourceLabel = Uri.parse(savedUrl).host.orEmpty()
        } else {
            return LocalProfileData()
        }

        if (rawJson.isNullOrBlank()) return LocalProfileData()
        return parse(rawJson, sourceLabel, guard, defaultRegion)
    }

    private fun parse(
        raw: String,
        sourceLabel: String,
        guard: StreamGuard,
        defaultRegion: String
    ): LocalProfileData {
        return try {
            val obj = JSONObject(raw)

            val extraBlocklist = mutableListOf<String>()
            obj.optJSONArray("extraBlocklist")?.let { arr ->
                for (i in 0 until arr.length()) {
                    val v = arr.optString(i).trim()
                    if (v.isBlank()) continue
                    extraBlocklist.add(v)
                    if (v.contains('.') && !v.contains(' ')) {
                        guard.addBlockedDomain(v)
                    } else {
                        guard.addBlockedChannel(v)
                    }
                }
            }

            val hiddenChannels = HashSet<String>()
            obj.optJSONArray("hiddenChannels")?.let { arr ->
                for (i in 0 until arr.length()) {
                    val v = arr.optString(i).trim()
                    if (v.isNotBlank()) hiddenChannels.add(StreamGuard.normalize(v))
                }
            }

            val customChannels = mutableListOf<ChannelItem>()
            var skipped = 0
            obj.optJSONArray("customChannels")?.let { arr ->
                for (i in 0 until arr.length()) {
                    val item = arr.optJSONObject(i) ?: continue
                    val name = item.optString("name").trim()
                    val url = item.optString("url").trim()
                    if (name.isBlank() || url.isBlank()) {
                        skipped++
                        continue
                    }
                    // Strictly enforce StreamGuard on every custom entry; skip invalid entries
                    // without breaking valid entries in the same profile.
                    if (guard.isRejected(url, name, "custom_$i")) {
                        skipped++
                        continue
                    }
                    val cat = item.optString("category", "general").ifBlank { "general" }
                    val logo = item.optString("logo").trim().takeIf {
                        it.startsWith("https://") && !it.lowercase().endsWith(".svg")
                    }
                    customChannels.add(
                        ChannelItem(
                            id = "custom_${StreamGuard.normalize(name).replace(' ', '_')}_$i",
                            name = name,
                            streamUrl = url,
                            country = item.optString("country", defaultRegion).ifBlank { defaultRegion },
                            category = cat,
                            logoUrl = logo
                        )
                    )
                }
            }

            LocalProfileData(
                sourceLabel = sourceLabel,
                extraBlocklist = extraBlocklist,
                hiddenChannels = hiddenChannels,
                customChannels = customChannels,
                skippedCount = skipped
            )
        } catch (_: Throwable) {
            LocalProfileData()
        }
    }

    private fun fetchHttpsJson(initialUrl: String): String? {
        var currentUrl = initialUrl
        for (hop in 0..MAX_REDIRECTS) {
            if (!isValidProfileUrl(currentUrl)) return null
            var conn: HttpURLConnection? = null
            try {
                conn = (URL(currentUrl).openConnection() as HttpURLConnection).apply {
                    connectTimeout = 5000
                    readTimeout = 5000
                    instanceFollowRedirects = false
                    setRequestProperty("User-Agent", "FreeYourTV/1.0.5 AndroidTV")
                    setRequestProperty("Accept", "application/json")
                }
                val code = conn.responseCode
                if (code in 300..399) {
                    val loc = conn.getHeaderField("Location")?.trim() ?: return null
                    currentUrl = runCatching { URL(URL(currentUrl), loc).toString() }.getOrNull() ?: return null
                    continue
                }
                if (code !in 200..299) return null
                return conn.inputStream.use { input ->
                    val out = ByteArrayOutputStream()
                    val buf = ByteArray(4096)
                    var total = 0
                    while (true) {
                        val n = input.read(buf)
                        if (n <= 0) break
                        total += n
                        if (total > MAX_BYTES) return null
                        out.write(buf, 0, n)
                    }
                    out.toString(Charsets.UTF_8.name())
                }
            } catch (_: Throwable) {
                return null
            } finally {
                conn?.disconnect()
            }
        }
        return null
    }
}
