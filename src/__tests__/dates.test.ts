import { describe, expect, it } from 'vitest';
import {
  daysInMonth,
  formatDateKey,
  getElapsedDaysInMonth,
  getMonthDays,
  isValidDateKey,
  shiftDateKey,
  shiftMonth,
} from '../lib/dates';

describe('dates', () => {
  it('formats local date without UTC shift', () => {
    const earlyLocal = new Date(2026, 11, 24, 0, 5, 0); // Dec 24 00:05 local
    expect(formatDateKey(earlyLocal)).toBe('2026-12-24');
  });

  it('handles leap years and month lengths', () => {
    expect(daysInMonth('2024-02')).toBe(29);
    expect(daysInMonth('2026-02')).toBe(28);
    expect(daysInMonth('2026-11')).toBe(30);
    expect(daysInMonth('2026-12')).toBe(31);
  });

  it('shifts months across year boundary', () => {
    expect(shiftMonth('2026-12', 1)).toBe('2027-01');
    expect(shiftMonth('2026-01', -1)).toBe('2025-12');
  });

  it('shifts dates across month and year edges', () => {
    expect(shiftDateKey('2026-12-01', -1)).toBe('2026-11-30');
    expect(shiftDateKey('2026-12-31', 1)).toBe('2027-01-01');
  });

  it('computes elapsed days correctly for past, current, and future months', () => {
    expect(getElapsedDaysInMonth('2026-11', '2026-12-24')).toBe(30);
    expect(getElapsedDaysInMonth('2026-12', '2026-12-24')).toBe(24);
    expect(getElapsedDaysInMonth('2027-01', '2026-12-24')).toBe(0);
  });

  it('validates real calendar dates', () => {
    expect(isValidDateKey('2024-02-29')).toBe(true);
    expect(isValidDateKey('2026-02-29')).toBe(false);
    expect(isValidDateKey('2026-13-01')).toBe(false);
    expect(getMonthDays('2026-12')).toHaveLength(31);
  });
});
