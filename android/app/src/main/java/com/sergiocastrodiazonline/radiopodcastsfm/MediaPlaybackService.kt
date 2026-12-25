package com.sergiocastrodiazonline.radiopodcastsfm

import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.IBinder
import androidx.core.content.ContextCompat

/**
 * Servicio en primer plano que mantiene vivo el proceso mientras la web reproduce
 * radio o podcasts en segundo plano (pantalla apagada, otra app, Android Auto).
 */
class MediaPlaybackService : Service() {

    override fun onCreate() {
        super.onCreate()
        running = true
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (intent?.action == ACTION_STOP) {
            stopPlayback()
            return START_NOT_STICKY
        }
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
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) stopForeground(STOP_FOREGROUND_REMOVE)
            else @Suppress("DEPRECATION") stopForeground(true)
        } catch (_: Exception) {}
        super.onDestroy()
    }

    override fun onBind(intent: Intent?): IBinder? = null

    private fun stopPlayback() {
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) stopForeground(STOP_FOREGROUND_REMOVE)
            else @Suppress("DEPRECATION") stopForeground(true)
        } catch (_: Exception) {}
        stopSelf()
    }

    companion object {
        const val ACTION_START = "com.sergiocastrodiazonline.radiopodcastsfm.PLAYBACK_START"
        const val ACTION_STOP = "com.sergiocastrodiazonline.radiopodcastsfm.PLAYBACK_STOP"

        @Volatile private var running = false

        fun start(context: Context) {
            if (running) return
            try {
                val intent = Intent(context, MediaPlaybackService::class.java).setAction(ACTION_START)
                ContextCompat.startForegroundService(context.applicationContext, intent)
            } catch (_: Exception) {}
        }

        fun stop(context: Context) {
            try {
                context.applicationContext.stopService(Intent(context.applicationContext, MediaPlaybackService::class.java))
            } catch (_: Exception) {}
            running = false
        }
    }
}
