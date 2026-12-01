import { expect, test } from '@playwright/test';
import { boot, call, openPanel, state } from './support';

test('uses the browser geolocation on a first visit', async ({ page }) => {
  await boot(page);
  await expect.poll(async () => (await state(page)).location?.source).toBe('auto');
  const location = (await state(page)).location;
  expect(location?.latitude).toBeCloseTo(39.9042, 2);
  expect(location?.longitude).toBeCloseTo(116.4074, 2);
  await expect.poll(async () => (await state(page)).autoPending).toBe(false);
});

test('falls back to manual entry when permission is denied', async ({ page }) => {
  await page.context().clearPermissions();
  await boot(page);
  await expect.poll(async () => (await state(page)).autoPending).toBe(false);

  let current = await state(page);
  expect(current.location).toBeNull();
  expect(current.locationHint).toBe(true);

  await openPanel(page, 'location');
  await expect(page.locator('#loc-status')).toContainText(/denied/i);

  await page.locator('#loc-lat').fill('31.2304');
  await page.locator('#loc-lon').fill('121.4737');
  await page.locator('#loc-form button[type="submit"]').click();

  current = await state(page);
  expect(current.location?.source).toBe('manual');
  expect(current.location?.latitude).toBeCloseTo(31.2304, 3);
  expect(current.locationHint).toBe(false);
  await expect(page.locator('#loc-status')).toContainText('121.47° E');

  await boot(page);
  const reloaded = await state(page);
  expect(reloaded.location?.source).toBe('manual');
  expect(reloaded.location?.latitude).toBeCloseTo(31.2304, 3);
  expect(reloaded.autoPending).toBe(false);
});

test('a saved location suppresses automatic geolocation', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem(
      'sidera.location.v1',
      JSON.stringify({
        latitude: 31.2304,
        longitude: 121.4737,
        elevation: 4,
        source: 'manual',
      }),
    );
    (window as unknown as { __geoRequests: number }).__geoRequests = 0;
    const geo = navigator.geolocation;
    const original = geo.getCurrentPosition.bind(geo);
    Object.defineProperty(geo, 'getCurrentPosition', {
      configurable: true,
      value: (...args: Parameters<Geolocation['getCurrentPosition']>) => {
        (window as unknown as { __geoRequests: number }).__geoRequests += 1;
        return original(...args);
      },
    });
  });

  await boot(page);
  const saved = await state(page);
  expect(saved.location?.source).toBe('manual');
  expect(saved.location?.latitude).toBeCloseTo(31.2304, 3);
  expect(saved.autoPending).toBe(false);

  await page.waitForTimeout(1000);
  expect(await page.evaluate(() => (window as unknown as { __geoRequests: number }).__geoRequests)).toBe(0);
  expect((await state(page)).location?.latitude).toBeCloseTo(31.2304, 3);
});

test('a late automatic result never overwrites a manual location', async ({ page }) => {
  await page.addInitScript(() => {
    const geo = navigator.geolocation;
    const original = geo.getCurrentPosition.bind(geo);
    Object.defineProperty(geo, 'getCurrentPosition', {
      configurable: true,
      value: (
        success: PositionCallback,
        error?: PositionErrorCallback | null,
        options?: PositionOptions,
      ) => {
        setTimeout(() => original(success, error ?? null, options), 1500);
      },
    });
  });

  await boot(page);
  await expect.poll(async () => (await state(page)).autoPending).toBe(true);

  await call(page, 'setLocation', 31.2304, 121.4737, 5, { source: 'manual' });
  await page.waitForTimeout(2200);

  const current = await state(page);
  expect(current.location?.source).toBe('manual');
  expect(current.location?.latitude).toBeCloseTo(31.2304, 3);
  expect(current.autoPending).toBe(false);
});

test('searches the offline city list and adopts its time zone', async ({ page }) => {
  await boot(page);
  await openPanel(page, 'location');
  await page.locator('#loc-search').fill('Beijing');
  await expect(page.locator('#loc-results button').first()).toBeVisible();
  await expect(page.locator('#loc-results')).toContainText('China');
  await page.locator('#loc-results button').first().click();

  const current = await state(page);
  expect(current.location?.label).toContain('Beijing');
  expect(current.location?.latitude).toBeCloseTo(39.9, 0);
  expect(current.location?.longitude).toBeCloseTo(116.4, 0);
  expect(current.timeZone).toBe('Asia/Shanghai');
  await expect(page.locator('#loc-status')).toContainText('Beijing');
});
