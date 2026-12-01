import type { ViewState } from '../types';
import { clamp, DEG, RAD, wrap360 } from '../astro/vec';

export interface Point {
  x: number;
  y: number;
}

export interface Projected extends Point {
  altitude: number;
}

export const DEFAULT_VIEW: ViewState = {
  zoom: 1,
  panX: 0,
  panY: 0,
  rotation: 0,
};

export function clampView(view: ViewState, width: number, height: number): ViewState {
  return {
    zoom: clamp(view.zoom, 0.5, 24),
    panX: clamp(view.panX, -width * 1.2, width * 1.2),
    panY: clamp(view.panY, -height * 1.2, height * 1.2),
    rotation: ((view.rotation % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2),
  };
}

/**
 * Zenith-centred azimuthal equidistant projection.
 *
 * The full hemisphere above the horizon maps to a disc of radius `radius`.
 * North is up, east is left, south is down and west is right, as on a chart
 * held overhead. The user's zoom, pan and rotation are applied on top.
 */
export class Projector {
  width = 1;
  height = 1;
  view: ViewState = { ...DEFAULT_VIEW };

  setViewport(width: number, height: number): void {
    this.width = Math.max(1, width);
    this.height = Math.max(1, height);
  }

  setView(view: ViewState): void {
    this.view = view;
  }

  get centerX(): number {
    return this.width / 2 + this.view.panX;
  }

  get centerY(): number {
    return this.height / 2 + this.view.panY;
  }

  /** Radius of the horizon circle in CSS pixels. */
  get radius(): number {
    return 0.455 * Math.min(this.width, this.height) * this.view.zoom;
  }

  projectAltAz(altitude: number, azimuth: number): Point {
    const zenithDistance = (90 - altitude) * DEG;
    const radial = this.radius * (zenithDistance / (Math.PI / 2));
    const az = azimuth * DEG;
    const sx = -Math.sin(az) * radial;
    const sy = -Math.cos(az) * radial;
    const cos = Math.cos(this.view.rotation);
    const sin = Math.sin(this.view.rotation);
    return {
      x: this.centerX + sx * cos - sy * sin,
      y: this.centerY + sx * sin + sy * cos,
    };
  }

  /** Projects a vector already in the observer's horizon frame. */
  projectVector(x: number, y: number, z: number): Projected {
    const d = Math.hypot(x, y);
    const zenithDistance = Math.atan2(d, z);
    const altitude = 90 - zenithDistance * RAD;
    if (d < 1e-12) {
      return { x: this.centerX, y: this.centerY, altitude };
    }
    const radial = this.radius * (zenithDistance / (Math.PI / 2));
    const sx = (y / d) * radial;
    const sy = (-x / d) * radial;
    const cos = Math.cos(this.view.rotation);
    const sin = Math.sin(this.view.rotation);
    return {
      x: this.centerX + sx * cos - sy * sin,
      y: this.centerY + sx * sin + sy * cos,
      altitude,
    };
  }

  unproject(x: number, y: number): { altitude: number; azimuth: number } {
    const dx = x - this.centerX;
    const dy = y - this.centerY;
    const cos = Math.cos(this.view.rotation);
    const sin = Math.sin(this.view.rotation);
    const rx = dx * cos + dy * sin;
    const ry = -dx * sin + dy * cos;
    const radial = Math.hypot(rx, ry);
    const zenithDistance = (radial / this.radius) * (Math.PI / 2);
    return {
      altitude: 90 - zenithDistance * RAD,
      azimuth: wrap360(Math.atan2(-rx, -ry) * RAD),
    };
  }

  /**
   * Changes zoom (and optionally rotation) while keeping the sky point under
   * the given screen position fixed.
   */
  zoomAround(
    x: number,
    y: number,
    factor: number,
    rotationDelta = 0,
  ): ViewState {
    const anchor = this.unproject(x, y);
    const next: ViewState = {
      ...this.view,
      zoom: clamp(this.view.zoom * factor, 0.5, 24),
      rotation: this.view.rotation + rotationDelta,
    };
    const previous = this.view;
    this.setView(next);
    const projected = this.projectAltAz(anchor.altitude, anchor.azimuth);
    const adjusted: ViewState = {
      ...next,
      panX: next.panX + (x - projected.x),
      panY: next.panY + (y - projected.y),
    };
    this.setView(previous);
    return clampView(adjusted, this.width, this.height);
  }
}
