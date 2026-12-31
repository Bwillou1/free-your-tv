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
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import io.github.bwillou1.freeyourtv.data.ChannelItem
import io.github.bwillou1.freeyourtv.data.EpgRepository
import io.github.bwillou1.freeyourtv.data.Strings
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

/**
 * Native 2-pane TV Guide: channels on the left, bounded Now/Next/Later schedule on the right.
 * Zero WebView, strict clipping/ellipsize so programme titles never overflow.
 */
class GuideActivity : Activity() {

    private var channels: List<ChannelItem> = emptyList()
    private var locale = "en"
    private var region = "US"

    private lateinit var detailTitle: TextView
    private lateinit var detailMeta: TextView
    private lateinit var scheduleBox: LinearLayout
    private lateinit var timeFmt: SimpleDateFormat

    @Suppress("UNCHECKED_CAST", "DEPRECATION")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        hideSystemUi()

        channels = (intent.getSerializableExtra(EXTRA_CHANNELS) as? ArrayList<ChannelItem>) ?: emptyList()
        locale = intent.getStringExtra(EXTRA_LOCALE) ?: "en"
        region = intent.getStringExtra(EXTRA_REGION) ?: "US"
        timeFmt = SimpleDateFormat(if (locale == "en") "h:mm a" else "HH:mm", Locale(locale))

        if (channels.isEmpty()) {
            finish()
            return
        }

