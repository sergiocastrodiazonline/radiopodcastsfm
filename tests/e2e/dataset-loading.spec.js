import { test, expect } from '@playwright/test';

const localStations = [{ nombre: 'Radio anterior', stream: 'https://example.com/anterior.mp3', pais: 'España', genero: 'musica' }];

async function mockDelayedRadioBrowser(page) {
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  await page.route('**/json/countrycodes?*', route => route.fulfill({ json: [
    { name: 'ES', stationcount: 1 },
  ] }));
  await page.route('**/json/stations/search?*', async route => {
    await gate;
    await route.fulfill({ json: [{
      stationuuid: 'radio-seleccionada',
      name: 'Radio seleccionada',
      url_resolved: 'https://example.com/seleccionada.mp3',
      url: '', homepage: '', countrycode: 'ES', country: 'Spain', state: '', tags: 'rock', votes: 500, lastcheckok: 1,
    }] });
  });
  return () => release();
}

async function expectInsideViewport(page, selector) {
  const box = await page.locator(selector).boundingBox();
  const viewport = page.viewportSize();
  expect(box).not.toBeNull();
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.y).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(viewport.width + 1);
  expect(box.y + box.height).toBeLessThanOrEqual(viewport.height + 1);
}

for (const device of [
  { name: 'escritorio', viewport: { width: 1440, height: 900 } },
  { name: 'móvil', viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
  { name: 'iPad', viewport: { width: 820, height: 1180 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 },
]) {
  test.describe(`Cargando conjunto · ${device.name}`, () => {
    test.use({
      viewport: device.viewport,
      isMobile: device.isMobile || false,
      hasTouch: device.hasTouch || false,
      deviceScaleFactor: device.deviceScaleFactor || 1,
    });

    test('el mensaje y Cancelar permanecen visibles aunque el menú tenga desplazamiento', async ({ page }) => {
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      const release = await mockDelayedRadioBrowser(page);
      await page.goto('/');
      await expect(page.locator('#dsMenu')).toHaveClass(/on/);
      await page.locator('#fileParquet').setInputFiles({
        name: 'anterior_radios.json',
        mimeType: 'application/json',
        buffer: Buffer.from(JSON.stringify(localStations)),
      });
      await expect(page.locator('#grid .card')).toHaveCount(1);
      await page.locator('[data-nav="sets"]').click();
      await page.locator('#dsRadio').click();
      await page.locator('#dsSourceOnline').click();
      await page.locator('#dsPickCountries [data-country="ES"]').check();
      await page.locator('#dsPickApply').click();
      await expect(page.locator('#dsBusy')).toBeVisible();
      await expect(page.locator('#dsBusy')).toHaveAttribute('aria-live', 'polite');
      await expect(page.locator('#dsBusy')).toHaveAttribute('aria-atomic', 'true');
      await expect(page.locator('#dsBusyText')).toContainText('Cargando');
      await page.locator('#dsMenu').evaluate(menu => { menu.scrollTop = menu.scrollHeight; });
      await expectInsideViewport(page, '#dsBusy');
      await expectInsideViewport(page, '#dsBusyText');
      await expectInsideViewport(page, '#dsBusyCancel');
      const dimensions = await page.evaluate(() => ({
        viewport: innerWidth,
        document: document.documentElement.scrollWidth,
        body: document.body.scrollWidth,
      }));
      expect(dimensions.document).toBeLessThanOrEqual(dimensions.viewport + 1);
      expect(dimensions.body).toBeLessThanOrEqual(dimensions.viewport + 1);
      release();
      await expect(page.locator('#grid .card')).toHaveCount(1);
      await expect(page.locator('#dsBusy')).toBeHidden();
      expect(errors).toEqual([]);
    });
  });
}
