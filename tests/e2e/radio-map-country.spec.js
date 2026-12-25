import { test, expect } from '@playwright/test';

const pixel = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScL9WQAAAABJRU5ErkJggg==', 'base64');
const devices = [
  { name: 'escritorio', viewport: { width: 1440, height: 900 } },
  { name: 'móvil', viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
  { name: 'iPad', viewport: { width: 820, height: 1180 }, isMobile: true, hasTouch: true },
];
const countryRows = [
  { nombre: 'Madrid exacta', stream: 'https://example.com/exacta.mp3', pais: 'España', latitud: 40.4168, longitud: -3.7038, lastcheckok: 1 },
  { nombre: 'Solo España', stream: 'https://example.com/es.mp3', pais: 'España', lastcheckok: 1 },
  { nombre: 'Solo Francia', stream: 'https://example.com/fr.mp3', pais: 'Francia', lastcheckok: 1 },
  { nombre: 'Solo Reino Unido', stream: 'https://example.com/gb.mp3', pais: 'United Kingdom', lastcheckok: 1 },
  { nombre: 'Solo código ISO', stream: 'https://example.com/pt.mp3', pais: 'PT', lastcheckok: 1 },
  { nombre: 'País desconocido', stream: 'https://example.com/unknown.mp3', pais: 'Atlántida', lastcheckok: 1 },
];

async function mockMap(page) {
  await page.route('https://tile.openstreetmap.org/**', route => route.fulfill({ status: 200, contentType: 'image/png', body: pixel }));
  await page.route('https://demotiles.maplibre.org/font/**', route => route.fulfill({ status: 200, contentType: 'application/x-protobuf', body: '' }));
}

async function openMap(page, rows) {
  await mockMap(page);
  await page.goto('/');
  await expect(page.locator('#dsMenu')).toHaveClass(/on/);
  await page.locator('#fileParquet').setInputFiles({ name: 'radios.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(rows)) });
  await expect(page.locator('#grid .card').first()).toBeVisible();
  const button = page.locator('[data-nav="map"]');
  if (!await button.isVisible()) await page.locator('#burger').click();
  await button.click();
  await expect(page.locator('#radioMap')).toHaveAttribute('data-map-engine', 'maplibre');
}

for (const device of devices) {
  test.describe(`Mapa radio por país · ${device.name}`, () => {
    test.use({ viewport: device.viewport, isMobile: device.isMobile || false, hasTouch: device.hasTouch || false });
    test('conserva coordenadas exactas y añade países localizados o ISO sin geocodificación de red', async ({ page }) => {
      await openMap(page, countryRows);
      await expect(page.locator('#radioMapStatus')).toHaveText('Mapa completo: 5 emisoras añadidas.');
      await expect(page.locator('#radioMapCount')).toContainText('5 de 5 situadas');
      await expect(page.locator('#radioMapMissing')).toContainText('1 emisora');
      const locations = await page.evaluate(async () => {
        const { stationLocation } = await import('/src/services/radioMap.js');
        return {
          exact: stationLocation({ lat: 40.4168, lon: -3.7038, p: 'España' }),
          country: stationLocation({ p: 'España' }),
          invalid: stationLocation({ lat: 0, lon: 0, p: 'Francia' }),
          unknown: stationLocation({ p: 'Atlántida' }),
        };
      });
      expect(locations.exact).toEqual({ lat: 40.4168, lon: -3.7038, approximate: '' });
      expect(locations.country).toEqual({ lat: 40.4637, lon: -3.7492, approximate: 'country' });
      expect(locations.invalid).toEqual({ lat: 46.2276, lon: 2.2137, approximate: 'country' });
      expect(locations.unknown).toBeNull();
    });
  });
}

test('Mapa radio por país · admite un catálogo de 68.000 emisoras mediante GeoJSON clusterizado', async ({ page }) => {
  test.setTimeout(120000);
  const countries = ['España', 'Francia', 'Portugal', 'Deutschland', 'Italia', 'Brazil', 'United States', 'United Kingdom'];
  const rows = Array.from({ length: 68000 }, (_, index) => index < 25000
    ? { nombre: `Radio exacta ${index}`, stream: `https://example.com/exacta-${index}.mp3`, pais: 'España', latitud: 40.4168, longitud: -3.7038, lastcheckok: 1 }
    : { nombre: `Radio país ${index}`, stream: `https://example.com/pais-${index}.mp3`, pais: countries[index % countries.length], lastcheckok: 1 });
  await openMap(page, rows);
  await expect(page.locator('#radioMapStatus')).toHaveText('Mapa completo: 68000 emisoras añadidas.');
  await expect(page.locator('#radioMapCount')).toContainText('68.000 de 68.000 situadas');
  await expect(page.locator('#radioMapMissing')).toBeHidden();
  await expect(page.locator('#radioMap canvas.maplibregl-canvas')).toHaveCount(1);
  expect(await page.locator('#radioMapList .radioMapStation').count()).toBeLessThan(68000);
});
