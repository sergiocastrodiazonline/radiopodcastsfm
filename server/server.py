#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Proxy CORS ligero para «Mi Radio FM» (sin servidor de archivos estáticos; la app va aparte en Preact + Vite).

  · Solo biblioteca estándar (Python 3.8+). Sin pip, sin dependencias.
  · Proxy:  /proxy?url=<URL codificada>   (también /?url=…  y  /proxy/<URL codificada>)
        - Añade CORS (Range, Icy-MetaData, X-Final-Url, cabeceras icy-*…).
        - Entiende respuestas «ICY 200 OK» de Shoutcast/Icecast antiguos.
        - Sigue redirecciones y devuelve la URL final en X-Final-Url.
        - Reescribe las listas HLS (.m3u8) para que sus segmentos también pasen por el proxy.
        - Aplica el User-Agent y Referer de #EXTVLCOPT a toda la cadena HLS, también en reproducción nativa.
        - Soporta Range y retransmisión en directo sin cargarlo todo en memoria.
        - Quita cabeceras que rompen la reproducción en un navegador (CSP, X-Frame-Options, cookies…).
  · Endpoint de detección: /__localproxy

Uso:
    python server.py                 # http://0.0.0.0:8000
    python server.py --local         # solo este equipo (127.0.0.1)
    python server.py -p 8787         # otro puerto
    python server.py --cert c.pem --key k.pem   # HTTPS (p. ej. con mkcert)
