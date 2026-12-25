import { test, expect } from '@playwright/test';

test('un fallo de lista IPTV no revela su URL a AllOrigins', async ({ page }) => {
  const thirdPartyRequests = [];
  const privateUrl = 'https://example.com/private-list.m3u?token=dato-privado';
  await page.route('https://api.allorigins.win/**', route => {
    thirdPartyRequests.push(route.request().url());
    return route.fulfill({ status: 200, body: '#EXTM3U\n' });
  });
  await page.route('https://example.com/private-list.m3u*', route => route.fulfill({ status: 503, body: '' }));
  for (const pattern of [
    'https://www.tdtchannels.com/**',
    'https://skinred78.github.io/**',
    'https://richardallensmith.github.io/**',
    'https://iptv-org.github.io/**',
    'https://iptv-epg.org/**',
  ]) {
    await page.route(pattern, route => route.fulfill({ status: 200, contentType: 'text/plain', body: '#EXTM3U\n' }));
  }

  await page.goto('/');
  await page.locator('#dsTv').click();
  await expect(page.locator('body')).toHaveClass(/tv-on/);
  await page.locator('#tvMenuBtn').click();
  await page.locator('#tmAdd').click();
  await page.locator('#tsName').fill('Lista privada');
  await page.locator('#tsUrl').fill(privateUrl);
  await page.locator('#tsOk').click();
  await expect(page.locator('#mTvSrc')).not.toHaveClass(/on/);
  await expect.poll(() => thirdPartyRequests.length).toBe(0);
  await page.waitForTimeout(300);
  expect(thirdPartyRequests).toEqual([]);
});
