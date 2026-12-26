package com.sergiocastrodiazonline.radiopodcastsfm

import java.io.BufferedInputStream
import java.io.BufferedOutputStream
import java.io.ByteArrayOutputStream
import java.io.InputStream
import java.io.OutputStream
import java.net.InetAddress
import java.net.InetSocketAddress
import java.net.ServerSocket
import java.net.Socket
import java.net.URL
import java.net.URLDecoder
import java.security.SecureRandom
import java.util.concurrent.ExecutorService
import java.util.concurrent.Executors
import javax.net.ssl.SSLSocket
import javax.net.ssl.SSLSocketFactory

/**
 * Proxy HTTP local para la grabación dentro de la APK.
 *
 * WebAudio silencia el audio de un <audio> de otro dominio si la respuesta no trae CORS
 * (createMediaElementSource devuelve muestras a cero aunque el archivo sí se genere).
 * La web pide la señal a este proxy de 127.0.0.1, que añade Access-Control-Allow-Origin: *
 * y reenvía el flujo real. Solo escucha en loopback y exige un testigo aleatorio.
 */
object CaptureProxy {
    private const val HOST = "127.0.0.1"
    private const val MAX_PLAYLIST = 8 * 1024 * 1024
    private const val MAX_LINE = 16 * 1024

    @Volatile private var base: String = ""
    private var pool: ExecutorService? = null

    @Synchronized
    fun baseUrl(): String {
        if (base.isNotEmpty()) return base
        return try {
            val token = randomToken()
            val server = ServerSocket(0, 32, InetAddress.getByName(HOST))
            val executor = Executors.newFixedThreadPool(8) { runnable ->
                Thread(runnable, "capture-proxy").apply { isDaemon = true }
            }
            pool = executor
            val url = "http://$HOST:${server.localPort}/c/$token?url="
            base = url
            Thread({ acceptLoop(server, token, executor) }, "capture-proxy-accept").apply { isDaemon = true }.start()
            url
        } catch (e: Exception) {
            ""
        }
    }

    private fun acceptLoop(server: ServerSocket, token: String, executor: ExecutorService) {
        while (!server.isClosed) {
            val client = try { server.accept() } catch (e: Exception) { break }
            try {
                executor.execute { handle(client, token) }
            } catch (e: Exception) {
                closeQuietly(client)
            }
        }
    }

    private fun handle(client: Socket, token: String) {
        try {
            client.soTimeout = 15000
            client.tcpNoDelay = true
            val input = BufferedInputStream(client.getInputStream())
            val out = BufferedOutputStream(client.getOutputStream())
            val requestLine = readLine(input) ?: return
            val parts = requestLine.split(' ')
            if (parts.size < 2) { sendError(out, 400, "Bad Request"); return }
            val method = parts[0].uppercase()
            val target = parts[1]
            val headers = HashMap<String, String>()
            while (true) {
                val line = readLine(input) ?: break
                if (line.isEmpty()) break
                val idx = line.indexOf(':')
                if (idx > 0) headers[line.substring(0, idx).trim().lowercase()] = line.substring(idx + 1).trim()
            }
            if (!target.startsWith("/c/$token")) { sendError(out, 404, "Not Found"); return }
            if (method == "OPTIONS") { sendPreflight(out); return }
            if (method != "GET" && method != "HEAD") { sendError(out, 405, "Method Not Allowed"); return }
            val url = queryParam(target, "url")?.trim().orEmpty()
            if (!url.startsWith("http://") && !url.startsWith("https://")) { sendError(out, 400, "Bad URL"); return }
            serve(out, url, headers["range"], headers["user-agent"], headers["referer"], method == "HEAD")
        } catch (_: Exception) {
        } finally {
            closeQuietly(client)
        }
    }

