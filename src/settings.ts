import type { DisplaySettings, Lang, Prefs, SavedLocation } from './types';
import { clamp } from './astro/vec';
import { detectTimeZone, isValidTimeZone } from './astro/time';

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export const PREFS_KEY = 'sidera.prefs.v1';
export const LOCATION_KEY = 'sidera.location.v1';

export const DEFAULT_SETTINGS: DisplaySettings = {
  constellationLines: false,
  constellationNames: false,
  starNames: false,
  solarSystem: false,
  deepSky: false,
  ecliptic: false,
  celestialEquator: false,
  horizontalGrid: false,
  equatorialGrid: false,
  limitMag: 6.5,
};

export function detectLang(): Lang {
  if (typeof navigator === 'undefined') return 'en';
  const languages = navigator.languages?.length ? navigator.languages : [navigator.language];
  for (const value of languages) {
    if (typeof value === 'string' && value.toLowerCase().startsWith('zh')) return 'zh';
  }
  return 'en';
}

export function browserStorage(): StorageLike | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    const probe = '__sidera_probe__';
    localStorage.setItem(probe, '1');
    localStorage.removeItem(probe);
    return localStorage;
  } catch {
    return null;
  }
}

const BOOLEAN_SETTINGS = [
  'constellationLines',
  'constellationNames',
  'starNames',
  'solarSystem',
  'deepSky',
  'ecliptic',
  'celestialEquator',
  'horizontalGrid',
  'equatorialGrid',
] as const;

export function normaliseSettings(input: unknown, base: DisplaySettings): DisplaySettings {
  const raw = (input ?? {}) as Record<string, unknown>;
  const result: DisplaySettings = { ...base };
  for (const key of BOOLEAN_SETTINGS) {
    if (typeof raw[key] === 'boolean') {
      result[key] = raw[key];
    }
  }
  const limit = raw.limitMag;
  if (typeof limit === 'number' && Number.isFinite(limit)) {
    result.limitMag = Math.round(clamp(limit, 4, 7.5) * 10) / 10;
  }
  return result;
}

export function loadPrefs(storage: StorageLike | null): Prefs {
  const fallback: Prefs = {
    settings: { ...DEFAULT_SETTINGS },
    timeZone: detectTimeZone(),
    lang: detectLang(),
  };
  if (!storage) return fallback;
  try {
    const text = storage.getItem(PREFS_KEY);
    if (!text) return fallback;
    const raw = JSON.parse(text) as {
      settings?: unknown;
      timeZone?: unknown;
      lang?: unknown;
    };
    const lang = raw.lang === 'zh' || raw.lang === 'en' ? raw.lang : fallback.lang;
    const timeZone =
      typeof raw.timeZone === 'string' && isValidTimeZone(raw.timeZone)
        ? raw.timeZone
        : fallback.timeZone;
    return {
      settings: normaliseSettings(raw.settings, DEFAULT_SETTINGS),
      timeZone,
      lang,
    };
  } catch {
    return fallback;
  }
}

export function savePrefs(storage: StorageLike | null, prefs: Prefs): void {
  if (!storage) return;
  try {
    storage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    /* storage can be unavailable in private browsing modes */
  }
}

export function validateLocation(input: unknown): SavedLocation | null {
  if (!input || typeof input !== 'object') return null;
  const raw = input as Record<string, unknown>;
  const latitude = raw.latitude;
  const longitude = raw.longitude;
  if (
    typeof latitude !== 'number' ||
    typeof longitude !== 'number' ||
    !Number.isFinite(latitude) ||
    !Number.isFinite(longitude)
  ) {
    return null;
  }
  if (latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) return null;
  const source = raw.source === 'manual' || raw.source === 'auto' ? raw.source : null;
  if (!source) return null;
  const elevation =
    typeof raw.elevation === 'number' && Number.isFinite(raw.elevation)
      ? clamp(raw.elevation, -500, 9000)
      : 0;
  const label =
    typeof raw.label === 'string' && raw.label.length <= 160 ? raw.label : undefined;
  return {
    latitude,
    longitude,
    elevation,
    source,
    ...(label ? { label } : {}),
  };
}

export function loadLocation(storage: StorageLike | null): SavedLocation | null {
  if (!storage) return null;
  try {
    const text = storage.getItem(LOCATION_KEY);
    if (!text) return null;
    return validateLocation(JSON.parse(text));
  } catch {
    return null;
  }
}

export function saveLocation(storage: StorageLike | null, location: SavedLocation | null): void {
  if (!storage) return;
  try {
    if (location) storage.setItem(LOCATION_KEY, JSON.stringify(location));
    else storage.removeItem(LOCATION_KEY);
  } catch {
    /* ignore quota / privacy errors */
  }
}
