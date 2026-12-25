import { test, expect } from '@playwright/test';
import { hash } from '../../src/utils/text.js';

const PROXY = 'http://127.0.0.1:8019/?url=';
const LIST = 'https://lists.example.test/canales.m3u';
const PLUTO = 'https://media.example.test/pluto/master.m3u8?token=TOKEN_DE_PRUEBA&sessionID=SESION_DE_PRUEBA';
const JAPAN = 'https://jp.example.test/live/playlive.php?vhash=HASH_DE_PRUEBA#.m3u8';
const VARIANT = 'https://media.example.test/video/live.m3u8?calidad=alta';
const KEY = 'https://keys.example.test/clave.key?firma=FIRMA_DE_PRUEBA';
const INIT = 'https://media.example.test/init.mp4';
const SEGMENT = 'https://media.example.test/segmento.ts?n=1';
const MPEGTS = 'https://media.example.test/directo.ts?canal=PRUEBA';
const LOGO = 'https://logos.example.test/roto.png';
const UA = 'Mozilla/5.0 (reproductor de prueba)';
const REFERER = 'https://player.example.test/';

const master = `#EXTM3U
#EXT-X-SESSION-KEY:METHOD=AES-128,URI="${KEY}"
#EXT-X-STREAM-INF:BANDWIDTH=1280000
../video/live.m3u8?calidad=alta
`;
const variant = `#EXTM3U
#EXT-X-TARGETDURATION:4
#EXT-X-KEY:METHOD=AES-128,URI="${KEY}"
#EXT-X-MAP:URI="../init.mp4"
#EXTINF:4,
../segmento.ts?n=1
`;
const sourceList = `#EXTM3U
#EXTINF:-1 tvg-logo="${LOGO}",Pluto de prueba
#EXTVLCOPT:http-user-agent=${UA}
#EXTVLCOPT:http-referrer=${REFERER}
${PLUTO}
#EXTINF:-1,Japón de prueba
${JAPAN}
#EXTINF:-1,MPEG-TS de prueba
#EXTVLCOPT:http-user-agent=${UA}
#EXTVLCOPT:http-referrer=${REFERER}
${MPEGTS}
`;

const predefined = [
  'https://www.tdtchannels.com/lists/tv.m3u8',
  'https://skinred78.github.io/jp-iptv-epg/jp-playlist.m3u',
  'https://iptv-org.github.io/iptv/index.m3u',
].map(url => 'x' + hash(url.replace(/\/+$/, '').toLowerCase()).toString(36));

function mediaResponse(route, target) {
  const headers = { 'access-control-allow-origin': '*', 'access-control-expose-headers': 'X-Proxy-Context, X-Final-Url' };
  if (target === LIST) return route.fulfill({ contentType: 'audio/x-mpegurl', headers, body: sourceList });
  if (target === PLUTO) return route.fulfill({ contentType: 'application/vnd.apple.mpegurl', headers: { ...headers, 'x-proxy-context': 'CONTEXTO_DE_PRUEBA' }, body: master });
  if (target === VARIANT) return route.fulfill({ contentType: 'application/vnd.apple.mpegurl', headers, body: variant });
  if (target === JAPAN) return route.fulfill({ contentType: 'application/vnd.apple.mpegurl', headers, body: '#EXTM3U\n#EXT-X-TARGETDURATION:4\n#EXTINF:4,\nhttps://media.example.test/japon/segmento.ts\n' });
  if ([KEY, INIT, SEGMENT, MPEGTS].includes(target)) return route.fulfill({ contentType: 'application/octet-stream', headers, body: 'recurso-de-prueba' });
  return route.fulfill({ status: 404, headers, body: 'No existe' });
}

async function mockNetwork(page) {
  await page.route(/^http:\/\/127\.0\.0\.1:8019\//, route => {
    const target = new URL(route.request().url()).searchParams.get('url') || '';
    return mediaResponse(route, target);
  });
  await page.route(LIST, route => mediaResponse(route, LIST));
  await page.route(LOGO, route => route.fulfill({ status: 404, body: '' }));
}

