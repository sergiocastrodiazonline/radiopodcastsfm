import { test, expect } from '@playwright/test';

const catalog = [
  ...Array.from({ length: 101 }, (_, index) => ({
    nombre: `Radio ES ${String(index).padStart(3, '0')}`,
    stream: `https://example.com/es-${index}.mp3`,
    pais: 'España', countrycode: 'ES', votes: 101 - index,
  })),
  { nombre: 'Radio FR 001', stream: 'https://example.com/fr-1.mp3', pais: 'Francia', countrycode: 'FR', votes: 5000 },
  { nombre: 'Radio FR 002', stream: 'https://example.com/fr-2.mp3', pais: 'Francia', countrycode: 'FR', votes: 4000 },
];

const nearbyStations = [
  { nombre: 'Radio Madrid', stream: 'https://example.com/madrid.mp3', pais: 'España', countrycode: 'ES', latitud: 40.4168, longitud: -3.7038, votes: 50 },
  { nombre: 'Radio Barcelona', stream: 'https://example.com/barcelona.mp3', pais: 'España', countrycode: 'ES', latitud: 41.3874, longitud: 2.1686, votes: 100 },
  { nombre: 'Radio París', stream: 'https://example.com/paris.mp3', pais: 'Francia', countrycode: 'FR', latitud: 48.8566, longitud: 2.3522, votes: 200 },
  { nombre: 'Radio española sin coordenadas', stream: 'https://example.com/sin-coordenadas.mp3', pais: 'España', countrycode: 'ES', votes: 150 },
  { nombre: 'Radio sin ubicación', stream: 'https://example.com/sin-ubicacion.mp3', pais: '', countrycode: '', votes: 300 },
];

async function importStations(page, stations) {
  await page.goto('/');
  await expect(page.locator('#dsMenu')).toHaveClass(/on/);
  await page.locator('#fileParquet').setInputFiles({
    name: 'descubrimiento.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(stations)),
  });
  await expect(page.locator('#dsMenu')).not.toHaveClass(/on/);
  await expect(page.locator('#grid .card').first()).toBeVisible();
}

async function openNav(page, name) {
  const button = page.locator(`[data-nav="${name}"]`);
  if (!await button.isVisible()) await page.locator('#burger').click();
  await button.click();
}

async function mockMapNetwork(page) {
  await page.route('https://tile.openstreetmap.org/**', route => route.fulfill({
    status: 200, contentType: 'image/png',
    body: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScL9WQAAAABJRU5ErkJggg==', 'base64'),
  }));
  await page.route('https://demotiles.maplibre.org/font/**', route => route.fulfill({ status: 200, contentType: 'application/x-protobuf', body: '' }));
}

