export const LS = {
  get(key, fallback) {
    try {
      const value = localStorage.getItem(key);
      return value === null ? fallback : JSON.parse(value);
    } catch {
      return fallback;
    }
  },
  set(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      // La aplicación sigue funcionando aunque el almacenamiento esté bloqueado.
    }
  },
};

let databasePromise;

function openDatabase() {
  if (!databasePromise) {
    databasePromise = new Promise((resolve, reject) => {
      const request = indexedDB.open('radiofm', 1);
      request.onupgradeneeded = () => request.result.createObjectStore('kv');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    }).catch((error) => {
      databasePromise = undefined;
      throw error;
    });
  }
  return databasePromise;
}

export const IDB = {
  open: openDatabase,

  async get(key) {
    try {
      const db = await openDatabase();
      return await new Promise((resolve, reject) => {
        const request = db.transaction('kv').objectStore('kv').get(key);
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
    } catch {
      return undefined;
    }
  },

  async set(key, value) {
    try {
      await this.put(key, value);
    } catch {
      // Las cachés son prescindibles; las copias usan put para informar del error.
    }
  },

  async put(key, value) {
    const db = await openDatabase();
    await new Promise((resolve, reject) => {
      const transaction = db.transaction('kv', 'readwrite');
      transaction.objectStore('kv').put(value, key);
      transaction.oncomplete = resolve;
      transaction.onerror = () => reject(transaction.error);
      transaction.onabort = () => reject(transaction.error || new Error('almacenamiento lleno'));
    });
  },

  async del(key) {
    try {
      const db = await openDatabase();
      await new Promise((resolve, reject) => {
        const transaction = db.transaction('kv', 'readwrite');
        transaction.objectStore('kv').delete(key);
        transaction.oncomplete = resolve;
        transaction.onerror = () => reject(transaction.error);
      });
    } catch {
      // No hay nada que borrar si IndexedDB no está disponible.
    }
  },

  async clearDsCache() {
    try {
      const db = await openDatabase();
      await new Promise((resolve, reject) => {
        const transaction = db.transaction('kv', 'readwrite');
        const cursor = transaction.objectStore('kv').openCursor();
        cursor.onsuccess = () => {
          const current = cursor.result;
          if (!current) return;
          if (typeof current.key === 'string' && (current.key.startsWith('dsCache:') || current.key.startsWith('podcasts:'))) current.delete();
          current.continue();
        };
        transaction.oncomplete = resolve;
        transaction.onerror = () => reject(transaction.error);
      });
    } catch {
      // Vaciar la caché no debe impedir abrir la aplicación.
    }
  },

  async clearPodcastCache() {
    try {
      const db = await openDatabase();
      await new Promise((resolve, reject) => {
        const transaction = db.transaction('kv', 'readwrite');
        const cursor = transaction.objectStore('kv').openCursor();
        cursor.onsuccess = () => {
          const current = cursor.result;
          if (!current) return;
          if (typeof current.key === 'string' && current.key.startsWith('podcasts:')) current.delete();
          current.continue();
        };
        transaction.oncomplete = resolve;
        transaction.onerror = () => reject(transaction.error);
      });
    } catch {
      // La caché de podcasts es prescindible.
    }
  },
};
