import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  GeolocationError,
  acceptAutoLocation,
  cityLabel,
  formatCoordinates,
  parseCoordinate,
  requestGeolocation,
  resolveInitialLocation,
  searchCities,
} from '../../src/location';
import type { City } from '../../src/types';

const CITIES: City[] = [
  { name: 'Shanghai', country: 'China', latitude: 31.22, longitude: 121.46, timeZone: 'Asia/Shanghai', population: 24_000_000 },
  { name: 'Beijing', country: 'China', latitude: 39.9, longitude: 116.4, timeZone: 'Asia/Shanghai', population: 21_000_000 },
  { name: 'Xi’an', country: 'China', latitude: 34.3, longitude: 108.9, timeZone: 'Asia/Shanghai', population: 8_000_000 },
  { name: 'New York', country: 'United States', latitude: 40.7, longitude: -74, timeZone: 'America/New_York', population: 18_000_000 },
  { name: 'Paris', country: 'France', latitude: 48.85, longitude: 2.35, timeZone: 'Europe/Paris', population: 11_000_000 },
];

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('initial location policy', () => {
  const saved = {
    latitude: 31.22,
    longitude: 121.46,
    elevation: 0,
    source: 'manual' as const,
  };

  it('never asks for geolocation when a location is saved', () => {
    expect(resolveInitialLocation(saved)).toEqual({
      location: saved,
      requestGeolocation: false,
    });
    expect(resolveInitialLocation(null)).toEqual({
      location: null,
      requestGeolocation: true,
    });
  });

  it('discards a stale automatic result after a manual change', () => {
    expect(acceptAutoLocation(3, 3)).toBe(true);
    expect(acceptAutoLocation(3, 4)).toBe(false);
  });
});

describe('coordinates', () => {
  it('parses and validates latitude and longitude', () => {
    expect(parseCoordinate('39.9042', 'latitude')).toBe(39.9042);
    expect(parseCoordinate('  -33,8688 ', 'latitude')).toBe(-33.8688);
    expect(parseCoordinate('116.4074', 'longitude')).toBe(116.4074);
    expect(parseCoordinate('91', 'latitude')).toBeNull();
    expect(parseCoordinate('-181', 'longitude')).toBeNull();
    expect(parseCoordinate('', 'latitude')).toBeNull();
    expect(parseCoordinate('abc', 'latitude')).toBeNull();
  });

  it('formats hemispheres', () => {
    expect(formatCoordinates(39.9, 116.4)).toBe('39.90° N, 116.40° E');
    expect(formatCoordinates(-33.9, -70.6)).toBe('33.90° S, 70.60° W');
  });
});

describe('geolocation', () => {
  it('maps a fix to coordinates and a safe elevation', async () => {
    vi.stubGlobal('navigator', {
      geolocation: {
        getCurrentPosition: (success: (position: unknown) => void) => {
          success({
            coords: { latitude: 51.5, longitude: -0.12, altitude: 35, altitudeAccuracy: 20 },
          });
        },
      },
    });
    await expect(requestGeolocation()).resolves.toEqual({
      latitude: 51.5,
      longitude: -0.12,
      elevation: 35,
    });
  });

  it('ignores an implausible altitude', async () => {
    vi.stubGlobal('navigator', {
      geolocation: {
        getCurrentPosition: (success: (position: unknown) => void) => {
          success({
            coords: { latitude: 1, longitude: 2, altitude: 200_000, altitudeAccuracy: 5 },
          });
        },
      },
    });
    await expect(requestGeolocation()).resolves.toMatchObject({ elevation: 0 });
  });

  it('reports denied, timeout and unavailable errors', async () => {
    for (const [errorCode, expected] of [
      [1, 'denied'],
      [2, 'unavailable'],
      [3, 'timeout'],
    ] as const) {
      vi.stubGlobal('navigator', {
        geolocation: {
          getCurrentPosition: (_success: unknown, error: (value: unknown) => void) => {
            error({ code: errorCode });
          },
        },
      });
      const caught = await requestGeolocation().catch((error: unknown) => error);
      expect(caught).toBeInstanceOf(GeolocationError);
      expect((caught as GeolocationError).code).toBe(expected);
    }
  });

  it('reports an unavailable API', async () => {
    vi.stubGlobal('navigator', {});
    await expect(requestGeolocation()).rejects.toMatchObject({ code: 'unavailable' });
  });
});

describe('city search', () => {
  it('prefers prefix matches and then population', () => {
    expect(searchCities(CITIES, 'bei')[0].name).toBe('Beijing');
    expect(searchCities(CITIES, 'shang')[0].name).toBe('Shanghai');
    expect(searchCities(CITIES, 'china').map((city) => city.name)).toEqual([
      'Shanghai',
      'Beijing',
      'Xi’an',
    ]);
  });

  it('folds accents and punctuation', () => {
    expect(searchCities(CITIES, 'xian')[0]?.name).toBe('Xi’an');
  });

  it('returns nothing for an empty query and labels cities', () => {
    expect(searchCities(CITIES, '   ')).toEqual([]);
    expect(cityLabel(CITIES[0])).toBe('Shanghai, China');
  });
});
