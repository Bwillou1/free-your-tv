package io.github.bwillou1.freeyourtv.data

import android.app.DownloadManager
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.provider.Settings
import android.widget.Toast
import androidx.core.content.FileProvider
import java.io.File

object Updater {
    private const val OFFICIAL_PREFIX = "https://github.com/Bwillou1/free-your-tv/releases/"
    private const val UPDATE_FILE_NAME = "free-your-tv-update.apk"

    private var activeDownloadId: Long = -1L
    private var receiver: BroadcastReceiver? = null

    fun isAllowedApkUrl(rawUrl: String?): Boolean {
        if (rawUrl.isNullOrBlank()) return false
        val trimmed = rawUrl.trim()
        val uri = runCatching { Uri.parse(trimmed) }.getOrNull() ?: return false
        return uri.scheme.equals("https", ignoreCase = true) &&
            uri.host.equals("github.com", ignoreCase = true) &&
            trimmed.startsWith(OFFICIAL_PREFIX) &&
            trimmed.endsWith(".apk", ignoreCase = true)
    }

    fun isNewer(latest: String, current: String): Boolean {
        val lp = latest.removePrefix("v").split("-")[0].split(".").map { it.toIntOrNull() ?: 0 }
        val cp = current.removePrefix("v").split("-")[0].split(".").map { it.toIntOrNull() ?: 0 }
        val len = maxOf(lp.size, cp.size)
        for (i in 0 until len) {
            val l = lp.getOrElse(i) { 0 }
            val c = cp.getOrElse(i) { 0 }
            if (l != c) return l > c
        }
        return false
    }

    fun startUpdate(context: Context, apkUrl: String, locale: String = "en") {
        if (!isAllowedApkUrl(apkUrl)) return
        if (activeDownloadId != -1L) {
            Toast.makeText(context, Strings.t(locale, "alreadyDownloading"), Toast.LENGTH_SHORT).show()
            return
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && !context.packageManager.canRequestPackageInstalls()) {
            Toast.makeText(context, Strings.t(locale, "unknownAppsHint"), Toast.LENGTH_LONG).show()
            val intent = Intent(
                Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                Uri.parse("package:${context.packageName}")
            ).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            runCatching { context.startActivity(intent) }
            return
        }

        val appCtx = context.applicationContext
        val dir = appCtx.getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS) ?: return
        val destFile = File(dir, UPDATE_FILE_NAME)
        if (destFile.exists()) destFile.delete()

        unregister(appCtx)
        val br = object : BroadcastReceiver() {
            override fun onReceive(c: Context?, intent: Intent?) {
                val id = intent?.getLongExtra(DownloadManager.EXTRA_DOWNLOAD_ID, -1L) ?: -1L
                if (id == -1L || id != activeDownloadId) return
                activeDownloadId = -1L
                unregister(appCtx)
                launchApk(appCtx, destFile, locale)
            }
        }
        receiver = br
        val filter = IntentFilter(DownloadManager.ACTION_DOWNLOAD_COMPLETE)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            appCtx.registerReceiver(br, filter, Context.RECEIVER_NOT_EXPORTED)
        } else {
            @Suppress("DEPRECATION")
            appCtx.registerReceiver(br, filter)
        }

        val req = DownloadManager.Request(Uri.parse(apkUrl.trim()))
            .setTitle("FreeYourTV Update")
            .setDescription(Strings.t(locale, "downloading"))
            .setMimeType("application/vnd.android.package-archive")
            .setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED)
            .setDestinationInExternalFilesDir(appCtx, Environment.DIRECTORY_DOWNLOADS, UPDATE_FILE_NAME)

        val dm = appCtx.getSystemService(Context.DOWNLOAD_SERVICE) as? DownloadManager ?: run {
            unregister(appCtx)
            return
        }
        activeDownloadId = dm.enqueue(req)
        Toast.makeText(context, Strings.t(locale, "downloading"), Toast.LENGTH_SHORT).show()
    }

    private fun launchApk(context: Context, apkFile: File, locale: String) {
        if (!apkFile.exists()) return
        val uri = FileProvider.getUriForFile(context, "${context.packageName}.fileprovider", apkFile)
        val intent = Intent(Intent.ACTION_VIEW).apply {
            setDataAndType(uri, "application/vnd.android.package-archive")
            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        val launched = runCatching { context.startActivity(intent) }.isSuccess
        if (!launched) {
            Toast.makeText(context, Strings.t(locale, "installerMissing"), Toast.LENGTH_LONG).show()
        }
    }

    fun unregister(context: Context) {
        receiver?.let {
            runCatching { context.applicationContext.unregisterReceiver(it) }
            receiver = null
        }
    }
}
