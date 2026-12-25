import { test, expect } from '@playwright/test';

const RADIO_M3U = '#EXTM3U\n#EXTINF:-1 tvg-country="ES",Radio guardada\nhttps://example.com/radio.mp3\n';
const TV_M3U = '#EXTM3U\n#EXTINF:-1 tvg-country="ES",Canal de televisión\nhttps://example.com/tv.mp4\n';
const GENERAL_HISTORY = [{ song: 'Historial principal intacto' }];

async function mockBrowser(page) {
  const metadataRequests = [];
  await page.addInitScript(history => {
    localStorage.setItem('hist', JSON.stringify(history));
    const sources = new WeakMap();
    Object.defineProperty(HTMLMediaElement.prototype, 'src', {
      configurable: true,
      get() { return sources.get(this) || ''; },
      set(value) { sources.set(this, value); },
    });
    Object.defineProperty(HTMLMediaElement.prototype, 'currentSrc', {
      configurable: true,
      get() { return this.src; },
    });
    Object.defineProperty(HTMLMediaElement.prototype, 'play', {
      configurable: true,
      value() { this.dispatchEvent(new Event('playing')); return new Promise(() => {}); },
    });
    Object.defineProperty(HTMLMediaElement.prototype, 'pause', {
      configurable: true,
      value() { this.dispatchEvent(new Event('pause')); },
    });
    Object.defineProperty(HTMLMediaElement.prototype, 'load', { configurable: true, value() {} });
  }, GENERAL_HISTORY);
  await page.route('**/*.m3u*', route => route.fulfill({ contentType: 'audio/x-mpegurl', body: '#EXTM3U\n' }));
  await page.route('**/*.xml*', route => route.fulfill({ contentType: 'application/xml', body: '<tv></tv>' }));
  await page.route('https://example.com/radios.m3u', route => route.fulfill({ contentType: 'audio/x-mpegurl', body: RADIO_M3U }));
  await page.route('https://example.com/television.m3u', route => route.fulfill({ contentType: 'audio/x-mpegurl', body: TV_M3U }));
  await page.route('https://api.twj.es/?url=*', route => {
    const stream = new URL(route.request().url()).searchParams.get('url') || '';
    metadataRequests.push(stream);
    return route.fulfill({ json: { songtitle: 'Artista Lista - Canción guardada' } });
  });
  return metadataRequests;
}

async function bootTv(page) {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/');
  await expect(page.locator('#dsMenu')).toHaveClass(/on/);
  await page.locator('#dsTv').click();
  await expect(page.locator('body')).toHaveClass(/tv-on/);
  return errors;
}

async function addList(page, name, url, kind) {
  await page.locator('#tvMenuBtn').click();
  await page.locator('#tmAdd').click();
  await page.locator('#tsName').fill(name);
  await page.locator('#tsUrl').fill(url);
  await page.locator('#tsKind').selectOption(kind);
  await page.locator('#tsOk').click();
  await expect(page.locator('#mTvSrc')).not.toHaveClass(/on/);
}

async function playChannel(page, name) {
  const card = page.locator('#tvGrid .tch').filter({ hasText: name }).first();
  await expect(card).toBeVisible();
  await card.click();
  await expect(page.locator('#tv')).toHaveClass(/watching/);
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
  test.describe(`Canciones de LISTAS RADIO · ${device.name}`, () => {
    test.use({ viewport: device.viewport, isMobile: device.isMobile || false, hasTouch: device.hasTouch || false, deviceScaleFactor: device.deviceScaleFactor || 1 });

    test('obtiene la canción y la guarda fuera del historial general', async ({ page }) => {
      await mockBrowser(page);
      const errors = await bootTv(page);
      await addList(page, 'Mis radios', 'https://example.com/radios.m3u', 'radio');
      await playChannel(page, 'Radio guardada');
      await expect(page.locator('#tvNow')).toBeVisible();
      await expect(page.locator('#tvSong')).toHaveText('Artista Lista - Canción guardada');
      await expect(page.locator('[data-tt="songs"]')).toBeVisible();
      await page.locator('[data-tt="songs"]').click();
      await expect(page.locator('#tvSide')).toHaveAttribute('data-tab', 'songs');
      await expect(page.locator('[data-tt="songs"]')).toHaveAttribute('aria-selected', 'true');
      await expect(page.locator('#tvSongHist')).toContainText('Artista Lista - Canción guardada');
      await expect(page.locator('#tvSongHist')).toContainText('Radio guardada');
      const saved = await page.evaluate(() => ({
        radio: JSON.parse(localStorage.getItem('tv.radioSongHistory')),
        general: JSON.parse(localStorage.getItem('hist')),
      }));
      expect(saved.radio).toHaveLength(1);
      expect(saved.radio[0].artist).toBe('Artista Lista');
      expect(saved.radio[0].title).toBe('Canción guardada');
      expect(saved.general).toEqual(GENERAL_HISTORY);
      await expectNoOverflow(page);
      expect(errors).toEqual([]);
    });
  });
}

test('conserva el historial de LISTAS RADIO al recargar sin duplicar la misma canción', async ({ page }) => {
  await mockBrowser(page);
  const errors = await bootTv(page);
  await addList(page, 'Mis radios', 'https://example.com/radios.m3u', 'radio');
  await playChannel(page, 'Radio guardada');
  await expect(page.locator('#tvSong')).toHaveText('Artista Lista - Canción guardada');
  await page.evaluate(() => new Promise(resolve => {
    const request = indexedDB.open('radiofm');
    request.onsuccess = () => {
      const db = request.result;
      const read = db.transaction('kv').objectStore('kv').get('tv:config');
      read.onsuccess = () => {
        const cfg = read.result; cfg.reanudar = false;
        const tx = db.transaction('kv', 'readwrite');
        tx.objectStore('kv').put(cfg, 'tv:config'); tx.oncomplete = resolve;
      };
    };
  }));
  await page.reload();
  await expect(page.locator('#dsMenu')).toHaveClass(/on/);
  await page.locator('#dsTv').click();
  await playChannel(page, 'Radio guardada');
  await expect(page.locator('#tvSong')).toHaveText('Artista Lista - Canción guardada');
  await page.locator('[data-tt="songs"]').click();
  await expect(page.locator('#tvSongHist .tvsh')).toHaveCount(1);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('tv.radioSongHistory')))).toHaveLength(1);
  expect(errors).toEqual([]);
});

test('LISTAS TV no consulta metadatos ni muestra canciones o historial de radio', async ({ page }) => {
  const metadataRequests = await mockBrowser(page);
  const errors = await bootTv(page);
  await addList(page, 'Solo televisión', 'https://example.com/television.m3u', 'tv');
  await playChannel(page, 'Canal de televisión');
  await expect(page.locator('#tvNow')).toBeHidden();
  await expect(page.locator('[data-tt="songs"]')).toBeHidden();
  await expect(page.locator('#tv')).not.toHaveClass(/radio-songs/);
  expect(metadataRequests).toEqual([]);
  expect(await page.evaluate(() => localStorage.getItem('tv.radioSongHistory'))).toBeNull();
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('hist')))).toEqual(GENERAL_HISTORY);
  expect(errors).toEqual([]);
});
