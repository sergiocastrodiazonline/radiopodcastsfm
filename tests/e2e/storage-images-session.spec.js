import { test, expect } from '@playwright/test';
import { hash } from '../../src/utils/text.js';

const pixel = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScL9WQAAAABJRU5ErkJggg==', 'base64');
const station = [{ nombre: 'Radio persistente', stream: 'https://example.com/radio.mp3', pais: 'España', genero: 'musica' }];
const predefined = ['https://www.tdtchannels.com/lists/tv.m3u8', 'https://skinred78.github.io/jp-iptv-epg/jp-playlist.m3u', 'https://iptv-org.github.io/iptv/index.m3u'];

async function idbGet(page, key) {
  return page.evaluate(key => new Promise((resolve, reject) => {
    const request = indexedDB.open('radiofm');
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const get = request.result.transaction('kv').objectStore('kv').get(key);
      get.onsuccess = () => resolve(get.result); get.onerror = () => reject(get.error);
    };
  }), key);
}

test('migra favoritas/configuración a IndexedDB y conserva idioma/tamaño de letra en localStorage', async ({ page }) => {
  await page.addInitScript(predefined => {
    localStorage.setItem('lang', JSON.stringify('en'));
    localStorage.setItem('fontSize', JSON.stringify('large'));
    localStorage.setItem('onlineSel:rb', JSON.stringify({ all: false, countries: ['ES'], filters: [] }));
    localStorage.setItem('tv.cfg', JSON.stringify({ fuentes: [{ id: 'tv-list', nombre: 'TV test', url: 'https://example.com/tv.m3u', epg: '', activa: true, tipo: 'url', kind: 'tv' }], epgs: [], estado: {}, favoritos: [], ultimo: null, volumen: 80, reanudar: false, iniciar: false, segundoPlano: true, soloAudio: false, predefinidas: predefined, iptvepg: {} }));
  }, predefined.map(url => 'x' + hash(url).toString(36)));
  await page.route('https://example.com/tv.m3u', route => route.fulfill({ contentType: 'audio/x-mpegurl', body: '#EXTM3U\n#EXTINF:-1,Canal favorito\nhttps://example.com/canal.m3u8\n' }));
  await page.goto('/');
  await expect(page.locator('#dsMenu')).toHaveClass(/on/);
  expect((await idbGet(page, 'online:selections')).rb.countries).toEqual(['ES']);
  expect((await idbGet(page, 'tv:config')).fuentes[0].id).toBe('tv-list');
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('lang')))).toBe('en');
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('fontSize')))).toBe('large');
  await expect(page.locator('html')).toHaveAttribute('data-font-scale', 'large');

  await page.locator('#fileParquet').setInputFiles({ name: 'persistentes.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(station)) });
  await expect(page.locator('#grid .card')).toHaveCount(1);
  await page.locator('#grid .card [data-act="fav"]').first().click();
  expect(Object.values(await idbGet(page, 'radio:favorites')).flat()).toHaveLength(1);
  expect(await page.evaluate(() => Object.keys(localStorage).some(key => key.startsWith('favs@')))).toBe(false);
  expect(await page.evaluate(() => sessionStorage.getItem('microapp'))).toBe('radio');

  await page.locator('[data-nav="sets"]').click();
  await page.locator('#dsTv').click();
  await expect(page.locator('#tvGrid .tch')).toHaveCount(1);
  await page.locator('#tvGrid .tstar').click();
  expect(await idbGet(page, 'tv:favorites')).toHaveLength(1);
  expect((await idbGet(page, 'tv:config')).favoritos).toHaveLength(1);
  expect(await page.evaluate(() => sessionStorage.getItem('microapp'))).toBe('tv');
  await page.locator('#tvBack').click();
  expect(await page.evaluate(() => sessionStorage.getItem('microapp'))).toBeNull();
  await expect(page.locator('#dsMenu')).toHaveClass(/on/);
});

test('las imágenes externas conservan su URL sin fetch CORS y solo las locales crean Blob', async ({ page, context }) => {
  await page.route('https://images.example.test/**', route => route.fulfill({ contentType: 'image/png', body: pixel }));
  await page.route('/local-radio.png', route => route.fulfill({ contentType: 'image/png', body: pixel }));
  await page.addInitScript(() => {
    window.__imageFetches = [];
    const nativeFetch = window.fetch;
    window.fetch = (...args) => {
      window.__imageFetches.push(String(args[0]));
      return nativeFetch(...args);
    };
  });
  await page.goto('/');
  await page.evaluate(() => {
    for (const [parent, kind] of [['grid', 'radio'], ['tv', 'tv'], ['np', 'album']]) {
      const img = new Image(); img.src = `https://images.example.test/${kind}.png`;
      document.getElementById(parent).append(img);
    }
    const local = new Image(); local.src = '/local-radio.png';
    document.getElementById('grid').append(local);
  });
  await expect(page.locator('#grid img[src="https://images.example.test/radio.png"]')).toBeVisible();
  await expect(page.locator('#tv img[src="https://images.example.test/tv.png"]')).toHaveCount(1);
  await expect(page.locator('#np img[src="https://images.example.test/album.png"]')).toHaveCount(1);
  const localUrl = await page.evaluate(() => new URL('/local-radio.png', location.href).href);
  await expect.poll(() => idbGet(page, `image-cache:radio:${localUrl}`).then(Boolean)).toBe(true);
  const cached = await page.evaluate(() => new Promise(resolve => {
    const request = indexedDB.open('radiofm');
    request.onsuccess = () => {
      const get = request.result.transaction('kv').objectStore('kv').getAll();
      get.onsuccess = () => resolve(get.result.filter(value => value?.url).map(value => ({ url: value.url, blob: value.blob instanceof Blob })));
    };
  }));
  expect(cached).toHaveLength(1);
  expect(cached[0].url).toContain('/local-radio.png');
  expect(cached[0].blob).toBe(true);
  expect(await page.evaluate(() => window.__imageFetches.filter(url => url.startsWith('https://images.example.test/')))).toEqual([]);
  await page.close();
  const fresh = await context.newPage();
  await fresh.goto('/');
  await expect(fresh.locator('#dsMenu')).toHaveClass(/on/);
  expect(await fresh.evaluate(() => sessionStorage.getItem('microapp'))).toBeNull();
});
