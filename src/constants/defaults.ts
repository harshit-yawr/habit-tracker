import type { DateKey, Habit, Metric, MonthKey, TrackerStateV1 } from '../types/tracker';
import { getMonthDays, getTodayDateKey, toMonthKey, shiftMonth } from '../lib/dates';

export function createDefaultHabits(createdAtMonth: MonthKey): Habit[] {
  const specs: Array<{ name: string; color: string; weeklyGoal: number; category: string }> = [
    { name: 'Morning Hydration', color: '#06B6D4', weeklyGoal: 7, category: 'Health' },
    { name: 'Deep Study Block', color: '#F59E0B', weeklyGoal: 7, category: 'Focus' },
    { name: 'Workout / Walk', color: '#F06449', weeklyGoal: 6, category: 'Body' },
    { name: 'Read 20 Pages', color: '#10B981', weeklyGoal: 7, category: 'Mind' },
    { name: 'No Junk Scroll', color: '#E11D48', weeklyGoal: 7, category: 'Focus' },
    { name: 'Journal / Review', color: '#14B8A6', weeklyGoal: 7, category: 'Mind' },
    { name: 'Sleep Before 11:30', color: '#3B82F6', weeklyGoal: 7, category: 'Health' },
  ];

  return specs.map((spec, index) => ({
    id: `habit-${index + 1}`,
    name: spec.name,
    color: spec.color,
    weeklyGoal: spec.weeklyGoal,
    category: spec.category,
    createdAtMonth,
    order: index,
  }));
}

export function createDefaultMetrics(createdAtMonth: MonthKey): Metric[] {
  return [
    {
      id: 'metric-sleep',
      name: 'Sleep',
      kind: 'number',
      unit: 'hrs',
      step: 0.5,
      precision: 1,
      target: 8,
      direction: 'higher',
      color: '#3B82F6',
      createdAtMonth,
      order: 0,
    },
    {
      id: 'metric-water',
      name: 'Water',
      kind: 'number',
      unit: 'L',
      step: 0.25,
      precision: 1,
      target: 3,
      direction: 'higher',
      color: '#06B6D4',
      createdAtMonth,
      order: 1,
    },
    {
      id: 'metric-study',
      name: 'Study',
      kind: 'number',
      unit: 'hrs',
      step: 0.5,
      precision: 1,
      target: 6,
      direction: 'higher',
      color: '#F59E0B',
      createdAtMonth,
      order: 2,
    },
    {
      id: 'metric-exercise',
      name: 'Exercise',
      kind: 'number',
      unit: 'min',
      step: 5,
      precision: 0,
      target: 45,
      direction: 'higher',
      color: '#F06449',
      createdAtMonth,
      order: 3,
    },
    {
      id: 'metric-wakeup',
      name: 'Wake-up',
      kind: 'time',
      unit: '',
      step: 5,
      precision: 0,
      target: 390, // 06:30
      direction: 'lower',
      color: '#14B8A6',
      createdAtMonth,
      order: 4,
    },
  ];
}

export function createInitialState(monthKey?: MonthKey): TrackerStateV1 {
  const m = monthKey ?? toMonthKey(getTodayDateKey());
  return {
    version: 1,
    theme: 'light',
    timeFormat: '12h',
    joinedAtMonth: m,
    habits: createDefaultHabits(m),
    metrics: createDefaultMetrics(m),
    habitChecks: {},
    metricLogs: {},
    hasSampleData: false,
  };
}

/** Deterministic PRNG so sample data looks realistic and repeatable. */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Populate realistic sample entries for `monthKey` (up to today if current month)
 * AND the previous month so MoM deltas and area graphs immediately showcase trends.
 */
