import { test, expect } from '@playwright/test';

const stations = [
  { nombre: 'Radio Madrid', stream: 'https://example.com/madrid.mp3', pais: 'España', ciudad: 'Madrid', genero: 'musica' },
  { nombre: 'Radio París', stream: 'https://example.com/paris.mp3', pais: 'Francia', ciudad: 'París', genero: 'general' },
  { nombre: 'Radio Lisboa', stream: 'https://example.com/lisboa.mp3', pais: 'Portugal', ciudad: 'Lisboa', genero: 'musica' },
];

const devices = [
  { name: 'escritorio', viewport: { width: 1440, height: 900 } },
  { name: 'móvil', viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
  { name: 'iPad', viewport: { width: 820, height: 1180 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 },
];

async function boot(page) {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript(() => {
    window.__opened = [];
    window.open = (...args) => { window.__opened.push(args); return null; };
    const NativeAudio = window.Audio;
    window.Audio = function (...args) {
      const audio = new NativeAudio(...args);
      window.__radioAudio = audio;
      return audio;
    };
    window.Audio.prototype = NativeAudio.prototype;
    Object.defineProperty(HTMLMediaElement.prototype, 'paused', {
      configurable: true,
      get() { return this.__testPaused !== false; },
    });
    HTMLMediaElement.prototype.play = function () {
      this.__testPaused = false;
      this.dispatchEvent(new Event('playing'));
      return Promise.resolve();
    };
    HTMLMediaElement.prototype.pause = function () {
      this.__testPaused = true;
      this.dispatchEvent(new Event('pause'));
    };
  });
  await page.goto('/');
  await expect(page.locator('#dsMenu')).toHaveClass(/on/);
  await page.locator('#fileParquet').setInputFiles({ name: 'player.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(stations)) });
  await expect(page.locator('#grid .card')).toHaveCount(3);
  await expect(page.locator('#player')).toBeHidden();
  await expect(page.locator('[data-nav="car"]')).toHaveCount(0);
  await page.locator('#grid .card').first().locator('[data-act="play"]').click();
  await expect(page.locator('#player')).toBeVisible();
  await expect(page.locator('#pName')).toHaveText('Radio Madrid');
  return errors;
}

async function expectFullWidthSlides(page) {
  await expect.poll(async () => page.evaluate(() => {
    const viewport = document.querySelector('.pCarousel').getBoundingClientRect();
    const current = document.querySelector('.pSlideCurrent').getBoundingClientRect();
    const neighbours = [...document.querySelectorAll('.pSlideNeighbour')].map(element => element.getBoundingClientRect());
    return Math.abs(current.width - viewport.width) <= 1
      && Math.abs(current.left - viewport.left) <= 1
      && neighbours.every(rect => rect.right <= viewport.left + 1 || rect.left >= viewport.right - 1);
  })).toBe(true);
}

async function expectResponsiveLayout(page, horizontal) {
  const cover = await page.locator('#pCover').boundingBox();
  const body = await page.locator('.pBody').boundingBox();
  const current = await page.locator('.pCurrent').boundingBox();
  const neighbourCovers = await page.locator('.pNeighbourCover').evaluateAll(elements => elements.map(element => {
    const rect = element.getBoundingClientRect();
    return { y: rect.y, height: rect.height };
  }));
  expect(neighbourCovers).toHaveLength(2);
  for (const neighbour of neighbourCovers) {
    expect(Math.abs((neighbour.y + neighbour.height / 2) - (cover.y + cover.height / 2))).toBeLessThanOrEqual(1);
  }
  if (horizontal) {
    expect(cover.x + cover.width).toBeLessThanOrEqual(body.x + 1);
    await expect(page.locator('#pName')).toHaveCSS('text-align', 'left');
  } else {
    expect(Math.abs((cover.x + cover.width / 2) - (current.x + current.width / 2))).toBeLessThanOrEqual(1);
    await expect(page.locator('#pName')).toHaveCSS('text-align', 'center');
  }
  await expectFullWidthSlides(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
}

async function swipe(page, direction) {
  const carousel = await page.locator('.pCarousel').boundingBox();
  const from = direction === 'left' ? 0.72 : 0.28;
  const to = direction === 'left' ? 0.28 : 0.72;
  await page.mouse.move(carousel.x + carousel.width * from, carousel.y + carousel.height * 0.45);
  await page.mouse.down();
  await page.mouse.move(carousel.x + carousel.width * to, carousel.y + carousel.height * 0.45, { steps: 12 });
  await page.mouse.up();
}

async function dragControl(page, selector) {
  const control = await page.locator(selector).boundingBox();
  const x = control.x + control.width / 2;
  const y = control.y + control.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x - Math.min(120, control.width * 0.8 + 60), y, { steps: 10 });
  await page.mouse.up();
}

for (const device of devices) {
  test.describe(`Reproductor Embla · ${device.name}`, () => {
    test.use({
      viewport: device.viewport,
      isMobile: device.isMobile || false,
      hasTouch: device.hasTouch || false,
      deviceScaleFactor: device.deviceScaleFactor || 1,
    });

    test('abre tres slides de página completa, integra acciones y sale con la flecha deteniendo el audio', async ({ page }) => {
      const errors = await boot(page);
      await expect(page.locator('.pSlide')).toHaveCount(3);
      await expect(page.locator('.pNeighbourCover')).toHaveCount(2);
      await expect(page.locator('#btnExit [data-icon="back"]')).toBeVisible();
      await expect(page.locator('#btnExit')).toHaveAttribute('aria-label', 'Volver y cerrar la emisora');
      await expect(page.locator('#player')).not.toContainText('NOW PLAYING');
      await expect(page.locator('.pBrand')).toHaveCount(0);
      await expect(page.locator('#player')).not.toContainText('Mi Radio');
      if (device.name === 'escritorio') await expect(page.locator('#btnNow')).toBeVisible();
      else {
        await expect(page.locator('#btnNow')).toBeHidden();
        await expect(page.locator('#pHistory')).toBeVisible();
        await expect(page.locator('#pHistoryStationsTitle')).toHaveText('Emisoras recientes');
        await expect(page.locator('#pHistorySongsTitle')).toHaveText('Canciones detectadas');
      }
      await expectResponsiveLayout(page, device.name === 'escritorio');
      expect(await page.locator('.pAction').evaluateAll(elements => elements.every(element => getComputedStyle(element, '::after').display === 'none'))).toBe(true);
      await expect(page.locator('.pSlideCurrent')).toContainText('Radio Madrid');
      await expect(page.locator('#car')).toHaveCount(0);

      await page.locator('#btnFav').click();
      await expect(page.locator('#btnFav')).toHaveAttribute('aria-pressed', 'true');
      await page.locator('#btnSleep').click();
      await expect(page.locator('#mSleep')).toHaveClass(/on/);
      await page.locator('#mSleep [data-sleep="15"]').click();
      await expect(page.locator('#btnSleep')).toHaveClass(/sleep-on/);

      await page.locator('#btnCast').click();
      await expect(page.locator('#mCast')).toHaveClass(/on/);
      await page.locator('#mCast [data-close]').first().click();
      await page.locator('#btnShare').click();
      const opened = await page.evaluate(() => window.__opened);
      expect(opened.at(-1)[0]).toContain('https://api.whatsapp.com/send/');
      expect(decodeURIComponent(opened.at(-1)[0])).toContain('Radio Madrid');

      await page.locator('#vol').evaluate(input => { input.value = '0.35'; input.dispatchEvent(new Event('input', { bubbles: true })); });
      await expect(page.locator('#volPct')).toHaveText('35%');
      expect(await page.evaluate(() => window.__radioAudio.volume)).toBe(0.35);

      if (device.name === 'escritorio') {
        await page.locator('#btnNow').click();
        await expect(page.locator('#np')).toBeVisible();
        const panel = await page.locator('#np').boundingBox();
        expect(Math.round(panel.x + panel.width)).toBe(device.viewport.width);
        await page.locator('#npClose').click();
        await expect(page.locator('#np')).toBeHidden();
      } else {
        await page.locator('#pHistory > summary').click();
        await expect(page.locator('#pHistory')).toHaveAttribute('open', '');
        await expect(page.locator('#pHistory .pHistoryStation')).toHaveCount(1);
      }

      await page.locator('#btnNext').click();
      await expect(page.locator('#pName')).toHaveText('Radio París');
      await expect(page.locator('.pSlide')).toHaveCount(3);
      await page.locator('#btnExit').click();
      await expect(page.locator('#player')).toBeHidden();
      expect(await page.evaluate(() => window.__radioAudio.paused)).toBe(true);
      expect(errors).toEqual([]);
    });

    test('arrastrar a la izquierda avanza y arrastrar a la derecha retrocede en la lista', async ({ page }) => {
      const errors = await boot(page);
      await swipe(page, 'left');
      await expect(page.locator('#pName')).toHaveText('Radio París');
      await expect(page.locator('.pSlide')).toHaveCount(3);
      await swipe(page, 'right');
      await expect(page.locator('#pName')).toHaveText('Radio Madrid');
      await expect(page.locator('.pSlide')).toHaveCount(3);
      await swipe(page, 'right');
      await expect(page.locator('#pName')).toHaveText('Radio Lisboa');
      await page.keyboard.press('Escape');
      await expect(page.locator('#player')).toBeHidden();
      expect(errors).toEqual([]);
    });

    test('recentra la emisora al abrir el historial o Ahora suena y al cambiar el tamaño del viewport', async ({ page }) => {
      const errors = await boot(page);
      if (device.name === 'escritorio') {
        await page.locator('#btnNow').click();
        await expect(page.locator('#np')).toBeVisible();
        await expectFullWidthSlides(page);
        await page.locator('#npClose').click();
        await expect(page.locator('#np')).toBeHidden();
      } else {
        await page.locator('#pHistory > summary').click();
        await expect(page.locator('#pHistory')).toHaveAttribute('open', '');
        await expectFullWidthSlides(page);
        await page.locator('#pHistory > summary').click();
      }
      const nextViewport = device.name === 'móvil'
        ? { width: 360, height: 740 }
        : device.name === 'iPad' ? { width: 1180, height: 820 } : { width: 1000, height: 760 };
      await page.setViewportSize(nextViewport);
      await expectResponsiveLayout(page, nextViewport.width >= 1024 || (nextViewport.width > nextViewport.height && nextViewport.height <= 600));
      expect(errors).toEqual([]);
    });

    test('transporte, acciones y volumen no inician el carrusel al arrastrar', async ({ page }) => {
      const errors = await boot(page);
      await page.evaluate(() => {
        window.__playerSteps = 0;
        window.addEventListener('radio:player-step', () => { window.__playerSteps += 1; });
      });
      for (const selector of ['#btnPlay', '#btnFav', '#vol']) {
        await dragControl(page, selector);
        await expect(page.locator('#pName')).toHaveText('Radio Madrid');
        await expectFullWidthSlides(page);
      }
      await page.waitForTimeout(400);
      expect(await page.evaluate(() => window.__playerSteps)).toBe(0);
      await swipe(page, 'left');
      await expect(page.locator('#pName')).toHaveText('Radio París');
      expect(await page.evaluate(() => window.__playerSteps)).toBe(1);
      expect(errors).toEqual([]);
    });
  });
}

test.describe('Reproductor Embla · horizontal móvil', () => {
  test.use({ viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true });
  test('coloca la portada a la izquierda y los controles a la derecha, sin vecinos parciales', async ({ page }) => {
    const errors = await boot(page);
    await expect(page.locator('.pSlide')).toHaveCount(3);
    await expect(page.locator('.pNeighbourCover')).toHaveCount(2);
    await expectResponsiveLayout(page, true);
    expect(await page.locator('.pAction').evaluateAll(elements => elements.every(element => getComputedStyle(element, '::after').display === 'none'))).toBe(true);
    await page.locator('#pHistory > summary').click();
    await expect(page.locator('#pHistory')).toHaveAttribute('open', '');
    await page.locator('#pHistory > summary').click();
    await expect(page.locator('#pHistory')).not.toHaveAttribute('open', '');
    expect(errors).toEqual([]);
  });
});
