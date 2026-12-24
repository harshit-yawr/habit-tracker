import type { DateKey, Habit, Metric, MonthKey, TrackerStateV1 } from '../types/tracker';
import { getMonthDays, isValidDateKey, isValidMonthKey } from './dates';
import { formatMetricValue } from './time';
import { getHabitMonthStats, getMetricMonthStats, isHabitVisibleInMonth, isMetricVisibleInMonth } from './stats';

export const STORAGE_KEY = 'gridline:state:v1';

export interface StorageAdapter {
  load(): TrackerStateV1 | null;
  save(state: TrackerStateV1): void;
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isValidHabit(raw: unknown): raw is Habit {
  if (!isObject(raw)) return false;
  if (typeof raw.id !== 'string' || !raw.id) return false;
  if (typeof raw.name !== 'string' || !raw.name.trim()) return false;
  if (typeof raw.color !== 'string' || !raw.color) return false;
  if (typeof raw.weeklyGoal !== 'number' || raw.weeklyGoal < 1 || raw.weeklyGoal > 7) return false;
  if (typeof raw.createdAtMonth !== 'string' || !isValidMonthKey(raw.createdAtMonth)) return false;
  if (raw.archivedAtMonth !== undefined && (typeof raw.archivedAtMonth !== 'string' || !isValidMonthKey(raw.archivedAtMonth))) {
    return false;
  }
  if (typeof raw.order !== 'number' || !Number.isFinite(raw.order)) return false;
  return true;
}

function isValidMetric(raw: unknown): raw is Metric {
  if (!isObject(raw)) return false;
  if (typeof raw.id !== 'string' || !raw.id) return false;
  if (typeof raw.name !== 'string' || !raw.name.trim()) return false;
  if (raw.kind !== 'number' && raw.kind !== 'time') return false;
  if (typeof raw.unit !== 'string') return false;
  if (typeof raw.step !== 'number' || !Number.isFinite(raw.step) || raw.step <= 0) return false;
  if (typeof raw.precision !== 'number' || raw.precision < 0 || raw.precision > 4) return false;
  if (raw.target !== undefined && (typeof raw.target !== 'number' || !Number.isFinite(raw.target))) return false;
  if (raw.direction !== 'higher' && raw.direction !== 'lower') return false;
  if (typeof raw.color !== 'string' || !raw.color) return false;
  if (typeof raw.createdAtMonth !== 'string' || !isValidMonthKey(raw.createdAtMonth)) return false;
  if (raw.archivedAtMonth !== undefined && (typeof raw.archivedAtMonth !== 'string' || !isValidMonthKey(raw.archivedAtMonth))) {
    return false;
  }
  if (typeof raw.order !== 'number' || !Number.isFinite(raw.order)) return false;
  return true;
}

export function validateTrackerState(raw: unknown): TrackerStateV1 | null {
  if (!isObject(raw)) return null;
  if (raw.version !== 1) return null;
  if (raw.theme !== 'light' && raw.theme !== 'dark') return null;
  if (raw.timeFormat !== '12h' && raw.timeFormat !== '24h') return null;
  if (!Array.isArray(raw.habits) || !raw.habits.every(isValidHabit)) return null;
  if (!Array.isArray(raw.metrics) || !raw.metrics.every(isValidMetric)) return null;
  if (!isObject(raw.habitChecks) || !isObject(raw.metricLogs)) return null;

  const habitChecks: Record<DateKey, Record<string, true>> = {};
  for (const [dk, entry] of Object.entries(raw.habitChecks)) {
    if (!isValidDateKey(dk) || !isObject(entry)) return null;
    const cleanEntry: Record<string, true> = {};
    for (const [hid, checked] of Object.entries(entry)) {
      if (checked === true) cleanEntry[hid] = true;
    }
    if (Object.keys(cleanEntry).length > 0) habitChecks[dk] = cleanEntry;
  }

  const metricLogs: Record<DateKey, Record<string, number>> = {};
  for (const [dk, entry] of Object.entries(raw.metricLogs)) {
    if (!isValidDateKey(dk) || !isObject(entry)) return null;
    const cleanEntry: Record<string, number> = {};
    for (const [mid, val] of Object.entries(entry)) {
      if (typeof val === 'number' && Number.isFinite(val)) cleanEntry[mid] = val;
    }
    if (Object.keys(cleanEntry).length > 0) metricLogs[dk] = cleanEntry;
  }

  return {
    version: 1,
    theme: raw.theme,
    timeFormat: raw.timeFormat,
    joinedAtMonth:
      typeof raw.joinedAtMonth === 'string' && isValidMonthKey(raw.joinedAtMonth)
        ? raw.joinedAtMonth
        : undefined,
    habits: raw.habits,
    metrics: raw.metrics,
    habitChecks,
    metricLogs,
    lastExportedAt: typeof raw.lastExportedAt === 'string' ? raw.lastExportedAt : undefined,
    hasSampleData: raw.hasSampleData === true,
  };
}

export function createLocalStorageAdapter(key = STORAGE_KEY): StorageAdapter {
  return {
    load(): TrackerStateV1 | null {
      try {
        const raw = window.localStorage.getItem(key);
        if (!raw) return null;
        return validateTrackerState(JSON.parse(raw));
      } catch {
        return null;
      }
    },
    save(state: TrackerStateV1): void {
      try {
        window.localStorage.setItem(key, JSON.stringify(state));
      } catch {
        // Quota or private-mode restriction; handled silently without crashing UI.
      }
    },
  };
}

export function exportStateAsJson(state: TrackerStateV1): string {
  return JSON.stringify(state, null, 2);
}

export function parseImportedJson(
  jsonText: string
): { ok: true; state: TrackerStateV1 } | { ok: false; error: string } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonText);
  } catch {
    return { ok: false, error: 'File is not valid JSON.' };
  }
  const validated = validateTrackerState(parsed);
  if (!validated) {
    return { ok: false, error: 'Backup file schema is invalid or from an unsupported version.' };
  }
  return { ok: true, state: validated };
}

