package com.sergiocastrodiazonline.radiopodcastsfm

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Handler
import android.os.Looper
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL

/** Comprueba si hay un APK más nuevo publicado en GitHub Releases. */
object UpdateChecker {
    private const val API_URL = "https://api.github.com/repos/sergiocastrodiazonline/radiopodcastsfm/releases/latest"
    private val main = Handler(Looper.getMainLooper())
    @Volatile private var busy = false

    fun check(ctx: Context) {
        if (busy) return
        busy = true
        val app = ctx.applicationContext
        Thread {
            var version: String? = null
            var url: String? = null
            try {
                val conn = URL(API_URL).openConnection() as HttpURLConnection
                conn.connectTimeout = 8000
                conn.readTimeout = 8000
                conn.setRequestProperty("Accept", "application/vnd.github+json")
                conn.setRequestProperty("User-Agent", "RADIOPODCASTSFM-App")
                if (conn.responseCode == 200) {
                    val body = conn.inputStream.bufferedReader(Charsets.UTF_8).use { it.readText() }
                    val json = JSONObject(body)
                    val tag = json.optString("tag_name").trim()
                    val html = json.optString("html_url").trim()
                    var apk = if (html.startsWith("https://github.com/")) html else ""
                    val assets = json.optJSONArray("assets")
                    if (assets != null) {
                        for (i in 0 until assets.length()) {
                            val asset = assets.optJSONObject(i) ?: continue
                            val name = asset.optString("name")
                            val assetUrl = asset.optString("browser_download_url").trim()
                            if (name.endsWith(".apk", ignoreCase = true) && assetUrl.startsWith("https://github.com/")) {
                                apk = assetUrl
                                break
                            }
                        }
                    }
                    if (apk.isNotEmpty() && isNewer(app, tag)) {
                        version = displayVersion(tag)
                        url = apk
                    }
                }
                conn.disconnect()
            } catch (_: Exception) {}
            val v = version
            val u = url
            main.post {
                busy = false
                if (v != null && u != null) {
                    val act = MainActivity.instance
                    if (act != null && !act.isFinishing) act.updateAvailable(v, u)
                    else {
                        try {
                            val prefs = app.getSharedPreferences("app_updates", Context.MODE_PRIVATE)
                            if (prefs.getString("notified", "") != v) {
                                prefs.edit().putString("notified", v).apply()
                                UpdateNotifier.notify(app, v, u)
                            }
                        } catch (_: Exception) {}
                        MainActivity.postUpdateAvailable(v, u)
                    }
                }
            }
        }.apply { isDaemon = true; start() }
    }

    private fun currentVersionCode(act: Context): Long = try {
        val info = act.packageManager.getPackageInfo(act.packageName, 0)
        if (Build.VERSION.SDK_INT >= 28) info.longVersionCode
        else @Suppress("DEPRECATION") info.versionCode.toLong()
    } catch (_: Exception) { 0L }

    private fun currentVersionName(act: Context): String = try {
        act.packageManager.getPackageInfo(act.packageName, 0).versionName ?: ""
    } catch (_: Exception) { "" }

    private fun isNewer(act: Context, tag: String): Boolean {
        val clean = tag.trim().removePrefix("v").removePrefix("V")
        if (clean.matches(Regex("^\\d+(\\.\\d+)+$"))) {
            val remote = clean.split('.').map { it.toLongOrNull() ?: 0L }
            val local = currentVersionName(act).split('.').map { it.toLongOrNull() ?: 0L }
            val len = maxOf(remote.size, local.size)
            for (i in 0 until len) {
                val r = remote.getOrElse(i) { 0L }
                val l = local.getOrElse(i) { 0L }
                if (r != l) return r > l
            }
            return false
        }
        val trailing = Regex("(\\d+)$").find(tag)?.groupValues?.get(1)?.toLongOrNull() ?: return false
        return trailing > currentVersionCode(act)
    }

    private fun displayVersion(tag: String): String {
        val clean = tag.trim().removePrefix("v").removePrefix("V")
        if (clean.matches(Regex("^\\d+(\\.\\d+)+$"))) return clean
        val trailing = Regex("(\\d+)$").find(tag)?.groupValues?.get(1) ?: return clean.ifBlank { tag }
        return "1.0.$trailing"
    }
}

object UpdateNotifier {
    private const val CHANNEL_ID = "app_updates"
    private const val NOTIFICATION_ID = 7002

    fun notify(ctx: Context, version: String, url: String) {
        val app = ctx.applicationContext
        if (!url.startsWith("https://github.com/")) return
        if (Build.VERSION.SDK_INT >= 33 &&
            app.checkSelfPermission(android.Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) return
        val nm = app.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val ch = NotificationChannel(CHANNEL_ID, "Actualizaciones", NotificationManager.IMPORTANCE_DEFAULT).apply {
                description = "Avisos de nuevas versiones de la app"
            }
            nm.createNotificationChannel(ch)
        }
        val open = Intent(Intent.ACTION_VIEW, Uri.parse(url)).apply {
            addCategory(Intent.CATEGORY_BROWSABLE)
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        val pi = PendingIntent.getActivity(
            app, 2, open, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
        val builder = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O)
            Notification.Builder(app, CHANNEL_ID) else Notification.Builder(app)
        val n = builder
            .setSmallIcon(R.drawable.ic_stat_radio)
            .setContentTitle("Nueva versión disponible")
            .setContentText("Pulsa para descargar la versión $version")
            .setContentIntent(pi)
            .setAutoCancel(true)
            .setCategory(Notification.CATEGORY_RECOMMENDATION)
            .build()
        try { nm.notify(NOTIFICATION_ID, n) } catch (_: Exception) {}
    }
}
