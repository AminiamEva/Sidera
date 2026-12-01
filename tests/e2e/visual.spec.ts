import { test } from '@playwright/test';
import { boot, call, fixSky, openPanel } from './support';

test('captures the reference chart in CI', async ({ page }) => {
  test.skip(!process.env.CI, 'screenshots are captured in CI');
  await boot(page);
  await fixSky(page);
  await page.waitForTimeout(400);
  await page.screenshot({ path: 'screenshots/chart.png' });

  await call(page, 'select', 'body', 'sun');
  await page.waitForTimeout(150);
  await page.screenshot({ path: 'screenshots/chart-selected.png' });

  await openPanel(page, 'display');
  await page.waitForTimeout(150);
  await page.screenshot({ path: 'screenshots/chart-display.png' });
});
