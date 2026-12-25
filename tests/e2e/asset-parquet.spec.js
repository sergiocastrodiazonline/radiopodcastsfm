import { test, expect } from '@playwright/test';
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';

const filename = 'radios_radiobrowser.parquet';
const assetPath = new URL(`../../assets/${filename}`, import.meta.url);

// No se adjuntan datos al cambio: coloca tu Parquet en /assets antes de compilar y ejecutar.
test.skip(!existsSync(assetPath), `Requiere assets/${filename}; el archivo no se incluye en esta entrega`);

test('descubre y abre el Parquet incluido por Vite desde assets', async ({ page }) => {
  const parquet = await readFile(assetPath);
  await page.route(`**/assets/${filename.replace('.parquet', '')}*.parquet*`, route => route.fulfill({
    status: 200,
    headers: {
      'content-type': 'application/vnd.apache.parquet',
      'content-length': String(parquet.byteLength),
    },
    body: parquet,
  }));
  await page.route('**/data/**', route => route.fulfill({ status: 404, body: '' }));
  await page.goto('/');
  const dataset = page.locator(`.dsCardMain[data-ds="asset:${filename}"]`);
  await expect(dataset).toBeVisible();
  await expect(dataset).toContainText('incluido en la compilación');
  await dataset.click();
  await expect(page.locator('#dsMenu')).not.toHaveClass(/on/);
  await expect(page.locator('#grid .card').first()).toBeVisible();
  await expect(page.locator('#subtitle')).not.toContainText('Selecciona');
});
