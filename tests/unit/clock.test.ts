import { describe, expect, it } from 'vitest';
import { Clock } from '../../src/clock';

function fakeClock(startMs = 1_000_000, startPerf = 0) {
  let now = startMs;
  let perf = startPerf;
  const clock = new Clock(
    () => now,
    () => perf,
  );
  return {
    clock,
    advance(ms: number) {
      perf += ms;
      now += ms;
    },
    setNow(ms: number) {
      now = ms;
    },
  };
}

describe('Clock', () => {
  it('follows real time while live', () => {
    const { clock, advance } = fakeClock();
    expect(clock.isLive()).toBe(true);
    expect(clock.isRunning()).toBe(true);
    expect(clock.timeMs()).toBe(1_000_000);
    advance(5000);
    expect(clock.timeMs()).toBe(1_005_000);
  });

  it('freezes at a manual instant when paused', () => {
    const { clock, advance } = fakeClock();
    clock.setTime(500_000);
    clock.setRate(0);
    advance(10_000);
    expect(clock.timeMs()).toBe(500_000);
    expect(clock.isRunning()).toBe(false);
    expect(clock.isLive()).toBe(false);
  });

  it('advances from an anchor at the chosen rate', () => {
    const { clock, advance } = fakeClock();
    clock.setTime(2_000_000);
    clock.setRate(10);
    advance(1000);
    expect(clock.timeMs()).toBe(2_010_000);
    clock.setRate(-100);
    advance(500);
    expect(clock.timeMs()).toBe(2_010_000 - 50_000);
    expect(clock.isRunning()).toBe(true);
  });

  it('returns to live time and rate 1', () => {
    const { clock } = fakeClock(5_000_000);
    clock.setTime(1_000_000);
    clock.setRate(1000);
    clock.setLive(true);
    expect(clock.isLive()).toBe(true);
    expect(clock.getRate()).toBe(1);
    expect(clock.timeMs()).toBe(5_000_000);
  });
});
