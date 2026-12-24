export type DateKey = `${number}-${string}-${string}`; // Local YYYY-MM-DD
export type MonthKey = `${number}-${string}`;          // Local YYYY-MM

export interface Habit {
  id: string;
  name: string;
  color: string;
  weeklyGoal: number;          // 1..7 (default 7 = daily)
  category?: string;
  createdAtMonth: MonthKey;
  archivedAtMonth?: MonthKey;
  order: number;
}

export type MetricKind = 'number' | 'time';
export type MetricDirection = 'higher' | 'lower';

export interface Metric {
  id: string;
  name: string;
  kind: MetricKind;
  unit: string;                // e.g. 'hrs', 'L', 'ml', 'min', ''
  step: number;                // e.g. 0.5, 0.25, 5
  precision: number;           // decimals shown in averages/cells
  target?: number;             // numeric value, or minutes since midnight for kind === 'time'
  direction: MetricDirection;
  color: string;
  createdAtMonth: MonthKey;
  archivedAtMonth?: MonthKey;
  order: number;
}

export interface TrackerStateV1 {
  version: 1;
  theme: 'light' | 'dark';
  timeFormat: '12h' | '24h';
  joinedAtMonth?: MonthKey;
  habits: Habit[];
  metrics: Metric[];
  habitChecks: Record<DateKey, Record<string, true>>;
  metricLogs: Record<DateKey, Record<string, number>>;
  lastExportedAt?: string;
  hasSampleData?: boolean;
}

export type ViewMode = 'month' | 'week';

export type ActiveCell =
  | { section: 'habit'; id: string; dateKey: DateKey }
  | { section: 'metric'; id: string; dateKey: DateKey };

export interface ToastMessage {
  id: string;
  text: string;
  actionLabel?: string;
  onAction?: () => void;
}
