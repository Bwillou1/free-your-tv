package io.github.bwillou1.freeyourtv.data

import android.content.Context
import java.util.Locale

class PrefsStore(context: Context) {
    private val prefs = context.getSharedPreferences("fytv_native_prefs", Context.MODE_PRIVATE)

    fun load(): AppPrefs {
        val sysLang = Locale.getDefault().language.lowercase(Locale.ROOT)
        val defaultLocale = if (sysLang in listOf("en", "fr", "es", "de")) sysLang else "en"
        val sysCountry = Locale.getDefault().country.uppercase(Locale.ROOT)
        val defaultRegion = if (SUPPORTED_REGIONS.any { it.first == sysCountry }) sysCountry else "US"

        return AppPrefs(
            locale = prefs.getString("locale", defaultLocale) ?: defaultLocale,
            region = prefs.getString("region", defaultRegion) ?: defaultRegion,
            wallpaperIndex = prefs.getInt("wallpaperIndex", 0)
        )
    }

    fun save(appPrefs: AppPrefs) {
        prefs.edit()
            .putString("locale", appPrefs.locale)
            .putString("region", appPrefs.region)
            .putInt("wallpaperIndex", appPrefs.wallpaperIndex)
            .apply()
    }

    fun clear() {
        prefs.edit().clear().apply()
    }
}
