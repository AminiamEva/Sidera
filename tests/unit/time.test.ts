import { describe, expect, it } from 'vitest';
import {
  formatOffset,
  formatUtc,
  formatWallClock,
  isValidTimeZone,
  listTimeZones,
  localInputValue,
  parseLocalInput,
  utcFromZoned,
  zoneOffsetMs,
  zonedParts,
} from '../../src/astro/time';

describe('time zones', () => {
  it('reads wall-clock parts for a zone', () => {
    const ms = Date.UTC(2024, 0, 1, 0, 0, 0);
    expect(zonedParts(ms, 'Asia/Shanghai')).toEqual({
      year: 2024,
      month: 1,
      day: 1,
      hour: 8,
      minute: 0,
      second: 0,
    });
    expect(zoneOffsetMs(ms, 'Asia/Shanghai')).toBe(8 * 3600_000);
    expect(zoneOffsetMs(ms, 'America/New_York')).toBe(-5 * 3600_000);
    expect(zoneOffsetMs(Date.UTC(2024, 6, 1), 'America/New_York')).toBe(-4 * 3600_000);
  });

  it('converts wall-clock time back to UTC', () => {
    expect(
      utcFromZoned({ year: 2024, month: 6, day: 1, hour: 12, minute: 0, second: 0 }, 'Asia/Shanghai'),
    ).toBe(Date.UTC(2024, 5, 1, 4, 0, 0));
    expect(
      utcFromZoned({ year: 2024, month: 1, day: 15, hour: 0, minute: 0, second: 0 }, 'America/New_York'),
    ).toBe(Date.UTC(2024, 0, 15, 5, 0, 0));
  });

  it('resolves the spring-forward gap forward', () => {
    const ms = utcFromZoned(
      { year: 2024, month: 3, day: 10, hour: 2, minute: 30, second: 0 },
      'America/New_York',
    );
    expect(zonedParts(ms, 'America/New_York')).toMatchObject({
      hour: 3,
      minute: 30,
    });
  });

  it('picks the earlier occurrence in the fall-back overlap', () => {
    const ms = utcFromZoned(
      { year: 2024, month: 11, day: 3, hour: 1, minute: 30, second: 0 },
      'America/New_York',
    );
    expect(ms).toBe(Date.UTC(2024, 10, 3, 5, 30, 0));
  });

  it('formats offsets and wall clocks', () => {
    expect(formatOffset(8 * 3600_000)).toBe('UTC+08:00');
    expect(formatOffset(-(5 * 3600_000 + 30 * 60_000))).toBe('UTC-05:30');
    expect(formatOffset(0)).toBe('UTC+00:00');
    expect(formatWallClock({ year: 2024, month: 2, day: 3, hour: 4, minute: 5, second: 6 })).toBe(
      '2024-02-03 04:05:06',
    );
    expect(formatUtc(Date.UTC(2024, 1, 3, 4, 5, 6))).toBe('2024-02-03 04:05:06');
  });

  it('round-trips datetime-local values', () => {
    const ms = Date.UTC(2024, 11, 31, 23, 59, 30);
    const value = localInputValue(ms, 'Asia/Shanghai');
    expect(value).toBe('2025-01-01T07:59:30');
    const parsed = parseLocalInput(value);
    expect(parsed).not.toBeNull();
    expect(utcFromZoned(parsed!, 'Asia/Shanghai')).toBe(ms);
    expect(parseLocalInput('not a date')).toBeNull();
  });

  it('validates and lists zones', () => {
    expect(isValidTimeZone('Asia/Shanghai')).toBe(true);
    expect(isValidTimeZone('Mars/Olympus_Mons')).toBe(false);
    const zones = listTimeZones();
    expect(zones).toContain('UTC');
    expect(zones).toContain('Asia/Shanghai');
  });
});
