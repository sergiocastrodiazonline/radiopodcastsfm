package com.sergiocastrodiazonline.radiopodcastsfm

import android.content.ClipData
import android.content.ClipboardManager
import android.content.ContentValues
import android.content.Context
import android.content.Intent
import android.media.MediaScannerConnection
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.os.Handler
import android.os.Looper
import android.provider.MediaStore
import android.util.Base64
import android.webkit.JavascriptInterface
import java.io.File
import java.io.FileOutputStream
import java.io.OutputStream
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.atomic.AtomicInteger

/**
 * Lo que la web puede pedir a Android (window.AndroidRadio).
 * Guarda solo el contexto de aplicación (no la pantalla) para que la web siga
 * pudiendo grabar, guardar, descargar o compartir aunque la Activity se cierre.
 */
class RadioBridge(context: Context) {
    private val app: Context = context.applicationContext
    private val main = Handler(Looper.getMainLooper())
    private val nextId = AtomicInteger(1)
    private val saves = ConcurrentHashMap<Int, SaveTask>()

    private class SaveTask(val name: String, val mime: String, val out: OutputStream, val target: Any)

    // ---- Guardar archivos (copias de seguridad, .m3u, grabaciones, episodios) ----
    // La web manda el archivo por trozos en base64 para no cargar archivos grandes de golpe.

    @JavascriptInterface
    fun saveStart(name: String, mime: String): Int {
        val clean = cleanName(name)
        val type = mime.ifBlank { "application/octet-stream" }
        return try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                val values = ContentValues().apply {
                    put(MediaStore.Downloads.DISPLAY_NAME, clean)
                    put(MediaStore.Downloads.MIME_TYPE, type)
                    put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS)
                    put(MediaStore.Downloads.IS_PENDING, 1)
                }
                val uri = app.contentResolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values) ?: return -1
                val out = try { app.contentResolver.openOutputStream(uri) } catch (e: Exception) { null }
                if (out == null) {
                    try { app.contentResolver.delete(uri, null, null) } catch (e: Exception) { }
                    return -1
                }
                val id = nextId.getAndIncrement()
                saves[id] = SaveTask(clean, type, out, uri)
                activeSaves.incrementAndGet()
                id
            } else {
                val dir = app.getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS) ?: return -1
                dir.mkdirs()
                val file = File(dir, clean)
                val id = nextId.getAndIncrement()
                saves[id] = SaveTask(clean, type, FileOutputStream(file), file)
                activeSaves.incrementAndGet()
                id
            }
        } catch (e: Exception) { -1 }
    }

    @JavascriptInterface
    fun saveChunk(id: Int, base64: String): Boolean {
        val task = saves[id] ?: return false
        return try {
            task.out.write(Base64.decode(base64, Base64.DEFAULT))
            true
        } catch (e: Exception) {
            drop(id, task, false)
            false
        }
    }

    @JavascriptInterface
    fun saveEnd(id: Int): Boolean {
        val task = saves.remove(id) ?: return false
        activeSaves.decrementAndGet()
        return try {
            task.out.flush()
            task.out.close()
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                val values = ContentValues().apply { put(MediaStore.Downloads.IS_PENDING, 0) }
                app.contentResolver.update(task.target as Uri, values, null, null)
            } else {
                val file = task.target as File
                MediaScannerConnection.scanFile(app, arrayOf(file.absolutePath), arrayOf(task.mime), null)
            }
            true
        } catch (e: Exception) {
            removeSaved(task)
            false
        }
    }

    @JavascriptInterface
    fun saveCancel(id: Int) {
        val task = saves.remove(id) ?: return
        activeSaves.decrementAndGet()
        drop(id, task, false)
    }

    private fun drop(id: Int, task: SaveTask, keep: Boolean) {
        if (saves.remove(id) != null) activeSaves.decrementAndGet()
        try { task.out.close() } catch (e: Exception) { }
        if (!keep) removeSaved(task)
    }

    private fun removeSaved(task: SaveTask) {
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                app.contentResolver.delete(task.target as Uri, null, null)
            } else {
                (task.target as File).delete()
            }
        } catch (e: Exception) { }
    }

    private fun cleanName(name: String): String =
        name.replace(Regex("[\\\\/:*?\"<>|\\u0000-\\u001f]+"), " ")
            .replace(Regex("\\s+"), " ").trim().take(180).ifBlank { "archivo" }

    // ---- Compartir y portapapeles ----

    @JavascriptInterface
    fun share(title: String?, text: String?, url: String?) {
        val body = listOf(text ?: "", url ?: "").filter { it.isNotBlank() }.joinToString(" ").trim()
        val send = Intent(Intent.ACTION_SEND).setType("text/plain")
            .putExtra(Intent.EXTRA_SUBJECT, title ?: "")
            .putExtra(Intent.EXTRA_TEXT, body)
        main.post {
            try {
                val chooser = Intent.createChooser(send, title)
                val act = MainActivity.instance
                if (act != null && !act.isFinishing) act.startActivity(chooser)
                else {
                    chooser.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                    app.startActivity(chooser)
                }
            } catch (e: Exception) { }
        }
    }

    @JavascriptInterface
    fun copy(text: String?): Boolean {
        val value = text ?: return false
        main.post {
            try {
                val cm = app.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
                cm.setPrimaryClip(ClipData.newPlainText("RADIOPODCASTSFM", value))
            } catch (e: Exception) { }
        }
        return true
    }

    @JavascriptInterface
    fun downloadUrl(url: String?, name: String?, mime: String?) {
        val u = url ?: return
        if (u.startsWith("http://") || u.startsWith("https://")) {
            Downloads.enqueue(app, u, name, mime, "")
        }
    }

    @JavascriptInterface
    fun openExternal(url: String?) { main.post { MainActivity.openExternalGlobal(app, url ?: "") } }

    @JavascriptInterface
    fun updateMedia(title: String?, artist: String?, station: String?, artUrl: String?, playing: Boolean) {
        main.post {
            val act = MainActivity.instance
            if (act != null && !act.isFinishing) act.updateMedia(title, artist, station, artUrl, playing)
            else {
                // Sin pantalla delante: el servicio y la notificación siguen mandando en la radio.
                MediaPlaybackService.updateMedia(app, title, artist, station, artUrl, playing)
            }
        }
    }

    @JavascriptInterface
    fun setStations(json: String?) {
        // El parseo y la escritura se hacen fuera del hilo principal para no bloquear Android Auto.
        StationStore.update(app, json)
    }

    @JavascriptInterface
    fun scheduleSleep(untilMs: Long, kind: String?) {
        if (untilMs <= 0L) return
        main.post { SleepAlarm.schedule(app, untilMs, kind) }
    }

    @JavascriptInterface
    fun cancelSleep(kind: String?) {
        main.post { SleepAlarm.cancel(app, kind) }
    }

    @JavascriptInterface
    fun checkUpdate() {
        main.post { UpdateChecker.check(app) }
    }

    @JavascriptInterface
    fun appVersion(): String = try {
        app.packageManager.getPackageInfo(app.packageName, 0).versionName ?: ""
    } catch (e: Exception) { "" }

    /** Proxy local con CORS para que la grabación por WebAudio no salga silenciosa en la APK. */
    @JavascriptInterface
    fun captureProxy(): String = try { CaptureProxy.baseUrl() } catch (e: Exception) { "" }

    companion object {
        private val activeSaves = AtomicInteger(0)

        /** Hay archivos guardándose por trozos (copias, grabaciones, episodios). */
        fun hasActiveWork(): Boolean = activeSaves.get() > 0
    }
}
