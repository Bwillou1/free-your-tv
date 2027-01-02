package io.github.bwillou1.freeyourtv

import android.annotation.SuppressLint
import android.app.Activity
import android.app.DownloadManager
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageInfo
import android.content.pm.PackageManager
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
import java.io.ByteArrayOutputStream
import java.io.File
import java.net.HttpURLConnection
import java.net.URI
import java.net.URL
import java.security.MessageDigest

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
    private var pendingApkUrl: String = ""
    private var downloadReceiverRegistered = false
    private var installerLaunched = false

    private companion object {
        const val APP_HOST = "appassets.androidplatform.net"
        const val APP_URL = "https://$APP_HOST/assets/www/index.html?platform=androidtv"
        const val UPDATE_FILE_NAME = "free-your-tv-update.apk"
        const val KEY_WEBVIEW_VERSION_CODE = "fytv_webview_version_code"
        const val STALE_APK_AGE_MS = 24L * 60L * 60L * 1000L
    }

    private val downloadReceiver = object : BroadcastReceiver() {
        override fun onReceive(context: Context?, intent: Intent?) {
            val id = intent?.getLongExtra(DownloadManager.EXTRA_DOWNLOAD_ID, -1L) ?: -1L
            if (id == -1L || id != activeDownloadId) return
            activeDownloadId = -1L
            verifyDownloadedApkAsync()
        }
    }

    private inner class AndroidUpdaterBridge {
        @JavascriptInterface
        fun setScreenKeepOn(enabled: Boolean) {
            if (!isTrustedBridgeOrigin(runCatching { webView.url }.getOrNull())) return
            runOnUiThread {
                if (enabled) {
                    window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
                } else {
                    window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
                }
            }
        }

        @JavascriptInterface
        fun installUpdate(apkUrl: String): Boolean {
            // Only the bundled app origin may drive native installs (F6).
            if (!isTrustedBridgeOrigin(runCatching { webView.url }.getOrNull())) return false
            val clean = apkUrl.trim()
            if (!isAllowedUpdateApkUrl(clean)) return false
            runOnUiThread {
                startApkDownload(clean)
            }
            return true
        }
    }

    /** Origins allowed to load inside the WebView and to use native bridges. */
    private fun isAllowedAppUri(uri: Uri): Boolean {
        if (!uri.scheme.equals("https", ignoreCase = true)) return false
        if (uri.userInfo != null) return false
        val host = uri.host.orEmpty()
        if (host.equals(APP_HOST, ignoreCase = true)) return true
        if (host.equals("bwillou1.github.io", ignoreCase = true)) {
            val path = uri.path.orEmpty()
            return path == "/free-your-tv" || path.startsWith("/free-your-tv/")
        }
        return false
    }

    private fun isTrustedBridgeOrigin(currentUrl: String?): Boolean {
        if (currentUrl.isNullOrBlank()) return false
        val uri = runCatching { Uri.parse(currentUrl) }.getOrNull() ?: return false
        return isAllowedAppUri(uri)
    }

    /**
     * Canonical release-APK validation (F6): normalize the URI and require
     * exactly the official GitHub release path shape by segments, with no
     * traversal segments, encoded separators, credentials, query, fragment,
     * or non-standard port.
     */
    private fun isAllowedUpdateApkUrl(rawUrl: String): Boolean {
        val trimmed = rawUrl.trim()
        if (trimmed.isEmpty() || trimmed.any { it.isWhitespace() } || trimmed.contains('\\')) return false
        val uri = runCatching { URI(trimmed) }.getOrNull() ?: return false
        if (!uri.scheme.equals("https", ignoreCase = true)) return false
        if (!uri.host.equals("github.com", ignoreCase = true)) return false
        if (uri.userInfo != null || uri.rawQuery != null || uri.rawFragment != null) return false
        if (uri.port != -1 && uri.port != 443) return false
        val rawPathLower = uri.rawPath?.lowercase() ?: return false
        if (
            rawPathLower.contains("%2e") || rawPathLower.contains("%2f") ||
            rawPathLower.contains("%5c") || rawPathLower.contains("..")
        ) {
            return false
        }
        val normalized = uri.normalize()
        val segments = normalized.path.orEmpty().split('/').filter { it.isNotEmpty() }
        if (segments.size != 6) return false
        if (segments.any { it == "." || it == ".." }) return false
        if (segments[0] != "Bwillou1" || segments[1] != "free-your-tv") return false
        if (segments[2] != "releases" || segments[3] != "download") return false
        val tag = segments[4]
        if (tag == "." || tag == ".." || !Regex("^[A-Za-z0-9][A-Za-z0-9._-]*$").matches(tag)) return false
        val file = segments[5]
        if (file.contains("..")) return false
        if (!file.startsWith("free-your-tv-android-tv-")) return false
        if (!file.lowercase().endsWith(".apk")) return false
        return true
    }

    private fun startApkDownload(apkUrl: String) {
        pendingApkUrl = apkUrl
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

    /**
     * Verify the downloaded APK before exposing the installer intent:
     * 1) SHA-256 of the file must match SHA256SUMS.txt from the same
     *    canonical GitHub release directory, and
     * 2) the APK signing-certificate fingerprints must exactly match the
     *    installed app's current signing certificates.
     * Runs off the UI thread; any failure deletes the file and fails closed.
     */
    private fun verifyDownloadedApkAsync() {
        val dir = getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS)
        val apkFile = if (dir == null) null else File(dir, UPDATE_FILE_NAME)
        val sourceUrl = pendingApkUrl
        pendingApkUrl = ""
        if (apkFile == null || sourceUrl.isBlank()) {
            Toast.makeText(this, "Update verification unavailable", Toast.LENGTH_LONG).show()
            return
        }
        Thread {
            val verified = runCatching { verifyDownloadedApk(apkFile, sourceUrl) }.getOrDefault(false)
            runOnUiThread {
                if (verified) {
                    launchDownloadedApk()
                } else {
                    apkFile.delete()
                    cleanupUpdateApk()
                    Toast.makeText(
                        this,
                        "Update verification failed — installer not opened",
                        Toast.LENGTH_LONG
                    ).show()
                }
            }
        }.start()
    }

    private fun verifyDownloadedApk(apkFile: File, sourceUrl: String): Boolean {
        if (!apkFile.isFile) return false
        val expectedName = URI(sourceUrl).path.orEmpty().substringAfterLast('/')
        if (expectedName.isBlank()) return false
        val expectedHash = fetchExpectedSha256(sourceUrl, expectedName) ?: return false
        val actualHash = sha256Hex(apkFile) ?: return false
        if (!actualHash.equals(expectedHash, ignoreCase = true)) return false

        val flags = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            PackageManager.GET_SIGNING_CERTIFICATES
        } else {
            @Suppress("DEPRECATION")
            PackageManager.GET_SIGNATURES
        }
        val candidateInfo = packageManager.getPackageArchiveInfo(apkFile.absolutePath, flags)
            ?: return false
        if (candidateInfo.packageName != packageName) return false
        val installedInfo = packageManager.getPackageInfo(packageName, flags)
        val candidateVersionCode = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            candidateInfo.longVersionCode
        } else {
            @Suppress("DEPRECATION")
            candidateInfo.versionCode.toLong()
        }
        val installedVersionCode = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            installedInfo.longVersionCode
        } else {
            @Suppress("DEPRECATION")
            installedInfo.versionCode.toLong()
        }
        if (candidateVersionCode < installedVersionCode) return false

        val candidateCerts = signingCertificateFingerprints(candidateInfo)
        val installedCerts = signingCertificateFingerprints(installedInfo)
        return candidateCerts.isNotEmpty() && candidateCerts == installedCerts
    }

    private fun fetchExpectedSha256(sourceUrl: String, expectedName: String): String? {
        val sumsUrl = sourceUrl.substringBeforeLast('/') + "/SHA256SUMS.txt"
        val connection = (URL(sumsUrl).openConnection() as? HttpURLConnection) ?: return null
        return try {
            connection.requestMethod = "GET"
            connection.connectTimeout = 10_000
            connection.readTimeout = 10_000
            connection.instanceFollowRedirects = true
            if (connection.responseCode != HttpURLConnection.HTTP_OK) return null
            val body = connection.inputStream.use { input ->
                val buffer = ByteArray(8192)
                val out = ByteArrayOutputStream()
                while (true) {
                    val read = input.read(buffer)
                    if (read < 0) break
                    out.write(buffer, 0, read)
                    if (out.size() > 1_000_000) return null
                }
                out.toString("UTF-8")
            }
            for (line in body.lineSequence()) {
                val parts = line.trim().split(Regex("\\s+")).filter { it.isNotEmpty() }
                if (parts.size >= 2) {
                    val hash = parts[0]
                    val name = parts[1].removePrefix("*")
                    if (name == expectedName && hash.length == 64 && hash.all { it in '0'..'9' || it in 'a'..'f' || it in 'A'..'F' }) {
                        return hash.lowercase()
                    }
                }
            }
            null
        } finally {
            connection.disconnect()
        }
    }

    private fun sha256Hex(file: File): String? {
        val digest = MessageDigest.getInstance("SHA-256")
        return try {
            file.inputStream().use { input ->
                val buffer = ByteArray(64 * 1024)
                while (true) {
                    val read = input.read(buffer)
                    if (read < 0) break
                    digest.update(buffer, 0, read)
                }
            }
            digest.digest().joinToString("") { "%02x".format(it) }
        } catch (_: Exception) {
            null
        }
    }

    private fun signingCertificateFingerprints(info: PackageInfo): Set<String> {
        val signatures = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            val signingInfo = info.signingInfo ?: return emptySet()
            val signers = signingInfo.apkContentsSigners
            if (!signers.isNullOrEmpty()) signers.toList() else signingInfo.signingCertificateHistory?.toList().orEmpty()
        } else {
            @Suppress("DEPRECATION")
            info.signatures?.toList().orEmpty()
        }
        val digest = MessageDigest.getInstance("SHA-256")
        return signatures.map { signature ->
            digest.digest(signature.toByteArray()).joinToString("") { "%02x".format(it) }
        }.toSet()
    }

    private fun updateApkFile(): File? {
        val dir = getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS) ?: return null
        return File(dir, UPDATE_FILE_NAME)
    }

    private fun cleanStaleUpdateApk() {
        val apk = updateApkFile() ?: return
        if (apk.exists() && System.currentTimeMillis() - apk.lastModified() > STALE_APK_AGE_MS) {
            runCatching { apk.delete() }
        }
    }

    private fun cleanupUpdateApk() {
        val apk = updateApkFile() ?: return
        if (apk.exists()) runCatching { apk.delete() }
    }

    private fun launchDownloadedApk() {
        val apkFile = updateApkFile()
        if (apkFile == null || !apkFile.exists()) {
            Toast.makeText(this, "Update download failed", Toast.LENGTH_SHORT).show()
            cleanupUpdateApk()
            return
        }
        val apkUri = FileProvider.getUriForFile(this, "$packageName.fileprovider", apkFile)
        val installIntent = Intent(Intent.ACTION_VIEW).apply {
            setDataAndType(apkUri, "application/vnd.android.package-archive")
            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        runCatching {
            installerLaunched = true
            startActivity(installIntent)
        }.onFailure {
            installerLaunched = false
            Toast.makeText(this, "Could not launch installer", Toast.LENGTH_SHORT).show()
            cleanupUpdateApk()
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        // D3/D4: keep screen on ONLY during active video playback (OLED burn-in).
        window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        cleanStaleUpdateApk()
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
                    // Only exact app origins load inside the WebView (F6);
                    // every other http(s) link opens in an external browser.
                    if (isAllowedAppUri(uri)) return false
                    if (
                        uri.scheme.equals("https", ignoreCase = true) ||
                        uri.scheme.equals("http", ignoreCase = true)
                    ) {
                        runCatching {
                            view?.context?.startActivity(
                                Intent(Intent.ACTION_VIEW, uri)
                                    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                            )
                        }
                    }
                    return true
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

        val savedVersionCode = savedInstanceState?.getInt(KEY_WEBVIEW_VERSION_CODE, -1) ?: -1
        val currentVersionCode = runCatching {
            @Suppress("DEPRECATION")
            packageManager.getPackageInfo(packageName, 0).versionCode
        }.getOrDefault(-1)
        if (savedInstanceState == null || savedVersionCode != currentVersionCode) {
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
        if (installerLaunched) {
            installerLaunched = false
            cleanupUpdateApk()
        }
        // Restore keep-screen-on only if the web app currently reports active video playback.
        webView.evaluateJavascript(
            "(document.body.dataset.playing === 'true' && document.visibilityState === 'visible')",
            { value -> runOnUiThread {
                if (value == "true") window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
                else window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
            } }
        )
    }

    override fun onPause() {
        window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        webView.onPause()
        webView.pauseTimers()
        super.onPause()
    }

    override fun onTrimMemory(level: Int) {
        super.onTrimMemory(level)
        // D4: purge WebView caches under real memory pressure (UI hidden or worse).
        if (level >= TRIM_MEMORY_UI_HIDDEN) {
            runCatching { webView.clearCache(true) }
        }
    }

    override fun onSaveInstanceState(outState: Bundle) {
        super.onSaveInstanceState(outState)
        @Suppress("DEPRECATION")
        outState.putInt(KEY_WEBVIEW_VERSION_CODE, runCatching {
            packageManager.getPackageInfo(packageName, 0).versionCode
        }.getOrDefault(-1))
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
                dispatchWebKey("ChannelUp", 33)
                true
            }
            KeyEvent.KEYCODE_CHANNEL_DOWN -> {
                dispatchWebKey("ChannelDown", 34)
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
        webView.stopLoading()
        webView.loadUrl("about:blank")
        webView.setWebViewClient(null)
        webView.setWebChromeClient(null)
        webView.removeJavascriptInterface("AndroidUpdater")
        (webView.parent as? ViewGroup)?.removeView(webView)
        webView.removeAllViews()
        webView.destroy()
        window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        cleanupUpdateApk()
        super.onDestroy()
    }
}