function escapeCsvCell(value: string): string {
  if (/[",\n\r]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

export function exportMonthAsCsv(
  state: TrackerStateV1,
  monthKey: MonthKey,
  todayKey: DateKey
): string {
  const days = getMonthDays(monthKey);
  const header = [
    'Type',
    'Name',
    'Unit / Goal',
    ...days.map((d) => `${d.day}`),
    'Summary',
  ];
  const rows: string[][] = [header];

  const habits = [...state.habits]
    .filter((h) => isHabitVisibleInMonth(h, monthKey, state.habitChecks))
    .sort((a, b) => a.order - b.order);

  for (const h of habits) {
    const s = getHabitMonthStats(h, monthKey, state.habitChecks, todayKey);
    rows.push([
      'Habit',
      h.name,
      h.weeklyGoal === 7 ? 'Daily' : `${h.weeklyGoal}d/wk`,
      ...days.map((d) => (state.habitChecks[d.dateKey]?.[h.id] ? '1' : '')),
      s.pct === null ? `${s.done}` : `${s.done}/${s.eligible} (${s.pct}%)`,
    ]);
  }

  const metrics = [...state.metrics]
    .filter((m) => isMetricVisibleInMonth(m, monthKey, state.metricLogs))
    .sort((a, b) => a.order - b.order);

  for (const m of metrics) {
    const s = getMetricMonthStats(m, monthKey, state.metricLogs);
    rows.push([
      'Metric',
      m.name,
      m.kind === 'time' ? 'time' : m.unit,
      ...days.map((d) => {
        const v = state.metricLogs[d.dateKey]?.[m.id];
        if (v === undefined) return '';
        return formatMetricValue(v, m, state.timeFormat, { includeUnit: false });
      }),
      s.avg === null ? '' : `avg ${formatMetricValue(s.avg, m, state.timeFormat)}`,
    ]);
  }

  return rows.map((row) => row.map(escapeCsvCell).join(',')).join('\r\n');
}

export function triggerFileDownload(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
