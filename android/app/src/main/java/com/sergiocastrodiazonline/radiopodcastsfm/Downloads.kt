package com.sergiocastrodiazonline.radiopodcastsfm

import android.app.DownloadManager
import android.content.Context
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.webkit.URLUtil

/** Descargas http(s) directas con el gestor de Android (siguen aunque se cierre la app). */
object Downloads {
    fun enqueue(c: Context, url: String, name: String?, mime: String?, userAgent: String?) {
        try {
            val file = (name ?: "").ifBlank { URLUtil.guessFileName(url, null, mime) }.ifBlank { "descarga" }
            val req = DownloadManager.Request(Uri.parse(url))
                .setTitle(file)
                .setDescription("RADIOPODCASTSFM")
                .setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED)
                .setAllowedOverMetered(true)
                .setAllowedOverRoaming(true)
            if (!mime.isNullOrBlank()) req.setMimeType(mime)
            if (!userAgent.isNullOrBlank()) req.addRequestHeader("User-Agent", userAgent)
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                req.setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, file)
            } else {
                req.setDestinationInExternalFilesDir(c, Environment.DIRECTORY_DOWNLOADS, file)
            }
            (c.getSystemService(Context.DOWNLOAD_SERVICE) as DownloadManager).enqueue(req)
        } catch (e: Exception) { }
    }
}