async function installHlsMock(page, { supported = true, native = false } = {}) {
  await page.addInitScript(({ supported, native }) => {
    for (const name of ['pause', 'load']) Object.defineProperty(HTMLMediaElement.prototype, name, { configurable: true, value: () => {} });
    Object.defineProperty(HTMLMediaElement.prototype, 'play', { configurable: true, value: () => new Promise(() => {}) });
    if (native) Object.defineProperty(HTMLMediaElement.prototype, 'canPlayType', {
      configurable: true,
      value: type => /mpegurl/i.test(type) ? 'probably' : '',
    });

    window.__mediaRequests = [];
    window.__mediaHeaderRequests = [];
    window.__tvHlsInstances = [];
    class BaseLoader {
      load(context, config, callbacks) {
        window.__mediaRequests.push(context.url);
        window.__mediaHeaderRequests.push({ url: context.url, headers: { ...(context.headers || {}) } });
        const xhr = new XMLHttpRequest();
        xhr.open('GET', context.url);
        for (const [name, value] of Object.entries(context.headers || {})) xhr.setRequestHeader(name, value);
        xhr.responseType = 'text';
        xhr.onload = () => {
          if (xhr.status < 200 || xhr.status >= 300) return callbacks.onError({ code: xhr.status, text: xhr.statusText }, context, xhr, {});
          callbacks.onSuccess({ url: xhr.responseURL, data: xhr.responseText, code: xhr.status }, { loaded: xhr.responseText.length }, context, xhr);
        };
        xhr.onerror = () => callbacks.onError({ code: 0, text: 'error de red' }, context, xhr, {});
        xhr.send();
      }
      abort() {}
      destroy() {}
    }
    class FakeHls {
      constructor(config) {
        this.config = config;
        this.handlers = {};
        this.levels = [];
        this.startLoads = 0;
        window.__tvHlsInstances.push(this);
      }
      static isSupported() { return supported; }
      on(event, callback) { (this.handlers[event] ||= []).push(callback); return this; }
      emit(event, data) { for (const callback of this.handlers[event] || []) callback(null, data); }
      loadSource(url) { this.source = url; }
      attachMedia(element) { this.media = element; }
      startLoad() { this.startLoads++; }
      recoverMediaError() {}
      destroy() { this.destroyed = true; }
    }
    FakeHls.DefaultConfig = { loader: BaseLoader };
    FakeHls.Events = { MANIFEST_PARSED: 'hlsManifestParsed', ERROR: 'hlsError' };
    FakeHls.ErrorTypes = { NETWORK_ERROR: 'networkError', MEDIA_ERROR: 'mediaError' };
    window.Hls = FakeHls;
    window.__loadHls = url => new Promise((resolve, reject) => {
      const h = window.__tvHlsInstances.at(-1);
      const Loader = h.config.loader || FakeHls.DefaultConfig.loader;
      const loader = new Loader(h.config);
      loader.load({ url, responseType: 'text' }, {}, {
        onSuccess: response => resolve(response),
        onError: error => reject(new Error(error.text || error.code)),
        onTimeout: () => reject(new Error('timeout')),
      });
    });

    if (native) {
      window.__nativeBlobs = [];
      window.__revokedBlobs = [];
      const create = URL.createObjectURL.bind(URL), revoke = URL.revokeObjectURL.bind(URL);
      URL.createObjectURL = blob => { const url = create(blob); window.__nativeBlobs.push(url); return url; };
      URL.revokeObjectURL = url => { window.__revokedBlobs.push(url); return revoke(url); };
    }
  }, { supported, native });
}

async function bootTv(page, mode = 'all') {
  const errors = [], cspErrors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => {
    if (message.type() === 'error' && /Content-Security-Policy|script-src-attr/i.test(message.text())) cspErrors.push(message.text());
  });
  await page.addInitScript(({ mode, predefined }) => {
    localStorage.setItem('proxyUrl', JSON.stringify('http://127.0.0.1:8019/?url='));
    localStorage.setItem('proxyMode', JSON.stringify(mode));
    localStorage.setItem('proxyAuto', JSON.stringify(false));
    localStorage.setItem('tv.cfg', JSON.stringify({
      fuentes: [{ id: 'tv-proxy-test', nombre: 'Canales proxy', url: 'https://lists.example.test/canales.m3u', epg: '', activa: true, tipo: 'url', kind: 'tv' }],
      epgs: [], estado: {}, favoritos: [], ultimo: null, volumen: 80,
      reanudar: false, iniciar: false, segundoPlano: true, soloAudio: false,
      predefinidas: predefined, iptvepg: {},
    }));
  }, { mode, predefined });
  await mockNetwork(page);
  await page.goto('/');
  await expect(page.locator('#dsMenu')).toHaveClass(/on/);
  await page.locator('#dsTv').click();
  await expect(page.locator('body')).toHaveClass(/tv-on/);
  const card = page.locator('#tvGrid .tch').filter({ hasText: 'Pluto de prueba' });
  await expect(card).toBeVisible();
  return { errors, cspErrors, card };
}

