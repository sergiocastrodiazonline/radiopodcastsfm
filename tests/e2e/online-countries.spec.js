import { test, expect } from '@playwright/test';

const rbCountries = [
  { name: 'ES', stationcount: 120 },
  { name: 'FR', stationcount: 100 },
  { name: 'DE', stationcount: 90 },
  { name: 'IT', stationcount: 80 },
  { name: 'PT', stationcount: 70 },
  { name: 'GB', stationcount: 60 },
];

async function boot(page, source = 'rb') {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript(src => {
    localStorage.setItem('onlineSel:' + src, JSON.stringify({ all: false, countries: [src === 'rb' ? 'ES' : 'España'], filters: [] }));
  }, source);
  await page.goto('/');
  await expect(page.locator('#dsMenu')).toHaveClass(/on/);
  return errors;
}

async function putCache(page, key, value) {
  await page.evaluate(async ({ key, value }) => {
    const db = await new Promise((resolve, reject) => {
      const request = indexedDB.open('radiofm', 1);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    await new Promise((resolve, reject) => {
      const transaction = db.transaction('kv', 'readwrite');
      transaction.objectStore('kv').put(value, key);
      transaction.oncomplete = resolve;
      transaction.onerror = () => reject(transaction.error);
    });
    db.close();
  }, { key, value });
}

async function expectNoOverflow(page) {
  const size = await page.evaluate(() => ({
    viewport: innerWidth,
    document: document.documentElement.scrollWidth,
    body: document.body.scrollWidth,
  }));
  expect(size.document).toBeLessThanOrEqual(size.viewport + 1);
  expect(size.body).toBeLessThanOrEqual(size.viewport + 1);
}

for (const device of [
  { name: 'escritorio', viewport: { width: 1440, height: 900 } },
  { name: 'móvil', viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
  { name: 'iPad', viewport: { width: 820, height: 1180 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 },
]) {
  test.describe(`Listado de países online · ${device.name}`, () => {
    test.use({
      viewport: device.viewport,
      isMobile: device.isMobile || false,
      hasTouch: device.hasTouch || false,
      deviceScaleFactor: device.deviceScaleFactor || 1,
    });

    test('muestra todo el catálogo aunque solo hubiera un país guardado', async ({ page }) => {
      await page.route('**/json/countrycodes?*', route => route.fulfill({ json: rbCountries }));
      const errors = await boot(page);
      await page.locator('#dsRadio').click();
      await page.locator('#dsSourceOnline').click();
      const options = page.locator('#dsPickCountries [data-country]');
      await expect(options).toHaveCount(rbCountries.length);
      await expect(page.locator('#dsPickCountries [data-country="ES"]')).toBeChecked();
      await expect(page.locator('#dsPickCountries [data-country="FR"]')).not.toBeChecked();
      await expect(page.locator('#dsPickCountryN')).toContainText('6 disponibles');
      await expect(page.locator('#dsPickCountryN')).toContainText('1 seleccionados');
      await expect(page.locator('#dsPickSearch')).toHaveValue('');

      await page.locator('#dsPickSearch').fill('fran');
      await expect(page.locator('#dsPickCountries [data-country]:visible')).toHaveCount(1);
      await expect(page.locator('#dsPickCountries [data-country="FR"]')).toBeVisible();
      await page.locator('#dsPickSearch').fill('');
      await expect(page.locator('#dsPickCountries [data-country]:visible')).toHaveCount(rbCountries.length);

      await page.locator('#dsPickCountries').evaluate(element => { element.scrollTop = element.scrollHeight; });
      await page.locator('#dsPickBack').click();
      await page.locator('#dsRadio').click();
      await page.locator('#dsSourceOnline').click();
      await expect(options).toHaveCount(rbCountries.length);
      expect(await page.locator('#dsPickCountries').evaluate(element => element.scrollTop)).toBe(0);
      await expectNoOverflow(page);
      expect(errors).toEqual([]);
    });
  });
}

test('Radio Browser recupera la lista completa guardada si falla la red', async ({ page }) => {
  await page.route('**/json/countrycodes?*', route => route.abort('failed'));
  const errors = await boot(page);
  await putCache(page, 'dsCache:countries:rb', {
    t: 1,
    list: rbCountries.map(row => ({ id: row.name, name: row.name, count: row.stationcount })),
  });
  await page.reload();
  await expect(page.locator('#dsMenu')).toHaveClass(/on/);
  await page.locator('#dsRadio').click();
  await page.locator('#dsSourceOnline').click();
  await expect(page.locator('#dsPickCountries [data-country]')).toHaveCount(rbCountries.length);
  await expect(page.locator('#dsPickCountries [data-country="ES"]')).toBeChecked();
  await expect(page.locator('#dsPickLoading')).toBeHidden();
  expect(errors).toEqual([]);
});
