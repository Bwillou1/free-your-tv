package io.github.bwillou1.freeyourtv

import android.app.Activity
import android.app.AlertDialog
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.os.Bundle
import android.text.InputType
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import android.widget.Toast
import io.github.bwillou1.freeyourtv.data.AppPrefs
import io.github.bwillou1.freeyourtv.data.LocalProfile
import io.github.bwillou1.freeyourtv.data.LocalProfileServer
import io.github.bwillou1.freeyourtv.data.PrefsStore
import io.github.bwillou1.freeyourtv.data.SUPPORTED_LOCALES
import io.github.bwillou1.freeyourtv.data.SUPPORTED_REGIONS
import io.github.bwillou1.freeyourtv.data.Strings
import io.github.bwillou1.freeyourtv.data.Updater

class SettingsActivity : Activity() {

    private lateinit var prefsStore: PrefsStore
    private lateinit var prefs: AppPrefs
    private var wallpapers: List<String> = emptyList()
    private var updateVersion: String? = null
    private var updateApk: String? = null
    private var profileServer: LocalProfileServer? = null

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        hideSystemUi()
        prefsStore = PrefsStore(this)
        prefs = prefsStore.load()
        wallpapers = intent.getStringArrayListExtra(EXTRA_WALLPAPERS) ?: emptyList()
        updateVersion = intent.getStringExtra(EXTRA_UPDATE_VERSION)
        updateApk = intent.getStringExtra(EXTRA_UPDATE_APK)
        render(0)
    }

    override fun onResume() {
        super.onResume()
        hideSystemUi()
    }

    override fun onWindowFocusChanged(hasFocus: Boolean) {
        super.onWindowFocusChanged(hasFocus)
        if (hasFocus) hideSystemUi()
    }

    override fun onDestroy() {
        profileServer?.stop()
        profileServer = null
        super.onDestroy()
    }

    private fun render(focusIdx: Int = 0) {
        val d = resources.displayMetrics.density
        val rows = mutableListOf<View>()
        val scroll = ScrollView(this).apply {
            setBackgroundColor(Color.parseColor("#09090B"))
        }
        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding((64 * d).toInt(), (44 * d).toInt(), (64 * d).toInt(), (44 * d).toInt())
        }

        val title = TextView(this).apply {
            text = Strings.t(prefs.locale, "settings")
            textSize = 30f
            setTextColor(Color.WHITE)
            typeface = Typeface.create("sans-serif-medium", Typeface.BOLD)
            setPadding(0, 0, 0, (24 * d).toInt())
        }
        root.addView(title)

        // Language row
        val curLang = SUPPORTED_LOCALES.find { it.first == prefs.locale }?.second ?: prefs.locale
        rows.add(makeRow(d, "${Strings.t(prefs.locale, "language")}:  $curLang") {
            val idx = SUPPORTED_LOCALES.indexOfFirst { it.first == prefs.locale }
            val next = SUPPORTED_LOCALES[(idx + 1) % SUPPORTED_LOCALES.size].first
            prefs = prefs.copy(locale = next)
            prefsStore.save(prefs)
            setResult(RESULT_OK)
            render(0)
        })

        // Country row
        val curRegion = SUPPORTED_REGIONS.find { it.first == prefs.region }?.second ?: prefs.region
        rows.add(makeRow(d, "${Strings.t(prefs.locale, "country")}:  $curRegion") {
            val idx = SUPPORTED_REGIONS.indexOfFirst { it.first == prefs.region }
            val next = SUPPORTED_REGIONS[(idx + 1) % SUPPORTED_REGIONS.size].first
            prefs = prefs.copy(region = next)
            prefsStore.save(prefs)
            setResult(RESULT_OK)
            render(1)
        })

        // Wallpaper row
        if (wallpapers.isNotEmpty()) {
            val wpIdx = ((prefs.wallpaperIndex % wallpapers.size) + wallpapers.size) % wallpapers.size
            val myIdx = rows.size
            rows.add(makeRow(d, "${Strings.t(prefs.locale, "wallpaper")}:  ${wallpapers[wpIdx]}") {
                prefs = prefs.copy(wallpaperIndex = (wpIdx + 1) % wallpapers.size)
                prefsStore.save(prefs)
                setResult(RESULT_OK)
                render(myIdx)
            })
        }

        // Local profile row (zero recompilation, survives app updates, StreamGuard enforced)
        val savedProfileUrl = LocalProfile.getProfileUrl(this)
        val hasLocalFile = LocalProfile.localFile(this)?.exists() == true
        val profileStatus = when {
            hasLocalFile -> "profile.json"
            savedProfileUrl.isNotBlank() -> savedProfileUrl.removePrefix("https://").take(36)
            else -> Strings.t(prefs.locale, "profileNone")
        }
        val profileIdx = rows.size
        rows.add(makeRow(d, "${Strings.t(prefs.locale, "profile")}:  $profileStatus") {
            showProfileDialog(profileIdx)
        })

        // Update row
        val curVersion = runCatching { packageManager.getPackageInfo(packageName, 0).versionName }.getOrNull() ?: "2.0.0"
        val hasNewer = updateVersion != null && Updater.isNewer(updateVersion!!, curVersion) && !updateApk.isNullOrBlank()
        val updateLabel = if (hasNewer) {
            "${Strings.t(prefs.locale, "updateReady")} (v$updateVersion)"
        } else {
            "${Strings.t(prefs.locale, "update")} (v$curVersion)"
        }
        rows.add(makeRow(d, updateLabel) {
            if (hasNewer && !updateApk.isNullOrBlank()) {
                Updater.startUpdate(this, updateApk!!, prefs.locale)
            } else {
                Toast.makeText(this, Strings.t(prefs.locale, "upToDate"), Toast.LENGTH_SHORT).show()
            }
        })

        // Reset row
        val resetIdx = rows.size
        rows.add(makeRow(d, Strings.t(prefs.locale, "reset")) {
            prefsStore.clear()
            prefs = prefsStore.load()
            setResult(RESULT_OK)
            render(resetIdx)
        })

        // Back row
        rows.add(makeRow(d, Strings.t(prefs.locale, "close")) {
            finish()
        })

        rows.forEach { root.addView(it) }
        scroll.addView(root)
        setContentView(scroll)
        rows.getOrNull(focusIdx)?.post { rows.getOrNull(focusIdx)?.requestFocus() }
    }

    private fun showProfileDialog(returnFocusIdx: Int) {
        profileServer?.stop()
        val server = LocalProfileServer(this, prefs.locale) {
            runOnUiThread {
                setResult(RESULT_OK)
                Toast.makeText(this, Strings.t(prefs.locale, "profileSaved"), Toast.LENGTH_SHORT).show()
                render(returnFocusIdx)
            }
        }
        val started = server.start()
        if (started) profileServer = server

        val lanInfo = if (started) {
            "\n\nWi-Fi: ${server.getDisplayUrl()}  •  PIN: ${server.pin}"
        } else ""

        val input = EditText(this).apply {
            hint = "https://example.com/profile.json"
            setText(LocalProfile.getProfileUrl(this@SettingsActivity))
            setSingleLine(true)
            inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_URI
        }
        val dialog = AlertDialog.Builder(this, android.R.style.Theme_DeviceDefault_Dialog_Alert)
            .setTitle(Strings.t(prefs.locale, "profileNoticeTitle"))
            .setMessage(Strings.t(prefs.locale, "profileNoticeBody") + lanInfo)
            .setView(input)
            .setPositiveButton(Strings.t(prefs.locale, "save")) { _, _ ->
                val raw = input.text.toString().trim()
                if (raw.isEmpty()) {
                    LocalProfile.clear(this)
                    setResult(RESULT_OK)
                    Toast.makeText(this, Strings.t(prefs.locale, "profileCleared"), Toast.LENGTH_SHORT).show()
                    render(returnFocusIdx)
                } else if (LocalProfile.isValidProfileUrl(raw)) {
                    LocalProfile.setProfileUrl(this, raw)
                    setResult(RESULT_OK)
                    Toast.makeText(this, Strings.t(prefs.locale, "profileSaved"), Toast.LENGTH_SHORT).show()
                    render(returnFocusIdx)
                } else {
                    Toast.makeText(this, Strings.t(prefs.locale, "profileInvalid"), Toast.LENGTH_LONG).show()
                }
            }
            .setNeutralButton(Strings.t(prefs.locale, "profileClear")) { _, _ ->
                LocalProfile.clear(this)
                setResult(RESULT_OK)
                Toast.makeText(this, Strings.t(prefs.locale, "profileCleared"), Toast.LENGTH_SHORT).show()
                render(returnFocusIdx)
            }
            .setNegativeButton(Strings.t(prefs.locale, "cancel"), null)
            .setOnDismissListener {
                profileServer?.stop()
                profileServer = null
            }
            .create()
        dialog.show()
    }

    private fun makeRow(d: Float, label: String, onClick: () -> Unit): View {
        return TextView(this).apply {
            text = label
            textSize = 18f
            setTextColor(Color.parseColor("#F4F4F5"))
            gravity = Gravity.CENTER_VERTICAL
            setPadding((22 * d).toInt(), (16 * d).toInt(), (22 * d).toInt(), (16 * d).toInt())
            layoutParams = LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.WRAP_CONTENT
            ).apply {
                bottomMargin = (10 * d).toInt()
            }
            isFocusable = true
            isFocusableInTouchMode = true
            background = rowBg(false, d)
            setOnFocusChangeListener { v, hasFocus ->
                v.background = rowBg(hasFocus, d)
                setTextColor(if (hasFocus) Color.parseColor("#09090B") else Color.parseColor("#F4F4F5"))
            }
            setOnClickListener { onClick() }
        }
    }

    private fun rowBg(focused: Boolean, d: Float): GradientDrawable {
        return GradientDrawable().apply {
            shape = GradientDrawable.RECTANGLE
            cornerRadius = 12 * d
            setColor(if (focused) Color.parseColor("#F4F4F5") else Color.parseColor("#18181B"))
            setStroke((1.5f * d).toInt(), if (focused) Color.WHITE else Color.parseColor("#27272A"))
        }
    }

    @Suppress("DEPRECATION")
    private fun hideSystemUi() {
        window.decorView.systemUiVisibility = (
            View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                or View.SYSTEM_UI_FLAG_FULLSCREEN
                or View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                or View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                or View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                or View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
        )
    }

    companion object {
        const val EXTRA_WALLPAPERS = "extra_wallpapers"
        const val EXTRA_UPDATE_VERSION = "extra_update_version"
        const val EXTRA_UPDATE_APK = "extra_update_apk"
    }
}
