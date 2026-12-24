import type { DateKey, Habit, Metric, MonthKey, TrackerStateV1 } from '../types/tracker';
import { baseClient, getSyncedClient } from './supabase';

export const PIN_STORAGE_KEY = 'gridline:pin:v1';

export type SyncStatus =
  | 'local'      // Not connected / locked
  | 'connecting' // Loading cloud state
  | 'synced'     // Connected & clean
  | 'syncing'    // Writing change
  | 'offline'    // Network offline
  | 'error';     // Network or DB error

export interface RemoteHabitRow {
  id: string;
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
  date_key: string;
  habit_id: string;
  checked: boolean;
}

export interface RemoteMetricLogRow {
  date_key: string;
  metric_id: string;
  value: number;
}

export interface RemotePreferencesRow {
  id: number;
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

export function toRemoteHabit(habit: Habit): RemoteHabitRow {
  return {
    id: habit.id,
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

export function toRemoteMetric(metric: Metric): RemoteMetricRow {
  return {
    id: metric.id,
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

/** Derive a deterministic channel suffix from the PIN using Web Crypto SHA-256. */
export async function deriveChannelId(pin: string): Promise<string> {
  const bytes = new TextEncoder().encode(`gridline-rt:${pin}`);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  const hex = Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  return `gridline-${hex.slice(0, 20)}`;
}

export async function checkPinConfigured(): Promise<boolean> {
  if (!baseClient) return false;
  const { data, error } = await baseClient.rpc('gridline_pin_status');
  if (error) throw error;
  return Boolean(data);
}

export async function setupRemotePin(pin: string): Promise<boolean> {
  if (!baseClient) return false;
  const { data, error } = await baseClient.rpc('gridline_setup_pin', { new_pin: pin });
  if (error) throw error;
  return Boolean(data);
}

export async function verifyRemotePin(pin: string): Promise<boolean> {
  if (!baseClient) return false;
  const { data, error } = await baseClient.rpc('gridline_verify_pin', { pin });
  if (error) throw error;
  return Boolean(data);
}

export async function changeRemotePin(oldPin: string, newPin: string): Promise<boolean> {
  if (!baseClient) return false;
  const { data, error } = await baseClient.rpc('gridline_change_pin', {
    old_pin: oldPin,
    new_pin: newPin,
  });
  if (error) throw error;
  return Boolean(data);
}

export async function fetchCloudState(pin: string): Promise<{
  hasCloudData: boolean;
  prefs: RemotePreferencesRow | null;
  habits: Habit[];
  metrics: Metric[];
  habitChecks: Record<DateKey, Record<string, true>>;
  metricLogs: Record<DateKey, Record<string, number>>;
}> {
  const client = getSyncedClient(pin);
  if (!client) throw new Error('Supabase is not configured.');

  const [prefsRes, habitsRes, metricsRes, checksRes, logsRes] = await Promise.all([
    client.from('gridline_preferences').select('*').eq('id', 1).maybeSingle(),
    client.from('gridline_habits').select('*').order('sort_order'),
    client.from('gridline_metrics').select('*').order('sort_order'),
    client.from('gridline_habit_checks').select('*'),
    client.from('gridline_metric_logs').select('*'),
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

export async function pushFullCloudState(pin: string, state: TrackerStateV1): Promise<void> {
  const client = getSyncedClient(pin);
  if (!client) return;
  const now = new Date().toISOString();

  await client.from('gridline_preferences').upsert({
    id: 1,
    theme: state.theme,
    time_format: state.timeFormat,
    updated_at: now,
  });

  if (state.habits.length > 0) {
    await client
      .from('gridline_habits')
      .upsert(state.habits.map((h) => ({ ...toRemoteHabit(h), updated_at: now })));
  }
  if (state.metrics.length > 0) {
    await client
      .from('gridline_metrics')
      .upsert(state.metrics.map((m) => ({ ...toRemoteMetric(m), updated_at: now })));
  }

  const checks: Array<RemoteCheckRow & { updated_at: string }> = [];
  for (const [dk, entry] of Object.entries(state.habitChecks)) {
    for (const [hid, checked] of Object.entries(entry)) {
      if (checked) checks.push({ date_key: dk, habit_id: hid, checked: true, updated_at: now });
    }
  }
  if (checks.length > 0) {
    await client.from('gridline_habit_checks').upsert(checks);
  }

  const logs: Array<RemoteMetricLogRow & { updated_at: string }> = [];
  for (const [dk, entry] of Object.entries(state.metricLogs)) {
    for (const [mid, val] of Object.entries(entry)) {
      if (typeof val === 'number' && Number.isFinite(val)) {
        logs.push({ date_key: dk, metric_id: mid, value: val, updated_at: now });
      }
    }
  }
  if (logs.length > 0) {
    await client.from('gridline_metric_logs').upsert(logs);
  }
}

export async function pushHabitCheckBatch(
  pin: string,
  entries: Array<{ habitId: string; dateKey: DateKey; checked: boolean }>
): Promise<void> {
  const client = getSyncedClient(pin);
  if (!client || entries.length === 0) return;
  const now = new Date().toISOString();

  const toUpsert = entries
    .filter((e) => e.checked)
    .map((e) => ({ date_key: e.dateKey, habit_id: e.habitId, checked: true, updated_at: now }));
  const toDelete = entries.filter((e) => !e.checked);

  if (toUpsert.length > 0) {
    const { error } = await client.from('gridline_habit_checks').upsert(toUpsert);
    if (error) throw error;
  }
  for (const d of toDelete) {
    const { error } = await client
      .from('gridline_habit_checks')
      .delete()
      .eq('date_key', d.dateKey)
      .eq('habit_id', d.habitId);
    if (error) throw error;
  }
}

export async function pushMetricLog(
  pin: string,
  metricId: string,
  dateKey: DateKey,
  value: number | null
): Promise<void> {
  const client = getSyncedClient(pin);
  if (!client) return;
  if (value === null) {
    const { error } = await client
      .from('gridline_metric_logs')
      .delete()
      .eq('date_key', dateKey)
      .eq('metric_id', metricId);
    if (error) throw error;
    return;
  }
  const { error } = await client.from('gridline_metric_logs').upsert({
    date_key: dateKey,
    metric_id: metricId,
    value,
    updated_at: new Date().toISOString(),
  });
  if (error) throw error;
}

export async function pushHabitRow(pin: string, habit: Habit): Promise<void> {
  const client = getSyncedClient(pin);
  if (!client) return;
  const { error } = await client
    .from('gridline_habits')
    .upsert({ ...toRemoteHabit(habit), updated_at: new Date().toISOString() });
  if (error) throw error;
}

export async function pushHabitsBatch(pin: string, habits: Habit[]): Promise<void> {
  const client = getSyncedClient(pin);
  if (!client || habits.length === 0) return;
  const now = new Date().toISOString();
  const { error } = await client
    .from('gridline_habits')
    .upsert(habits.map((h) => ({ ...toRemoteHabit(h), updated_at: now })));
  if (error) throw error;
}

export async function deleteHabitRow(pin: string, habitId: string): Promise<void> {
  const client = getSyncedClient(pin);
  if (!client) return;
  const [hRes, cRes] = await Promise.all([
    client.from('gridline_habits').delete().eq('id', habitId),
    client.from('gridline_habit_checks').delete().eq('habit_id', habitId),
  ]);
  if (hRes.error) throw hRes.error;
  if (cRes.error) throw cRes.error;
}

export async function pushMetricRow(pin: string, metric: Metric): Promise<void> {
  const client = getSyncedClient(pin);
  if (!client) return;
  const { error } = await client
    .from('gridline_metrics')
    .upsert({ ...toRemoteMetric(metric), updated_at: new Date().toISOString() });
  if (error) throw error;
}

export async function pushMetricsBatch(pin: string, metrics: Metric[]): Promise<void> {
  const client = getSyncedClient(pin);
  if (!client || metrics.length === 0) return;
  const now = new Date().toISOString();
  const { error } = await client
    .from('gridline_metrics')
    .upsert(metrics.map((m) => ({ ...toRemoteMetric(m), updated_at: now })));
  if (error) throw error;
}

export async function deleteMetricRow(pin: string, metricId: string): Promise<void> {
  const client = getSyncedClient(pin);
  if (!client) return;
  const [mRes, lRes] = await Promise.all([
    client.from('gridline_metrics').delete().eq('id', metricId),
    client.from('gridline_metric_logs').delete().eq('metric_id', metricId),
  ]);
  if (mRes.error) throw mRes.error;
  if (lRes.error) throw lRes.error;
}

export async function pushPreferences(
  pin: string,
  theme: 'light' | 'dark',
  timeFormat: '12h' | '24h'
): Promise<void> {
  const client = getSyncedClient(pin);
  if (!client) return;
  const { error } = await client.from('gridline_preferences').upsert({
    id: 1,
    theme,
    time_format: timeFormat,
    updated_at: new Date().toISOString(),
  });
  if (error) throw error;
}

export async function clearRemoteMonth(pin: string, dateKeys: DateKey[]): Promise<void> {
  const client = getSyncedClient(pin);
  if (!client || dateKeys.length === 0) return;
  const [cRes, lRes] = await Promise.all([
    client.from('gridline_habit_checks').delete().in('date_key', dateKeys),
    client.from('gridline_metric_logs').delete().in('date_key', dateKeys),
  ]);
  if (cRes.error) throw cRes.error;
  if (lRes.error) throw lRes.error;
}

export async function clearAllRemoteLogs(pin: string): Promise<void> {
  const client = getSyncedClient(pin);
  if (!client) return;
  const [cRes, lRes] = await Promise.all([
    client.from('gridline_habit_checks').delete().neq('date_key', ''),
    client.from('gridline_metric_logs').delete().neq('date_key', ''),
  ]);
  if (cRes.error) throw cRes.error;
  if (lRes.error) throw lRes.error;
}

export interface CloudBackupMeta {
  backedUpAt: string;
  habitCount: number;
  checkDayCount: number;
  metricDayCount: number;
}

/** Save a single full backup snapshot in Supabase (always replaces the previous backup). */
export async function saveCloudBackup(
  pin: string,
  state: TrackerStateV1
): Promise<CloudBackupMeta> {
  const client = getSyncedClient(pin);
  if (!client) throw new Error('Supabase is not configured.');
  const backedUpAt = new Date().toISOString();
  const habitCount = state.habits.length;
  const checkDayCount = Object.keys(state.habitChecks).length;
  const metricDayCount = Object.keys(state.metricLogs).length;

  const { error } = await client.from('gridline_backup').upsert({
    id: 1,
    snapshot: state,
    habit_count: habitCount,
    check_day_count: checkDayCount,
    metric_day_count: metricDayCount,
    backed_up_at: backedUpAt,
  });
  if (error) throw error;
  return { backedUpAt, habitCount, checkDayCount, metricDayCount };
}

export async function fetchCloudBackupMeta(pin: string): Promise<CloudBackupMeta | null> {
  const client = getSyncedClient(pin);
  if (!client) return null;
  const { data, error } = await client
    .from('gridline_backup')
    .select('backed_up_at, habit_count, check_day_count, metric_day_count')
    .eq('id', 1)
    .maybeSingle();
  if (error || !data) return null;
  return {
    backedUpAt: data.backed_up_at as string,
    habitCount: data.habit_count as number,
    checkDayCount: data.check_day_count as number,
    metricDayCount: data.metric_day_count as number,
  };
}

export async function fetchCloudBackupSnapshot(
  pin: string
): Promise<{ snapshot: unknown; meta: CloudBackupMeta } | null> {
  const client = getSyncedClient(pin);
  if (!client) throw new Error('Supabase is not configured.');
  const { data, error } = await client
    .from('gridline_backup')
    .select('snapshot, backed_up_at, habit_count, check_day_count, metric_day_count')
    .eq('id', 1)
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;
  return {
    snapshot: data.snapshot,
    meta: {
      backedUpAt: data.backed_up_at as string,
      habitCount: data.habit_count as number,
      checkDayCount: data.check_day_count as number,
      metricDayCount: data.metric_day_count as number,
    },
  };
}

/** Fully replace remote live tables with a restored state (deletes stale rows first). */
export async function replaceAllRemoteState(pin: string, state: TrackerStateV1): Promise<void> {
  const client = getSyncedClient(pin);
  if (!client) return;
  await Promise.all([
    client.from('gridline_habit_checks').delete().neq('date_key', ''),
    client.from('gridline_metric_logs').delete().neq('date_key', ''),
    client.from('gridline_habits').delete().neq('id', ''),
    client.from('gridline_metrics').delete().neq('id', ''),
  ]);
  await pushFullCloudState(pin, state);
}
