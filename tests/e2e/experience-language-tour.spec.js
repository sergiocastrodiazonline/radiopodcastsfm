import { test, expect } from '@playwright/test';

test.use({ storageState: { cookies: [], origins: [] } });

const languages = {
  es: ['Elige tu idioma', 'Continuar'],
  en: ['Choose your language', 'Continue'],
  fr: ['Choisis ta langue', 'Continuer'],
  de: ['Wähle deine Sprache', 'Weiter'],
  it: ['Scegli la tua lingua', 'Continua'],
  pt: ['Escolhe o teu idioma', 'Continuar'],
};

for (const [name, viewport] of [['desktop', { width: 1440, height: 900 }], ['móvil', { width: 390, height: 844 }], ['iPad', { width: 820, height: 1180 }]]) {
  test.describe(`Selector de idioma y viñetas · ${name}`, () => {
    test.use({ viewport, hasTouch: viewport.width < 1024 });

    test('Traducción inmediata, selector limpio y navegación táctil por viñetas', async ({ page }) => {
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      const activate = locator => viewport.width < 1024 ? locator.tap() : locator.click();

      await page.goto('/');
      await expect(page.locator('#experienceLanguage')).toBeVisible();
      await expect(page.locator('#experienceLangOk')).toHaveCount(0);
      await expect(page.locator('.languageChoice > span')).toHaveCount(1);
      await expect(page.locator('#experienceFlag')).toHaveText('🇪🇸');
      await expect(page.locator('#experienceLang option')).toHaveText(['Español', 'English', 'Français', 'Deutsch', 'Italiano', 'Português']);

      const lineColor = await page.evaluate(() => {
        const probe = document.createElement('span');
        probe.style.color = getComputedStyle(document.documentElement).getPropertyValue('--line');
        document.body.append(probe);
        const color = getComputedStyle(probe).color;
        probe.remove();
        return color;
      });
      await expect(page.locator('.languageChoice')).toHaveCSS('border-color', lineColor);
      await expect(page.locator('#experienceLang')).toHaveCSS('outline-style', 'none');
      const fontSize = await page.locator('#experienceLang').evaluate(el => parseFloat(getComputedStyle(el).fontSize));
      expect(fontSize).toBeGreaterThanOrEqual(16.5);

      for (const [lang, [title, continueLabel]] of Object.entries(languages)) {
        await page.locator('#experienceLang').selectOption(lang);
        await expect(page.locator('html')).toHaveAttribute('lang', lang);
        await expect(page.locator('#experienceLanguageTitle')).toHaveText(title);
        await expect(page.locator('#experienceLangNext')).toHaveText(continueLabel);
        await expect(page.locator('#experienceLang option')).toHaveText(['Español', 'English', 'Français', 'Deutsch', 'Italiano', 'Português']);
      }

      await page.locator('#experienceLang').selectOption('en');
      await expect(page.locator('#experienceLanguage p').nth(1)).toHaveText('You can change it later in Settings.');
      await activate(page.locator('#experienceLangNext'));
      await expect(page.locator('#experienceTour')).toBeVisible();
      await expect(page.locator('#tourTitle')).toHaveText('Explore the map');
      await expect(page.locator('#tourNext')).toHaveText('Next');
      await expect(page.locator('#tourDots button')).toHaveCount(5);
      await expect(page.locator('#tourDots [data-tour-step="0"]')).toHaveAttribute('aria-current', 'step');

      await activate(page.locator('#tourDots [data-tour-step="3"]'));
      await expect(page.locator('#tourTitle')).toHaveText('Everything you like');
      await expect(page.locator('#tourDots [data-tour-step="3"]')).toHaveAttribute('aria-current', 'step');
      await activate(page.locator('#tourDots [data-tour-step="0"]'));
      await expect(page.locator('#tourTitle')).toHaveText('Explore the map');
      await activate(page.locator('#tourDots [data-tour-step="4"]'));
      await expect(page.locator('#tourTitle')).toHaveText('Search without getting lost');
      await expect(page.locator('#tourNext')).toHaveText('Get started');
      await activate(page.locator('#tourNext'));

      await expect(page.locator('#dsMenu')).toHaveClass(/on/);
      await expect(page.locator('#dsMenu h2')).toHaveText('Choose Radio or TV');
      await expect(page.locator('#dsNameHint')).toHaveText('Choose Radio to load an online or offline copy, or go straight to TV.');
      await expect(page.locator('#dsRadio .text-xs')).toHaveText('Choose between the online copy and your saved offline copies.');
      await activate(page.locator('#dsRadio'));
      await expect(page.locator('#mPrivacy')).toHaveClass(/on/);
      await page.locator('#privacyText').evaluate(el => { el.scrollTop = el.scrollHeight; el.dispatchEvent(new Event('scroll')); });
      await page.locator('#privacyRead').check();
      await activate(page.locator('#privacyAccept'));
      await expect(page.locator('#dsSourcePicker')).toBeVisible();
      await expect(page.locator('#dsSourceTitle')).toHaveText('Which Radio Browser copy do you want to load?');
      await expect(page.locator('#dsSourceOnline strong')).toHaveText('Online copy');
      await expect(page.locator('#dsSourceOffline strong')).toHaveText('Offline copy');
      expect(errors).toEqual([]);
    });
  });
}
