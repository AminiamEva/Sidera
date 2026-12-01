import type { Lang } from '../types';

export interface ZonedParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
}

const formatterCache = new Map<string, Intl.DateTimeFormat>();

function getFormatter(timeZone: string): Intl.DateTimeFormat {
  let formatter = formatterCache.get(timeZone);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat('en-US', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23',
    });
    formatterCache.set(timeZone, formatter);
  }
  return formatter;
}

export function isValidTimeZone(timeZone: string): boolean {
  try {
    getFormatter(timeZone);
    return true;
  } catch {
    return false;
  }
}

/** Wall-clock components of an instant in a civil time zone. */
export function zonedParts(utcMs: number, timeZone: string): ZonedParts {
  const parts = getFormatter(timeZone).formatToParts(new Date(utcMs));
  const values: Record<string, number> = {};
  for (const part of parts) {
    if (part.type !== 'literal') values[part.type] = Number(part.value);
  }
  const hour = values.hour === 24 ? 0 : values.hour;
  return {
    year: values.year,
    month: values.month,
    day: values.day,
    hour,
    minute: values.minute,
    second: values.second,
  };
}

/** Offset of a time zone at an instant, in milliseconds (east positive). */
export function zoneOffsetMs(utcMs: number, timeZone: string): number {
  const p = zonedParts(utcMs, timeZone);
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  return Math.round((asUtc - utcMs) / 1000) * 1000;
}

function sameWall(a: ZonedParts, b: ZonedParts): boolean {
  return (
    a.year === b.year &&
    a.month === b.month &&
    a.day === b.day &&
    a.hour === b.hour &&
    a.minute === b.minute &&
    a.second === b.second
  );
}

/**
 * Converts wall-clock time in a civil time zone to a UTC instant.
 *
 * Ambiguous times (DST fall-back) resolve to the first occurrence. Times that
 * do not exist (DST spring-forward gap) resolve to the instant immediately
 * after the gap, which is what a user typing such a time intends.
 */
export function utcFromZoned(parts: ZonedParts, timeZone: string): number {
  if (
    parts.month < 1 || parts.month > 12 ||
    parts.day < 1 || parts.day > 31 ||
    parts.hour < 0 || parts.hour > 23 ||
    parts.minute < 0 || parts.minute > 59 ||
    parts.second < 0 || parts.second > 59
  ) {
    throw new RangeError('Invalid wall-clock components');
  }
  const wall = Date.UTC(
    parts.year,
    parts.month - 1,
    parts.day,
    parts.hour,
    parts.minute,
    parts.second,
  );
  const eighteenHours = 18 * 3600_000;
  const before = zoneOffsetMs(wall - eighteenHours, timeZone);
  const after = zoneOffsetMs(wall + eighteenHours, timeZone);
  const candidates = before === after ? [wall - before] : [wall - before, wall - after];

  const exact = candidates.filter((t) => sameWall(zonedParts(t, timeZone), parts));
  if (exact.length > 0) return Math.min(...exact);

  // The wall time falls in a DST gap. Pick the nearest instant after the gap.
  let best = candidates[0];
  let bestDiff = Number.POSITIVE_INFINITY;
  for (const t of candidates) {
    const p = zonedParts(t, timeZone);
    const diff = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - wall;
    if (Math.abs(diff) < Math.abs(bestDiff) || (Math.abs(diff) === Math.abs(bestDiff) && diff > 0)) {
      best = t;
      bestDiff = diff;
    }
  }
  return best;
}

export function parseLocalInput(value: string): ZonedParts | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?/.exec(value);
  if (!match) return null;
  return {
    year: Number(match[1]),
    month: Number(match[2]),
    day: Number(match[3]),
    hour: Number(match[4]),
    minute: Number(match[5]),
    second: Number(match[6] ?? 0),
  };
}

const pad = (n: number, width = 2) => String(n).padStart(width, '0');

export function formatWallClock(parts: ZonedParts, withSeconds = true): string {
  const date = `${pad(parts.year, 4)}-${pad(parts.month)}-${pad(parts.day)}`;
  const time = withSeconds
    ? `${pad(parts.hour)}:${pad(parts.minute)}:${pad(parts.second)}`
    : `${pad(parts.hour)}:${pad(parts.minute)}`;
  return `${date} ${time}`;
}

export function localInputValue(utcMs: number, timeZone: string): string {
  const p = zonedParts(utcMs, timeZone);
  return (
    `${pad(p.year, 4)}-${pad(p.month)}-${pad(p.day)}` +
    `T${pad(p.hour)}:${pad(p.minute)}:${pad(p.second)}`
  );
}

export function formatOffset(offsetMs: number): string {
  const totalMinutes = Math.round(offsetMs / 60_000);
  const sign = totalMinutes < 0 ? '-' : '+';
  const abs = Math.abs(totalMinutes);
  return `UTC${sign}${pad(Math.floor(abs / 60))}:${pad(abs % 60)}`;
}

export function formatUtc(utcMs: number): string {
  const p = new Date(utcMs);
  return (
    `${p.getUTCFullYear()}-${pad(p.getUTCMonth() + 1)}-${pad(p.getUTCDate())} ` +
    `${pad(p.getUTCHours())}:${pad(p.getUTCMinutes())}:${pad(p.getUTCSeconds())}`
  );
}

export function listTimeZones(): string[] {
  const maybeSupported = (Intl as unknown as {
    supportedValuesOf?: (key: string) => string[];
  }).supportedValuesOf;
  let zones: string[] = [];
  if (typeof maybeSupported === 'function') {
    try {
      zones = maybeSupported('timeZone');
    } catch {
      zones = [];
    }
  }
  if (zones.length === 0) {
    zones = [detectTimeZone()];
  }
  if (!zones.includes('UTC')) zones.push('UTC');
  const current = detectTimeZone();
  if (!zones.includes(current)) zones.push(current);
  return zones.sort((a, b) => a.localeCompare(b));
}

export function detectTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
}

export function localeFor(lang: Lang): string {
  return lang === 'zh' ? 'zh-CN' : 'en-US';
}