export function buildSampleData(
  state: TrackerStateV1,
  activeMonth: MonthKey
): TrackerStateV1 {
  const todayKey = getTodayDateKey();
  const prevMonth = shiftMonth(activeMonth, -1);
  const rand = mulberry32(20261224);

  const habits = state.habits.map((h) => ({
    ...h,
    createdAtMonth: h.createdAtMonth > prevMonth ? prevMonth : h.createdAtMonth,
  }));
  const metrics = state.metrics.map((m) => ({
    ...m,
    createdAtMonth: m.createdAtMonth > prevMonth ? prevMonth : m.createdAtMonth,
  }));

  const habitChecks: Record<DateKey, Record<string, true>> = { ...state.habitChecks };
  const metricLogs: Record<DateKey, Record<string, number>> = { ...state.metricLogs };

  for (const month of [prevMonth, activeMonth]) {
    const isPrev = month === prevMonth;
    const days = getMonthDays(month);
    for (let i = 0; i < days.length; i++) {
      const dayInfo = days[i]!;
      if (dayInfo.dateKey > todayKey) break;

      const wave = Math.sin(i * 0.42) * 0.14;
      const baseRate = (isPrev ? 0.68 : 0.78) + wave;
      const dayChecks: Record<string, true> = {};

      for (let hIdx = 0; hIdx < habits.length; hIdx++) {
        const habit = habits[hIdx]!;
        if (habit.archivedAtMonth && month >= habit.archivedAtMonth) continue;
        const bias = [0.16, 0.08, -0.05, 0.02, -0.1, 0.04, -0.02][hIdx % 7] ?? 0;
        const weekendPenalty = dayInfo.isWeekend && hIdx === 1 ? -0.12 : 0;
        if (rand() < Math.max(0.25, Math.min(0.96, baseRate + bias + weekendPenalty))) {
          dayChecks[habit.id] = true;
        }
      }
      if (Object.keys(dayChecks).length > 0) {
        habitChecks[dayInfo.dateKey] = dayChecks;
      }

      // Skip 1–2 metric entries to demonstrate honest null-gap handling
      const skipAllMetrics = rand() < 0.05;
      if (skipAllMetrics) continue;

      const dayMetrics: Record<string, number> = {};
      for (const m of metrics) {
        if (m.archivedAtMonth && month >= m.archivedAtMonth) continue;
        if (m.id === 'metric-sleep') {
          const val = 6.2 + rand() * 2.2 + Math.sin(i * 0.5) * 0.45 + (dayInfo.isWeekend ? 0.5 : 0);
          dayMetrics[m.id] = Math.round(Math.max(4.5, Math.min(9.5, val)) * 2) / 2;
        } else if (m.id === 'metric-water') {
          const val = 1.9 + rand() * 1.4 + Math.cos(i * 0.35) * 0.25;
          dayMetrics[m.id] = Math.round(Math.max(1.25, Math.min(4.0, val)) * 4) / 4;
        } else if (m.id === 'metric-study') {
          const val = (isPrev ? 3.8 : 4.6) + rand() * 2.6 + (dayInfo.isWeekend ? 1.0 : 0) + Math.sin(i * 0.45) * 0.7;
          dayMetrics[m.id] = Math.round(Math.max(1.0, Math.min(9.0, val)) * 2) / 2;
        } else if (m.id === 'metric-exercise') {
          if (rand() < 0.16) {
            dayMetrics[m.id] = 0;
          } else {
            const val = 25 + rand() * 45 + Math.sin(i * 0.3) * 10;
            dayMetrics[m.id] = Math.round(val / 5) * 5;
          }
        } else if (m.id === 'metric-wakeup') {
          const val = (isPrev ? 408 : 392) + (rand() - 0.45) * 65 + (dayInfo.isWeekend ? 38 : 0);
          dayMetrics[m.id] = Math.round(Math.max(330, Math.min(540, val)) / 5) * 5;
        } else if (m.kind === 'number') {
          const base = m.target ?? 10;
          const v = base * (0.65 + rand() * 0.55);
          dayMetrics[m.id] = Number(v.toFixed(m.precision));
        } else {
          const base = m.target ?? 420;
          dayMetrics[m.id] = Math.round((base + (rand() - 0.5) * 60) / 5) * 5;
        }
      }
      metricLogs[dayInfo.dateKey] = dayMetrics;
    }
  }

  return {
    ...state,
    habits,
    metrics,
    habitChecks,
    metricLogs,
    hasSampleData: true,
  };
}
