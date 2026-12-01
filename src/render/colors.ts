import { clamp } from '../astro/vec';

export const STAR_COLOR_BUCKETS = 8;

function blackbodyToRgb(kelvin: number): [number, number, number] {
  const t = clamp(kelvin, 1000, 40000) / 100;
  let r: number;
  let g: number;
  let b: number;
  if (t <= 66) {
    r = 255;
    g = 99.4708025861 * Math.log(t) - 161.1195681661;
    b = t <= 19 ? 0 : 138.5177312231 * Math.log(t - 10) - 305.0447927307;
  } else {
    r = 329.698727446 * Math.pow(t - 60, -0.1332047592);
    g = 288.1221695283 * Math.pow(t - 60, -0.0755148492);
    b = 255;
  }
  return [clamp(r, 0, 255), clamp(g, 0, 255), clamp(b, 0, 255)];
}

/** B-V colour index to a restrained, slightly desaturated display colour. */
export function bvToRgb(bv: number): [number, number, number] {
  const index = Number.isFinite(bv) ? clamp(bv, -0.4, 2.4) : 0.6;
  const kelvin = 4600 * (1 / (0.92 * index + 1.7) + 1 / (0.92 * index + 0.62));
  const [r, g, b] = blackbodyToRgb(kelvin);
  // Pull the palette toward cool white: colour is a hint, not decoration.
  const mix = 0.42;
  return [
    Math.round(r * (1 - mix) + 236 * mix),
    Math.round(g * (1 - mix) + 242 * mix),
    Math.round(b * (1 - mix) + 252 * mix),
  ];
}

export function colorBucket(bv: number): number {
  const index = Number.isFinite(bv) ? clamp(bv, -0.4, 2.4) : 0.6;
  const bucket = Math.round(((index + 0.4) / 2.8) * (STAR_COLOR_BUCKETS - 1));
  return clamp(bucket, 0, STAR_COLOR_BUCKETS - 1);
}

export const STAR_COLORS: string[] = Array.from({ length: STAR_COLOR_BUCKETS }, (_, i) => {
  const bv = -0.4 + (i / (STAR_COLOR_BUCKETS - 1)) * 2.8;
  const [r, g, b] = bvToRgb(bv);
  return `rgb(${r},${g},${b})`;
});

/**
 * Apparent magnitude to a drawn radius. Deliberately sub-linear: Sirius is
 * larger than a sixth-magnitude star, but it does not bloom across the chart.
 */
export function starRadius(magnitude: number): number {
  const excess = Math.max(0, 6.5 - magnitude);
  return clamp(0.5 + 0.42 * Math.pow(excess, 0.62), 0.45, 3.6);
}

export function bodyColor(id: string): string {
  switch (id) {
    case 'mercury':
      return '#d9d2c8';
    case 'venus':
      return '#f0e6cf';
    case 'mars':
      return '#dfa88c';
    case 'jupiter':
      return '#e6d4b6';
    case 'saturn':
      return '#e2d5b9';
    case 'uranus':
      return '#bed8e0';
    case 'neptune':
      return '#b0c7e6';
    default:
      return '#dfe8f5';
  }
}
