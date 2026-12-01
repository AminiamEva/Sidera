import { expect, test } from '@playwright/test';
import { boot, call, fixSky, openPanel, state } from './support';

test('changing location and time zone keeps the UTC instant @cross', async ({ page }) => {
  await boot(page);
  await fixSky(page);
  const before = await state(page);
  expect(before.timeZone).toBe('UTC');
  expect(before.timeMs).toBe(Date.UTC(2024, 0, 1));

  await call(page, 'setTimeZone', 'America/New_York');
  expect((await state(page)).timeMs).toBe(before.timeMs);

  await call(page, 'setLocation', -33.8688, 151.2093, 0, { source: 'manual' });
  const after = await state(page);
  expect(after.timeMs).toBe(before.timeMs);

  await openPanel(page, 'time');
  await expect(page.locator('#time-input')).toHaveValue('2023-12-31T19:00:00');
  await expect(page.locator('#tz-select')).toHaveValue('America/New_York');
  await expect(page.locator('#time-status')).toContainText('Paused');
});

test('converts a picked wall-clock time using the selected zone', async ({ page }) => {
  await boot(page);
  await fixSky(page);
  await call(page, 'setTimeZone', 'Asia/Shanghai');
  await openPanel(page, 'time');

  await page.locator('#time-input').fill('2024-06-01T12:00:00');
  await page.locator('#time-input').dispatchEvent('change');

  expect((await state(page)).timeMs).toBe(Date.UTC(2024, 5, 1, 4, 0, 0));
  await expect(page.locator('#time-input')).toHaveValue('2024-06-01T12:00:00');
  await expect(page.locator('#time-status')).toContainText('UTC+08:00');
});

test('pauses, runs at a rate and returns to now', async ({ page }) => {
  await boot(page);
  await fixSky(page);
  const frozen = (await state(page)).timeMs;
  await page.waitForTimeout(700);
  expect((await state(page)).timeMs).toBe(frozen);

  await openPanel(page, 'time');
  await page.locator('#rate-select').selectOption('10');
  expect((await state(page)).rate).toBe(10);
  await page.waitForTimeout(700);
  const advanced = (await state(page)).timeMs;
  expect(advanced).toBeGreaterThan(frozen + 2000);

  await page.locator('#rate-select').selectOption('0');
  const stopped = (await state(page)).timeMs;
  await page.waitForTimeout(500);
  expect((await state(page)).timeMs).toBe(stopped);

  await call(page, 'setTime', '2000-01-01T00:00:00Z');
  await page.locator('#time-now').click();
  const now = await state(page);
  expect(now.live).toBe(true);
  expect(Math.abs(now.timeMs - Date.now())).toBeLessThan(10_000);
  await expect(page.locator('#time-live')).toHaveAttribute('aria-pressed', 'true');
});

test('rate and live controls accept negative rates', async ({ page }) => {
  await boot(page);
  await fixSky(page);
  await openPanel(page, 'time');
  await page.locator('#rate-select').selectOption('-100');
  expect((await state(page)).rate).toBe(-100);
  expect((await state(page)).live).toBe(false);
  await page.locator('#time-live').click();
  const live = await state(page);
  expect(live.live).toBe(true);
  expect(live.rate).toBe(1);
});
