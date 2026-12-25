import { IDB } from './storage.js';

const PREFIX = 'image-cache:';
const MAX_AGE = 30 * 864e5;
const memory = new Map();
const pending = new Map();
const elements = new WeakMap();
const generations = new Map();

const remoteUrl = value => /^https?:\/\//i.test(String(value || ''));
const keyFor = (kind, url) => `${PREFIX}${kind}:${url}`;

function remember(key, record) {
  if (!record?.blob || Date.now() - record.t > MAX_AGE) {
    if (record) IDB.del(key);
    return '';
  }
  if (!memory.has(key)) {
    if (memory.size >= 160) {
      const oldest = memory.keys().next().value;
      URL.revokeObjectURL(memory.get(oldest));
      memory.delete(oldest);
    }
    memory.set(key, URL.createObjectURL(record.blob));
  }
  return memory.get(key);
}

/** Reutiliza blobs ya guardados; solo descarga imágenes del mismo origen para no provocar errores CORS. */
export function cacheImage(url, kind = 'radio') {
  if (!remoteUrl(url)) return Promise.resolve(url || '');
  const key = keyFor(kind, url);
  if (memory.has(key)) return Promise.resolve(memory.get(key));
  if (pending.has(key)) return pending.get(key);
  const generation = generations.get(kind) || 0;
  const current = () => (generations.get(kind) || 0) === generation;
  const task = (async () => {
    const saved = await IDB.get(key);
    if (!current()) return url;
    const hit = remember(key, saved);
    if (hit) return hit;
    let sameOrigin = false;
    try { sameOrigin = new URL(url).origin === window.location.origin; } catch { return url; }
    // Un <img> puede mostrar recursos remotos sin CORS; leer sus bytes con fetch no.
    // Conservar la URL original evita los avisos de red sin bloquear la carátula.
    if (!sameOrigin) return url;
    try {
      const response = await fetch(url, { credentials: 'same-origin' });
      if (!response.ok || !current()) return url;
      const blob = await response.blob();
      if (!blob.size || !/^image\//i.test(blob.type) || !current()) return url;
      const record = { blob, t: Date.now(), kind, url };
      await IDB.set(key, record);
      return current() ? remember(key, record) || url : url;
    } catch { return url; }
  })().finally(() => pending.delete(key));
  pending.set(key, task);
  return task;
}

function kindOf(img) {
  if (img.matches('.npart,.npth,[data-album-art]') || img.closest('#np')) return 'album';
  return 'radio';
}

function prime(img) {
  const url = img.currentSrc || img.src;
  if (!remoteUrl(url)) return;
  const kind = img.dataset.imageKind || kindOf(img);
  const previous = elements.get(img);
  if (previous?.url === url && previous.kind === kind) return;
  elements.set(img, { url, kind });
  cacheImage(url, kind).then(cached => {
    if (cached && cached !== url && elements.get(img)?.url === url && img.isConnected) img.src = cached;
  });
}

/** También cubre imágenes insertadas por el runtime, mapas y nuevas portadas detectadas. */
export function installImageCache(root = document) {
  const scan = node => {
    if (node instanceof HTMLImageElement) prime(node);
    node.querySelectorAll?.('img[src]').forEach(prime);
  };
  scan(root);
  const observer = new MutationObserver(records => {
    for (const record of records) {
      if (record.type === 'attributes') prime(record.target);
      else record.addedNodes.forEach(scan);
    }
  });
  observer.observe(root, { subtree: true, childList: true, attributes: true, attributeFilter: ['src'] });
  return () => observer.disconnect();
}

/** Libera de la caché interna las imágenes de un tipo concreto (por ejemplo, portadas de una vista). */
export async function releaseImageKind(kind) {
  const prefix = keyFor(kind, '');
  generations.set(kind, (generations.get(kind) || 0) + 1);
  for (const key of [...pending.keys()]) if (key.startsWith(prefix)) pending.delete(key);
  for (const [key, url] of memory) {
    if (!key.startsWith(prefix)) continue;
    URL.revokeObjectURL(url);
    memory.delete(key);
  }
  try {
    const db = await IDB.open();
    await new Promise((resolve, reject) => {
      const tx = db.transaction('kv', 'readwrite');
      const request = tx.objectStore('kv').openCursor();
      request.onsuccess = () => {
        const cursor = request.result;
        if (!cursor) return;
        if (String(cursor.key).startsWith(prefix)) cursor.delete();
        cursor.continue();
      };
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error);
    });
  } catch {}
}

export async function clearImageCache() {
  for (const url of memory.values()) URL.revokeObjectURL(url);
  memory.clear();
  const db = await IDB.open();
  await new Promise((resolve, reject) => {
    const tx = db.transaction('kv', 'readwrite');
    const request = tx.objectStore('kv').openCursor();
    request.onsuccess = () => {
      const cursor = request.result;
      if (!cursor) return;
      if (String(cursor.key).startsWith(PREFIX)) cursor.delete();
      cursor.continue();
    };
    tx.oncomplete = resolve;
    tx.onerror = () => reject(tx.error);
  });
}
