import type { MessageKey } from '../i18n';

const pad2 = (value: number): string => String(value).padStart(2, '0');

/** Right ascension in degrees to hours, minutes and seconds. */
export function formatRa(raDeg: number, withSeconds = true): string {
  const totalSeconds = Math.round((raDeg / 15) * 3600);
  const hours = Math.floor(totalSeconds / 3600) % 24;
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return withSeconds
    ? `${pad2(hours)}h ${pad2(minutes)}m ${pad2(seconds)}s`
    : `${pad2(hours)}h ${pad2(minutes)}m`;
}

export function formatDec(decDeg: number, withSeconds = true): string {
  const sign = decDeg < 0 ? '−' : '+';
  const totalSeconds = Math.round(Math.abs(decDeg) * 3600);
  const degrees = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return withSeconds
    ? `${sign}${pad2(degrees)}° ${pad2(minutes)}′ ${pad2(seconds)}″`
    : `${sign}${pad2(degrees)}° ${pad2(minutes)}′`;
}

export function formatAngle(value: number, digits = 1): string {
  const sign = value < 0 ? '−' : '';
  return `${sign}${Math.abs(value).toFixed(digits)}°`;
}

export function formatMagnitude(value: number): string {
  if (!Number.isFinite(value)) return '—';
  const sign = value < 0 ? '−' : '';
  return `${sign}${Math.abs(value).toFixed(2)}`;
}

export function formatDistanceAu(au: number): string {
  if (!Number.isFinite(au)) return '—';
  if (au < 0.01) return `${Math.round(au * 149_597_870.7).toLocaleString('en-US')} km`;
  return `${au.toFixed(3)} AU`;
}

export function phaseKey(phaseDeg: number): MessageKey {
  const angle = ((phaseDeg % 360) + 360) % 360;
  if (angle < 11.25 || angle >= 348.75) return 'phase.new';
  if (angle < 78.75) return 'phase.waxingCrescent';
  if (angle < 101.25) return 'phase.firstQuarter';
  if (angle < 168.75) return 'phase.waxingGibbous';
  if (angle < 191.25) return 'phase.full';
  if (angle < 258.75) return 'phase.waningGibbous';
  if (angle < 281.25) return 'phase.lastQuarter';
  return 'phase.waningCrescent';
}
