package com.sergiocastrodiazonline.radiopodcastsfm

import android.content.Context
import android.net.Uri
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.service.media.MediaBrowserService
import android.media.browse.MediaBrowser
import android.media.MediaDescription
import org.json.JSONArray

data class RadioStation(
    val id: String,
    val name: String,
    val country: String,
    val genre: String,
    val logo: String
)

object StationStore {
    private const val PREFS = "radio_stations"
    private const val KEY = "stations_json"
    private val main = Handler(Looper.getMainLooper())

    @Volatile var stations: List<RadioStation> = emptyList()
        private set

    private fun parse(raw: String?): List<RadioStation> {
        if (raw.isNullOrBlank()) return emptyList()
        return try {
            val arr = JSONArray(raw)
            val out = ArrayList<RadioStation>(arr.length().coerceAtMost(4000))
            for (i in 0 until arr.length()) {
                val o = arr.optJSONObject(i) ?: continue
                val id = o.optString("id").trim().take(160)
                val name = o.optString("n").trim().take(200)
                if (id.isBlank() || name.isBlank()) continue
                val logo = o.optString("logo").trim().take(1000).let {
                    if (it.startsWith("https://") || it.startsWith("http://")) it else ""
                }
                out.add(RadioStation(
                    id = id,
                    name = name,
                    country = o.optString("c").trim().take(120),
                    genre = o.optString("p").trim().take(120),
                    logo = logo
                ))
            }
            out
        } catch (_: Exception) { emptyList() }
    }

    fun load(ctx: Context) {
        if (stations.isNotEmpty()) return
        val raw = ctx.applicationContext.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString(KEY, null)
        val parsed = parse(raw)
        if (parsed.isNotEmpty()) stations = parsed
    }

    fun update(ctx: Context, json: String?) {
        val app = ctx.applicationContext
        val parsed = parse(json)
        stations = parsed
        try { app.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putString(KEY, json ?: "[]").apply() } catch (_: Exception) {}
        main.post { RadioBrowserService.refreshChildren() }
    }
}

/**
 * MediaBrowserService para Android Auto: expone todas las emisoras de la app
 * y usa la misma MediaSession que la notificación para reproducir/pausar.
 */
class RadioBrowserService : MediaBrowserService() {
    private var notifier: MediaNotifier? = null

    override fun onCreate() {
        super.onCreate()
        instance = this
        notifier = MediaNotifier.shared(this)
        StationStore.load(this)
        sessionToken = notifier?.sessionToken()
    }

    override fun onDestroy() {
        if (instance === this) instance = null
        super.onDestroy()
    }

    override fun onGetRoot(clientPackageName: String, clientUid: Int, rootHints: Bundle?): BrowserRoot {
        return BrowserRoot(ROOT_ID, null)
    }

    override fun onLoadChildren(parentId: String, result: MediaBrowserService.Result<List<MediaBrowser.MediaItem>>) {
        result.sendResult(itemsFor(parentId))
    }

    override fun onLoadChildren(
        parentId: String,
        result: MediaBrowserService.Result<List<MediaBrowser.MediaItem>>,
        options: Bundle
    ) {
        val all = itemsFor(parentId)
        val page = options.getInt("android.media.browse.extra.PAGE", -1)
        val size = options.getInt("android.media.browse.extra.PAGE_SIZE", -1)
        if (page >= 0 && size > 0) {
            val from = page * size
            if (from >= all.size) { result.sendResult(emptyList()); return }
            result.sendResult(all.subList(from, minOf(all.size, from + size)))
        } else {
            result.sendResult(all)
        }
    }

    private fun itemsFor(parentId: String): List<MediaBrowser.MediaItem> {
        if (parentId != ROOT_ID) return emptyList()
        val list = StationStore.stations
        if (list.isEmpty()) return emptyList()
        val out = ArrayList<MediaBrowser.MediaItem>(list.size)
        for (s in list) {
            val desc = MediaDescription.Builder()
                .setMediaId(s.id)
                .setTitle(s.name)
                .setSubtitle(listOf(s.genre, s.country).filter { it.isNotBlank() }.joinToString(" · "))
                .apply {
                    if (s.logo.startsWith("https://") || s.logo.startsWith("http://")) {
                        try { setIconUri(Uri.parse(s.logo)) } catch (_: Exception) {}
                    }
                }
                .build()
            out.add(MediaBrowser.MediaItem(desc, MediaBrowser.MediaItem.FLAG_PLAYABLE))
        }
        return out
    }

    private fun refresh() {
        try { notifyChildrenChanged(ROOT_ID) } catch (_: Exception) {}
    }

    companion object {
        const val ROOT_ID = "root"
        @Volatile private var instance: RadioBrowserService? = null

        fun refreshChildren() {
            instance?.refresh()
        }
    }
}
