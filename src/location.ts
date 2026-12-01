import type { City, SavedLocation } from './types';

export type GeoErrorCode = 'denied' | 'unavailable' | 'timeout' | 'generic';

export interface GeoPosition {
  latitude: number;
  longitude: number;
  elevation: number;
}

export class GeolocationError extends Error {
  readonly code: GeoErrorCode;

  constructor(code: GeoErrorCode) {
    super(code);
    this.name = 'GeolocationError';
    this.code = code;
  }
}

export function requestGeolocation(): Promise<GeoPosition> {
  return new Promise((resolve, reject) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      reject(new GeolocationError('unavailable'));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const latitude = position.coords.latitude;
        const longitude = position.coords.longitude;
        if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
          reject(new GeolocationError('unavailable'));
          return;
        }
        const altitude = position.coords.altitude;
        const accuracy = position.coords.altitudeAccuracy;
        const altitudeUsable =
          typeof altitude === 'number' &&
          Number.isFinite(altitude) &&
          Math.abs(altitude) <= 9000 &&
          (accuracy == null || !Number.isFinite(accuracy) || accuracy <= 1000);
        resolve({
          latitude,
          longitude,
          elevation: altitudeUsable ? Math.round(altitude as number) : 0,
        });
      },
      (error) => {
        const code =
          error && error.code === 1
            ? 'denied'
            : error && error.code === 2
              ? 'unavailable'
              : error && error.code === 3
                ? 'timeout'
                : 'generic';
        reject(new GeolocationError(code));
      },
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 },
    );
  });
}

export interface InitialLocationPlan {
  location: SavedLocation | null;
  requestGeolocation: boolean;
}

/**
 * A saved location is always authoritative on load. Automatic positioning is
 * only attempted when nothing has been stored yet.
 */
export function resolveInitialLocation(saved: SavedLocation | null): InitialLocationPlan {
  if (saved) return { location: saved, requestGeolocation: false };
  return { location: null, requestGeolocation: true };
}

/**
 * Guards asynchronous geolocation results: if the user switched to a manual
 * location while the request was in flight, the result is discarded.
 */
export function acceptAutoLocation(startRevision: number, currentRevision: number): boolean {
  return startRevision === currentRevision;
}

export function parseCoordinate(raw: string, kind: 'latitude' | 'longitude'): number | null {
  const text = raw.trim();
  if (!text) return null;
  const normalised =
    text.includes('.') || !text.includes(',') ? text : text.replace(/,/g, '.');
  const value = Number(normalised);
  if (!Number.isFinite(value)) return null;
  const limit = kind === 'latitude' ? 90 : 180;
  if (value < -limit || value > limit) return null;
  return value;
}

export function formatCoordinates(latitude: number, longitude: number): string {
  const lat = `${Math.abs(latitude).toFixed(2)}° ${latitude >= 0 ? 'N' : 'S'}`;
  const lon = `${Math.abs(longitude).toFixed(2)}° ${longitude >= 0 ? 'E' : 'W'}`;
  return `${lat}, ${lon}`;
}

export function cityLabel(city: City): string {
  return `${city.name}, ${city.country}`;
}

function fold(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '');
}

export function searchCities(cities: readonly City[], query: string, limit = 6): City[] {
  const needle = fold(query.trim());
  if (!needle) return [];
  const scored: Array<{ city: City; score: number }> = [];
  for (const city of cities) {
    const name = fold(city.name);
    const country = fold(city.country);
    let score: number;
    if (name.startsWith(needle)) score = 0;
    else if (name.includes(needle)) score = 1;
    else if (country.startsWith(needle)) score = 2;
    else continue;
    scored.push({ city, score });
  }
  scored.sort(
    (a, b) => a.score - b.score || b.city.population - a.city.population,
  );
  return scored.slice(0, limit).map((entry) => entry.city);
}
