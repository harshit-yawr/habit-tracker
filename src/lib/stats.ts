import type { DateKey, Habit, Metric, MonthKey } from '../types/tracker';
import {
  daysInMonth,
  getElapsedDaysInMonth,
  getMonthDays,
  getShortDateLabel,
  shiftDateKey,
  shiftMonth,
  toMonthKey,
} from './dates';
import { averageMinutes } from './time';

export type HabitChecksMap = Record<DateKey, Record<string, true>>;
export type MetricLogsMap = Record<DateKey, Record<string, number>>;

function hasHabitCheckInMonth(
  habitId: string,
  monthKey: MonthKey,
  habitChecks: HabitChecksMap
): boolean {
  const prefix = `${monthKey}-`;
  for (const key in habitChecks) {
    if (key.startsWith(prefix) && habitChecks[key as DateKey]?.[habitId]) {
      return true;
    }
  }
  return false;
}

function hasMetricLogInMonth(
  metricId: string,
  monthKey: MonthKey,
  metricLogs: MetricLogsMap
): boolean {
  const prefix = `${monthKey}-`;
  for (const key in metricLogs) {
    if (key.startsWith(prefix) && metricLogs[key as DateKey]?.[metricId] !== undefined) {
      return true;
    }
  }
  return false;
}

export function isHabitVisibleInMonth(
  habit: Habit,
  monthKey: MonthKey,
  habitChecks: HabitChecksMap
): boolean {
  if (habit.createdAtMonth > monthKey) {
    return hasHabitCheckInMonth(habit.id, monthKey, habitChecks);
  }
  if (!habit.archivedAtMonth) return true;
  return monthKey < habit.archivedAtMonth || hasHabitCheckInMonth(habit.id, monthKey, habitChecks);
}

export function isMetricVisibleInMonth(
  metric: Metric,
  monthKey: MonthKey,
  metricLogs: MetricLogsMap
): boolean {
  if (metric.createdAtMonth > monthKey) {
    return hasMetricLogInMonth(metric.id, monthKey, metricLogs);
  }
  if (!metric.archivedAtMonth) return true;
  return monthKey < metric.archivedAtMonth || hasMetricLogInMonth(metric.id, monthKey, metricLogs);
}

/**
 * Current streak walking backwards across month boundaries.
 * Applies today-grace: if today is not yet checked, starts counting from yesterday
 * so early-morning visits don't prematurely reset active streaks to 0.
 */
export function getHabitStreak(
  habitId: string,
  habitChecks: HabitChecksMap,
  todayKey: DateKey
): number {
  let cursor = habitChecks[todayKey]?.[habitId] ? todayKey : shiftDateKey(todayKey, -1);
  let streak = 0;
  // Guard at 3650 days (~10 years) to avoid unbounded loops on corrupt input.
  for (let i = 0; i < 3650; i++) {
    if (habitChecks[cursor]?.[habitId]) {
      streak++;
      cursor = shiftDateKey(cursor, -1);
    } else {
      break;
    }
  }
  return streak;
}

export function getHabitBestStreakInMonth(
  habitId: string,
  monthKey: MonthKey,
  habitChecks: HabitChecksMap
): number {
  const days = getMonthDays(monthKey);
  let best = 0;
  let running = 0;
  for (const d of days) {
    if (habitChecks[d.dateKey]?.[habitId]) {
      running++;
      if (running > best) best = running;
    } else {
      running = 0;
    }
  }
  return best;
}

export interface HabitMonthStats {
  done: number;
  eligible: number;
  elapsedDays: number;
  pct: number | null;
  streak: number;
  bestStreak: number;
}

