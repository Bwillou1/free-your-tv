package io.github.bwillou1.freeyourtv.data

import android.util.Xml
import org.xmlpull.v1.XmlPullParser
import java.net.HttpURLConnection
import java.net.URL
import java.text.Normalizer
import java.text.SimpleDateFormat
import java.util.Locale
import java.util.TimeZone
import java.util.concurrent.ConcurrentHashMap

/**
 * Lightweight streaming XMLTV EPG loader using Android XmlPullParser.
 * Keeps only the next 24h of programmes in RAM to stay safe on low-memory TVs.
 */
object EpgRepository {
    private val SUPPORTED_COUNTRIES = setOf("CA", "US", "FR", "GB", "DE", "ES")
    private const val CACHE_TTL_MS = 30 * 60 * 1000L

    private class CountryIndex(
        val at: Long,
        val byName: Map<String, List<String>>,
        val byId: Map<String, List<ProgrammeItem>>
    )

    private val cache = ConcurrentHashMap<String, CountryIndex>()

    private val ALIASES = mapOf(
        "lcn" to listOf("le canal nouvelles tva", "lcn"),
        "ici rdi" to listOf("ici rdi", "rdi"),
        "ici radio canada tele" to listOf("cbft montreal", "cbft dt", "cbaft dt", "cbaft"),
        "cbc news network" to listOf("cbc news network", "cbc news"),
        "tele quebec" to listOf("tele quebec", "civm"),
        "noovo" to listOf("noovo", "cfjp")
    )

    private val EXCLUDED_SUBSTRINGS = mapOf(
        "tva" to listOf("sports", "nouvelles", "lcn"),
        "ici radio canada tele" to listOf("rdi", "explora", "artv", "tou")
    )

    fun loadForRegion(region: String): Boolean {
        val code = region.uppercase(Locale.ROOT)
        if (code !in SUPPORTED_COUNTRIES) return false
        val existing = cache[code]
        if (existing != null && System.currentTimeMillis() - existing.at < CACHE_TTL_MS) {
            return true
        }
        val url = "https://epg.pw/xmltv/epg_$code.xml"
        var conn: HttpURLConnection? = null
        return try {
            conn = (URL(url).openConnection() as HttpURLConnection).apply {
                connectTimeout = 8000
                readTimeout = 15000
                instanceFollowRedirects = true
                setRequestProperty("User-Agent", "FreeYourTV/1.0.5 AndroidTV")
            }
            if (conn.responseCode !in 200..299) return false
            val now = System.currentTimeMillis()
            val minStop = now - 60_000L
            val maxStart = now + 24 * 60 * 60 * 1000L

            val byName = HashMap<String, MutableList<String>>()
            val byId = HashMap<String, MutableList<ProgrammeItem>>()

            conn.inputStream.use { input ->
                val parser = Xml.newPullParser()
                parser.setFeature(XmlPullParser.FEATURE_PROCESS_NAMESPACES, false)
                parser.setInput(input, "UTF-8")

                var event = parser.eventType
                var curChannelId: String? = null
                var inChannel = false
                var inProgramme = false
                var progChannelId: String? = null
                var progStart = 0L
                var progStop = 0L
                var progTitle: String? = null

                while (event != XmlPullParser.END_DOCUMENT) {
                    when (event) {
                        XmlPullParser.START_TAG -> {
                            when (parser.name) {
                                "channel" -> {
                                    inChannel = true
                                    curChannelId = parser.getAttributeValue(null, "id")
                                }
                                "display-name" -> if (inChannel) {
                                    val cid = curChannelId ?: continue
                                    val text = runCatching { parser.nextText() }.getOrNull().orEmpty()
                                    val norm = normalizeName(text)
                                    if (norm.isNotEmpty()) {
                                        val list = byName.getOrPut(norm) { mutableListOf() }
                                        if (cid !in list) list.add(cid)
                                    }
                                }
                                "programme" -> {
                                    inProgramme = true
                                    progChannelId = parser.getAttributeValue(null, "channel")
                                    progStart = parseXmlDate(parser.getAttributeValue(null, "start")) ?: 0L
                                    progStop = parseXmlDate(parser.getAttributeValue(null, "stop")) ?: 0L
                                    progTitle = null
                                }
                                "title" -> if (inProgramme && progTitle == null) {
                                    progTitle = runCatching { parser.nextText() }.getOrNull()?.trim()
                                }
                            }
                        }
                        XmlPullParser.END_TAG -> {
                            when (parser.name) {
                                "channel" -> {
                                    inChannel = false
                                    curChannelId = null
                                }
                                "programme" -> {
                                    val cid = progChannelId
                                    val pTitle = progTitle
                                    if (inProgramme &&
                                        !cid.isNullOrBlank() &&
                                        !pTitle.isNullOrBlank() &&
                                        progStop > minStop &&
                                        progStart < maxStart &&
                                        progStop > progStart
                                    ) {
                                        byId.getOrPut(cid) { mutableListOf() }
                                            .add(ProgrammeItem(cid, pTitle, progStart, progStop))
                                    }
                                    inProgramme = false
                                    progChannelId = null
                                    progTitle = null
                                }
                            }
                        }
                    }
                    event = parser.next()
                }
            }
            byId.values.forEach { it.sortBy { p -> p.startMs } }
            cache[code] = CountryIndex(now, byName, byId)
            byId.isNotEmpty()
        } catch (_: Throwable) {
            false
        } finally {
            conn?.disconnect()
        }
    }

