const loaders = {
  async hls() {
    const module = await import('hls.js');
    globalThis.Hls = module.default || module;
    return globalThis.Hls;
  },
  async mpegts() {
    const module = await import('mpegts.js');
    globalThis.mpegts = module.default || module;
    return globalThis.mpegts;
  },
  async qrcode() {
    const module = await import('qrcode-generator');
    globalThis.qrcode = module.default || module;
    return globalThis.qrcode;
  },
};

const pending = new Map();

function loadOnce(key, loader) {
  if (!pending.has(key)) {
    pending.set(key, loader().catch((error) => {
      pending.delete(key);
      throw error;
    }));
  }
  return pending.get(key);
}

export function ensureHls() {
  return globalThis.Hls ? Promise.resolve(globalThis.Hls) : loadOnce('hls', loaders.hls);
}

export function ensureMpegts() {
  return globalThis.mpegts ? Promise.resolve(globalThis.mpegts) : loadOnce('mpegts', loaders.mpegts);
}

export function ensureQrcode() {
  return globalThis.qrcode ? Promise.resolve(globalThis.qrcode) : loadOnce('qrcode', loaders.qrcode);
}

const legacyUrls = new Map([
  ['https://cdn.jsdelivr.net/npm/hls.js@1.5.17/dist/hls.min.js', ensureHls],
  ['https://cdn.jsdelivr.net/npm/mpegts.js@1.7.3/dist/mpegts.js', ensureMpegts],
  ['https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.js', ensureQrcode],
]);

// Adaptador temporal para las llamadas heredadas: ya no inserta scripts de terceros.
export function ensureVendor(url) {
  const loader = legacyUrls.get(url);
  if (!loader) return Promise.reject(new Error(`Librería no registrada: ${url}`));
  return loader();
}