export function getHabitMonthStats(
  habit: Habit,
  monthKey: MonthKey,
  habitChecks: HabitChecksMap,
  todayKey: DateKey
): HabitMonthStats {
  const days = getMonthDays(monthKey);
  let done = 0;
  for (const d of days) {
    if (habitChecks[d.dateKey]?.[habit.id]) done++;
  }

  const elapsedDays = getElapsedDaysInMonth(monthKey, todayKey);
  let eligible = elapsedDays;
  if (elapsedDays > 0 && habit.weeklyGoal < 7) {
    eligible = Math.max(1, Math.min(elapsedDays, Math.round((elapsedDays / 7) * habit.weeklyGoal)));
  }

  const pct = eligible > 0 ? Math.min(100, Math.round((done / eligible) * 100)) : null;

  return {
    done,
    eligible,
    elapsedDays,
    pct,
    streak: getHabitStreak(habit.id, habitChecks, todayKey),
    bestStreak: getHabitBestStreakInMonth(habit.id, monthKey, habitChecks),
  };
}

export interface DailyCompletionPoint {
  day: number;
  dateKey: DateKey;
  label: string;
  pct: number | null;
  done: number;
  total: number;
  missedNames: string[];
}

export function getDailyCompletionSeries(
  habits: Habit[],
  monthKey: MonthKey,
  habitChecks: HabitChecksMap,
  todayKey: DateKey
): DailyCompletionPoint[] {
  const days = getMonthDays(monthKey);
  const total = habits.length;
  const todayMonth = toMonthKey(todayKey);

  return days.map((d) => {
    const isFuture =
      monthKey > todayMonth || (monthKey === todayMonth && d.dateKey > todayKey);

    let done = 0;
    const missedNames: string[] = [];
    for (const h of habits) {
      if (habitChecks[d.dateKey]?.[h.id]) {
        done++;
      } else {
        missedNames.push(h.name);
      }
    }

    const pct = total === 0 || (isFuture && done === 0) ? null : Math.round((done / total) * 100);
    return {
      day: d.day,
      dateKey: d.dateKey,
      label: getShortDateLabel(d.dateKey),
      pct,
      done,
      total,
      missedNames,
    };
  });
}

export interface MonthCompletionStats {
  pct: number | null;
  done: number;
  possible: number;
  prevPct: number | null;
  deltaPct: number | null;
  activeDays: number;
  bestDay: { label: string; pct: number } | null;
}

function rawMonthCompletion(
  habits: Habit[],
  monthKey: MonthKey,
  habitChecks: HabitChecksMap,
  todayKey: DateKey
): { done: number; possible: number; pct: number | null; activeDays: number; bestDay: { label: string; pct: number } | null } {
  const elapsedDays = getElapsedDaysInMonth(monthKey, todayKey);
  if (habits.length === 0 || elapsedDays === 0) {
    return { done: 0, possible: 0, pct: null, activeDays: 0, bestDay: null };
  }

  const days = getMonthDays(monthKey);
  let done = 0;
  let activeDays = 0;
  let bestDay: { label: string; pct: number } | null = null;

  for (let i = 0; i < days.length; i++) {
    const d = days[i]!;
    if (d.day > elapsedDays) break;
    let dayDone = 0;
    for (const h of habits) {
      if (habitChecks[d.dateKey]?.[h.id]) dayDone++;
    }
    done += dayDone;
    if (dayDone > 0) activeDays++;
    const dayPct = Math.round((dayDone / habits.length) * 100);
    if (!bestDay || dayPct > bestDay.pct) {
      bestDay = { label: getShortDateLabel(d.dateKey), pct: dayPct };
    }
  }

  const possible = habits.length * elapsedDays;
  return {
    done,
    possible,
    pct: possible > 0 ? Math.round((done / possible) * 100) : null,
    activeDays,
    bestDay: activeDays > 0 ? bestDay : null,
  };
}