    private fun serve(out: OutputStream, rawUrl: String, range: String?, userAgent: String?, referer: String?, head: Boolean) {
        var upstream: Upstream? = null
        var started = false
        try {
            val up = openUpstream(rawUrl, range, userAgent, referer)
            upstream = up
            val headers = up.headers
            val type = (headers["content-type"] ?: "").trim()
            val path = try { URL(up.finalUrl).path.lowercase() } catch (e: Exception) { "" }
            val isPlaylist = up.status in 200..299 && (type.contains("mpegurl", ignoreCase = true) || path.endsWith(".m3u8"))
            if (isPlaylist) {
                val body = readAllLimited(up.input, up.chunked, MAX_PLAYLIST)
                val text = String(body, Charsets.UTF_8)
                val rewritten = rewritePlaylist(text, up.finalUrl).toByteArray(Charsets.UTF_8)
                val sb = StringBuilder()
                sb.append("HTTP/1.1 200 OK\r\n")
                sb.append("Content-Type: application/vnd.apple.mpegurl\r\n")
                sb.append("Content-Length: ").append(rewritten.size).append("\r\n")
                appendCors(sb)
                sb.append("Connection: close\r\n\r\n")
                out.write(sb.toString().toByteArray(Charsets.ISO_8859_1))
                out.flush()
                started = true
                if (!head) { out.write(rewritten); out.flush() }
                return
            }
            if (up.status !in 200..299) {
                sendError(out, if (up.status in 400..599) up.status else 502, "Upstream Error")
                return
            }
            val contentType = if (type.isNotEmpty()) type else guessAudioType(path)
            val partial = up.status == 206
            val sb = StringBuilder()
            sb.append(if (partial) "HTTP/1.1 206 Partial Content\r\n" else "HTTP/1.1 200 OK\r\n")
            sb.append("Content-Type: ").append(contentType).append("\r\n")
            appendCors(sb)
            val length = headers["content-length"]?.toLongOrNull()
            if (!up.chunked && length != null && length >= 0) sb.append("Content-Length: ").append(length).append("\r\n")
            headers["content-range"]?.let { if (partial) sb.append("Content-Range: ").append(it).append("\r\n") }
            headers["accept-ranges"]?.let { sb.append("Accept-Ranges: ").append(it).append("\r\n") }
            sb.append("Connection: close\r\n\r\n")
            out.write(sb.toString().toByteArray(Charsets.ISO_8859_1))
            out.flush()
            started = true
            if (!head) copyBody(up, out)
            out.flush()
        } catch (_: Exception) {
            if (!started) { try { sendError(out, 502, "Bad Gateway") } catch (_: Exception) {} }
        } finally {
            closeQuietly(upstream?.socket)
        }
    }

    private fun openUpstream(rawUrl: String, range: String?, userAgent: String?, referer: String?): Upstream {
        var current = rawUrl
        var redirects = 0
        while (true) {
            val url = URL(current)
            val protocol = url.protocol.lowercase()
            if (protocol != "http" && protocol != "https") throw IllegalArgumentException("scheme")
            val host = url.host
            if (host.isNullOrEmpty()) throw IllegalArgumentException("host")
            val port = if (url.port > 0) url.port else if (protocol == "https") 443 else 80
            val path = url.file.ifEmpty { "/" }
            val plain = Socket()
            try {
                plain.connect(InetSocketAddress(host, port), 6000)
                plain.soTimeout = 12000
                plain.tcpNoDelay = true
            } catch (e: Exception) {
                closeQuietly(plain)
                throw e
            }
            val socket: Socket = if (protocol == "https") {
                try {
                    val factory = SSLSocketFactory.getDefault() as SSLSocketFactory
                    val ssl = factory.createSocket(plain, host, port, true) as SSLSocket
                    ssl.soTimeout = 12000
                    ssl.startHandshake()
                    ssl
                } catch (e: Exception) {
                    closeQuietly(plain)
                    throw e
                }
            } else plain
            try {
                val out = BufferedOutputStream(socket.getOutputStream())
                val hostHeader = if ((protocol == "https" && port != 443) || (protocol == "http" && port != 80)) "$host:$port" else host
                val sb = StringBuilder()
                sb.append("GET ").append(path).append(" HTTP/1.1\r\n")
                sb.append("Host: ").append(hostHeader).append("\r\n")
                sb.append("User-Agent: ").append(cleanHeader(userAgent) ?: "Mozilla/5.0 (Linux; Android) RADIOPODCASTSFM/1.0").append("\r\n")
                sb.append("Accept: */*\r\n")
                sb.append("Accept-Encoding: identity\r\n")
                sb.append("Connection: close\r\n")
                sb.append("Icy-MetaData: 0\r\n")
                cleanHeader(referer)?.let { sb.append("Referer: ").append(it).append("\r\n") }
                cleanHeader(range)?.let { sb.append("Range: ").append(it).append("\r\n") }
                sb.append("\r\n")
                out.write(sb.toString().toByteArray(Charsets.ISO_8859_1))
                out.flush()
                val input = BufferedInputStream(socket.getInputStream())
                val statusLine = readLine(input) ?: throw IllegalStateException("empty response")
                val status = parseStatus(statusLine)
                val headers = LinkedHashMap<String, String>()
                while (true) {
                    val line = readLine(input) ?: break
                    if (line.isEmpty()) break
                    val idx = line.indexOf(':')
                    if (idx > 0) headers[line.substring(0, idx).trim().lowercase()] = line.substring(idx + 1).trim()
                }
                val location = headers["location"]
                if (status in 301..308 && status != 304 && !location.isNullOrBlank() && redirects < 5) {
                    closeQuietly(socket)
                    current = URL(URL(current), location).toString()
                    redirects++
                    continue
                }
                return Upstream(socket, input, status, headers, current)
            } catch (e: Exception) {
                closeQuietly(socket)
                throw e
            }
        }
    }

