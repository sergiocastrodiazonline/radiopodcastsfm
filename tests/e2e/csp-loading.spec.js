import { test, expect } from '@playwright/test';

const INLINE_SCRIPT_HASH = 'sha256-ieoeWczDHkReVBsRBqaal5AFMlBtNjMzgwKvLqi/tSU=';
const LIST = 'https://lists.example.test/csp.m3u';
const LOGO_ONE = 'https://images.example.test/roto-uno.png';
const LOGO_TWO = 'https://images.example.test/roto-dos.png';
const INLINE_ATTRIBUTES = '[onerror], [onload], [onclick], [oninput], [onchange]';

const radios = [
  { nombre: 'Radio CSP Uno', stream: 'https://audio.example.test/uno.mp3', pais: 'España', ciudad: 'Madrid' },
  { nombre: 'Radio CSP Dos', stream: 'https://audio.example.test/dos.aac', pais: 'Francia', ciudad: 'París' },
];

const m3u = `#EXTM3U
#EXTINF:-1 tvg-logo="${LOGO_ONE}",Canal CSP Uno
https://media.example.test/uno.m3u8
#EXTINF:-1 tvg-logo="${LOGO_TWO}",Canal CSP Dos
https://media.example.test/dos.m3u8
`;

async function boot(page) {
  const errors = [];
  const cspErrors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => {
    if (message.type() === 'error' && /Content-Security-Policy|script-src-(?:attr|elem)/i.test(message.text())) {
      cspErrors.push(message.text());
    }
  });

  await page.addInitScript(() => {
    localStorage.setItem('tv.cfg', JSON.stringify({
      fuentes: [{ id: 'tv-csp-test', nombre: 'Canales CSP', url: 'https://lists.example.test/csp.m3u', epg: '', activa: true, tipo: 'url', kind: 'tv' }],
      epgs: [], estado: {}, favoritos: [], ultimo: null, volumen: 80,
      reanudar: false, iniciar: false, segundoPlano: true, soloAudio: false,
      predefinidas: [], iptvepg: {},
    }));
  });
  await page.route(LIST, route => route.fulfill({ contentType: 'audio/x-mpegurl', body: m3u }));
  for (const logo of [LOGO_ONE, LOGO_TWO]) {
    await page.route(logo, route => route.fulfill({ status: 404, body: '' }));
  }

  await page.goto('/');
  await expect(page.locator('#dsMenu')).toHaveClass(/on/);
  const csp = await page.locator('meta[http-equiv="Content-Security-Policy"]').getAttribute('content');
  const scriptPolicy = csp.split(';').find(directive => directive.trim().startsWith('script-src '));
  expect(scriptPolicy).toContain(`'${INLINE_SCRIPT_HASH}'`);
  expect(scriptPolicy).not.toContain("'unsafe-inline'");
  expect(scriptPolicy).not.toContain("'unsafe-hashes'");
  return { errors, cspErrors };
}

async function loadRadioAndTv(page) {
  await page.locator('#fileParquet').setInputFiles({
    name: 'radios-csp.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(radios)),
  });
  await expect(page.locator('#grid .card')).toHaveCount(2);
  await expect(page.locator(INLINE_ATTRIBUTES)).toHaveCount(0);

  await page.locator('#subtitle').click();
  await expect(page.locator('#dsMenu')).toHaveClass(/on/);
  await page.locator('#dsTv').click();
  await expect(page.locator('body')).toHaveClass(/tv-on/);
  await expect(page.locator('#tvGrid .tch')).toHaveCount(2);
  await expect(page.locator('#tvGrid .tlogo img')).toHaveCount(0);
  await expect.poll(() => page.locator('#tvList img.tl').evaluateAll(images => (
    images.length === 2 && images.every(image => image.style.visibility === 'hidden')
  ))).toBe(true);
  await expect(page.locator(INLINE_ATTRIBUTES)).toHaveCount(0);
  await expect(page.locator('#app script:not([src])')).toHaveCount(0);
}

for (const device of [
  { name: 'escritorio', viewport: { width: 1440, height: 900 } },
  { name: 'móvil', viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
  { name: 'iPad', viewport: { width: 820, height: 1180 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 },
]) {
  test.describe(`CSP durante las cargas · ${device.name}`, () => {
    test.use({
      viewport: device.viewport,
      isMobile: device.isMobile || false,
      hasTouch: device.hasTouch || false,
      deviceScaleFactor: device.deviceScaleFactor || 1,
    });

    test('carga radio y TV sin scripts ni controladores inline bloqueados', async ({ page }) => {
      const { errors, cspErrors } = await boot(page);
      await loadRadioAndTv(page);
      expect(cspErrors).toEqual([]);
      expect(errors).toEqual([]);
    });
  });
}
