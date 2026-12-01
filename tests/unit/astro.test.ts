import { describe, expect, it } from 'vitest';
import { buildFrame } from '../../src/astro/frame';
import { applyRotation, raDecToVec, vecToAltAz, wrap360 } from '../../src/astro/vec';

const BEIJING = { latitude: 39.9, longitude: 116.4, elevation: 50 };
const REFERENCE_MS = Date.UTC(2024, 0, 1, 0, 0, 0);

// Topocentric apparent RA/Dec (degrees, equator of date) from JPL Horizons for
// 39.9 N, 116.4 E, 50 m, 2024-01-01 00:00 UTC. Used as an independent check of
// the coordinate pipeline, not as a runtime input.
const REFERENCE: Record<string, { ra: number; dec: number }> = {
  mercury: { ra: 261.78864, dec: -20.1561 },
  venus: { ra: 240.95131, dec: -18.77098 },
  mars: { ra: 267.05512, dec: -23.96215 },
  jupiter: { ra: 33.68544, dec: 12.26355 },
  saturn: { ra: 335.7784, dec: -11.8392 },
  uranus: { ra: 47.01961, dec: 17.27927 },
  neptune: { ra: 355.97194, dec: -3.09227 },
  moon: { ra: 158.51529, dec: 12.14211 },
  sun: { ra: 280.92285, dec: -23.06023 },
};

function angleDelta(a: number, b: number): number {
  return Math.abs(wrap360(a - b + 180) - 180);
}

describe('sky frame', () => {
  const frame = buildFrame(REFERENCE_MS, BEIJING.latitude, BEIJING.longitude, BEIJING.elevation);

  it('computes all nine bodies', () => {
    expect(frame.bodies).toHaveLength(9);
    expect(frame.bodies.map((body) => body.id)).toEqual([
      'sun',
      'moon',
      'mercury',
      'venus',
      'mars',
      'jupiter',
      'saturn',
      'uranus',
      'neptune',
    ]);
  });

  it('matches JPL Horizons topocentric apparent positions', () => {
    for (const body of frame.bodies) {
      const ref = REFERENCE[body.id];
      expect(ref).toBeDefined();
      const tolerance = body.id === 'moon' ? 0.25 : 0.08;
      expect(angleDelta(body.raOfDate, ref.ra)).toBeLessThan(tolerance);
      expect(Math.abs(body.decOfDate - ref.dec)).toBeLessThan(tolerance);
    }
  });

  it('reports physically sensible phases and distances', () => {
    for (const body of frame.bodies) {
      expect(body.altitude).toBeGreaterThanOrEqual(-90);
      expect(body.altitude).toBeLessThanOrEqual(90);
      expect(body.azimuth).toBeGreaterThanOrEqual(0);
      expect(body.azimuth).toBeLessThan(360);
      expect(body.distanceAu).toBeGreaterThan(0);
      expect(body.phaseFraction).toBeGreaterThanOrEqual(0);
      expect(body.phaseFraction).toBeLessThanOrEqual(1);
      expect(Number.isFinite(body.magnitude)).toBe(true);
    }
    const sun = frame.bodies.find((body) => body.id === 'sun');
    expect(sun?.distanceAu).toBeCloseTo(0.9833, 2);
  });

  it('gives Polaris an altitude close to the observer latitude', () => {
    const vector = raDecToVec(37.9545, 89.2641);
    const horizontal = applyRotation(frame.eqjToHor, vector);
    const { alt } = vecToAltAz(horizontal);
    expect(Math.abs(alt - BEIJING.latitude)).toBeLessThan(1);
  });

  it('handles the poles and both hemispheres', () => {
    const north = buildFrame(REFERENCE_MS, 90, 0, 0);
    const south = buildFrame(REFERENCE_MS, -90, 0, 0);
    const vector = raDecToVec(0, 45);

    const northAlt = vecToAltAz(applyRotation(north.eqjToHor, vector)).alt;
    const southAlt = vecToAltAz(applyRotation(south.eqjToHor, vector)).alt;
    expect(northAlt).toBeGreaterThan(43);
    expect(southAlt).toBeLessThan(-43);

    const equator = buildFrame(REFERENCE_MS, 0, 0, 0);
    let maxAltitude = -90;
    for (let ra = 0; ra < 360; ra += 0.5) {
      maxAltitude = Math.max(
        maxAltitude,
        vecToAltAz(applyRotation(equator.eqjToHor, raDecToVec(ra, 0))).alt,
      );
    }
    expect(maxAltitude).toBeGreaterThan(89.5);
  });
});

describe('moon phase', () => {
  it('is new at the 2024-04-08 eclipse', () => {
    const frame = buildFrame(Date.UTC(2024, 3, 8, 18, 20, 0), 40, -100, 0);
    const moon = frame.bodies.find((body) => body.id === 'moon');
    expect(moon).toBeDefined();
    expect(moon!.phaseFraction).toBeLessThan(0.01);
    const phase = moon!.moonPhaseDeg ?? 0;
    expect(Math.min(phase, 360 - phase)).toBeLessThan(2);
  });

  it('is full near the 2024-04-23 full moon', () => {
    const frame = buildFrame(Date.UTC(2024, 3, 23, 23, 49, 0), 40, -100, 0);
    const moon = frame.bodies.find((body) => body.id === 'moon');
    expect(moon).toBeDefined();
    expect(moon!.phaseFraction).toBeGreaterThan(0.99);
    expect(Math.abs(moon!.moonPhaseDeg! - 180)).toBeLessThan(2);
  });
});
