export interface ClippedPoint {
  x: number;
  y: number;
  altitude: number;
}

export interface PolylinePoint {
  x: number;
  y: number;
}

/**
 * Splits a projected polyline at the horizon and inserts the exact crossing
 * points, so constellation figures and grids end on the rim rather than
 * disappearing a sample early.
 */
export function horizonPolylines(
  points: readonly ClippedPoint[],
  minAltitude = 0,
): PolylinePoint[][] {
  const result: PolylinePoint[][] = [];
  let current: PolylinePoint[] | null = null;

  for (let i = 0; i < points.length; i++) {
    const point = points[i];
    const above = point.altitude >= minAltitude;
    const previous = i > 0 ? points[i - 1] : null;
    const previousAbove = previous ? previous.altitude >= minAltitude : false;

    if (above) {
      if (!current) {
        current = [];
        if (previous && !previousAbove) {
          current.push(crossing(previous, point, minAltitude));
        }
      }
      current.push({ x: point.x, y: point.y });
    } else if (current) {
      current.push(crossing(previous ?? point, point, minAltitude));
      result.push(current);
      current = null;
    }
  }

  if (current && current.length >= 2) result.push(current);
  return result.filter((line) => line.length >= 2);
}

function crossing(
  a: ClippedPoint,
  b: ClippedPoint,
  minAltitude: number,
): PolylinePoint {
  const span = b.altitude - a.altitude;
  const t = span === 0 ? 0 : (minAltitude - a.altitude) / span;
  const clamped = t < 0 ? 0 : t > 1 ? 1 : t;
  return {
    x: a.x + (b.x - a.x) * clamped,
    y: a.y + (b.y - a.y) * clamped,
  };
}
