package com.sergiocastrodiazonline.radiopodcastsfm

import android.app.AlarmManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.os.PowerManager

/**
 * Temporizador de apagado exacto (radio y podcasts) con AlarmManager.
 * Suena aunque la app esté cerrada o el móvil esté en reposo.
 */
object SleepAlarm {
    private const val PREFS = "sleep_alarm"
    private const val ACTION_EXPIRED = "com.sergiocastrodiazonline.radiopodcastsfm.SLEEP_EXPIRED"
    private const val EXTRA_KIND = "kind"
    private val KINDS = listOf("radio", "pod")

    private fun prefs(ctx: Context) = ctx.applicationContext.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
    private fun key(kind: String) = "until_$kind"
    private fun requestCode(kind: String) = if (kind == "pod") 9002 else 9001

    private fun validKind(kind: String?) = !kind.isNullOrBlank() && kind in KINDS

    private fun pendingIntent(ctx: Context, kind: String): PendingIntent {
        val intent = Intent(ctx.applicationContext, SleepAlarmReceiver::class.java)
            .setAction(ACTION_EXPIRED)
            .setPackage(ctx.packageName)
            .putExtra(EXTRA_KIND, kind)
        return PendingIntent.getBroadcast(
            ctx.applicationContext, requestCode(kind), intent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
    }

    fun deadline(ctx: Context, kind: String): Long =
        if (validKind(kind)) prefs(ctx).getLong(key(kind), 0L) else 0L

    fun schedule(ctx: Context, until: Long, kind: String?) {
        if (!validKind(kind) || until <= 0L) return
        val k = kind!!
        val app = ctx.applicationContext
        val now = System.currentTimeMillis()
        if (until <= now) {
            prefs(app).edit().remove(key(k)).apply()
            handleAlarm(app, k)
            return
        }
        prefs(app).edit().putLong(key(k), until).apply()
        val am = app.getSystemService(Context.ALARM_SERVICE) as AlarmManager
        val pi = pendingIntent(app, k)
        try {
            if (Build.VERSION.SDK_INT >= 31 && !am.canScheduleExactAlarms()) {
                am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, until, pi)
            } else if (Build.VERSION.SDK_INT >= 23) {
                am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, until, pi)
            } else {
                am.setExact(AlarmManager.RTC_WAKEUP, until, pi)
            }
        } catch (_: Exception) {
            try { am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, until, pi) } catch (_: Exception) {}
        }
    }

    fun cancel(ctx: Context, kind: String?) {
        if (!validKind(kind)) return
        val k = kind!!
        val app = ctx.applicationContext
        prefs(app).edit().remove(key(k)).apply()
        try {
            val am = app.getSystemService(Context.ALARM_SERVICE) as AlarmManager
            am.cancel(pendingIntent(app, k))
        } catch (_: Exception) {}
    }

    fun handleAlarm(ctx: Context, kind: String?) {
        if (!validKind(kind)) return
        val k = kind!!
        val app = ctx.applicationContext
        val until = deadline(app, k)
        if (until <= 0L) return
        val now = System.currentTimeMillis()
        if (now + 500L < until) { schedule(app, until, k); return }
        prefs(app).edit().remove(key(k)).apply()
        val act = MainActivity.instance
        if (act != null && !act.isFinishing) act.sleepExpired(k)
        else {
            // La pantalla puede estar cerrada: la web sigue viva en segundo plano.
            MainActivity.sendSleepExpired(k)
            if (KINDS.none { deadline(app, it) > 0L }) {
                Handler(Looper.getMainLooper()).postDelayed({
                    try {
                        if (KINDS.none { deadline(app, it) > 0L }) MediaPlaybackService.stop(app)
                    } catch (_: Exception) {}
                }, 1800L)
            }
        }
    }

    fun rescheduleAll(ctx: Context) {
        val app = ctx.applicationContext
        for (kind in KINDS) {
            val until = deadline(app, kind)
            if (until > 0L) {
                if (until <= System.currentTimeMillis()) handleAlarm(app, kind)
                else schedule(app, until, kind)
            }
        }
    }
}

class SleepAlarmReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context?, intent: Intent?) {
        if (context == null || intent == null) return
        val app = context.applicationContext
        var lock: PowerManager.WakeLock? = null
        try {
            val pm = app.getSystemService(Context.POWER_SERVICE) as PowerManager
            lock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "radiopodcastsfm:sleep")
            lock.acquire(15000L)
        } catch (_: Exception) {}
        try {
            when (intent.action) {
                "com.sergiocastrodiazonline.radiopodcastsfm.SLEEP_EXPIRED" -> {
                    SleepAlarm.handleAlarm(app, intent.getStringExtra("kind"))
                }
                Intent.ACTION_BOOT_COMPLETED, Intent.ACTION_MY_PACKAGE_REPLACED -> SleepAlarm.rescheduleAll(app)
            }
        } catch (_: Exception) {}
        val held = lock
        if (held != null) {
            Handler(Looper.getMainLooper()).postDelayed({
                try { if (held.isHeld) held.release() } catch (_: Exception) {}
            }, 8000L)
        }
    }
}
