import { describe, expect, it } from 'vitest';
import { clampView, DEFAULT_VIEW, Projector } from '../../src/render/projection';

function projector(): Projector {
  const p = new Projector();
  p.setViewport(900, 700);
  p.setView({ zoom: 1.7, panX: 22, panY: -14, rotation: 0.37 });
  return p;
}

describe('Projector', () => {
  it('round-trips altitude and azimuth through the screen', () => {
    const p = projector();
    for (const altitude of [-20, 0, 5, 30.5, 60, 89]) {
      for (const azimuth of [0, 17, 90, 123.4, 180, 275, 359.9]) {
        const point = p.projectAltAz(altitude, azimuth);
        const back = p.unproject(point.x, point.y);
        expect(back.altitude).toBeCloseTo(altitude, 6);
        const delta = Math.abs(((back.azimuth - azimuth + 540) % 360) - 180);
        expect(delta).toBeLessThan(1e-6);
      }
    }
  });

  it('puts north up, east left, south down and west right', () => {
    const p = new Projector();
    p.setViewport(800, 800);
    p.setView({ ...DEFAULT_VIEW });
    const center = p.projectAltAz(90, 0);
    const north = p.projectAltAz(0, 0);
    const east = p.projectAltAz(0, 90);
    const south = p.projectAltAz(0, 180);
    const west = p.projectAltAz(0, 270);

    expect(north.y).toBeLessThan(center.y);
    expect(south.y).toBeGreaterThan(center.y);
    expect(east.x).toBeLessThan(center.x);
    expect(west.x).toBeGreaterThan(center.x);
  });

  it('keeps the zoom anchor fixed', () => {
    const p = projector();
    const anchor = p.projectAltAz(33, 210);
    const next = p.zoomAround(anchor.x, anchor.y, 2.1, 0.4);
    p.setView(next);
    const after = p.projectAltAz(33, 210);
    expect(after.x).toBeCloseTo(anchor.x, 6);
    expect(after.y).toBeCloseTo(anchor.y, 6);
  });

  it('clamps extreme views', () => {
    const view = clampView(
      { zoom: 1000, panX: -10_000, panY: 10_000, rotation: -1 },
      1000,
      800,
    );
    expect(view.zoom).toBe(24);
    expect(view.panX).toBe(-1200);
    expect(view.panY).toBe(960);
    expect(view.rotation).toBeGreaterThanOrEqual(0);
    expect(view.rotation).toBeLessThan(Math.PI * 2);
  });
});
