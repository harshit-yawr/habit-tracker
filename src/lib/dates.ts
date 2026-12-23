import type { DateKey, MonthKey } from '../types/tracker';

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;

const MONTH_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

const WEEKDAY_SINGLE = ['S', 'M', 'T', 'W', 'T', 'F', 'S'] as const;
const WEEKDAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

/** Format a local Date object as YYYY-MM-DD without UTC conversion (prevents IST day shift). */
export function formatDateKey(date: Date): DateKey {
  const y = date.getFullYear();
  const m = pad2(date.getMonth() + 1);
  const d = pad2(date.getDate());
  return `${y}-${m}-${d}` as DateKey;
}

export function getTodayDateKey(): DateKey {
  return formatDateKey(new Date());
}

export function toMonthKey(dateKey: DateKey): MonthKey {
  return dateKey.slice(0, 7) as MonthKey;
}

export function parseMonthKey(monthKey: MonthKey): { year: number; month: number } {
  const [yStr, mStr] = monthKey.split('-');
  return {
    year: Number(yStr),
    month: Number(mStr), // 1..12
  };
}

export function parseDateKey(dateKey: DateKey): { year: number; month: number; day: number } {
  const [yStr, mStr, dStr] = dateKey.split('-');
  return {
    year: Number(yStr),
    month: Number(mStr),
    day: Number(dStr),
  };
}

export function makeDateKey(year: number, month: number, day: number): DateKey {
  return `${year}-${pad2(month)}-${pad2(day)}` as DateKey;
}

export function makeMonthKey(year: number, month: number): MonthKey {
  return `${year}-${pad2(month)}` as MonthKey;
}

export function daysInMonth(monthKey: MonthKey): number {
  const { year, month } = parseMonthKey(monthKey);
  return new Date(year, month, 0).getDate();
}

export function shiftMonth(monthKey: MonthKey, delta: number): MonthKey {
  const { year, month } = parseMonthKey(monthKey);
  const d = new Date(year, month - 1 + delta, 1);
  return makeMonthKey(d.getFullYear(), d.getMonth() + 1);
}

export function shiftDateKey(dateKey: DateKey, deltaDays: number): DateKey {
  const { year, month, day } = parseDateKey(dateKey);
  const d = new Date(year, month - 1, day + deltaDays);
  return formatDateKey(d);
}

export function getMonthLabel(monthKey: MonthKey): string {
  const { year, month } = parseMonthKey(monthKey);
  return `${MONTH_NAMES[month - 1] ?? ''} ${year}`;
}

export function getShortMonthName(month: number): string {
  return MONTH_SHORT[month - 1] ?? '';
}

export function getShortDateLabel(dateKey: DateKey): string {
  const { month, day } = parseDateKey(dateKey);
  return `${MONTH_SHORT[month - 1] ?? ''} ${day}`;
}

export interface DayInfo {
  day: number;
  dateKey: DateKey;
  weekdayIndex: number;   // 0=Sun..6=Sat
  weekdaySingle: string;  // S M T W T F S
  weekdayShort: string;   // Sun Mon ...
  isWeekend: boolean;
  isStartOfWeek: boolean; // True on Monday (except day 1)
  weekIndex: number;      // 0-based Monday-aligned week index within the month
}

export function getMonthDays(monthKey: MonthKey): DayInfo[] {
  const { year, month } = parseMonthKey(monthKey);
  const count = daysInMonth(monthKey);
  const days: DayInfo[] = [];
  let weekIndex = 0;

  for (let day = 1; day <= count; day++) {
    const d = new Date(year, month - 1, day);
    const weekdayIndex = d.getDay();
    const isStartOfWeek = day > 1 && weekdayIndex === 1;
    if (isStartOfWeek) weekIndex++;

    days.push({
      day,
      dateKey: makeDateKey(year, month, day),
      weekdayIndex,
      weekdaySingle: WEEKDAY_SINGLE[weekdayIndex] ?? '',
      weekdayShort: WEEKDAY_SHORT[weekdayIndex] ?? '',
      isWeekend: weekdayIndex === 0 || weekdayIndex === 6,
      isStartOfWeek,
      weekIndex,
    });
  }
  return days;
}

export interface WeekGroup {
  weekIndex: number;
  label: string;
  days: DayInfo[];
}

export function getWeekGroups(days: DayInfo[]): WeekGroup[] {
  const map = new Map<number, DayInfo[]>();
  for (const d of days) {
    const list = map.get(d.weekIndex) ?? [];
    list.push(d);
    map.set(d.weekIndex, list);
  }
  return Array.from(map.entries()).map(([weekIndex, list]) => ({
    weekIndex,
    label: `W${weekIndex + 1}`,
    days: list,
  }));
}

/**
 * Number of elapsed days to include in completion % denominators:
 * - Past month: all days in month
 * - Current month: days 1..today
 * - Future month: 0
 */
export function getElapsedDaysInMonth(monthKey: MonthKey, todayKey: DateKey): number {
  const todayMonth = toMonthKey(todayKey);
  if (monthKey < todayMonth) return daysInMonth(monthKey);
  if (monthKey > todayMonth) return 0;
  return parseDateKey(todayKey).day;
}

export function isValidDateKey(value: string): value is DateKey {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const { year, month, day } = parseDateKey(value as DateKey);
  if (month < 1 || month > 12) return false;
  const maxDay = new Date(year, month, 0).getDate();
  return day >= 1 && day <= maxDay;
}

export function isValidMonthKey(value: string): value is MonthKey {
  if (!/^\d{4}-\d{2}$/.test(value)) return false;
  const { month } = parseMonthKey(value as MonthKey);
  return month >= 1 && month <= 12;
}
