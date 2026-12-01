import { describe, expect, it } from 'vitest';
import { buildStarCatalogue, parseStarBinary } from '../../src/astro/data';

function makeBinary(stars: Array<[number, number, number, number]>): ArrayBuffer {
  const buffer = new ArrayBuffer(8 + stars.length * 16);
  const view = new DataView(buffer);
  [0x53, 0x44, 0x52, 0x31].forEach((byte, index) => view.setUint8(index, byte));
  view.setUint32(4, stars.length, true);
  stars.forEach(([ra, dec, mag, ci], index) => {
    const offset = 8 + index * 16;
    view.setFloat32(offset, ra, true);
    view.setFloat32(offset + 4, dec, true);
    view.setFloat32(offset + 8, mag, true);
    view.setFloat32(offset + 12, ci, true);
  });
  return buffer;
}

describe('star catalogue binary', () => {
  it('parses the documented SDR1 layout', () => {
    const parsed = parseStarBinary(
      makeBinary([
        [37.9545, 89.2641, 1.98, 0.6],
        [101.2872, -16.7161, -1.46, 0.0],
      ]),
    );
    expect(parsed.count).toBe(2);
    expect(parsed.ra[0]).toBeCloseTo(37.9545, 4);
    expect(parsed.dec[1]).toBeCloseTo(-16.7161, 4);
    expect(parsed.mag[1]).toBeCloseTo(-1.46, 4);
    expect(parsed.ci[0]).toBeCloseTo(0.6, 5);
  });

  it('rejects bad magic, truncation and size mismatches', () => {
    const bad = makeBinary([[1, 2, 3, 4]]);
    new DataView(bad).setUint8(0, 0x58);
    expect(() => parseStarBinary(bad)).toThrow(/bad magic/i);
    expect(() => parseStarBinary(new ArrayBuffer(4))).toThrow(/truncated/i);

    const wrongSize = makeBinary([[1, 2, 3, 4]]);
    expect(() => parseStarBinary(wrongSize.slice(0, 20))).toThrow(/expected/i);
  });

  it('builds unit vectors and a name index', () => {
    const catalogue = buildStarCatalogue(makeBinary([[37.9545, 89.2641, 1.98, 0.6]]), {
      names: [{ i: 0, n: 'Polaris', d: 'α UMi', c: 'UMi', h: 11767 }],
    });
    expect(catalogue.count).toBe(1);
    expect(Math.hypot(catalogue.x[0], catalogue.y[0], catalogue.z[0])).toBeCloseTo(1, 5);
    expect(catalogue.names.get(0)).toEqual({
      name: 'Polaris',
      designation: 'α UMi',
      constellation: 'UMi',
      hip: 11767,
    });
  });
});
