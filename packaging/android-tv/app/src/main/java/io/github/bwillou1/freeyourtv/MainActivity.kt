package io.github.bwillou1.freeyourtv

import android.app.Activity
import android.app.AlertDialog
import android.content.Intent
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.text.TextUtils
import android.view.Gravity
import android.view.KeyEvent
import android.view.View
import android.view.ViewGroup
import android.view.WindowManager
import android.widget.FrameLayout
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.TextView
import androidx.recyclerview.widget.LinearLayoutManager
import androidx.recyclerview.widget.RecyclerView
import io.github.bwillou1.freeyourtv.data.AppPrefs
import io.github.bwillou1.freeyourtv.data.ChannelCache
import io.github.bwillou1.freeyourtv.data.ChannelItem
import io.github.bwillou1.freeyourtv.data.EpgRepository
import io.github.bwillou1.freeyourtv.data.ImageLoader
import io.github.bwillou1.freeyourtv.data.IptvRepository
import io.github.bwillou1.freeyourtv.data.LocalProfile
import io.github.bwillou1.freeyourtv.data.PrefsStore
import io.github.bwillou1.freeyourtv.data.RemoteConfig
import io.github.bwillou1.freeyourtv.data.StreamGuard
import io.github.bwillou1.freeyourtv.data.Strings
import io.github.bwillou1.freeyourtv.data.Updater
import io.github.bwillou1.freeyourtv.ui.ChannelAdapter
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Date
import java.util.Locale
import java.util.concurrent.Executors

/**
 * 100% Native Kotlin OLED TV Launcher for Android TV, Google TV, and Fire TV.
 * Instant disk cache, parallel catalog fetch, regional language ranking, and bounded Now/Next EPG.
 */
class MainActivity : Activity() {

    private lateinit var prefsStore: PrefsStore
    private lateinit var prefs: AppPrefs
    private var remoteConfig: RemoteConfig = RemoteConfig()

    private lateinit var backdrop: ImageView
    private lateinit var greetingText: TextView
    private lateinit var clockText: TextView
    private lateinit var dateText: TextView
    private lateinit var wpCaption: TextView
    private lateinit var activeTitle: TextView
    private lateinit var statusText: TextView
    private lateinit var epgCard: LinearLayout
    private lateinit var epgNowLabel: TextView
    private lateinit var epgNowTitle: TextView
    private lateinit var epgNextLine: TextView
    private lateinit var epgProgressFill: View
    private lateinit var dock: RecyclerView
    private lateinit var guideBtn: TextView
    private lateinit var settingsBtn: TextView
    private lateinit var adapter: ChannelAdapter

    private val worker = Executors.newSingleThreadExecutor()
    private val epgWorker = Executors.newSingleThreadExecutor()
    private val mainHandler = Handler(Looper.getMainLooper())
    @Volatile
    private var loadGeneration = 0
    private var currentFocusedChannel: ChannelItem? = null
    private var updatePromptShown = false
    private var updateDialog: AlertDialog? = null
    private var userInteracted = false
    private var lastProfileKey = ""

    private val clockRunnable = object : Runnable {
        override fun run() {
            updateClock()
            currentFocusedChannel?.let { updateEpgPanel(it) }
            mainHandler.postDelayed(this, 30_000L)
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        hideSystemUi()

        prefsStore = PrefsStore(this)
        prefs = prefsStore.load()
        lastProfileKey = currentProfileKey()

        setContentView(buildUi())
        updateClock()
        loadEverything()
    }

    override fun onResume() {
        super.onResume()
        hideSystemUi()
        mainHandler.removeCallbacks(clockRunnable)
        mainHandler.post(clockRunnable)
    }

    override fun onWindowFocusChanged(hasFocus: Boolean) {
        super.onWindowFocusChanged(hasFocus)
        if (hasFocus) hideSystemUi()
    }

    override fun dispatchKeyEvent(event: KeyEvent): Boolean {
        if (event.action == KeyEvent.ACTION_DOWN) {
            userInteracted = true
        }
        return super.dispatchKeyEvent(event)
    }

    override fun onPause() {
        mainHandler.removeCallbacks(clockRunnable)
        super.onPause()
    }

    override fun onDestroy() {
        loadGeneration++
        mainHandler.removeCallbacks(clockRunnable)
        updateDialog?.dismiss()
        updateDialog = null
        worker.shutdownNow()
        epgWorker.shutdownNow()
        Updater.unregister(this)
        super.onDestroy()
    }

    @Deprecated("Deprecated in Java")
    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        super.onActivityResult(requestCode, resultCode, data)
        if (requestCode == REQ_SETTINGS && resultCode == RESULT_OK) {
            val prev = prefs
            prefs = prefsStore.load()
            updateClock()
            applyWallpaper()
            guideBtn.text = Strings.t(prefs.locale, "guide")
            settingsBtn.text = Strings.t(prefs.locale, "settings")
            val newProfileKey = currentProfileKey()
            if (prev.region != prefs.region || prev.locale != prefs.locale || newProfileKey != lastProfileKey) {
                lastProfileKey = newProfileKey
                loadEverything()
            }
        }
    }

