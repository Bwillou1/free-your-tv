package io.github.bwillou1.freeyourtv

import android.app.Activity
import android.graphics.Color
import android.graphics.Typeface
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.view.Gravity
import android.view.KeyEvent
import android.view.View
import android.view.ViewGroup
import android.view.WindowManager
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.TextView
import androidx.media3.common.MediaItem
import androidx.media3.common.PlaybackException
import androidx.media3.common.Player
import androidx.media3.datasource.DefaultHttpDataSource
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.exoplayer.hls.HlsMediaSource
import androidx.media3.exoplayer.source.DefaultMediaSourceFactory
import androidx.media3.ui.PlayerView
import io.github.bwillou1.freeyourtv.data.ChannelItem
import io.github.bwillou1.freeyourtv.data.Strings

/**
 * Fullscreen native Media3 ExoPlayer HLS playback Activity.
 * Hardware-accelerated video decoding, native D-Pad zapping/seeking/pause, zero WebView.
 */
class PlayerActivity : Activity() {

    private var player: ExoPlayer? = null
    private lateinit var playerView: PlayerView
    private lateinit var osdBar: LinearLayout
    private lateinit var channelTitle: TextView
    private lateinit var statusView: TextView

    private var channels: List<ChannelItem> = emptyList()
    private var currentIndex = 0
    private var locale = "en"
    private val handler = Handler(Looper.getMainLooper())
    private val hideOsdRunnable = Runnable { osdBar.visibility = View.GONE }

    @Suppress("UNCHECKED_CAST", "DEPRECATION")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        hideSystemUi()

        channels = (intent.getSerializableExtra(EXTRA_CHANNELS) as? ArrayList<ChannelItem>) ?: emptyList()
        currentIndex = intent.getIntExtra(EXTRA_INDEX, 0).coerceIn(0, maxOf(0, channels.size - 1))
        locale = intent.getStringExtra(EXTRA_LOCALE) ?: "en"

        if (channels.isEmpty()) {
            finish()
            return
        }

        setContentView(buildUi())
        initPlayer()
        tuneTo(currentIndex)
    }

    private fun buildUi(): View {
        val d = resources.displayMetrics.density
        val root = FrameLayout(this).apply {
            setBackgroundColor(Color.BLACK)
        }

        playerView = PlayerView(this).apply {
            useController = false
            keepScreenOn = true
            layoutParams = FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
            )
        }
        root.addView(playerView)

        osdBar = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setBackgroundColor(Color.parseColor("#B309090B"))
            setPadding((36 * d).toInt(), (24 * d).toInt(), (36 * d).toInt(), (24 * d).toInt())
            layoutParams = FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.WRAP_CONTENT,
                Gravity.TOP
            )
        }
        channelTitle = TextView(this).apply {
            textSize = 26f
            setTextColor(Color.WHITE)
            typeface = Typeface.create("sans-serif-medium", Typeface.BOLD)
        }
        statusView = TextView(this).apply {
            textSize = 14f
            setTextColor(Color.parseColor("#A1A1AA"))
            setPadding(0, (4 * d).toInt(), 0, 0)
        }
        osdBar.addView(channelTitle)
        osdBar.addView(statusView)
        root.addView(osdBar)
        return root
    }

    private fun initPlayer() {
        val httpFactory = DefaultHttpDataSource.Factory()
            .setUserAgent("FreeYourTV/2.0 AndroidTV")
            .setAllowCrossProtocolRedirects(false)
            .setConnectTimeoutMs(8000)
            .setReadTimeoutMs(8000)

        val exo = ExoPlayer.Builder(this)
            .setMediaSourceFactory(DefaultMediaSourceFactory(httpFactory))
            .build()

        exo.addListener(object : Player.Listener {
            override fun onPlaybackStateChanged(state: Int) {
                if (state == Player.STATE_READY) {
                    statusView.text = "${Strings.t(locale, "live")}  •  OK: Pause  •  ↑↓: Zap  •  ←→: ±10s"
                    scheduleHideOsd()
                }
            }

            override fun onPlayerError(error: PlaybackException) {
                statusView.text = Strings.t(locale, "playbackError")
                revealOsd(autoHide = false)
            }
        })
        player = exo
        playerView.player = exo
    }

    private fun tuneTo(index: Int) {
        if (channels.isEmpty()) return
        currentIndex = ((index % channels.size) + channels.size) % channels.size
        val ch = channels[currentIndex]
        channelTitle.text = "${String.format("%02d", currentIndex + 1)}  ${ch.name}"
        statusView.text = Strings.t(locale, "loading")
        revealOsd(autoHide = true)

        val exo = player ?: return
        val httpFactory = DefaultHttpDataSource.Factory()
            .setUserAgent("FreeYourTV/2.0 AndroidTV")
            .setAllowCrossProtocolRedirects(false)
        val source = HlsMediaSource.Factory(httpFactory)
            .createMediaSource(MediaItem.fromUri(ch.streamUrl))
        exo.setMediaSource(source)
        exo.prepare()
        exo.playWhenReady = true
    }

    private fun revealOsd(autoHide: Boolean) {
        osdBar.visibility = View.VISIBLE
        handler.removeCallbacks(hideOsdRunnable)
        if (autoHide) scheduleHideOsd()
    }

    private fun scheduleHideOsd() {
        handler.removeCallbacks(hideOsdRunnable)
        handler.postDelayed(hideOsdRunnable, 3500L)
    }

    override fun onKeyDown(keyCode: Int, event: KeyEvent?): Boolean {
        val exo = player
        return when (keyCode) {
            KeyEvent.KEYCODE_BACK -> {
                finish()
                true
            }
            KeyEvent.KEYCODE_DPAD_UP, KeyEvent.KEYCODE_CHANNEL_UP -> {
                tuneTo(currentIndex - 1)
                true
            }
            KeyEvent.KEYCODE_DPAD_DOWN, KeyEvent.KEYCODE_CHANNEL_DOWN -> {
                tuneTo(currentIndex + 1)
                true
            }
            KeyEvent.KEYCODE_DPAD_LEFT, KeyEvent.KEYCODE_MEDIA_REWIND -> {
                exo?.seekTo(maxOf(0L, exo.currentPosition - 10_000L))
                revealOsd(true)
                true
            }
            KeyEvent.KEYCODE_DPAD_RIGHT, KeyEvent.KEYCODE_MEDIA_FAST_FORWARD -> {
                exo?.seekTo(exo.currentPosition + 10_000L)
                revealOsd(true)
                true
            }
            KeyEvent.KEYCODE_DPAD_CENTER, KeyEvent.KEYCODE_ENTER, KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE -> {
                if (exo != null) {
                    if (exo.isPlaying) exo.pause() else exo.play()
                    revealOsd(exo.isPlaying)
                }
                true
            }
            else -> super.onKeyDown(keyCode, event)
        }
    }

    override fun onPause() {
        player?.pause()
        super.onPause()
    }

    override fun onDestroy() {
        handler.removeCallbacks(hideOsdRunnable)
        player?.release()
        player = null
        super.onDestroy()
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
        const val EXTRA_INDEX = "extra_index"
        const val EXTRA_LOCALE = "extra_locale"
    }
}
