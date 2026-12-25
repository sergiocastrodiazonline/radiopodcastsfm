import { test, expect } from '@playwright/test';
import { parquetWriteBuffer } from 'hyparquet-writer';
import { mkdir } from 'node:fs/promises';

const stations = [
  { nombre: 'Radio Prueba Uno', stream: 'https://example.com/uno.mp3', pais: 'España', ciudad: 'Madrid', genero: 'musica' },
  { nombre: 'Cadena Prueba Dos', stream: 'https://example.com/dos.aac', pais: 'Francia', ciudad: 'París', genero: 'general' },
];

async function boot(page, viewport) {
  if (viewport) await page.setViewportSize(viewport);
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/');
  await expect(page.locator('#dsMenu')).toHaveClass(/on/);
  await expect(page.locator('#dsCatBar')).toHaveCount(0);
  await expect(page.locator('#dsMedia')).toBeVisible();
  await expect(page.locator('#dsMenu .langBtn')).toHaveCount(0);
  return errors;
}

async function importJson(page) {
  await page.locator('#fileParquet').setInputFiles({
    name: 'prueba_radios.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(stations)),
  });
  await expect(page.locator('#grid .card')).toHaveCount(2);
  await expect(page.locator('#dsMenu')).not.toHaveClass(/on/);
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

test('escritorio: importación JSON, filtros, favoritos, idioma y reproductor dedicado', async ({ page }) => {
  const errors = await boot(page);
  await importJson(page);
  await expect(page.locator('#player')).toBeHidden();
  await expect(page.locator('#oCar')).toHaveCount(0);
  await expect(page.locator('#burger')).toBeHidden();

  await page.locator('#q').fill('cadena');
  await expect(page.locator('#grid .card')).toHaveCount(1);
  await page.locator('#q').fill('');
  await expect(page.locator('#grid .card')).toHaveCount(2);

  await page.locator('#grid .card').first().locator('[data-act="fav"]').click();
  await expect(page.locator('#grid .card').first().locator('[data-act="fav"]')).toHaveClass(/fav/);

  await page.locator('#btnOpts').click();
  await expect(page.locator('#mOpts')).toHaveClass(/on/);
  await page.locator('#mOpts [data-close]').first().click();

  await page.locator('header .langBtn').click();
  await page.locator('#langPop [data-l="en"]').click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.locator('header .langBtn .lc')).toHaveText('EN');

  await page.locator('#grid .card').first().locator('[data-act="play"]').click();
  await expect(page.locator('#player')).toBeVisible();
  await expect(page.locator('#car')).toHaveCount(0);
  await expect(page.locator('#btnExit')).toBeInViewport();
  await page.locator('#btnExit').click();
  await expect(page.locator('#player')).toBeHidden();

  await expectNoHorizontalOverflow(page);
  await mkdir('test-results/screenshots', { recursive: true });
  await page.screenshot({ path: 'test-results/screenshots/desktop-radio.png', fullPage: true });
  expect(errors).toEqual([]);
});

test('móvil: menú lateral, catálogo y reproductor apaisado', async ({ page }) => {
  const errors = await boot(page, { width: 390, height: 844 });
  await expect(page.locator('#burger')).toBeVisible();
  await importJson(page);
  await page.locator('#burger').click();
  await expect(page.locator('body')).toHaveClass(/side-on/);
  await expect(page.locator('#side')).toBeInViewport();
  await page.locator('#sideBg').click({ position: { x: 380, y: 100 } });
  await expect(page.locator('body')).not.toHaveClass(/side-on/);
  await expectNoHorizontalOverflow(page);
  await mkdir('test-results/screenshots', { recursive: true });
  await page.screenshot({ path: 'test-results/screenshots/mobile-radio.png', fullPage: true });

  await page.setViewportSize({ width: 844, height: 390 });
  await page.locator('#grid .card').first().locator('[data-act="play"]').click();
  await expect(page.locator('#player')).toBeVisible();
  await expect(page.locator('.pDedicated')).toHaveCSS('display', 'grid');
  await expect(page.locator('#btnExit')).toBeInViewport();
  await expect(page.locator('#btnPlay')).toBeInViewport();
  await page.screenshot({ path: 'test-results/screenshots/mobile-player-landscape.png' });
  await page.locator('#btnExit').click();
  expect(errors).toEqual([]);
});

test('iPad: navegación, tarjetas, opciones y selector de datos sin overflow', async ({ page }) => {
  const errors = await boot(page, { width: 820, height: 1180 });
  await importJson(page);
  await expect(page.locator('#burger')).toBeVisible();
  await expect(page.locator('#grid .card')).toHaveCount(2);
  await page.locator('#btnOpts').click();
  await expect(page.locator('#mOpts .modal')).toBeInViewport();
  await page.locator('#mOpts [data-close]').first().click();
  await expectNoHorizontalOverflow(page);
  await mkdir('test-results/screenshots', { recursive: true });
  await page.screenshot({ path: 'test-results/screenshots/ipad-radio.png', fullPage: true });
  expect(errors).toEqual([]);
});

test('Radio Browser Parquet local se procesa en el worker y genera tarjetas', async ({ page }) => {
  const errors = await boot(page);
  const buffer = parquetWriteBuffer({
    columnData: [
      { name: 'nombre', type: 'STRING', data: stations.map((station) => station.nombre) },
      { name: 'stream', type: 'STRING', data: stations.map((station) => station.stream) },
      { name: 'pais', type: 'STRING', data: stations.map((station) => station.pais) },
      { name: 'ciudad', type: 'STRING', data: stations.map((station) => station.ciudad) },
    ],
  });
  await page.locator('#fileDir').setInputFiles({
    name: 'worker_radios.parquet',
    mimeType: 'application/vnd.apache.parquet',
    buffer: Buffer.from(buffer),
  });
  await expect(page.locator('#grid .card')).toHaveCount(2);
  await expect(page.locator('#grid')).toContainText('Radio Prueba Uno');
  expect(errors).toEqual([]);
});

test.describe('iPad con entrada táctil', () => {
  test.use({ isMobile: true, hasTouch: true, deviceScaleFactor: 2 });

  test('portrait y paisaje conservan controles táctiles y navegación', async ({ page }) => {
    const errors = await boot(page, { width: 820, height: 1180 });
    await importJson(page);
    const languageHeight = await page.locator('header .langBtn').evaluate((element) => element.getBoundingClientRect().height);
    expect(languageHeight).toBeGreaterThanOrEqual(44);
    await page.locator('#burger').tap();
    await expect(page.locator('body')).toHaveClass(/side-on/);
    await page.locator('#sideBg').tap({ position: { x: 810, y: 100 } });
    await page.setViewportSize({ width: 1180, height: 820 });
    await expect(page.locator('#burger')).toBeHidden();
    await expect(page.locator('#side')).toBeVisible();
    await expectNoHorizontalOverflow(page);
    expect(errors).toEqual([]);
  });
});

test('móvil estrecho de 320 px no pierde acciones ni desborda', async ({ page }) => {
  const errors = await boot(page, { width: 320, height: 568 });
  await importJson(page);
  await expect(page.locator('#btnOpts')).toBeInViewport();
  await expect(page.locator('#btnPlay')).toBeInViewport();
  await expect(page.locator('#grid .card')).toHaveCount(2);
  await expectNoHorizontalOverflow(page);
  expect(errors).toEqual([]);
});
