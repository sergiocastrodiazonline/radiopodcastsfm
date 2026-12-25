import { test, expect } from '@playwright/test';

const stations = [
  { nombre: 'Radio Madrid', stream: 'https://example.com/madrid.mp3', pais: 'España', ciudad: 'Madrid', genero: 'musica', latitud: 40.4168, longitud: -3.7038 },
  { nombre: 'Radio París', stream: 'https://example.com/paris.mp3', pais: 'Francia', ciudad: 'París', genero: 'general', latitud: 48.8566, longitud: 2.3522 },
  { nombre: 'Radio Lisboa', stream: 'https://example.com/lisboa.mp3', pais: 'Portugal', ciudad: 'Lisboa', genero: 'musica', latitud: 38.7223, longitud: -9.1393 },
  { nombre: 'Radio sin coordenadas', stream: 'https://example.com/sincoordenadas.mp3', pais: 'España', ciudad: '', genero: 'regional' },
];

const translations = [
  { lang: 'es', title: 'Mapa de radios', showAll: 'Ver todas', reload: 'Cargar de nuevo', status: 'Mapa completo: 4 emisoras añadidas.', count: '4 de 4 situadas · 4 encontradas', listen: 'Escuchar', zoomIn: 'Acercar', zoomOut: 'Alejar' },
  { lang: 'en', title: 'Radio map', showAll: 'Show all', reload: 'Reload', status: 'Map complete: 4 stations added.', count: '4 of 4 located · 4 found', listen: 'Listen', zoomIn: 'Zoom in', zoomOut: 'Zoom out' },
  { lang: 'fr', title: 'Carte des radios', showAll: 'Tout afficher', reload: 'Recharger', status: 'Carte complète : 4 radios ajoutées.', count: '4 sur 4 localisées · 4 trouvées', listen: 'Écouter', zoomIn: 'Zoomer', zoomOut: 'Dézoomer' },
  { lang: 'de', title: 'Radiokarte', showAll: 'Alle anzeigen', reload: 'Neu laden', status: 'Karte vollständig: 4 Sender hinzugefügt.', count: '4 von 4 positioniert · 4 gefunden', listen: 'Anhören', zoomIn: 'Vergrößern', zoomOut: 'Verkleinern' },
  { lang: 'it', title: 'Mappa delle radio', showAll: 'Mostra tutte', reload: 'Ricarica', status: 'Mappa completata: 4 emittenti aggiunte.', count: '4 di 4 posizionate · 4 trovate', listen: 'Ascolta', zoomIn: 'Ingrandisci', zoomOut: 'Riduci' },
  { lang: 'pt', title: 'Mapa de rádios', showAll: 'Ver todas', reload: 'Carregar de novo', status: 'Mapa completo: 4 rádios adicionadas.', count: '4 de 4 localizadas · 4 encontradas', listen: 'Ouvir', zoomIn: 'Aproximar', zoomOut: 'Afastar' },
];

async function boot(page) {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.route('https://tile.openstreetmap.org/**', route => route.fulfill({
    status: 200,
    contentType: 'image/png',
    body: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScL9WQAAAABJRU5ErkJggg==', 'base64'),
  }));
  await page.route('https://demotiles.maplibre.org/font/**', route => route.fulfill({ status: 200, contentType: 'application/x-protobuf', body: '' }));
  await page.goto('/');
  await expect(page.locator('#dsMenu')).toHaveClass(/on/);
  return errors;
}

async function importStations(page) {
  await page.locator('#fileParquet').setInputFiles({
    name: 'recarga_mapa_i18n.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(stations)),
  });
  await expect(page.locator('#dsMenu')).not.toHaveClass(/on/);
  await expect(page.locator('#grid .card').first()).toBeVisible();
}

async function openMap(page) {
  const button = page.locator('[data-nav="map"]');
  if (!await button.isVisible()) await page.locator('#burger').click();
  await button.click();
  await expect(page.locator('#radioMapView')).toBeVisible();
  await expect(page.locator('#radioMap')).toHaveAttribute('data-map-engine', 'maplibre');
}

async function selectLanguage(page, lang) {
  await page.locator('.langBtn:visible').first().click();
  await page.locator(`#langPop [data-l="${lang}"]`).click();
  await expect(page.locator('html')).toHaveAttribute('lang', lang);
}

async function seedLegacyResume(page) {
  await page.evaluate(() => {
    const lastId = JSON.parse(localStorage.getItem('lastDs') || 'null');
    localStorage.setItem('autoLast', 'true');
    if (lastId) sessionStorage.setItem('dsOpen', lastId);
  });
}

