import { test, expect } from '@playwright/test';
import { parquetWriteBuffer } from 'hyparquet-writer';

const radio = { nombre: 'Radio Parquet TV', stream: 'https://example.com/radio.mp3', pais: 'España', ciudad: 'Madrid' };

async function mockTvNetwork(page) {
  const parquet = parquetWriteBuffer({ columnData: [
    { name: 'nombre', type: 'STRING', data: [radio.nombre] },
    { name: 'stream', type: 'STRING', data: [radio.stream] },
    { name: 'pais', type: 'STRING', data: [radio.pais] },
    { name: 'ciudad', type: 'STRING', data: [radio.ciudad] },
  ] });
  await page.route('**/*.parquet*', route => route.request().method() === 'HEAD'
    ? route.fulfill({ status: 200, headers: { 'content-type': 'application/vnd.apache.parquet', 'content-length': String(parquet.byteLength) } })
    : route.fulfill({ status: 200, headers: { 'content-type': 'application/vnd.apache.parquet' }, body: Buffer.from(parquet) }));
  await page.route('**/*.m3u*', route => route.fulfill({ contentType: 'audio/x-mpegurl', body: '#EXTM3U\n' }));
  await page.route('**/*.xml*', route => route.fulfill({ contentType: 'application/xml', body: '<tv></tv>' }));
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

async function openTvMenuAction(page, selector) {
  await page.locator('#tvMenuBtn').click();
  await page.locator(selector).click();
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
  test.describe(`Edición IPTV · ${device.name}`, () => {
    test.use({ viewport: device.viewport, isMobile: device.isMobile || false, hasTouch: device.hasTouch || false, deviceScaleFactor: device.deviceScaleFactor || 1 });
    test('edita nombre, tipo, EPG y enlace sin borrar la lista', async ({ page }) => {
      await mockTvNetwork(page);
      for (const name of ['lista.m3u', 'lista-nueva.m3u']) await page.route(`https://example.com/${name}`, route => route.fulfill({ contentType: 'audio/x-mpegurl', body: '#EXTM3U\n#EXTINF:-1,Canal editable\nhttps://example.com/canal.m3u8\n' }));
      const errors = await bootTv(page);
      await openTvMenuAction(page, '#tmAdd');
      await page.locator('#tsName').fill('Lista editable');
      await page.locator('#tsUrl').fill('https://example.com/lista.m3u');
      await page.locator('#tsKind').selectOption('radio');
      await page.locator('#tsOk').click();
      await expect(page.locator('#mTvSrc')).not.toHaveClass(/on/);
      await openTvMenuAction(page, '#tmMgr');
      const row = page.locator('#tgSrc .tvsrc').filter({ hasText: 'Lista editable' });
      await expect(row).toHaveCount(1);
      await row.locator('[data-edit]').click();
      await expect(page.locator('#tsTitle')).toContainText('Editar');
      await expect(page.locator('#tsUrl')).toHaveValue('https://example.com/lista.m3u');
      await page.locator('#tsName').fill('Lista editada');
      await page.locator('#tsUrl').fill('https://example.com/lista-nueva.m3u');
      await page.locator('#tsEpg').fill('https://example.com/guia.xml');
      await page.locator('#tsKind').selectOption('tv');
      await page.locator('#tsOk').click();
      await expect(page.locator('#mTvSrc')).not.toHaveClass(/on/);
      const saved = await page.evaluate(() => new Promise(resolve => {
        const request = indexedDB.open('radiofm');
        request.onsuccess = () => {
          const get = request.result.transaction('kv').objectStore('kv').get('tv:config');
          get.onsuccess = () => resolve(get.result.fuentes.find(f => f.nombre === 'Lista editada'));
        };
      }));
      expect(saved.url).toBe('https://example.com/lista-nueva.m3u');
      expect(saved.epg).toBe('https://example.com/guia.xml');
      expect(saved.kind).toBe('tv');
      await expectNoOverflow(page);
      expect(errors).toEqual([]);
    });
  });
}

test.describe('Metadatos e historial de radios Parquet en TV · móvil', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  test('muestra la canción, aísla el historial general y lo conserva al reabrir', async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem('hist', JSON.stringify([{ song: 'No pertenece a TV' }]));
      for (const name of ['play', 'pause', 'load']) Object.defineProperty(HTMLMediaElement.prototype, name, { configurable: true, value: name === 'play' ? () => new Promise(() => {}) : () => {} });
      let src = '';
      Object.defineProperty(HTMLMediaElement.prototype, 'src', { configurable: true, get() { return src; }, set(value) { src = value; } });
    });
    await page.route('https://api.twj.es/?url=*', route => route.fulfill({ contentType: 'application/json', body: JSON.stringify({ songtitle: 'Artista Parquet - Canción en directo' }) }));
    await mockTvNetwork(page);
    const errors = await bootTv(page);
    const card = page.locator('#tvGrid .tch').filter({ hasText: radio.nombre }).first();
    await expect(card).toBeVisible();
    await card.click();
    await expect(page.locator('#tv')).toHaveClass(/watching/);
    await expect(page.locator('#tvSong')).toHaveText('Artista Parquet - Canción en directo');
    await page.locator('[data-tt="songs"]').click();
    await expect(page.locator('#tvSide')).toHaveAttribute('data-tab', 'songs');
    await expect(page.locator('[data-tt="songs"]')).toHaveAttribute('aria-selected', 'true');
    await expect(page.locator('#tvSongHist')).toContainText('Artista Parquet - Canción en directo');
    await expect(page.locator('#tvSongHist')).toContainText(radio.nombre);
    const stored = await page.evaluate(() => ({ tv: JSON.parse(localStorage.getItem('tv.songHistory')), general: JSON.parse(localStorage.getItem('hist')) }));
    expect(stored.tv).toHaveLength(1);
    expect(stored.tv[0].artist).toBe('Artista Parquet');
    expect(stored.tv[0].title).toBe('Canción en directo');
    expect(stored.general).toEqual([{ song: 'No pertenece a TV' }]);
    await page.reload();
    await expect(page.locator('#dsMenu')).toHaveClass(/on/);
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem('tv.songHistory')))).toHaveLength(1);
      await page.locator('#dsTv').click();
    const reopenedCard = page.locator('#tvGrid .tch').filter({ hasText: radio.nombre }).first();
    await expect(reopenedCard).toBeVisible();
    await reopenedCard.click();
    await expect(page.locator('#tv')).toHaveClass(/watching/);
    await page.locator('[data-tt="songs"]').click();
    await expect(page.locator('#tvSongHist')).toContainText('Artista Parquet - Canción en directo');
    await expectNoOverflow(page);
    expect(errors).toEqual([]);
  });
});
