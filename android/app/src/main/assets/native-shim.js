/*
 * Puente para la web dentro de la app Android (se inyecta al terminar de cargar la página).
 * Un WebView no guarda por sí solo <a download href="blob:...">, no tiene navigator.share
 * y puede no tener portapapeles asíncrono: aquí se conectan con window.AndroidRadio.
 */
(function () {
  var bridge = window.AndroidRadio;
  if (!bridge || window.__miRadioNativeShim) return;
  window.__miRadioNativeShim = true;

  function base64(bytes) {
    var out = '';
    var step = 0x8000;
    var parts = [];
    for (var i = 0; i < bytes.length; i += step) {
      parts.push(String.fromCharCode.apply(null, bytes.subarray(i, i + step)));
      if (out.length + parts[parts.length - 1].length > 0x100000) {
        out += parts.join('');
        parts = [];
      }
    }
    out += parts.join('');
    return btoa(out);
  }

  function cleanName(name) {
    var s = String(name || '').replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 180);
    return s || 'archivo';
  }

  function nameFromUrl(href) {
    try {
      var u = href.indexOf('data:') === 0 ? '' : new URL(href, document.baseURI).pathname;
      var n = decodeURIComponent((u.split('/').pop() || '').trim());
      return n || 'archivo';
    } catch (e) { return 'archivo'; }
  }

  async function sendBlob(href, filename) {
    if (!href) return false;
    var name = cleanName(filename || nameFromUrl(href));
    var id = -1;
    try {
      var res = await fetch(href);
      var blob = await res.blob();
      var type = blob.type || res.headers.get('content-type') || 'application/octet-stream';
      id = Number(bridge.saveStart(name, type));
      if (!(id >= 0)) throw new Error('saveStart');
      var CHUNK = 512 * 1024;
      var buf = new Uint8Array(CHUNK);
      var len = 0;
      if (blob.stream && blob.stream().getReader) {
        var reader = blob.stream().getReader();
        for (;;) {
          var r = await reader.read();
          if (r.done) break;
          var v = r.value;
          var pos = 0;
          while (pos < v.length) {
            var take = Math.min(CHUNK - len, v.length - pos);
            buf.set(v.subarray(pos, pos + take), len);
            len += take; pos += take;
            if (len === CHUNK) {
              if (!bridge.saveChunk(id, base64(buf))) throw new Error('saveChunk');
              len = 0;
            }
          }
        }
      } else {
        var all = new Uint8Array(await blob.arrayBuffer());
        for (var i = 0; i < all.length; i += CHUNK) {
          if (!bridge.saveChunk(id, base64(all.subarray(i, Math.min(all.length, i + CHUNK))))) throw new Error('saveChunk');
        }
      }
      if (len > 0) {
        if (!bridge.saveChunk(id, base64(buf.subarray(0, len)))) throw new Error('saveChunk');
      }
      return !!bridge.saveEnd(id);
    } catch (e) {
      try { if (id >= 0) bridge.saveCancel(id); } catch (e2) { }
      return false;
    }
  }
  window.__miRadioSave = sendBlob;

  function closePopup(title, text) {
    try {
      if (window.Swal && typeof window.Swal.fire === 'function') {
        window.Swal.fire({ icon: 'info', title: title, text: text, confirmButtonText: 'OK' });
        return;
      }
    } catch (e) { }
    try { if (typeof window.toast === 'function') { window.toast(text); return; } } catch (e) { }
    try { window.alert(text); } catch (e) { }
  }

  // Intercepta cualquier descarga de la web: <a download href="blob:|data:|http(s)://">
  function handleDownload(a) {
    if (!a || !a.hasAttribute) return false;
    if (!a.hasAttribute('download')) return false;
    var href = a.href || a.getAttribute('href') || '';
    if (!href) return false;
    var download = a.getAttribute('download') || '';
    if (href.indexOf('blob:') === 0 || href.indexOf('data:') === 0) {
      sendBlob(href, download || nameFromUrl(href)).then(function (ok) {
        if (!ok) closePopup('No se pudo guardar', 'Inténtalo de nuevo.');
      });
      return true;
    }
    if (href.indexOf('http://') === 0 || href.indexOf('https://') === 0) {
      bridge.downloadUrl(href, download || nameFromUrl(href), '');
      return true;
    }
    return false;
  }

  // 1) Clics reales del usuario (fase de captura para adelantarse al navegador)
  document.addEventListener('click', function (e) {
    var t = e.target;
    var a = t && t.closest ? t.closest('a[download]') : null;
    if (!a) return;
    if (handleDownload(a)) {
      e.preventDefault();
      e.stopPropagation();
    }
  }, true);

  // 2) Descargas por código: a.click() / a.dispatchEvent(new MouseEvent('click'))
  var nativeClick = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function () {
    if (handleDownload(this)) return;
    return nativeClick.apply(this, arguments);
  };
  var nativeDispatch = EventTarget.prototype.dispatchEvent;
  EventTarget.prototype.dispatchEvent = function (ev) {
    if (ev && ev.type === 'click' && this instanceof HTMLAnchorElement && this.hasAttribute('download')) {
      if (handleDownload(this)) return false;
    }
    return nativeDispatch.apply(this, arguments);
  };

  // Compartir: usar el selector nativo de Android en lugar de abrir enlaces externos
  function shareData(data) {
    var title = data && data.title ? String(data.title) : '';
    var text = data && data.text ? String(data.text) : '';
    var url = data && data.url ? String(data.url) : '';
    try { bridge.share(title, text, url); } catch (e) { }
    return Promise.resolve();
  }
  try {
    if (!navigator.share || !navigator.share.length) {
      Object.defineProperty(navigator, 'share', { configurable: true, value: shareData });
      Object.defineProperty(Navigator.prototype, 'share', { configurable: true, value: shareData });
    }
    Object.defineProperty(navigator, 'canShare', { configurable: true, value: function () { return true; } });
  } catch (e) { }

  // Portapapeles: usar el nativo si el API asíncrono no existe o falla
  function nativeCopy(text) {
    try { return !!bridge.copy(String(text)); } catch (e) { return false; }
  }
  try {
    if (!navigator.clipboard || !navigator.clipboard.writeText) {
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: {
          writeText: function (text) {
            return nativeCopy(text) ? Promise.resolve() : Promise.reject(new Error('copy'));
          }
        }
      });
    } else {
      var origWrite = navigator.clipboard.writeText.bind(navigator.clipboard);
      navigator.clipboard.writeText = function (text) {
        return origWrite(text).catch(function () {
          if (!nativeCopy(text)) throw new Error('copy');
        });
      };
    }
  } catch (e) { }
})();