export function getMonthCompletionStats(
  allHabits: Habit[],
  visibleHabits: Habit[],
  monthKey: MonthKey,
  habitChecks: HabitChecksMap,
  todayKey: DateKey
): MonthCompletionStats {
  const current = rawMonthCompletion(visibleHabits, monthKey, habitChecks, todayKey);
  const prevMonth = shiftMonth(monthKey, -1);
  const prevVisible = allHabits.filter((h) => isHabitVisibleInMonth(h, prevMonth, habitChecks));
  const prev = rawMonthCompletion(prevVisible, prevMonth, habitChecks, todayKey);

  const prevPct = prev.activeDays > 0 ? prev.pct : null;
  const deltaPct =
    current.pct !== null && prevPct !== null ? current.pct - prevPct : null;

  return {
    pct: current.pct,
    done: current.done,
    possible: current.possible,
    prevPct,
    deltaPct,
    activeDays: current.activeDays,
    bestDay: current.bestDay,
  };
}

export function isTargetMet(
  value: number,
  metric: Pick<Metric, 'target' | 'direction'>
): boolean | null {
  if (metric.target === undefined) return null;
  return metric.direction === 'higher' ? value >= metric.target : value <= metric.target;
}

export interface MetricMonthStats {
  avg: number | null;
  min: number | null;
  max: number | null;
  total: number | null;
  count: number;
  hitCount: number;
  hitRate: number | null;
  prevAvg: number | null;
  delta: number | null;
}

function collectMetricValues(
  metricId: string,
  monthKey: MonthKey,
  metricLogs: MetricLogsMap
): number[] {
  const count = daysInMonth(monthKey);
  const prefix = `${monthKey}-`;
  const values: number[] = [];
  for (let day = 1; day <= count; day++) {
    const dk = `${prefix}${String(day).padStart(2, '0')}` as DateKey;
    const v = metricLogs[dk]?.[metricId];
    if (typeof v === 'number' && Number.isFinite(v)) {
      values.push(v);
    }
  }
  return values;
}

export function getMetricMonthStats(
  metric: Metric,
  monthKey: MonthKey,
  metricLogs: MetricLogsMap
): MetricMonthStats {
  const values = collectMetricValues(metric.id, monthKey, metricLogs);
  if (values.length === 0) {
    return {
      avg: null,
      min: null,
      max: null,
      total: null,
      count: 0,
      hitCount: 0,
      hitRate: null,
      prevAvg: null,
      delta: null,
    };
  }

  const sum = values.reduce((acc, v) => acc + v, 0);
  const avg = metric.kind === 'time' ? averageMinutes(values) : sum / values.length;
  const min = Math.min(...values);
  const max = Math.max(...values);

  let hitCount = 0;
  if (metric.target !== undefined) {
    for (const v of values) {
      if (isTargetMet(v, metric)) hitCount++;
    }
  }

  const prevMonth = shiftMonth(monthKey, -1);
  const prevValues = collectMetricValues(metric.id, prevMonth, metricLogs);
  const prevAvg =
    prevValues.length === 0
      ? null
      : metric.kind === 'time'
        ? averageMinutes(prevValues)
        : prevValues.reduce((acc, v) => acc + v, 0) / prevValues.length;

  const delta = avg !== null && prevAvg !== null ? avg - prevAvg : null;

  return {
    avg,
    min,
    max,
    total: metric.kind === 'time' ? null : sum,
    count: values.length,
    hitCount,
    hitRate: metric.target !== undefined ? Math.round((hitCount / values.length) * 100) : null,
    prevAvg,
    delta,
  };
}

export interface MetricChartPoint {
  day: number;
  dateKey: DateKey;
  label: string;
  value: number | null;
}

export function getMetricChartSeries(
  metric: Metric,
  monthKey: MonthKey,
  metricLogs: MetricLogsMap
): MetricChartPoint[] {
  const days = getMonthDays(monthKey);
  return days.map((d) => {
    const raw = metricLogs[d.dateKey]?.[metric.id];
    const value = typeof raw === 'number' && Number.isFinite(raw) ? raw : null;
    return {
      day: d.day,
      dateKey: d.dateKey,
      label: getShortDateLabel(d.dateKey),
      value,
    };
  });
}
