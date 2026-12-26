package com.sergiocastrodiazonline.radiopodcastsfm

import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.IBinder
import android.os.PowerManager
import androidx.core.content.ContextCompat

/**
 * Servicio en primer plano que mantiene vivo el proceso mientras la web reproduce
 * radio, podcasts o graba en segundo plano (pantalla apagada, otra app, Android Auto).
 */
class MediaPlaybackService : Service() {

    private var wakeLock: PowerManager.WakeLock? = null

    override fun onCreate() {
        super.onCreate()
        running = true
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (intent?.action == ACTION_STOP) {
            stopPlayback()
            return START_NOT_STICKY
        }
        wanted = true
        val notifier = MediaNotifier.shared(this)
        val notification = try { notifier.buildNotification() } catch (_: Exception) { null }
        if (notification != null) {
            try {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    startForeground(
                        MediaNotifier.NOTIFICATION_ID,
                        notification,
                        ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK
                    )
                } else {
                    startForeground(MediaNotifier.NOTIFICATION_ID, notification)
                }
                acquireWakeLock()
            } catch (_: Exception) {
                try { stopSelf() } catch (_: Exception) {}
            }
        } else {
            stopSelf()
        }
        return START_NOT_STICKY
    }

    override fun onDestroy() {
        running = false
        wanted = false
        releaseWakeLock()
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) stopForeground(STOP_FOREGROUND_REMOVE)
            else @Suppress("DEPRECATION") stopForeground(true)
        } catch (_: Exception) {}
        super.onDestroy()
    }

    override fun onBind(intent: Intent?): IBinder? = null

    private fun stopPlayback() {
        wanted = false
        releaseWakeLock()
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) stopForeground(STOP_FOREGROUND_REMOVE)
            else @Suppress("DEPRECATION") stopForeground(true)
        } catch (_: Exception) {}
        stopSelf()
    }

    private fun acquireWakeLock() {
        try {
            if (wakeLock?.isHeld == true) return
            val pm = getSystemService(Context.POWER_SERVICE) as PowerManager
            val lock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "radiopodcastsfm:playback")
            lock.setReferenceCounted(false)
            lock.acquire()
            wakeLock = lock
        } catch (_: Exception) {}
    }

    private fun releaseWakeLock() {
        try { if (wakeLock?.isHeld == true) wakeLock?.release() } catch (_: Exception) {}
        wakeLock = null
    }

    companion object {
        const val ACTION_START = "com.sergiocastrodiazonline.radiopodcastsfm.PLAYBACK_START"
        const val ACTION_STOP = "com.sergiocastrodiazonline.radiopodcastsfm.PLAYBACK_STOP"

        @Volatile private var running = false
        @Volatile private var wanted = false

        fun isActive(): Boolean = running || wanted

        fun start(context: Context) {
            wanted = true
            if (running) return
            try {
                val intent = Intent(context, MediaPlaybackService::class.java).setAction(ACTION_START)
                ContextCompat.startForegroundService(context.applicationContext, intent)
            } catch (_: Exception) {
                wanted = false
            }
        }

        fun stop(context: Context) {
            wanted = false
            try {
                context.applicationContext.stopService(Intent(context.applicationContext, MediaPlaybackService::class.java))
            } catch (_: Exception) {}
            running = false
        }

        /** Actualiza la notificación y el servicio aunque la pantalla ya no exista. */
        fun updateMedia(context: Context, title: String?, artist: String?, station: String?, artUrl: String?, playing: Boolean) {
            val app = context.applicationContext
            val hasMedia = !title.isNullOrBlank() || !artist.isNullOrBlank() || !station.isNullOrBlank()
            if (hasMedia) start(app) else stop(app)
            try { MediaNotifier.shared(app).update(title, artist, station, artUrl, playing) } catch (_: Exception) {}
        }
    }
}
