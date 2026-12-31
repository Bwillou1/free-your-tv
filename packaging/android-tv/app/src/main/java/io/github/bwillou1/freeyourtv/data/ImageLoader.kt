package io.github.bwillou1.freeyourtv.data

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.net.Uri
import android.os.Handler
import android.os.Looper
import android.util.LruCache
import android.widget.ImageView
import java.io.ByteArrayOutputStream
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.Executors

object ImageLoader {
    private const val MAX_BYTES = 2 * 1024 * 1024 // 2 MB cap per image to protect low-RAM TVs
    private const val MAX_REDIRECTS = 3

    private val maxCacheKb = ((Runtime.getRuntime().maxMemory() / 1024L) / 10L).toInt().coerceIn(4096, 20480)
    private val cache = object : LruCache<String, Bitmap>(maxCacheKb) {
        override fun sizeOf(key: String, value: Bitmap): Int = value.byteCount / 1024
    }
    private val executor = Executors.newFixedThreadPool(4)
    private val mainHandler = Handler(Looper.getMainLooper())

    fun load(
        target: ImageView,
        url: String?,
        maxDim: Int = 256,
        preserveAlpha: Boolean = false,
        onLoaded: (() -> Unit)? = null,
        onMissing: (() -> Unit)? = null
    ) {
        val cleanUrl = url?.trim()
        target.tag = cleanUrl
        if (cleanUrl.isNullOrBlank() || !isSafeImageUrl(cleanUrl)) {
            target.setImageDrawable(null)
            onMissing?.invoke()
            return
        }
        val cacheKey = if (preserveAlpha) "$cleanUrl#a" else "$cleanUrl#o"
        val cached = cache.get(cacheKey)
        if (cached != null && !cached.isRecycled) {
            target.setImageBitmap(cached)
            onLoaded?.invoke()
            return
        }
        target.setImageDrawable(null)
        executor.execute {
            val bmp = fetchBitmap(cleanUrl, maxDim, preserveAlpha)
            if (bmp != null) {
                cache.put(cacheKey, bmp)
                mainHandler.post {
                    if (target.tag == cleanUrl) {
                        target.setImageBitmap(bmp)
                        onLoaded?.invoke()
                    }
                }
            } else {
                mainHandler.post {
                    if (target.tag == cleanUrl) onMissing?.invoke()
                }
            }
        }
    }

    private fun isSafeImageUrl(raw: String): Boolean {
        val uri = runCatching { Uri.parse(raw) }.getOrNull() ?: return false
        if (!uri.scheme.equals("https", ignoreCase = true)) return false
        val host = uri.host ?: return false
        if (StreamGuard.isPrivateHost(host)) return false
        val path = uri.path.orEmpty().lowercase()
        if (path.endsWith(".svg")) return false // BitmapFactory cannot decode SVG
        return true
    }

    private fun fetchBitmap(initialUrl: String, maxDim: Int, preserveAlpha: Boolean): Bitmap? {
        var currentUrl = initialUrl
        for (hop in 0..MAX_REDIRECTS) {
            if (!isSafeImageUrl(currentUrl)) return null
            var conn: HttpURLConnection? = null
            try {
                conn = (URL(currentUrl).openConnection() as HttpURLConnection).apply {
                    connectTimeout = 5000
                    readTimeout = 5000
                    instanceFollowRedirects = false
                    setRequestProperty("User-Agent", "FreeYourTV/2.0 AndroidTV")
                }
                val code = conn.responseCode
                if (code in 300..399) {
                    val loc = conn.getHeaderField("Location")?.trim() ?: return null
                    currentUrl = runCatching { URL(URL(currentUrl), loc).toString() }.getOrNull() ?: return null
                    continue
                }
                if (code !in 200..299) return null
                val contentLength = conn.contentLength
                if (contentLength > MAX_BYTES) return null

                val bytes = conn.inputStream.use { input ->
                    val out = ByteArrayOutputStream()
                    val buf = ByteArray(8192)
                    var total = 0
                    while (true) {
                        val n = input.read(buf)
                        if (n <= 0) break
                        total += n
                        if (total > MAX_BYTES) return null
                        out.write(buf, 0, n)
                    }
                    out.toByteArray()
                }
                val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
                BitmapFactory.decodeByteArray(bytes, 0, bytes.size, bounds)
                if (bounds.outWidth <= 0 || bounds.outHeight <= 0) return null
                var sample = 1
                while (bounds.outWidth / sample > maxDim || bounds.outHeight / sample > maxDim) {
                    sample *= 2
                }
                val opts = BitmapFactory.Options().apply {
                    inSampleSize = sample
                    inPreferredConfig = if (preserveAlpha) Bitmap.Config.ARGB_8888 else Bitmap.Config.RGB_565
                }
                return BitmapFactory.decodeByteArray(bytes, 0, bytes.size, opts)
            } catch (_: Throwable) {
                return null
            } finally {
                conn?.disconnect()
            }
        }
        return null
    }
}
