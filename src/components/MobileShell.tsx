import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Archive,
  ArrowDown,
  ArrowUp,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  FileSpreadsheet,
  Flame,
  Grid3X3,
  LineChart,
  Minus,
  Moon,
  MoreVertical,
  Pencil,
  Plus,
  Redo2,
  Sparkles,
  Sun,
  Trash2,
  Undo2,
  Upload,
} from 'lucide-react';
import type { DateKey, Habit, Metric, MonthKey } from '../types/tracker';
import {
  getMonthDays,
  getMonthLabel,
  getShortDateLabel,
  getShortMonthName,
  makeMonthKey,
  parseMonthKey,
  shiftDateKey,
  shiftMonth,
  toMonthKey,
} from '../lib/dates';
import type {
  DailyCompletionPoint,
  HabitChecksMap,
  HabitMonthStats,
  MetricChartPoint,
  MetricLogsMap,
  MetricMonthStats,
  MonthCompletionStats,
} from '../lib/stats';
import { isTargetMet } from '../lib/stats';
import { formatMetricValue, formatMinutesDisplay, parseTimeToMinutes } from '../lib/time';
import { COMPLETION_COLOR, hexToRgba } from '../constants/palette';
import type { SyncStatus } from '../lib/sync';
import { SyncBadge } from './SyncBadge';
import { KpiStrip } from './KpiStrip';
import { AnalyticsDeck } from './AnalyticsDeck';

type MobileTab = 'today' | 'trends' | 'sheet';

interface MobileShellProps {
  monthKey: MonthKey;
  todayKey: DateKey;
  todayMonthKey: MonthKey;
  minMonthKey: MonthKey;
  maxMonthKey: MonthKey;
  theme: 'light' | 'dark';
  timeFormat: '12h' | '24h';
  habits: Habit[];
  metrics: Metric[];
  habitChecks: HabitChecksMap;
  metricLogs: MetricLogsMap;
  habitStatsMap: Map<string, HabitMonthStats>;
  metricStatsMap: Map<string, MetricMonthStats>;
  dailyCompletionSeries: DailyCompletionPoint[];
  monthCompletion: MonthCompletionStats;
  metricCards: Array<{
    metric: Metric;
    series: MetricChartPoint[];
    stats: MetricMonthStats;
  }>;
  syncStatus: SyncStatus;
  hasSampleData: boolean;
  canUndo: boolean;
  canRedo: boolean;
  archivedCount: number;
  onOpenSync: () => void;
  onToggleTheme: () => void;
  onToggleTimeFormat: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onExportCsv: () => void;
  onExportJson: () => void;
  onImportJson: () => void;
  onOpenArchive: () => void;
  onClearMonth: () => void;
  onChangeMonth: (mk: MonthKey) => void;
  onToggleHabit: (habitId: string, dateKey: DateKey) => void;
  onSetMetricValue: (metricId: string, dateKey: DateKey, value: number | null) => void;
  onQuickAddHabit: (name: string) => void;
  onEditHabit: (habit: Habit) => void;
  onReorderHabits: (activeId: string, overId: string) => void;
  onOpenAddHabit: () => void;
  onOpenAddMetric: () => void;
  onEditMetric: (metric: Metric) => void;
  onReorderMetrics: (activeId: string, overId: string) => void;
  onLoadSample: () => void;
  onClearSample: () => void;
}

function haptic(ms = 10) {
  try {
    navigator.vibrate?.(ms);
  } catch {
    // Unsupported browser
  }
}

function getMetricPresets(metric: Metric): number[] {
  if (metric.id === 'metric-water' || metric.unit.toLowerCase() === 'l') return [1.5, 2, 2.5, 3, 3.5];
  if (metric.id === 'metric-sleep') return [6, 7, 7.5, 8, 8.5];
  if (metric.id === 'metric-study') return [2, 3, 4, 6, 8];
  if (metric.id === 'metric-exercise' || metric.unit === 'min') return [0, 20, 30, 45, 60];
  return [];
}

