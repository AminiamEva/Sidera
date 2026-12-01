import { expect, test } from '@playwright/test';
import { boot, call, fixSky, state } from './support';

test('selects the Sun and shows computed details', async ({ page }) => {
  await boot(page);
  await fixSky(page);
  await call(page, 'select', 'body', 'sun');
  await expect(page.locator('#info')).toBeVisible();
  await expect(page.locator('#info-name')).toHaveText('Sun');
  await expect(page.locator('#info-sub')).toHaveText('Sun');
  await expect(page.locator('#info-rows')).toContainText('Altitude');
  await expect(page.locator('#info-rows')).toContainText('Right ascension');

  const selection = await call<{ kind: string; id: string }>(page, 'selection');
  expect(selection).toMatchObject({ kind: 'body', id: 'sun' });
  await expect.poll(async () => (await state(page)).selection?.kind).toBe('body');
});

test('selects a named star and reports its coordinates', async ({ page }) => {
  await boot(page);
  await fixSky(page);
  const index = await call<number | null>(page, 'findStar', 'Polaris');
  expect(index).not.toBeNull();
  await call(page, 'select', 'star', index as number);
  await expect(page.locator('#info')).toBeVisible();
  await expect(page.locator('#info-name')).toHaveText('Polaris');
  await expect(page.locator('#info-rows')).toContainText('Magnitude');
  const star = await call<{ altitude: number }>(page, 'star', index as number);
  expect(star.altitude).toBeGreaterThan(20);
});

test('clicking an object on the canvas selects it and Escape clears it', async ({ page }) => {
  await boot(page);
  await fixSky(page);
  const screen = await call<{ x: number; y: number }>(page, 'screenOf', 'body', 'sun');
  const box = await page.locator('#sky').boundingBox();
  expect(box).not.toBeNull();
  await page.mouse.click(box!.x + screen.x, box!.y + screen.y);

  await expect(page.locator('#info')).toBeVisible();
  await expect(page.locator('#info-name')).toHaveText('Sun');
  await page.keyboard.press('Escape');
  await expect(page.locator('#info')).toBeHidden();
  expect(await call(page, 'selection')).toBeNull();
});

test('picking prefers solar-system bodies over nearby stars', async ({ page }) => {
  await boot(page);
  await fixSky(page);
  const screen = await call<{ x: number; y: number }>(page, 'screenOf', 'body', 'venus');
  const picked = await call<{ kind: string; id?: string } | null>(
    page,
    'pickAt',
    screen.x,
    screen.y,
  );
  expect(picked).toMatchObject({ kind: 'body', id: 'venus' });
});

test('the Moon exposes a phase angle in the computed frame', async ({ page }) => {
  await boot(page);
  await fixSky(page);
  const moon = await call<{ phaseFraction: number; moonPhaseDeg?: number } | null>(
    page,
    'body',
    'moon',
  );
  expect(moon).not.toBeNull();
  expect(moon!.phaseFraction).toBeGreaterThanOrEqual(0);
  expect(moon!.phaseFraction).toBeLessThanOrEqual(1);
  const phase = await call<number | null>(page, 'moonPhase');
  expect(phase).not.toBeNull();
  expect(phase!).toBeGreaterThanOrEqual(0);
  expect(phase!).toBeLessThan(360);
});

test('selecting from the information panel can be dismissed', async ({ page }) => {
  await boot(page);
  await fixSky(page);
  await call(page, 'select', 'body', 'venus');
  await expect(page.locator('#info')).toBeVisible();
  await page.locator('#info [data-close]').click();
  await expect(page.locator('#info')).toBeHidden();
  expect(await call(page, 'selection')).toBeNull();
});

test('info card sits inside the viewport', async ({ page }) => {
  await boot(page);
  await fixSky(page);
  await call(page, 'select', 'body', 'mars');
  await expect(page.locator('#info')).toBeVisible();
  const box = await page.locator('#info').boundingBox();
  const viewport = page.viewportSize()!;
  expect(box).not.toBeNull();
  expect(box!.x).toBeGreaterThanOrEqual(0);
  expect(box!.y).toBeGreaterThanOrEqual(0);
  expect(box!.x + box!.width).toBeLessThanOrEqual(viewport.width + 1);
  expect(box!.y + box!.height).toBeLessThanOrEqual(viewport.height + 1);
});
