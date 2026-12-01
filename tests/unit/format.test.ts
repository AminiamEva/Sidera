import { describe, expect, it } from 'vitest';
import {
  formatAngle,
  formatDec,
  formatDistanceAu,
  formatMagnitude,
  formatRa,
  phaseKey,
} from '../../src/render/format';

describe('formatting', () => {
  it('formats right ascension and declination', () => {
    expect(formatRa(0)).toBe('00h 00m 00s');
    expect(formatRa(37.9545)).toBe('02h 31m 49s');
    expect(formatRa(37.9545, false)).toBe('02h 31m');
    expect(formatDec(89.2641)).toBe('+89° 15′ 51″');
    expect(formatDec(-23.0602, false)).toBe('−23° 03′');
    expect(formatAngle(-1.25)).toBe('−1.3°');
    expect(formatAngle(0.04)).toBe('0.0°');
  });

  it('formats magnitudes and distances', () => {
    expect(formatMagnitude(-1.46)).toBe('−1.46');
    expect(formatMagnitude(Number.NaN)).toBe('—');
    expect(formatDistanceAu(1)).toBe('1.000 AU');
    expect(formatDistanceAu(0.0025)).toContain('km');
  });

  it('maps lunar phase angles to names', () => {
    expect(phaseKey(0)).toBe('phase.new');
    expect(phaseKey(359.9)).toBe('phase.new');
    expect(phaseKey(45)).toBe('phase.waxingCrescent');
    expect(phaseKey(90)).toBe('phase.firstQuarter');
    expect(phaseKey(135)).toBe('phase.waxingGibbous');
    expect(phaseKey(180)).toBe('phase.full');
    expect(phaseKey(225)).toBe('phase.waningGibbous');
    expect(phaseKey(270)).toBe('phase.lastQuarter');
    expect(phaseKey(315)).toBe('phase.waningCrescent');
  });
});
