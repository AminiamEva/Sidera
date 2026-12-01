#!/usr/bin/env node
/**
 * Reproducible data preparation for Sidera.
 *
 * Downloads the pinned source catalogues, verifies their SHA-256 digests and
 * writes compact runtime files into public/data/. Nothing here runs at page
 * load; the site only fetches the generated files.
 *
 * Run in CI (see .github/workflows/verify.yml): `npm run data`.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outDir = path.join(root, 'public', 'data');
const cacheDir = path.join(root, '.cache', 'data');

const HYG = {
  name: 'HYG Database v4.1',
  url: 'https://raw.githubusercontent.com/astronexus/HYG-Database/c7f7f883fe678cc7680169a50ccd7dcc49b060ce/hyg/CURRENT/hygdata_v41.csv',
  sha256: 'd9f69fd86bbf90a4e4d52b4c5c53eacfa6dfc0bfdef85bfd94f095e0bebe4ebd',
  license: 'CC BY-SA 4.0',
  file: 'hygdata_v41.csv',
};

const D3C_COMMIT = '7e720a3de062059d4c5400a379146a601d9010e0';
const CONSTELLATION_LINES = {
  name: 'd3-celestial constellation lines',
  url: `https://raw.githubusercontent.com/ofrohn/d3-celestial/${D3C_COMMIT}/data/constellations.lines.json`,
  sha256: '294f66bef5d5cf50b1e17f16d2efa1d97a15131612c68dd935adef6e7373e13c',
  license: 'BSD-3-Clause',
  file: 'constellations.lines.json',
};

const CONSTELLATION_NAMES = {
  name: 'd3-celestial constellation names',
  url: `https://raw.githubusercontent.com/ofrohn/d3-celestial/${D3C_COMMIT}/data/constellations.json`,
  sha256: 'ab4ae692027cbc042c0d6791a84456a65eb7c55656107fd00c58ff6e55d4d8b2',
  license: 'BSD-3-Clause',
  file: 'constellations.json',
};

const OPENNGC = {
  name: 'OpenNGC NGC/IC catalogue',
  url: 'https://raw.githubusercontent.com/mattiaverga/OpenNGC/be3cd6c5498806a2fbb2f7e0452ef802dbb02be0/database_files/NGC.csv',
  sha256: '54abea0b57b0a103831bfc7a8e3a99a23acfbf4bb581fcf3d8af539cbb826c84',
  license: 'CC BY 4.0',
  file: 'NGC.csv',
};

/** Star catalogue extraction limit. The UI never asks for more than this. */
const LIMIT_MAG = 7.5;

const GREEK = {
  Alp: 'α', Bet: 'β', Gam: 'γ', Del: 'δ', Eps: 'ε', Zet: 'ζ', Eta: 'η', The: 'θ',
  Iot: 'ι', Kap: 'κ', Lam: 'λ', Mu: 'μ', Nu: 'ν', Xi: 'ξ', Omi: 'ο', Pi: 'π',
  Rho: 'ρ', Sig: 'σ', Tau: 'τ', Ups: 'υ', Phi: 'φ', Chi: 'χ', Psi: 'ψ', Ome: 'ω',
};

const SUPERSCRIPT = { 1: '¹', 2: '²', 3: '³', 4: '⁴', 5: '⁵' };

async function main() {
  fs.mkdirSync(outDir, { recursive: true });
  fs.mkdirSync(cacheDir, { recursive: true });

  const [hygText, lines, names, ngcText] = await Promise.all([
    fetchPinned(HYG),
    fetchPinned(CONSTELLATION_LINES),
    fetchPinned(CONSTELLATION_NAMES),
    fetchPinned(OPENNGC),
  ]);

  const starResult = prepareStars(hygText);
  const constellationResult = prepareConstellations(
    JSON.parse(lines),
    JSON.parse(names),
  );
  const messierResult = prepareMessier(ngcText);

  writeFile('stars.bin', starResult.binary);
  writeFile('stars.json', Buffer.from(JSON.stringify(starResult.meta)));
  writeFile(
    'constellations.json',
    Buffer.from(JSON.stringify(constellationResult.data)),
  );
  writeFile('messier.json', Buffer.from(JSON.stringify(messierResult)));

  const manifest = {
    format: 1,
    epoch: 'J2000',
    limitMag: LIMIT_MAG,
    generatedBy: 'scripts/fetch-data.mjs',
    sources: [HYG, CONSTELLATION_LINES, CONSTELLATION_NAMES, OPENNGC].map((s) => ({
      name: s.name,
      url: s.url,
      sha256: s.sha256,
      license: s.license,
    })),
    files: ['stars.bin', 'stars.json', 'constellations.json', 'messier.json'].map((file) => {
      const buf = fs.readFileSync(path.join(outDir, file));
      return {
        file,
        bytes: buf.length,
        sha256: sha256(buf),
      };
    }),
  };
  writeFile('manifest.json', Buffer.from(JSON.stringify(manifest, null, 2)));

  console.log(
    `prepared ${starResult.meta.count} stars (mag <= ${LIMIT_MAG}), ` +
      `${constellationResult.data.constellations.length} constellation figures, ` +
      `${constellationResult.data.labels.length} name anchors, ` +
      `${messierResult.length} Messier objects`,
  );
}

