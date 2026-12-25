import { test, expect } from '@playwright/test';
import { parquetWriteBuffer } from 'hyparquet-writer';

const rows = [{ nombre: 'Radio Parquet', stream: 'https://example.com/parquet.mp3', pais: 'España', genero: 'musica', latitud: 40.4168, longitud: -3.7038 }];
const pixel = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScL9WQAAAABJRU5ErkJggg==', 'base64');

test('recupera un footer Parquet seguido de bytes sobrantes', async ({ page }) => {
  const valid = parquetWriteBuffer({ columnData: [
    { name: 'nombre', type: 'STRING', data: rows.map(row => row.nombre) },
    { name: 'stream', type: 'STRING', data: rows.map(row => row.stream) },
    { name: 'pais', type: 'STRING', data: rows.map(row => row.pais) },
  ] });
  await page.goto('/');
  await page.locator('#fileParquet').setInputFiles({ name: 'recuperado.parquet', mimeType: 'application/octet-stream', buffer: Buffer.concat([Buffer.from(valid), Buffer.from('trailing-data')]) });
  await expect(page.locator('#grid .card')).toHaveCount(1);
  await expect(page.locator('#grid')).toContainText('Radio Parquet');
});

test('detecta JSON con extensión Parquet y explica un footer realmente ausente', async ({ page }) => {
  await page.goto('/');
  await page.locator('#fileParquet').setInputFiles({ name: 'realmente-json.parquet', mimeType: 'application/octet-stream', buffer: Buffer.from(JSON.stringify(rows)) });
  await expect(page.locator('#grid .card')).toHaveCount(1);
  await expect(page.locator('#grid')).toContainText('Radio Parquet');
  await page.locator('[data-nav="sets"]').click();
  await page.locator('#fileParquet').setInputFiles({ name: 'incompleto.parquet', mimeType: 'application/octet-stream', buffer: Buffer.from('PAR1archivo-incompleto') });
  await expect(page.locator('#toast')).toContainText('incompleto o dañado');
  await expect(page.locator('#toast')).toContainText('PAR1');
});

test('MapLibre usa el worker empaquetado por Vite y muestra las burbujas sin errores de zoom', async ({ page }) => {
  const errors = [];
  const workerRequests = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  page.on('request', request => { if (/worker/i.test(request.url())) workerRequests.push(request.url()); });
  await page.route('https://tile.openstreetmap.org/**', route => route.fulfill({ contentType: 'image/png', body: pixel }));
  await page.route('https://demotiles.maplibre.org/font/**', route => route.fulfill({ contentType: 'application/x-protobuf', body: '' }));
  await page.goto('/');
  await page.locator('#fileParquet').setInputFiles({ name: 'mapa.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(rows)) });
  await expect(page.locator('#grid .card')).toHaveCount(1);
  await page.locator('[data-nav="map"]').click();
  await expect(page.locator('#radioMap')).toHaveAttribute('data-map-engine', 'maplibre');
  await expect(page.locator('#radioMap canvas.maplibregl-canvas')).toBeVisible();
  await expect(page.locator('#radioMapStatus')).toHaveText('Mapa completo: 1 emisora añadida.');
  expect(workerRequests.every(url => !url.includes('/node_modules/.vite/deps/maplibre-gl-worker'))).toBe(true);
  expect(errors.filter(message => /Worker failed|clusterMaxZoom|maxzoom|NS_ERROR_CORRUPTED_CONTENT/i.test(message))).toEqual([]);
});
