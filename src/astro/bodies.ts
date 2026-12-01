import { Body, Equator, Illumination, MoonPhase } from 'astronomy-engine';
import type { Observer } from 'astronomy-engine';
import type { BodyId } from '../types';
import {
  applyRotation,
  raDecToVec,
  RAD,
  vecToAltAz,
  vecToRaDec,
} from './vec';
import type { Vec3 } from './vec';

const AU_KM = 149_597_870.7;

interface BodyDef {
  id: BodyId;
  body: Body;
  kind: 'sun' | 'moon' | 'planet';
  radiusKm: number;
}

const DEFS: readonly BodyDef[] = [
  { id: 'sun', body: Body.Sun, kind: 'sun', radiusKm: 696_000 },
  { id: 'moon', body: Body.Moon, kind: 'moon', radiusKm: 1_737.4 },
  { id: 'mercury', body: Body.Mercury, kind: 'planet', radiusKm: 2_439.7 },
  { id: 'venus', body: Body.Venus, kind: 'planet', radiusKm: 6_051.8 },
  { id: 'mars', body: Body.Mars, kind: 'planet', radiusKm: 3_389.5 },
  { id: 'jupiter', body: Body.Jupiter, kind: 'planet', radiusKm: 69_911 },
  { id: 'saturn', body: Body.Saturn, kind: 'planet', radiusKm: 58_232 },
  { id: 'uranus', body: Body.Uranus, kind: 'planet', radiusKm: 25_362 },
  { id: 'neptune', body: Body.Neptune, kind: 'planet', radiusKm: 24_622 },
];

export interface SkyBody {
  id: BodyId;
  kind: 'sun' | 'moon' | 'planet';
  vec: Vec3;
  raJ2000: number;
  decJ2000: number;
  raOfDate: number;
  decOfDate: number;
  altitude: number;
  azimuth: number;
  magnitude: number;
  distanceAu: number;
  angularRadiusDeg: number;
  phaseFraction: number;
  phaseAngle: number;
  /** Moon only: geocentric phase angle 0..360, 0 = new, 180 = full. */
  moonPhaseDeg?: number;
}

/**
 * Topocentric apparent positions of the Sun, Moon and planets.
 * Coordinates are computed in the J2000 equatorial frame and then rotated into
 * the observer's horizon frame, so every body shares one consistent transform.
 */
export function computeBodies(
  timeMs: number,
  observer: Observer,
  eqjToHor: number[][],
  eqjToEqd: number[][],
): SkyBody[] {
  const date = new Date(timeMs);
  const result: SkyBody[] = [];
  for (const def of DEFS) {
    const equatorial = Equator(def.body, date, observer, false, true);
    const illumination = Illumination(def.body, date);
    const raJ2000 = ((equatorial.ra % 24) + 24) % 24 * 15;
    const decJ2000 = equatorial.dec;
    const vec = raDecToVec(raJ2000, decJ2000);
    const horizontal = applyRotation(eqjToHor, vec);
    const { alt, az } = vecToAltAz(horizontal);
    const ofDate = vecToRaDec(applyRotation(eqjToEqd, vec));
    const distanceAu = equatorial.dist;
    const angularRadiusDeg =
      Math.asin(Math.min(1, def.radiusKm / Math.max(1, distanceAu * AU_KM))) * RAD;
    result.push({
      id: def.id,
      kind: def.kind,
      vec,
      raJ2000,
      decJ2000,
      raOfDate: ofDate.ra,
      decOfDate: ofDate.dec,
      altitude: alt,
      azimuth: az,
      magnitude: illumination.mag,
      distanceAu,
      angularRadiusDeg,
      phaseFraction: illumination.phase_fraction,
      phaseAngle: illumination.phase_angle,
      ...(def.id === 'moon' ? { moonPhaseDeg: MoonPhase(date) } : {}),
    });
  }
  return result;
}