export function MobileShell({
  monthKey,
  todayKey,
  todayMonthKey,
  minMonthKey,
  maxMonthKey,
  theme,
  timeFormat,
  habits,
  metrics,
  habitChecks,
  metricLogs,
  habitStatsMap,
  metricStatsMap,
  dailyCompletionSeries,
  monthCompletion,
  metricCards,
  syncStatus,
  hasSampleData,
  canUndo,
  canRedo,
  archivedCount,
  onOpenSync,
  onToggleTheme,
  onToggleTimeFormat,
  onUndo,
  onRedo,
  onExportCsv,
  onExportJson,
  onImportJson,
  onOpenArchive,
  onClearMonth,
  onChangeMonth,
  onToggleHabit,
  onSetMetricValue,
  onQuickAddHabit,
  onEditHabit,
  onReorderHabits,
  onOpenAddHabit,
  onOpenAddMetric,
  onEditMetric,
  onReorderMetrics,
  onLoadSample,
  onClearSample,
}: MobileShellProps) {
  const [tab, setTab] = useState<MobileTab>('today');
  const [selectedDate, setSelectedDate] = useState<DateKey>(todayKey);
  const [quickHabitName, setQuickHabitName] = useState('');
  const [poppedHabitId, setPoppedHabitId] = useState<string | null>(null);
  const [reorderMode, setReorderMode] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [editingSheetCell, setEditingSheetCell] = useState<{
    metricId: string;
    dateKey: DateKey;
    draft: string;
  } | null>(null);

  const { year: activeYear, month: activeMonth } = parseMonthKey(monthKey);
  const { year: minYear } = parseMonthKey(minMonthKey);
  const { year: maxYear } = parseMonthKey(maxMonthKey);
  const canGoPrev = monthKey > minMonthKey;
  const canGoNext = monthKey < maxMonthKey;
  const minDateKey = `${minMonthKey}-01` as DateKey;
  const [pickerYear, setPickerYear] = useState(activeYear);
  const menuRef = useRef<HTMLDivElement>(null);
  const pickerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setPickerYear(activeYear);
  }, [activeYear]);

  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenuOpen(false);
      if (pickerRef.current && !pickerRef.current.contains(e.target as Node)) setPickerOpen(false);
    };
    window.addEventListener('mousedown', onDown);
    return () => window.removeEventListener('mousedown', onDown);
  }, []);

  // Rolling 7-day strip centered around selectedDate
  const stripDays = useMemo(() => {
    const start = shiftDateKey(selectedDate, -5);
    return Array.from({ length: 7 }, (_, i) => {
      const dk = shiftDateKey(start, i);
      const [y, m, d] = dk.split('-').map(Number);
      const dt = new Date(y!, (m ?? 1) - 1, d ?? 1);
      const weekday = ['S', 'M', 'T', 'W', 'T', 'F', 'S'][dt.getDay()] ?? '';
      let done = 0;
      for (const h of habits) {
        if (habitChecks[dk]?.[h.id]) done++;
      }
      const pct = habits.length > 0 ? Math.round((done / habits.length) * 100) : 0;
      return {
        dateKey: dk,
        day: d ?? 1,
        weekday,
        pct,
        done,
        isToday: dk === todayKey,
        isFuture: dk > todayKey,
        isBeforeJoin: dk < minDateKey,
      };
    });
  }, [selectedDate, habits, habitChecks, todayKey, minDateKey]);

  const seriesByDate = useMemo(() => {
    const map = new Map<DateKey, DailyCompletionPoint>();
    for (const p of dailyCompletionSeries) map.set(p.dateKey, p);
    return map;
  }, [dailyCompletionSeries]);

  const dayDoneCount = useMemo(() => {
    let done = 0;
    for (const h of habits) {
      if (habitChecks[selectedDate]?.[h.id]) done++;
    }
    return done;
  }, [habits, habitChecks, selectedDate]);

  const dayPct = habits.length > 0 ? Math.round((dayDoneCount / habits.length) * 100) : 0;
  const ringRadius = 24;
  const ringCirc = 2 * Math.PI * ringRadius;
  const ringOffset = ringCirc * (1 - dayPct / 100);

  const monthDays = useMemo(() => getMonthDays(monthKey), [monthKey]);
  const isEmpty = Object.keys(habitChecks).length === 0 && Object.keys(metricLogs).length === 0;

  const handleSelectDate = (dk: DateKey) => {
    if (dk > todayKey || dk < minDateKey) return;
    haptic(6);
    setSelectedDate(dk);
    const mk = toMonthKey(dk);
    if (mk !== monthKey) onChangeMonth(mk);
  };

  const handleHabitTap = (habitId: string) => {
    haptic(12);
    const wasChecked = Boolean(habitChecks[selectedDate]?.[habitId]);
    onToggleHabit(habitId, selectedDate);
    if (!wasChecked) {
      setPoppedHabitId(habitId);
      window.setTimeout(() => setPoppedHabitId((cur) => (cur === habitId ? null : cur)), 260);
    }
  };

  const handleAddHabitSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = quickHabitName.trim();
    if (!trimmed) return;
    haptic(8);
    onQuickAddHabit(trimmed);
    setQuickHabitName('');
  };

  const commitSheetCell = (metric: Metric) => {
    if (!editingSheetCell) return;
    const trimmed = editingSheetCell.draft.trim();
    if (!trimmed) {
      onSetMetricValue(metric.id, editingSheetCell.dateKey, null);
    } else if (metric.kind === 'time') {
      const mins = parseTimeToMinutes(trimmed);
      if (mins !== null) onSetMetricValue(metric.id, editingSheetCell.dateKey, mins);
    } else {
      const num = Number(trimmed);
      if (Number.isFinite(num) && num >= 0) {
        onSetMetricValue(
          metric.id,
          editingSheetCell.dateKey,
          metric.precision === 0 ? Math.round(num) : Number(num.toFixed(metric.precision))
        );
      }
    }
    setEditingSheetCell(null);
  };

  return (
    <div className="flex min-h-screen flex-col bg-[var(--bg-canvas)] pb-24 text-[var(--text-primary)]">
      {/* Slim sticky mobile header */}
      <header className="sticky top-0 z-30 border-b border-[var(--border-hairline)] bg-[var(--bg-canvas)]/92 px-3.5 py-2.5 backdrop-blur-md">
        <div className="flex items-center justify-between gap-2">
          <div className="relative flex items-center gap-2" ref={pickerRef}>
            <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[var(--accent)] text-white shadow-sm">
              <Check className="h-4 w-4 stroke-[2.8]" />
            </div>
            <button
              type="button"
              onClick={() => setPickerOpen((o) => !o)}
              className="text-left leading-tight"
            >
              <div className="text-[13.5px] font-semibold tracking-[-0.02em]">Gridline</div>
              <div className="text-[11px] font-medium text-[var(--text-muted)]">
                {getMonthLabel(monthKey)} ▾
              </div>
            </button>

            {pickerOpen && (
              <div
                className="absolute left-0 top-10 z-50 w-60 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-elevated)] p-3"
                style={{ boxShadow: 'var(--shadow-popover)' }}
              >
                <div className="mb-2 flex items-center justify-between">
                  <button
                    type="button"
                    disabled={pickerYear <= minYear}
                    onClick={() => setPickerYear((y) => y - 1)}
                    className="flex h-7 w-7 items-center justify-center rounded-md text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] disabled:opacity-30"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                  <span className="font-mono-num text-[13px] font-semibold">{pickerYear}</span>
                  <button
                    type="button"
                    disabled={pickerYear >= maxYear}
                    onClick={() => setPickerYear((y) => y + 1)}
                    className="flex h-7 w-7 items-center justify-center rounded-md text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] disabled:opacity-30"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>
                <div className="grid grid-cols-3 gap-1">
                  {Array.from({ length: 12 }, (_, idx) => {
                    const m = idx + 1;
                    const mk = makeMonthKey(pickerYear, m);
                    const isSelected = pickerYear === activeYear && m === activeMonth;
                    const isTodayM = mk === todayMonthKey;
                    const outOfRange = mk < minMonthKey || mk > maxMonthKey;
                    return (
                      <button
                        key={mk}
                        type="button"
                        disabled={outOfRange}
                        onClick={() => {
                          onChangeMonth(mk);
                          const days = getMonthDays(mk);
                          setSelectedDate(
                            mk === todayMonthKey ? todayKey : (days[0]?.dateKey ?? todayKey)
                          );
                          setPickerOpen(false);
                        }}
                        className={`h-8 rounded-md text-[12px] font-medium ${
                          outOfRange
                            ? 'cursor-not-allowed text-[var(--text-muted)] opacity-30'
                            : isSelected
                              ? 'bg-[var(--accent)] text-white'
                              : isTodayM
                                ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                                : 'text-[var(--text-secondary)]'
                        }`}
                      >
                        {getShortMonthName(m)}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          <div className="flex items-center gap-1">
            <SyncBadge status={syncStatus} compact onClick={onOpenSync} />

            <button
              type="button"
              onClick={onUndo}
              disabled={!canUndo}
              aria-label="Undo"
              className="flex h-8 w-8 items-center justify-center rounded-full border border-[var(--border-hairline)] bg-[var(--bg-sheet)] text-[var(--text-secondary)] disabled:opacity-30 active:scale-95"
            >
              <Undo2 className="h-3.5 w-3.5" />
            </button>

            <button
              type="button"
              onClick={onToggleTheme}
              aria-label="Toggle theme"
              className="flex h-8 w-8 items-center justify-center rounded-full border border-[var(--border-hairline)] bg-[var(--bg-sheet)] text-[var(--text-secondary)] active:scale-95"
            >
              {theme === 'light' ? <Moon className="h-3.5 w-3.5" /> : <Sun className="h-3.5 w-3.5" />}
            </button>

            <div className="relative" ref={menuRef}>
              <button
                type="button"
                onClick={() => setMenuOpen((o) => !o)}
                aria-label="More options"
                className="flex h-8 w-8 items-center justify-center rounded-full border border-[var(--border-hairline)] bg-[var(--bg-sheet)] text-[var(--text-secondary)] active:scale-95"
              >
                <MoreVertical className="h-3.5 w-3.5" />
              </button>

              {menuOpen && (
                <div
                  className="absolute right-0 top-10 z-50 w-56 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-elevated)] py-1.5 text-[12.5px]"
                  style={{ boxShadow: 'var(--shadow-popover)' }}
                >
                  <button
                    type="button"
                    onClick={() => {
                      onRedo();
                      setMenuOpen(false);
                    }}
                    disabled={!canRedo}
                    className="flex w-full items-center gap-2.5 px-3 py-2 text-left text-[var(--text-primary)] disabled:opacity-35"
                  >
                    <Redo2 className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                    Redo
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setReorderMode((r) => !r);
                      setMenuOpen(false);
                    }}
                    className="flex w-full items-center justify-between px-3 py-2 text-left text-[var(--text-primary)]"
                  >
                    <span className="flex items-center gap-2.5">
                      <ArrowUp className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                      Reorder rows
                    </span>
                    <span className="text-[10.5px] font-semibold text-[var(--accent)]">
                      {reorderMode ? 'ON' : 'OFF'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      onToggleTimeFormat();
                      setMenuOpen(false);
                    }}
                    className="flex w-full items-center justify-between px-3 py-2 text-left text-[var(--text-primary)]"
                  >
                    <span className="flex items-center gap-2.5">
                      <Clock className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                      Clock format
                    </span>
                    <span className="font-mono-num rounded bg-[var(--bg-subtle)] px-1.5 py-0.5 text-[10.5px]">
                      {timeFormat}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      onOpenArchive();
                      setMenuOpen(false);
                    }}
                    className="flex w-full items-center justify-between px-3 py-2 text-left text-[var(--text-primary)]"
                  >
                    <span className="flex items-center gap-2.5">
                      <Archive className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                      Archive & Backups
                    </span>
                    {archivedCount > 0 && (
                      <span className="font-mono-num rounded-full bg-[var(--bg-subtle)] px-1.5 py-0.5 text-[10.5px]">
                        {archivedCount}
                      </span>
                    )}
                  </button>

                  <div className="my-1 h-px bg-[var(--border-hairline)]" />

                  <button
                    type="button"
                    onClick={() => {
                      onExportCsv();
                      setMenuOpen(false);
                    }}
                    className="flex w-full items-center gap-2.5 px-3 py-2 text-left text-[var(--text-primary)]"
                  >
                    <FileSpreadsheet className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                    Export month CSV
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      onExportJson();
                      setMenuOpen(false);
                    }}
                    className="flex w-full items-center gap-2.5 px-3 py-2 text-left text-[var(--text-primary)]"
                  >
                    <Download className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                    Download JSON backup
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      onImportJson();
                      setMenuOpen(false);
                    }}
                    className="flex w-full items-center gap-2.5 px-3 py-2 text-left text-[var(--text-primary)]"
                  >
                    <Upload className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                    Restore from JSON
                  </button>

                  <div className="my-1 h-px bg-[var(--border-hairline)]" />

                  {hasSampleData ? (
                    <button
                      type="button"
                      onClick={() => {
                        onClearSample();
                        setMenuOpen(false);
                      }}
                      className="flex w-full items-center gap-2.5 px-3 py-2 text-left text-[var(--text-secondary)]"
                    >
                      <Sparkles className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                      Clear sample data
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        onLoadSample();
                        setMenuOpen(false);
                      }}
                      className="flex w-full items-center gap-2.5 px-3 py-2 text-left text-[var(--accent)]"
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                      Load sample month
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      onClearMonth();
                      setMenuOpen(false);
                    }}
                    className="flex w-full items-center gap-2.5 px-3 py-2 text-left text-[var(--danger)]"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Clear {getShortMonthName(activeMonth)} logs
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 px-4 pt-3.5">
        {tab === 'today' && (
          <div className="flex flex-col gap-4">
            {isEmpty && (
              <button
                type="button"
                onClick={onLoadSample}
                className="flex items-center justify-between rounded-xl border border-[var(--accent)]/30 bg-[var(--accent-soft)]/55 px-3.5 py-2.5 text-left text-[12px] font-medium text-[var(--text-primary)] active:scale-[0.99]"
              >
                <span className="flex items-center gap-2">
                  <Sparkles className="h-4 w-4 text-[var(--accent)]" />
                  Tap to load sample month & preview graphs
                </span>
                <ChevronRight className="h-4 w-4 text-[var(--accent)]" />
              </button>
            )}

            {hasSampleData && (
              <div className="flex items-center justify-between rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-sheet)] px-3.5 py-2 text-[11.5px] text-[var(--text-secondary)]">
                <span>Viewing sample preview</span>
                <button
                  type="button"
                  onClick={onClearSample}
                  className="font-semibold text-[var(--accent)]"
                >
                  Clear sample
                </button>
              </div>
            )}

            {reorderMode && (
              <div className="flex items-center justify-between rounded-xl border border-[var(--accent)]/30 bg-[var(--accent-soft)]/45 px-3.5 py-2 text-[12px]">
                <span>Use arrows to reorder habits & trackers</span>
                <button
                  type="button"
                  onClick={() => setReorderMode(false)}
                  className="font-semibold text-[var(--accent)]"
                >
                  Done
                </button>
              </div>
            )}

            {/* Interactive 7-day selector strip */}
            <div className="flex items-center justify-between gap-1 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-sheet)] p-1.5">
              {stripDays.map((d) => {
                const selected = d.dateKey === selectedDate;
                const locked = d.isFuture || d.isBeforeJoin;
                return (
                  <button
                    key={d.dateKey}
                    type="button"
                    disabled={locked}
                    onClick={() => handleSelectDate(d.dateKey)}
                    className={`flex flex-1 flex-col items-center gap-1 rounded-xl py-2 transition-all ${
                      locked
                        ? 'cursor-not-allowed opacity-30 text-[var(--text-muted)]'
                        : selected
                          ? 'bg-[var(--text-primary)] text-[var(--bg-canvas)] shadow-sm active:scale-95'
                          : d.isToday
                            ? 'bg-[var(--accent-soft)] text-[var(--accent)] active:scale-95'
                            : 'text-[var(--text-secondary)] active:scale-95'
                    }`}
                  >
                    <span className="text-[10px] font-medium opacity-75">{d.weekday}</span>
                    <span className="font-mono-num text-[13.5px] font-semibold leading-none">
                      {d.day}
                    </span>
                    <span
                      className="h-1.5 w-1.5 rounded-full transition-colors"
                      style={{
                        backgroundColor:
                          d.pct === 100
                            ? selected
                              ? '#34D399'
                              : '#10B981'
                            : d.pct > 0
                              ? hexToRgba(COMPLETION_COLOR, selected ? 0.7 : 0.45)
                              : 'transparent',
                      }}
                    />
                  </button>
                );
              })}
            </div>

            {/* Day Progress Ring Card */}
            <div className="flex items-center justify-between gap-4 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-sheet)] p-4">
              <div className="flex items-center gap-3.5">
                <div className="relative flex h-14 w-14 shrink-0 items-center justify-center">
                  <svg viewBox="0 0 60 60" className="h-14 w-14 -rotate-90">
                    <circle
                      cx="30"
                      cy="30"
                      r={ringRadius}
                      fill="none"
                      stroke="var(--bg-subtle)"
                      strokeWidth="5.5"
                    />
                    <circle
                      cx="30"
                      cy="30"
                      r={ringRadius}
                      fill="none"
                      stroke={COMPLETION_COLOR}
                      strokeWidth="5.5"
                      strokeLinecap="round"
                      strokeDasharray={ringCirc}
                      strokeDashoffset={ringOffset}
                      className="transition-all duration-300 ease-out"
                    />
                  </svg>
                  <span className="font-mono-num absolute text-[12px] font-bold text-[var(--text-primary)]">
                    {dayPct}%
                  </span>
                </div>

                <div>
                  <div className="text-[14.5px] font-semibold tracking-[-0.015em] text-[var(--text-primary)]">
                    {selectedDate === todayKey ? 'Today' : getShortDateLabel(selectedDate)}
                  </div>
                  <div className="mt-0.5 text-[12px] text-[var(--text-muted)]">
                    {dayPct === 100 && habits.length > 0
                      ? 'Every habit checked off!'
                      : `${dayDoneCount} of ${habits.length} habits done`}
                  </div>
                </div>
              </div>

              {selectedDate !== todayKey && (
                <button
                  type="button"
                  onClick={() => handleSelectDate(todayKey)}
                  className="rounded-full bg-[var(--accent-soft)] px-3 py-1 text-[11.5px] font-semibold text-[var(--accent)] active:scale-95"
                >
                  Today
                </button>
              )}
            </div>

            {/* Interactive Habit Check Cards */}
            <section className="flex flex-col gap-2">
              <div className="flex items-center justify-between px-1">
                <h2 className="text-[11.5px] font-semibold uppercase tracking-[0.07em] text-[var(--text-muted)]">
                  Habits
                </h2>
                <button
                  type="button"
                  onClick={onOpenAddHabit}
                  className="flex items-center gap-1 text-[12px] font-semibold text-[var(--accent)]"
                >
                  <Plus className="h-3.5 w-3.5" />
                  New
                </button>
              </div>

              {habits.map((habit, idx) => {
                const checked = Boolean(habitChecks[selectedDate]?.[habit.id]);
                const stats = habitStatsMap.get(habit.id);
                const isPopping = poppedHabitId === habit.id;

                return (
                  <div
                    key={habit.id}
                    className={`flex items-center gap-2.5 rounded-2xl border px-3.5 py-3 transition-all duration-150 ${
                      checked
                        ? 'border-transparent shadow-[0_1px_2px_rgba(0,0,0,0.04)]'
                        : 'border-[var(--border-hairline)] bg-[var(--bg-sheet)]'
                    } ${isPopping ? 'animate-cell-pop' : ''}`}
                    style={
                      checked
                        ? {
                            backgroundColor: hexToRgba(habit.color, theme === 'dark' ? 0.16 : 0.1),
                            borderColor: hexToRgba(habit.color, 0.35),
                          }
                        : undefined
                    }
                  >
                    <button
                      type="button"
                      onClick={() => handleHabitTap(habit.id)}
                      className="flex min-w-0 flex-1 items-center gap-3 text-left active:scale-[0.98]"
                    >
                      <span
                        className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-xl border-2 transition-all ${
                          checked ? 'border-transparent text-white shadow-sm' : 'bg-[var(--bg-canvas)]'
                        }`}
                        style={{
                          backgroundColor: checked ? habit.color : undefined,
                          borderColor: checked ? undefined : 'var(--border-checkbox)',
                        }}
                      >
                        {checked && <Check className="h-4 w-4 stroke-[3] animate-tick-draw" />}
                      </span>

                      <div className="min-w-0 flex-1">
                        <div className="truncate text-[14px] font-semibold tracking-[-0.01em] text-[var(--text-primary)]">
                          {habit.name}
                        </div>
                        <div className="mt-0.5 flex items-center gap-2 text-[11px] text-[var(--text-muted)]">
                          <span className="font-mono-num">
                            {stats?.pct !== null && stats?.pct !== undefined
                              ? `${stats.pct}% this month`
                              : `${stats?.done ?? 0} checked`}
                          </span>
                          {habit.weeklyGoal < 7 && (
                            <span className="font-mono-num rounded bg-[var(--bg-subtle)] px-1 text-[9.5px]">
                              {habit.weeklyGoal}d/w
                            </span>
                          )}
                          {stats && stats.streak >= 2 && (
                            <span className="font-mono-num flex items-center gap-0.5 font-semibold text-amber-600 dark:text-amber-400">
                              <Flame className="h-3 w-3 fill-current" />
                              {stats.streak}d
                            </span>
                          )}
                        </div>
                      </div>
                    </button>

                    {reorderMode ? (
                      <div className="flex shrink-0 items-center gap-0.5">
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => {
                            const prev = habits[idx - 1];
                            if (prev) onReorderHabits(habit.id, prev.id);
                          }}
                          className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-secondary)] disabled:opacity-25"
                          aria-label={`Move ${habit.name} up`}
                        >
                          <ArrowUp className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === habits.length - 1}
                          onClick={() => {
                            const next = habits[idx + 1];
                            if (next) onReorderHabits(habit.id, next.id);
                          }}
                          className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-secondary)] disabled:opacity-25"
                          aria-label={`Move ${habit.name} down`}
                        >
                          <ArrowDown className="h-4 w-4" />
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onEditHabit(habit)}
                        aria-label={`Edit ${habit.name}`}
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[var(--text-muted)] active:bg-[var(--bg-hover)]"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                );
              })}

              <form onSubmit={handleAddHabitSubmit} className="mt-0.5 flex gap-2">
                <input
                  type="text"
                  value={quickHabitName}
                  onChange={(e) => setQuickHabitName(e.target.value)}
                  placeholder="Quick add a habit..."
                  className="h-11 flex-1 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-sheet)] px-3.5 text-[13.5px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none focus:border-[var(--accent)]"
                />
                {quickHabitName.trim() && (
                  <button
                    type="submit"
                    className="h-11 rounded-xl bg-[var(--accent)] px-4 text-[13px] font-semibold text-white active:scale-95"
                  >
                    Add
                  </button>
                )}
              </form>
            </section>

            {/* Interactive Daily Tracker Quick-Controls */}
            <section className="flex flex-col gap-2.5 pt-1">
              <div className="flex items-center justify-between px-1">
                <h2 className="text-[11.5px] font-semibold uppercase tracking-[0.07em] text-[var(--text-muted)]">
                  Daily Trackers
                </h2>
                <button
                  type="button"
                  onClick={onOpenAddMetric}
                  className="flex items-center gap-1 text-[12px] font-semibold text-[var(--accent)]"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Metric
                </button>
              </div>

              {metrics.map((metric, idx) => {
                const value = metricLogs[selectedDate]?.[metric.id];
                const stats = metricStatsMap.get(metric.id);
                const met = value !== undefined ? isTargetMet(value, metric) : null;
                const presets = getMetricPresets(metric);
                const progressPct =
                  metric.kind === 'number' && metric.target && value !== undefined && metric.target > 0
                    ? Math.min(100, Math.round((value / metric.target) * 100))
                    : 0;

                return (
                  <div
                    key={metric.id}
                    className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-sheet)] p-3.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => onEditMetric(metric)}
                        className="flex min-w-0 items-center gap-2 text-left"
                      >
                        <span
                          className="h-2.5 w-2.5 shrink-0 rounded-full"
                          style={{ backgroundColor: metric.color }}
                        />
                        <span className="truncate text-[13.5px] font-semibold text-[var(--text-primary)]">
                          {metric.name}
                        </span>
                        {stats?.avg !== null && stats?.avg !== undefined && (
                          <span className="font-mono-num text-[11px] text-[var(--text-muted)]">
                            avg {formatMetricValue(stats.avg, metric, timeFormat)}
                          </span>
                        )}
                      </button>

                      <div className="flex items-center gap-1.5">
                        {reorderMode ? (
                          <>
                            <button
                              type="button"
                              disabled={idx === 0}
                              onClick={() => {
                                const prev = metrics[idx - 1];
                                if (prev) onReorderMetrics(metric.id, prev.id);
                              }}
                              className="flex h-7 w-7 items-center justify-center rounded-lg text-[var(--text-secondary)] disabled:opacity-25"
                            >
                              <ArrowUp className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={idx === metrics.length - 1}
                              onClick={() => {
                                const next = metrics[idx + 1];
                                if (next) onReorderMetrics(metric.id, next.id);
                              }}
                              className="flex h-7 w-7 items-center justify-center rounded-lg text-[var(--text-secondary)] disabled:opacity-25"
                            >
                              <ArrowDown className="h-3.5 w-3.5" />
                            </button>
                          </>
                        ) : (
                          <span
                            className="font-mono-num text-[15px] font-bold"
                            style={{ color: met ? metric.color : 'var(--text-primary)' }}
                          >
                            {value === undefined ? '—' : formatMetricValue(value, metric, timeFormat)}
                          </span>
                        )}
                      </div>
                    </div>

                    {metric.kind === 'time' ? (
                      <div className="mt-3 flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            haptic(6);
                            onSetMetricValue(
                              metric.id,
                              selectedDate,
                              Math.max(0, (value ?? metric.target ?? 390) - 15)
                            );
                          }}
                          className="flex h-10 items-center justify-center rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-3 text-[12px] font-semibold text-[var(--text-primary)] active:scale-95"
                        >
                          −15m
                        </button>

                        <label className="relative flex h-10 flex-1 items-center justify-center gap-2 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 text-[13.5px] font-semibold text-[var(--text-primary)]">
                          <Clock className="h-4 w-4 text-[var(--text-muted)]" />
                          <span className="font-mono-num">
                            {value === undefined
                              ? 'Pick time'
                              : formatMinutesDisplay(value, timeFormat)}
                          </span>
                          <input
                            type="time"
                            value={value === undefined ? '' : formatMinutesDisplay(value, '24h')}
                            onChange={(e) => {
                              const mins = parseTimeToMinutes(e.target.value);
                              if (mins !== null) {
                                haptic(8);
                                onSetMetricValue(metric.id, selectedDate, mins);
                              }
                            }}
                            className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                          />
                        </label>

                        <button
                          type="button"
                          onClick={() => {
                            haptic(6);
                            onSetMetricValue(
                              metric.id,
                              selectedDate,
                              Math.min(1439, (value ?? metric.target ?? 390) + 15)
                            );
                          }}
                          className="flex h-10 items-center justify-center rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-3 text-[12px] font-semibold text-[var(--text-primary)] active:scale-95"
                        >
                          +15m
                        </button>
                      </div>
                    ) : (
                      <>
                        {metric.target !== undefined && (
                          <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
                            <div
                              className="h-full rounded-full transition-all duration-200"
                              style={{
                                width: `${progressPct}%`,
                                backgroundColor: metric.color,
                              }}
                            />
                          </div>
                        )}

                        <div className="mt-3 flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              haptic(6);
                              const next = Math.max(
                                0,
                                Number(((value ?? 0) - metric.step).toFixed(metric.precision))
                              );
                              onSetMetricValue(metric.id, selectedDate, next);
                            }}
                            aria-label={`Decrease ${metric.name}`}
                            className="flex h-10 w-11 shrink-0 items-center justify-center rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-[var(--text-primary)] active:scale-95"
                          >
                            <Minus className="h-4 w-4" />
                          </button>

                          <div className="no-scrollbar flex flex-1 items-center gap-1.5 overflow-x-auto">
                            {presets.map((p) => {
                              const active = value === p;
                              return (
                                <button
                                  key={p}
                                  type="button"
                                  onClick={() => {
                                    haptic(8);
                                    onSetMetricValue(metric.id, selectedDate, p);
                                  }}
                                  className={`font-mono-num h-9 shrink-0 rounded-xl px-2.5 text-[12px] font-semibold transition-all active:scale-95 ${
                                    active
                                      ? 'text-white shadow-xs'
                                      : 'border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-secondary)]'
                                  }`}
                                  style={active ? { backgroundColor: metric.color } : undefined}
                                >
                                  {p}
                                </button>
                              );
                            })}
                            {presets.length === 0 && (
                              <input
                                type="number"
                                step={metric.step}
                                value={value ?? ''}
                                placeholder="0"
                                onChange={(e) => {
                                  if (!e.target.value.trim()) {
                                    onSetMetricValue(metric.id, selectedDate, null);
                                    return;
                                  }
                                  const num = Number(e.target.value);
                                  if (Number.isFinite(num) && num >= 0) {
                                    onSetMetricValue(metric.id, selectedDate, num);
                                  }
                                }}
                                className="font-mono-num h-9 w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 text-center text-[13px] font-semibold text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
                              />
                            )}
                          </div>

                          <button
                            type="button"
                            onClick={() => {
                              haptic(6);
                              const next = Number(((value ?? 0) + metric.step).toFixed(metric.precision));
                              onSetMetricValue(metric.id, selectedDate, next);
                            }}
                            aria-label={`Increase ${metric.name}`}
                            className="flex h-10 w-11 shrink-0 items-center justify-center rounded-xl text-white active:scale-95"
                            style={{ backgroundColor: metric.color }}
                          >
                            <Plus className="h-4 w-4" />
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                );
              })}
            </section>
          </div>
        )}

        {tab === 'trends' && (
          <div className="flex flex-col gap-3.5">
            <div className="flex items-center justify-between px-1">
              <button
                type="button"
                disabled={!canGoPrev}
                onClick={() => onChangeMonth(shiftMonth(monthKey, -1))}
                className="flex h-8 w-8 items-center justify-center rounded-full border border-[var(--border-hairline)] bg-[var(--bg-sheet)] disabled:opacity-30"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <span className="text-[14px] font-semibold">{getMonthLabel(monthKey)}</span>
              <button
                type="button"
                disabled={!canGoNext}
                onClick={() => onChangeMonth(shiftMonth(monthKey, 1))}
                className="flex h-8 w-8 items-center justify-center rounded-full border border-[var(--border-hairline)] bg-[var(--bg-sheet)] disabled:opacity-30"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>

            {/* Same live KPI strip with MTD completion & MoM deltas */}
            <KpiStrip
              monthKey={monthKey}
              todayMonthKey={todayMonthKey}
              timeFormat={timeFormat}
              completion={monthCompletion}
              metrics={metrics.map((metric) => ({
                metric,
                stats: metricStatsMap.get(metric.id) ?? {
                  avg: null,
                  min: null,
                  max: null,
                  total: null,
                  count: 0,
                  hitCount: 0,
                  hitRate: null,
                  prevAvg: null,
                  delta: null,
                },
              }))}
            />

            <AnalyticsDeck
              monthKey={monthKey}
              todayKey={todayKey}
              theme={theme}
              timeFormat={timeFormat}
              habits={habits}
              habitChecks={habitChecks}
              habitStatsMap={habitStatsMap}
              dailyCompletionSeries={dailyCompletionSeries}
              monthCompletion={monthCompletion}
              metricCards={metricCards}
              focusedMetricId={null}
              onHoverDateKey={() => {}}
              onJumpToMetricCell={(_mid, dk) => {
                setSelectedDate(dk);
                setTab('today');
              }}
              onJumpToHabitCell={(_hid, dk) => {
                setSelectedDate(dk);
                setTab('today');
              }}
              onEditMetric={onEditMetric}
            />
          </div>
        )}

        {tab === 'sheet' && (
          <div className="flex flex-col gap-3">
            <div className="flex items-center justify-between px-1">
              <button
                type="button"
                disabled={!canGoPrev}
                onClick={() => onChangeMonth(shiftMonth(monthKey, -1))}
                className="flex h-8 w-8 items-center justify-center rounded-full border border-[var(--border-hairline)] bg-[var(--bg-sheet)] disabled:opacity-30"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <span className="text-[14px] font-semibold">{getMonthLabel(monthKey)}</span>
              <button
                type="button"
                disabled={!canGoNext}
                onClick={() => onChangeMonth(shiftMonth(monthKey, 1))}
                className="flex h-8 w-8 items-center justify-center rounded-full border border-[var(--border-hairline)] bg-[var(--bg-sheet)] disabled:opacity-30"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>

            <div className="overflow-x-auto rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-sheet)]">
              <div className="min-w-fit">
                {/* Header */}
                <div className="flex border-b border-[var(--border-hairline)] bg-[var(--bg-subtle)]/60">
                  <div className="sticky left-0 z-10 w-36 shrink-0 border-r border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-3 py-2 text-[10.5px] font-semibold uppercase tracking-[0.06em] text-[var(--text-muted)]">
                    Habit / Metric
                  </div>
                  {monthDays.map((d) => (
                    <div
                      key={d.dateKey}
                      className={`font-mono-num flex w-10 shrink-0 items-center justify-center py-2 text-[11px] font-semibold ${
                        d.dateKey === todayKey
                          ? 'bg-[var(--bg-today-col)] text-[var(--accent)]'
                          : 'text-[var(--text-secondary)]'
                      }`}
                    >
                      {d.day}
                    </div>
                  ))}
                  <div className="flex w-16 shrink-0 items-center justify-end border-l border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-2 text-[10px] font-semibold uppercase tracking-[0.06em] text-[var(--text-muted)]">
                    Sum
                  </div>
                </div>

                {/* Habit rows */}
                {habits.map((h) => {
                  const s = habitStatsMap.get(h.id);
                  return (
                    <div key={h.id} className="flex border-b border-[var(--border-hairline)]">
                      <button
                        type="button"
                        onClick={() => onEditHabit(h)}
                        className="sticky left-0 z-10 flex w-36 shrink-0 items-center gap-2 border-r border-[var(--border-hairline)] bg-[var(--bg-sheet)] px-3 py-2 text-left"
                      >
                        <span
                          className="h-2 w-2 shrink-0 rounded-[2px]"
                          style={{ backgroundColor: h.color }}
                        />
                        <span className="truncate text-[12px] font-medium">{h.name}</span>
                      </button>
                      {monthDays.map((d) => {
                        const checked = Boolean(habitChecks[d.dateKey]?.[h.id]);
                        const isFuture = d.dateKey > todayKey;
                        return (
                          <button
                            key={d.dateKey}
                            type="button"
                            disabled={isFuture}
                            onClick={() => {
                              if (isFuture) return;
                              haptic(8);
                              onToggleHabit(h.id, d.dateKey);
                            }}
                            className={`flex h-9 w-10 shrink-0 items-center justify-center border-l border-[var(--border-hairline)]/60 ${
                              isFuture
                                ? 'cursor-not-allowed opacity-30'
                                : d.dateKey === todayKey
                                  ? 'bg-[var(--bg-today-col)]'
                                  : ''
                            }`}
                          >
                            <span
                              className="flex h-5 w-5 items-center justify-center rounded-[5px] border text-white"
                              style={{
                                backgroundColor: checked ? h.color : 'transparent',
                                borderColor: checked ? 'transparent' : 'var(--border-checkbox)',
                              }}
                            >
                              {checked && <Check className="h-3.5 w-3.5 stroke-[3]" />}
                            </span>
                          </button>
                        );
                      })}
                      <div className="font-mono-num flex w-16 shrink-0 items-center justify-end border-l border-[var(--border-hairline)] px-2 text-[11px] font-semibold text-[var(--text-secondary)]">
                        {s?.pct === null || s?.pct === undefined ? '—' : `${s.pct}%`}
                      </div>
                    </div>
                  );
                })}

                {/* Daily % Footer */}
                <div className="flex border-b border-[var(--border-hairline)] bg-[var(--bg-subtle)]/50">
                  <div className="sticky left-0 z-10 w-36 shrink-0 border-r border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[0.06em] text-[var(--text-muted)]">
                    Daily %
                  </div>
                  {monthDays.map((d) => {
                    const pct = seriesByDate.get(d.dateKey)?.pct ?? null;
                    return (
                      <div
                        key={d.dateKey}
                        className="font-mono-num flex w-10 shrink-0 items-center justify-center border-l border-[var(--border-hairline)]/60 py-1.5 text-[10px] font-semibold text-[var(--text-secondary)]"
                      >
                        {pct === null ? '·' : pct}
                      </div>
                    );
                  })}
                  <div className="font-mono-num flex w-16 shrink-0 items-center justify-end border-l border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-2 text-[11px] font-bold">
                    {monthCompletion.pct === null ? '—' : `${monthCompletion.pct}%`}
                  </div>
                </div>

                {/* Daily Tracker rows */}
                {metrics.map((m) => {
                  const s = metricStatsMap.get(m.id);
                  return (
                    <div
                      key={m.id}
                      className="flex border-b border-[var(--border-hairline)] last:border-b-0"
                    >
                      <button
                        type="button"
                        onClick={() => onEditMetric(m)}
                        className="sticky left-0 z-10 flex w-36 shrink-0 items-center gap-2 border-r border-[var(--border-hairline)] bg-[var(--bg-sheet)] px-3 py-2 text-left"
                      >
                        <span
                          className="h-2 w-2 shrink-0 rounded-full"
                          style={{ backgroundColor: m.color }}
                        />
                        <span className="truncate text-[12px] font-medium">{m.name}</span>
                      </button>
                      {monthDays.map((d) => {
                        const val = metricLogs[d.dateKey]?.[m.id];
                        const isFuture = d.dateKey > todayKey;
                        const isEditing =
                          !isFuture &&
                          editingSheetCell?.metricId === m.id &&
                          editingSheetCell.dateKey === d.dateKey;
                        return (
                          <div
                            key={d.dateKey}
                            onClick={() => {
                              if (isFuture) return;
                              if (!isEditing) {
                                setEditingSheetCell({
                                  metricId: m.id,
                                  dateKey: d.dateKey,
                                  draft:
                                    val === undefined
                                      ? ''
                                      : m.kind === 'time'
                                        ? formatMinutesDisplay(val, '24h')
                                        : String(val),
                                });
                              }
                            }}
                            className={`flex h-9 w-10 shrink-0 items-center justify-center border-l border-[var(--border-hairline)]/60 ${
                              isFuture
                                ? 'cursor-not-allowed opacity-30'
                                : d.dateKey === todayKey
                                  ? 'bg-[var(--bg-today-col)]'
                                  : ''
                            }`}
                          >
                            {isEditing ? (
                              <input
                                type="text"
                                autoFocus
                                value={editingSheetCell.draft}
                                onChange={(e) =>
                                  setEditingSheetCell({
                                    ...editingSheetCell,
                                    draft: e.target.value,
                                  })
                                }
                                onBlur={() => commitSheetCell(m)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') commitSheetCell(m);
                                  if (e.key === 'Escape') setEditingSheetCell(null);
                                }}
                                className="font-mono-num h-full w-full bg-[var(--bg-sheet)] px-0.5 text-center text-[10.5px] outline-2 outline-[var(--accent)]"
                              />
                            ) : (
                              <span className="font-mono-num text-[10.5px] font-medium text-[var(--text-secondary)]">
                                {val === undefined
                                  ? ''
                                  : formatMetricValue(val, m, timeFormat, {
                                      compact: true,
                                      includeUnit: false,
                                    })}
                              </span>
                            )}
                          </div>
                        );
                      })}
                      <div
                        className="font-mono-num flex w-16 shrink-0 items-center justify-end border-l border-[var(--border-hairline)] px-2 text-[10.5px] font-semibold"
                        style={{ color: s?.avg !== null && s?.avg !== undefined ? m.color : 'var(--text-muted)' }}
                      >
                        {s?.avg === null || s?.avg === undefined
                          ? '—'
                          : formatMetricValue(s.avg, m, timeFormat)}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
            <p className="px-1 text-[11px] text-[var(--text-muted)]">
              Scroll sideways for all {monthDays.length} days. Tap any box to tick or edit numbers & wake-up times directly.
            </p>
          </div>
        )}
      </main>

      {/* Floating translucent capsule bottom navigation dock */}
      <nav
        aria-label="Mobile navigation"
        className="fixed bottom-4 left-1/2 z-40 flex -translate-x-1/2 items-center gap-1 rounded-full border border-[var(--border-strong)]/80 bg-[var(--bg-elevated)]/92 p-1.5 backdrop-blur-lg"
        style={{ boxShadow: 'var(--shadow-popover)' }}
      >
        {(
          [
            { id: 'today', label: 'Today', Icon: Check },
            { id: 'trends', label: 'Trends', Icon: LineChart },
            { id: 'sheet', label: 'Sheet', Icon: Grid3X3 },
          ] as const
        ).map(({ id, label, Icon }) => {
          const active = tab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => {
                haptic(6);
                setTab(id);
              }}
              className={`flex h-9 items-center gap-1.5 rounded-full px-4 text-[12.5px] font-semibold transition-all active:scale-95 ${
                active
                  ? 'bg-[var(--text-primary)] text-[var(--bg-canvas)] shadow-sm'
                  : 'text-[var(--text-secondary)]'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
