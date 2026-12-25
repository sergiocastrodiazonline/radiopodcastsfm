import { test, expect } from '@playwright/test';

const stations = [
  { nombre: 'Radio Temporizador', stream: 'https://example.com/radio.mp3', pais: 'España', ciudad: 'Madrid', genero: 'musica' },
];
const proxyUrl = 'https://proxy.example.com/?url=';

async function boot(page) {
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/');
  await expect(page.locator('#dsMenu')).toHaveClass(/on/);
  return errors;
}

async function importRadio(page) {
  await page.locator('#fileParquet').setInputFiles({
    name: 'temporizador_radios.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(stations)),
  });
  await expect(page.locator('#grid .card')).toHaveCount(1);
}

async function stubMedia(page) {
  await page.addInitScript(() => {
    Object.defineProperty(HTMLMediaElement.prototype, 'paused', {
      configurable: true,
      get() { return this.__testPaused !== false; },
    });
    HTMLMediaElement.prototype.play = function () {
      this.__testPaused = false;
      this.dispatchEvent(new Event('playing'));
      return Promise.resolve();
    };
    HTMLMediaElement.prototype.pause = function () {
      this.__testPaused = true;
      this.dispatchEvent(new Event('pause'));
    };
  });
}

async function shortenStoredDeadline(page) {
  await page.evaluate(() => {
    localStorage.setItem('sleepUntil', JSON.stringify(Date.now() + 5000));
  });
  await page.reload();
}

for (const device of [
  { name: 'escritorio', viewport: { width: 1440, height: 900 } },
  { name: 'móvil', viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
  { name: 'iPad', viewport: { width: 820, height: 1180 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 },
]) {
  test.describe(`Proxy inicial · ${device.name}`, () => {
    test.use({
      viewport: device.viewport,
      isMobile: device.isMobile || false,
      hasTouch: device.hasTouch || false,
      deviceScaleFactor: device.deviceScaleFactor || 1,
    });

    test('guarda, sincroniza y restaura la configuración sin desbordar', async ({ page }) => {
      const errors = await boot(page);
      await page.locator('#dsProxy').fill(proxyUrl);
      await page.locator('#dsProxyMode').selectOption('all');
      await page.locator('#dsProxySave').click();
      await expect(page.locator('#dsProxyMsg')).toContainText('Proxy activo');
      await expect(page.locator('#oProxy')).toHaveValue(proxyUrl);
      await expect(page.locator('#oProxyMode')).toHaveValue('all');
      const saved = await page.evaluate(() => ({
        url: JSON.parse(localStorage.getItem('proxyUrl')),
        mode: JSON.parse(localStorage.getItem('proxyMode')),
      }));
      expect(saved).toEqual({ url: proxyUrl, mode: 'all' });

      await page.reload();
      await expect(page.locator('#dsMenu')).toHaveClass(/on/);
      await expect(page.locator('#dsProxy')).toHaveValue(proxyUrl);
      await expect(page.locator('#dsProxyMode')).toHaveValue('all');
      const dimensions = await page.evaluate(() => ({ viewport: innerWidth, width: document.documentElement.scrollWidth }));
      expect(dimensions.width).toBeLessThanOrEqual(dimensions.viewport + 1);
      expect(errors).toEqual([]);
    });
  });
}

test('radio: opciones, cancelación, persistencia y apagado automático', async ({ page }) => {
  await stubMedia(page);
  const errors = await boot(page);
  await importRadio(page);
  await page.locator('#grid .card [data-act="play"]').first().click();
  await expect(page.locator('#player')).toBeVisible();
  await page.locator('#btnSleep').click();
  await expect(page.locator('#mSleep')).toHaveClass(/on/);
  await expect(page.locator('#mSleep [data-sleep]')).toHaveCount(4);
  await expect(page.locator('#mSleep [data-sleep]')).toHaveText(['15 min', '30 min', '45 min', '60 min']);
  await page.locator('#mSleep [data-sleep="15"]').click();
  await expect(page.locator('#mSleep')).not.toHaveClass(/on/);
  await expect(page.locator('#btnSleep')).toHaveClass(/sleep-on/);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('sleepUntil')))).toBeGreaterThan(Date.now() + 14 * 60_000);

  await page.locator('#btnSleep').click();
  await expect(page.locator('#sleepCancel')).toBeVisible();
  await page.locator('#sleepCancel').click();
  await expect(page.locator('#btnSleep')).not.toHaveClass(/sleep-on/);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('sleepUntil')))).toBe(0);
  await page.locator('#mSleep [data-close]').click();

  await page.locator('#mSleep').waitFor({ state: 'hidden' });
  await page.locator('#btnSleep').click();
  await page.locator('#mSleep [data-sleep="15"]').click();
  await shortenStoredDeadline(page);
  await expect(page.locator('#dsMenu')).toHaveClass(/on/);
  await expect(page.locator('#grid .card')).toHaveCount(0);
  await importRadio(page);
  await page.locator('#grid .card [data-act="play"]').first().click();
  await expect(page.locator('#pState')).toHaveText('EN DIRECTO');
  await expect(page.locator('#pState')).toHaveText(/EN PAUSA|PAUSADO/, { timeout: 12_000 });
  await expect(page.locator('#btnSleep')).not.toHaveClass(/sleep-on/);
  expect(errors).toEqual([]);
});
