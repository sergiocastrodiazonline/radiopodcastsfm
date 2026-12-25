import { test, expect } from '@playwright/test';
import { mkdir } from 'node:fs/promises';

const localStations = [{ nombre: 'Radio anterior', stream: 'https://example.com/anterior.mp3', pais: 'España', genero: 'musica' }];

async function boot(page) {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/');
  await expect(page.locator('#dsMenu')).toHaveClass(/on/);
  return errors;
}

async function importLocal(page) {
  await page.locator('#fileParquet').setInputFiles({ name: 'anterior_radios.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(localStations)) });
  await expect(page.locator('#grid .card')).toHaveCount(1);
}

async function mockRadioBrowser(page, delayed = false) {
  const searches = [];
  let release;
  const gate = delayed ? new Promise(resolve => { release = resolve; }) : null;
  await page.route('**/json/countrycodes?*', route => route.fulfill({ json: [
    { name: 'ES', stationcount: 120 }, { name: 'FR', stationcount: 90 },
  ] }));
  await page.route('**/json/stations/search?*', async route => {
    const url = new URL(route.request().url());
    searches.push(url);
    if (gate) await gate;
    const country = url.searchParams.get('countrycode') || 'ES';
    const rows = [{ stationuuid: 'shared', name: 'Radio seleccionada', url_resolved: 'https://example.com/seleccionada.mp3', url: '', homepage: '', countrycode: country, country: country, state: '', tags: 'rock,24/7', votes: 500, lastcheckok: 1 }];
    if (country === 'ES' && url.searchParams.get('tag') === 'rock') rows.push({ stationuuid: 'rock-es', name: 'Rock España', url_resolved: 'https://example.com/rock.mp3', url: '', homepage: '', countrycode: 'ES', country: 'Spain', state: '', tags: 'rock', votes: 400, lastcheckok: 1 });
    await route.fulfill({ json: rows });
  });
  return { searches, release: () => release?.() };
}

async function expectNoOverflow(page) {
  const dimensions = await page.evaluate(() => ({ viewport: innerWidth, document: document.documentElement.scrollWidth, body: document.body.scrollWidth }));
  expect(dimensions.document).toBeLessThanOrEqual(dimensions.viewport + 1);
  expect(dimensions.body).toBeLessThanOrEqual(dimensions.viewport + 1);
}

test('cambia de conjunto, bloquea Conjunto completo y descarga solo la selección', async ({ page }) => {
  const { searches, release } = await mockRadioBrowser(page, true);
  const errors = await boot(page);
  await importLocal(page);
  await page.locator('[data-nav="sets"]').click();
  await page.locator('#dsRadio').click();
  await expect(page.locator('#dsSourcePicker')).toBeVisible();
  await page.locator('#dsSourceOnline').click();
  await expect(page.locator('#dsPicker')).toBeVisible();
  await expect(page.locator('#dsPickCountries [data-country="ES"]')).toBeVisible();
  await expect(page.locator('body')).toHaveClass(/no-ds/);
  await expect(page.locator('#grid .card')).toHaveCount(0);
  await expect(page.locator('#btnCloseSet')).toBeHidden();

  await page.locator('#dsPickAll').check();
  await expect(page.locator('#dsPickCountries [data-country="ES"]')).toBeDisabled();
  await expect(page.locator('#dsPickFilters [data-filter="top100"]')).toBeDisabled();
  await expect(page.locator('#dsPickSearch')).toBeDisabled();
  await page.locator('#dsPickAll').uncheck();
  await expect(page.locator('#dsPickApply')).toBeDisabled();

  for (const country of ['ES', 'FR']) await page.locator(`#dsPickCountries [data-country="${country}"]`).check();
  for (const filter of ['top100', '247', 'rock']) await page.locator(`#dsPickFilters [data-filter="${filter}"]`).check();
  await expect(page.locator('#dsPickSummary')).toContainText('2 países');
  await expect(page.locator('#dsPickSummary')).toContainText('3 filtros');
  await page.locator('#dsPickApply').click();
  await expect(page.locator('#dsBusy')).toBeVisible();
  await expect(page.locator('#dsMenu')).toHaveClass(/on/);
  await expect(page.locator('body')).toHaveClass(/no-ds/);
  await expect(page.locator('#grid .card')).toHaveCount(0);
  release();

  await expect(page.locator('#grid .card')).toHaveCount(2);
  await expect(page.locator('#dsMenu')).not.toHaveClass(/on/);
  await expect(page.locator('#btnCloseSet')).toBeVisible();
  const selectedSearches = searches.filter(url => url.searchParams.has('countrycode'));
  expect(selectedSearches).toHaveLength(4);
  for (const url of selectedSearches) {
    expect(url.searchParams.get('limit')).toBe('100');
    expect(['ES', 'FR']).toContain(url.searchParams.get('countrycode'));
    expect(['24/7', 'rock']).toContain(url.searchParams.get('tag'));
  }
  const saved = await page.evaluate(() => new Promise(resolve => {
    const request = indexedDB.open('radiofm');
    request.onsuccess = () => {
      const get = request.result.transaction('kv').objectStore('kv').get('online:selections');
      get.onsuccess = () => resolve(get.result.rb);
    };
  }));
  expect(saved.countries).toEqual(['ES', 'FR']);
  expect(saved.filters).toEqual(['247', 'rock', 'top100']);
  expect(errors).toEqual([]);
});

test('la X del menú descarga el conjunto activo y conserva el selector abierto', async ({ page }) => {
  const errors = await boot(page);
  await importLocal(page);
  await expect(page.locator('#btnCloseSet')).toBeVisible();
  await page.locator('#btnCloseSet').click();
  await expect(page.locator('#grid .card')).toHaveCount(0);
  await expect(page.locator('body')).toHaveClass(/no-ds/);
  await expect(page.locator('#dsMenu')).toHaveClass(/on/);
  await expect(page.locator('#btnCloseSet')).toBeHidden();
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('lastDs')))).toBe('');
  expect(errors).toEqual([]);
});

