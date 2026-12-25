import { test, expect } from '@playwright/test';

const stations = [
  { nombre: 'Radio Madrid', stream: 'https://example.com/madrid.mp3', pais: 'España', ciudad: 'Madrid', genero: 'musica', latitud: 40.4168, longitud: -3.7038 },
  { nombre: 'Radio París', stream: 'https://example.com/paris.mp3', pais: 'Francia', ciudad: 'París', genero: 'general', lat: 48.8566, lon: 2.3522 },
  { nombre: 'Radio Londres', stream: 'https://example.com/london.mp3', pais: 'Reino Unido', ciudad: 'Londres', genero: 'musica', geo_lat: 51.5072, geo_long: -0.1276 },
  { nombre: 'Radio Buenos Aires', stream: 'https://example.com/buenosaires.mp3', pais: 'Argentina', ciudad: 'Buenos Aires', genero: 'general', latitude: -34.6037, longitude: -58.3816 },
  { nombre: 'Radio sin coordenadas', stream: 'https://example.com/sincoordenadas.mp3', pais: 'España', ciudad: '', genero: 'regional' },
  { nombre: 'Radio coordenada cero', stream: 'https://example.com/cero.mp3', pais: '', ciudad: '', genero: 'general', latitud: 0, longitud: 0 },
];
const manyStations = Array.from({ length: 576 }, (_, index) => ({
  nombre: `Radio cluster ${index + 1}`, stream: `https://example.com/cluster-${index + 1}.mp3`, pais: 'Pruebas', ciudad: `Ciudad ${index + 1}`, genero: 'musica',
  latitud: -55 + (index % 100) * 1.1, longitud: -175 + (index % 300) * 1.15,
}));
const pixel = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScL9WQAAAABJRU5ErkJggg==', 'base64');