const proxyTarget = url => new URL(url).searchParams.get('url');

for (const device of [
  { name: 'escritorio', viewport: { width: 1440, height: 900 } },
  { name: 'móvil', viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
  { name: 'iPad', viewport: { width: 820, height: 1180 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 },
]) {
  test.describe(`TV mediante proxy · ${device.name}`, () => {
    test.use({
      viewport: device.viewport,
      isMobile: device.isMobile || false,
      hasTouch: device.hasTouch || false,
      deviceScaleFactor: device.deviceScaleFactor || 1,
    });

    test('proxifica variantes, claves, inicialización y segmentos sin controladores inline', async ({ page }) => {
      await installHlsMock(page);
      const { errors, cspErrors, card } = await bootTv(page);
      await expect(card.locator('.tlogo img')).toHaveCount(0);
      const row = page.locator('#tvList .tr').filter({ hasText: 'Pluto de prueba' });
      await expect(row.locator('img.tl')).toBeHidden();
      await expect(page.locator('#tvGrid [onerror], #tvList [onerror]')).toHaveCount(0);

      await card.click();
      await expect.poll(() => page.evaluate(() => window.__tvHlsInstances.length)).toBe(1);
      expect(await page.evaluate(() => window.__tvHlsInstances[0].source)).toBe(PLUTO);
      const chain = await page.evaluate(async () => {
        const first = await window.__loadHls(window.__tvHlsInstances[0].source);
        const variantUrl = first.data.split(/\r?\n/).find(line => line.trim() && !line.startsWith('#'));
        const second = await window.__loadHls(variantUrl);
        const key = second.data.match(/#EXT-X-KEY:.*URI="([^"]+)"/)[1];
        const init = second.data.match(/#EXT-X-MAP:.*URI="([^"]+)"/)[1];
        const segment = second.data.split(/\r?\n/).find(line => line.trim() && !line.startsWith('#'));
        for (const url of [key, init, segment]) await window.__loadHls(url);
        return { master: first.data, variant: second.data, requests: window.__mediaRequests.slice() };
      });
      expect(chain.master).toContain(`URI="${KEY}"`);
      expect(chain.requests.map(proxyTarget)).toEqual([PLUTO, VARIANT, KEY, INIT, SEGMENT]);
      expect(chain.requests.every(url => url.startsWith(PROXY))).toBe(true);
      const headerRequests = await page.evaluate(() => window.__mediaHeaderRequests.slice());
      expect(headerRequests).toHaveLength(5);
      for (const request of headerRequests) {
        expect(request.headers['X-Proxy-User-Agent']).toBe(UA);
        expect(request.headers['X-Proxy-Referer']).toBe(REFERER);
      }

      await page.locator('#tvGrid .tch').filter({ hasText: 'Japón de prueba' }).click();
      await expect.poll(() => page.evaluate(() => window.__tvHlsInstances.length)).toBe(2);
      expect(await page.evaluate(() => window.__tvHlsInstances[1].source)).toBe(JAPAN);
      await page.evaluate(() => window.__loadHls(window.__tvHlsInstances[1].source));
      const requests = await page.evaluate(() => window.__mediaRequests.slice());
      expect(proxyTarget(requests.at(-1))).toBe(JAPAN);
      expect(cspErrors).toEqual([]);
      expect(errors).toEqual([]);
    });

    test('reescribe el manifiesto nativo y libera su Blob al salir', async ({ page }) => {
      await installHlsMock(page, { supported: false, native: true });
      const { errors, card } = await bootTv(page);
      const requests = [];
      page.on('request', request => { if (request.url().startsWith(PROXY)) requests.push(request.headers()); });
      await card.click();
      await expect.poll(() => page.evaluate(() => window.__nativeBlobs.length)).toBe(1);
      const result = await page.evaluate(async () => {
        const url = window.__nativeBlobs[0];
        return { url, text: await (await fetch(url)).text() };
      });
      expect(result.url).toMatch(/^blob:/);
      expect(result.text).toContain(encodeURIComponent(VARIANT) + '&_mi_radio_ctx=CONTEXTO_DE_PRUEBA');
      expect(result.text).toContain(encodeURIComponent(KEY) + '&_mi_radio_ctx=CONTEXTO_DE_PRUEBA');
      expect(result.text).not.toContain('../video/live.m3u8');
      const headerRequest = requests.find(headers => headers['x-proxy-user-agent']);
      expect(headerRequest).toBeTruthy();
      expect(headerRequest['x-proxy-user-agent']).toBe(UA);
      expect(headerRequest['x-proxy-referer']).toBe(REFERER);
      await page.locator('#tvToCat').click();
      await expect.poll(() => page.evaluate(() => window.__revokedBlobs.slice())).toContain(result.url);
      expect(errors).toEqual([]);
    });
  });
}

test.describe('TV · fallback del proxy', () => {
  test.use({ viewport: { width: 1440, height: 900 } });
  test('reintenta la misma señal por el proxy antes de cambiar de canal', async ({ page }) => {
    await installHlsMock(page);
    const { errors, card } = await bootTv(page, 'fallback');
    await card.click();
    await expect.poll(() => page.evaluate(() => window.__tvHlsInstances.length)).toBe(1);
    expect(await page.evaluate(() => window.__tvHlsInstances[0].config.loader === window.Hls.DefaultConfig.loader)).toBe(true);
    await page.evaluate(() => {
      const h = window.__tvHlsInstances[0];
      const error = { fatal: true, type: window.Hls.ErrorTypes.NETWORK_ERROR, details: 'manifestLoadError', response: { code: 0 } };
      h.emit(window.Hls.Events.ERROR, error);
      h.emit(window.Hls.Events.ERROR, error);
    });
    await expect.poll(() => page.evaluate(() => window.__tvHlsInstances.length)).toBe(2);
    expect(await page.evaluate(() => window.__tvHlsInstances[0].startLoads)).toBe(1);
    expect(await page.evaluate(() => window.__tvHlsInstances[1].source)).toBe(PLUTO);
    await page.evaluate(() => window.__loadHls(window.__tvHlsInstances[1].source));
    const requests = await page.evaluate(() => window.__mediaRequests.slice());
    expect(proxyTarget(requests.at(-1))).toBe(PLUTO);
    expect(errors).toEqual([]);
  });

  test('también envía MPEG-TS por el proxy configurado', async ({ page }) => {
    await page.addInitScript(() => {
      for (const name of ['pause', 'load']) Object.defineProperty(HTMLMediaElement.prototype, name, { configurable: true, value: () => {} });
      Object.defineProperty(HTMLMediaElement.prototype, 'play', { configurable: true, value: () => new Promise(() => {}) });
      window.mpegts = {
        Events: { ERROR: 'error' },
        isSupported: () => true,
        createPlayer(dataSource, options) {
          window.__mpegTsSource = dataSource;
          window.__mpegTsOptions = options;
          return { attachMediaElement() {}, on() {}, load() {}, destroy() {} };
        },
      };
    });
    const { errors } = await bootTv(page);
    await page.locator('#tvGrid .tch').filter({ hasText: 'MPEG-TS de prueba' }).click();
    await expect.poll(() => page.evaluate(() => window.__mpegTsSource && window.__mpegTsSource.url)).toBe(PROXY + encodeURIComponent(MPEGTS));
    const options = await page.evaluate(() => window.__mpegTsOptions);
    expect(options.headers['X-Proxy-User-Agent']).toBe(UA);
    expect(options.headers['X-Proxy-Referer']).toBe(REFERER);
    expect(errors).toEqual([]);
  });
});
