import type { DateKey, Habit, Metric, MonthKey, TrackerStateV1 } from '../types/tracker';
import { supabase } from './supabase';

export type SyncStatus =
  | 'local'      // Not configured or signed out
  | 'connecting' // Loading initial cloud state
  | 'synced'     // Live realtime connected & clean
  | 'syncing'    // Uploading local change
  | 'offline'    // Network offline (changes queued locally)
  | 'error';     // Auth/schema/network error

export interface RemoteHabitRow {
  id: string;
  user_id: string;
  name: string;
  color: string;
  weekly_goal: number;
  category: string | null;
  created_at_month: string;
  archived_at_month: string | null;
  sort_order: number;
}

export interface RemoteMetricRow {
  id: string;
  user_id: string;
  name: string;
  kind: 'number' | 'time';
  unit: string;
  step: number;
  precision: number;
  target: number | null;
  direction: 'higher' | 'lower';
  color: string;
  created_at_month: string;
  archived_at_month: string | null;
  sort_order: number;
}

export interface RemoteCheckRow {
  user_id: string;
  date_key: string;
  habit_id: string;
  checked: boolean;
}

export interface RemoteMetricLogRow {
  user_id: string;
  date_key: string;
  metric_id: string;
  value: number;
}

export interface RemotePreferencesRow {
  user_id: string;
  theme: 'light' | 'dark';
  time_format: '12h' | '24h';
}

export function fromRemoteHabit(row: RemoteHabitRow): Habit {
  return {
    id: row.id,
    name: row.name,
    color: row.color,
    weeklyGoal: row.weekly_goal,
    category: row.category ?? undefined,
    createdAtMonth: row.created_at_month as MonthKey,
    archivedAtMonth: (row.archived_at_month ?? undefined) as MonthKey | undefined,
    order: row.sort_order,
  };
}

export function toRemoteHabit(habit: Habit, userId: string): RemoteHabitRow {
  return {
    id: habit.id,
    user_id: userId,
    name: habit.name,
    color: habit.color,
    weekly_goal: habit.weeklyGoal,
    category: habit.category ?? null,
    created_at_month: habit.createdAtMonth,
    archived_at_month: habit.archivedAtMonth ?? null,
    sort_order: habit.order,
  };
}

export function fromRemoteMetric(row: RemoteMetricRow): Metric {
  return {
    id: row.id,
    name: row.name,
    kind: row.kind,
    unit: row.unit,
    step: row.step,
    precision: row.precision,
    target: row.target ?? undefined,
    direction: row.direction,
    color: row.color,
    createdAtMonth: row.created_at_month as MonthKey,
    archivedAtMonth: (row.archived_at_month ?? undefined) as MonthKey | undefined,
    order: row.sort_order,
  };
}

export function toRemoteMetric(metric: Metric, userId: string): RemoteMetricRow {
  return {
    id: metric.id,
    user_id: userId,
    name: metric.name,
    kind: metric.kind,
    unit: metric.unit,
    step: metric.step,
    precision: metric.precision,
    target: metric.target ?? null,
    direction: metric.direction,
    color: metric.color,
    created_at_month: metric.createdAtMonth,
    archived_at_month: metric.archivedAtMonth ?? null,
    sort_order: metric.order,
  };
}