async function keyboardReload(page, shortcut) {
  const navigation = page.waitForNavigation({ waitUntil: 'domcontentloaded' });
  await page.keyboard.press(shortcut);
  await navigation;
  await expect(page.locator('#dsMenu')).toHaveClass(/on/);
  await expect(page.locator('body')).toHaveClass(/no-ds/);
  await expect(page.locator('#grid .card')).toHaveCount(0);
  await expect(page.locator('#radioMapView')).toBeHidden();
  await expect(page.locator('#radioMap[data-map-engine]')).toHaveCount(0);
  await expect(page.locator('#dsAuto')).toHaveCount(0);
}

async function reopenLastSetManually(page) {
  await page.locator('#dsRadio').click();
  await page.locator('#dsSourceOffline').click();
  if (await page.locator('#dsList [data-ds]').count() > 1) await page.locator('#dsList [data-ds].last').click();
  await expect(page.locator('#dsMenu')).not.toHaveClass(/on/);
  await expect(page.locator('#grid .card').first()).toBeVisible();
}

async function expectNoHorizontalOverflow(page) {
  const dimensions = await page.evaluate(() => ({
    viewport: innerWidth,
    document: document.documentElement.scrollWidth,
    body: document.body.scrollWidth,
  }));
  expect(dimensions.document).toBeLessThanOrEqual(dimensions.viewport + 1);
  expect(dimensions.body).toBeLessThanOrEqual(dimensions.viewport + 1);
}

for (const device of [
  { name: 'escritorio', viewport: { width: 1440, height: 900 } },
  { name: 'móvil', viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
  { name: 'iPad', viewport: { width: 820, height: 1180 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 },
]) {
  test.describe(`Recarga y mapa traducido · ${device.name}`, () => {
    test.use({
      viewport: device.viewport,
      isMobile: device.isMobile || false,
      hasTouch: device.hasTouch || false,
      deviceScaleFactor: device.deviceScaleFactor || 1,
    });

    test('Control+R y Control+Shift+R cierran el conjunto aunque existan datos antiguos de reapertura', async ({ page }) => {
      const errors = await boot(page);
      await importStations(page);

      await seedLegacyResume(page);
      await keyboardReload(page, 'Control+R');
      await reopenLastSetManually(page);

      await seedLegacyResume(page);
      await keyboardReload(page, 'Control+Shift+R');
      await reopenLastSetManually(page);

      expect(await page.evaluate(() => JSON.parse(localStorage.getItem('autoLast')))).toBe(true);
      expect(errors).toEqual([]);
    });

    test('traduce textos, contadores y zoom en los seis idiomas sin desbordar la pantalla', async ({ page }) => {
      const errors = await boot(page);
      await importStations(page);
      await openMap(page);
      await expect(page.locator('#radioMapStatus')).toHaveText(translations[0].status);
      await page.locator('#radioMapFit').click();

      for (const expected of translations) {
        if (await page.locator('#radioMapView').isVisible()) await page.locator('#radioMapClose').click();
        await selectLanguage(page, expected.lang);
        await openMap(page);
        await expect(page.locator('#radioMapTitle')).toContainText(expected.title);
        await expect(page.locator('#radioMapFit')).toContainText(expected.showAll);
        await expect(page.locator('#radioMapReload')).toContainText(expected.reload);
        await expect(page.locator('#radioMapStatus')).toHaveText(expected.status);
        await expect(page.locator('#radioMapCount')).toHaveText(expected.count);
        await expect(page.locator('#radioMapMissing')).toBeHidden();
        await expect(page.locator('.maplibregl-ctrl-zoom-in')).toHaveAttribute('title', expected.zoomIn);
        await expect(page.locator('.maplibregl-ctrl-zoom-in')).toHaveAttribute('aria-label', expected.zoomIn);
        await expect(page.locator('.maplibregl-ctrl-zoom-out')).toHaveAttribute('title', expected.zoomOut);
        await expect(page.locator('.maplibregl-ctrl-zoom-out')).toHaveAttribute('aria-label', expected.zoomOut);
      }

      if (device.viewport.width >= 1024) {
        await page.locator('#radioMapReload').click();
        await expect(page.locator('#radioMapStatus')).toHaveText(translations.at(-1).status);
      }
      if (device.hasTouch) {
        const zoomHeight = await page.locator('#radioMap .maplibregl-ctrl-zoom-in').first().evaluate(element => element.getBoundingClientRect().height);
        expect(zoomHeight).toBeGreaterThanOrEqual(44);
      }
      if (device.name === 'iPad') {
        await page.setViewportSize({ width: 1180, height: 820 });
        await expect(page.locator('#radioMapView')).toBeVisible();
      }
      await expectNoHorizontalOverflow(page);
      expect(errors).toEqual([]);
    });
  });
}