for (const device of [
  { name: 'escritorio', viewport: { width: 1440, height: 900 } },
  { name: 'móvil', viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
  { name: 'iPad', viewport: { width: 820, height: 1180 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 },
]) {
  test.describe(`Descubrimiento de radios · ${device.name}`, () => {
    test.use({
      viewport: device.viewport, isMobile: device.isMobile || false, hasTouch: device.hasTouch || false,
      deviceScaleFactor: device.deviceScaleFactor || 1, timezoneId: 'Europe/Madrid', locale: 'en-US',
    });

    test('abre Top 100 por país, muestra el directorio completo y prioriza la zona horaria sobre el idioma', async ({ page }) => {
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      await page.addInitScript(() => localStorage.setItem('pageSize', '200'));
      await importStations(page, catalog);

      await expect(page.locator('#radioModeTitle')).toHaveText('Top 100 por país');
      await expect(page.locator('[data-nav="top"]')).toHaveClass(/on/);
      await expect(page.locator('#grid .card')).toHaveCount(102);
      await expect(page.locator('#grid')).toContainText('Radio ES 099');
      await expect(page.locator('#grid')).not.toContainText('Radio ES 100');

      const inferred = await page.evaluate(() => JSON.parse(localStorage.getItem('radio:userLocation')));
      expect(inferred.timeZone).toBe('Europe/Madrid');
      expect(inferred.timezoneCountry).toBe('ES');
      expect(inferred.languageCountry).toBe('US');
      expect(inferred.inferredCountry).toBe('ES');
      expect(inferred.countryCode).toBe('ES');

      await openNav(page, 'countries');
      await expect(page.locator('#countryList .countryItem')).toHaveCount(2);
      await expect(page.locator('#countryList [data-country="ES"] .countryItemCount')).toHaveText('101');
      await page.locator('#countrySearch').fill('Francia');
      await expect(page.locator('#countryList .countryItem')).toHaveCount(1);
      await page.locator('#countrySearch').fill('');
      await page.locator('#countryList [data-country="ES"]').click();
      await expect(page.locator('#radioModeTitle')).toHaveText('España');
      await expect(page.locator('#radioModeTitle .fi')).toHaveClass(/fi-es/);
      await expect(page.locator('#fPais option')).toHaveCount(1);
      await expect(page.locator('#fPais')).toHaveText('🇪🇸 España (101)');
      await expect(page.locator('#countryList [data-country="ES"] .countryItemCode .fi')).toHaveClass(/fi-es/);
      await expect(page.locator('#grid .card')).toHaveCount(101);
      await expect(page.locator('#grid')).toContainText('Radio ES 100');
      await expect(page.locator('#grid')).not.toContainText('Radio FR 001');
      await expect(page.locator('[data-nav="countries"]')).toHaveClass(/on/);

      await openNav(page, 'local');
      await expect(page.locator('#radioModeTitle')).toHaveText('Emisoras locales');
      await expect(page.locator('#radioModeMeta')).toContainText('Europe/Madrid');
      await expect(page.locator('#grid .card')).toHaveCount(101);
      await expect(page.locator('#grid')).not.toContainText('Radio FR 001');
      await openNav(page, 'todas');
      await expect(page.locator('#grid .card')).toHaveCount(103);
      expect(errors).toEqual([]);
    });
  });
}

test.describe('Inferencia local de México', () => {
  test.use({ timezoneId: 'America/Mexico_City', locale: 'es-ES' });
  test('America/Mexico_City prevalece sobre una región de idioma española', async ({ page }) => {
    await importStations(page, [
      { nombre: 'Radio México', stream: 'https://example.com/mexico.mp3', pais: 'México', countrycode: 'MX', votes: 10 },
      { nombre: 'Radio España', stream: 'https://example.com/espana.mp3', pais: 'España', countrycode: 'ES', votes: 20 },
    ]);
    const inferred = await page.evaluate(() => JSON.parse(localStorage.getItem('radio:userLocation')));
    expect(inferred.timezoneCountry).toBe('MX');
    expect(inferred.languageCountry).toBe('ES');
    expect(inferred.inferredCountry).toBe('MX');
    await openNav(page, 'local');
    await expect(page.locator('#grid .card')).toHaveCount(1);
    await expect(page.locator('#grid')).toContainText('Radio México');
  });
});

test.describe('GPS, radios locales y mapa · móvil', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, timezoneId: 'Europe/Madrid', locale: 'en-US' });

  test('guarda ciudad y coordenadas, ordena por distancia y centra el mapa con un marcador', async ({ page, context }) => {
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await context.grantPermissions(['geolocation']);
    await context.setGeolocation({ latitude: 40.4168, longitude: -3.7038, accuracy: 12 });
    await mockMapNetwork(page);
    await page.route('https://nominatim.openstreetmap.org/reverse**', route => route.fulfill({
      contentType: 'application/json', body: JSON.stringify({ address: { city: 'Madrid', country_code: 'es' } }),
    }));
    await importStations(page, nearbyStations);

    await openNav(page, 'local');
    await expect(page.locator('#grid .card')).toHaveCount(3);
    await expect(page.locator('#grid')).toContainText('Radio española sin coordenadas');
    await page.locator('#localLocate').click();
    await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('radio:userLocation'))?.city)).toBe('Madrid');
    await expect(page.locator('#grid .card')).toHaveCount(3);
    expect(await page.locator('#grid .cname').allTextContents()).toEqual(['Radio Madrid', 'Radio Barcelona', 'Radio París']);
    await expect(page.locator('#grid')).not.toContainText('Radio española sin coordenadas');
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('radio:userLocation')));
    expect(saved.gps.lat).toBe(40.4168);
    expect(saved.gps.lon).toBe(-3.7038);
    expect(saved.gps.countryCode).toBe('ES');
    expect(saved.countryCode).toBe('ES');

    await openNav(page, 'map');
    await expect(page.locator('#radioMap')).toHaveAttribute('data-map-engine', 'maplibre');
    await expect(page.locator('#radioMapCount')).toHaveText('4 de 4 situadas · 5 encontradas');
    await expect(page.locator('#radioMapMissing')).toContainText('1 emisora no incluye coordenadas ni un país reconocido.');
    await page.locator('#radioMapLocate').click();
    await expect(page.locator('#radioMap .userLocationMarker')).toBeVisible();
    await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('radio:userLocation'))?.city)).toBe('Madrid');

    await page.reload();
    const reloaded = await page.evaluate(() => JSON.parse(localStorage.getItem('radio:userLocation')));
    expect(reloaded.city).toBe('Madrid');
    expect(reloaded.gps.lat).toBe(40.4168);
    expect(reloaded.gps.lon).toBe(-3.7038);
    expect(errors).toEqual([]);
  });
});