async function boot(page) {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.route('https://tile.openstreetmap.org/**', route => route.fulfill({ status: 200, contentType: 'image/png', body: pixel }));
  await page.route('https://demotiles.maplibre.org/font/**', route => route.fulfill({ status: 200, contentType: 'application/x-protobuf', body: '' }));
  await page.goto('/');
  await expect(page.locator('#dsMenu')).toHaveClass(/on/);
  return errors;
}
async function importStations(page, rows = stations) {
  await page.locator('#fileParquet').setInputFiles({ name: 'temporizador_mapa_radios.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(rows)) });
  await expect(page.locator('#dsMenu')).not.toHaveClass(/on/);
  await expect(page.locator('#grid .card').first()).toBeVisible();
}
async function openMap(page) {
  const button = page.locator('[data-nav="map"]');
  if (!await button.isVisible()) await page.locator('#burger').click();
  await button.click();
  await expect(page.locator('#radioMap')).toHaveAttribute('data-map-engine', 'maplibre');
}
async function openFirstStation(page) {
  await page.locator('#grid .card').first().locator('[data-act="play"]').click();
  await expect(page.locator('#player')).toBeVisible();
}
async function stubMedia(page) {
  await page.addInitScript(() => {
    Object.defineProperty(HTMLMediaElement.prototype, 'paused', { configurable: true, get() { return this.__testPaused !== false; } });
    HTMLMediaElement.prototype.play = function () { this.__testPaused = false; this.dispatchEvent(new Event('playing')); return Promise.resolve(); };
    HTMLMediaElement.prototype.pause = function () { this.__testPaused = true; this.dispatchEvent(new Event('pause')); };
  });
}

for (const device of [
  { name: 'escritorio', viewport: { width: 1440, height: 900 } },
  { name: 'móvil', viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
  { name: 'iPad', viewport: { width: 820, height: 1180 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 },
]) {
  test.describe(`Temporizador y mapa · ${device.name}`, () => {
    test.use({ viewport: device.viewport, isMobile: device.isMobile || false, hasTouch: device.hasTouch || false, deviceScaleFactor: device.deviceScaleFactor || 1 });

    test('el temporizador sigue disponible dentro del reproductor dedicado', async ({ page }) => {
      await stubMedia(page);
      const errors = await boot(page);
      await importStations(page);
      await openFirstStation(page);
      await page.locator('#btnSleep').click();
      for (const value of ['0', '1441', '1.5', '']) {
        await page.locator('#sleepCustomMinutes').fill(value);
        await page.locator('#sleepCustomStart').click();
        await expect(page.locator('#mSleep')).toHaveClass(/on/);
        await expect(page.locator('#toast')).toContainText('entero entre 1 y 1440');
      }
      await page.locator('#sleepCustomMinutes').fill('90');
      await page.locator('#sleepCustomStart').click();
      await expect(page.locator('#mSleep')).not.toHaveClass(/on/);
      const customRemaining = await page.evaluate(() => JSON.parse(localStorage.getItem('sleepUntil')) - Date.now());
      expect(customRemaining).toBeGreaterThan(89 * 60_000);
      await page.locator('#btnSleep').click();
      await page.locator('#mSleep [data-sleep="15"]').click();
      await expect(page.locator('#btnSleep')).toHaveClass(/sleep-on/);
      await page.locator('#btnSleep').click();
      await page.locator('#sleepCancel').click();
      expect(await page.evaluate(() => JSON.parse(localStorage.getItem('sleepUntil')))).toBe(0);
      expect(errors).toEqual([]);
    });

    test('sitúa coordenadas, informa ausencias y reproduce desde la lista MapLibre', async ({ page }) => {
      await stubMedia(page);
      const errors = await boot(page);
      await importStations(page);
      await openMap(page);
      await expect(page.locator('#radioMapStatus')).toHaveText('Mapa completo: 4 emisoras añadidas.');
      await expect(page.locator('#radioMapCount')).toContainText('4 de 4 situadas · 6 encontradas');
      await expect(page.locator('#radioMapMissing')).toContainText('2 emisoras no incluyen coordenadas');
      await expect(page.locator('#radioMapProgress')).toHaveAttribute('value', '4');
      await page.locator('#radioMapFit').click();
      if (device.viewport.width < 1024) await page.locator('#radioMapSheetToggle').click();
      await page.locator('#radioMapList [data-station]').filter({ hasText: 'Radio Madrid' }).click();
      await expect(page.locator('#player')).toBeVisible();
      await expect(page.locator('#pName')).toHaveText('Radio Madrid');
      const last = await page.evaluate(() => JSON.parse(localStorage.getItem('last')));
      expect(last.lat).toBe(40.4168);
      expect(last.lon).toBe(-3.7038);
      await expect(page.locator('#car')).toHaveCount(0);
      expect(errors).toEqual([]);
    });
  });
}

test('más de 500 radios se entregan a la fuente clusterizada y la lista se pagina sin recortar el total', async ({ page }) => {
  const errors = await boot(page);
  await importStations(page, manyStations);
  await openMap(page);
  await expect(page.locator('#radioMapStatus')).toHaveText(`Mapa completo: ${manyStations.length} emisoras añadidas.`);
  await expect(page.locator('#radioMapProgress')).toHaveAttribute('value', String(manyStations.length));
  await page.locator('#radioMapFit').click();
  await expect(page.locator('#radioMapVisibleCount')).toContainText('576');
  await expect(page.locator('#radioMapView')).not.toContainText('primeras 500');
  await page.locator('#radioMapReload').click();
  await expect(page.locator('#radioMapStatus')).toHaveText(`Mapa completo: ${manyStations.length} emisoras añadidas.`);
  await expect(page.locator('#radioMapList .radioMapStation')).toHaveCount(60);
  await page.locator('#radioMapList [data-map-more]').click();
  await expect(page.locator('#radioMapList .radioMapStation')).toHaveCount(120);
  expect(errors).toEqual([]);
});

test('cambiar de conjunto destruye el visor anterior', async ({ page }) => {
  const errors = await boot(page);
  await importStations(page);
  await openMap(page);
  const close = page.locator('#btnCloseSet');
  if (!await close.isVisible()) await page.locator('#burger').click();
  await close.click();
  await expect(page.locator('#dsMenu')).toHaveClass(/on/);
  await expect(page.locator('#radioMap[data-map-engine]')).toHaveCount(0);
  await expect(page.locator('#radioMap canvas')).toHaveCount(0);
  await expect(page.locator('#radioMapProgress')).toHaveAttribute('value', '0');
  expect(errors).toEqual([]);
});
