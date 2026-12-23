import { describe, expect, it } from 'vitest';
import type { Habit, Metric } from '../types/tracker';
import {
  getDailyCompletionSeries,
  getHabitMonthStats,
  getHabitStreak,
  getMetricChartSeries,
  getMetricMonthStats,
  isHabitVisibleInMonth,
} from '../lib/stats';

const baseHabit: Habit = {
  id: 'h1',
  name: 'Study',
  color: '#F59E0B',
  weeklyGoal: 7,
  createdAtMonth: '2026-11',
  order: 0,
};

const sleepMetric: Metric = {
  id: 'm1',
  name: 'Sleep',
  kind: 'number',
  unit: 'hrs',
  step: 0.5,
  precision: 1,
  target: 8,
  direction: 'higher',
  color: '#3B82F6',
  createdAtMonth: '2026-11',
  order: 0,
};

describe('stats invariants', () => {
  it('computes cross-month streaks with today grace', () => {
    const checks = {
      '2026-11-29': { h1: true as const },
      '2026-11-30': { h1: true as const },
      '2026-12-01': { h1: true as const },
      '2026-12-02': { h1: true as const },
    };
    // Today (Dec 3) not checked yet -> streak stays 4
    expect(getHabitStreak('h1', checks, '2026-12-03')).toBe(4);
    // Today missed and yesterday missed -> streak 0
    expect(getHabitStreak('h1', checks, '2026-12-04')).toBe(0);
  });

  it('uses logged-days-only denominator for metric averages and nulls missing chart days', () => {
    const logs = {
      '2026-12-01': { m1: 8 },
      '2026-12-03': { m1: 7 },
    };
    const stats = getMetricMonthStats(sleepMetric, '2026-12', logs);
    expect(stats.count).toBe(2);
    expect(stats.avg).toBe(7.5);
    expect(stats.hitCount).toBe(1);
    expect(stats.hitRate).toBe(50);

    const series = getMetricChartSeries(sleepMetric, '2026-12', logs);
    expect(series[0]?.value).toBe(8);
    expect(series[1]?.value).toBeNull();
    expect(series[2]?.value).toBe(7);
  });

  it('stops completion series cleanly after today (null for future days)', () => {
    const checks = {
      '2026-12-01': { h1: true as const },
    };
    const series = getDailyCompletionSeries([baseHabit], '2026-12', checks, '2026-12-02');
    expect(series[0]?.pct).toBe(100);
    expect(series[1]?.pct).toBe(0);
    expect(series[2]?.pct).toBeNull();
  });

  it('preserves archived habit history only in months where logged', () => {
    const archived: Habit = { ...baseHabit, archivedAtMonth: '2026-12' };
    const checks = { '2026-11-10': { h1: true as const } };
    expect(isHabitVisibleInMonth(archived, '2026-11', checks)).toBe(true);
    expect(isHabitVisibleInMonth(archived, '2026-12', checks)).toBe(false);
    expect(
      isHabitVisibleInMonth(archived, '2026-12', {
        ...checks,
        '2026-12-01': { h1: true as const },
      })
    ).toBe(true);
  });

  it('computes MTD percentage using elapsed days', () => {
    const checks = {
      '2026-12-01': { h1: true as const },
      '2026-12-02': { h1: true as const },
    };
    const s = getHabitMonthStats(baseHabit, '2026-12', checks, '2026-12-04');
    expect(s.done).toBe(2);
    expect(s.eligible).toBe(4);
    expect(s.pct).toBe(50);
  });
});
