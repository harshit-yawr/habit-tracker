import type { Metric } from '../types/tracker';

/**
 * Parse flexible wake-up / clock time strings into integer minutes since midnight (0..1439).
 * Accepts: "6:30", "06:30", "630", "0630", "6:30am", "630a", "7", "7p", "19:30", "12:00am", "12pm".
 */
export function parseTimeToMinutes(raw: string): number | null {
  const cleaned = raw.trim().toLowerCase().replace(/\s+/g, '');
  if (!cleaned) return null;

  const suffixMatch = cleaned.match(/^([0-9:]+)(am|pm|a|p)?$/);
  if (!suffixMatch) return null;

  const timePart = suffixMatch[1] ?? '';
  const suffix = suffixMatch[2];
  let hour: number;
  let minute: number;

  if (timePart.includes(':')) {
    const pieces = timePart.split(':');
    if (pieces.length !== 2) return null;
    const hStr = pieces[0] ?? '';
    const mStr = pieces[1] ?? '';
    if (!/^\d{1,2}$/.test(hStr) || !/^\d{1,2}$/.test(mStr)) return null;
    hour = Number(hStr);
    minute = Number(mStr);
  } else if (/^\d{1,2}$/.test(timePart)) {
    hour = Number(timePart);
    minute = 0;
  } else if (/^\d{3,4}$/.test(timePart)) {
    const hStr = timePart.slice(0, timePart.length - 2);
    const mStr = timePart.slice(-2);
    hour = Number(hStr);
    minute = Number(mStr);
  } else {
    return null;
  }

  if (minute < 0 || minute > 59) return null;

  if (suffix === 'am' || suffix === 'a') {
    if (hour < 1 || hour > 12) return null;
    if (hour === 12) hour = 0;
  } else if (suffix === 'pm' || suffix === 'p') {
    if (hour < 1 || hour > 12) return null;
    if (hour !== 12) hour += 12;
  } else if (hour < 0 || hour > 23) {
    return null;
  }

  return hour * 60 + minute;
}

/** Full readable time display for KPI strip, tooltips, and Y-axes. */
export function formatMinutesDisplay(minutes: number, format: '12h' | '24h' = '12h'): string {
  const clamped = ((Math.round(minutes) % 1440) + 1440) % 1440;
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  const mStr = String(m).padStart(2, '0');

  if (format === '24h') {
    return `${String(h).padStart(2, '0')}:${mStr}`;
  }
  const period = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${mStr} ${period}`;
}

/** Ultra-compact time representation for tight spreadsheet cells. */
export function formatMinutesCompact(minutes: number, format: '12h' | '24h' = '12h'): string {
  const clamped = ((Math.round(minutes) % 1440) + 1440) % 1440;
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  const mStr = String(m).padStart(2, '0');

  if (format === '24h') {
    return `${String(h).padStart(2, '0')}:${mStr}`;
  }
  if (h < 12) {
    const h12 = h === 0 ? 12 : h;
    return `${h12}:${mStr}${h === 0 ? 'a' : ''}`;
  }
  const h12 = h === 12 ? 12 : h - 12;
  return `${h12}:${mStr}p`;
}

/** Average clock time in minutes since midnight, rounded to nearest minute. */
export function averageMinutes(values: number[]): number | null {
  if (values.length === 0) return null;
  const sum = values.reduce((acc, v) => acc + v, 0);
  return Math.round(sum / values.length);
}

/** Format a numeric or time metric consistently for cells, KPIs, and tooltips. */
export function formatMetricValue(
  value: number,
  metric: Pick<Metric, 'kind' | 'unit' | 'precision'>,
  timeFormat: '12h' | '24h' = '12h',
  options?: { compact?: boolean; includeUnit?: boolean }
): string {
  if (metric.kind === 'time') {
    return options?.compact
      ? formatMinutesCompact(value, timeFormat)
      : formatMinutesDisplay(value, timeFormat);
  }
  const formattedNumber =
    metric.precision === 0
      ? String(Math.round(value))
      : Number(value.toFixed(metric.precision)).toString();

  if (options?.includeUnit === false || !metric.unit) {
    return formattedNumber;
  }
  const tightUnits = new Set(['h', 'hr', 'hrs', 'm', 'min', 'l', 'L', 'ml', 'g', 'kg', '%']);
  if (metric.unit === 'hrs' || metric.unit === 'hr') {
    return `${formattedNumber}h`;
  }
  if (metric.unit === 'min') {
    return `${formattedNumber}m`;
  }
  return tightUnits.has(metric.unit) ? `${formattedNumber}${metric.unit}` : `${formattedNumber} ${metric.unit}`;
}

/** Format a metric delta with explicit +/- sign. */
export function formatMetricDelta(
  delta: number,
  metric: Pick<Metric, 'kind' | 'unit' | 'precision'>
): string {
  const sign = delta > 0 ? '+' : '-';
  const abs = Math.abs(delta);
  if (metric.kind === 'time') {
    return `${sign}${Math.round(abs)}m`;
  }
  const rounded =
    metric.precision === 0 ? String(Math.round(abs)) : abs.toFixed(metric.precision).replace(/\.0+$/, '');
  if (metric.unit === 'hrs' || metric.unit === 'hr') return `${sign}${rounded}h`;
  if (metric.unit === 'min') return `${sign}${rounded}m`;
  return metric.unit ? `${sign}${rounded}${metric.unit}` : `${sign}${rounded}`;
}