    private fun currentProfileKey(): String {
        val f = LocalProfile.localFile(this)
        val fileSig = if (f != null && f.exists()) "${f.length()}:${f.lastModified()}" else "none"
        return "${LocalProfile.getProfileUrl(this)}|$fileSig"
    }

    private fun buildUi(): View {
        val d = resources.displayMetrics.density
        val root = FrameLayout(this).apply {
            setBackgroundColor(Color.parseColor("#09090B"))
            clipChildren = false
        }

        backdrop = ImageView(this).apply {
            scaleType = ImageView.ScaleType.CENTER_CROP
            layoutParams = FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
            )
        }
        root.addView(backdrop)

        val scrim = View(this).apply {
            background = GradientDrawable(
                GradientDrawable.Orientation.TOP_BOTTOM,
                intArrayOf(
                    Color.parseColor("#99090B0F"),
                    Color.parseColor("#33090B0F"),
                    Color.parseColor("#D8090B0F")
                )
            )
            layoutParams = FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
            )
        }
        root.addView(scrim)

        val content = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            clipChildren = false
            clipToPadding = false
            setPadding((50 * d).toInt(), (32 * d).toInt(), (50 * d).toInt(), (30 * d).toInt())
            layoutParams = FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
            )
        }

        // Top header bar
        val header = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
        }

        val leftHeader = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            layoutParams = LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f)
        }

        greetingText = TextView(this).apply {
            textSize = 13f
            letterSpacing = 0.14f
            setTextColor(Color.parseColor("#CCFFFFFF"))
            typeface = Typeface.create("sans-serif-medium", Typeface.NORMAL)
        }

        val clockRow = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
        }
        clockText = TextView(this).apply {
            textSize = 42f
            setTextColor(Color.WHITE)
            typeface = Typeface.create("sans-serif-light", Typeface.NORMAL)
        }
        dateText = TextView(this).apply {
            textSize = 15f
            letterSpacing = 0.08f
            setTextColor(Color.parseColor("#D4D4D8"))
            setPadding((16 * d).toInt(), (6 * d).toInt(), 0, 0)
        }
        clockRow.addView(clockText)
        clockRow.addView(dateText)
        leftHeader.addView(greetingText)
        leftHeader.addView(clockRow)

        val rightHeader = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
        }
        wpCaption = TextView(this).apply {
            textSize = 13f
            setTextColor(Color.parseColor("#CCFFFFFF"))
            setPadding(0, 0, (14 * d).toInt(), 0)
            maxLines = 1
            ellipsize = TextUtils.TruncateAt.END
            maxWidth = (220 * d).toInt()
        }
        guideBtn = makePillButton(d, Strings.t(prefs.locale, "guide")) { openGuide() }
        (guideBtn.layoutParams as LinearLayout.LayoutParams).rightMargin = (10 * d).toInt()
        settingsBtn = makePillButton(d, Strings.t(prefs.locale, "settings")) { openSettings() }

        rightHeader.addView(wpCaption)
        rightHeader.addView(guideBtn)
        rightHeader.addView(settingsBtn)

        header.addView(leftHeader)
        header.addView(rightHeader)
        content.addView(header)

        // Spacer
        content.addView(View(this).apply {
            layoutParams = LinearLayout.LayoutParams(1, 0, 1f)
        })

        // Middle info row: left = channel title, right = bounded Now/Next EPG card
        val infoRow = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.BOTTOM
            layoutParams = LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.WRAP_CONTENT
            ).apply {
                bottomMargin = (14 * d).toInt()
            }
        }

        val leftInfo = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            layoutParams = LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 0.56f).apply {
                rightMargin = (20 * d).toInt()
            }
        }
        activeTitle = TextView(this).apply {
            textSize = 32f
            setTextColor(Color.WHITE)
            typeface = Typeface.create("sans-serif-medium", Typeface.BOLD)
            setShadowLayer(12f, 0f, 4f, Color.parseColor("#AA000000"))
            maxLines = 1
            ellipsize = TextUtils.TruncateAt.END
        }
        statusText = TextView(this).apply {
            textSize = 14f
            setTextColor(Color.parseColor("#D4D4D8"))
            setPadding(0, (4 * d).toInt(), 0, 0)
            maxLines = 1
            ellipsize = TextUtils.TruncateAt.END
        }
        leftInfo.addView(activeTitle)
        leftInfo.addView(statusText)

        // Right Now & Next EPG panel (strictly bounded, zero text overflow)
        epgCard = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding((16 * d).toInt(), (12 * d).toInt(), (16 * d).toInt(), (12 * d).toInt())
            background = GradientDrawable().apply {
                shape = GradientDrawable.RECTANGLE
                cornerRadius = 14 * d
                setColor(Color.parseColor("#C4121216"))
                setStroke((1 * d).toInt(), Color.parseColor("#2AFFFFFF"))
            }
            layoutParams = LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 0.44f)
            visibility = View.INVISIBLE
        }
        epgNowLabel = TextView(this).apply {
            textSize = 11f
            letterSpacing = 0.08f
            setTextColor(Color.parseColor("#A1A1AA"))
            maxLines = 1
            ellipsize = TextUtils.TruncateAt.END
        }
        epgNowTitle = TextView(this).apply {
            textSize = 15f
            setTextColor(Color.WHITE)
            typeface = Typeface.create("sans-serif-medium", Typeface.BOLD)
            maxLines = 1
            ellipsize = TextUtils.TruncateAt.END
            setPadding(0, (2 * d).toInt(), 0, (6 * d).toInt())
        }
        val progressTrack = FrameLayout(this).apply {
            layoutParams = LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                (3 * d).toInt()
            ).apply {
                bottomMargin = (6 * d).toInt()
            }
            setBackgroundColor(Color.parseColor("#33FFFFFF"))
        }
        epgProgressFill = View(this).apply {
            layoutParams = FrameLayout.LayoutParams(0, ViewGroup.LayoutParams.MATCH_PARENT)
            setBackgroundColor(Color.WHITE)
        }
        progressTrack.addView(epgProgressFill)
        epgNextLine = TextView(this).apply {
            textSize = 12f
            setTextColor(Color.parseColor("#D4D4D8"))
            maxLines = 1
            ellipsize = TextUtils.TruncateAt.END
        }
        epgCard.addView(epgNowLabel)
        epgCard.addView(epgNowTitle)
        epgCard.addView(progressTrack)
        epgCard.addView(epgNextLine)

        infoRow.addView(leftInfo)
        infoRow.addView(epgCard)
        content.addView(infoRow)

        // Horizontal channel dock
        adapter = ChannelAdapter(
            onFocus = { ch, _ ->
                currentFocusedChannel = ch
                activeTitle.text = ch.name
                statusText.text = "${Strings.t(prefs.locale, "live")}  •  ${ch.country}  •  ${ch.category.replaceFirstChar { it.uppercase() }}"
                updateEpgPanel(ch)
            },
            onClick = { _, pos ->
                openPlayer(pos)
            }
        )
        dock = RecyclerView(this).apply {
            layoutManager = LinearLayoutManager(this@MainActivity, LinearLayoutManager.HORIZONTAL, false)
            this.adapter = this@MainActivity.adapter
            clipChildren = false
            clipToPadding = false
            itemAnimator = null
            setPadding((14 * d).toInt(), (10 * d).toInt(), (14 * d).toInt(), (10 * d).toInt())
            background = GradientDrawable().apply {
                shape = GradientDrawable.RECTANGLE
                cornerRadius = 20 * d
                setColor(Color.parseColor("#C809090B"))
                setStroke((1 * d).toInt(), Color.parseColor("#24FFFFFF"))
            }
            layoutParams = LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                (170 * d).toInt()
            )
        }
        content.addView(dock)
        root.addView(content)
        return root
    }

    private fun makePillButton(d: Float, label: String, onClick: () -> Unit): TextView {
        return TextView(this).apply {
            text = label
            textSize = 14f
            setTextColor(Color.WHITE)
            typeface = Typeface.create("sans-serif-medium", Typeface.NORMAL)
            setPadding((18 * d).toInt(), (9 * d).toInt(), (18 * d).toInt(), (9 * d).toInt())
            layoutParams = LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT,
                ViewGroup.LayoutParams.WRAP_CONTENT
            )
            isFocusable = true
            isFocusableInTouchMode = true
            background = pillBg(false, d)
            setOnFocusChangeListener { v, hasFocus ->
                v.background = pillBg(hasFocus, d)
                setTextColor(if (hasFocus) Color.parseColor("#09090B") else Color.WHITE)
            }
            setOnClickListener { onClick() }
        }
    }

    private fun pillBg(focused: Boolean, d: Float): GradientDrawable {
        return GradientDrawable().apply {
            shape = GradientDrawable.RECTANGLE
            cornerRadius = 999 * d
            setColor(if (focused) Color.parseColor("#F4F4F5") else Color.parseColor("#9918181B"))
            setStroke((1.5f * d).toInt(), if (focused) Color.WHITE else Color.parseColor("#44FFFFFF"))
        }
    }

    private fun updateClock() {
        val loc = Locale(prefs.locale)
        val hour = Calendar.getInstance().get(Calendar.HOUR_OF_DAY)
        greetingText.text = when {
            hour < 12 -> Strings.t(prefs.locale, "morning")
            hour < 18 -> Strings.t(prefs.locale, "afternoon")
            else -> Strings.t(prefs.locale, "evening")
        }
        val timeFmt = if (prefs.locale == "en") "h:mm a" else "HH:mm"
        clockText.text = SimpleDateFormat(timeFmt, loc).format(Date())
        dateText.text = SimpleDateFormat("EEE d MMM", loc).format(Date()).uppercase(loc)
    }

    private fun updateEpgPanel(ch: ChannelItem) {
        val schedule = EpgRepository.getSchedule(prefs.region, ch, limit = 2)
        if (schedule.isEmpty()) {
            epgCard.visibility = View.VISIBLE
            epgNowLabel.text = Strings.t(prefs.locale, "live")
            epgNowTitle.text = Strings.t(prefs.locale, "noGuide")
            epgNextLine.text = ""
            epgProgressFill.layoutParams = epgProgressFill.layoutParams.apply { width = 0 }
            epgProgressFill.requestLayout()
            return
        }
        val timeFmt = SimpleDateFormat(if (prefs.locale == "en") "h:mm a" else "HH:mm", Locale(prefs.locale))
        val now = System.currentTimeMillis()
        val first = schedule[0]
        val second = schedule.getOrNull(1)

        epgCard.visibility = View.VISIBLE
        epgNowLabel.text = "${Strings.t(prefs.locale, "nowPlaying")}  •  ${timeFmt.format(Date(first.startMs))} - ${timeFmt.format(Date(first.stopMs))}"
        epgNowTitle.text = first.title
        epgNextLine.text = if (second != null) {
            "${Strings.t(prefs.locale, "upNext")} ${timeFmt.format(Date(second.startMs))}  •  ${second.title}"
        } else {
            ""
        }

        val duration = (first.stopMs - first.startMs).coerceAtLeast(1L)
        val fraction = ((now - first.startMs).toFloat() / duration.toFloat()).coerceIn(0f, 1f)
        val trackParent = epgProgressFill.parent as? View
        trackParent?.post {
            val w = (trackParent.width * fraction).toInt()
            epgProgressFill.layoutParams = epgProgressFill.layoutParams.apply { width = w }
            epgProgressFill.requestLayout()
        }
    }

    private fun applyWallpaper() {
        val list = remoteConfig.wallpapers
        if (list.isEmpty()) return
        val idx = ((prefs.wallpaperIndex % list.size) + list.size) % list.size
        val item = list[idx]
        wpCaption.text = item.caption
        ImageLoader.load(backdrop, item.url, maxDim = 1280, preserveAlpha = false)
    }

    private fun loadEverything() {
        val gen = ++loadGeneration
        userInteracted = false
        val regionSnapshot = prefs.region
        val localeSnapshot = prefs.locale

        // 1. Instant disk cache load (< 0.2s startup)
        val (cached, isStale) = ChannelCache.load(this, regionSnapshot, localeSnapshot)
        if (cached.isNotEmpty()) {
            adapter.submitList(cached)
            val first = cached[0]
            currentFocusedChannel = first
            activeTitle.text = first.name
            statusText.text = "${Strings.t(localeSnapshot, "live")}  •  ${first.country}  •  ${first.category.replaceFirstChar { it.uppercase() }}"
            updateEpgPanel(first)
            dock.post {
                if (!userInteracted) {
                    dock.findViewHolderForAdapterPosition(0)?.itemView?.requestFocus()
                }
            }
        } else {
            adapter.submitList(emptyList())
            currentFocusedChannel = null
            epgCard.visibility = View.INVISIBLE
            activeTitle.text = "FreeYourTV"
            statusText.text = Strings.t(localeSnapshot, "loading")
        }

        // 2. Background EPG fetch (does not block channels!)
        epgWorker.execute {
            val ok = EpgRepository.loadForRegion(regionSnapshot)
            if (ok && gen == loadGeneration) {
                mainHandler.post {
                    if (!isFinishing && !isDestroyed) {
                        currentFocusedChannel?.let { updateEpgPanel(it) }
                    }
                }
            }
        }

        // 3. Background config + blocklist + live channel verification
        worker.execute {
            val cfg = IptvRepository.loadConfig(localeSnapshot)
            if (gen != loadGeneration) return@execute
            remoteConfig = cfg
            mainHandler.post {
                if (isFinishing || isDestroyed) return@post
                applyWallpaper()
                maybeShowUpdateDialog(cfg)
            }
            if (!cfg.enabled || !cfg.androidTvEnabled) {
                mainHandler.post { statusText.text = Strings.t(localeSnapshot, "disabled") }
                return@execute
            }
            if (cached.isNotEmpty() && !isStale) {
                return@execute
            }

            val guard = IptvRepository.buildGuard(cfg)
            val profile = LocalProfile.load(this@MainActivity, guard, regionSnapshot)
            var firstAdded = cached.isNotEmpty()
            val streamIntoUi = cached.isEmpty()

            val verified = IptvRepository.fetchVerifiedChannels(
                config = cfg,
                guard = guard,
                region = regionSnapshot,
                locale = localeSnapshot,
                maxActive = 36,
                isCancelled = { gen != loadGeneration || isDestroyed }
            ) { ch ->
                if (gen != loadGeneration || !streamIntoUi) return@fetchVerifiedChannels
                if (StreamGuard.normalize(ch.name) in profile.hiddenChannels) return@fetchVerifiedChannels
                mainHandler.post {
                    if (gen != loadGeneration || isFinishing || isDestroyed) return@post
                    adapter.append(ch)
                    if (!firstAdded) {
                        firstAdded = true
                        currentFocusedChannel = ch
                        activeTitle.text = ch.name
                        statusText.text = "${Strings.t(localeSnapshot, "live")}  •  ${ch.country}  •  ${ch.category.replaceFirstChar { it.uppercase() }}"
                        updateEpgPanel(ch)
                        dock.post {
                            if (!userInteracted) {
                                dock.findViewHolderForAdapterPosition(0)?.itemView?.requestFocus()
                            }
                        }
                    }
                }
            }
            if (gen != loadGeneration) return@execute
            val merged = (profile.customChannels + verified)
                .filter { StreamGuard.normalize(it.name) !in profile.hiddenChannels }
                .distinctBy { it.id }
            if (merged.isNotEmpty()) {
                ChannelCache.save(this@MainActivity, regionSnapshot, localeSnapshot, merged)
                mainHandler.post {
                    if (gen != loadGeneration || isFinishing || isDestroyed) return@post
                    adapter.submitList(merged)
                    val first = merged[0]
                    if (currentFocusedChannel == null || !streamIntoUi) {
                        currentFocusedChannel = first
                        activeTitle.text = first.name
                        statusText.text = "${Strings.t(localeSnapshot, "live")}  •  ${first.country}  •  ${first.category.replaceFirstChar { it.uppercase() }}"
                        updateEpgPanel(first)
                    }
                }
            } else if (cached.isEmpty()) {
                mainHandler.post {
                    if (isFinishing || isDestroyed) return@post
                    statusText.text = Strings.t(localeSnapshot, "empty")
                    settingsBtn.requestFocus()
                }
            }
        }
    }

    private fun maybeShowUpdateDialog(cfg: RemoteConfig) {
        if (updatePromptShown || isFinishing || isDestroyed) return
        val upd = cfg.update ?: return
        val currentVersion = runCatching {
            packageManager.getPackageInfo(packageName, 0).versionName
        }.getOrNull() ?: "1.0.5"
        val hasNewer = Updater.isNewer(upd.latestVersion, currentVersion)
        val belowMin = Updater.isNewer(upd.minVersion, currentVersion)
        if (!hasNewer && !belowMin) return
        val forced = belowMin || upd.forced
        updatePromptShown = true

        val builder = AlertDialog.Builder(this, android.R.style.Theme_DeviceDefault_Dialog_Alert)
            .setTitle("${Strings.t(prefs.locale, "updateReady")} (v${upd.latestVersion})")
            .setMessage(upd.reason.ifBlank { Strings.t(prefs.locale, "updateMessage") })
            .setCancelable(!forced)
        val apkUrl = upd.apkUrl
        if (!apkUrl.isNullOrBlank()) {
            builder.setPositiveButton(Strings.t(prefs.locale, "updateNow")) { _, _ ->
                Updater.startUpdate(this, apkUrl, prefs.locale)
            }
        }
        if (!forced) {
            builder.setNegativeButton(Strings.t(prefs.locale, "close"), null)
        }
        updateDialog?.dismiss()
        updateDialog = builder.show()
    }

    private fun openGuide() {
        val list = ArrayList(adapter.getItems())
        if (list.isEmpty()) return
        val intent = Intent(this, GuideActivity::class.java).apply {
            putExtra(GuideActivity.EXTRA_CHANNELS, list)
            putExtra(GuideActivity.EXTRA_LOCALE, prefs.locale)
            putExtra(GuideActivity.EXTRA_REGION, prefs.region)
        }
        startActivity(intent)
    }

    private fun openPlayer(startIndex: Int) {
        val list = ArrayList(adapter.getItems())
        if (list.isEmpty()) return
        val intent = Intent(this, PlayerActivity::class.java).apply {
            putExtra(PlayerActivity.EXTRA_CHANNELS, list)
            putExtra(PlayerActivity.EXTRA_INDEX, startIndex)
            putExtra(PlayerActivity.EXTRA_LOCALE, prefs.locale)
        }
        startActivity(intent)
    }

    private fun openSettings() {
        val captions = ArrayList(remoteConfig.wallpapers.map { it.caption })
        val intent = Intent(this, SettingsActivity::class.java).apply {
            putStringArrayListExtra(SettingsActivity.EXTRA_WALLPAPERS, captions)
            putExtra(SettingsActivity.EXTRA_UPDATE_VERSION, remoteConfig.update?.latestVersion)
            putExtra(SettingsActivity.EXTRA_UPDATE_APK, remoteConfig.update?.apkUrl)
        }
        @Suppress("DEPRECATION")
        startActivityForResult(intent, REQ_SETTINGS)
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
        private const val REQ_SETTINGS = 1001
    }
}