export async function fetchCloudState(userId: string): Promise<{
  hasCloudData: boolean;
  prefs: RemotePreferencesRow | null;
  habits: Habit[];
  metrics: Metric[];
  habitChecks: Record<DateKey, Record<string, true>>;
  metricLogs: Record<DateKey, Record<string, number>>;
}> {
  if (!supabase) throw new Error('Supabase client is not configured.');

  const [prefsRes, habitsRes, metricsRes, checksRes, logsRes] = await Promise.all([
    supabase.from('gridline_preferences').select('*').eq('user_id', userId).maybeSingle(),
    supabase.from('gridline_habits').select('*').eq('user_id', userId).order('sort_order'),
    supabase.from('gridline_metrics').select('*').eq('user_id', userId).order('sort_order'),
    supabase.from('gridline_habit_checks').select('*').eq('user_id', userId),
    supabase.from('gridline_metric_logs').select('*').eq('user_id', userId),
  ]);

  if (prefsRes.error) throw prefsRes.error;
  if (habitsRes.error) throw habitsRes.error;
  if (metricsRes.error) throw metricsRes.error;
  if (checksRes.error) throw checksRes.error;
  if (logsRes.error) throw logsRes.error;

  const habits = ((habitsRes.data ?? []) as RemoteHabitRow[]).map(fromRemoteHabit);
  const metrics = ((metricsRes.data ?? []) as RemoteMetricRow[]).map(fromRemoteMetric);

  const habitChecks: Record<DateKey, Record<string, true>> = {};
  for (const row of (checksRes.data ?? []) as RemoteCheckRow[]) {
    if (!row.checked) continue;
    const dk = row.date_key as DateKey;
    habitChecks[dk] = { ...(habitChecks[dk] ?? {}), [row.habit_id]: true };
  }

  const metricLogs: Record<DateKey, Record<string, number>> = {};
  for (const row of (logsRes.data ?? []) as RemoteMetricLogRow[]) {
    const dk = row.date_key as DateKey;
    metricLogs[dk] = { ...(metricLogs[dk] ?? {}), [row.metric_id]: Number(row.value) };
  }

  const hasCloudData =
    Boolean(prefsRes.data) ||
    habits.length > 0 ||
    metrics.length > 0 ||
    Object.keys(habitChecks).length > 0 ||
    Object.keys(metricLogs).length > 0;

  return {
    hasCloudData,
    prefs: (prefsRes.data as RemotePreferencesRow | null) ?? null,
    habits,
    metrics,
    habitChecks,
    metricLogs,
  };
}

/** Upload a full local snapshot (used on first cloud sign-in or after import/restore). */
export async function pushFullCloudState(userId: string, state: TrackerStateV1): Promise<void> {
  if (!supabase) return;

  const prefsPayload: RemotePreferencesRow = {
    user_id: userId,
    theme: state.theme,
    time_format: state.timeFormat,
  };

  const habitsPayload = state.habits.map((h) => toRemoteHabit(h, userId));
  const metricsPayload = state.metrics.map((m) => toRemoteMetric(m, userId));

  const checksPayload: RemoteCheckRow[] = [];
  for (const [dk, entry] of Object.entries(state.habitChecks)) {
    for (const [hid, checked] of Object.entries(entry)) {
      if (checked) checksPayload.push({ user_id: userId, date_key: dk, habit_id: hid, checked: true });
    }
  }

  const logsPayload: RemoteMetricLogRow[] = [];
  for (const [dk, entry] of Object.entries(state.metricLogs)) {
    for (const [mid, val] of Object.entries(entry)) {
      if (typeof val === 'number' && Number.isFinite(val)) {
        logsPayload.push({ user_id: userId, date_key: dk, metric_id: mid, value: val });
      }
    }
  }

  const now = new Date().toISOString();

  await supabase.from('gridline_preferences').upsert({ ...prefsPayload, updated_at: now });
  if (habitsPayload.length > 0) {
    await supabase
      .from('gridline_habits')
      .upsert(habitsPayload.map((r) => ({ ...r, updated_at: now })));
  }
  if (metricsPayload.length > 0) {
    await supabase
      .from('gridline_metrics')
      .upsert(metricsPayload.map((r) => ({ ...r, updated_at: now })));
  }
  if (checksPayload.length > 0) {
    await supabase
      .from('gridline_habit_checks')
      .upsert(checksPayload.map((r) => ({ ...r, updated_at: now })));
  }
  if (logsPayload.length > 0) {
    await supabase
      .from('gridline_metric_logs')
      .upsert(logsPayload.map((r) => ({ ...r, updated_at: now })));
  }
}

export async function pushHabitCheckBatch(
  userId: string,
  entries: Array<{ habitId: string; dateKey: DateKey; checked: boolean }>
): Promise<void> {
  if (!supabase || entries.length === 0) return;
  const now = new Date().toISOString();
  const toUpsert = entries
    .filter((e) => e.checked)
    .map((e) => ({
      user_id: userId,
      date_key: e.dateKey,
      habit_id: e.habitId,
      checked: true,
      updated_at: now,
    }));
  const toDelete = entries.filter((e) => !e.checked);

  if (toUpsert.length > 0) {
    const { error } = await supabase.from('gridline_habit_checks').upsert(toUpsert);
    if (error) throw error;
  }
  for (const d of toDelete) {
    const { error } = await supabase
      .from('gridline_habit_checks')
      .delete()
      .eq('user_id', userId)
      .eq('date_key', d.dateKey)
      .eq('habit_id', d.habitId);
    if (error) throw error;
  }
}

