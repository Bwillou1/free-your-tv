package io.github.bwillou1.freeyourtv.data

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject
import java.io.File

object ChannelCache {
    private const val MAX_AGE_MS = 6 * 60 * 60 * 1000L // 6 hours

    private fun cacheFile(context: Context, region: String, locale: String): File {
        val safeRegion = region.replace(Regex("[^A-Za-z0-9]"), "").uppercase()
        val safeLocale = locale.replace(Regex("[^A-Za-z0-9]"), "").lowercase()
        return File(context.cacheDir, "channels_${safeRegion}_${safeLocale}.json")
    }

    fun load(context: Context, region: String, locale: String): Pair<List<ChannelItem>, Boolean> {
        val file = cacheFile(context, region, locale)
        if (!file.exists()) return emptyList<ChannelItem>() to true
        return try {
            val isStale = (System.currentTimeMillis() - file.lastModified()) > MAX_AGE_MS
            val arr = JSONArray(file.readText(Charsets.UTF_8))
            val out = ArrayList<ChannelItem>(arr.length())
            for (i in 0 until arr.length()) {
                val obj = arr.optJSONObject(i) ?: continue
                val id = obj.optString("id")
                val name = obj.optString("name")
                val url = obj.optString("url")
                if (id.isBlank() || name.isBlank() || !url.startsWith("https://")) continue
                val langsArr = obj.optJSONArray("languages")
                val langs = mutableListOf<String>()
                if (langsArr != null) {
                    for (j in 0 until langsArr.length()) {
                        val l = langsArr.optString(j)
                        if (l.isNotBlank()) langs.add(l)
                    }
                }
                out.add(
                    ChannelItem(
                        id = id,
                        name = name,
                        streamUrl = url,
                        country = obj.optString("country", region),
                        category = obj.optString("category", "general"),
                        logoUrl = obj.optString("logo").takeIf { it.startsWith("https://") },
                        languages = langs
                    )
                )
            }
            out to isStale
        } catch (_: Throwable) {
            emptyList<ChannelItem>() to true
        }
    }

    fun save(context: Context, region: String, locale: String, channels: List<ChannelItem>) {
        if (channels.isEmpty()) return
        runCatching {
            val arr = JSONArray()
            for (ch in channels) {
                val langsArr = JSONArray()
                ch.languages.forEach { langsArr.put(it) }
                val obj = JSONObject()
                    .put("id", ch.id)
                    .put("name", ch.name)
                    .put("url", ch.streamUrl)
                    .put("country", ch.country)
                    .put("category", ch.category)
                    .put("languages", langsArr)
                if (ch.logoUrl != null) obj.put("logo", ch.logoUrl)
                arr.put(obj)
            }
            cacheFile(context, region, locale).writeText(arr.toString(), Charsets.UTF_8)
        }
    }
}
