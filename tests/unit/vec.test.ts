import { describe, expect, it } from 'vitest';
import {
  altAzToVec,
  angularDistance,
  applyRotation,
  dot,
  normalize,
  raDecToVec,
  slerp,
  vecToAltAz,
  vecToRaDec,
  wrap360,
} from '../../src/astro/vec';

describe('vector helpers', () => {
  it('wraps angles into [0, 360)', () => {
    expect(wrap360(-10)).toBe(350);
    expect(wrap360(360)).toBe(0);
    expect(wrap360(725)).toBe(5);
  });

  it('round-trips right ascension and declination', () => {
    for (const [ra, dec] of [
      [0, 0],
      [37.9545, 89.2641],
      [120.5, -45.25],
      [359.99, 12.5],
    ] as const) {
      const back = vecToRaDec(raDecToVec(ra, dec));
      expect(Math.abs(wrap360(back.ra - ra + 180) - 180)).toBeLessThan(1e-9);
      expect(back.dec).toBeCloseTo(dec, 9);
    }
  });

  it('uses north-up east-left conventions in the horizon frame', () => {
    const north = altAzToVec(0, 0);
    expect(north[0]).toBeCloseTo(1, 12);
    expect(north[1]).toBeCloseTo(0, 12);
    expect(north[2]).toBeCloseTo(0, 12);

    const east = altAzToVec(0, 90);
    expect(east[0]).toBeCloseTo(0, 12);
    expect(east[1]).toBeCloseTo(-1, 12);

    const zenith = altAzToVec(90, 123);
    expect(zenith[2]).toBeCloseTo(1, 12);

    expect(vecToAltAz([0, 0, 1]).alt).toBeCloseTo(90, 9);
    expect(vecToAltAz([0, -1, 0]).az).toBeCloseTo(90, 9);
    expect(vecToAltAz([-1, 0, 0]).az).toBeCloseTo(180, 9);
    expect(vecToAltAz([0, 1, 0]).az).toBeCloseTo(270, 9);
  });

  it('applies rotation matrices exactly like Astronomy Engine', () => {
    const rotation = [
      [0, 0, 1],
      [1, 0, 0],
      [0, 1, 0],
    ];
    expect(applyRotation(rotation, [1, 2, 3])).toEqual([2, 3, 1]);
    expect(applyRotation(
      [
        [1, 0, 0],
        [0, 1, 0],
        [0, 0, 1],
      ],
      [4, 5, 6],
    )).toEqual([4, 5, 6]);
  });

  it('interpolates along great circles', () => {
    const a = raDecToVec(0, 0);
    const b = raDecToVec(90, 0);
    const mid = slerp(a, b, 0.5);
    expect(vecToRaDec(mid).ra).toBeCloseTo(45, 6);
    expect(dot(mid, normalize(mid))).toBeCloseTo(1, 12);
    expect(angularDistance(a, b)).toBeCloseTo(90, 9);
  });
});
