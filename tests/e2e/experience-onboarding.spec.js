import { test, expect } from '@playwright/test';

test.use({ storageState: { cookies: [], origins: [] } });

const stations = [
  ...Array.from({ length: 110 }, (_, i) => ({ nombre: `Rock España ${i}`, stream: `https://example.com/es-${i}.mp3`, pais: 'España', ciudad: 'Madrid', countrycode: 'ES', generos: 'rock', genero: 'musica', votes: 200 - i, lastcheckok: 1 })),
  { nombre: 'Noticias Francia', stream: 'https://example.com/fr.mp3', pais: 'Francia', countrycode: 'FR', generos: 'news', genero: 'general', votes: 500, lastcheckok: 1 },
];
const completeOnboarding = async page => {
  await page.goto('/');
  await expect(page.locator('#experienceDenied')).toBeHidden();
  await expect(page.locator('#experienceTour')).toBeHidden();
  await expect(page.locator('#experienceLanguage')).toBeVisible();
  await page.locator('#experienceLang').selectOption('es');
  await page.locator('#experienceLangNext').click();
  for (let i = 0; i < 5; i++) await page.locator('#tourNext').click();
  await expect(page.locator('#dsMenu')).toHaveClass(/on/);
  await page.locator('#dsRadio').click();
  await expect(page.locator('#mPrivacy')).toHaveClass(/on/);
  await expect(page.locator('#mPrivacy [data-close]')).toBeHidden();
  await expect(page.locator('#privacyAccept')).toBeDisabled();
  await page.locator('#privacyText').evaluate(el => { el.scrollTop = el.scrollHeight; el.dispatchEvent(new Event('scroll')); });
  await page.locator('#privacyRead').check();
  await page.locator('#privacyAccept').click();
  await expect(page.locator('#dsSourcePicker')).toBeVisible();
  await page.locator('#dsSourceOffline').click();
  await page.locator('#fileParquet').setInputFiles({ name: 'filtros.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(stations)) });
  await expect(page.locator('#grid .card').first()).toBeVisible();
};

for (const [name, viewport] of [['desktop', { width: 1440, height: 900 }], ['móvil', { width: 390, height: 844 }], ['iPad', { width: 820, height: 1180 }]]) {
  test(`Primer uso, contadores contextuales y navegación · ${name}`, async ({ page }) => {
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.setViewportSize(viewport);
    await completeOnboarding(page);
    await expect(page.locator('#experienceLanguage')).toBeHidden();
    if (viewport.width < 1024) {
      await page.locator('#fPais').selectOption('España');
      await expect(page.locator('#count')).toHaveText('100 emisoras');
      await expect(page.locator('#fPais option[value="España"]')).toContainText('(100)');
      await expect(page.locator('#fExtra option[value="rock"]')).toContainText('(100)');
    } else {
      await expect(page.locator('#fPais')).toBeHidden();
      await page.locator('#side [data-nav="countries"]').click();
      await page.locator('#countryList [data-country="ES"]').click();
      await expect(page.locator('#count')).toHaveText('110 emisoras');
      await expect(page.locator('#fExtra option[value="rock"]')).toContainText('(110)');
    }
    await expect(page.locator('#fExtra option[value="news"]')).toHaveCount(0);
    if (viewport.width < 1024) {
      await expect(page.locator('#radioBottom')).toBeVisible();
      await expect(page.locator('#burger')).toBeHidden();
      await expect(page.locator('#grid .card')).toHaveCount(40);
      await page.locator('#radioListMore').scrollIntoViewIfNeeded();
      await expect(page.locator('#grid .card')).toHaveCount(80);
      await page.locator('#radioBottom [data-mobile-radio="search"]').click();
      await expect(page.locator('#mMobileSearch')).toHaveClass(/on/);
      await page.locator('#mobileSearchGenre').selectOption('rock');
      await page.locator('#mobileSearchApply').click();
      await expect(page.locator('#count')).toHaveText('100 emisoras');
      await page.locator('#radioBottom [data-mobile-radio="recordings"]').click();
      await expect(page.locator('#mRecordings')).toHaveClass(/on/);
      await page.locator('#mRecordings [data-close]').click();
      await page.locator('#btnOpts').click();
      await expect(page.locator('#mMobileOptions')).toHaveClass(/on/);
      await page.locator('#mobileAutoLast').check();
      await page.locator('#moSchedule').click();
      await page.locator('#scheduleTime').fill('23:59');
      await page.locator('#scheduleSave').click();
      expect(await page.evaluate(() => JSON.parse(localStorage.getItem('radioSchedule'))?.stationId)).toBeTruthy();
      await page.locator('#scheduleCancel').click();
      await page.locator('#mRadioSchedule [data-close]').click();
      await page.locator('#btnOpts').click();
      await page.locator('#mobileAbout').click();
      await expect(page.locator('#privacyAccept')).toBeHidden();
      await page.locator('#mPrivacy [data-close]').click();
    } else {
      await expect(page.locator('#pagerTop [data-pg]')).toBeVisible();
      await page.locator('#appLogo').click();
      await expect(page.locator('body')).toHaveClass(/side-on/);
    }
    expect(errors).toEqual([]);
    await page.reload();
    await expect(page.locator('#experienceLanguage')).toBeHidden();
    await expect(page.locator('#experienceTour')).toBeHidden();
  });
}

test('Denegar privacidad reinicia el primer uso sin cerrar la pestaña de test', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('onboardingLanguage', JSON.stringify('es'));
    localStorage.setItem('onboardingTour', 'true');
  });
  await page.goto('/');
  await page.locator('#dsTv').click();
  await page.locator('#privacyDeny').click();
  await expect(page.locator('#experienceDenied')).toBeVisible();
  for (const key of ['onboardingLanguage', 'onboardingTour', 'privacyAccepted']) expect(await page.evaluate(key => localStorage.getItem(key), key)).toBeNull();
  await page.locator('#experienceRestart').click();
  await expect(page.locator('#experienceLanguage')).toBeVisible();
});
