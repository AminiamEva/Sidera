/**
 * Atmospheric refraction correction for near-horizon altitudes.
 *
 * Uses the Bennett (1982) formula as adopted by the Astronomical Almanac.
 * The correction is zero above 15° altitude and grows rapidly near the horizon.
 * Default temperature: 10°C, pressure: 1010 hPa. The correction is small enough
 * that defaults are adequate for a casual star chart.
 */

const DEG = Math.PI / 180;

/**
 * Corrects an apparent altitude for atmospheric refraction, returning the
 * true (unrefracted) altitude.
 *
 * @param apparentAltDeg - Apparent altitude in degrees (≥ −5°, ≤ 90°).
 * @param temperatureC   - Temperature in °C (default 10).
 * @param pressureHPa    - Atmospheric pressure in hPa (default 1010).
 * @returns True altitude in degrees.
 */
export function apparentToTrue(
  apparentAltDeg: number,
  temperatureC = 10,
  pressureHPa = 1010,
): number {
  if (apparentAltDeg > 15) return apparentAltDeg;
  const h = apparentAltDeg * DEG;
  // Bennett formula: R = cot(h + 7.31 / (h + 4.4)) arcminutes
  const Rarcmin = 1 / Math.tan(h + 7.31 / (apparentAltDeg + 4.4));
  // Pressure/temperature adjustment
  const P = pressureHPa / 1010;
  const T = 283 / (273 + temperatureC);
  const correctionDeg = (Rarcmin * P * T) / 60;
  // Limit to avoid over-correction below the horizon
  return Math.max(-90, apparentAltDeg - correctionDeg);
}

/**
 * Corrects a true (geometric) altitude for atmospheric refraction, returning
 * the apparent altitude.
 *
 * @param trueAltDeg  - True/geometric altitude in degrees (≥ −5°, ≤ 90°).
 * @param temperatureC - Temperature in °C (default 10).
 * @param pressureHPa  - Atmospheric pressure in hPa (default 1010).
 * @returns Apparent altitude in degrees.
 */
export function trueToApparent(
  trueAltDeg: number,
  temperatureC = 10,
  pressureHPa = 1010,
): number {
  if (trueAltDeg > 15) return trueAltDeg;
  // Iterative inverse of apparentToTrue (converges in 2-3 iterations).
  let est = trueAltDeg;
  for (let i = 0; i < 5; i++) {
    const diff = apparentToTrue(est, temperatureC, pressureHPa) - trueAltDeg;
    est += diff;
    if (Math.abs(diff) < 1e-6) break;
  }
  return est;
}