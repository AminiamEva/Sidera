#!/usr/bin/env node
/**
 * Rebuilds the optional offline city list from the GeoNames dumps.
 *
 * GeoNames publishes rolling dumps rather than versioned files, so this script
 * is not part of CI. The committed public/cities.json was generated from the
 * archives identified in THIRD_PARTY_NOTICES.md. To regenerate:
 *
 *   mkdir -p .cache/data
 *   curl -L -o .cache/data/cities15000.zip https://download.geonames.org/export/dump/cities15000.zip
 *   curl -L -o .cache/data/countryInfo.txt https://download.geonames.org/export/dump/countryInfo.txt
 *   node scripts/build-cities.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dataDir = path.join(root, '.cache', 'data');
const zipPath = path.join(dataDir, 'cities15000.zip');
const infoPath = path.join(dataDir, 'countryInfo.txt');
const outPath = path.join(root, 'public', 'cities.json');

function readZipEntry(buf, nameSuffix) {
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 66000); i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new Error('zip: end of central directory not found');
  const count = buf.readUInt16LE(eocd + 10);
  let ptr = buf.readUInt32LE(eocd + 16);
  for (let n = 0; n < count; n++) {
    if (buf.readUInt32LE(ptr) !== 0x02014b50) throw new Error('zip: bad central directory');
    const method = buf.readUInt16LE(ptr + 10);
    const compSize = buf.readUInt32LE(ptr + 20);
    const nameLen = buf.readUInt16LE(ptr + 28);
    const extraLen = buf.readUInt16LE(ptr + 30);
    const commentLen = buf.readUInt16LE(ptr + 32);
    const localOffset = buf.readUInt32LE(ptr + 42);
    const name = buf.toString('utf8', ptr + 46, ptr + 46 + nameLen);
    ptr += 46 + nameLen + extraLen + commentLen;
    if (!name.endsWith(nameSuffix)) continue;
    if (buf.readUInt32LE(localOffset) !== 0x04034b50) throw new Error('zip: bad local header');
    const lNameLen = buf.readUInt16LE(localOffset + 26);
    const lExtraLen = buf.readUInt16LE(localOffset + 28);
    const start = localOffset + 30 + lNameLen + lExtraLen;
    const data = buf.subarray(start, start + compSize);
    if (method === 0) return data.toString('utf8');
    if (method === 8) return zlib.inflateRawSync(data).toString('utf8');
    throw new Error(`zip: unsupported method ${method}`);
  }
  throw new Error(`zip: entry ${nameSuffix} not found`);
}

const zip = fs.readFileSync(zipPath);
const text = readZipEntry(zip, 'cities15000.txt');
const columns = [
  'geonameid', 'name', 'asciiname', 'alternatenames', 'latitude', 'longitude',
  'featureClass', 'featureCode', 'countryCode', 'cc2', 'admin1', 'admin2', 'admin3',
  'admin4', 'population', 'elevation', 'dem', 'timezone', 'modification',
];

const countries = new Map();
for (const line of fs.readFileSync(infoPath, 'utf8').split('\n')) {
  if (!line || line.startsWith('#')) continue;
  const fields = line.split('\t');
  if (fields.length > 4 && fields[0]) countries.set(fields[0], fields[4]);
}

const rows = [];
for (const line of text.split('\n')) {
  if (!line.trim()) continue;
  const fields = line.split('\t');
  if (fields.length < columns.length) continue;
  const city = Object.fromEntries(columns.map((name, i) => [name, fields[i]]));
  if (city.featureClass !== 'P') continue;
  const population = Number(city.population) || 0;
  const capital = city.featureCode === 'PPLC';
  if (!(population >= 2_000_000 || (capital && population >= 100_000))) continue;
  if (!city.timezone) continue;
  const latitude = Number(city.latitude);
  const longitude = Number(city.longitude);
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) continue;
  rows.push({
    name: city.name,
    ascii: city.asciiname,
    countryCode: city.countryCode,
    latitude,
    longitude,
    timeZone: city.timezone,
    population,
  });
}

rows.sort((a, b) => b.population - a.population);
const seen = new Set();
const out = [];
for (const row of rows) {
  const key = `${row.name}|${row.countryCode}`;
  if (seen.has(key)) continue;
  seen.add(key);
  const entry = {
    n: row.name,
    c: countries.get(row.countryCode) ?? row.countryCode,
    lat: Math.round(row.latitude * 1000) / 1000,
    lon: Math.round(row.longitude * 1000) / 1000,
    tz: row.timeZone,
    p: row.population,
  };
  if (row.ascii && row.ascii !== row.name) entry.a = row.ascii;
  out.push(entry);
}

fs.writeFileSync(outPath, JSON.stringify(out));
console.log(`cities: ${out.length} places, ${new Set(out.map((c) => c.tz)).size} time zones`);
