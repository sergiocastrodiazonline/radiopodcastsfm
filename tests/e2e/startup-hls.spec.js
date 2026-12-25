import { test, expect } from '@playwright/test';

async function bootWithoutHls(page) {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => {
    if (message.type() === 'error' && /RMAP\.refresh|decodificadores|mpegurl/i.test(message.text())) errors.push(message.text());
  });
  await page.addInitScript(() => {
    const nativeCanPlay = HTMLMediaElement.prototype.canPlayType;
    HTMLMediaElement.prototype.canPlayType = function (type) {
      return /mpegurl/i.test(type) ? '' : nativeCanPlay.call(this, type);
    };
    Object.defineProperty(window, 'Hls', { configurable: true, value: { isSupported: () => false } });
  });
  await page.route(/^https:\/\//, route => {
    if (route.request().url().includes('/json/stations/search')) return route.fulfill({ contentType: 'application/json', body: '[]' });
    return route.abort();
  });
  await page.goto('/');
  await expect(page.locator('#dsMenu')).toHaveClass(/on/);
  return errors;
}

for (const device of [
  { name: 'escritorio', viewport: { width: 1440, height: 900 } },
  { name: 'móvil', viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
  { name: 'iPad', viewport: { width: 820, height: 1180 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 },
]) {
  test.describe(`Arranque y HLS no compatible · ${device.name}`, () => {
    test.use({
      viewport: device.viewport, isMobile: device.isMobile || false,
      hasTouch: device.hasTouch || false, deviceScaleFactor: device.deviceScaleFactor || 1,
    });

    test('no asigna M3U8 al elemento multimedia y el cambio de idioma no rompe RMAP', async ({ page }) => {
      const errors = await bootWithoutHls(page);
      await page.locator('#fileParquet').setInputFiles({
        name: 'hls_radios.json', mimeType: 'application/json',
        buffer: Buffer.from(JSON.stringify([{ nombre: 'Radio HLS', stream: 'https://media.example.test/directo.m3u8' }])),
      });
      await expect(page.locator('#grid .card')).toHaveCount(1);
      await page.locator('#grid .card [data-act="play"]').click();
      await expect(page.locator('#pState')).toHaveText('ERROR');
      await expect(page.locator('#pNote')).toContainText('faltan HLS nativo y Media Source Extensions');
      expect(await page.locator('#audio').getAttribute('src')).not.toContain('.m3u8');

      await page.locator('header .langBtn').click();
      await page.locator('#langPop [data-l="en"]').click();
      await expect(page.locator('html')).toHaveAttribute('lang', 'en');
      await page.locator('header .langBtn').click();
      await page.locator('#langPop [data-l="es"]').click();
      await expect(page.locator('html')).toHaveAttribute('lang', 'es');
      expect(errors).toEqual([]);
    });
  });
}
