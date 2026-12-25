import { test, expect } from '@playwright/test';

const playlist = `#EXTM3U
#EXTINF:-1 tvg-id="uno.es" tvg-country="ES" group-title="Noticias",Canal España
https://example.com/espana.m3u8
#EXTINF:-1 tvg-id="deux.fr" tvg-country="FR" group-title="Culture",Canal Francia
https://example.com/francia.m3u8`;

for (const viewport of [{ width: 390, height: 844 }, { width: 820, height: 1180 }]) {
  test(`TV táctil: búsqueda, países, historial y opciones · ${viewport.width}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.addInitScript(() => {
      for (const [key, value] of Object.entries({ onboardingLanguage: 'es', onboardingTour: true, privacyAccepted: true })) localStorage.setItem(key, JSON.stringify(value));
      localStorage.setItem('tv.cfg', JSON.stringify({ fuentes: [{ id: 'local', nombre: 'Canales', url: 'https://example.com/tv.m3u', epg: '', activa: true, tipo: 'url', kind: 'tv' }], epgs: [], estado: {}, favoritos: [], ultimo: null, volumen: 80, reanudar: false, iniciar: false, segundoPlano: false, soloAudio: false, predefinidas: [], iptvepg: {} }));
    });
    await page.route('https://example.com/tv.m3u', route => route.fulfill({ contentType: 'application/vnd.apple.mpegurl', body: playlist }));
    await page.goto('/');
    await page.locator('#dsTv').click();
    await expect(page.locator('#tvGrid .tch')).toHaveCount(2);
    await expect(page.locator('#tvBottom')).toBeVisible();
    await page.locator('#tvBottom [data-mobile-tv="search"]').click();
    await page.locator('#mobileSearchGenre').selectOption('Noticias');
    await page.locator('#mobileSearchApply').click();
    await expect(page.locator('#tvGrid .tch')).toHaveCount(1);
    await page.locator('#tvBottom [data-mobile-tv="countries"]').click();
    await expect(page.locator('#mobileCountryList [data-country-code]')).toHaveCount(1);
    await page.locator('#mMobileCountries [data-close]').click();
    await page.locator('#tvGrid .tch').click();
    await expect.poll(() => page.evaluate(async () => {
      const db = await new Promise((resolve, reject) => { const request = indexedDB.open('radiofm', 1); request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error); });
      return await new Promise(resolve => { const request = db.transaction('kv').objectStore('kv').get('tv:history'); request.onsuccess = () => resolve(request.result?.length || 0); request.onerror = () => resolve(0); });
    })).toBe(1);
    await page.locator('#tvMenuBtn').click();
    await expect(page.locator('#mobileTvOptions')).toBeVisible();
    await page.locator('#mobileTvBg').check();
    await page.locator('#moTvHistory').click();
    await expect(page.locator('#tvHistoryList')).toContainText('Canal España');
    await page.locator('#tvHistoryClear').click();
    await expect(page.locator('#tvHistoryList')).toContainText('Todavía no has visto ningún canal.');
  });
}
