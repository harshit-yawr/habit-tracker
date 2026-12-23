import { describe, expect, it } from 'vitest';
import {
  averageMinutes,
  formatMetricValue,
  formatMinutesCompact,
  formatMinutesDisplay,
  parseTimeToMinutes,
} from '../lib/time';

describe('time parser & formatting', () => {
  it('parses flexible clock formats into minutes since midnight', () => {
    expect(parseTimeToMinutes('06:30')).toBe(390);
    expect(parseTimeToMinutes('6:30')).toBe(390);
    expect(parseTimeToMinutes('630')).toBe(390);
    expect(parseTimeToMinutes('630a')).toBe(390);
    expect(parseTimeToMinutes('7')).toBe(420);
    expect(parseTimeToMinutes('7p')).toBe(1140);
    expect(parseTimeToMinutes('19:45')).toBe(1185);
    expect(parseTimeToMinutes('12:00am')).toBe(0);
    expect(parseTimeToMinutes('12:00pm')).toBe(720);
  });

  it('rejects invalid inputs', () => {
    expect(parseTimeToMinutes('')).toBeNull();
    expect(parseTimeToMinutes('25:00')).toBeNull();
    expect(parseTimeToMinutes('6:99')).toBeNull();
    expect(parseTimeToMinutes('13pm')).toBeNull();
    expect(parseTimeToMinutes('abc')).toBeNull();
  });

  it('formats display and compact labels properly', () => {
    expect(formatMinutesDisplay(390, '12h')).toBe('6:30 AM');
    expect(formatMinutesDisplay(390, '24h')).toBe('06:30');
    expect(formatMinutesDisplay(840, '12h')).toBe('2:00 PM');
    expect(formatMinutesCompact(390, '12h')).toBe('6:30');
    expect(formatMinutesCompact(840, '12h')).toBe('2:00p');
    expect(formatMinutesCompact(840, '24h')).toBe('14:00');
  });

  it('averages clock minutes safely', () => {
    expect(averageMinutes([])).toBeNull();
    expect(averageMinutes([360, 420])).toBe(390);
    expect(formatMetricValue(7.5, { kind: 'number', unit: 'hrs', precision: 1 })).toBe('7.5h');
    expect(formatMetricValue(45, { kind: 'number', unit: 'min', precision: 0 })).toBe('45m');
  });
});
