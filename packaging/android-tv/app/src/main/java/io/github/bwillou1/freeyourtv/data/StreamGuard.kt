package io.github.bwillou1.freeyourtv.data

import android.net.Uri
import java.net.HttpURLConnection
import java.net.URL
import java.text.Normalizer
import java.util.Locale
import java.util.concurrent.ConcurrentHashMap

class StreamGuard(private val config: RemoteConfig) {
    private val blockedChannels: MutableSet<String> = ConcurrentHashMap.newKeySet()
    private val blockedDomains: MutableSet<String> = ConcurrentHashMap.newKeySet()

    fun addBlockedChannel(name: String) {
        val norm = normalize(name)
        if (norm.isNotEmpty()) blockedChannels.add(norm)
    }

    fun addBlockedDomain(domain: String) {
        val clean = domain.trim().lowercase(Locale.ROOT).removePrefix(".")
        if (clean.isNotEmpty()) blockedDomains.add(clean)
    }

    fun isRejected(url: String, channelName: String = "", channelId: String = ""): Boolean {
        val trimmed = url.trim()
        if (trimmed.isEmpty()) return true
        val uri = runCatching { Uri.parse(trimmed) }.getOrNull() ?: return true
        val scheme = uri.scheme?.lowercase(Locale.ROOT) ?: return true
        if (scheme != "https") return true

        val host = uri.host?.lowercase(Locale.ROOT) ?: return true
        if (isPrivateHost(host)) return true
        if (uri.userInfo != null) return true

        if (blockedDomains.any { host == it || host.endsWith(".$it") }) return true
        if (channelName.isNotEmpty() && blockedChannels.contains(normalize(channelName))) return true
        if (channelId.isNotEmpty() && blockedChannels.contains(normalize(channelId))) return true

        val lowerUrl = trimmed.lowercase(Locale.ROOT)
        if (config.drmKeywords.any { lowerUrl.contains(it) }) return true

        val path = uri.path.orEmpty().lowercase(Locale.ROOT)
        if (path.endsWith(".mp4") || path.endsWith(".mkv") || path.endsWith(".html") || path.endsWith(".htm")) return true
        if (XTREAM_PATH_RE.containsMatchIn(path)) return true

        val queryNames = runCatching { uri.queryParameterNames }.getOrDefault(emptySet())
        for (param in queryNames) {
            val lp = param.lowercase(Locale.ROOT)
            if (lp in CREDENTIAL_PARAMS || lp in config.privateTokenParams) return true
        }
        return false
    }

    /**
     * Preflight manifest check with manual redirect validation to prevent SSRF/downgrade.
     * Returns true only if HTTP 2xx and #EXTM3U without DRM/encryption tags.
     */
    fun verifyLiveManifest(streamUrl: String, timeoutMs: Int = 4500): Boolean {
        var currentUrl = streamUrl.trim()
        for (hop in 0..MAX_REDIRECTS) {
            if (isRejected(currentUrl)) return false
            var conn: HttpURLConnection? = null
            try {
                conn = (URL(currentUrl).openConnection() as HttpURLConnection).apply {
                    connectTimeout = timeoutMs
                    readTimeout = timeoutMs
                    instanceFollowRedirects = false
                    requestMethod = "GET"
                    setRequestProperty("User-Agent", "FreeYourTV/2.0 AndroidTV")
                    setRequestProperty("Range", "bytes=0-4095")
                }
                val code = conn.responseCode
                if (code in 300..399) {
                    val loc = conn.getHeaderField("Location")?.trim() ?: return false
                    currentUrl = runCatching { URL(URL(currentUrl), loc).toString() }.getOrNull() ?: return false
                    continue
                }
                if (code in config.hardBlockStatuses || code !in 200..299) return false

                val contentType = conn.contentType?.lowercase(Locale.ROOT).orEmpty()
                if (contentType.contains("text/html")) return false

                val body = conn.inputStream.bufferedReader().use { reader ->
                    val buf = CharArray(4096)
                    val n = reader.read(buf)
                    if (n > 0) String(buf, 0, n) else ""
                }
                if (!body.trimStart().startsWith("#EXTM3U")) return false
                val lower = body.lowercase(Locale.ROOT)
                if (lower.contains("#ext-x-key") || lower.contains("#ext-x-session-key") ||
                    lower.contains("skd://") || lower.contains("#kodiprop")
                ) {
                    return false
                }
                return true
            } catch (_: Throwable) {
                return false
            } finally {
                conn?.disconnect()
            }
        }
        return false
    }

    companion object {
        private const val MAX_REDIRECTS = 3
        private val CREDENTIAL_PARAMS = setOf("username", "password", "pass", "pwd")
        private val XTREAM_PATH_RE = Regex("(?:/(get|player_api|panel_api)\\.php$|^/(live|movie|series)/[^/]+/[^/]+/\\d+)")
        private val INT_OR_HEX_HOST_RE = Regex("^(?:0x[0-9a-f]+|\\d+)$")

        fun isPrivateHost(host: String): Boolean {
            val h = host.trim().lowercase(Locale.ROOT).removePrefix("[").removeSuffix("]")
            if (h.isEmpty()) return true
            if (h == "localhost" || h.endsWith(".localhost") || h.endsWith(".local") ||
                h == "0.0.0.0" || h == "::1" || h == "::" ||
                h.startsWith("fe80:") || h.startsWith("fc") || h.startsWith("fd")
            ) return true
            // IPv4-mapped IPv6 addresses like ::ffff:127.0.0.1
            val v4Candidate = if (h.startsWith("::ffff:")) h.removePrefix("::ffff:") else h
            if (INT_OR_HEX_HOST_RE.matches(v4Candidate)) return true
            val parts = v4Candidate.split(".")
            if (parts.size == 4 && parts.all { p -> p.toIntOrNull()?.let { it in 0..255 } == true }) {
                val a = parts[0].toInt()
                val b = parts[1].toInt()
                if (a == 10 || a == 127 || a == 0) return true
                if (a == 192 && b == 168) return true
                if (a == 169 && b == 254) return true
                if (a == 172 && b in 16..31) return true
            }
            return false
        }

        fun normalize(value: String): String {
            val decomposed = Normalizer.normalize(value, Normalizer.Form.NFKD)
            return decomposed
                .replace(Regex("\\p{M}+"), "")
                .lowercase(Locale.ROOT)
                .replace(Regex("[^\\p{L}\\p{N}]+"), " ")
                .trim()
        }
    }
}
