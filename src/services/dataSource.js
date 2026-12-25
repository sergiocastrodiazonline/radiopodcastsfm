/* Resolución de los Parquet de datos: primero se busca el archivo en data/
   (junto a la web publicada) y, si no está, se carga desde Hugging Face
   (dataset Sercadi/podcastsindex). Las URLs resueltas se guardan en memoria. */

export const HF_DATASET = 'Sercadi/podcastsindex';
export const HF_BASE = `https://huggingface.co/datasets/${HF_DATASET}/resolve/main/`;
const HF_TREE = `https://huggingface.co/api/datasets/${HF_DATASET}/tree/main`;

let hfListPromise = null;

/** Lista de archivos publicados en el dataset de Hugging Face: [{ name, size }] */
export function hfList() {
  if (!hfListPromise) {
    hfListPromise = (async () => {
      try {
        const response = await fetch(HF_TREE, { cache: 'no-store' });
        if (!response.ok) return [];
        const json = await response.json();
        return (Array.isArray(json) ? json : [])
          .filter(item => item && item.type === 'file' && typeof item.path === 'string' && !item.path.includes('/'))
          .map(item => ({ name: item.path, size: Number(item.size) || 0 }));
      } catch {
        return [];
      }
    })().then(list => {
      if (!list.length) hfListPromise = null;
      return list;
    });
  }
  return hfListPromise;
}

export function hfFileUrl(name) {
  return HF_BASE + String(name || '').split('/').map(encodeURIComponent).join('/');
}

function localDataUrl(file) {
  const base = globalThis.document?.baseURI || globalThis.location?.href || '';
  try { return new URL(`data/${file}`, base).href; } catch { return `data/${file}`; }
}

// true = existe; false = no existe (404 / HTML); null = no se pudo comprobar (red)
async function localExists(url) {
  try {
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), 3500) : 0;
    try {
      const response = await fetch(url, { method: 'HEAD', cache: 'no-store', signal: controller?.signal });
      if (response.status === 405 || response.status === 501) return true;
      if (!response.ok) return false;
      if (/text\/html/i.test(response.headers.get('content-type') || '')) return false;
      return true;
    } finally {
      if (timer) clearTimeout(timer);
    }
  } catch {
    try {
      const response = await fetch(url, { headers: { Range: 'bytes=0-0' }, cache: 'no-store' });
      if (response.status === 405 || response.status === 501) return true;
      if (!response.ok) return false;
      try { response.body?.cancel?.(); } catch {}
      return !/text\/html/i.test(response.headers.get('content-type') || '');
    } catch { return null; }
  }
}

const resolvedUrls = new Map();
const pendingUrls = new Map();

/** Devuelve la URL final de un archivo de datos: data/<file> si existe, si no la de Hugging Face. */
export function resolveDataUrl(file) {
  const raw = String(file || '');
  const cut = raw.search(/[?#]/);
  const name = cut >= 0 ? raw.slice(0, cut) : raw;
  const suffix = cut >= 0 ? raw.slice(cut) : '';
  if (!name || /^[a-z][a-z0-9+.-]*:/i.test(name)) return Promise.resolve(raw);
  if (resolvedUrls.has(name)) return Promise.resolve(resolvedUrls.get(name) + suffix);
  if (!pendingUrls.has(name)) {
    const job = (async () => {
      const local = localDataUrl(name);
      const exists = await localExists(local);
      if (exists !== false) {
        if (exists === true) resolvedUrls.set(name, local);
        return local;
      }
      const list = await hfList();
      if (list.some(item => item.name === name)) {
        const remote = hfFileUrl(name);
        resolvedUrls.set(name, remote);
        return remote;
      }
      return local;
    })().finally(() => pendingUrls.delete(name));
    pendingUrls.set(name, job);
  }
  return pendingUrls.get(name).then(url => url + suffix);
}
