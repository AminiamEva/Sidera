import {
  Observer,
  Rotation_ECT_EQJ,
  Rotation_EQD_HOR,
  Rotation_EQJ_EQD,
  Rotation_EQJ_HOR,
} from 'astronomy-engine';
import { computeBodies } from './bodies';
import type { SkyBody } from './bodies';
import { flattenRotation, raDecToVec } from './vec';
import type { Vec3 } from './vec';

export interface SkyFrame {
  timeMs: number;
  observer: Observer;
  eqjToHor: number[][];
  eqjToEqd: number[][];
  eqdToHor: number[][];
  ectToEqj: number[][];
  eqjToHorFlat: Float64Array;
  bodies: SkyBody[];
}

export function buildFrame(
  timeMs: number,
  latitude: number,
  longitude: number,
  elevation: number,
): SkyFrame {
  const observer = new Observer(latitude, longitude, elevation);
  const date = new Date(timeMs);
  const eqjToHor = Rotation_EQJ_HOR(date, observer).rot;
  const eqjToEqd = Rotation_EQJ_EQD(date).rot;
  const eqdToHor = Rotation_EQD_HOR(date, observer).rot;
  const ectToEqj = Rotation_ECT_EQJ(date).rot;
  const bodies = computeBodies(timeMs, observer, eqjToHor, eqjToEqd);
  return {
    timeMs,
    observer,
    eqjToHor,
    eqjToEqd,
    eqdToHor,
    ectToEqj,
    eqjToHorFlat: flattenRotation(eqjToHor),
    bodies,
  };
}

function line(stepDeg: number, fromDeg: number, toDeg: number): Vec3[] {
  const points: Vec3[] = [];
  for (let value = fromDeg; value <= toDeg + 1e-9; value += stepDeg) {
    points.push([Math.cos(value * Math.PI / 180), Math.sin(value * Math.PI / 180), 0]);
  }
  return points;
}

/** Equatorial grid of date, expressed in the EQD frame. */
export const EQUATORIAL_GRID: { meridians: Vec3[][]; parallels: Vec3[][] } = (() => {
  const meridians: Vec3[][] = [];
  for (let ra = 0; ra < 360; ra += 30) {
    const points: Vec3[] = [];
    for (let dec = -90; dec <= 90; dec += 2) points.push(raDecToVec(ra, dec));
    meridians.push(points);
  }
  const parallels: Vec3[][] = [];
  for (const dec of [-60, -30, 0, 30, 60]) {
    const points: Vec3[] = [];
    for (let ra = 0; ra <= 360; ra += 2) points.push(raDecToVec(ra, dec));
    parallels.push(points);
  }
  return { meridians, parallels };
})();

/** Ecliptic of date, expressed in the true ecliptic (ECT) frame. */
export const ECLIPTIC: Vec3[] = line(2, 0, 360);

/** Celestial equator of date, expressed in the EQD frame. */
export const CELESTIAL_EQUATOR: Vec3[] = (() => {
  const points: Vec3[] = [];
  for (let ra = 0; ra <= 360; ra += 2) points.push(raDecToVec(ra, 0));
  return points;
})();

export const HORIZONTAL_GRID = {
  altitudeCircles: [30, 60],
  azimuthMeridians: [0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330],
};
