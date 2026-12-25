import { test, expect } from '@playwright/test';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PLAYLIST_FORMATS, serializePlaylist } from '../../src/services/playlistFormats.js';

const entries = [{
  nombre: 'Radio Formatos', stream: 'https://media.example.test/directo.mp3?a=1&b=2',
  pais: 'España', ciudad: 'Madrid', grupo: 'Pruebas', generos: 'noticias',
}];
const exported = Object.fromEntries(PLAYLIST_FORMATS.map(format => [format, serializePlaylist(entries, format, 'Prueba de formatos')]));

async function boot(page) {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript(() => {
    localStorage.setItem('tv.cfg', JSON.stringify({
      fuentes: [], epgs: [], estado: {}, favoritos: [], ultimo: null, volumen: 80,
      reanudar: false, iniciar: false, segundoPlano: true, soloAudio: false,
      predefinidas: [], iptvepg: {},
    }));
  });
  await page.route(/\.(?:m3u8?|xml(?:\.gz)?)(?:[?#].*)?$/i, route => route.fulfill({
    contentType: /\.xml/i.test(route.request().url()) ? 'application/xml' : 'audio/x-mpegurl',
    body: /\.xml/i.test(route.request().url()) ? '<tv></tv>' : '#EXTM3U\n',
  }));
  await page.goto('/');
  await expect(page.locator('#dsMenu')).toHaveClass(/on/);
  return errors;
}

async function openTv(page) {
  await page.locator('#dsTv').click();
  await expect(page.locator('body')).toHaveClass(/tv-on/);
}

async function sourceCount(page) {
  return page.evaluate(() => new Promise(resolve => {
    const request = indexedDB.open('radiofm');
    request.onsuccess = () => {
      const get = request.result.transaction('kv').objectStore('kv').get('tv:config');
      get.onsuccess = () => resolve(get.result.fuentes.length);
    };
  }));
}

async function expectNoOverflow(page) {
  const size = await page.evaluate(() => ({ viewport: innerWidth, document: document.documentElement.scrollWidth, body: document.body.scrollWidth }));
  expect(size.document).toBeLessThanOrEqual(size.viewport + 1);
  expect(size.body).toBeLessThanOrEqual(size.viewport + 1);
}

for (const device of [
  { name: 'escritorio', viewport: { width: 1440, height: 900 } },
  { name: 'móvil', viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
  { name: 'iPad', viewport: { width: 820, height: 1180 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 },
]) {
  test.describe(`Listas en nueve formatos · ${device.name}`, () => {
    test.use({
      viewport: device.viewport, isMobile: device.isMobile || false,
      hasTouch: device.hasTouch || false, deviceScaleFactor: device.deviceScaleFactor || 1,
    });

    test('importa y exporta radio en CSV, XML, JSON, M3U, M3U8, PLS, TXT, XSPF y TTL', async ({ page }) => {
      test.setTimeout(120_000);
      const errors = await boot(page);
      for (const format of PLAYLIST_FORMATS) {
        const file = exported[format];
        await page.locator('#fileParquet').setInputFiles({ name: `radio.${file.extension}`, mimeType: file.mime, buffer: Buffer.from(file.content) });
        await expect(page.locator('#grid .card')).toHaveCount(1);
        await expect(page.locator('#grid')).toContainText('Radio Formatos');
      }
      await expect(page.locator('#eFmt option')).toHaveText([
        /JSON/, /CSV/, /XML/, /M3U$/, /M3U8/, /PLS/, /TXT/, /XSPF/, /TTL/, /Parquet/,
      ]);
      for (const format of PLAYLIST_FORMATS) {
        await page.locator('#btnOpts').click();
        await page.locator('#oExp').click();
        await expect(page.locator('#mExp')).toHaveClass(/on/);
        await page.locator('#eFmt').selectOption(format);
        const pending = page.waitForEvent('download');
        await page.locator('#eGo').click();
        const download = await pending;
        expect(download.suggestedFilename()).toMatch(new RegExp(`\\.${format}$`, 'i'));
        expect(await download.failure()).toBeNull();
        if (format === 'm3u' || format === 'm3u8') {
          const stream = await download.createReadStream();
          const chunks = [];
          for await (const chunk of stream) chunks.push(chunk);
          const text = Buffer.concat(chunks).toString('utf8');
          expect(text).toContain('?a=1&b=2');
          expect(text).not.toContain('&amp;');
        }
      }
      await expectNoOverflow(page);
      expect(errors).toEqual([]);
    });

    test('importa un directorio mixto y reimporta todas las exportaciones de TV', async ({ page }) => {
      test.setTimeout(120_000);
      const errors = await boot(page);
      const directory = await mkdtemp(join(tmpdir(), 'mi-radio-listas-'));
      try {
        await mkdir(join(directory, 'subcarpeta'));
        await writeFile(join(directory, 'uno.txt'), 'Canal Uno | https://media.example.test/uno.m3u8\n');
        await writeFile(join(directory, 'dos.csv'), 'nombre,stream,grupo\nCanal Dos,https://media.example.test/dos.m3u8,Pruebas\n');
        await writeFile(join(directory, 'subcarpeta', 'tres.xspf'), '<?xml version="1.0"?><playlist version="1" xmlns="http://xspf.org/ns/0/"><trackList><track><location>https://media.example.test/tres.m3u8</location><title>Canal Tres</title></track></trackList></playlist>');
        await writeFile(join(directory, 'ignorar.dat'), 'no es una lista');
        await openTv(page);
        const initialSources = await sourceCount(page);
        await page.locator('#tvMenuBtn').click();
        await page.locator('#tmAdd').click();
        await expect(page.locator('#mTvSrc')).toHaveClass(/on/);
        await expect(page.locator('#tvDirM3u')).toHaveAttribute('webkitdirectory', '');
        await page.locator('#tvDirM3u').setInputFiles(directory);
        await expect(page.locator('#mTvSrc')).not.toHaveClass(/on/);
        await expect(page.locator('#tvGrid .tch')).toHaveCount(3);
        expect(await sourceCount(page)).toBe(initialSources + 3);

        for (const format of PLAYLIST_FORMATS) {
          await page.locator('#tvMenuBtn').click();
          await page.locator('#tmExp').click();
          await expect(page.locator('#mTvExp')).toHaveClass(/on/);
          await page.locator('#tvxFmt').selectOption(format);
          const pending = page.waitForEvent('download');
          await page.locator('#tvxGo').click();
          const download = await pending;
          expect(download.suggestedFilename()).toMatch(new RegExp(`\\.${format}$`, 'i'));
          const path = await download.path();
          expect(path).toBeTruthy();

          await page.locator('#tvMenuBtn').click();
          await page.locator('#tmAdd').click();
          const stream = await download.createReadStream();
          const chunks = [];
          for await (const chunk of stream) chunks.push(chunk);
          await page.locator('#tvFileM3u').setInputFiles({ name: download.suggestedFilename(), mimeType: 'application/octet-stream', buffer: Buffer.concat(chunks) });
          await expect(page.locator('#mTvSrc')).not.toHaveClass(/on/);
          expect(await sourceCount(page)).toBe(initialSources + 4 + PLAYLIST_FORMATS.indexOf(format));
        }
        await expect(page.locator('#tvGrid .tch')).toHaveCount(3);
        await expectNoOverflow(page);
        expect(errors).toEqual([]);
      } finally {
        await rm(directory, { recursive: true, force: true });
      }
    });
  });
}
