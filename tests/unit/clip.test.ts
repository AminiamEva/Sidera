import { describe, expect, it } from 'vitest';
import { horizonPolylines } from '../../src/render/clip';

describe('horizon clipping', () => {
  it('keeps a fully visible polyline intact', () => {
    const lines = horizonPolylines([
      { x: 0, y: 0, altitude: 5 },
      { x: 10, y: 0, altitude: 20 },
      { x: 20, y: 1, altitude: 1 },
    ]);
    expect(lines).toHaveLength(1);
    expect(lines[0]).toHaveLength(3);
  });

  it('drops fully invisible polylines', () => {
    const lines = horizonPolylines([
      { x: 0, y: 0, altitude: -2 },
      { x: 10, y: 0, altitude: -8 },
    ]);
    expect(lines).toHaveLength(0);
  });

  it('splits at the rim and inserts crossing points', () => {
    const lines = horizonPolylines([
      { x: 0, y: 0, altitude: -10 },
      { x: 10, y: 0, altitude: 10 },
      { x: 20, y: 0, altitude: 10 },
      { x: 30, y: 0, altitude: -10 },
    ]);
    expect(lines).toHaveLength(1);
    expect(lines[0]).toEqual([
      { x: 5, y: 0 },
      { x: 10, y: 0 },
      { x: 20, y: 0 },
      { x: 25, y: 0 },
    ]);
  });

  it('supports multiple segments', () => {
    const lines = horizonPolylines([
      { x: 0, y: 0, altitude: 5 },
      { x: 1, y: 0, altitude: -5 },
      { x: 2, y: 0, altitude: 5 },
      { x: 3, y: 0, altitude: -5 },
      { x: 4, y: 0, altitude: 5 },
    ]);
    expect(lines).toHaveLength(3);
    expect(lines[0][0]).toEqual({ x: 0, y: 0 });
    expect(lines[0][1]).toEqual({ x: 0.5, y: 0 });
  });
});
