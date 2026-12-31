package io.github.bwillou1.freeyourtv

import android.app.Activity
import android.content.Intent
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.os.Bundle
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
import io.github.bwillou1.freeyourtv.data.ChannelItem
import io.github.bwillou1.freeyourtv.data.EpgRepository
import io.github.bwillou1.freeyourtv.data.ImageLoader
import io.github.bwillou1.freeyourtv.data.ProgrammeItem
import io.github.bwillou1.freeyourtv.data.Strings
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Date
import java.util.Locale

/**
 * Native Roku-style horizontal time-grid TV Guide.
 * Matches roku/components/screens/TvGuideScene.xml:
 * - Compact preview header (logo + active channel + LIVE badge + show details + clock)
 * - Left category sidebar
 * - 2-hour horizontal timeline (4 x 30m slots) with proportional programme blocks & live marker
 * - Full 2D D-Pad navigation (channels, programmes, sidebar, time window panning)
 */
class GuideActivity : Activity() {

    private var allChannels: List<ChannelItem> = emptyList()
    private var filteredChannels: List<ChannelItem> = emptyList()
    private var locale = "en"
    private var region = "US"

    private val categories = listOf("all", "general", "news", "movies", "documentary", "sports", "music", "kids")
    private var selectedCatIdx = 0
    private var focusZone = ZONE_GRID // ZONE_SIDEBAR or ZONE_GRID
    private var focusedRow = 0
    private var focusedSlot = 0
    private var scrollOffset = 0
    private val visibleRows = 7

    private val windowMinutes = 120L
    private val slotMinutes = 30L
    private var windowStartMs = 0L

    private lateinit var previewLogo: ImageView
    private lateinit var heroTitle: TextView
    private lateinit var heroLive: TextView
    private lateinit var heroMeta: TextView
    private lateinit var heroShow: TextView
    private lateinit var clockLabel: TextView
    private lateinit var timelineRow: LinearLayout
    private lateinit var sidebarBox: LinearLayout
    private lateinit var gridRowsBox: LinearLayout
    private lateinit var timeFmt: SimpleDateFormat
    private lateinit var dateFmt: SimpleDateFormat

    private data class GridCell(
        val title: String,
        val startMs: Long,
        val stopMs: Long,
        val isLive: Boolean,
        val isPlaceholder: Boolean
    )

    @Suppress("UNCHECKED_CAST", "DEPRECATION")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        hideSystemUi()

        allChannels = (intent.getSerializableExtra(EXTRA_CHANNELS) as? ArrayList<ChannelItem>) ?: emptyList()
        locale = intent.getStringExtra(EXTRA_LOCALE) ?: "en"
        region = intent.getStringExtra(EXTRA_REGION) ?: "US"
        timeFmt = SimpleDateFormat(if (locale == "en") "h:mm a" else "HH:mm", Locale(locale))
        dateFmt = SimpleDateFormat("EEE d MMM", Locale(locale))
        windowStartMs = floorToHalfHour(System.currentTimeMillis())

        if (allChannels.isEmpty()) {
            finish()
            return
        }

