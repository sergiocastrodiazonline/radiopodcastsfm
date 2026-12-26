package com.sergiocastrodiazonline.radiopodcastsfm

import android.Manifest
import android.annotation.SuppressLint
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.view.ViewGroup
import android.webkit.GeolocationPermissions
import android.webkit.PermissionRequest
import android.webkit.RenderProcessGoneDetail
import android.webkit.URLUtil
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.activity.ComponentActivity
import androidx.activity.OnBackPressedCallback
import androidx.activity.result.contract.ActivityResultContracts
import androidx.core.content.ContextCompat
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import org.json.JSONObject

/**
 * Contenedor Android de RADIOPODCASTSFM: carga la web publicada en GitHub Pages
 * (BuildConfig.SITE_URL) y le añade lo que un navegador incrustado no trae:
 * descargas a Descargas, compartir, ubicación, selector de archivos y enlaces externos.
 *
 * La reproducción, la grabación y las cargas las hace la propia web (HTMLAudio/WebAudio).
 * Mientras hay reproducción o grabación activa no se pausa el WebView al pasar la app a
 * segundo plano; si Android destruye la pantalla (por ejemplo, al sacar la app de
 * recientes) el WebView se conserva vivo para que todo siga funcionando.
 */
class MainActivity : ComponentActivity() {

    private lateinit var web: WebView
    private var webDead = false
    private var reusedWeb = false
    private var visible = false
    private var fileCallback: ValueCallback<Array<Uri>>? = null
    private var shim: String? = null
    private val geoWaiting = mutableListOf<Pair<String, GeolocationPermissions.Callback>>()
    private var notifier: MediaNotifier? = null
    private var askedNotif = false
    private var pageReady = false
    private var pendingStation: String? = null
    private var pendingUpdateVersion: String? = null
    private var pendingUpdateUrl: String? = null
    private val pendingSleepKinds = mutableListOf<String>()