    fun getSchedule(region: String, channel: ChannelItem, limit: Int = 6): List<ProgrammeItem> {
        val code = region.uppercase(Locale.ROOT)
        val idx = cache[code] ?: return emptyList()
        val now = System.currentTimeMillis()
        val candidates = LinkedHashSet<String>()

        val norm = normalizeName(channel.name)
        if (norm.isNotEmpty()) {
            // 1. Explicit curated aliases first (prevents wrong feeds like ICI Television vs CBFT)
            ALIASES[norm]?.forEach { alias ->
                idx.byName[alias]?.let { candidates.addAll(it) }
            }
            // 2. Exact normalized display-name match
            idx.byName[norm]?.let { candidates.addAll(it) }
            // 3. Careful substring fallback only when long enough and not excluded
            if (candidates.isEmpty() && norm.length >= 6) {
                val excluded = EXCLUDED_SUBSTRINGS[norm].orEmpty()
                for ((key, ids) in idx.byName) {
                    if (key.length < 5) continue
                    if (excluded.any { key.contains(it) }) continue
                    if (key.contains(norm) || norm.contains(key)) {
                        candidates.addAll(ids)
                        if (candidates.size >= 2) break
                    }
                }
            }
        }
        val cleanId = channel.id.substringBefore('@')
        if (idx.byId.containsKey(channel.id)) candidates.add(channel.id)
        if (idx.byId.containsKey(cleanId)) candidates.add(cleanId)

        for (cid in candidates) {
            val list = idx.byId[cid]?.filter { it.stopMs > now } ?: continue
            if (list.isNotEmpty()) return list.take(limit)
        }
        return emptyList()
    }

    private fun parseXmlDate(raw: String?): Long? {
        if (raw.isNullOrBlank()) return null
        val s = raw.trim()
        return runCatching {
            val fmt = if (s.contains(" ")) {
                SimpleDateFormat("yyyyMMddHHmmss Z", Locale.US)
            } else {
                SimpleDateFormat("yyyyMMddHHmmss", Locale.US).apply {
                    timeZone = TimeZone.getTimeZone("UTC")
                }
            }
            fmt.parse(s)?.time
        }.getOrNull()
    }

    private fun normalizeName(value: String): String {
        val stripped = Normalizer.normalize(value, Normalizer.Form.NFKD)
            .replace(Regex("\\p{M}+"), "")
            .lowercase(Locale.ROOT)
            .replace(Regex("\\([^)]*\\)"), " ")
            .replace(Regex("\\b(hd|sd|uhd|fhd|4k|hdtv|dt|tv|canadian|feed|east|west|pacific|atlantic|plus|\\+1)\\b"), " ")
            .replace(Regex("[^a-z0-9]+"), " ")
            .trim()
        return stripped
    }
}