        filteredChannels = allChannels
        setContentView(buildShell())
        renderAll()
        // If user opened Guide before background EPG finished, load & refresh automatically
        Thread {
            if (EpgRepository.loadForRegion(region)) {
                runOnUiThread {
                    if (!isFinishing && !isDestroyed) renderAll()
                }
            }
        }.start()
    }

    override fun onResume() {
        super.onResume()
        hideSystemUi()
    }

    private fun floorToHalfHour(ms: Long): Long {
        val cal = Calendar.getInstance().apply {
            timeInMillis = ms
            set(Calendar.SECOND, 0)
            set(Calendar.MILLISECOND, 0)
            val m = get(Calendar.MINUTE)
            set(Calendar.MINUTE, if (m < 30) 0 else 30)
        }
        return cal.timeInMillis
    }

    private fun categoryLabel(id: String): String = when (id) {
        "all" -> when (locale) { "fr" -> "Toutes"; "es" -> "Todos"; "de" -> "Alle"; else -> "All" }
        "general" -> when (locale) { "fr" -> "Généraliste"; "es" -> "General"; "de" -> "Allgemein"; else -> "General" }
        "news" -> when (locale) { "fr" -> "Info"; "es" -> "Noticias"; "de" -> "News"; else -> "News" }
        "movies" -> when (locale) { "fr" -> "Films"; "es" -> "Cine"; "de" -> "Filme"; else -> "Movies" }
        "documentary" -> when (locale) { "fr" -> "Docs"; "es" -> "Docs"; "de" -> "Doku"; else -> "Docs" }
        "sports" -> when (locale) { "fr" -> "Sport"; "es" -> "Deportes"; "de" -> "Sport"; else -> "Sports" }
        "music" -> when (locale) { "fr" -> "Musique"; "es" -> "Música"; "de" -> "Musik"; else -> "Music" }
        "kids" -> when (locale) { "fr" -> "Enfants"; "es" -> "Niños"; "de" -> "Kinder"; else -> "Kids" }
        else -> id.replaceFirstChar { it.uppercase() }
    }

    private fun buildShell(): View {
        val d = resources.displayMetrics.density
        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setBackgroundColor(Color.parseColor("#09090B"))
        }

        // Top compact preview header (matches Roku TvGuideScene.xml)
        val header = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            setBackgroundColor(Color.parseColor("#111113"))
            setPadding((28 * d).toInt(), (16 * d).toInt(), (28 * d).toInt(), (16 * d).toInt())
            layoutParams = LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                (108 * d).toInt()
            )
        }

        val artFrame = FrameLayout(this).apply {
            layoutParams = LinearLayout.LayoutParams((134 * d).toInt(), (76 * d).toInt()).apply {
                rightMargin = (18 * d).toInt()
            }
            background = GradientDrawable().apply {
                shape = GradientDrawable.RECTANGLE
                cornerRadius = 8 * d
                setColor(Color.parseColor("#09090B"))
                setStroke((1 * d).toInt(), Color.parseColor("#27272A"))
            }
        }
        previewLogo = ImageView(this).apply {
            scaleType = ImageView.ScaleType.FIT_CENTER
            setPadding((10 * d).toInt(), (8 * d).toInt(), (10 * d).toInt(), (8 * d).toInt())
            layoutParams = FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
            )
        }
        artFrame.addView(previewLogo)

        val metaCol = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            layoutParams = LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f).apply {
                rightMargin = (16 * d).toInt()
            }
        }
        heroTitle = TextView(this).apply {
            textSize = 22f
            setTextColor(Color.WHITE)
            typeface = Typeface.create("sans-serif-medium", Typeface.BOLD)
            maxLines = 1
            ellipsize = TextUtils.TruncateAt.END
        }
        val badgeRow = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            setPadding(0, (2 * d).toInt(), 0, (2 * d).toInt())
        }
        heroLive = TextView(this).apply {
            text = Strings.t(locale, "live")
            textSize = 11f
            letterSpacing = 0.08f
            setTextColor(Color.parseColor("#22C55E"))
            typeface = Typeface.create("sans-serif-medium", Typeface.BOLD)
            setPadding(0, 0, (10 * d).toInt(), 0)
        }
        heroMeta = TextView(this).apply {
            textSize = 12f
            setTextColor(Color.parseColor("#A1A1AA"))
            maxLines = 1
            ellipsize = TextUtils.TruncateAt.END
        }
        badgeRow.addView(heroLive)
        badgeRow.addView(heroMeta)

        heroShow = TextView(this).apply {
            textSize = 13f
            setTextColor(Color.parseColor("#D4D4D8"))
            maxLines = 1
            ellipsize = TextUtils.TruncateAt.END
        }
        metaCol.addView(heroTitle)
        metaCol.addView(badgeRow)
        metaCol.addView(heroShow)

        val rightCol = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.END
        }
        clockLabel = TextView(this).apply {
            textSize = 18f
            setTextColor(Color.WHITE)
            typeface = Typeface.create("sans-serif-light", Typeface.NORMAL)
        }
        val hintLabel = TextView(this).apply {
            text = "OK: ${Strings.t(locale, "watchNow")}  •  ←→  •  Back"
            textSize = 11f
            setTextColor(Color.parseColor("#71717A"))
            setPadding(0, (4 * d).toInt(), 0, 0)
        }
        rightCol.addView(clockLabel)
        rightCol.addView(hintLabel)

        header.addView(artFrame)
        header.addView(metaCol)
        header.addView(rightCol)
        root.addView(header)

        // Hairline divider
        root.addView(View(this).apply {
            setBackgroundColor(Color.parseColor("#27272A"))
            layoutParams = LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, (1 * d).toInt())
        })

        // Body: Left category sidebar + Right horizontal time grid
        val body = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            layoutParams = LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                0,
                1f
            )
        }

        sidebarBox = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setBackgroundColor(Color.parseColor("#050507"))
            setPadding((14 * d).toInt(), (14 * d).toInt(), (10 * d).toInt(), (14 * d).toInt())
            layoutParams = LinearLayout.LayoutParams((132 * d).toInt(), ViewGroup.LayoutParams.MATCH_PARENT)
        }

        val gridArea = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding((10 * d).toInt(), (8 * d).toInt(), (18 * d).toInt(), (10 * d).toInt())
            layoutParams = LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.MATCH_PARENT, 1f)
        }

        timelineRow = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            layoutParams = LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                (30 * d).toInt()
            ).apply {
                bottomMargin = (4 * d).toInt()
            }
        }

        gridRowsBox = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            layoutParams = LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                0,
                1f
            )
        }

        gridArea.addView(timelineRow)
        gridArea.addView(gridRowsBox)

        body.addView(sidebarBox)
        body.addView(gridArea)
        root.addView(body)
        return root
    }

    private fun applyFilter(catId: String) {
        filteredChannels = if (catId == "all") {
            allChannels
        } else {
            allChannels.filter { ch ->
                ch.category.equals(catId, ignoreCase = true) ||
                    (catId == "documentary" && ch.category.lowercase(Locale.ROOT) in setOf("documentary", "science", "education", "culture")) ||
                    (catId == "general" && ch.category.lowercase(Locale.ROOT) in setOf("general", "entertainment", "public"))
            }
        }
        focusedRow = 0
        focusedSlot = 0
        scrollOffset = 0
    }

    private fun buildCellsForChannel(ch: ChannelItem): List<GridCell> {
        val windowEndMs = windowStartMs + windowMinutes * 60_000L
        val now = System.currentTimeMillis()
        val raw = EpgRepository.getSchedule(region, ch, limit = 16)
            .filter { it.stopMs > windowStartMs && it.startMs < windowEndMs }
            .sortedBy { it.startMs }

        if (raw.isEmpty()) {
            return listOf(
                GridCell(
                    title = "${ch.name}  •  ${Strings.t(locale, "live")}",
                    startMs = windowStartMs,
                    stopMs = windowEndMs,
                    isLive = now in windowStartMs until windowEndMs,
                    isPlaceholder = true
                )
            )
        }

        val cells = mutableListOf<GridCell>()
        var cursor = windowStartMs
        for (p in raw) {
            val s = maxOf(p.startMs, windowStartMs)
            val e = minOf(p.stopMs, windowEndMs)
            if (e <= s) continue
            if (s > cursor) {
                cells.add(GridCell("—", cursor, s, now in cursor until s, true))
            }
            cells.add(GridCell(p.title, s, e, p.startMs <= now && p.stopMs > now, false))
            cursor = e
        }
        if (cursor < windowEndMs) {
            cells.add(GridCell("—", cursor, windowEndMs, now in cursor until windowEndMs, true))
        }
        return cells
    }

    private fun renderAll() {
        val d = resources.displayMetrics.density
        clockLabel.text = timeFmt.format(Date())
        renderSidebar(d)
        renderTimeline(d)
        renderGrid(d)
        updateHero()
    }

    private fun renderSidebar(d: Float) {
        sidebarBox.removeAllViews()
        categories.forEachIndexed { idx, catId ->
            val selected = idx == selectedCatIdx
            val focused = focusZone == ZONE_SIDEBAR && idx == selectedCatIdx
            val label = TextView(this).apply {
                text = categoryLabel(catId)
                textSize = 14f
                maxLines = 1
                ellipsize = TextUtils.TruncateAt.END
                gravity = Gravity.CENTER_VERTICAL
                setPadding((12 * d).toInt(), (9 * d).toInt(), (8 * d).toInt(), (9 * d).toInt())
                setTextColor(
                    when {
                        focused -> Color.parseColor("#09090B")
                        selected -> Color.WHITE
                        else -> Color.parseColor("#A1A1AA")
                    }
                )
                typeface = if (selected || focused) Typeface.create("sans-serif-medium", Typeface.BOLD) else Typeface.DEFAULT
                background = GradientDrawable().apply {
                    shape = GradientDrawable.RECTANGLE
                    cornerRadius = 8 * d
                    setColor(
                        when {
                            focused -> Color.parseColor("#F4F4F5")
                            selected -> Color.parseColor("#27272A")
                            else -> Color.TRANSPARENT
                        }
                    )
                }
                layoutParams = LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT,
                    ViewGroup.LayoutParams.WRAP_CONTENT
                ).apply {
                    bottomMargin = (4 * d).toInt()
                }
            }
            sidebarBox.addView(label)
        }
    }

    private fun renderTimeline(d: Float) {
        timelineRow.removeAllViews()
        val chColW = (176 * d).toInt()
        timelineRow.addView(TextView(this).apply {
            text = dateFmt.format(Date(windowStartMs)).uppercase(Locale(locale))
            textSize = 11f
            letterSpacing = 0.08f
            setTextColor(Color.parseColor("#A1A1AA"))
            layoutParams = LinearLayout.LayoutParams(chColW, ViewGroup.LayoutParams.WRAP_CONTENT).apply {
                rightMargin = (6 * d).toInt()
            }
        })
        val slotsBox = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            layoutParams = LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f)
        }
        for (i in 0 until 4) {
            val t = windowStartMs + i * slotMinutes * 60_000L
            slotsBox.addView(TextView(this).apply {
                text = timeFmt.format(Date(t))
                textSize = 12f
                setTextColor(Color.parseColor("#D4D4D8"))
                layoutParams = LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f)
                maxLines = 1
            })
        }
        timelineRow.addView(slotsBox)
    }

    private fun renderGrid(d: Float) {
        gridRowsBox.removeAllViews()
        if (filteredChannels.isEmpty()) {
            gridRowsBox.addView(TextView(this).apply {
                text = Strings.t(locale, "empty")
                textSize = 16f
                setTextColor(Color.parseColor("#A1A1AA"))
                setPadding((16 * d).toInt(), (24 * d).toInt(), 0, 0)
            })
            return
        }

        if (focusedRow < scrollOffset) scrollOffset = focusedRow
        if (focusedRow >= scrollOffset + visibleRows) scrollOffset = focusedRow - visibleRows + 1
        val end = minOf(filteredChannels.size, scrollOffset + visibleRows)
        val chColW = (176 * d).toInt()
        val windowTotalMs = (windowMinutes * 60_000L).toFloat()
        val now = System.currentTimeMillis()
        val nowFraction = ((now - windowStartMs).toFloat() / windowTotalMs).coerceIn(0f, 1f)

        for (r in scrollOffset until end) {
            val ch = filteredChannels[r]
            val isRowFocused = focusZone == ZONE_GRID && r == focusedRow
            val cells = buildCellsForChannel(ch)
            if (isRowFocused && focusedSlot >= cells.size) focusedSlot = maxOf(0, cells.size - 1)

            val row = LinearLayout(this).apply {
                orientation = LinearLayout.HORIZONTAL
                layoutParams = LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT,
                    (46 * d).toInt()
                ).apply {
                    bottomMargin = (4 * d).toInt()
                }
            }

            // Channel cell (left)
            val chCell = LinearLayout(this).apply {
                orientation = LinearLayout.HORIZONTAL
                gravity = Gravity.CENTER_VERTICAL
                setPadding((10 * d).toInt(), 0, (10 * d).toInt(), 0)
                layoutParams = LinearLayout.LayoutParams(chColW, ViewGroup.LayoutParams.MATCH_PARENT).apply {
                    rightMargin = (6 * d).toInt()
                }
                background = GradientDrawable().apply {
                    shape = GradientDrawable.RECTANGLE
                    cornerRadius = 8 * d
                    setColor(if (isRowFocused) Color.parseColor("#27272A") else Color.parseColor("#141418"))
                    setStroke((1 * d).toInt(), if (isRowFocused) Color.parseColor("#71717A") else Color.parseColor("#222228"))
                }
            }
            chCell.addView(TextView(this).apply {
                text = String.format("%02d", r + 1)
                textSize = 11f
                setTextColor(Color.parseColor("#71717A"))
                setPadding(0, 0, (8 * d).toInt(), 0)
            })
            chCell.addView(TextView(this).apply {
                text = ch.name
                textSize = 13f
                setTextColor(if (isRowFocused) Color.WHITE else Color.parseColor("#E4E4E7"))
                typeface = if (isRowFocused) Typeface.create("sans-serif-medium", Typeface.BOLD) else Typeface.DEFAULT
                maxLines = 1
                ellipsize = TextUtils.TruncateAt.END
                layoutParams = LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f)
            })
            row.addView(chCell)

            // Programme timeline container with proportional weights + live red/white vertical marker
            val timelineFrame = FrameLayout(this).apply {
                layoutParams = LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.MATCH_PARENT, 1f)
            }
            val blocksRow = LinearLayout(this).apply {
                orientation = LinearLayout.HORIZONTAL
                layoutParams = FrameLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT,
                    ViewGroup.LayoutParams.MATCH_PARENT
                )
            }

            cells.forEachIndexed { cIdx, cell ->
                val weight = ((cell.stopMs - cell.startMs).toFloat() / 60_000f).coerceAtLeast(5f)
                val isCellFocused = isRowFocused && cIdx == focusedSlot
                val block = TextView(this).apply {
                    text = cell.title
                    textSize = 13f
                    maxLines = 1
                    ellipsize = TextUtils.TruncateAt.END
                    gravity = Gravity.CENTER_VERTICAL
                    setPadding((10 * d).toInt(), 0, (10 * d).toInt(), 0)
                    setTextColor(
                        when {
                            isCellFocused -> Color.parseColor("#09090B")
                            cell.isPlaceholder -> Color.parseColor("#8E8E93")
                            else -> Color.parseColor("#F4F4F5")
                        }
                    )
                    typeface = if (isCellFocused || cell.isLive) {
                        Typeface.create("sans-serif-medium", Typeface.BOLD)
                    } else {
                        Typeface.DEFAULT
                    }
                    background = GradientDrawable().apply {
                        shape = GradientDrawable.RECTANGLE
                        cornerRadius = 7 * d
                        setColor(
                            when {
                                isCellFocused -> Color.parseColor("#F4F4F5")
                                cell.isLive && !cell.isPlaceholder -> Color.parseColor("#26262E")
                                else -> Color.parseColor("#141418")
                            }
                        )
                        setStroke(
                            if (isCellFocused) (2 * d).toInt() else (1 * d).toInt(),
                            when {
                                isCellFocused -> Color.WHITE
                                cell.isLive && !cell.isPlaceholder -> Color.parseColor("#52525B")
                                else -> Color.parseColor("#222228")
                            }
                        )
                    }
                    layoutParams = LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.MATCH_PARENT, weight).apply {
                        rightMargin = (4 * d).toInt()
                    }
                }
                blocksRow.addView(block)
            }
            timelineFrame.addView(blocksRow)

            // Current-time marker line inside the 2-hour window (subtle red hairline behind text)
            if (now in windowStartMs..(windowStartMs + windowMinutes * 60_000L)) {
                val marker = View(this).apply {
                    setBackgroundColor(Color.parseColor("#88EF4444"))
                    layoutParams = FrameLayout.LayoutParams((2 * d).toInt(), ViewGroup.LayoutParams.MATCH_PARENT)
                }
                timelineFrame.addView(marker, 0)
                timelineFrame.post {
                    marker.translationX = timelineFrame.width * nowFraction
                }
            }

            row.addView(timelineFrame)
            gridRowsBox.addView(row)
        }
    }

    private fun updateHero() {
        val ch = filteredChannels.getOrNull(focusedRow) ?: return
        heroTitle.text = ch.name
        heroMeta.text = "${ch.country}  •  ${ch.category.replaceFirstChar { it.uppercase() }}"
        ImageLoader.load(previewLogo, ch.logoUrl, maxDim = 220, preserveAlpha = true)

        val cells = buildCellsForChannel(ch)
        val cell = cells.getOrNull(focusedSlot) ?: cells.firstOrNull()
        if (cell != null && !cell.isPlaceholder) {
            heroShow.text = "${timeFmt.format(Date(cell.startMs))} - ${timeFmt.format(Date(cell.stopMs))}  •  ${cell.title}"
        } else {
            heroShow.text = Strings.t(locale, "noGuide")
        }
    }

    override fun onKeyDown(keyCode: Int, event: KeyEvent?): Boolean {
        when (keyCode) {
            KeyEvent.KEYCODE_BACK -> {
                finish()
                return true
            }
            KeyEvent.KEYCODE_DPAD_UP -> {
                if (focusZone == ZONE_SIDEBAR) {
                    if (selectedCatIdx > 0) {
                        selectedCatIdx--
                        applyFilter(categories[selectedCatIdx])
                        renderAll()
                    }
                } else if (focusedRow > 0) {
                    focusedRow--
                    focusedSlot = 0
                    renderAll()
                }
                return true
            }
            KeyEvent.KEYCODE_DPAD_DOWN -> {
                if (focusZone == ZONE_SIDEBAR) {
                    if (selectedCatIdx < categories.lastIndex) {
                        selectedCatIdx++
                        applyFilter(categories[selectedCatIdx])
                        renderAll()
                    }
                } else if (focusedRow < filteredChannels.lastIndex) {
                    focusedRow++
                    focusedSlot = 0
                    renderAll()
                }
                return true
            }
            KeyEvent.KEYCODE_DPAD_LEFT -> {
                if (focusZone == ZONE_GRID) {
                    if (focusedSlot > 0) {
                        focusedSlot--
                        renderAll()
                    } else if (windowStartMs > floorToHalfHour(System.currentTimeMillis())) {
                        windowStartMs -= slotMinutes * 60_000L
                        renderAll()
                    } else {
                        focusZone = ZONE_SIDEBAR
                        renderAll()
                    }
                }
                return true
            }
            KeyEvent.KEYCODE_DPAD_RIGHT -> {
                if (focusZone == ZONE_SIDEBAR) {
                    focusZone = ZONE_GRID
                    renderAll()
                } else {
                    val ch = filteredChannels.getOrNull(focusedRow) ?: return true
                    val cells = buildCellsForChannel(ch)
                    if (focusedSlot < cells.lastIndex) {
                        focusedSlot++
                        renderAll()
                    } else {
                        windowStartMs += slotMinutes * 60_000L
                        focusedSlot = 0
                        renderAll()
                    }
                }
                return true
            }
            KeyEvent.KEYCODE_DPAD_CENTER, KeyEvent.KEYCODE_ENTER -> {
                if (focusZone == ZONE_SIDEBAR) {
                    focusZone = ZONE_GRID
                    renderAll()
                } else {
                    val ch = filteredChannels.getOrNull(focusedRow) ?: return true
                    val startIdx = allChannels.indexOfFirst { it.id == ch.id }.coerceAtLeast(0)
                    val intent = Intent(this, PlayerActivity::class.java).apply {
                        putExtra(PlayerActivity.EXTRA_CHANNELS, ArrayList(allChannels))
                        putExtra(PlayerActivity.EXTRA_INDEX, startIdx)
                        putExtra(PlayerActivity.EXTRA_LOCALE, locale)
                    }
                    startActivity(intent)
                }
                return true
            }
        }
        return super.onKeyDown(keyCode, event)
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
        private const val ZONE_SIDEBAR = 0
        private const val ZONE_GRID = 1
        const val EXTRA_CHANNELS = "extra_channels"
        const val EXTRA_LOCALE = "extra_locale"
        const val EXTRA_REGION = "extra_region"
    }
}
