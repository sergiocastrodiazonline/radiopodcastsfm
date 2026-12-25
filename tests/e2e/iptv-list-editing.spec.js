import { test, expect } from '@playwright/test';

const initialSources = [
  { id: 'radio-personal', nombre: 'Radio original', url: 'https://example.com/radio-original.m3u', epg: '', activa: true, tipo: 'url', kind: 'radio' },
  { id: 'tv-personal', nombre: 'TV original', url: 'https://example.com/tv-original.m3u', epg: '', activa: true, tipo: 'url', kind: 'tv' },
];

async function mockTvNetwork(page) {
  await page.route('**/*.m3u*', route => {
    const channel = decodeURIComponent(new URL(route.request().url()).pathname).replace(/\.m3u8?.*$/i, '').split('/').pop() || 'Canal';
    return route.fulfill({
      contentType: 'audio/x-mpegurl',
      body: `#EXTM3U\n#EXTINF:-1,${channel}\nhttps://example.com/senal.m3u8\n`,
    });
  });
  await page.route('**/*.xml*', route => route.fulfill({ contentType: 'application/xml', body: '<tv></tv>' }));
}

async function bootTv(page) {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript(sources => {
    localStorage.setItem('tv.cfg', JSON.stringify({
      fuentes: sources,
      epgs: [], estado: {}, favoritos: [], ultimo: null, volumen: 80,
      reanudar: false, iniciar: false, segundoPlano: true, soloAudio: false,
      predefinidas: [], iptvepg: {},
    }));
  }, initialSources);
  await mockTvNetwork(page);
  await page.goto('/');
  await expect(page.locator('#dsMenu')).toHaveClass(/on/);
  await page.locator('#dsTv').click();
  await expect(page.locator('body')).toHaveClass(/tv-on/);
  return errors;
}

async function openManager(page) {
  await page.locator('#tvMenuBtn').click();
  await page.locator('#tmMgr').click();
  await expect(page.locator('#mTvMgr')).toHaveClass(/on/);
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

async function savedSource(page, id) {
  return page.evaluate(sourceId => new Promise(resolve => {
    const request = indexedDB.open('radiofm');
    request.onsuccess = () => {
      const get = request.result.transaction('kv').objectStore('kv').get('tv:config');
      get.onsuccess = () => resolve(get.result.fuentes.find(source => source.id === sourceId));
    };
  }), id);
}

for (const device of [
  { name: 'escritorio', viewport: { width: 1440, height: 900 } },
  { name: 'móvil', viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
  { name: 'iPad', viewport: { width: 820, height: 1180 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 },
]) {
  test.describe(`Edición de listas IPTV · ${device.name}`, () => {
    test.use({
      viewport: device.viewport,
      isMobile: device.isMobile || false,
      hasTouch: device.hasTouch || false,
      deviceScaleFactor: device.deviceScaleFactor || 1,
    });

    test('edita listas de radio y TV conservando sus identificadores', async ({ page }) => {
      const errors = await bootTv(page);
      await openManager(page);
      const radioRow = page.locator('#tgSrc .tvsrc').filter({ hasText: 'Radio original' });
      await radioRow.getByRole('button', { name: 'Editar Radio original', exact: true }).click();
      await expect(page.locator('#tsTitle')).toContainText('Editar');
      await expect(page.locator('#tsPre')).toBeHidden();
      await expect(page.locator('#tsUrl')).toHaveValue('https://example.com/radio-original.m3u');
      await expect(page.locator('#tsKind')).toHaveValue('radio');
      await page.locator('#tsName').fill('Radio editada');
      await page.locator('#tsUrl').fill('https://example.com/radio-editada.m3u');
      await page.locator('#tsEpg').fill('https://example.com/radio-editada.xml');
      await page.locator('#tsOk').click();
      await expect(page.locator('#mTvSrc')).not.toHaveClass(/on/);
      await expect.poll(() => savedSource(page, 'radio-personal')).toMatchObject({
        id: 'radio-personal',
        nombre: 'Radio editada',
        url: 'https://example.com/radio-editada.m3u',
        epg: 'https://example.com/radio-editada.xml',
        kind: 'radio',
      });

      await openManager(page);
      const tvRow = page.locator('#tgSrc .tvsrc').filter({ hasText: 'TV original' });
      await tvRow.getByRole('button', { name: 'Editar TV original', exact: true }).click();
      await expect(page.locator('#tsUrl')).toHaveValue('https://example.com/tv-original.m3u');
      await expect(page.locator('#tsKind')).toHaveValue('tv');
      await page.locator('#tsName').fill('TV editada');
      await page.locator('#tsUrl').fill('https://example.com/tv-editada.m3u');
      await page.locator('#tsEpg').fill('https://example.com/tv-editada.xml');
      await page.locator('#tsOk').click();
      await expect(page.locator('#mTvSrc')).not.toHaveClass(/on/);
      await expect.poll(() => savedSource(page, 'tv-personal')).toMatchObject({
        id: 'tv-personal',
        nombre: 'TV editada',
        url: 'https://example.com/tv-editada.m3u',
        epg: 'https://example.com/tv-editada.xml',
        kind: 'tv',
      });
      expect(await page.evaluate(() => new Promise(resolve => {
        const request = indexedDB.open('radiofm');
        request.onsuccess = () => {
          const get = request.result.transaction('kv').objectStore('kv').get('tv:config');
          get.onsuccess = () => resolve(get.result.fuentes.filter(source => ['radio-personal', 'tv-personal'].includes(source.id)));
        };
      }))).toHaveLength(2);
      await expectNoOverflow(page);
      expect(errors).toEqual([]);
    });
  });
}