    private val notifPermission = registerForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
        if (granted) try { MediaNotifier.shared(this).refresh() } catch (_: Exception) {}
    }

    private val filePicker = registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { res ->
        var uris: Array<Uri>? = null
        val data = res.data
        if (res.resultCode == RESULT_OK && data != null) {
            val clip = data.clipData
            uris = if (clip != null) Array(clip.itemCount) { clip.getItemAt(it).uri }
            else data.data?.let { arrayOf(it) }
        }
        fileCallback?.onReceiveValue(uris)
        fileCallback = null
    }

    private val locationPermission = registerForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) {
        val granted = hasLocation()
        val pending = geoWaiting.toList()
        geoWaiting.clear()
        pending.forEach { (origin, callback) -> callback.invoke(origin, granted, granted) }
    }

    /** Crea la parte web o reutiliza la que seguía funcionando en segundo plano. */
    @SuppressLint("SetJavaScriptEnabled")
    private fun createWeb() {
        val carried = carriedWeb
        carriedWeb = null
        val fresh = carried == null
        val view = carried ?: WebView(applicationContext)
        web = view
        activeWeb = view
        view.setBackgroundColor(ContextCompat.getColor(this, R.color.bg))
        try { (view.parent as? ViewGroup)?.removeView(view) } catch (_: Exception) {}
        setContentView(view)

        // Deja sitio a la barra de estado, la "muesca" de la cámara y la barra de navegación.
        ViewCompat.setOnApplyWindowInsetsListener(view) { v, insets ->
            val b = insets.getInsets(WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout())
            v.setPadding(b.left, b.top, b.right, b.bottom)
            WindowInsetsCompat.CONSUMED
        }

        if (fresh) with(view.settings) {
            javaScriptEnabled = true
            domStorageEnabled = true
            databaseEnabled = true
            mediaPlaybackRequiresUserGesture = false
            // La web va por https y muchas emisoras/logos son http: sin esto el navegador los bloquea.
            mixedContentMode = WebSettings.MIXED_CONTENT_ALWAYS_ALLOW
            setJavaScriptCanOpenWindowsAutomatically(true)
            setSupportMultipleWindows(false)      // los enlaces "target=_blank" pasan por shouldOverrideUrlLoading
            cacheMode = WebSettings.LOAD_DEFAULT
            useWideViewPort = true
            loadWithOverviewMode = true
            setSupportZoom(true)
            builtInZoomControls = true
            displayZoomControls = false
            userAgentString = "$userAgentString RADIOPODCASTSFMApp/1.0"
        }
        try { view.removeJavascriptInterface("AndroidRadio") } catch (_: Exception) {}
        view.addJavascriptInterface(RadioBridge(this), "AndroidRadio")

        view.webViewClient = object : WebViewClient() {
            // Sin esto, si Android cierra la parte web para liberar memoria se caería la app entera
            override fun onRenderProcessGone(v: WebView, detail: RenderProcessGoneDetail): Boolean {
                if (v !== web) return true
                webDead = true
                fileCallback = null
                if (activeWeb === v) { activeWeb = null; activePageReady = false }
                if (carriedWeb === v) carriedWeb = null
                (v.parent as? ViewGroup)?.removeView(v)
                v.destroy()
                Handler(Looper.getMainLooper()).post {
                    if (webDead && visible) { createWeb(); web.loadUrl(SITE_URL) }
                }
                return true
            }

            override fun shouldOverrideUrlLoading(v: WebView, request: WebResourceRequest): Boolean {
                val u = request.url
                val scheme = u.scheme?.lowercase() ?: return false
                if (scheme == "http" || scheme == "https") {
                    if (isAppUrl(u)) return false
                    openExternal(u.toString())
                    return true
                }
                if (scheme == "javascript") return true
                if (scheme == "about" || scheme == "blob" || scheme == "data") return false
                openExternal(u.toString())
                return true
            }

            override fun onPageFinished(v: WebView, url: String?) {
                super.onPageFinished(v, url)
                injectShim(v)
                pageReady = true
                if (activeWeb === v) activePageReady = true
                runJs("window.__miRadioResume&&window.__miRadioResume()")
                flushNativePending()
            }
        }

        view.webChromeClient = object : WebChromeClient() {
            override fun onShowFileChooser(
                v: WebView, callback: ValueCallback<Array<Uri>>, params: FileChooserParams
            ): Boolean {
                fileCallback?.onReceiveValue(null)
                fileCallback = callback
                val mimes = params.acceptTypes.filter { it.contains('/') }
                // OPEN_DOCUMENT (y no GET_CONTENT): el permiso de lectura se puede conservar
                val intent = Intent(Intent.ACTION_OPEN_DOCUMENT).apply {
                    addCategory(Intent.CATEGORY_OPENABLE)
                    addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                    type = if (mimes.size == 1) mimes[0] else "*/*"
                    if (mimes.size > 1) putExtra(Intent.EXTRA_MIME_TYPES, mimes.toTypedArray())
                    putExtra(Intent.EXTRA_ALLOW_MULTIPLE, params.mode == FileChooserParams.MODE_OPEN_MULTIPLE)
                }
                return try {
                    filePicker.launch(intent); true
                } catch (e: Exception) {
                    fileCallback = null; false
                }
            }

            override fun onGeolocationPermissionsShowPrompt(origin: String?, callback: GeolocationPermissions.Callback?) {
                if (origin == null || callback == null) return
                if (hasLocation()) { callback.invoke(origin, true, true); return }
                geoWaiting.add(origin to callback)
                if (geoWaiting.size == 1) {
                    try {
                        locationPermission.launch(arrayOf(
                            Manifest.permission.ACCESS_FINE_LOCATION,
                            Manifest.permission.ACCESS_COARSE_LOCATION
                        ))
                    } catch (e: Exception) {
                        geoWaiting.clear()
                        callback.invoke(origin, false, false)
                    }
                }
            }

            override fun onGeolocationPermissionsHidePrompt() {
                val pending = geoWaiting.toList()
                geoWaiting.clear()
                pending.forEach { (origin, callback) -> callback.invoke(origin, false, false) }
            }

            override fun onPermissionRequest(request: PermissionRequest?) {
                // La app no necesita cámara ni micrófono.
                request?.deny()
            }
        }

        // Descargas que no pasan por <a download> (blob: se resuelve en la web con __miRadioSave)
        view.setDownloadListener { url, userAgent, contentDisposition, mimeType, _ ->
            val name = URLUtil.guessFileName(url, contentDisposition, mimeType)
            if (url.startsWith("blob:") || url.startsWith("data:")) {
                view.evaluateJavascript(
                    "window.__miRadioSave&&window.__miRadioSave(${JSONObject.quote(url)},${JSONObject.quote(name)})",
                    null
                )
            } else if (url.startsWith("http://") || url.startsWith("https://")) {
                Downloads.enqueue(applicationContext, url, name, mimeType, userAgent)
            }
        }

        pageReady = !fresh
        activePageReady = pageReady
        reusedWeb = !fresh
        webDead = false
    }

    private fun injectShim(v: WebView) {
        try {
            val js = shim ?: assets.open("native-shim.js").bufferedReader(Charsets.UTF_8).use { it.readText() }.also { shim = it }
            v.evaluateJavascript(js, null)
        } catch (e: Exception) { }
    }

    private fun runJs(code: String) {
        if (webDead || !pageReady) return
        try { web.evaluateJavascript(code, null) } catch (_: Exception) {}
    }

    private fun flushNativePending() {
        if (webDead || !pageReady) return
        val station = pendingStation
        if (!station.isNullOrBlank()) {
            pendingStation = null
            runJs("window.__miRadioPlayStation&&window.__miRadioPlayStation(${JSONObject.quote(station)})")
        }
        if (pendingSleepKinds.isNotEmpty()) {
            val kinds = pendingSleepKinds.toList()
            pendingSleepKinds.clear()
            for (kind in kinds) runJs("window.__miRadioSleepExpired&&window.__miRadioSleepExpired(${JSONObject.quote(kind)})")
        }
        val version = pendingUpdateVersion
        val updateUrl = pendingUpdateUrl
        if (!version.isNullOrBlank() && !updateUrl.isNullOrBlank()) {
            pendingUpdateVersion = null
            pendingUpdateUrl = null
            runJs("window.__miRadioUpdateAvailable&&window.__miRadioUpdateAvailable(${JSONObject.quote(version)},${JSONObject.quote(updateUrl)})")
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        instance = this
        if (BuildConfig.DEBUG) WebView.setWebContentsDebuggingEnabled(true)
        pendingStation = intent?.getStringExtra(EXTRA_STATION_ID)?.takeIf { it.isNotBlank() }
        intent?.removeExtra(EXTRA_STATION_ID)
        createWeb()
        try { SleepAlarm.rescheduleAll(applicationContext) } catch (_: Exception) {}

        // Atrás: primero cierra ventanas de la web; si no hay, la app va al fondo (la radio sigue)
        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                if (webDead) { moveTaskToBack(true); return }
                web.evaluateJavascript("(window.nativeBack&&window.nativeBack())?1:0") { r ->
                    if (r != "1") { if (web.canGoBack()) web.goBack() else moveTaskToBack(true) }
                }
            }
        })

        val restored = reusedWeb || (savedInstanceState != null && web.restoreState(savedInstanceState) != null)
        if (!restored) {
            val deep = intent?.data?.toString()?.takeIf { u -> isAppUrl(Uri.parse(u)) }
            web.loadUrl(deep ?: SITE_URL)
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        val autoId = intent.getStringExtra(EXTRA_STATION_ID)?.takeIf { it.isNotBlank() }
        intent.removeExtra(EXTRA_STATION_ID)
        autoId?.let { id ->
            if (webDead) { pendingStation = id; createWeb(); web.loadUrl(SITE_URL) }
            else if (!pageReady) pendingStation = id
            else runJs("window.__miRadioPlayStation&&window.__miRadioPlayStation(${JSONObject.quote(id)})")
        }
        val data = intent.data ?: return
        if (!webDead && isAppUrl(data)) web.loadUrl(data.toString())
    }

    override fun onSaveInstanceState(outState: Bundle) {
        super.onSaveInstanceState(outState)
        if (!webDead) web.saveState(outState)
    }

    override fun onStart() {
        super.onStart()
        visible = true
        if (webDead) { createWeb(); web.loadUrl(SITE_URL) }
    }

    override fun onResume() {
        super.onResume()
        runJs("window.__miRadioResume&&window.__miRadioResume()")
        flushNativePending()
    }

    override fun onStop() {
        visible = false
        super.onStop()
    }

    override fun onDestroy() {
        if (instance === this) instance = null
        val keepAlive = !isChangingConfigurations && this::web.isInitialized && !webDead &&
            (MediaPlaybackService.isActive() || RadioBridge.hasActiveWork() ||
                try { MediaNotifier.shared(this).isActive() } catch (_: Exception) { false })
        if (keepAlive) {
            try {
                val view = web
                (view.parent as? ViewGroup)?.removeView(view)
                carriedWeb = view
                activeWeb = view
                activePageReady = pageReady
            } catch (_: Exception) {}
        } else {
            if (!isChangingConfigurations) {
                try {
                    MediaPlaybackService.stop(this)
                    MediaNotifier.shared(this).clear()
                } catch (_: Exception) {}
            }
            if (this::web.isInitialized && !webDead) {
                if (activeWeb === web) { activeWeb = null; activePageReady = false }
                if (carriedWeb === web) carriedWeb = null
                webDead = true
                web.destroy()
            }
        }
        notifier = null
        super.onDestroy()
    }

    private fun hasLocation(): Boolean {
        val fine = ContextCompat.checkSelfPermission(this, Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED
        val coarse = ContextCompat.checkSelfPermission(this, Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED
        return fine || coarse
    }

    fun updateMedia(title: String?, artist: String?, station: String?, artUrl: String?, playing: Boolean) {
        if (playing) askNotifPermission()
        notifier = MediaNotifier.shared(this)
        MediaPlaybackService.updateMedia(applicationContext, title, artist, station, artUrl, playing)
    }

    fun askNotifPermission() {
        if (Build.VERSION.SDK_INT < 33 || askedNotif) return
        if (ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED) return
        askedNotif = true
        try { notifPermission.launch(Manifest.permission.POST_NOTIFICATIONS) } catch (_: Exception) {}
    }

    fun sleepExpired(kind: String) {
        runOnUiThread {
            if (webDead) { stopMediaServiceIfIdle(); return@runOnUiThread }
            if (!pageReady) { pendingSleepKinds.add(kind); return@runOnUiThread }
            runJs("window.__miRadioSleepExpired&&window.__miRadioSleepExpired(${JSONObject.quote(kind)})")
            Handler(Looper.getMainLooper()).postDelayed({ stopMediaServiceIfIdle() }, 1800)
        }
    }

    private fun stopMediaServiceIfIdle() {
        try {
            val radio = SleepAlarm.deadline(applicationContext, "radio") > 0
            val pod = SleepAlarm.deadline(applicationContext, "pod") > 0
            if (!radio && !pod) MediaPlaybackService.stop(applicationContext)
        } catch (_: Exception) {}
    }

    fun playStationFromAuto(stationId: String?) {
        val id = stationId?.trim().orEmpty()
        if (id.isEmpty()) return
        runOnUiThread {
            if (webDead) {
                pendingStation = id
                try { createWeb(); web.loadUrl(SITE_URL) } catch (_: Exception) {}
            } else if (!pageReady) {
                pendingStation = id
            } else {
                runJs("window.__miRadioPlayStation&&window.__miRadioPlayStation(${JSONObject.quote(id)})")
            }
        }
    }

    fun updateAvailable(version: String, url: String) {
        if (version.isBlank() || !url.startsWith("https://github.com/")) return
        val prefs = getSharedPreferences("app_updates", MODE_PRIVATE)
        if (prefs.getString("notified", "") != version) {
            prefs.edit().putString("notified", version).apply()
            UpdateNotifier.notify(applicationContext, version, url)
        }
        runOnUiThread {
            if (pageReady) runJs("window.__miRadioUpdateAvailable&&window.__miRadioUpdateAvailable(${JSONObject.quote(version)},${JSONObject.quote(url)})")
            else { pendingUpdateVersion = version; pendingUpdateUrl = url }
        }
    }

    fun openExternal(url: String) { openExternalGlobal(this, url) }

    companion object {
        const val EXTRA_STATION_ID = "play_station_id"
        val SITE_URL: String = BuildConfig.SITE_URL
        val SITE_HOST: String = Uri.parse(SITE_URL).host ?: ""
        val SITE_PATH: String = (Uri.parse(SITE_URL).path ?: "/").trimEnd('/').ifEmpty { "/" }

        @Volatile var instance: MainActivity? = null
        @Volatile internal var activeWeb: WebView? = null
        @Volatile internal var activePageReady = false
        @Volatile internal var carriedWeb: WebView? = null

        /** Ejecuta JavaScript en la web activa, tenga o no una pantalla delante. */
        fun postToWeb(code: String): Boolean {
            val target = activeWeb ?: return false
            if (!activePageReady) return false
            Handler(Looper.getMainLooper()).post {
                try { if (activeWeb === target && activePageReady) target.evaluateJavascript(code, null) } catch (_: Exception) {}
            }
            return true
        }

        fun sendMediaAction(action: String) {
            postToWeb("window.__miRadioMediaAction&&window.__miRadioMediaAction(${JSONObject.quote(action)})")
        }

        fun sendSleepExpired(kind: String): Boolean =
            postToWeb("window.__miRadioSleepExpired&&window.__miRadioSleepExpired(${JSONObject.quote(kind)})")

        fun postUpdateAvailable(version: String, url: String) {
            postToWeb("window.__miRadioUpdateAvailable&&window.__miRadioUpdateAvailable(${JSONObject.quote(version)},${JSONObject.quote(url)})")
        }

        fun playStationAnywhere(stationId: String?): Boolean {
            val id = stationId?.trim().orEmpty()
            if (id.isEmpty()) return false
            val act = instance
            if (act != null && !act.webDead) {
                act.playStationFromAuto(id)
                return true
            }
            return postToWeb("window.__miRadioPlayStation&&window.__miRadioPlayStation(${JSONObject.quote(id)})")
        }

        fun openExternalGlobal(context: Context, url: String) {
            if (url.isBlank()) return
            val u = Uri.parse(url)
            val scheme = u.scheme?.lowercase() ?: return
            if (scheme !in setOf("http", "https", "mailto", "tel", "sms", "geo", "market")) return
            try {
                val intent = Intent(Intent.ACTION_VIEW, u)
                val act = instance
                if (act != null) act.startActivity(intent)
                else {
                    intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                    context.applicationContext.startActivity(intent)
                }
            } catch (_: Exception) {}
        }

        fun launchStation(context: Context, stationId: String) {
            if (stationId.isBlank()) return
            try {
                val intent = Intent(context, MainActivity::class.java).apply {
                    flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP
                    putExtra(EXTRA_STATION_ID, stationId)
                }
                context.startActivity(intent)
            } catch (_: Exception) {}
        }

        fun isAppUrl(u: Uri): Boolean {
            if (!u.host.equals(SITE_HOST, ignoreCase = true)) return false
            if (SITE_PATH == "/") return true
            val path = u.path ?: "/"
            return path == SITE_PATH || path.startsWith("$SITE_PATH/")
        }
    }
}
