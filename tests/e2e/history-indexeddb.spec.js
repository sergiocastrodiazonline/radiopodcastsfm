import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';

const baseStation = [{ nombre: 'Radio base', stream: 'https://example.com/base.mp3', pais: 'España', genero: 'musica' }];

async function readIdb(page, key) {
  return page.evaluate(key => new Promise((resolve, reject) => {
    const request = indexedDB.open('radiofm');
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const db = request.result;
      const get = db.transaction('kv', 'readonly').objectStore('kv').get(key);
      get.onerror = () => reject(get.error);
      get.onsuccess = () => { resolve(get.result); db.close(); };
    };
  }), key);
}

async function seedLegacy(page, { songs, stations }) {
  await page.addInitScript(({ songs, stations }) => {
    localStorage.setItem('hist', JSON.stringify(songs));
    localStorage.setItem('recents', JSON.stringify(stations));
  }, { songs, stations });
}

async function bootRadio(page) {
  await page.route('**/data/index.json*', route => route.fulfill({ json: [{ name: 'base_radios.json' }] }));
  await page.route('**/data/base_radios.json*', route => route.fulfill({ json: baseStation }));
  await page.route('https://example.com/base.mp3', route => route.abort());
  await page.goto('/');
  await expect(page.locator('#dsMenu')).toHaveClass(/on/);
  await page.locator('#dsRadio').click();
  await page.locator('#dsSourceOffline').click();
  await expect(page.locator('#grid .card')).toHaveCount(1);
}

async function openHistory(page, tab = 'historial') {
  const navigation = page.locator('[data-nav="historial"]');
  if (!await navigation.isVisible()) await page.locator('#burger').click();
  await navigation.click();
  await page.locator(`[data-hs="${tab}"]`).click();
}

async function restoreHistories(page, songs, recents) {
  await page.locator('#fileBackup').setInputFiles({
    name: 'historiales.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify({ hist: songs, recents })),
  });
}