export async function pushMetricLog(
  userId: string,
  metricId: string,
  dateKey: DateKey,
  value: number | null
): Promise<void> {
  if (!supabase) return;
  if (value === null) {
    const { error } = await supabase
      .from('gridline_metric_logs')
      .delete()
      .eq('user_id', userId)
      .eq('date_key', dateKey)
      .eq('metric_id', metricId);
    if (error) throw error;
    return;
  }
  const { error } = await supabase.from('gridline_metric_logs').upsert({
    user_id: userId,
    date_key: dateKey,
    metric_id: metricId,
    value,
    updated_at: new Date().toISOString(),
  });
  if (error) throw error;
}

export async function pushHabitRow(userId: string, habit: Habit): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase
    .from('gridline_habits')
    .upsert({ ...toRemoteHabit(habit, userId), updated_at: new Date().toISOString() });
  if (error) throw error;
}

export async function pushHabitsBatch(userId: string, habits: Habit[]): Promise<void> {
  if (!supabase || habits.length === 0) return;
  const now = new Date().toISOString();
  const { error } = await supabase
    .from('gridline_habits')
    .upsert(habits.map((h) => ({ ...toRemoteHabit(h, userId), updated_at: now })));
  if (error) throw error;
}

export async function deleteHabitRow(userId: string, habitId: string): Promise<void> {
  if (!supabase) return;
  const [hRes, cRes] = await Promise.all([
    supabase.from('gridline_habits').delete().eq('user_id', userId).eq('id', habitId),
    supabase.from('gridline_habit_checks').delete().eq('user_id', userId).eq('habit_id', habitId),
  ]);
  if (hRes.error) throw hRes.error;
  if (cRes.error) throw cRes.error;
}

export async function pushMetricRow(userId: string, metric: Metric): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase
    .from('gridline_metrics')
    .upsert({ ...toRemoteMetric(metric, userId), updated_at: new Date().toISOString() });
  if (error) throw error;
}

export async function pushMetricsBatch(userId: string, metrics: Metric[]): Promise<void> {
  if (!supabase || metrics.length === 0) return;
  const now = new Date().toISOString();
  const { error } = await supabase
    .from('gridline_metrics')
    .upsert(metrics.map((m) => ({ ...toRemoteMetric(m, userId), updated_at: now })));
  if (error) throw error;
}

export async function deleteMetricRow(userId: string, metricId: string): Promise<void> {
  if (!supabase) return;
  const [mRes, lRes] = await Promise.all([
    supabase.from('gridline_metrics').delete().eq('user_id', userId).eq('id', metricId),
    supabase.from('gridline_metric_logs').delete().eq('user_id', userId).eq('metric_id', metricId),
  ]);
  if (mRes.error) throw mRes.error;
  if (lRes.error) throw lRes.error;
}

export async function pushPreferences(
  userId: string,
  theme: 'light' | 'dark',
  timeFormat: '12h' | '24h'
): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase.from('gridline_preferences').upsert({
    user_id: userId,
    theme,
    time_format: timeFormat,
    updated_at: new Date().toISOString(),
  });
  if (error) throw error;
}

export async function clearRemoteMonth(userId: string, dateKeys: DateKey[]): Promise<void> {
  if (!supabase || dateKeys.length === 0) return;
  const [cRes, lRes] = await Promise.all([
    supabase
      .from('gridline_habit_checks')
      .delete()
      .eq('user_id', userId)
      .in('date_key', dateKeys),
    supabase
      .from('gridline_metric_logs')
      .delete()
      .eq('user_id', userId)
      .in('date_key', dateKeys),
  ]);
  if (cRes.error) throw cRes.error;
  if (lRes.error) throw lRes.error;
}

export async function clearAllRemoteLogs(userId: string): Promise<void> {
  if (!supabase) return;
  const [cRes, lRes] = await Promise.all([
    supabase.from('gridline_habit_checks').delete().eq('user_id', userId),
    supabase.from('gridline_metric_logs').delete().eq('user_id', userId),
  ]);
  if (cRes.error) throw cRes.error;
  if (lRes.error) throw lRes.error;
}
