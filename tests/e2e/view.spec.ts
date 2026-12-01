import { expect, test } from '@playwright/test';
import { boot, call, fixSky, state } from './support';

test('zooms, pans, rotates and resets the view', async ({ page }) => {
  await boot(page);
  await fixSky(page);
  const viewport = page.viewportSize()!;
  const center = { x: viewport.width / 2, y: viewport.height / 2 };

  expect((await call<{ zoom: number }>(page, 'getView')).zoom).toBe(1);
  await page.mouse.move(center.x, center.y);
  await page.mouse.wheel(0, -420);
  await expect.poll(async () => (await call<{ zoom: number }>(page, 'getView')).zoom).toBeGreaterThan(1.2);

  await page.mouse.move(center.x, center.y);
  await page.mouse.down();
  await page.mouse.move(center.x + 80, center.y + 40, { steps: 8 });
  await page.mouse.up();
  const panned = await call<{ panX: number; panY: number }>(page, 'getView');
  expect(panned.panX).toBeGreaterThan(50);
  expect(panned.panY).toBeGreaterThan(20);

  await page.keyboard.down('Shift');
  await page.mouse.move(center.x, center.y);
  await page.mouse.down();
  await page.mouse.move(center.x + 120, center.y, { steps: 8 });
  await page.mouse.up();
  await page.keyboard.up('Shift');
  const rotated = await call<{ rotation: number }>(page, 'getView');
  expect(rotated.rotation).toBeGreaterThan(0.3);

  await page.locator('#sky').click({ position: { x: 10, y: 10 } });
  await page.keyboard.press('r');
  const reset = await call<{ zoom: number; panX: number; panY: number; rotation: number }>(
    page,
    'getView',
  );
  expect(reset).toEqual({ zoom: 1, panX: 0, panY: 0, rotation: 0 });
});

test('double-click resets the chart', async ({ page }) => {
  await boot(page);
  await call(page, 'setView', { zoom: 4, panX: 120, panY: -80, rotation: 0.9 });
  const viewport = page.viewportSize()!;
  await page.mouse.dblclick(viewport.width / 2, viewport.height / 2);
  const view = await call<{ zoom: number; panX: number; panY: number; rotation: number }>(
    page,
    'getView',
  );
  expect(view).toEqual({ zoom: 1, panX: 0, panY: 0, rotation: 0 });
});

test('projection and unprojection agree at any view', async ({ page }) => {
  await boot(page);
  await fixSky(page);
  await call(page, 'setView', { zoom: 2.4, panX: -40, panY: 70, rotation: 1.1 });
  for (const [altitude, azimuth] of [
    [10, 0],
    [33, 145],
    [65, 260],
    [88, 359],
  ] as const) {
    const point = await call<{ x: number; y: number }>(page, 'project', altitude, azimuth);
    const back = await call<{ altitude: number; azimuth: number }>(page, 'unproject', point.x, point.y);
    expect(back.altitude).toBeCloseTo(altitude, 4);
    const delta = Math.abs(((back.azimuth - azimuth + 540) % 360) - 180);
    expect(delta).toBeLessThan(0.001);
  }
});

test('clamps the view to usable limits', async ({ page }) => {
  await boot(page);
  await call(page, 'setView', { zoom: 1000, panX: 1e6, panY: -1e6, rotation: -5 });
  const view = await state(page);
  expect(view.view.zoom).toBe(24);
  expect(Math.abs(view.view.panX)).toBeLessThanOrEqual(page.viewportSize()!.width * 1.2 + 1);
  expect(Math.abs(view.view.panY)).toBeLessThanOrEqual(page.viewportSize()!.height * 1.2 + 1);
  expect(view.view.rotation).toBeGreaterThanOrEqual(0);
  expect(view.view.rotation).toBeLessThan(Math.PI * 2);
});

test('keyboard shortcuts move and zoom the chart', async ({ page }) => {
  await boot(page);
  await fixSky(page);
  await page.locator('#sky').click({ position: { x: 20, y: 20 } });
  await page.keyboard.press('+');
  await expect.poll(async () => (await call<{ zoom: number }>(page, 'getView')).zoom).toBeGreaterThan(1);
  const before = await call<{ panX: number; panY: number }>(page, 'getView');
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowUp');
  const after = await call<{ panX: number; panY: number }>(page, 'getView');
  expect(after.panX).not.toBe(before.panX);
  expect(after.panY).not.toBe(before.panY);
  await page.keyboard.press(']');
  expect((await call<{ rotation: number }>(page, 'getView')).rotation).toBeGreaterThan(0);
});
