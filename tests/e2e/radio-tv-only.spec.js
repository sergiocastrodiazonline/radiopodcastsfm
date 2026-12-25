import { test, expect } from '@playwright/test';

const devices = [
  { name: 'escritorio', viewport: { width: 1440, height: 900 } },
  { name: 'móvil', viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
  { name: 'iPad', viewport: { width: 820, height: 1180 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 },
];

for (const device of devices) {
  test.describe(`Solo Radio Browser y TV · ${device.name}`, () => {
    test.use({
      viewport: device.viewport,
      isMobile: device.isMobile || false,
      hasTouch: device.hasTouch || false,
      deviceScaleFactor: device.deviceScaleFactor || 1,
    });

    test('menú Radio online/local y TV, listas propias y ausencia de servicios retirados', async ({ page }) => {
      const errors = [];
      const retiredRequests = [];
      page.on('pageerror', error => errors.push(error.message));
      page.on('request', request => {
        if (/radio\.garden|youtube\.com|youtu\.be|ytimg\.com|ok\.ru/i.test(request.url())) retiredRequests.push(request.url());
      });

      await page.goto('/');
      await expect(page.locator('#dsMenu')).toHaveClass(/on/);
      await expect(page.locator('#dsCatBar')).toHaveCount(0);
      await expect(page.locator('#dsModeBar')).toHaveCount(0);
      await expect(page.locator('#dsMedia')).toBeVisible();
      await expect(page.locator('#dsTv')).toBeVisible();
      await expect(page.locator('#dsMedia > button')).toHaveCount(2);
      expect(await page.locator('#dsMedia').evaluate(element => getComputedStyle(element).scrollSnapType)).toContain(device.name === 'escritorio' ? 'none' : 'x');
      await expect(page.locator('[data-ds="online:rb"]')).toHaveCount(0);
      await expect(page.locator('#dsList')).toBeHidden();
      await expect(page.locator('[data-ds="online:rg"]')).toHaveCount(0);

      for (const selector of ['#dsMov', '#dsCatN2', '#dsCatN3', '#ytPlayer', '#ytChips', '#songs', '#pl', '#radioMapModes', '#mMovMenu', '#mv']) {
        await expect(page.locator(selector)).toHaveCount(0);
      }
      const accept = await page.locator('#fileParquet').getAttribute('accept');
      expect(accept).not.toContain('.parquet');
      for (const extension of ['.csv', '.xml', '.json', '.m3u', '.m3u8', '.pls', '.txt', '.xspf', '.ttl']) expect(accept).toContain(extension);
      await expect(page.locator('#eFmt option[value="parquet"]')).toHaveCount(1);

      await expect(page.locator('#dsTv')).toBeVisible();
      await expect(page.locator('#dsMov')).toHaveCount(0);
      await page.locator('#dsRadio').click();
      await expect(page.locator('#dsSourcePicker')).toBeVisible();
      await expect(page.locator('#dsPicker')).toBeHidden();
      await page.locator('#dsSourceOffline').click();
      await page.locator('#fileParquet').setInputFiles({
        name: 'mis-emisoras.json',
        mimeType: 'application/json',
        buffer: Buffer.from(JSON.stringify([{ nombre: 'Radio local', stream: 'https://example.com/radio.mp3', pais: 'España', ciudad: 'Madrid' }])),
      });
      await expect(page.locator('#grid .card')).toHaveCount(1);
      await expect(page.locator('#subtitle')).toContainText('Radio Browser');
      await expect(page.locator('body')).not.toHaveClass(/ytm|yt-on|mv-on/);
      await expect(page.locator('iframe[src*="youtube"]')).toHaveCount(0);

      const dimensions = await page.evaluate(() => ({ viewport: innerWidth, document: document.documentElement.scrollWidth, body: document.body.scrollWidth }));
      expect(dimensions.document).toBeLessThanOrEqual(dimensions.viewport + 1);
      expect(dimensions.body).toBeLessThanOrEqual(dimensions.viewport + 1);
      expect(retiredRequests).toEqual([]);
      expect(errors).toEqual([]);
    });
  });
}