async function fetchPinned(source) {
  const cached = path.join(cacheDir, source.file);
  if (fs.existsSync(cached)) {
    const buf = fs.readFileSync(cached);
    if (sha256(buf) === source.sha256) {
      console.log(`cache hit  ${source.name}`);
      return buf.toString('utf8');
    }
    console.warn(`cache stale ${source.name}`);
    fs.rmSync(cached);
  }
  console.log(`download   ${source.url}`);
  const res = await fetch(source.url, { signal: AbortSignal.timeout(180_000) });
  if (!res.ok) throw new Error(`${source.name}: HTTP ${res.status}`);
  const buf = Buffer.from(await res.arrayBuffer());
  const digest = sha256(buf);
  if (digest !== source.sha256) {
    throw new Error(
      `${source.name}: checksum mismatch\n  expected ${source.sha256}\n  received ${digest}`,
    );
  }
  fs.writeFileSync(cached, buf);
  return buf.toString('utf8');
}

function prepareStars(csv) {
  const lines = csv.split('\n');
  const header = parseCsvLine(lines[0]);
  const col = Object.fromEntries(header.map((name, i) => [name, i]));
  for (const required of ['id', 'hip', 'proper', 'ra', 'dec', 'mag', 'ci', 'bf', 'bayer', 'flam', 'con', 'dist']) {
    if (!(required in col)) throw new Error(`HYG: missing column ${required}`);
  }

  const stars = [];
  const names = [];
  for (let i = 1; i < lines.length; i++) {
    const line = lines[i];
    if (!line) continue;
    const f = parseCsvLine(line);
    if (f.length < header.length) continue;
    if (f[col.id] === '0') continue; // the Sun is drawn by the ephemeris, not the catalogue

    const ra = Number(f[col.ra]);
    const dec = Number(f[col.dec]);
    const mag = Number(f[col.mag]);
    if (!Number.isFinite(ra) || !Number.isFinite(dec) || !Number.isFinite(mag)) continue;
    if (mag > LIMIT_MAG) continue;

    const ci = f[col.ci] === '' ? NaN : Number(f[col.ci]);
    const index = stars.length;
    stars.push([ra * 15, dec, mag, Number.isFinite(ci) ? ci : NaN]);

    const proper = f[col.proper];
    const bayer = GREEK[f[col.bayer]];
    const con = f[col.con];
    if (proper || bayer) {
      let designation;
      if (bayer) {
        const sup = /^[A-Z][a-z]{2}(\d)/.exec(f[col.bf])?.[1];
        designation = `${bayer}${sup ? SUPERSCRIPT[sup] ?? sup : ''}${con ? ` ${con}` : ''}`;
      }
      const hip = f[col.hip] ? Number(f[col.hip]) : undefined;
      names.push({
        i: index,
        ...(proper ? { n: proper } : {}),
        ...(designation ? { d: designation } : {}),
        ...(con ? { c: con } : {}),
        ...(hip ? { h: hip } : {}),
      });
    }
  }

  const binary = Buffer.alloc(8 + stars.length * 16);
  binary.write('SDR1', 0, 'ascii');
  binary.writeUInt32LE(stars.length, 4);
  stars.forEach((s, i) => {
    const off = 8 + i * 16;
    binary.writeFloatLE(s[0], off);
    binary.writeFloatLE(s[1], off + 4);
    binary.writeFloatLE(s[2], off + 8);
    binary.writeFloatLE(s[3], off + 12);
  });

  return {
    binary,
    meta: {
      format: 'SDR1',
      epoch: 'J2000',
      equinox: 'J2000',
      limitMag: LIMIT_MAG,
      count: stars.length,
      units: { ra: 'degrees', dec: 'degrees', mag: 'magnitude', ci: 'B-V' },
      layout: 'magic SDR1 (4 bytes), uint32 count, count x [float32 ra, dec, mag, ci]',
      names,
      source: {
        name: HYG.name,
        sha256: HYG.sha256,
        license: HYG.license,
      },
      modifications:
        'Filtered to magnitude <= 7.5; field subset; RA converted from hours to degrees; ' +
        'stored as little-endian float32. Missing B-V colour indices retained as NaN.',
    },
  };
}

