package com.sergiocastrodiazonline.radiopodcastsfm

import android.content.Context
import android.net.Uri
import android.os.Handler
import android.os.Looper
import android.service.media.MediaBrowserService
import android.media.browse.MediaBrowser
import android.media.MediaDescription
import org.json.JSONArray
import org.json.JSONObject
import java.text.Collator
import java.text.Normalizer
import java.util.Locale
import java.util.concurrent.Executors

data class RadioStation(
    val id: String,
    val name: String,
    val country: String,
    val countryCode: String,
    val genre: String,
    val city: String,
    val logo: String
)

object StationStore {
    private const val PREFS = "radio_stations"
    private const val KEY = "stations_json"
    private const val MAX_STATIONS = 6000
    private const val MAX_RECENTS = 100

    private val main = Handler(Looper.getMainLooper())
    private val worker = Executors.newSingleThreadExecutor()
    private val lock = Any()

    private data class Parsed(
        val stations: List<RadioStation>,
        val favoriteIds: List<String>,
        val recentIds: List<String>
    )

    data class Snapshot(
        val stations: List<RadioStation>,
        val favorites: List<RadioStation>,
        val recents: List<RadioStation>,
        val byCountry: Map<String, List<RadioStation>>,
        val byGenre: Map<String, List<RadioStation>>,
        val byLetter: Map<String, List<RadioStation>>
    )

    @Volatile private var snapshot = Snapshot(emptyList(), emptyList(), emptyList(), emptyMap(), emptyMap(), emptyMap())
    @Volatile private var loaded = false

    val stations: List<RadioStation> get() = snapshot.stations
    val favorites: List<RadioStation> get() = snapshot.favorites
    val recents: List<RadioStation> get() = snapshot.recents
    val byCountry: Map<String, List<RadioStation>> get() = snapshot.byCountry
    val byGenre: Map<String, List<RadioStation>> get() = snapshot.byGenre
    val byLetter: Map<String, List<RadioStation>> get() = snapshot.byLetter

    private fun stationArray(o: JSONObject): JSONArray? =
        o.optJSONArray("stations") ?: o.optJSONArray("list") ?: o.optJSONArray("items")

    private fun idsFrom(root: JSONObject, name: String): List<String> {
        val arr = root.optJSONArray(name) ?: return emptyList()
        val out = ArrayList<String>(arr.length())
        for (i in 0 until arr.length()) {
            val id = arr.optString(i).trim()
            if (id.isNotBlank()) out.add(id)
        }
        return out
    }

    private fun parseArray(arr: JSONArray?): List<RadioStation> {
        if (arr == null) return emptyList()
        val out = ArrayList<RadioStation>(arr.length().coerceAtMost(MAX_STATIONS))
        val seen = HashSet<String>(arr.length().coerceAtMost(MAX_STATIONS))
        for (i in 0 until arr.length()) {
            if (out.size >= MAX_STATIONS) break
            val o = arr.optJSONObject(i) ?: continue
            val id = o.optString("id").trim().take(160)
            val name = (o.optString("n").ifBlank { o.optString("name") }).trim().take(200)
            if (id.isBlank() || name.isBlank() || !seen.add(id)) continue
            val logo = o.optString("logo").trim().take(1000).let {
                if (it.startsWith("https://") || it.startsWith("http://")) it else ""
            }
            out.add(RadioStation(
                id = id,
                name = name,
                country = (o.optString("cn").ifBlank { o.optString("country") }.ifBlank { o.optString("cc") }).trim().take(120),
                countryCode = o.optString("cc").trim().uppercase(Locale.ROOT).take(8),
                genre = (o.optString("p").ifBlank { o.optString("g") }).trim().take(120),
                city = (o.optString("c").ifBlank { o.optString("city") }).trim().take(120),
                logo = logo
            ))
        }
        return out
    }

    private fun parse(raw: String?): Parsed {
        if (raw.isNullOrBlank()) return Parsed(emptyList(), emptyList(), emptyList())
        return try {
            val trimmed = raw.trim()
            if (trimmed.startsWith("[")) {
                Parsed(parseArray(JSONArray(trimmed)), emptyList(), emptyList())
            } else {
                val root = JSONObject(trimmed)
                Parsed(
                    stations = parseArray(stationArray(root)),
                    favoriteIds = idsFrom(root, "favorites").distinct().take(MAX_STATIONS),
                    recentIds = idsFrom(root, "recents").distinct().take(MAX_RECENTS)
                )
            }
        } catch (_: Exception) {
            Parsed(emptyList(), emptyList(), emptyList())
        }
    }

    private fun firstLetter(name: String): String {
        val trimmed = name.trim()
        if (trimmed.isEmpty()) return "#"
        val normalized = Normalizer.normalize(trimmed, Normalizer.Form.NFD).replace("\\p{M}+".toRegex(), "")
        val first = normalized.firstOrNull() ?: return "#"
        return if (first.isLetter()) first.uppercaseChar().toString() else "#"
    }

