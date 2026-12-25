import { test, expect } from '@playwright/test';
import { hash } from '../../src/utils/text.js';

const devices = [
  { name: 'escritorio', viewport: { width: 1440, height: 900 } },
  { name: 'móvil', viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
  { name: 'iPad', viewport: { width: 820, height: 1180 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 },
];
const pixel = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScL9WQAAAABJRU5ErkJggg==', 'base64');
const radioRows = [
  { nombre: 'Radio verificada', stream: 'https://example.com/verificada.mp3', pais: 'España', ciudad: 'Madrid', genero: 'musica', latitud: 40.4168, longitud: -3.7038, lastcheckok: 1 },
  { nombre: 'Radio no verificada', stream: 'https://example.com/no-verificada.mp3', pais: 'España', ciudad: 'Madrid', genero: 'general', latitud: 40.4168, longitud: -3.7038, lastcheckok: 0 },
];
const sourceA = `#EXTM3U
#EXTINF:-1 tvg-id="Comun.es" tvg-country="ES" group-title="General",Canal común
https://media.example.test/comun-a.mp4
#EXTINF:-1 tvg-id="Espana.es" tvg-country="ES" group-title="Noticias",Canal España
https://media.example.test/espana-1.mp4
#EXTINF:-1 tvg-id="Espana.es" tvg-country="ES" group-title="Noticias",Canal España
https://media.example.test/espana-2.mp4
#EXTINF:-1 group-title="General",Canal sin país
https://media.example.test/sin-pais.mp4`;
const sourceB = `#EXTM3U
#EXTINF:-1 tvg-id="Comun.es" tvg-country="ES" group-title="General",Canal común
https://media.example.test/comun-b.mp4
#EXTINF:-1 tvg-id="France.fr" tvg-country="FR" group-title="Culture",Canal Francia
https://media.example.test/francia.mp4`;
const predefinedUrls = ['https://www.tdtchannels.com/lists/tv.m3u8', 'https://skinred78.github.io/jp-iptv-epg/jp-playlist.m3u', 'https://iptv-org.github.io/iptv/index.m3u'];
const sourceId = url => 'x' + hash(url.replace(/\/+$/, '').toLowerCase()).toString(36);

async function mockMap(page) {
  await page.route('https://tile.openstreetmap.org/**', route => route.fulfill({ status: 200, contentType: 'image/png', body: pixel }));
  await page.route('https://demotiles.maplibre.org/font/**', route => route.fulfill({ status: 200, contentType: 'application/x-protobuf', body: '' }));
}
async function expectNoHorizontalOverflow(page) {
  const dimensions = await page.evaluate(() => ({ viewport: innerWidth, document: document.documentElement.scrollWidth, body: document.body.scrollWidth }));
  expect(dimensions.document).toBeLessThanOrEqual(dimensions.viewport + 1);
  expect(dimensions.body).toBeLessThanOrEqual(dimensions.viewport + 1);
}
async function openSheet(page, kind) {
  if (page.viewportSize().width >= 1024) return;
  await page.locator(`#${kind}MapSheetToggle`).click();
  await expect(page.locator(`#${kind}MapSheetToggle`)).toHaveAttribute('aria-expanded', 'true');
}
async function bootRadioMap(page) {
  await mockMap(page);
  await page.goto('/');
  await expect(page.locator('#dsMenu')).toHaveClass(/on/);
  await page.locator('#fileParquet').setInputFiles({ name: 'mapa-radios.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(radioRows)) });
  await expect(page.locator('#grid .card')).toHaveCount(2);
  const button = page.locator('[data-nav="map"]');
  if (!await button.isVisible()) await page.locator('#burger').click();
  await button.click();
  await expect(page.locator('#radioMap')).toHaveAttribute('data-map-engine', 'maplibre');
  await expect(page.locator('#radioMapStatus')).toHaveText('Mapa completo: 2 emisoras añadidas.');
  await page.locator('#radioMapFit').click();
}
async function expectTvMapLayout(page) {
  await expect(page.locator('#tvGrid')).toBeHidden();
  await expect(page.locator('#tvMore')).toBeHidden();
  await expect(page.locator('#tvGrid .tch')).toHaveCount(0);
  await expect(page.locator('#tvGrid .tstar:visible')).toHaveCount(0);
  await expect(page.locator('#tvMapView')).toBeVisible();
  if (page.viewportSize().width >= 1024) {
    await expect(page.locator('#tvMapCount')).toBeVisible();
    await expect(page.locator('#tvMapProgress')).toBeVisible();
  } else {
    await expect(page.locator('#tvMapCount')).toBeHidden();
    await expect(page.locator('#tvMapProgress')).toBeHidden();
  }
  await expect(page.locator('#tvMapLocate')).toBeVisible();
  await expect(page.locator('#tvMap canvas.maplibregl-canvas')).toHaveCount(1);
  await expect(page.locator('#tvMap canvas.maplibregl-canvas')).toBeVisible();
  if (page.viewportSize().width >= 1024) {
    await expect(page.locator('#tvTop')).toBeVisible();
    await expect(page.locator('.tvMapStations')).toBeVisible();
    const dimensions = await page.evaluate(() => {
      const rect = document.querySelector('#tvMapView').getBoundingClientRect();
      return { y: rect.y, width: rect.width, height: rect.height, viewportHeight: innerHeight };
    });
    expect(dimensions.y).toBeGreaterThan(0);
    expect(dimensions.width).toBeLessThan(page.viewportSize().width);
    expect(dimensions.height).toBeLessThan(dimensions.viewportHeight);
  } else {
    await expect(page.locator('#tvTop')).toBeHidden();
    const dimensions = await page.locator('#tvMapView').boundingBox();
    expect(Math.round(dimensions.width)).toBe(page.viewportSize().width);
    expect(Math.round(dimensions.height)).toBe(page.viewportSize().height);
  }
}
async function bootTv(page) {
  await page.addInitScript(({ sources, predefined }) => {
    localStorage.setItem('tv.cfg', JSON.stringify({ fuentes: sources, epgs: [], estado: {}, favoritos: [], ultimo: null, volumen: 80, reanudar: false, iniciar: false, segundoPlano: true, soloAudio: false, predefinidas: predefined, iptvepg: {} }));
    for (const method of ['play', 'pause', 'load']) Object.defineProperty(HTMLMediaElement.prototype, method, { configurable: true, value: method === 'play' ? function () { this.dispatchEvent(new Event('playing')); return Promise.resolve(); } : function () {} });
  }, {
    sources: [
      { id: 'lista-a', nombre: 'Lista A', url: 'https://example.com/lista-a.m3u', epg: '', activa: true, tipo: 'url', kind: 'tv' },
      { id: 'lista-b', nombre: 'Lista B', url: 'https://example.com/lista-b.m3u', epg: '', activa: true, tipo: 'url', kind: 'tv' },
    ],
    predefined: predefinedUrls.map(sourceId),
  });
  await page.route('https://example.com/lista-a.m3u', route => route.fulfill({ contentType: 'audio/x-mpegurl', body: sourceA }));
  await page.route('https://example.com/lista-b.m3u', route => route.fulfill({ contentType: 'audio/x-mpegurl', body: sourceB }));
  await page.route('https://media.example.test/**', route => route.fulfill({ status: 200, contentType: 'video/mp4', body: '' }));
  await mockMap(page);
  await page.goto('/');
  await expect(page.locator('#dsMenu')).toHaveClass(/on/);
  await expect(page.locator('#dsMedia')).toBeVisible();
  await page.locator('#dsTv').click();
  await expect(page.locator('body')).toHaveClass(/tv-on/);
  await expect(page.locator('#tvCount')).toContainText('4 canales de 4');
}

for (const device of devices) {
  test.describe(`Mapas MapLibre · ${device.name}`, () => {
    test.use({ viewport: device.viewport, isMobile: device.isMobile || false, hasTouch: device.hasTouch || false, deviceScaleFactor: device.deviceScaleFactor || 1 });

    test('radio: WebGL, filtros, lista sin límite de 500 y bottom sheet móvil', async ({ page }) => {
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      await bootRadioMap(page);
      await expect(page.locator('#radioMap canvas.maplibregl-canvas')).toBeVisible();
      await expect(page.locator('#radioMap .leaflet-container')).toHaveCount(0);
      await expect(page.locator('#radioMapList .radioMapStation')).toHaveCount(2);
      await expect(page.locator('#radioMapView')).not.toContainText('500');
      await expect(page.locator('#radioMapNotice')).toHaveCount(0);
      await page.locator('#radioMapVerification input[value="unverified"]').uncheck();
      await expect(page.locator('#radioMapStatus')).toHaveText('Mapa completo: 1 emisora añadida.');
      await expect(page.locator('#radioMapList .radioMapStation')).toHaveCount(1);
      await expect(page.locator('#radioMapList')).toContainText('Radio verificada');
      await page.locator('#radioMapVerification input[value="unverified"]').check();
      await expect(page.locator('#radioMapList .radioMapStation')).toHaveCount(2);

      if (device.viewport.width < 1024) {
        const map = await page.locator('#radioMapView').boundingBox();
        expect(Math.round(map.width)).toBe(device.viewport.width);
        expect(Math.round(map.height)).toBe(device.viewport.height);
        const before = await page.locator('.radioMapStations').boundingBox();
        await openSheet(page, 'radio');
        await expect.poll(async () => (await page.locator('.radioMapStations').boundingBox()).y).toBeLessThan(before.y - 100);
      }
      if (device.viewport.width < 1024) {
        await expect(page.locator('#radioMapSheetToggle')).toHaveAttribute('aria-expanded', 'true');
        const grip = await page.locator('#radioMapSheetToggle').boundingBox();
        await page.mouse.move(grip.x + grip.width / 2, grip.y + 30);
        await page.mouse.down();
        await page.mouse.move(grip.x + grip.width / 2, grip.y + 150, { steps: 8 });
        await page.mouse.up();
        await expect(page.locator('#radioMapSheetToggle')).toHaveAttribute('aria-expanded', 'false');
      }
      await page.locator('#radioMapClose').click();
      await expect(page.locator('#radioMapView')).toBeHidden();
      await expect(page.locator('#grid')).toBeVisible();
      await expectNoHorizontalOverflow(page);
      expect(errors).toEqual([]);
    });

    test('TV: carga diferida, deduplicación, cambio de filtro y reproducción desde el sheet', async ({ page }) => {
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      await bootTv(page);
      await expect(page.locator('#tvMap[data-map-engine]')).toHaveCount(0);
      await page.locator('#tvFuente').selectOption('Lista A');
      await expect(page.locator('#tvCount')).toContainText('3 canales de 5');
      await page.locator('#tvMapToggle').click();
      await expect(page.locator('#tvMap')).toHaveAttribute('data-map-engine', 'maplibre');
      await expectTvMapLayout(page);
      await expect(page.locator('#tvMapStatus')).toHaveText('Mapa completo: 2 canales añadidos.');
      await expect(page.locator('#tvMapList .tvMapChannel')).toHaveCount(2);
      const keysA = await page.locator('#tvMapList .tvMapChannel').evaluateAll(elements => elements.map(element => element.dataset.k));
      expect(new Set(keysA).size).toBe(keysA.length);
      await expect(page.locator('#tvMapView')).not.toContainText('400');
      await openSheet(page, 'tv');

      await page.locator('#tvMapClose').click();
      await expect(page.locator('#tvTop')).toBeVisible();
      await expect(page.locator('#tvMapView')).toBeHidden();
      await page.locator('#tvFuente').selectOption('Lista B');
      await page.locator('#tvMapToggle').click();
      await expect(page.locator('#tvMapStatus')).toHaveText('Mapa completo: 2 canales añadidos.');
      await expect(page.locator('#tvMapList')).toContainText('Canal Francia');
      await expect(page.locator('#tvMapList')).not.toContainText('Canal España');
      await openSheet(page, 'tv');
      await page.locator('#tvMapList .tvMapChannel').filter({ hasText: 'Canal Francia' }).click();
      await expect(page.locator('#tv')).toHaveClass(/watching/);
      await expect(page.locator('#tvName')).toContainText('Canal Francia');
      await page.locator('#tvToCat').click();
      await expectTvMapLayout(page);
      await expect(page.locator('#tvMapView')).toBeVisible();
      await expect(page.locator('#tvMap canvas.maplibregl-canvas')).toHaveCount(1);
      await expectNoHorizontalOverflow(page);
      expect(errors).toEqual([]);
    });

    test('TV: limpia una inicialización WebGL fallida y permite reintentar sin restos', async ({ page }) => {
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      await page.addInitScript(() => {
        window.__failWebGL = true;
        const nativeGetContext = HTMLCanvasElement.prototype.getContext;
        HTMLCanvasElement.prototype.getContext = function (type, ...args) {
          if (window.__failWebGL && /webgl/.test(type)) return null;
          return nativeGetContext.call(this, type, ...args);
        };
      });
      await bootTv(page);
      await expect(page.locator('#tvGrid .tch')).not.toHaveCount(0);
      await page.locator('#tvMapToggle').click();
      await expect(page.locator('#tvMapStatus')).toHaveText('No se pudo cargar el mapa. Comprueba la conexión y vuelve a abrirlo.');
      await expect(page.locator('#tvMap')).not.toHaveAttribute('data-map-engine', 'maplibre');
      await expect(page.locator('#tvMap canvas')).toHaveCount(0);
      await expect(page.locator('#tvGrid')).toBeHidden();
      await page.evaluate(() => { window.__failWebGL = false; });
      await page.locator('#tvMapClose').click();
      await expect(page.locator('#tvGrid .tch')).not.toHaveCount(0);
      await page.locator('#tvMapToggle').click();
      await expect(page.locator('#tvMap')).toHaveAttribute('data-map-engine', 'maplibre');
      await expectTvMapLayout(page);
      expect(errors).toEqual([]);
    });
  });
}
