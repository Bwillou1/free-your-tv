package io.github.bwillou1.freeyourtv

import android.annotation.SuppressLint
import android.app.Activity
import android.app.DownloadManager
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.graphics.Bitmap
import android.graphics.Color
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Environment
import android.provider.Settings
import android.view.KeyEvent
import android.view.View
import android.view.ViewGroup
import android.view.WindowManager
import android.webkit.JavascriptInterface
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Toast
import androidx.core.content.FileProvider
import androidx.webkit.WebViewAssetLoader
import java.io.File

/**
 * Self-contained full-screen native WebView shell for Android TV, Google TV, and Fire TV.
 * Serves the bundled web app via WebViewAssetLoader on a real HTTPS origin
 * (appassets.androidplatform.net) for instant boot, zero file:// CORS issues,
 * full Web Worker / HLS / IndexedDB support, native TV remote key mapping,
 * and optional 1-click self-update strictly from official GitHub Releases.
 */
class MainActivity : Activity() {

    private lateinit var webView: WebView
    private lateinit var assetLoader: WebViewAssetLoader
    private var activeDownloadId: Long = -1L
    private var downloadReceiverRegistered = false

    private companion object {
        const val APP_HOST = "appassets.androidplatform.net"
        const val APP_URL = "https://$APP_HOST/assets/www/index.html?platform=androidtv"
        const val OFFICIAL_RELEASE_PREFIX = "https://github.com/Bwillou1/free-your-tv/releases/"
        const val UPDATE_FILE_NAME = "free-your-tv-update.apk"
    }

    private val downloadReceiver = object : BroadcastReceiver() {
        override fun onReceive(context: Context?, intent: Intent?) {
            val id = intent?.getLongExtra(DownloadManager.EXTRA_DOWNLOAD_ID, -1L) ?: -1L
            if (id == -1L || id != activeDownloadId) return
            activeDownloadId = -1L
            launchDownloadedApk()
        }
    }

    private inner class AndroidUpdaterBridge {
        @JavascriptInterface
        fun installUpdate(apkUrl: String): Boolean {
            val clean = apkUrl.trim()
            if (!isAllowedUpdateApkUrl(clean)) return false
            runOnUiThread {
                startApkDownload(clean)
            }
            return true
        }
    }

    private fun isAllowedUpdateApkUrl(rawUrl: String): Boolean {
        val uri = runCatching { Uri.parse(rawUrl) }.getOrNull() ?: return false
        return uri.scheme == "https" &&
            uri.host.equals("github.com", ignoreCase = true) &&
            rawUrl.startsWith(OFFICIAL_RELEASE_PREFIX) &&
            rawUrl.endsWith(".apk", ignoreCase = true)
    }

    private fun startApkDownload(apkUrl: String) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && !packageManager.canRequestPackageInstalls()) {
            Toast.makeText(this, "Allow unknown apps for FreeYourTV to install updates", Toast.LENGTH_LONG).show()
            val intent = Intent(
                Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                Uri.parse("package:$packageName")
            ).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            runCatching { startActivity(intent) }
            return
        }

        val dir = getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS) ?: return
        val destFile = File(dir, UPDATE_FILE_NAME)
        if (destFile.exists()) destFile.delete()

        val request = DownloadManager.Request(Uri.parse(apkUrl))
            .setTitle("FreeYourTV Update")
            .setDescription("Downloading latest release...")
            .setMimeType("application/vnd.android.package-archive")
            .setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED)
            .setDestinationInExternalFilesDir(this, Environment.DIRECTORY_DOWNLOADS, UPDATE_FILE_NAME)

        val dm = getSystemService(Context.DOWNLOAD_SERVICE) as? DownloadManager ?: return
        activeDownloadId = dm.enqueue(request)
        Toast.makeText(this, "Downloading FreeYourTV update...", Toast.LENGTH_SHORT).show()
    }

    private fun launchDownloadedApk() {
        val dir = getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS) ?: return
        val apkFile = File(dir, UPDATE_FILE_NAME)
        if (!apkFile.exists()) {
            Toast.makeText(this, "Update download failed", Toast.LENGTH_SHORT).show()
            return
        }
        val apkUri = FileProvider.getUriForFile(this, "$packageName.fileprovider", apkFile)
        val installIntent = Intent(Intent.ACTION_VIEW).apply {
            setDataAndType(apkUri, "application/vnd.android.package-archive")
            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        runCatching { startActivity(installIntent) }
            .onFailure {
                Toast.makeText(this, "Could not launch installer", Toast.LENGTH_SHORT).show()
            }
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        hideSystemUi()

        val filter = IntentFilter(DownloadManager.ACTION_DOWNLOAD_COMPLETE)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            registerReceiver(downloadReceiver, filter, Context.RECEIVER_NOT_EXPORTED)
        } else {
            @Suppress("DEPRECATION")
            registerReceiver(downloadReceiver, filter)
        }
        downloadReceiverRegistered = true

        assetLoader = WebViewAssetLoader.Builder()
            .addPathHandler("/assets/", WebViewAssetLoader.AssetsPathHandler(this))
            .build()

        webView = WebView(this).apply {
            setBackgroundColor(Color.parseColor("#09090B"))
            isFocusable = true
            isFocusableInTouchMode = true
            addJavascriptInterface(AndroidUpdaterBridge(), "AndroidUpdater")
            webChromeClient = object : WebChromeClient() {
                override fun getDefaultVideoPoster(): Bitmap {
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
            }.getOrNull() ?: "1.0.4"
            settings.apply {
                javaScriptEnabled = true
                domStorageEnabled = true
                mediaPlaybackRequiresUserGesture = false
                cacheMode = WebSettings.LOAD_DEFAULT
                mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
                allowFileAccess = false
                allowContentAccess = false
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
        if (downloadReceiverRegistered) {
            runCatching { unregisterReceiver(downloadReceiver) }
            downloadReceiverRegistered = false
        }
        (webView.parent as? ViewGroup)?.removeView(webView)
        webView.stopLoading()
        webView.removeAllViews()
        webView.destroy()
        super.onDestroy()
    }
}