"""
import argparse
import gzip
import hashlib
import http.client
import ipaddress
import json
import re
import socket
import ssl
import sys
import threading
import time
import zlib
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import quote, unquote, urljoin, urlsplit

VERSION = '1.2-stream-headers'
UA = ('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) '
      'Chrome/124.0.0.0 Safari/537.36')
MAX_REDIRECTS = 8
MAX_PLAYLIST = 8 * 1024 * 1024        # listas .m3u8 / .m3u que se reescriben en memoria
CONNECT_TIMEOUT = 15
READ_TIMEOUT = 40
CHUNK = 64 * 1024
CONTEXT_TTL = 15 * 60
CONTEXT_MAX = 256
CONTEXTS = {}
CONTEXT_LOCK = threading.Lock()

DISCONNECT_ERRORS = (
    BrokenPipeError,
    ConnectionResetError,
    ConnectionAbortedError,
    socket.timeout,
    ssl.SSLError,
)

HOP = {'connection', 'keep-alive', 'proxy-authenticate', 'proxy-authorization', 'te', 'trailer',
       'trailers', 'transfer-encoding', 'upgrade', 'proxy-connection'}
DROP = HOP | {
    'content-security-policy', 'content-security-policy-report-only', 'x-frame-options', 'set-cookie',
    'set-cookie2', 'strict-transport-security', 'x-content-type-options', 'alt-svc', 'report-to', 'nel',
    'cross-origin-opener-policy', 'cross-origin-embedder-policy', 'cross-origin-resource-policy',
    'permissions-policy', 'link', 'public-key-pins', 'clear-site-data',
}
BASE_EXPOSE = ['Content-Length', 'Content-Range', 'Content-Type', 'Accept-Ranges', 'Content-Disposition',
               'Last-Modified', 'ETag', 'X-Final-Url', 'X-Proxy-Context', 'icy-name', 'icy-genre', 'icy-url', 'icy-br',
               'icy-metaint', 'icy-description', 'icy-pub', 'icy-notice1', 'icy-notice2']


# ───────────────────────── red: ICY, conexiones fijadas a una IP ya validada ─────────────────────────
class ICYResponse(http.client.HTTPResponse):
    """Acepta «ICY 200 OK» (Shoutcast v1) además de «HTTP/1.x»."""

    def _read_status(self):
        line = str(self.fp.readline(http.client._MAXLINE + 1), 'iso-8859-1')
        if len(line) > http.client._MAXLINE:
            raise http.client.LineTooLong('status line')
        if not line:
            raise http.client.RemoteDisconnected('Remote end closed connection without response')
        parts = line.split(None, 2)
        if len(parts) < 2:
            raise http.client.BadStatusLine(line)
        version, status = parts[0], parts[1]
        reason = parts[2].strip() if len(parts) > 2 else ''
        if version.upper().startswith('ICY'):
            version = 'HTTP/1.0'
        elif not version.startswith('HTTP/'):
            raise http.client.BadStatusLine(line)
        try:
            status = int(status)
        except ValueError:
            raise http.client.BadStatusLine(line)
        if status < 100 or status > 999:
            raise http.client.BadStatusLine(line)
        return version, status, reason


class PinnedHTTPConnection(http.client.HTTPConnection):
    response_class = ICYResponse

    def __init__(self, host, port, ip, timeout):
        super().__init__(host, port, timeout=timeout)
        self._ip = ip

    def connect(self):
        self.sock = socket.create_connection((self._ip, self.port), self.timeout)
        try:
            self.sock.setsockopt(socket.IPPROTO_TCP, socket.TCP_NODELAY, 1)
        except OSError:
            pass


class PinnedHTTPSConnection(http.client.HTTPSConnection):
    response_class = ICYResponse

    def __init__(self, host, port, ip, timeout, context):
        super().__init__(host, port, timeout=timeout, context=context)
        self._ip = ip

    def connect(self):
        sock = socket.create_connection((self._ip, self.port), self.timeout)
        try:
            sock.setsockopt(socket.IPPROTO_TCP, socket.TCP_NODELAY, 1)
        except OSError:
            pass
        self.sock = self._context.wrap_socket(sock, server_hostname=self.host)


class ProxyError(Exception):
    def __init__(self, status, msg):
        super().__init__(msg)
        self.status, self.msg = status, msg


def is_private_ip(ip):
    a = ipaddress.ip_address(ip.split('%')[0])
    if getattr(a, 'ipv4_mapped', None):
        a = a.ipv4_mapped
    return (a.is_private or a.is_loopback or a.is_link_local or a.is_multicast or a.is_reserved
            or a.is_unspecified)


def resolve(host, port, allow_private):
    """Resuelve el host UNA vez y descarta direcciones internas (anti-SSRF); la conexión se fija a esa IP."""
    try:
        infos = socket.getaddrinfo(host, port, type=socket.SOCK_STREAM)
    except socket.gaierror as e:
        raise ProxyError(502, 'No se pudo resolver %s (%s)' % (host, e))
    ips = []
    for info in infos:
        ip = info[4][0]
        if ip not in ips:
            ips.append(ip)
    if not allow_private:
        pub = [ip for ip in ips if not is_private_ip(ip)]
        if not pub:
            raise ProxyError(403, 'Destino interno bloqueado (usa --allow-private para permitir la red local)')
        ips = pub
    ips.sort(key=lambda x: ':' in x)
    return ips


def open_upstream(url, method, headers, cfg):
    """Abre la URL (siguiendo redirecciones a mano y validando cada salto). Devuelve (resp, conn, url_final)."""
    for _ in range(MAX_REDIRECTS + 1):
        sp = urlsplit(url)
        if sp.scheme not in ('http', 'https') or not sp.hostname:
            raise ProxyError(400, 'Solo se admiten direcciones http:// o https://')
        https = sp.scheme == 'https'
        port = sp.port or (443 if https else 80)
        ips = resolve(sp.hostname, port, cfg.allow_private)
        path = (sp.path or '/') + ('?' + sp.query if sp.query else '')
        last = None
        resp = conn = None
        for ip in ips:
            conn = (PinnedHTTPSConnection(sp.hostname, port, ip, CONNECT_TIMEOUT, cfg.tls_ctx) if https
                    else PinnedHTTPConnection(sp.hostname, port, ip, CONNECT_TIMEOUT))
            try:
                conn.request(method, path, headers=headers)
                if conn.sock:
                    conn.sock.settimeout(READ_TIMEOUT)
                resp = conn.getresponse()
                break
            except (OSError, http.client.HTTPException, ssl.SSLError) as e:
                last = e
                conn.close()
                resp = None
        if resp is None:
            raise ProxyError(502, 'No se pudo conectar con %s: %s' % (sp.hostname, last))
        loc = resp.getheader('Location')
        if resp.status in (301, 302, 303, 307, 308) and loc:
            conn.close()
            url = urljoin(url, loc)
            continue
        return resp, conn, url
    raise ProxyError(502, 'Demasiadas redirecciones')


def save_context(client, headers):
    """Mantiene las cabeceras M3U para las peticiones HLS nativas, que no admiten cabeceras propias."""
    raw = client + '\0' + '\0'.join(k + '=' + headers[k] for k in sorted(headers))
    token = hashlib.sha256(raw.encode('utf-8')).hexdigest()[:32]
    now = time.time()
    with CONTEXT_LOCK:
        for key, value in list(CONTEXTS.items()):
            if value[0] <= now:
                del CONTEXTS[key]
        if token not in CONTEXTS and len(CONTEXTS) >= CONTEXT_MAX:
            oldest = min(CONTEXTS, key=lambda key: CONTEXTS[key][0])
            del CONTEXTS[oldest]
        CONTEXTS[token] = (now + CONTEXT_TTL, client, dict(headers))
    return token


def load_context(token, client):
    if not token:
        return {}
    with CONTEXT_LOCK:
        value = CONTEXTS.get(token)
        if not value or value[1] != client:
            return {}
        if value[0] <= time.time():
            del CONTEXTS[token]
            return {}
        CONTEXTS[token] = (time.time() + CONTEXT_TTL, client, value[2])
        return dict(value[2])


def header_safe(v):
    return quote(v, safe="!#$%&'()*+,/:;=?@[]~-._")


# ───────────────────────── proxy ─────────────────────────
class Handler(BaseHTTPRequestHandler):
    protocol_version = 'HTTP/1.1'
    server_version = 'MiRadioFM-Proxy/' + VERSION
    sys_version = ''

    @property
    def cfg(self):
        return self.server.cfg

    def log_message(self, fmt, *args):
        if self.cfg.verbose:
            sys.stderr.write('%s - %s\n' % (self.address_string(), fmt % args))

    def log_disconnect(self, where, exc):
        self.close_connection = True
        if self.cfg.verbose:
            sys.stderr.write('[salida] %s en %s: %s\n' % (self.client_address, where, exc))

    def finish(self):
        try:
            super().finish()
        except (DISCONNECT_ERRORS, OSError):
            self.close_connection = True

    def cors(self, expose=None):
        req_h = self.headers.get('Access-Control-Request-Headers')
        return [
            ('Access-Control-Allow-Origin', '*'),
            ('Access-Control-Allow-Methods', 'GET, HEAD, OPTIONS'),
            ('Access-Control-Allow-Headers', req_h or 'Range, Icy-MetaData, Accept, Accept-Language, Content-Type, X-Proxy-User-Agent, X-Proxy-Referer'),
            ('Access-Control-Expose-Headers', ', '.join(expose or BASE_EXPOSE)),
            ('Access-Control-Allow-Private-Network', 'true'),
            ('Access-Control-Max-Age', '86400'),
            ('Cross-Origin-Resource-Policy', 'cross-origin'),
            ('Timing-Allow-Origin', '*'),
            ('Vary', 'Origin'),
        ]

    def send_text(self, status, text, ctype='text/plain; charset=utf-8', extra=()):
        body = text.encode('utf-8') if isinstance(text, str) else text
        self.send_response(status)
        self.send_header('Content-Type', ctype)
        self.send_header('Content-Length', str(len(body)))
        self.send_header('Cache-Control', 'no-store')
        for k, v in self.cors():
            self.send_header(k, v)
        for k, v in extra:
            self.send_header(k, v)
        self.end_headers()
        if self.command != 'HEAD':
            self.wfile.write(body)

    def do_OPTIONS(self):
        self.send_response(204)
        self.send_header('Content-Length', '0')
        for k, v in self.cors():
            self.send_header(k, v)
        self.end_headers()

    def do_HEAD(self):
        self.route()

    def do_GET(self):
        self.route()

    def do_POST(self):
        self.send_text(405, 'Método no permitido', extra=[('Allow', 'GET, HEAD, OPTIONS')])

    do_PUT = do_DELETE = do_PATCH = do_POST

    def route(self):
        try:
            sp = urlsplit(self.path)
            path = unquote(sp.path)
            if path == '/__localproxy':
                return self.send_text(
                    200,
                    json.dumps({'ok': True, 'proxy': '/proxy?url=', 'version': VERSION}),
                    'application/json; charset=utf-8',
                )
            if path in ('/proxy', '/proxy/') or (path == '/' and re.search(r'(^|&)url=', sp.query)):
                m = re.search(r'(?:^|&)url=(.*)$', sp.query)
                raw = m.group(1) if m else ''
                target = raw if re.match(r'(?i)https?://', raw) else unquote(raw)
                return self.proxy(target)
            if self.path.startswith('/proxy/'):
                target = unquote(self.path[len('/proxy/'):])
                target = re.sub(r'(?i)^(https?):/+', lambda mm: mm.group(1).lower() + '://', target)
                return self.proxy(target)
            return self.send_text(404, 'Usa /proxy?url=https://… (servidor solo de proxy)')
        except DISCONNECT_ERRORS as e:
            self.log_disconnect('route', e)
        except ProxyError as e:
            try:
                self.send_text(e.status, e.msg)
            except (DISCONNECT_ERRORS, OSError) as io_err:
                self.log_disconnect('proxy_error', io_err)
        except Exception as e:  # noqa: BLE001
            sys.stderr.write('[error] %s desde %s: %s\n' % (type(e).__name__, self.client_address, e))
            try:
                self.send_text(500, 'Error interno: %s' % e)
            except (DISCONNECT_ERRORS, OSError):
                pass
            self.close_connection = True

    def proxy(self, target):
        if not re.match(r'(?i)^https?://', target or ''):
            raise ProxyError(400, 'Falta ?url=https://…')
        context = ''
        marker = re.search(r'[?&]_mi_radio_ctx=([^&]*)$', target)
        if marker:
            context = unquote(marker.group(1))
            target = target[:marker.start()]
        if not re.match(r'(?i)^https?://', target or ''):
            raise ProxyError(400, 'Falta ?url=https://…')
        host_hdr = (self.headers.get('Host') or '').lower()
        if urlsplit(target).netloc.lower() == host_hdr:
            raise ProxyError(400, 'El proxy no puede apuntarse a sí mismo')
        overrides = load_context(context, self.client_address[0])
        ua = (self.headers.get('X-Proxy-User-Agent') or '').strip()
        ref = (self.headers.get('X-Proxy-Referer') or '').strip()
        if ua:
            overrides['User-Agent'] = ua[:1024]
        if re.match(r'(?i)^https?://', ref):
            overrides['Referer'] = ref[:4096]
        self.proxy_context = save_context(self.client_address[0], overrides) if overrides else ''
        hdrs = {'User-Agent': UA, 'Accept': self.headers.get('Accept') or '*/*', 'Accept-Encoding': 'identity'}
        hdrs.update(overrides)
        for k in ('Range', 'Icy-MetaData'):
            v = self.headers.get(k)
            if v:
                hdrs[k] = v
        if not self.cfg.slots.acquire(timeout=5):
            raise ProxyError(503, 'Demasiadas conexiones simultáneas')
        conn = None
        try:
            resp, conn, final = open_upstream(target, 'HEAD' if self.command == 'HEAD' else 'GET', hdrs, self.cfg)
            self.relay(resp, final)
        finally:
            if conn:
                conn.close()
            self.cfg.slots.release()

    def relay(self, resp, final):
        head = self.command == 'HEAD'
        ctype = resp.getheader('Content-Type', '') or ''
        enc = (resp.getheader('Content-Encoding', '') or '').lower()
        path_final = urlsplit(final).path
        is_pl = (re.search(r'mpegurl', ctype, re.I) or re.search(r'\.m3u8?$', path_final, re.I)) \
            and resp.status in (200, 203) and not head
        out = [(k, v) for k, v in resp.getheaders() if k.lower() not in DROP and not k.lower().startswith('access-control-')]
        expose = list(BASE_EXPOSE)
        for k, _ in out:
            if k.lower() not in [e.lower() for e in expose]:
                expose.append(k)
        prefix = b''
        if is_pl:
            body = resp.read(MAX_PLAYLIST + 1)
            if len(body) <= MAX_PLAYLIST:
                body = self.rewrite_playlist(body, enc, final)
                out = [(k, v) for k, v in out if k.lower() not in ('content-length', 'content-encoding', 'content-range')]
                return self.send_proxied_response(resp.status, resp.reason, out, expose, final, body=body)
            prefix = body
        length = resp.getheader('Content-Length')
        te = (resp.getheader('Transfer-Encoding', '') or '').lower()
        known = length is not None and 'chunked' not in te
        self.send_response(resp.status, resp.reason)
        for k, v in out:
            if k.lower() == 'content-length':
                continue
            self.send_header(k, v)
        for k, v in self.cors(expose):
            self.send_header(k, v)
        self.send_header('X-Final-Url', header_safe(final))
        if known:
            self.send_header('Content-Length', length)
        else:
            self.send_header('Connection', 'close')
            self.close_connection = True
        self.end_headers()
        if head or resp.status in (204, 304):
            return
        try:
            if prefix:
                self.wfile.write(prefix)
            while True:
                chunk = resp.read1(CHUNK) if hasattr(resp, 'read1') else resp.read(CHUNK)
                if not chunk:
                    break
                self.wfile.write(chunk)
        except (DISCONNECT_ERRORS, OSError) as e:
            self.log_disconnect('relay', e)
        except http.client.HTTPException as e:
            self.log_disconnect('relay_http', e)

    def send_proxied_response(self, status, reason, out, expose, final, body=b''):
        self.send_response(status, reason)
        for k, v in out:
            self.send_header(k, v)
        for k, v in self.cors(expose):
            self.send_header(k, v)
        self.send_header('X-Final-Url', header_safe(final))
        if self.proxy_context:
            self.send_header('X-Proxy-Context', self.proxy_context)
        self.send_header('Content-Length', str(len(body)))
        self.end_headers()
        if self.command != 'HEAD':
            self.wfile.write(body)

    def rewrite_playlist(self, raw, enc, base):
        try:
            if enc == 'gzip':
                raw = gzip.decompress(raw)
            elif enc == 'deflate':
                raw = zlib.decompress(raw)
        except Exception:  # noqa: BLE001
            return raw
        text = raw.decode('utf-8', 'replace')
        if '#EXT-X-' not in text:
            return raw
        scheme = 'https' if isinstance(self.connection, ssl.SSLSocket) else 'http'
        px = '%s://%s/proxy?url=' % (scheme, self.headers.get('Host') or 'localhost')

        def wrap(u):
            url = px + quote(urljoin(base, u.strip()), safe='')
            if self.proxy_context:
                url += '&_mi_radio_ctx=' + self.proxy_context
            return url

        out = []
        for line in text.splitlines():
            s = line.strip()
            if not s:
                out.append(line)
            elif s.startswith('#'):
                out.append(re.sub(r'URI="([^"]+)"', lambda m: 'URI="%s"' % wrap(m.group(1)), line))
            else:
                out.append(wrap(s))
        return ('\n'.join(out) + '\n').encode('utf-8')


class Server(ThreadingHTTPServer):
    daemon_threads = True
    request_queue_size = 128
    allow_reuse_address = True

    def handle_error(self, request, client_address):
        exc = sys.exc_info()[1]
        if isinstance(exc, DISCONNECT_ERRORS):
            return
        sys.stderr.write('[error] %s desde %s: %s\n' % (type(exc).__name__, client_address, exc))


def lan_ip():
    s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    try:
        s.connect(('10.255.255.255', 1))
        return s.getsockname()[0]
    except OSError:
        return None
    finally:
        s.close()


def main():
    ap = argparse.ArgumentParser(description='Proxy CORS para Mi Radio FM (sin archivos estáticos)')
    ap.add_argument('-p', '--port', type=int, default=8000, help='puerto (8000)')
    ap.add_argument('--host', default='0.0.0.0', help='interfaz (0.0.0.0 = toda la red local)')
    ap.add_argument('--local', action='store_true', help='solo este equipo (equivale a --host 127.0.0.1)')
    ap.add_argument('--allow-private', action='store_true', help='permitir que el proxy llegue a IPs de tu red local (por defecto, bloqueado)')
    ap.add_argument('--insecure', action='store_true', help='no verificar certificados HTTPS de los servidores remotos')
    ap.add_argument('--cert', help='certificado PEM para servir por HTTPS')
    ap.add_argument('--key', help='clave privada PEM para servir por HTTPS')
    ap.add_argument('--max-conn', type=int, default=96, help='conexiones de proxy simultáneas (96)')
    ap.add_argument('-v', '--verbose', action='store_true', help='mostrar cada petición')
    a = ap.parse_args()

    try:
        sys.stdout.reconfigure(encoding='utf-8', errors='replace')
        sys.stderr.reconfigure(encoding='utf-8', errors='replace')
    except Exception:  # noqa: BLE001
        pass

    if a.local:
        a.host = '127.0.0.1'
    a.tls_ctx = ssl.create_default_context()
    if a.insecure:
        a.tls_ctx.check_hostname = False
        a.tls_ctx.verify_mode = ssl.CERT_NONE
    a.slots = threading.BoundedSemaphore(max(4, a.max_conn))

    try:
        srv = Server((a.host, a.port), Handler)
    except OSError as e:
        sys.exit('No se pudo abrir %s:%d (%s). Prueba con otro puerto: python server.py -p 8001' % (a.host, a.port, e))
    srv.cfg = a
    scheme = 'http'
    if a.cert:
        ctx = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
        ctx.load_cert_chain(a.cert, a.key)
        srv.socket = ctx.wrap_socket(srv.socket, server_side=True, do_handshake_on_connect=False)
        scheme = 'https'

    ip = lan_ip() if a.host in ('0.0.0.0', '::') else None
    print('\n  Mi Radio FM · proxy CORS %s (sin estáticos)' % VERSION)
    print('  Este equipo : %s://localhost:%d/proxy?url=' % (scheme, a.port))
    if ip:
        print('  Móvil / iPad (misma wifi) : %s://%s:%d/proxy?url=' % (scheme, ip, a.port))
    print('  Detección   : %s://localhost:%d/__localproxy' % (scheme, a.port))
    if a.host != '127.0.0.1':
        print('  Aviso: cualquier dispositivo de tu red puede usar el proxy (las IPs internas están %s).' % ('PERMITIDAS' if a.allow_private else 'bloqueadas'))
    print('  Ctrl+C para parar\n')
    try:
        srv.serve_forever(poll_interval=0.5)
    except KeyboardInterrupt:
        print('\n  Servidor detenido.')
    finally:
        srv.server_close()


if __name__ == '__main__':
    main()