for (const device of [
  { name: 'escritorio', viewport: { width: 1440, height: 900 } },
  { name: 'móvil', viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
  { name: 'iPad', viewport: { width: 820, height: 1180 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 },
]) {
  test.describe(`Selector online · ${device.name}`, () => {
    test.use({ viewport: device.viewport, isMobile: device.isMobile || false, hasTouch: device.hasTouch || false, deviceScaleFactor: device.deviceScaleFactor || 1 });

    test('países, filtros y acciones no desbordan', async ({ page }) => {
      await mockRadioBrowser(page);
      const errors = await boot(page);
      await page.locator('#dsRadio').click();
      await page.locator('#dsSourceOnline').click();
      await expect(page.locator('#dsPickCountries [data-country="ES"]')).toBeVisible();
      await expect(page.locator('#dsPickFilters [data-filter]')).toHaveCount(10);
      await page.locator('#dsPickSearch').fill('esp');
      await expect(page.locator('#dsPickCountries [data-country="ES"]')).toBeVisible();
      await expect(page.locator('#dsPickCountries [data-country="FR"]')).toBeHidden();
      await page.locator('#dsPickSearch').fill('');
      await page.locator('#dsPickAll').check();
      const height = await page.locator('.dsOptionAll').evaluate(element => element.getBoundingClientRect().height);
      expect(height).toBeGreaterThanOrEqual(44);
      await expectNoOverflow(page);
      await mkdir('test-results/screenshots', { recursive: true });
      await page.screenshot({ path: `test-results/screenshots/online-picker-${device.name}.png`, fullPage: true });
      await page.locator('#dsPickBack').click();
      await expect(page.locator('#dsPicker')).toBeHidden();
      await expect(page.locator('#dsSourcePicker')).toBeHidden();
      await expect(page.locator('#dsMedia')).toBeVisible();
      await expect(page.locator('#dsList')).toBeHidden();
      expect(errors).toEqual([]);
    });
  });
}
