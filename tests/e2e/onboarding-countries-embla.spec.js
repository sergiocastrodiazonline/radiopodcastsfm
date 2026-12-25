import { test, expect } from '@playwright/test';

const devices = [
  { name: 'Desktop', viewport: { width: 1440, height: 900 } },
  { name: 'móvil', viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
  { name: 'iPad', viewport: { width: 820, height: 1180 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 },
];

const stations = [
  { nombre: 'Radio Argentina', stream: 'https://example.com/ar.mp3', pais: 'Argentina', countrycode: 'AR', votes: 300 },
  { nombre: 'Radio España', stream: 'https://example.com/es.mp3', pais: 'España', countrycode: 'ES', votes: 200 },
  { nombre: 'Radio México', stream: 'https://example.com/mx.mp3', pais: 'México', countrycode: 'MX', votes: 100 },
];

async function expectAlignedSlide(page, index) {
  await expect.poll(() => page.evaluate(step => {
    const viewport = document.querySelector('#tourCarousel').getBoundingClientRect();
    const slide = document.querySelector(`#tourSlide${step}`).getBoundingClientRect();
    return Math.abs(slide.left - viewport.left) < 2 && Math.abs(slide.width - viewport.width) < 2;
  }, index)).toBe(true);
}

async function swipeTourLeft(page) {
  const box = await page.locator('#tourCarousel').boundingBox();
  const y = box.y + box.height * 0.45;
  await page.mouse.move(box.x + box.width * 0.75, y);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.25, y, { steps: 12 });
  await page.mouse.up();
}

async function importStations(page) {
  await page.goto('/');
  await expect(page.locator('#dsMenu')).toHaveClass(/on/);
  await page.locator('#fileParquet').setInputFiles({
    name: 'paises.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(stations)),
  });
  await expect(page.locator('#grid .card')).toHaveCount(3);
}

for (const device of devices) {
  test.describe(`Flujo inicial Embla y países SVG · ${device.name}`, () => {
    test.use({
      viewport: device.viewport,
      isMobile: device.isMobile || false,
      hasTouch: device.hasTouch || false,
      deviceScaleFactor: device.deviceScaleFactor || 1,
    });

    test('las viñetas, Siguiente y el arrastre controlan las cinco diapositivas de Embla', async ({ page }) => {
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      await page.addInitScript(() => localStorage.clear());
      await page.goto('/');
      await page.locator('#experienceLang').selectOption('en');
      await page.locator('#experienceLangNext').click();

      await expect(page.locator('#experienceTour')).toBeVisible();
      await expect(page.locator('.tourSlide')).toHaveCount(5);
      await expect(page.locator('#tourDots button')).toHaveCount(5);
      await expect(page.locator('#tourTitle')).toHaveText('Explore the map');
      await expect(page.locator('#tourTitle')).toHaveCount(1);
      await expectAlignedSlide(page, 0);

      await page.locator('#tourDots [data-tour-step="3"]').click();
      await expect(page.locator('#tourTitle')).toHaveText('Everything you like');
      await expect(page.locator('#tourDots [data-tour-step="3"]')).toHaveAttribute('aria-current', 'step');
      await expect(page.locator('#tourSlide3')).toHaveAttribute('aria-hidden', 'false');
      await expect(page.locator('#tourSlide0')).toHaveAttribute('aria-hidden', 'true');
      await expectAlignedSlide(page, 3);

      await page.locator('#tourNext').click();
      await expect(page.locator('#tourTitle')).toHaveText('Search without getting lost');
      await expect(page.locator('#tourNext')).toHaveText('Get started');
      await expectAlignedSlide(page, 4);

      await page.locator('#tourDots [data-tour-step="0"]').click();
      await expectAlignedSlide(page, 0);
      await swipeTourLeft(page);
      await expect(page.locator('#tourTitle')).toHaveText('Your IPTV mode');
      await expect(page.locator('#tourDots [data-tour-step="1"]')).toHaveAttribute('aria-current', 'step');
      await expectAlignedSlide(page, 1);

      await page.locator('#tourSkip').click();
      await expect(page.locator('#experienceTour')).toBeHidden();
      await expect(page.locator('#dsMenu')).toHaveClass(/on/);
      expect(errors).toEqual([]);
    });

    test('Desktop obliga a usar Países y todas las plataformas muestran banderas SVG locales', async ({ page }) => {
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      await importStations(page);

      if (device.name === 'Desktop') {
        await expect(page.locator('#fPais')).toBeHidden();
        await page.locator('#side [data-nav="countries"]').click();
        await expect(page.locator('#countryList .countryItem')).toHaveCount(3);
        await expect(page.locator('#countryList .countryItemCode .fi')).toHaveCount(3);
      } else {
        await expect(page.locator('#fPais')).toBeVisible();
        await page.locator('#radioBottom [data-mobile-radio="countries"]').click();
        await expect(page.locator('#mMobileCountries')).toHaveClass(/on/);
        await expect(page.locator('#mobileCountryList [data-country-code]')).toHaveCount(3);
        await expect(page.locator('#mobileCountryList .fi')).toHaveCount(3);
      }

      const prefix = device.name === 'Desktop' ? '#countryList' : '#mobileCountryList';
      const argentina = device.name === 'Desktop' ? '[data-country="AR"]' : '[data-country-code="AR"]';
      await expect(page.locator(`${prefix} ${argentina} .fi`)).toHaveClass(/fi-ar/);
      const background = await page.locator(`${prefix} ${argentina} .fi`).evaluate(element => getComputedStyle(element).backgroundImage);
      expect(background).toContain('ar.svg');
      await expect(page.locator(`${prefix} ${argentina}`)).not.toContainText('AR Argentina');

      await page.locator(`${prefix} ${argentina}`).click();
      await expect(page.locator('#radioModeTitle .fi')).toHaveClass(/fi-ar/);
      await expect(page.locator('#radioModeTitle')).toHaveText('Argentina');
      await expect(page.locator('#grid .card')).toHaveCount(1);
      await expect(page.locator('#grid')).toContainText('Radio Argentina');
      if (device.name === 'Desktop') await expect(page.locator('#fPais')).toBeHidden();
      else await expect(page.locator('#fPais')).toBeVisible();
      expect(errors).toEqual([]);
    });
  });
}
