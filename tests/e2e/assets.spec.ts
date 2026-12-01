import { createHash } from 'node:crypto';
import { expect, test } from '@playwright/test';
import { boot } from './support';

test('serves every generated asset from the same static site', async ({ page, request }) => {
  await boot(page);

  const manifestResponse = await request.get('/Sidera/data/manifest.json');
  expect(manifestResponse.status()).toBe(200);
  const manifest = (await manifestResponse.json()) as {
    format: number;
    epoch: string;
    limitMag: number;
    sources: Array<{ name: string; sha256: string; license: string }>;
    files: Array<{ file: string; bytes: number; sha256: string }>;
  };
  expect(manifest.format).toBe(1);
  expect(manifest.epoch).toBe('J2000');
  expect(manifest.limitMag).toBe(7.5);
  expect(manifest.sources.length).toBe(3);

  for (const file of manifest.files) {
    const response = await request.get(`/Sidera/data/${file.file}`);
    expect(response.status(), file.file).toBe(200);
    const body = await response.body();
    expect(body.length, file.file).toBe(file.bytes);
    expect(createHash('sha256').update(body).digest('hex'), file.file).toBe(
      file.sha256,
    );
  }

  const meta = (await (await request.get('/Sidera/data/stars.json')).json()) as {
    count: number;
    names: unknown[];
    limitMag: number;
  };
  expect(meta.limitMag).toBe(7.5);
  expect(meta.count).toBeGreaterThan(25_000);
  expect(meta.names.length).toBeGreaterThan(1_000);

  const cities = (await (await request.get('/Sidera/cities.json')).json()) as Array<{
    n: string;
    tz: string;
  }>;
  expect(cities.length).toBeGreaterThan(300);
  expect(cities.some((city) => city.n === 'Shanghai')).toBe(true);
  expect(cities.some((city) => city.tz === 'Asia/Shanghai')).toBe(true);

  const cname = await request.get('/Sidera/CNAME');
  expect(cname.status()).toBe(200);
  expect((await cname.text()).trim()).toBe('sidera.aminiam.com');
});

test('loads only local scripts, styles and data', async ({ page }) => {
  const local: string[] = [];
  page.on('request', (request) => local.push(request.url()));
  await boot(page);

  const resources = await page.evaluate(() => ({
    scripts: [...document.querySelectorAll('script[src]')].map(
      (script) => (script as HTMLScriptElement).src,
    ),
    styles: [...document.querySelectorAll('link[rel="stylesheet"]')].map(
      (link) => (link as HTMLLinkElement).href,
    ),
  }));

  expect(resources.scripts.length).toBeGreaterThan(0);
  expect(resources.styles.length).toBeGreaterThan(0);
  for (const url of [...resources.scripts, ...resources.styles, ...local]) {
    expect(new URL(url).origin).toBe('http://127.0.0.1:4173');
  }
});
