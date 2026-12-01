export type Vec3 = [number, number, number];

export const DEG = Math.PI / 180;
export const RAD = 180 / Math.PI;
export const TAU = Math.PI * 2;

export function wrap360(deg: number): number {
  const value = deg % 360;
  return value < 0 ? value + 360 : value;
}

export function wrapSigned(deg: number): number {
  const value = wrap360(deg);
  return value > 180 ? value - 360 : value;
}

export function clamp(value: number, min: number, max: number): number {
  return value < min ? min : value > max ? max : value;
}

/** Equatorial (right ascension, declination) to a unit vector. */
export function raDecToVec(raDeg: number, decDeg: number): Vec3 {
  const ra = raDeg * DEG;
  const dec = decDeg * DEG;
  const cosDec = Math.cos(dec);
  return [cosDec * Math.cos(ra), cosDec * Math.sin(ra), Math.sin(dec)];
}

/** Unit vector to equatorial coordinates; right ascension in degrees, [0, 360). */
export function vecToRaDec(v: Vec3): { ra: number; dec: number } {
  const [x, y, z] = normalize(v);
  return {
    ra: wrap360(Math.atan2(y, x) * RAD),
    dec: Math.asin(clamp(z, -1, 1)) * RAD,
  };
}

/**
 * Horizontal coordinates to a unit vector in Astronomy Engine's horizon frame
 * (x = north, y = west, z = zenith). Azimuth is measured eastward from north.
 */
export function altAzToVec(altDeg: number, azDeg: number): Vec3 {
  const alt = altDeg * DEG;
  const az = azDeg * DEG;
  const cosAlt = Math.cos(alt);
  return [cosAlt * Math.cos(az), -cosAlt * Math.sin(az), Math.sin(alt)];
}

export function vecToAltAz(v: Vec3): { alt: number; az: number } {
  const [x, y, z] = normalize(v);
  return {
    alt: Math.asin(clamp(z, -1, 1)) * RAD,
    az: wrap360(Math.atan2(-y, x) * RAD),
  };
}

/**
 * Applies an Astronomy Engine rotation matrix exactly as `Astronomy.RotateVector`
 * does. The stored matrix rotates a vector between the two documented frames.
 */
export function applyRotation(rot: number[][], v: Vec3): Vec3 {
  const [x, y, z] = v;
  return [
    rot[0][0] * x + rot[1][0] * y + rot[2][0] * z,
    rot[0][1] * x + rot[1][1] * y + rot[2][1] * z,
    rot[0][2] * x + rot[1][2] * y + rot[2][2] * z,
  ];
}

/** Same transform as {@link applyRotation}, flattened for per-star hot loops. */
export function flattenRotation(rot: number[][]): Float64Array {
  return new Float64Array([
    rot[0][0], rot[1][0], rot[2][0],
    rot[0][1], rot[1][1], rot[2][1],
    rot[0][2], rot[1][2], rot[2][2],
  ]);
}

export function applyFlat(m: Float64Array, x: number, y: number, z: number): Vec3 {
  return [
    m[0] * x + m[1] * y + m[2] * z,
    m[3] * x + m[4] * y + m[5] * z,
    m[6] * x + m[7] * y + m[8] * z,
  ];
}

export function dot(a: Vec3, b: Vec3): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

export function cross(a: Vec3, b: Vec3): Vec3 {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
}

export function normalize(v: Vec3): Vec3 {
  const len = Math.hypot(v[0], v[1], v[2]);
  return len === 0 ? [0, 0, 1] : [v[0] / len, v[1] / len, v[2] / len];
}

/** Spherical linear interpolation between two unit vectors. */
export function slerp(a: Vec3, b: Vec3, t: number): Vec3 {
  const cos = clamp(dot(a, b), -1, 1);
  if (cos > 0.999999) return normalize([
    a[0] + (b[0] - a[0]) * t,
    a[1] + (b[1] - a[1]) * t,
    a[2] + (b[2] - a[2]) * t,
  ]);
  const theta = Math.acos(cos);
  const sinTheta = Math.sin(theta);
  const wa = Math.sin((1 - t) * theta) / sinTheta;
  const wb = Math.sin(t * theta) / sinTheta;
  return [
    a[0] * wa + b[0] * wb,
    a[1] * wa + b[1] * wb,
    a[2] * wa + b[2] * wb,
  ];
}

export function angularDistance(a: Vec3, b: Vec3): number {
  return Math.acos(clamp(dot(a, b), -1, 1)) * RAD;
}
