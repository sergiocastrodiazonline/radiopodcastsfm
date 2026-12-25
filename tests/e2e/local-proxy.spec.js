import { test, expect } from '@playwright/test';
import http from 'node:http';
import path from 'node:path';
import { spawn } from 'node:child_process';

const LOCAL_PROXY = 'http://127.0.0.1:8019/proxy?url=';
const UA = 'Mozilla/5.0 (reproductor local de prueba)';
const REFERER = 'https://player.example.test/';

for (const device of [
  { name: 'escritorio', viewport: { width: 1440, height: 900 } },
  { name: 'móvil', viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
  { name: 'iPad', viewport: { width: 820, height: 1180 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 },
]) {
  test.describe(`Proxy local sin Worker · ${device.name}`, () => {
    test.use({
      viewport: device.viewport,
      isMobile: device.isMobile || false,
      hasTouch: device.hasTouch || false,
      deviceScaleFactor: device.deviceScaleFactor || 1,
    });

    test('guarda y sincroniza server.py sin mostrar código ni controles del Worker', async ({ page }) => {
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      await page.goto('/');
      await expect(page.locator('#dsMenu')).toHaveClass(/on/);
      await expect(page.locator('#dsProxy')).toHaveAttribute('placeholder', /localhost:8000/);
      await expect(page.locator('#dsProxyCode, #oProxyCode, #oProxyPre')).toHaveCount(0);
      await expect(page.locator('#dsProxyBox')).not.toContainText(/Cloudflare|workers\.dev|Worker/);
      await expect(page.locator('#oProxyBox')).not.toContainText(/Cloudflare|workers\.dev|Worker/);
      await page.locator('#dsProxy').fill(LOCAL_PROXY);
      await page.locator('#dsProxyMode').selectOption('all');
      await page.locator('#dsProxySave').click();
      await expect(page.locator('#dsProxyMsg')).toContainText('Proxy activo');
      await expect(page.locator('#oProxy')).toHaveValue(LOCAL_PROXY);
      await expect(page.locator('#oProxyMode')).toHaveValue('all');
      await page.reload();
      await expect(page.locator('#dsProxy')).toHaveValue(LOCAL_PROXY);
      const size = await page.evaluate(() => ({ viewport: innerWidth, page: document.documentElement.scrollWidth }));
      expect(size.page).toBeLessThanOrEqual(size.viewport + 1);
      expect(errors).toEqual([]);
    });
  });
}

async function freePort() {
  const server = http.createServer();
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const port = server.address().port;
  await new Promise(resolve => server.close(resolve));
  return port;
}

test.describe('server.py · cabeceras M3U y cadena HLS', () => {
  let upstream, proxyProcess, proxyUrl, upstreamUrl;

  test.beforeAll(async () => {
    upstream = http.createServer((req, res) => {
      if (req.headers['user-agent'] !== UA || req.headers.referer !== REFERER) {
        res.writeHead(403, { 'Content-Type': 'text/plain' });
        return res.end('Forbidden');
      }
      res.setHeader('Access-Control-Allow-Origin', '*');
      if (req.url === '/master.m3u8') {
        res.setHeader('Content-Type', 'application/vnd.apple.mpegurl');
        return res.end(`#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=1280000\n${upstreamUrl}/variant.m3u8\n`);
      }
      if (req.url === '/variant.m3u8') {
        res.setHeader('Content-Type', 'application/vnd.apple.mpegurl');
        return res.end(`#EXTM3U\n#EXT-X-KEY:METHOD=AES-128,URI="${upstreamUrl}/clave.key"\n#EXTINF:4,\n${upstreamUrl}/segmento.ts\n`);
      }
      res.setHeader('Content-Type', 'application/octet-stream');
      res.end('recurso-de-prueba');
    });
    await new Promise(resolve => upstream.listen(0, '127.0.0.1', resolve));
    upstreamUrl = `http://127.0.0.1:${upstream.address().port}`;
    const port = await freePort();
    const python = process.env.PYTHON || (process.platform === 'win32' ? 'python' : 'python3');
    proxyProcess = spawn(python, [path.resolve('server/server.py'), '--local', '--allow-private', '-p', String(port)], { stdio: 'ignore' });
    proxyUrl = `http://127.0.0.1:${port}/proxy?url=`;
    await expect.poll(async () => {
      try { return (await fetch(`http://127.0.0.1:${port}/__localproxy`)).ok; } catch { return false; }
    }, { timeout: 10_000 }).toBe(true);
  });

  test.afterAll(async () => {
    if (proxyProcess) proxyProcess.kill();
    if (upstream) {
      upstream.closeAllConnections?.();
      await new Promise(resolve => upstream.close(resolve));
    }
  });

  test('convierte el 403 por cabeceras y conserva el contexto sin credenciales reales', async ({ request }) => {
    const target = `${upstreamUrl}/master.m3u8`;
    const denied = await request.get(proxyUrl + encodeURIComponent(target));
    expect(denied.status()).toBe(403);
    expect(denied.headers()['access-control-allow-origin']).toBe('*');

    const master = await request.get(proxyUrl + encodeURIComponent(target), {
      headers: { 'X-Proxy-User-Agent': UA, 'X-Proxy-Referer': REFERER },
    });
    expect(master.ok()).toBe(true);
    const context = master.headers()['x-proxy-context'];
    expect(context).toMatch(/^[a-f0-9]{32}$/);
    const masterText = await master.text();
    expect(masterText).toContain(`&_mi_radio_ctx=${context}`);

    const variantUrl = masterText.split(/\r?\n/).find(line => line.trim() && !line.startsWith('#'));
    const variant = await request.get(variantUrl);
    expect(variant.ok()).toBe(true);
    const variantText = await variant.text();
    const keyUrl = variantText.match(/URI="([^"]+)"/)[1];
    const segmentUrl = variantText.split(/\r?\n/).find(line => line.trim() && !line.startsWith('#'));
    for (const url of [keyUrl, segmentUrl]) {
      expect(url).toContain(`&_mi_radio_ctx=${context}`);
      const resource = await request.get(url);
      expect(resource.ok()).toBe(true);
      expect(await resource.text()).toBe('recurso-de-prueba');
    }
  });
});