        setContentView(buildUi())
    }

    override fun onResume() {
        super.onResume()
        hideSystemUi()
    }

    private fun buildUi(): View {
        val d = resources.displayMetrics.density
        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setBackgroundColor(Color.parseColor("#09090B"))
            setPadding((44 * d).toInt(), (32 * d).toInt(), (44 * d).toInt(), (32 * d).toInt())
        }

        val header = TextView(this).apply {
            text = "${Strings.t(locale, "guide")}  •  $region"
            textSize = 26f
            setTextColor(Color.WHITE)
            typeface = Typeface.create("sans-serif-medium", Typeface.BOLD)
            setPadding(0, 0, 0, (18 * d).toInt())
        }
        root.addView(header)

        val split = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            layoutParams = LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                0,
                1f
            )
        }

        // Left pane: scrollable channel list (fixed 40% width)
        val leftScroll = ScrollView(this).apply {
            layoutParams = LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.MATCH_PARENT, 0.42f).apply {
                rightMargin = (20 * d).toInt()
            }
            isVerticalScrollBarEnabled = false
        }
        val listContainer = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
        }

        var firstRow: View? = null
        channels.forEachIndexed { idx, ch ->
            val row = TextView(this).apply {
                text = "${String.format("%02d", idx + 1)}  ${ch.name}"
                textSize = 16f
                setTextColor(Color.parseColor("#F4F4F5"))
                maxLines = 1
                ellipsize = TextUtils.TruncateAt.END
                gravity = Gravity.CENTER_VERTICAL
                setPadding((16 * d).toInt(), (12 * d).toInt(), (16 * d).toInt(), (12 * d).toInt())
                layoutParams = LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT,
                    ViewGroup.LayoutParams.WRAP_CONTENT
                ).apply {
                    bottomMargin = (6 * d).toInt()
                }
                isFocusable = true
                isFocusableInTouchMode = true
                background = rowBg(false, d)
                setOnFocusChangeListener { v, hasFocus ->
                    v.background = rowBg(hasFocus, d)
                    setTextColor(if (hasFocus) Color.parseColor("#09090B") else Color.parseColor("#F4F4F5"))
                    if (hasFocus) showChannelSchedule(ch)
                }
                setOnClickListener { openPlayer(idx) }
            }
            if (firstRow == null) firstRow = row
            listContainer.addView(row)
        }
        leftScroll.addView(listContainer)

        // Right pane: bounded schedule card (fixed 58% width, clips content cleanly)
        val rightCard = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding((26 * d).toInt(), (24 * d).toInt(), (26 * d).toInt(), (24 * d).toInt())
            background = GradientDrawable().apply {
                shape = GradientDrawable.RECTANGLE
                cornerRadius = 16 * d
                setColor(Color.parseColor("#18181B"))
                setStroke((1 * d).toInt(), Color.parseColor("#27272A"))
            }
            layoutParams = LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.MATCH_PARENT, 0.58f)
        }

        detailTitle = TextView(this).apply {
            textSize = 24f
            setTextColor(Color.WHITE)
            typeface = Typeface.create("sans-serif-medium", Typeface.BOLD)
            maxLines = 1
            ellipsize = TextUtils.TruncateAt.END
        }
        detailMeta = TextView(this).apply {
            textSize = 13f
            setTextColor(Color.parseColor("#A1A1AA"))
            setPadding(0, (4 * d).toInt(), 0, (16 * d).toInt())
            maxLines = 1
            ellipsize = TextUtils.TruncateAt.END
        }

        val rightScroll = ScrollView(this).apply {
            layoutParams = LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                0,
                1f
            )
            isVerticalScrollBarEnabled = false
        }
        scheduleBox = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
        }
        rightScroll.addView(scheduleBox)

        val hint = TextView(this).apply {
            text = "OK: ${Strings.t(locale, "watchNow")}  •  Back: ${Strings.t(locale, "close")}"
            textSize = 13f
            setTextColor(Color.parseColor("#71717A"))
            setPadding(0, (12 * d).toInt(), 0, 0)
        }

        rightCard.addView(detailTitle)
        rightCard.addView(detailMeta)
        rightCard.addView(rightScroll)
        rightCard.addView(hint)

        split.addView(leftScroll)
        split.addView(rightCard)
        root.addView(split)

        showChannelSchedule(channels[0])
        firstRow?.post { firstRow?.requestFocus() }
        return root
    }

    private fun showChannelSchedule(ch: ChannelItem) {
        val d = resources.displayMetrics.density
        detailTitle.text = ch.name
        detailMeta.text = "${ch.country}  •  ${ch.category.replaceFirstChar { it.uppercase() }}"
        scheduleBox.removeAllViews()

        val list = EpgRepository.getSchedule(region, ch, limit = 8)
        if (list.isEmpty()) {
            scheduleBox.addView(TextView(this).apply {
                text = Strings.t(locale, "noGuide")
                textSize = 16f
                setTextColor(Color.parseColor("#A1A1AA"))
            })
            return
        }

        val now = System.currentTimeMillis()
        list.forEachIndexed { idx, p ->
            val isLive = p.startMs <= now && p.stopMs > now
            val row = LinearLayout(this).apply {
                orientation = LinearLayout.VERTICAL
                setPadding((14 * d).toInt(), (10 * d).toInt(), (14 * d).toInt(), (10 * d).toInt())
                layoutParams = LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT,
                    ViewGroup.LayoutParams.WRAP_CONTENT
                ).apply {
                    bottomMargin = (8 * d).toInt()
                }
                background = GradientDrawable().apply {
                    shape = GradientDrawable.RECTANGLE
                    cornerRadius = 10 * d
                    setColor(if (isLive) Color.parseColor("#27272A") else Color.parseColor("#111114"))
                    if (isLive) setStroke((1 * d).toInt(), Color.parseColor("#52525B"))
                }
            }
            val tag = when {
                isLive -> Strings.t(locale, "nowPlaying")
                idx == 1 || (idx == 0 && !isLive) -> Strings.t(locale, "upNext")
                else -> ""
            }
            val timeRange = "${timeFmt.format(Date(p.startMs))} - ${timeFmt.format(Date(p.stopMs))}"
            row.addView(TextView(this).apply {
                text = if (tag.isNotEmpty()) "$tag  •  $timeRange" else timeRange
                textSize = 12f
                letterSpacing = 0.06f
                setTextColor(if (isLive) Color.parseColor("#F4F4F5") else Color.parseColor("#A1A1AA"))
                maxLines = 1
                ellipsize = TextUtils.TruncateAt.END
            })
            row.addView(TextView(this).apply {
                text = p.title
                textSize = 16f
                setTextColor(Color.WHITE)
                typeface = if (isLive) Typeface.create("sans-serif-medium", Typeface.BOLD) else Typeface.DEFAULT
                maxLines = 2
                ellipsize = TextUtils.TruncateAt.END
                setPadding(0, (2 * d).toInt(), 0, 0)
            })
            scheduleBox.addView(row)
        }
    }

    private fun openPlayer(index: Int) {
        val intent = Intent(this, PlayerActivity::class.java).apply {
            putExtra(PlayerActivity.EXTRA_CHANNELS, ArrayList(channels))
            putExtra(PlayerActivity.EXTRA_INDEX, index)
            putExtra(PlayerActivity.EXTRA_LOCALE, locale)
        }
        startActivity(intent)
    }

    override fun onKeyDown(keyCode: Int, event: KeyEvent?): Boolean {
        if (keyCode == KeyEvent.KEYCODE_BACK) {
            finish()
            return true
        }
        return super.onKeyDown(keyCode, event)
    }

    private fun rowBg(focused: Boolean, d: Float): GradientDrawable {
        return GradientDrawable().apply {
            shape = GradientDrawable.RECTANGLE
            cornerRadius = 10 * d
            setColor(if (focused) Color.parseColor("#F4F4F5") else Color.parseColor("#18181B"))
            setStroke((1 * d).toInt(), if (focused) Color.WHITE else Color.parseColor("#27272A"))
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
        const val EXTRA_CHANNELS = "extra_channels"
        const val EXTRA_LOCALE = "extra_locale"
        const val EXTRA_REGION = "extra_region"
    }
}
