import type { City } from '../types';
import { DEG } from './vec';

export interface StarName {
  name?: string;
  designation?: string;
  constellation?: string;
  hip?: number;
}

export interface StarCatalogue {
  count: number;
  ra: Float32Array;
  dec: Float32Array;
  mag: Float32Array;
  ci: Float32Array;
  x: Float32Array;
  y: Float32Array;
  z: Float32Array;
  names: Map<number, StarName>;
}

interface StarMetaName {
  i: number;
  n?: string;
  d?: string;
  c?: string;
  h?: number;
}

interface StarMeta {
  format: string;
  count: number;
  epoch: string;
  limitMag: number;
  names: StarMetaName[];
}

export interface ConstellationFigure {
  id: string;
  name: string;
  segments: Array<Array<[number, number]>>;
}

export interface ConstellationLabel {
  id: string;
  name: string;
  ra: number;
  dec: number;
}

export interface ConstellationData {
  constellations: ConstellationFigure[];
  labels: ConstellationLabel[];
}

export function parseStarBinary(buffer: ArrayBuffer): {
  count: number;
  ra: Float32Array;
  dec: Float32Array;
  mag: Float32Array;
  ci: Float32Array;
} {
  const view = new DataView(buffer);
  if (buffer.byteLength < 8) throw new Error('star catalogue: truncated header');
  const magic = String.fromCharCode(
    view.getUint8(0),
    view.getUint8(1),
    view.getUint8(2),
    view.getUint8(3),
  );
  if (magic !== 'SDR1') throw new Error(`star catalogue: bad magic ${magic}`);
  const count = view.getUint32(4, true);
  if (buffer.byteLength !== 8 + count * 16) {
    throw new Error(
      `star catalogue: expected ${8 + count * 16} bytes, received ${buffer.byteLength}`,
    );
  }
  const ra = new Float32Array(count);
  const dec = new Float32Array(count);
  const mag = new Float32Array(count);
  const ci = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    const off = 8 + i * 16;
    ra[i] = view.getFloat32(off, true);
    dec[i] = view.getFloat32(off + 4, true);
    mag[i] = view.getFloat32(off + 8, true);
    ci[i] = view.getFloat32(off + 12, true);
  }
  return { count, ra, dec, mag, ci };
}

export function buildStarCatalogue(
  binary: ArrayBuffer,
  meta: { names?: StarMetaName[] },
): StarCatalogue {
  const parsed = parseStarBinary(binary);
  const { count } = parsed;
  const x = new Float32Array(count);
  const y = new Float32Array(count);
  const z = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    const ra = parsed.ra[i] * DEG;
    const dec = parsed.dec[i] * DEG;
    const cosDec = Math.cos(dec);
    x[i] = cosDec * Math.cos(ra);
    y[i] = cosDec * Math.sin(ra);
    z[i] = Math.sin(dec);
  }
  const names = new Map<number, StarName>();
  for (const entry of meta.names ?? []) {
    names.set(entry.i, {
      ...(entry.n ? { name: entry.n } : {}),
      ...(entry.d ? { designation: entry.d } : {}),
      ...(entry.c ? { constellation: entry.c } : {}),
      ...(entry.h ? { hip: entry.h } : {}),
    });
  }
  return { ...parsed, x, y, z, names };
}

async function fetchOk(url: URL): Promise<Response> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url.pathname}: HTTP ${res.status}`);
  return res;
}

export async function loadStars(baseUrl: string | URL): Promise<StarCatalogue> {
  const [binary, meta] = await Promise.all([
    fetchOk(new URL('data/stars.bin', baseUrl)).then((r) => r.arrayBuffer()),
    fetchOk(new URL('data/stars.json', baseUrl)).then((r) => r.json() as Promise<StarMeta>),
  ]);
  const catalogue = buildStarCatalogue(binary, meta);
  if (meta.count !== catalogue.count) {
    throw new Error(
      `star catalogue: metadata count ${meta.count} does not match binary count ${catalogue.count}`,
    );
  }
  return catalogue;
}

export async function loadConstellations(
  baseUrl: string | URL,
): Promise<ConstellationData> {
  const data = (await fetchOk(new URL('data/constellations.json', baseUrl)).then((r) =>
    r.json(),
  )) as ConstellationData;
  if (!Array.isArray(data.constellations) || !Array.isArray(data.labels)) {
    throw new Error('constellation data: unexpected shape');
  }
  return data;
}

/** A single deep-sky object from the Messier catalogue. */
export interface MessierObject {
  m: number;
  ra: number;
  dec: number;
  mag: number;
  size: number;
  type: string;
  name: string;
}

export async function loadMessier(baseUrl: string | URL): Promise<MessierObject[]> {
  const data = (await fetchOk(new URL('data/messier.json', baseUrl)).then((r) =>
    r.json(),
  )) as MessierObject[];
  if (!Array.isArray(data)) throw new Error('messier data: expected an array');
  return data;
}

export async function loadCities(baseUrl: string | URL): Promise<City[]> {
  const raw = (await fetchOk(new URL('cities.json', baseUrl)).then((r) => r.json())) as Array<{
    n: string;
    c: string;
    lat: number;
    lon: number;
    tz: string;
    p: number;
  }>;
  return raw
    .filter(
      (c) =>
        typeof c.n === 'string' &&
        Number.isFinite(c.lat) &&
        Number.isFinite(c.lon) &&
        typeof c.tz === 'string',
    )
    .map((c) => ({
      name: c.n,
      country: c.c,
      latitude: c.lat,
      longitude: c.lon,
      timeZone: c.tz,
      population: c.p ?? 0,
    }));
}
