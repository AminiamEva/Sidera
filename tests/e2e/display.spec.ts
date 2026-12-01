import { expect, test } from '@playwright/test';
import { boot, fixSky, openPanel, state } from './support';

test('toggles display layers, limiting magnitude and language', async ({ page }) => {
  await boot(page);
  await fixSky(page);
  await openPanel(page, 'display');

  const before = await state(page);
  expect(before.settings.constellationLines).toBe(false);

  await page.locator('input[data-setting="constellationLines"]').uncheck();
  expect((await state(page)).settings.constellationLines).toBe(false);

  const starsBefore = (await state(page)).visibleStars;
  await page.locator('#set-limit').evaluate((element) => {
    const input = element as HTMLInputElement;
    input.value = '4.5';
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await expect(page.locator('#limit-out')).toHaveText('4.5');
  await expect
    .poll(async () => (await state(page)).settings.limitMag)
    .toBe(4.5);
  await expect
    .poll(async () => (await state(page)).visibleStars)
    .toBeLessThan(starsBefore);

  await page.locator('#set-lang').selectOption('zh');
  expect((await state(page)).lang).toBe('zh');
  await expect(page.locator('html')).toHaveAttribute('lang', 'zh');
  await expect(page.locator('#btn-location')).toHaveAttribute('aria-label', '位置');
  await expect(page.locator('#set-reset')).toHaveText('恢复默认设置');
  await expect(page.locator('#panel-display h2')).toHaveText('显示');
});

test('persists preferences and resets display settings', async ({ page }) => {
  await boot(page);
  await openPanel(page, 'display');
  await page.locator('input[data-setting="starNames"]').uncheck();
  await page.locator('#set-lang').selectOption('zh');
  await page.locator('#set-limit').evaluate((element) => {
    const input = element as HTMLInputElement;
    input.value = '5.2';
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });

  await boot(page);
  const saved = await state(page);
  expect(saved.lang).toBe('zh');
  expect(saved.settings.starNames).toBe(false);
  expect(saved.settings.limitMag).toBe(5.2);
  await expect(page.locator('#btn-display')).toHaveAttribute('aria-label', '显示');

  await openPanel(page, 'display');
  await page.locator('#set-reset').click();
  const reset = await state(page);
  expect(reset.settings.starNames).toBe(false);
  expect(reset.settings.limitMag).toBe(6.5);
  expect(reset.settings.constellationLines).toBe(false);
  expect(reset.lang).toBe('zh');
});

test('keeps the chart readable at every supported magnitude limit', async ({ page }) => {
  await boot(page);
  await fixSky(page);
  await openPanel(page, 'display');
  for (const value of ['4', '6.5', '7.5']) {
    await page.locator('#set-limit').evaluate((element, next) => {
      const input = element as HTMLInputElement;
      input.value = String(next);
      input.dispatchEvent(new Event('input', { bubbles: true }));
    }, value);
    await expect.poll(async () => (await state(page)).settings.limitMag).toBe(Number(value));
    await expect.poll(async () => (await state(page)).visibleStars).toBeGreaterThan(0);
  }
  await expect(page.locator('canvas#sky')).toBeVisible();
});
