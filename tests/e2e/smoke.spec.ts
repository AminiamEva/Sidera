import { expect, test } from '@playwright/test';
import { boot, call, openPanel, state } from './support';

test('loads the catalogue and draws a real chart @cross', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  const requests: string[] = [];
  page.on('request', (request) => requests.push(request.url()));

  await boot(page);
  const before = await state(page);
  expect(before.loaded).toBe(true);
  expect(before.failed).toBe(false);
  expect(before.starCount).toBeGreaterThan(20_000);
  expect(before.starCount).toBeLessThan(30_000);
  expect(before.bodyCount).toBe(9);
  expect(before.visibleStars).toBeGreaterThan(0);
  expect(before.settings.limitMag).toBe(6.5);

  const canvas = await page.locator('#sky').boundingBox();
  expect(canvas?.width ?? 0).toBeGreaterThan(100);
  expect(canvas?.height ?? 0).toBeGreaterThan(100);

  expect(await page.locator('.edge-controls button').count()).toBe(3);
  expect(await page.locator('header, footer, nav, .hero').count()).toBe(0);

  const noScroll = await page.evaluate(
    () => document.documentElement.scrollHeight <= window.innerHeight + 1,
  );
  expect(noScroll).toBe(true);

  expect(errors).toEqual([]);
  for (const url of requests) {
    expect(new URL(url).host).toBe('127.0.0.1:4173');
  }
});

test('opens the three edge panels and closes them with Escape @cross', async ({ page }) => {
  await boot(page);
  for (const [panel, button] of [
    ['location', 'btn-location'],
    ['time', 'btn-time'],
    ['display', 'btn-display'],
  ] as const) {
    await openPanel(page, panel);
    await expect(page.locator(`#${button}`)).toHaveAttribute('aria-expanded', 'true');
    await page.keyboard.press('Escape');
    await expect(page.locator(`#panel-${panel}`)).toBeHidden();
    await expect(page.locator(`#${button}`)).toHaveAttribute('aria-expanded', 'false');
  }
  await expect(page.locator('#panel-location')).toBeHidden();
  await expect(page.locator('#panel-time')).toBeHidden();
});

test('renders the chart with sane debug geometry', async ({ page }) => {
  await boot(page);
  await call(page, 'setTime', '2024-01-01T00:00:00Z');
  await call(page, 'setLocation', 39.9042, 116.4074, 50, { source: 'manual' });
  await call(page, 'setRate', 0);

  const zenith = await call<{ x: number; y: number }>(page, 'project', 90, 0);
  const view = await call<{ zoom: number }>(page, 'getView');
  expect(view.zoom).toBe(1);
  expect(zenith.x).toBeGreaterThan(0);
  expect(zenith.y).toBeGreaterThan(0);

  const objects = await call<Array<{ kind: string; name: string }>>(page, 'listObjects');
  expect(objects.length).toBeGreaterThan(0);
  expect(objects.some((object) => object.kind === 'body')).toBe(true);
});
