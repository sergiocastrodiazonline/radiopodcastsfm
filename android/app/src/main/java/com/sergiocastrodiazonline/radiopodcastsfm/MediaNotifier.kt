package com.sergiocastrodiazonline.radiopodcastsfm

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.drawable.Icon
import android.media.MediaMetadata
import android.media.session.MediaSession
import android.media.session.PlaybackState
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import androidx.core.content.ContextCompat
import java.net.HttpURLConnection
import java.net.URL

/**
 * Notificación de reproducción + sesión multimedia de RADIOPODCASTSFM.
 * Muestra la emisora, la canción y el artista en la barra de estado, la pantalla de
 * bloqueo, Android Auto y los controles multimedia, y devuelve play/pausa a la web.
 */
class MediaNotifier private constructor(private val ctx: Context) {

    private val main = Handler(Looper.getMainLooper())
    private var session: MediaSession? = null
    private var channelReady = false
    private var playing = false
    private var title = ""
    private var artist = ""
    private var station = ""
    private var art: Bitmap? = null
    private var artLoading: String? = null

    private val toggleReceiver = object : BroadcastReceiver() {
        override fun onReceive(context: Context?, intent: Intent?) {
            if (intent?.action == ACTION_TOGGLE) MainActivity.sendMediaAction("toggle")
        }
    }

    init {
        val s = MediaSession(ctx, "RADIOPODCASTSFM").apply {
            setCallback(object : MediaSession.Callback() {
                override fun onPlay() { MainActivity.sendMediaAction("play") }
                override fun onPause() { MainActivity.sendMediaAction("pause") }
                override fun onStop() { MainActivity.sendMediaAction("pause") }
                override fun onPlayFromMediaId(mediaId: String?, extras: Bundle?) {
                    if (mediaId.isNullOrBlank()) return
                    if (!MainActivity.playStationAnywhere(mediaId)) MainActivity.launchStation(ctx, mediaId)
                }
            })
            try {
                ctx.packageManager.getLaunchIntentForPackage(ctx.packageName)?.let { open ->
                    setSessionActivity(PendingIntent.getActivity(
                        ctx, 0, open, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
                    ))
                }
            } catch (_: Exception) {}
        }
        session = s
        try {
            ContextCompat.registerReceiver(ctx, toggleReceiver, IntentFilter(ACTION_TOGGLE), ContextCompat.RECEIVER_NOT_EXPORTED)
        } catch (_: Exception) {}
    }

    fun sessionToken() = session?.sessionToken

    fun isActive(): Boolean = playing || title.isNotBlank() || artist.isNotBlank() || station.isNotBlank()

    fun update(newTitle: String?, newArtist: String?, newStation: String?, artUrl: String?, isPlaying: Boolean) {
        main.post {
            title = newTitle.orEmpty()
            artist = newArtist.orEmpty()
            station = newStation.orEmpty()
            playing = isPlaying
            if (title.isBlank() && artist.isBlank() && station.isBlank()) {
                clear()
                return@post
            }
            val url = artUrl.orEmpty()
            if (url != artLoading) loadArt(url)
            updateSession()
            show()
        }
    }

    fun refresh() {
        main.post { if (title.isNotBlank() || artist.isNotBlank() || station.isNotBlank()) show() }
    }

    fun clear() {
        playing = false
        title = ""
        artist = ""
        station = ""
        art = null
        artLoading = null
        val s = session
        if (s != null) {
            try {
                s.isActive = false
                s.setPlaybackState(PlaybackState.Builder()
                    .setState(PlaybackState.STATE_NONE, PlaybackState.PLAYBACK_POSITION_UNKNOWN, 0f)
                    .build())
            } catch (_: Exception) {}
        }
        try {
            (ctx.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager).cancel(NOTIFICATION_ID)
        } catch (_: Exception) {}
    }

    fun release() {
        clear()
        try { session?.release() } catch (_: Exception) {}
        session = null
    }

    private fun loadArt(url: String) {
        artLoading = url
        if (url.isBlank()) {
            if (art != null) {
                art = null
                updateSession()
                show()
            }
            return
        }
        if (!url.startsWith("http://") && !url.startsWith("https://")) return
        Thread {
            var bmp: Bitmap? = null
            try {
                val conn = URL(url).openConnection() as HttpURLConnection
                conn.connectTimeout = 8000
                conn.readTimeout = 8000
                conn.setRequestProperty("User-Agent", "RADIOPODCASTSFM")
                conn.inputStream.use { bmp = BitmapFactory.decodeStream(it) }
                conn.disconnect()
            } catch (_: Exception) { bmp = null }
            val loaded = bmp
            main.post {
                if (artLoading != url) return@post
                if (loaded != null) {
                    art = scaleArt(loaded)
                    updateSession()
                    show()
                }
            }
        }.start()
    }

    private fun scaleArt(src: Bitmap): Bitmap {
        return try {
            val max = 512
            val w = src.width
            val h = src.height
            if (w <= 0 || h <= 0 || (w <= max && h <= max)) return src
            val scale = max.toFloat() / maxOf(w, h)
            Bitmap.createScaledBitmap(src, (w * scale).toInt().coerceAtLeast(1), (h * scale).toInt().coerceAtLeast(1), true)
        } catch (_: Exception) { src }
    }

