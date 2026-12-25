/* Caché en disco del dispositivo mediante Origin Private File System (OPFS).
   Se usa para resultados Arrow, metadatos y feeds; nunca para datos pequeños de usuario. */

const ROOT_DIR = 'radiofm-podcasts-v1';
let rootPromise = null;

const encoder = new TextEncoder();
const decoder = new TextDecoder();

export function opfsAvailable() {
  return typeof navigator !== 'undefined' && !!navigator.storage?.getDirectory;
}

async function rootDirectory() {
  if (!opfsAvailable()) return null;
  if (!rootPromise) {
    rootPromise = (async () => {
      try {
        const root = await navigator.storage.getDirectory();
        return await root.getDirectoryHandle(ROOT_DIR, { create: true });
      } catch (error) {
        console.warn('OPFS no disponible:', error);
        return null;
      }
    })().catch(() => null);
  }
  return rootPromise;
}

function toBytes(data) {
  if (data instanceof Uint8Array) return data;
  if (data instanceof ArrayBuffer) return new Uint8Array(data);
  if (ArrayBuffer.isView(data)) return new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
  if (typeof data === 'string') return encoder.encode(data);
  return new Uint8Array(0);
}

export const OPFS = {
  available: opfsAvailable,

  async get(name, { ttl = 0 } = {}) {
    try {
      const dir = await rootDirectory();
      if (!dir) return null;
      const handle = await dir.getFileHandle(name);
      const file = await handle.getFile();
      if (ttl > 0 && Date.now() - Number(file.lastModified || 0) > ttl) return null;
      return await file.arrayBuffer();
    } catch {
      return null;
    }
  },

  async set(name, data) {
    try {
      const dir = await rootDirectory();
      if (!dir) return false;
      const handle = await dir.getFileHandle(name, { create: true });
      const writable = await handle.createWritable();
      await writable.write(toBytes(data));
      await writable.close();
      return true;
    } catch (error) {
      console.warn('No se pudo escribir en OPFS:', error);
      return false;
    }
  },

  async getJSON(name, options) {
    const buffer = await this.get(name, options);
    if (!buffer) return null;
    try { return JSON.parse(decoder.decode(new Uint8Array(buffer))); } catch { return null; }
  },

  async setJSON(name, value) {
    try { return await this.set(name, encoder.encode(JSON.stringify(value))); } catch { return false; }
  },

  async del(name) {
    try {
      const dir = await rootDirectory();
      if (!dir) return;
      await dir.removeEntry(name);
    } catch {
      // El archivo ya no existe o OPFS no está disponible.
    }
  },

  async clear() {
    try {
      if (!opfsAvailable()) return;
      const root = await navigator.storage.getDirectory();
      await root.removeEntry(ROOT_DIR, { recursive: true });
    } catch {
      // Si no existe todavía, no hay nada que limpiar.
    }
    rootPromise = null;
  },
};