for (const device of [
  { name: 'escritorio', viewport: { width: 1440, height: 900 } },
  { name: 'móvil', viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
  { name: 'iPad', viewport: { width: 820, height: 1180 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 },
]) {
  test.describe(`Historiales IndexedDB · ${device.name}`, () => {
    test.use({
      viewport: device.viewport,
      isMobile: device.isMobile || false,
      hasTouch: device.hasTouch || false,
      deviceScaleFactor: device.deviceScaleFactor || 1,
    });

    test('migra las claves antiguas, conserva los 1000 elementos más recientes y comparte las claves comunes', async ({ page }) => {
      const songs = Array.from({ length: 1001 }, (_, index) => ({ t: index, song: `Canción ${index}`, st: 'Radio base', sid: 'base' }));
      const stations = Array.from({ length: 1001 }, (_, index) => `station-${index}`);
      await seedLegacy(page, { songs, stations });
      await bootRadio(page);

      await expect.poll(() => readIdb(page, 'radio:history')).toHaveLength(1000);
      await expect.poll(() => readIdb(page, 'radio:recents')).toHaveLength(1000);
      expect((await readIdb(page, 'radio:history'))[0].song).toBe('Canción 1000');
      expect((await readIdb(page, 'radio:history')).at(-1).song).toBe('Canción 1');
      expect((await readIdb(page, 'radio:recents'))[0]).toBe('station-1000');
      expect((await readIdb(page, 'radio:recents')).at(-1)).toBe('station-1');
      expect(await page.evaluate(() => localStorage.getItem('hist'))).toBeNull();
      expect(await page.evaluate(() => localStorage.getItem('recents'))).toBeNull();

      await restoreHistories(page, [{ t: 2000, song: 'Canción nueva', st: 'Radio base', sid: 'base' }], []);
      await expect.poll(async () => (await readIdb(page, 'radio:history'))[0].song).toBe('Canción nueva');
      expect(await readIdb(page, 'radio:history')).toHaveLength(1000);
      expect((await readIdb(page, 'radio:history')).at(-1).song).toBe('Canción 2');

      const id = await page.locator('#grid .card').getAttribute('data-id');
      await page.locator('#grid .card [data-act="play"]').click();
      await expect.poll(async () => (await readIdb(page, 'radio:recents'))[0]).toBe(id);
      expect(await readIdb(page, 'radio:recents')).toHaveLength(1000);
      expect((await readIdb(page, 'radio:recents')).at(-1)).toBe('station-2');
    });

    test('ofrece letra, Spotify y YouTube Music y descarga una copia antes de borrar canciones', async ({ page }) => {
      await seedLegacy(page, {
        songs: [{ t: 1000, song: 'Artista — Canción', artist: 'Artista', title: 'Canción', st: 'Radio base', sid: 'base' }],
        stations: [],
      });
      await bootRadio(page);
      await openHistory(page);

      await expect(page.locator('#hist [data-lyr]')).toHaveAttribute('data-a', 'Artista');
      await expect(page.locator('#hist a[title="Spotify"]')).toHaveAttribute('href', 'https://open.spotify.com/search/Artista%20%E2%80%94%20Canci%C3%B3n');
      await expect(page.locator('#hist a[title="YouTube Music"]')).toHaveAttribute('href', 'https://music.youtube.com/search?q=Artista%20%E2%80%94%20Canci%C3%B3n');

      await page.locator('#hist [data-h="clear"]').click();
      await expect(page.locator('#mDeleteData')).toHaveClass(/on/);
      await page.locator('#mDeleteCancel').click();
      expect(await readIdb(page, 'radio:history')).toHaveLength(1);

      await page.locator('#hist [data-h="clear"]').click();
      const downloadPromise = page.waitForEvent('download');
      await page.locator('#mDeleteSave').click();
      const download = await downloadPromise;
      expect(download.suggestedFilename()).toMatch(/^mi-radio-historial-canciones-\d{4}-\d{2}-\d{2}\.json$/);
      const copy = JSON.parse(await readFile(await download.path(), 'utf8'));
      expect(copy).toHaveLength(1);
      expect(copy[0].song).toBe('Artista — Canción');
      await expect.poll(() => readIdb(page, 'radio:history')).toBeUndefined();
      await expect(page.locator('#hist')).toContainText('Aún no hay canciones');
    });

    test('borra recientes desde su botón y ambos historiales desde Opciones con copia previa', async ({ page }) => {
      await seedLegacy(page, { songs: [], stations: ['station-1'] });
      await bootRadio(page);
      await openHistory(page, 'recientes');
      await page.locator('#clearRecentStations').click();
      await expect(page.locator('#mDeleteData')).toHaveClass(/on/);
      await page.locator('#mDeleteOnly').click();
      await expect.poll(() => readIdb(page, 'radio:recents')).toBeUndefined();

      await restoreHistories(page, [{ t: 1000, song: 'Canción guardada', st: 'Radio base', sid: 'base' }], ['station-1']);
      await expect.poll(() => readIdb(page, 'radio:history')).toHaveLength(1);
      await expect.poll(() => readIdb(page, 'radio:recents')).toHaveLength(1);
      await page.locator('#btnOpts').click();
      await page.locator('#oDsCacheClr').click();
      await expect(page.locator('#mDeleteData')).toHaveClass(/on/);
      const downloadPromise = page.waitForEvent('download');
      await page.locator('#mDeleteSave').click();
      const download = await downloadPromise;
      const copy = JSON.parse(await readFile(await download.path(), 'utf8'));
      expect(copy.canciones[0].song).toBe('Canción guardada');
      expect(copy.emisorasRecientes[0].id).toBe('station-1');
      await expect.poll(() => readIdb(page, 'radio:history')).toBeUndefined();
      await expect.poll(() => readIdb(page, 'radio:recents')).toBeUndefined();
    });
  });
}