    private fun buildSnapshot(parsed: Parsed): Snapshot {
        val byId = LinkedHashMap<String, RadioStation>(parsed.stations.size)
        for (station in parsed.stations) if (!byId.containsKey(station.id)) byId[station.id] = station
        val all = byId.values.toList()
        val collator = Collator.getInstance().apply { strength = Collator.PRIMARY }
        val sorted = all.sortedWith(Comparator { a, b -> collator.compare(a.name, b.name) })
        val favorites = parsed.favoriteIds.mapNotNull { byId[it] }.distinctBy { it.id }
        val recents = parsed.recentIds.mapNotNull { byId[it] }.distinctBy { it.id }.take(MAX_RECENTS)
        val countries = sorted.groupBy { it.country.ifBlank { "Sin país" } }
        val genres = sorted.groupBy { it.genre.ifBlank { "Sin género" } }
        val letters = sorted.groupBy { firstLetter(it.name) }
        return Snapshot(all, favorites, recents, countries, genres, letters)
    }

    /** Carga la caché una sola vez, sin bloquear el hilo principal de Android Auto. */
    fun load(ctx: Context) {
        synchronized(lock) {
            if (loaded) return
            loaded = true
        }
        val app = ctx.applicationContext
        worker.execute {
            val raw = try {
                app.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString(KEY, null)
            } catch (_: Exception) { null }
            snapshot = buildSnapshot(parse(raw))
            main.post { RadioBrowserService.refreshChildren() }
        }
    }

    /** Acepta el formato nuevo {stations, favorites, recents} y el antiguo array. */
    fun update(ctx: Context, json: String?) {
        val app = ctx.applicationContext
        worker.execute {
            snapshot = buildSnapshot(parse(json))
            try {
                app.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putString(KEY, json ?: "[]").apply()
            } catch (_: Exception) {}
            main.post { RadioBrowserService.refreshChildren() }
        }
    }
}

/**
 * MediaBrowserService para Android Auto.
 *
 * Android Auto no dibuja la web: muestra una barra de pestañas con los hijos
 * navegables de la raíz, listas por carpetas y los controles de reproducción
 * de la MediaSession. Por eso la raíz expone pestañas (Favoritas, Recientes,
 * Explorar y Todas) y nunca devuelve de golpe las miles de emisoras del catálogo.
 */
class RadioBrowserService : MediaBrowserService() {
    private var notifier: MediaNotifier? = null
    private val collator: Collator = Collator.getInstance().apply { strength = Collator.PRIMARY }
    private val localIcon: Uri by lazy {
        Uri.parse("android.resource://$packageName/${R.mipmap.ic_launcher}")
    }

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

    override fun onGetRoot(clientPackageName: String, clientUid: Int, rootHints: android.os.Bundle?): BrowserRoot {
        return BrowserRoot(ROOT_ID, null)
    }

    override fun onLoadChildren(parentId: String, result: MediaBrowserService.Result<List<MediaBrowser.MediaItem>>) {
        result.sendResult(itemsFor(parentId))
    }

    override fun onLoadChildren(
        parentId: String,
        result: MediaBrowserService.Result<List<MediaBrowser.MediaItem>>,
        options: android.os.Bundle
    ) {
        val all = itemsFor(parentId)
        val page = options.getInt(EXTRA_PAGE, -1)
        val size = options.getInt(EXTRA_PAGE_SIZE, -1)
        if (page >= 0 && size > 0) {
            val from = page * size
            if (from >= all.size) {
                result.sendResult(emptyList())
            } else {
                result.sendResult(all.subList(from, minOf(all.size, from + size)))
            }
        } else {
            result.sendResult(all)
        }
    }

    private fun folder(mediaId: String, title: String, subtitle: String = ""): MediaBrowser.MediaItem {
        val desc = MediaDescription.Builder()
            .setMediaId(mediaId)
            .setTitle(title)
            .apply {
                if (subtitle.isNotBlank()) setSubtitle(subtitle)
                try { setIconUri(localIcon) } catch (_: Exception) {}
            }
            .build()
        return MediaBrowser.MediaItem(desc, MediaBrowser.MediaItem.FLAG_BROWSABLE)
    }

    private fun station(s: RadioStation, withArtwork: Boolean): MediaBrowser.MediaItem {
        val subtitle = listOf(s.genre, s.city.ifBlank { s.country }).filter { it.isNotBlank() }.joinToString(" · ")
        val desc = MediaDescription.Builder()
            .setMediaId(s.id)
            .setTitle(s.name)
            .apply {
                if (subtitle.isNotBlank()) setSubtitle(subtitle)
                val logo = s.logo
                if (withArtwork && (logo.startsWith("https://") || logo.startsWith("http://"))) {
                    try { setIconUri(Uri.parse(logo)) } catch (_: Exception) { try { setIconUri(localIcon) } catch (_: Exception) {} }
                } else {
                    try { setIconUri(localIcon) } catch (_: Exception) {}
                }
            }
            .build()
        return MediaBrowser.MediaItem(desc, MediaBrowser.MediaItem.FLAG_PLAYABLE)
    }