    private fun copyBody(up: Upstream, out: OutputStream) {
        val buf = ByteArray(16 * 1024)
        if (up.chunked) {
            while (true) {
                val sizeLine = readLine(up.input) ?: break
                val size = sizeLine.substringBefore(';').trim().toLongOrNull(16) ?: break
                if (size <= 0L) {
                    while (true) {
                        val trailer = readLine(up.input) ?: break
                        if (trailer.isEmpty()) break
                    }
                    break
                }
                var remaining = size
                while (remaining > 0) {
                    val n = up.input.read(buf, 0, minOf(buf.size.toLong(), remaining).toInt())
                    if (n < 0) return
                    out.write(buf, 0, n)
                    out.flush()
                    remaining -= n
                }
                readLine(up.input)
            }
        } else {
            while (true) {
                val n = up.input.read(buf)
                if (n < 0) break
                out.write(buf, 0, n)
                out.flush()
            }
        }
    }

    private fun readAllLimited(input: InputStream, chunked: Boolean, limit: Int): ByteArray {
        val out = ByteArrayOutputStream()
        val buf = ByteArray(16 * 1024)
        fun pump(length: Int) {
            var remaining = length
            while (remaining > 0 && out.size() < limit) {
                val n = input.read(buf, 0, minOf(buf.size, remaining, limit - out.size()))
                if (n < 0) return
                out.write(buf, 0, n)
                remaining -= n
            }
        }
        if (chunked) {
            while (out.size() < limit) {
                val sizeLine = readLine(input) ?: break
                val size = sizeLine.substringBefore(';').trim().toLongOrNull(16) ?: break
                if (size <= 0L) {
                    while (true) {
                        val trailer = readLine(input) ?: break
                        if (trailer.isEmpty()) break
                    }
                    break
                }
                pump(minOf(size, Int.MAX_VALUE.toLong()).toInt())
                readLine(input)
            }
        } else {
            while (out.size() < limit) {
                val n = input.read(buf, 0, minOf(buf.size, limit - out.size()))
                if (n < 0) break
                out.write(buf, 0, n)
            }
        }
        return out.toByteArray()
    }

    private fun rewritePlaylist(text: String, finalUrl: String): String {
        val prefix = base
        if (prefix.isEmpty()) return text
        val lines = text.replace("\r\n", "\n").replace('\r', '\n').split('\n')
        val uriAttr = Regex("URI=\"([^\"]+)\"")
        return lines.joinToString("\n") { line ->
            val trimmed = line.trim()
            when {
                trimmed.isEmpty() -> line
                trimmed.startsWith("#") -> uriAttr.replace(line) { match ->
                    val absolute = resolveUrl(finalUrl, match.groupValues[1])
                    if (absolute != null) "URI=\"${prefix}${encodeComponent(absolute)}\"" else match.value
                }
                else -> {
                    val absolute = resolveUrl(finalUrl, trimmed)
                    if (absolute != null) prefix + encodeComponent(absolute) else line
                }
            }
        }
    }

    private fun resolveUrl(baseUrl: String, ref: String): String? = try {
        val resolved = URL(URL(baseUrl), ref).toString()
        if (resolved.startsWith("http://") || resolved.startsWith("https://")) resolved else null
    } catch (e: Exception) { null }

    private fun encodeComponent(value: String): String {
        val sb = StringBuilder()
        for (b in value.toByteArray(Charsets.UTF_8)) {
            val c = b.toInt() and 0xFF
            val ch = c.toChar()
            if ((ch in 'A'..'Z') || (ch in 'a'..'z') || (ch in '0'..'9') || ch in "-_.!~*'()") {
                sb.append(ch)
            } else {
                sb.append('%').append("0123456789ABCDEF"[c shr 4]).append("0123456789ABCDEF"[c and 15])
            }
        }
        return sb.toString()
    }

