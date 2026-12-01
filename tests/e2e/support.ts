import { expect, type Page } from '@playwright/test';

export interface DebugState {
  loaded: boolean;
  failed: boolean;
  lang: 'en' | 'zh';
  timeMs: number;
  live: boolean;
  rate: number;
  timeZone: string;
  location: {
    latitude: number;
    longitude: number;
    elevation: number;
    source: 'manual' | 'auto';
    label?: string;
  } | null;
  locationHint: boolean;
  autoPending: boolean;
  view: { zoom: number; panX: number; panY: number; rotation: number };
  selection: { kind: 'star'; index: number } | { kind: 'body'; id: string } | null;
  settings: Record<string, boolean | number>;
  starCount: number;
  visibleStars: number;
  bodyCount: number;
}

interface DebugApi {
  [key: string]: (...args: unknown[]) => unknown;
}

/** Calls a method on the page's debug API and waits for its result. */
export function call<T = unknown>(page: Page, method: string, ...args: unknown[]): Promise<T> {
  return page.evaluate(
    ([name, params]) => {
      const api = (window as unknown as { __sidera: DebugApi }).__sidera;
      return api[name](...(params as unknown[]));
    },
    [method, args] as [string, unknown[]],
  ) as Promise<T>;
}

export async function state(page: Page): Promise<DebugState> {
  return call<DebugState>(page, 'state');
}

export async function boot(page: Page): Promise<void> {
  await page.goto('/Sidera/');
  await page.waitForFunction(() => Boolean((window as unknown as { __sidera?: unknown }).__sidera));
  await page.evaluate(
    () =>
      (window as unknown as { __sidera: { ready: Promise<void> } }).__sidera.ready,
  );
  await page.waitForFunction(
    () => (window as unknown as { __sidera: { isReady(): boolean } }).__sidera.isReady(),
    null,
    { timeout: 30_000 },
  );
  await expect(page.locator('#sky')).toBeVisible();
}

/** Pins the chart to a deterministic instant and place. */
export async function fixSky(page: Page): Promise<void> {
  await call(page, 'setLocation', 39.9042, 116.4074, 50, {
    source: 'manual',
    persist: false,
  });
  await call(page, 'setTime', '2024-01-01T00:00:00Z');
  await call(page, 'setRate', 0);
  await page.waitForTimeout(120);
}

export async function openPanel(page: Page, name: 'location' | 'time' | 'display'): Promise<void> {
  await page.locator(`#btn-${name}`).click();
  await expect(page.locator(`#panel-${name}`)).toBeVisible();
}

export function bodyScreen(
  page: Page,
  id: string,
): Promise<{ x: number; y: number } | null> {
  return call<{ x: number; y: number } | null>(page, 'screenOf', 'body', id);
}
