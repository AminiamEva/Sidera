import { expect, test } from '@playwright/test';
import { boot, call, openPanel, state } from './support';

test('fits a phone viewport without page scrolling', async ({ page }) => {
  await boot(page);
  const layout = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    scrollHeight: document.documentElement.scrollHeight,
    innerWidth: window.innerWidth,
    innerHeight: window.innerHeight,
  }));
  expect(layout.scrollWidth).toBeLessThanOrEqual(layout.innerWidth + 1);
  expect(layout.scrollHeight).toBeLessThanOrEqual(layout.innerHeight + 1);

  const button = await page.locator('#btn-location').boundingBox();
  expect(button).not.toBeNull();
  expect(button!.width).toBeGreaterThanOrEqual(44);
  expect(button!.height).toBeGreaterThanOrEqual(44);
});

test('tap opens a panel that stays inside the viewport', async ({ page }) => {
  await boot(page);
  const viewport = page.viewportSize()!;
  await page.locator('#btn-time').tap();
  await expect(page.locator('#panel-time')).toBeVisible();
  const panel = await page.locator('#panel-time').boundingBox();
  expect(panel).not.toBeNull();
  expect(panel!.x).toBeGreaterThanOrEqual(0);
  expect(panel!.y).toBeGreaterThanOrEqual(0);
  expect(panel!.x + panel!.width).toBeLessThanOrEqual(viewport.width + 1);
  expect(panel!.y + panel!.height).toBeLessThanOrEqual(viewport.height + 1);

  await page.locator('#time-input').tap();
  await expect(page.locator('#time-input')).toBeVisible();
  await page.locator('#panel-time [data-close]').tap();
  await expect(page.locator('#panel-time')).toBeHidden();
});

test('pinch zooms the chart on a touch screen', async ({ page }) => {
  await boot(page);
  const viewport = page.viewportSize()!;
  const cx = viewport.width / 2;
  const cy = viewport.height / 2;

  await page.evaluate(
    ({ cx, cy }) => {
      const canvas = document.getElementById('sky');
      if (!canvas) throw new Error('no canvas');
      const fire = (
        type: string,
        id: number,
        x: number,
        y: number,
      ) => {
        canvas.dispatchEvent(
          new PointerEvent(type, {
            pointerId: id,
            pointerType: 'touch',
            isPrimary: id === 1,
            clientX: x,
            clientY: y,
            bubbles: true,
            cancelable: true,
          }),
        );
      };
      fire('pointerdown', 1, cx - 40, cy);
      fire('pointerdown', 2, cx + 40, cy);
      fire('pointermove', 1, cx - 90, cy - 10);
      fire('pointermove', 2, cx + 90, cy + 10);
      fire('pointerup', 1, cx - 90, cy - 10);
      fire('pointerup', 2, cx + 90, cy + 10);
    },
    { cx, cy },
  );

  await expect.poll(async () => (await call<{ zoom: number }>(page, 'getView')).zoom).toBeGreaterThan(1.1);
  const view = await state(page);
  expect(view.loaded).toBe(true);
});

test('mobile display panel stays usable', async ({ page }) => {
  await boot(page);
  await openPanel(page, 'display');
  await expect(page.locator('#set-limit')).toBeVisible();
  await page.locator('#set-lang').selectOption('zh');
  await expect(page.locator('#panel-display h2')).toHaveText('显示');
  await page.locator('#set-reset').tap();
  await expect(page.locator('#limit-out')).toHaveText('6.5');
});

test('captures a mobile screenshot', async ({ page }) => {
  test.skip(!process.env.CI, 'screenshots are captured in CI');
  await boot(page);
  await page.waitForTimeout(400);
  await page.screenshot({ path: 'screenshots/chart-mobile.png' });
});