    private fun stationItems(list: List<RadioStation>, withArtwork: Boolean = false): List<MediaBrowser.MediaItem> {
        if (list.isEmpty()) return emptyList()
        val out = ArrayList<MediaBrowser.MediaItem>(list.size)
        for (s in list) out.add(station(s, withArtwork))
        return out
    }

    private fun rootItems(): List<MediaBrowser.MediaItem> {
        val out = ArrayList<MediaBrowser.MediaItem>(4)
        val favs = StationStore.favorites
        val recents = StationStore.recents
        if (favs.isNotEmpty()) out.add(folder(TAB_FAVS, "Favoritas", "${favs.size} emisoras"))
        if (recents.isNotEmpty()) out.add(folder(TAB_RECENT, "Recientes", "${recents.size} emisoras"))
        out.add(folder(TAB_EXPLORE, "Explorar", "Países y géneros"))
        out.add(folder(TAB_ALL, "Todas", "Todas las emisoras"))
        return out
    }

    private fun exploreItems(): List<MediaBrowser.MediaItem> {
        val countries = StationStore.byCountry.keys
        val genres = StationStore.byGenre.keys
        return listOf(
            folder(DIR_COUNTRIES, "Países", "${countries.size} países"),
            folder(DIR_GENRES, "Géneros", "${genres.size} géneros")
        )
    }

    private fun countryItems(): List<MediaBrowser.MediaItem> {
        val keys = StationStore.byCountry.keys.sortedWith { a, b -> collator.compare(a, b) }
        return keys.map { key ->
            val count = StationStore.byCountry[key]?.size ?: 0
            folder("country:${Uri.encode(key)}", key, "$count emisoras")
        }
    }

    private fun genreItems(): List<MediaBrowser.MediaItem> {
        val keys = StationStore.byGenre.keys.sortedWith { a, b ->
            val ca = StationStore.byGenre[a]?.size ?: 0
            val cb = StationStore.byGenre[b]?.size ?: 0
            when {
                ca != cb -> cb.compareTo(ca)
                else -> collator.compare(a, b)
            }
        }
        return keys.map { key ->
            val count = StationStore.byGenre[key]?.size ?: 0
            folder("genre:${Uri.encode(key)}", key, "$count emisoras")
        }
    }

    private fun letterItems(): List<MediaBrowser.MediaItem> {
        val keys = StationStore.byLetter.keys.sortedWith { a, b ->
            when {
                a == "#" && b != "#" -> 1
                b == "#" && a != "#" -> -1
                else -> collator.compare(a, b)
            }
        }
        return keys.map { key ->
            val count = StationStore.byLetter[key]?.size ?: 0
            val title = if (key == "#") "0–9 y otros" else key
            folder("all:${Uri.encode(key)}", title, "$count emisoras")
        }
    }

    private fun itemsFor(parentId: String): List<MediaBrowser.MediaItem> {
        return when {
            parentId == ROOT_ID -> rootItems()
            parentId == TAB_FAVS -> stationItems(StationStore.favorites, withArtwork = true)
            parentId == TAB_RECENT -> stationItems(StationStore.recents, withArtwork = true)
            parentId == TAB_EXPLORE -> exploreItems()
            parentId == DIR_COUNTRIES -> countryItems()
            parentId == DIR_GENRES -> genreItems()
            parentId == TAB_ALL -> letterItems()
            parentId.startsWith("country:") -> {
                val key = Uri.decode(parentId.removePrefix("country:"))
                stationItems(StationStore.byCountry[key].orEmpty())
            }
            parentId.startsWith("genre:") -> {
                val key = Uri.decode(parentId.removePrefix("genre:"))
                stationItems(StationStore.byGenre[key].orEmpty())
            }
            parentId.startsWith("all:") -> {
                val key = Uri.decode(parentId.removePrefix("all:"))
                stationItems(StationStore.byLetter[key].orEmpty())
            }
            else -> emptyList()
        }
    }

    private fun refresh() {
        try {
            // La raíz cambia cuando aparecen Favoritas/Recientes; las pestañas se refrescan aparte.
            notifyChildrenChanged(ROOT_ID)
            for (id in listOf(TAB_FAVS, TAB_RECENT, TAB_EXPLORE, TAB_ALL, DIR_COUNTRIES, DIR_GENRES)) {
                try { notifyChildrenChanged(id) } catch (_: Exception) {}
            }
        } catch (_: Exception) {}
    }

    companion object {
        const val ROOT_ID = "root"
        const val TAB_FAVS = "tab:favs"
        const val TAB_RECENT = "tab:recent"
        const val TAB_EXPLORE = "tab:explore"
        const val TAB_ALL = "tab:all"
        const val DIR_COUNTRIES = "dir:countries"
        const val DIR_GENRES = "dir:genres"
        const val EXTRA_PAGE = "android.media.browse.extra.PAGE"
        const val EXTRA_PAGE_SIZE = "android.media.browse.extra.PAGE_SIZE"

        @Volatile private var instance: RadioBrowserService? = null

        fun refreshChildren() {
            instance?.refresh()
        }
    }
}
