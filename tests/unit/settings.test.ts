import { describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_SETTINGS,
  LOCATION_KEY,
  PREFS_KEY,
  detectLang,
  loadLocation,
  loadPrefs,
  normaliseSettings,
  saveLocation,
  savePrefs,
  validateLocation,
} from '../../src/settings';
import type { StorageLike } from '../../src/settings';

function memoryStorage(initial: Record<string, string> = {}): StorageLike & {
  map: Map<string, string>;
} {
  const map = new Map(Object.entries(initial));
  return {
    map,
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value);
    },
    removeItem: (key) => {
      map.delete(key);
    },
  };
}

describe('preferences', () => {
  it('normalises settings instead of trusting stored JSON', () => {
    const result = normaliseSettings(
      { limitMag: 99, constellationLines: 'yes', starNames: false, ecliptic: 1 },
      DEFAULT_SETTINGS,
    );
    expect(result.limitMag).toBe(7.5);
    expect(result.constellationLines).toBe(DEFAULT_SETTINGS.constellationLines);
    expect(result.starNames).toBe(false);
    expect(result.ecliptic).toBe(DEFAULT_SETTINGS.ecliptic);
  });

  it('round-trips preferences and clamps the magnitude limit', () => {
    const storage = memoryStorage();
    savePrefs(storage, {
      settings: { ...DEFAULT_SETTINGS, limitMag: 2, constellationNames: false },
      timeZone: 'Asia/Shanghai',
      lang: 'zh',
    });
    const loaded = loadPrefs(storage);
    expect(loaded.timeZone).toBe('Asia/Shanghai');
    expect(loaded.lang).toBe('zh');
    expect(loaded.settings.limitMag).toBe(4);
    expect(loaded.settings.constellationNames).toBe(false);
  });

  it('falls back on corrupt or hostile stored values', () => {
    const corrupt = memoryStorage({ [PREFS_KEY]: '{not json' });
    expect(loadPrefs(corrupt).lang === 'en' || loadPrefs(corrupt).lang === 'zh').toBe(true);

    const hostile = memoryStorage({
      [PREFS_KEY]: JSON.stringify({ timeZone: 'Mars/Olympus', lang: 'fr', settings: [] }),
    });
    const loaded = loadPrefs(hostile);
    expect(loaded.lang === 'en' || loaded.lang === 'zh').toBe(true);
    expect(loaded.settings).toEqual(DEFAULT_SETTINGS);
  });

  it('detects Chinese locales', () => {
    expect(detectLang()).toBe('en');
    vi.stubGlobal('navigator', { languages: ['zh-CN', 'en'], language: 'zh-CN' });
    expect(detectLang()).toBe('zh');
    vi.unstubAllGlobals();
  });

  it('returns fallbacks when storage is unavailable', () => {
    expect(loadPrefs(null).lang === 'en' || loadPrefs(null).lang === 'zh').toBe(true);
    expect(loadLocation(null)).toBeNull();
  });
});

describe('saved locations', () => {
  it('validates coordinates, source and elevation', () => {
    expect(validateLocation(null)).toBeNull();
    expect(validateLocation({ latitude: 200, longitude: 0, source: 'manual' })).toBeNull();
    expect(validateLocation({ latitude: 0, longitude: 0 })).toBeNull();
    const location = validateLocation({
      latitude: 39.9,
      longitude: 116.4,
      elevation: 99_000,
      source: 'auto',
      label: 'Beijing',
    });
    expect(location).toEqual({
      latitude: 39.9,
      longitude: 116.4,
      elevation: 9000,
      source: 'auto',
      label: 'Beijing',
    });
  });

  it('round-trips and clears a saved location', () => {
    const storage = memoryStorage();
    saveLocation(storage, {
      latitude: -33.9,
      longitude: 151.2,
      elevation: 10,
      source: 'manual',
    });
    expect(loadLocation(storage)).toEqual({
      latitude: -33.9,
      longitude: 151.2,
      elevation: 10,
      source: 'manual',
    });
    saveLocation(storage, null);
    expect(loadLocation(storage)).toBeNull();
    expect(storage.map.has(LOCATION_KEY)).toBe(false);
  });

  it('ignores invalid stored JSON', () => {
    const storage = memoryStorage({ [LOCATION_KEY]: '{"latitude":"x"}' });
    expect(loadLocation(storage)).toBeNull();
  });
});