function prepareConstellations(linesGeo, namesGeo) {
  const nameById = new Map();
  const labels = [];
  for (const feature of namesGeo.features) {
    const latin = feature.properties?.la ?? feature.properties?.name;
    if (latin) nameById.set(feature.id, latin);
    const [ra, dec] = feature.geometry?.coordinates ?? [];
    if (Number.isFinite(ra) && Number.isFinite(dec) && latin) {
      labels.push({
        id: feature.id,
        name: latin,
        ra: round(ra, 4),
        dec: round(dec, 4),
      });
    }
  }

  const constellations = [];
  for (const feature of linesGeo.features) {
    const segments = (feature.geometry?.coordinates ?? [])
      .map((segment) =>
        segment
          .filter((p) => Array.isArray(p) && Number.isFinite(p[0]) && Number.isFinite(p[1]))
          .map(([ra, dec]) => [round(ra, 4), round(dec, 4)]),
      )
      .filter((segment) => segment.length >= 2);
    if (!segments.length) continue;
    constellations.push({
      id: feature.id,
      name: nameById.get(feature.id) ?? feature.id,
      segments,
    });
  }

  const uniqueNames = new Set(constellations.map((c) => c.id));
  if (uniqueNames.size !== 88) {
    throw new Error(`expected 88 constellations, found ${uniqueNames.size}`);
  }

  return {
    data: {
      epoch: 'J2000',
      coordinates: 'RA and Dec in degrees, J2000',
      constellations,
      labels,
      source: {
        lines: {
          name: CONSTELLATION_LINES.name,
          sha256: CONSTELLATION_LINES.sha256,
          license: CONSTELLATION_LINES.license,
        },
        names: {
          name: CONSTELLATION_NAMES.name,
          sha256: CONSTELLATION_NAMES.sha256,
          license: CONSTELLATION_NAMES.license,
        },
      },
      modifications:
        'Converted GeoJSON to compact arrays; Latin names selected; line vertices rounded ' +
        'to 4 decimal places.',
    },
  };
}

function prepareMessier(csv) {
  const lines = csv.split('\n');
  const header = lines[0].split(';');
  const idx = Object.fromEntries(header.map((h, i) => [h, i]));
  const messier = [];
  for (let i = 1; i < lines.length; i++) {
    const line = lines[i];
    if (!line.trim()) continue;
    const f = line.split(';');
    if (f.length < header.length) continue;
    if (!f[idx.M]) continue;
    const ra = f[idx.RA];
    const dec = f[idx.Dec];
    const v = f[idx['V-Mag']];
    const maj = f[idx.MajAx];
    const type = f[idx.Type];
    const name = f[idx['Common names']];
    const mNum = parseInt(f[idx.M], 10);
    if (!ra || !dec) continue;
    const [rh, rm, rs] = ra.split(':');
    const raDeg = (parseFloat(rh) + parseFloat(rm) / 60 + parseFloat(rs || '0') / 3600) * 15;
    const decSign = dec.startsWith('-') ? -1 : 1;
    const [dd, dm, ds] = dec.replace(/[+-]/, '').split(':');
    const decDeg = decSign * (parseFloat(dd) + parseFloat(dm) / 60 + parseFloat(ds || '0') / 3600);
    const mag = v ? parseFloat(v) : 99;
    const size = maj ? parseFloat(maj) : 0;
    messier.push({
      m: mNum,
      ra: round(raDeg, 4),
      dec: round(decDeg, 4),
      mag: round(mag, 2),
      size: round(size, 2),
      type,
      name: name || '',
    });
  }
  messier.sort((a, b) => a.m - b.m);
  return messier;
}

function parseCsvLine(line) {
  const fields = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (quoted) {
      if (ch === '"') {
        if (line[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          quoted = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      quoted = true;
    } else if (ch === ',') {
      fields.push(field);
      field = '';
    } else if (ch !== '\r') {
      field += ch;
    }
  }
  fields.push(field);
  return fields;
}

function writeFile(name, buf) {
  fs.writeFileSync(path.join(outDir, name), buf);
  console.log(`wrote      public/data/${name} (${buf.length} bytes)`);
}

function sha256(buf) {
  return crypto.createHash('sha256').update(buf).digest('hex');
}

function round(value, digits) {
  const f = 10 ** digits;
  return Math.round(value * f) / f;
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
