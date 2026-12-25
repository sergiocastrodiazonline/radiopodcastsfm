import { test, expect } from '@playwright/test';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const baseStation = [{ nombre: 'Radio base', stream: 'https://example.com/base.mp3', pais: 'España', genero: 'musica' }];

async function bootRadio(page) {
  await page.route('**/data/index.json*', route => route.fulfill({ json: [{ name: 'base_radios.json' }] }));
  await page.route('**/data/base_radios.json*', route => route.fulfill({ json: baseStation }));
  await page.goto('/');
  await expect(page.locator('#dsMenu')).toHaveClass(/on/);
  await expect(page.locator('#dsAdd')).toHaveCount(0);
  await expect(page.locator('#dsFolder')).toHaveCount(0);
  await expect(page.locator('.cookie-banner')).toHaveCount(0);
  await page.locator('#dsRadio').click();
  await page.locator('#dsSourceOffline').click();
  await expect(page.locator('#grid .card')).toHaveCount(1);
}

async function openAddStation(page) {
  await page.locator('#btnOpts').click();
  await page.locator('#oAdd').click();
  await expect(page.locator('#mAdd')).toHaveClass(/on/);
}

for (const device of [
  { name: 'escritorio', viewport: { width: 1440, height: 900 } },
  { name: 'móvil', viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
  { name: 'iPad', viewport: { width: 820, height: 1180 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 },
]) {
  test.describe(`Importación de emisoras y caché · ${device.name}`, () => {
    test.use({
      viewport: device.viewport,
      isMobile: device.isMobile || false,
      hasTouch: device.hasTouch || false,
      deviceScaleFactor: device.deviceScaleFactor || 1,
    });

    test('importa archivos y directorios desde Añadir emisora sin usar cookies', async ({ page }) => {
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      await bootRadio(page);

      await page.locator('#btnOpts').click();
      await page.locator('#oCacheDias').selectOption('30');
      await page.locator('#oAdd').click();
      const fileChooserPromise = page.waitForEvent('filechooser');
      await page.locator('#aListFiles').click();
      const fileChooser = await fileChooserPromise;
      await fileChooser.setFiles({
        name: 'streams.txt',
        mimeType: 'text/plain',
        buffer: Buffer.from('https://example.com/emisora-desde-archivo.mp3\n'),
      });
      await expect(page.locator('#dsMenu')).not.toHaveClass(/on/);
      await expect(page.locator('#grid .card')).toHaveCount(1);
      await expect(page.locator('#grid')).toContainText('Canal 1');

      await openAddStation(page);
      const directory = await mkdtemp(join(tmpdir(), 'mi-radio-e2e-'));
      try {
        await writeFile(join(directory, 'lista.m3u'), '#EXTM3U\n#EXTINF:-1,Radio directorio uno\nhttps://example.com/uno.mp3\n#EXTINF:-1,Radio directorio dos\nhttps://example.com/dos.mp3\n');
        await writeFile(join(directory, 'mas.txt'), 'https://example.com/tres.mp3\n');
        const directoryChooserPromise = page.waitForEvent('filechooser');
        await page.locator('#aListFolder').click();
        const directoryChooser = await directoryChooserPromise;
        await directoryChooser.setFiles(directory);
        await expect(page.locator('#dsMenu')).toHaveClass(/on/);
        await expect(page.locator('#dsList')).toContainText('Lista');
        await expect(page.locator('#dsList')).toContainText('Mas');
        await expect(page.locator('#dsAdd')).toHaveCount(0);
        await expect(page.locator('#dsFolder')).toHaveCount(0);
      } finally {
        await rm(directory, { recursive: true, force: true });
      }

      expect(await page.evaluate(() => JSON.parse(localStorage.getItem('cacheDias')))).toBe(30);
      expect(await page.evaluate(() => document.cookie)).toBe('');
      await page.reload();
      expect(await page.evaluate(() => JSON.parse(localStorage.getItem('cacheDias')))).toBe(30);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
      expect(errors).toEqual([]);
    });
  });
}