    private fun queryParam(target: String, name: String): String? {
        val query = target.substringAfter('?', "")
        if (query.isEmpty()) return null
        for (pair in query.split('&')) {
            val idx = pair.indexOf('=')
            if (idx <= 0) continue
            val key = try { URLDecoder.decode(pair.substring(0, idx), "UTF-8") } catch (e: Exception) { continue }
            if (key == name) return try { URLDecoder.decode(pair.substring(idx + 1), "UTF-8") } catch (e: Exception) { null }
        }
        return null
    }

    private fun guessAudioType(path: String): String = when {
        path.endsWith(".aac") -> "audio/aac"
        path.endsWith(".ogg") || path.endsWith(".opus") -> "audio/ogg"
        path.endsWith(".m4a") -> "audio/mp4"
        path.endsWith(".mp3") -> "audio/mpeg"
        else -> "audio/mpeg"
    }

    private fun appendCors(sb: StringBuilder) {
        sb.append("Access-Control-Allow-Origin: *\r\n")
        sb.append("Access-Control-Allow-Methods: GET, HEAD, OPTIONS\r\n")
        sb.append("Access-Control-Allow-Headers: Range, Content-Type, Accept, Origin\r\n")
        sb.append("Access-Control-Expose-Headers: Content-Length, Content-Range, Accept-Ranges, Content-Type\r\n")
        sb.append("Cache-Control: no-store\r\n")
    }

    private fun sendPreflight(out: OutputStream) {
        val sb = StringBuilder()
        sb.append("HTTP/1.1 204 No Content\r\n")
        appendCors(sb)
        sb.append("Access-Control-Max-Age: 600\r\n")
        sb.append("Content-Length: 0\r\n")
        sb.append("Connection: close\r\n\r\n")
        out.write(sb.toString().toByteArray(Charsets.ISO_8859_1))
        out.flush()
    }

    private fun sendError(out: OutputStream, code: Int, message: String) {
        val body = (message.ifBlank { "Error" } + "\n").toByteArray(Charsets.UTF_8)
        val sb = StringBuilder()
        sb.append("HTTP/1.1 ").append(code).append(' ').append(message.ifBlank { "Error" }).append("\r\n")
        sb.append("Content-Type: text/plain; charset=utf-8\r\n")
        sb.append("Content-Length: ").append(body.size).append("\r\n")
        appendCors(sb)
        sb.append("Connection: close\r\n\r\n")
        out.write(sb.toString().toByteArray(Charsets.ISO_8859_1))
        out.write(body)
        out.flush()
    }

    private fun parseStatus(line: String): Int {
        val text = line.trim()
        if (text.startsWith("ICY", ignoreCase = true)) return 200
        val parts = text.split(' ', limit = 3)
        return if (parts.size >= 2) parts[1].toIntOrNull() ?: 0 else 0
    }

    private fun cleanHeader(value: String?): String? =
        value?.replace("\r", "")?.replace("\n", "")?.trim()?.takeIf { it.isNotEmpty() }

    private fun readLine(input: InputStream): String? {
        val out = ByteArrayOutputStream()
        while (out.size() < MAX_LINE) {
            val b = input.read()
            if (b < 0) {
                if (out.size() == 0) return null
                break
            }
            if (b == '\n'.code) break
            if (b != '\r'.code) out.write(b)
        }
        return out.toString("ISO-8859-1")
    }

    private fun randomToken(): String {
        val bytes = ByteArray(16)
        SecureRandom().nextBytes(bytes)
        val sb = StringBuilder(bytes.size * 2)
        for (b in bytes) {
            val value = b.toInt() and 0xFF
            sb.append("0123456789abcdef"[value shr 4]).append("0123456789abcdef"[value and 15])
        }
        return sb.toString()
    }

    private fun closeQuietly(socket: Socket?) {
        try { socket?.close() } catch (_: Exception) {}
    }

    private class Upstream(
        val socket: Socket,
        val input: BufferedInputStream,
        val status: Int,
        val headers: Map<String, String>,
        val finalUrl: String,
    ) {
        val chunked: Boolean get() = headers["transfer-encoding"]?.contains("chunked", ignoreCase = true) == true
    }
}
