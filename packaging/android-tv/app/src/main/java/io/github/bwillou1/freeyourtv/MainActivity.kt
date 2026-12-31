package io.github.bwillou1.freeyourtv

import android.annotation.SuppressLint
import android.app.Activity
import android.graphics.Bitmap
import android.graphics.Color
import android.os.Build
import android.os.Bundle
import android.view.KeyEvent
import android.view.View
import android.view.ViewGroup
import android.view.WindowManager
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.webkit.WebViewAssetLoader

/**
 * Self-contained full-screen native WebView shell for Android TV, Google TV, and Fire TV.
 * Serves the bundled web app via WebViewAssetLoader on a real HTTPS origin
 * (appassets.androidplatform.net) for instant boot, zero file:// CORS issues,
 * full Web Worker / HLS / IndexedDB support, and native TV remote key mapping.
 */
class MainActivity : Activity() {

    private lateinit var webView: WebView
    private lateinit var assetLoader: WebViewAssetLoader

    private companion object {
        const val APP_HOST = "appassets.androidplatform.net"
        const val APP_URL = "https://$APP_HOST/assets/www/index.html?platform=androidtv"
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        hideSystemUi()

        assetLoader = WebViewAssetLoader.Builder()
            .addPathHandler("/assets/", WebViewAssetLoader.AssetsPathHandler(this))
            .build()

        webView = WebView(this).apply {
            setBackgroundColor(Color.parseColor("#09090B"))
            isFocusable = true
            isFocusableInTouchMode = true
            webChromeClient = object : WebChromeClient() {
                override fun getDefaultVideoPoster(): Bitmap {
                    // Replace Android WebView's default grey play-icon poster with a dark 1x1 frame.
                    return Bitmap.createBitmap(1, 1, Bitmap.Config.ARGB_8888)
                }
            }
            webViewClient = object : WebViewClient() {
                override fun shouldInterceptRequest(
                    view: WebView,
                    request: WebResourceRequest
                ): WebResourceResponse? {
                    return assetLoader.shouldInterceptRequest(request.url)
                }

                override fun shouldOverrideUrlLoading(
                    view: WebView?,
                    request: WebResourceRequest?
                ): Boolean {
                    val uri = request?.url ?: return true
                    val host = uri.host.orEmpty().lowercase()
                    return !(uri.scheme == "https" && (host == APP_HOST || host == "bwillou1.github.io"))
                }
            }
            val appVersion = runCatching {
                packageManager.getPackageInfo(packageName, 0).versionName
            }.getOrNull() ?: "1.0.3"
            settings.apply {
                javaScriptEnabled = true
                domStorageEnabled = true
                mediaPlaybackRequiresUserGesture = false
                cacheMode = WebSettings.LOAD_DEFAULT
                mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
                allowFileAccess = false
                allowContentAccess = false
                saveFormData = false
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    safeBrowsingEnabled = true
                }
                userAgentString = "$userAgentString FreeYourTV/$appVersion AndroidTV"
            }
        }

        setContentView(webView)
        webView.requestFocus()

        if (savedInstanceState == null) {
            webView.loadUrl(APP_URL)
        } else {
            webView.restoreState(savedInstanceState)
        }
    }

    override fun onResume() {
        super.onResume()
        webView.onResume()
        webView.resumeTimers()
        hideSystemUi()
    }

    override fun onPause() {
        webView.onPause()
        webView.pauseTimers()
        super.onPause()
    }

    override fun onSaveInstanceState(outState: Bundle) {
        super.onSaveInstanceState(outState)
        webView.saveState(outState)
    }

    private fun dispatchWebKey(key: String, keyCode: Int) {
        val js = """
            (function() {
              var ev = new KeyboardEvent('keydown', {
                key: '$key',
                code: '$key',
                keyCode: $keyCode,
                bubbles: true,
                cancelable: true
              });
              document.dispatchEvent(ev);
            })();
        """.trimIndent()
        webView.evaluateJavascript(js, null)
    }

    override fun onKeyDown(keyCode: Int, event: KeyEvent?): Boolean {
        return when (keyCode) {
            KeyEvent.KEYCODE_BACK -> {
                dispatchWebKey("Escape", 27)
                true
            }
            KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE -> {
                dispatchWebKey("MediaPlayPause", 179)
                true
            }
            KeyEvent.KEYCODE_MEDIA_PLAY -> {
                dispatchWebKey("MediaPlay", 126)
                true
            }
            KeyEvent.KEYCODE_MEDIA_PAUSE -> {
                dispatchWebKey("MediaPause", 127)
                true
            }
            KeyEvent.KEYCODE_MEDIA_REWIND -> {
                dispatchWebKey("ArrowLeft", 37)
                true
            }
            KeyEvent.KEYCODE_MEDIA_FAST_FORWARD -> {
                dispatchWebKey("ArrowRight", 39)
                true
            }
            KeyEvent.KEYCODE_CHANNEL_UP -> {
                dispatchWebKey("ArrowUp", 38)
                true
            }
            KeyEvent.KEYCODE_CHANNEL_DOWN -> {
                dispatchWebKey("ArrowDown", 40)
                true
            }
            else -> super.onKeyDown(keyCode, event)
        }
    }

    override fun onWindowFocusChanged(hasFocus: Boolean) {
        super.onWindowFocusChanged(hasFocus)
        if (hasFocus) hideSystemUi()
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

    override fun onDestroy() {
        (webView.parent as? ViewGroup)?.removeView(webView)
        webView.stopLoading()
        webView.removeAllViews()
        webView.destroy()
        super.onDestroy()
    }
}