    private fun updateSession() {
        val s = session ?: return
        try {
            val meta = MediaMetadata.Builder()
                .putString(MediaMetadata.METADATA_KEY_TITLE, title.ifBlank { station })
                .putString(MediaMetadata.METADATA_KEY_ARTIST, artist.ifBlank { station })
                .putString(MediaMetadata.METADATA_KEY_ALBUM, station)
                .putString(MediaMetadata.METADATA_KEY_DISPLAY_TITLE, title.ifBlank { station })
                .putString(MediaMetadata.METADATA_KEY_DISPLAY_SUBTITLE, artist.ifBlank { station })
                .putString(MediaMetadata.METADATA_KEY_DISPLAY_DESCRIPTION, station)
                .apply { art?.let { putBitmap(MediaMetadata.METADATA_KEY_ART, it) } }
                .build()
            s.setMetadata(meta)
            s.setPlaybackState(PlaybackState.Builder()
                .setActions(
                    PlaybackState.ACTION_PLAY or PlaybackState.ACTION_PAUSE or
                        PlaybackState.ACTION_PLAY_PAUSE or PlaybackState.ACTION_STOP
                )
                .setState(
                    if (playing) PlaybackState.STATE_PLAYING else PlaybackState.STATE_PAUSED,
                    PlaybackState.PLAYBACK_POSITION_UNKNOWN,
                    if (playing) 1f else 0f
                )
                .build())
            s.isActive = true
        } catch (_: Exception) {}
    }

    private fun ensureChannel() {
        if (channelReady || Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
        try {
            val nm = ctx.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
            val ch = NotificationChannel(CHANNEL_ID, "Reproducción", NotificationManager.IMPORTANCE_LOW).apply {
                description = "Emisora, canción y artista en reproducción"
                setShowBadge(false)
                lockscreenVisibility = Notification.VISIBILITY_PUBLIC
            }
            nm.createNotificationChannel(ch)
            channelReady = true
        } catch (_: Exception) {}
    }

    private fun canNotify(): Boolean {
        if (Build.VERSION.SDK_INT >= 33) {
            return ctx.checkSelfPermission(android.Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED
        }
        return true
    }

    fun buildNotification(): Notification {
        ensureChannel()
        val s = session
        try {
            val open = ctx.packageManager.getLaunchIntentForPackage(ctx.packageName)?.let {
                PendingIntent.getActivity(ctx, 0, it, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
            }
            val toggle = PendingIntent.getBroadcast(
                ctx, 1,
                Intent(ACTION_TOGGLE).setPackage(ctx.packageName),
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )
            val actionIcon = if (playing) android.R.drawable.ic_media_pause else android.R.drawable.ic_media_play
            val actionLabel = if (playing) "Pausar" else "Reproducir"

            val builder = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O)
                Notification.Builder(ctx, CHANNEL_ID) else Notification.Builder(ctx)
            builder
                .setSmallIcon(R.drawable.ic_stat_radio)
                .setContentTitle(title.ifBlank { station.ifBlank { "RADIOPODCASTSFM" } })
                .setContentText(artist.ifBlank { station.ifBlank { "Listo para escuchar" } })
                .apply {
                    if (station.isNotBlank() && station != title && !artist.contains(station)) setSubText(station)
                    art?.let { setLargeIcon(it) }
                    open?.let { setContentIntent(it) }
                }
                .setOnlyAlertOnce(true)
                .setShowWhen(false)
                .setOngoing(playing)
                .setVisibility(Notification.VISIBILITY_PUBLIC)
                .setCategory(Notification.CATEGORY_TRANSPORT)
                .apply {
                    if (s != null) setStyle(Notification.MediaStyle()
                        .setMediaSession(s.sessionToken)
                        .setShowActionsInCompactView(0))
                }
                .addAction(Notification.Action.Builder(
                    Icon.createWithResource(ctx, actionIcon), actionLabel, toggle
                ).build())
            return builder.build()
        } catch (_: Exception) {
            val builder = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O)
                Notification.Builder(ctx, CHANNEL_ID) else Notification.Builder(ctx)
            return builder.setSmallIcon(R.drawable.ic_stat_radio)
                .setContentTitle("RADIOPODCASTSFM").setContentText("Reproduciendo").build()
        }
    }

    private fun show() {
        if (!canNotify()) return
        ensureChannel()
        try {
            val nm = ctx.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
            nm.notify(NOTIFICATION_ID, buildNotification())
        } catch (_: Exception) {}
    }

    companion object {
        const val CHANNEL_ID = "radio_playback"
        const val NOTIFICATION_ID = 7001
        const val ACTION_TOGGLE = "com.sergiocastrodiazonline.radiopodcastsfm.MEDIA_TOGGLE"

        @Volatile private var sharedInstance: MediaNotifier? = null

        fun shared(context: Context): MediaNotifier =
            sharedInstance ?: synchronized(this) {
                sharedInstance ?: MediaNotifier(context.applicationContext).also { sharedInstance = it }
            }
    }
}
