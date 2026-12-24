import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  closestCenter,
  DndContext,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import type { ActiveCell, DateKey, Habit, Metric, MonthKey, ViewMode } from '../types/tracker';
import { getMonthDays, getWeekGroups } from '../lib/dates';
import type {
  DailyCompletionPoint,
  HabitChecksMap,
  HabitMonthStats,
  MetricLogsMap,
  MetricMonthStats,
} from '../lib/stats';
import { HabitRow } from './HabitRow';
import { AddHabitRow } from './AddHabitRow';
import { DailySummaryRow } from './DailySummaryRow';
import { MetricRow } from './MetricRow';

interface TrackerGridProps {
  monthKey: MonthKey;
  todayKey: DateKey;
  viewMode: ViewMode;
  selectedWeekIndex: number;
  timeFormat: '12h' | '24h';
  habits: Habit[];
  metrics: Metric[];
  habitChecks: HabitChecksMap;
  metricLogs: MetricLogsMap;
  habitStatsMap: Map<string, HabitMonthStats>;
  metricStatsMap: Map<string, MetricMonthStats>;
  dailyCompletionSeries: DailyCompletionPoint[];
  monthPct: number | null;
  highlightedDateKey: DateKey | null;
  pulsingCell: ActiveCell | null;
  activeCell: ActiveCell | null;
  onChangeActiveCell: (cell: ActiveCell | null) => void;
  onHoverDateKey: (dateKey: DateKey | null) => void;
  onChangeWeekIndex: (next: number) => void;
  onPaintBatch: (entries: Array<{ habitId: string; dateKey: DateKey; checked: boolean }>) => void;
  onSetMetricValue: (metricId: string, dateKey: DateKey, value: number | null) => void;
  onQuickAddHabit: (name: string) => void;
  onOpenAddMetric: () => void;
  onEditHabit: (habit: Habit) => void;
  onQuickRenameHabit: (habitId: string, name: string) => void;
  onEditMetric: (metric: Metric) => void;
  onReorderHabits: (activeId: string, overId: string) => void;
  onReorderMetrics: (activeId: string, overId: string) => void;
}

export function TrackerGrid({
  monthKey,
  todayKey,
  viewMode,
  selectedWeekIndex,
  timeFormat,
  habits,
  metrics,
  habitChecks,
  metricLogs,
  habitStatsMap,
  metricStatsMap,
  dailyCompletionSeries,
  monthPct,
  highlightedDateKey,
  pulsingCell,
  activeCell,
  onChangeActiveCell,
  onHoverDateKey,
  onChangeWeekIndex,
  onPaintBatch,
  onSetMetricValue,
  onQuickAddHabit,
  onOpenAddMetric,
  onEditHabit,
  onQuickRenameHabit,
  onEditMetric,
  onReorderHabits,
  onReorderMetrics,
}: TrackerGridProps) {
  const allMonthDays = useMemo(() => getMonthDays(monthKey), [monthKey]);
  const weekGroups = useMemo(() => getWeekGroups(allMonthDays), [allMonthDays]);

  const clampedWeekIndex = Math.min(Math.max(0, selectedWeekIndex), Math.max(0, weekGroups.length - 1));
  const visibleDays = useMemo(() => {
    if (viewMode === 'week') {
      return weekGroups[clampedWeekIndex]?.days ?? allMonthDays;
    }
    return allMonthDays;
  }, [viewMode, weekGroups, clampedWeekIndex, allMonthDays]);

  const visibleWeekGroups = useMemo(() => getWeekGroups(visibleDays), [visibleDays]);

  const seriesByDate = useMemo(() => {
    const map = new Map<DateKey, DailyCompletionPoint>();
    for (const p of dailyCompletionSeries) map.set(p.dateKey, p);
    return map;
  }, [dailyCompletionSeries]);

  const isWeekMode = viewMode === 'week';
  const gridTemplateColumns = isWeekMode
    ? `224px repeat(${visibleDays.length}, minmax(72px, 1fr)) 120px`
    : `216px repeat(${visibleDays.length}, minmax(30px, 1fr)) 106px`;

  // Inline metric editing state
  const [editingMetricCell, setEditingMetricCell] = useState<{
    metricId: string;
    dateKey: DateKey;
    initialText: string | null;
  } | null>(null);

  // Drag-paint state (refs avoid sluggish re-renders mid-stroke while batching into 1 Undo)
  const paintModeRef = useRef<boolean | null>(null);
  const paintBufferRef = useRef<Map<string, { habitId: string; dateKey: DateKey; checked: boolean }>>(
    new Map()
  );
  const [paintPreview, setPaintPreview] = useState<Map<string, boolean>>(new Map());

  const flushPaint = useCallback(() => {
    if (paintModeRef.current === null) return;
    const entries = Array.from(paintBufferRef.current.values());
    paintModeRef.current = null;
    paintBufferRef.current.clear();
    setPaintPreview(new Map());
    if (entries.length > 0) {
      onPaintBatch(entries);
    }
  }, [onPaintBatch]);

  useEffect(() => {
    window.addEventListener('pointerup', flushPaint);
    window.addEventListener('pointercancel', flushPaint);
    return () => {
      window.removeEventListener('pointerup', flushPaint);
      window.removeEventListener('pointercancel', flushPaint);
    };
  }, [flushPaint]);

  const handlePaintStart = useCallback(
    (habitId: string, dateKey: DateKey, targetChecked: boolean) => {
      if (dateKey > todayKey) return;
      setEditingMetricCell(null);
      paintModeRef.current = targetChecked;
      const key = `${habitId}:${dateKey}`;
      paintBufferRef.current.clear();
      paintBufferRef.current.set(key, { habitId, dateKey, checked: targetChecked });
      setPaintPreview(new Map([[key, targetChecked]]));
    },
    [todayKey]
  );

  const handlePaintEnter = useCallback(
    (habitId: string, dateKey: DateKey) => {
      if (dateKey > todayKey) return;
      const mode = paintModeRef.current;
      if (mode === null) return;
      const key = `${habitId}:${dateKey}`;
      if (paintBufferRef.current.get(key)?.checked === mode) return;
      paintBufferRef.current.set(key, { habitId, dateKey, checked: mode });
      setPaintPreview((prev) => {
        const next = new Map(prev);
        next.set(key, mode);
        return next;
      });
    },
    [todayKey]
  );

  const handleFocusHabitCell = useCallback(
    (habitId: string, dateKey: DateKey) => {
      onChangeActiveCell({ section: 'habit', id: habitId, dateKey });
    },
    [onChangeActiveCell]
  );

  const handleFocusMetricCell = useCallback(
    (metricId: string, dateKey: DateKey) => {
      onChangeActiveCell({ section: 'metric', id: metricId, dateKey });
    },
    [onChangeActiveCell]
  );

  const handleStartMetricEdit = useCallback(
    (metricId: string, dateKey: DateKey, initialText?: string) => {
      setEditingMetricCell({
        metricId,
        dateKey,
        initialText: initialText ?? null,
      });
    },
    []
  );

  // Unified row list for Arrow-key navigation across both sections
  const navRows = useMemo(
    () => [
      ...habits.map((h) => ({ section: 'habit' as const, id: h.id })),
      ...metrics.map((m) => ({ section: 'metric' as const, id: m.id })),
    ],
    [habits, metrics]
  );

  const moveFocus = useCallback(
    (dir: 'left' | 'right' | 'up' | 'down' | 'home' | 'end') => {
      if (navRows.length === 0 || visibleDays.length === 0) return;
      if (!activeCell) {
        const first = navRows[0]!;
        const fallbackDay = visibleDays.find((d) => d.dateKey === todayKey) ?? visibleDays[0]!;
        onChangeActiveCell({ section: first.section, id: first.id, dateKey: fallbackDay.dateKey });
        return;
      }

      const rowIdx = navRows.findIndex(
        (r) => r.section === activeCell.section && r.id === activeCell.id
      );
      const colIdx = visibleDays.findIndex((d) => d.dateKey === activeCell.dateKey);
      if (rowIdx < 0 || colIdx < 0) return;

      let nextRow = rowIdx;
      let nextCol = colIdx;

      if (dir === 'left') nextCol = Math.max(0, colIdx - 1);
      else if (dir === 'right') nextCol = Math.min(visibleDays.length - 1, colIdx + 1);
      else if (dir === 'up') nextRow = Math.max(0, rowIdx - 1);
      else if (dir === 'down') nextRow = Math.min(navRows.length - 1, rowIdx + 1);
      else if (dir === 'home') nextCol = 0;
      else if (dir === 'end') nextCol = visibleDays.length - 1;

      const targetRow = navRows[nextRow]!;
      const targetDay = visibleDays[nextCol]!;
      onChangeActiveCell({
        section: targetRow.section,
        id: targetRow.id,
        dateKey: targetDay.dateKey,
      });
    },
    [activeCell, navRows, visibleDays, todayKey, onChangeActiveCell]
  );

  const handleStopMetricEdit = useCallback(
    (moveDir?: 'next' | 'prev' | 'down' | 'up') => {
      setEditingMetricCell(null);
      if (moveDir === 'next') moveFocus('right');
      else if (moveDir === 'prev') moveFocus('left');
      else if (moveDir === 'down') moveFocus('down');
      else if (moveDir === 'up') moveFocus('up');
    },
    [moveFocus]
  );

  // Global keyboard handler for active cell navigation (ignored inside inputs/modals)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inEditable =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);
      if (inEditable || editingMetricCell || e.metaKey || e.ctrlKey || e.altKey) return;
      if (!activeCell) return;

      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        moveFocus('left');
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        moveFocus('right');
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        moveFocus('up');
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        moveFocus('down');
      } else if (e.key === 'Home') {
        e.preventDefault();
        moveFocus('home');
      } else if (e.key === 'End') {
        e.preventDefault();
        moveFocus('end');
      } else if (e.key === 'Tab') {
        e.preventDefault();
        moveFocus(e.shiftKey ? 'left' : 'right');
      } else if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        if (activeCell.dateKey > todayKey) return;
        if (activeCell.section === 'habit') {
          const isChecked = Boolean(habitChecks[activeCell.dateKey]?.[activeCell.id]);
          onPaintBatch([{ habitId: activeCell.id, dateKey: activeCell.dateKey, checked: !isChecked }]);
        } else {
          handleStartMetricEdit(activeCell.id, activeCell.dateKey);
        }
      } else if (e.key === 'Backspace' || e.key === 'Delete') {
        e.preventDefault();
        if (activeCell.dateKey > todayKey) return;
        if (activeCell.section === 'habit') {
          onPaintBatch([{ habitId: activeCell.id, dateKey: activeCell.dateKey, checked: false }]);
        } else {
          onSetMetricValue(activeCell.id, activeCell.dateKey, null);
        }
      } else if (activeCell.section === 'metric' && /^[0-9.:]$/.test(e.key)) {
        if (activeCell.dateKey > todayKey) return;
        e.preventDefault();
        handleStartMetricEdit(activeCell.id, activeCell.dateKey, e.key);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    activeCell,
    editingMetricCell,
    habitChecks,
    todayKey,
    moveFocus,
    onPaintBatch,
    onSetMetricValue,
    handleStartMetricEdit,
  ]);

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 4 },
    })
  );

  const onHabitDragEnd = useCallback(
    (e: DragEndEvent) => {
      if (e.over && e.active.id !== e.over.id) {
        onReorderHabits(String(e.active.id), String(e.over.id));
      }
    },
    [onReorderHabits]
  );

  const onMetricDragEnd = useCallback(
    (e: DragEndEvent) => {
      if (e.over && e.active.id !== e.over.id) {
        onReorderMetrics(String(e.active.id), String(e.over.id));
      }
    },
    [onReorderMetrics]
  );

  return (
    <section
      aria-label="Habit and metrics spreadsheet"
      className="overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-sheet)]"
      style={{ boxShadow: 'var(--shadow-sheet)' }}
    >
      {/* Week mode sub-navigation */}
      {isWeekMode && (
        <div className="flex items-center justify-between border-b border-[var(--border-hairline)] bg-[var(--bg-subtle)]/40 px-3 py-1.5">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={clampedWeekIndex <= 0}
              onClick={() => onChangeWeekIndex(clampedWeekIndex - 1)}
              className="flex h-6 w-6 items-center justify-center rounded border border-[var(--border-hairline)] bg-[var(--bg-sheet)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] disabled:opacity-35"
              aria-label="Previous week"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
            </button>
            <span className="font-mono-num px-2 text-[11.5px] font-semibold text-[var(--text-primary)]">
              Week {clampedWeekIndex + 1} of {weekGroups.length}
            </span>
            <button
              type="button"
              disabled={clampedWeekIndex >= weekGroups.length - 1}
              onClick={() => onChangeWeekIndex(clampedWeekIndex + 1)}
              className="flex h-6 w-6 items-center justify-center rounded border border-[var(--border-hairline)] bg-[var(--bg-sheet)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] disabled:opacity-35"
              aria-label="Next week"
            >
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
          <span className="text-[11px] text-[var(--text-muted)]">
            Showing {visibleDays[0]?.day}–{visibleDays[visibleDays.length - 1]?.day} · Drag across checkboxes to paint
          </span>
        </div>
      )}

      <div
        className="overflow-x-auto"
        onMouseLeave={() => onHoverDateKey(null)}
      >
        <div role="grid" className="min-w-fit">
          {/* Week group header row */}
          {!isWeekMode && (
            <div
              style={{ gridTemplateColumns }}
              className="grid bg-[var(--bg-subtle)]/40"
            >
              <div className="sticky left-0 z-10 flex h-[20px] items-center border-b border-r border-[var(--border-hairline)] bg-[var(--bg-subtle)]/80 px-3 pl-7">
                <span className="text-[9.5px] font-semibold uppercase tracking-[0.08em] text-[var(--text-muted)]">
                  Habits
                </span>
              </div>
              {visibleWeekGroups.map((wg) => (
                <div
                  key={wg.weekIndex}
                  style={{ gridColumn: `span ${wg.days.length} / span ${wg.days.length}` }}
                  className={`flex h-[20px] items-center justify-center border-b border-[var(--border-hairline)] text-[9.5px] font-semibold tracking-[0.08em] text-[var(--text-muted)] ${
                    wg.weekIndex > 0 ? 'border-l border-l-[var(--border-week)]' : ''
                  }`}
                >
                  {wg.label}
                </div>
              ))}
              <div className="sticky right-0 z-10 flex h-[20px] items-center justify-end border-b border-l border-[var(--border-hairline)] bg-[var(--bg-subtle)]/80 px-2.5">
                <span className="text-[9.5px] font-semibold uppercase tracking-[0.08em] text-[var(--text-muted)]">
                  Progress
                </span>
              </div>
            </div>
          )}

          {/* Day / Weekday header row */}
          <div
            style={{ gridTemplateColumns }}
            className="grid bg-[var(--bg-sheet)]"
          >
            <div className="sticky left-0 z-10 flex h-[40px] items-center justify-between border-b border-r border-[var(--border-strong)]/70 bg-[var(--bg-sheet)] px-3 pl-7">
              <span className="text-[11px] font-medium text-[var(--text-secondary)]">
                {isWeekMode ? `Week ${clampedWeekIndex + 1} Habits` : 'Daily Check-in'}
              </span>
              <span className="font-mono-num text-[10px] text-[var(--text-muted)]">
                {habits.length}
              </span>
            </div>

            {visibleDays.map((d) => {
              const isToday = d.dateKey === todayKey;
              const isHighlighted = highlightedDateKey === d.dateKey;
              return (
                <div
                  key={d.dateKey}
                  onMouseEnter={() => onHoverDateKey(d.dateKey)}
                  className={`flex h-[40px] flex-col items-center justify-center gap-0.5 border-b border-[var(--border-strong)]/70 select-none transition-colors ${
                    d.isStartOfWeek
                      ? 'border-l border-l-[var(--border-week)]'
                      : 'border-l border-l-[var(--border-hairline)]/60'
                  } ${
                    isHighlighted
                      ? 'bg-[var(--bg-col-highlight)]'
                      : isToday
                        ? 'bg-[var(--bg-today-col)]'
                        : d.isWeekend
                          ? 'bg-[var(--bg-weekend)]'
                          : ''
                  }`}
                >
                  <span
                    className={`text-[9.5px] font-medium leading-none ${
                      isToday
                        ? 'text-[var(--accent)] font-semibold'
                        : d.isWeekend
                          ? 'text-[var(--text-muted)]/80'
                          : 'text-[var(--text-muted)]'
                    }`}
                  >
                    {isWeekMode ? d.weekdayShort : d.weekdaySingle}
                  </span>
                  <span
                    className={`font-mono-num flex h-[18px] min-w-[18px] items-center justify-center rounded-full px-1 text-[10.5px] font-semibold leading-none ${
                      isToday
                        ? 'bg-[var(--bg-today-pill)] text-white'
                        : 'text-[var(--text-primary)]'
                    }`}
                  >
                    {d.day}
                  </span>
                </div>
              );
            })}

            <div className="sticky right-0 z-10 flex h-[40px] items-center justify-end border-b border-l border-[var(--border-strong)]/70 bg-[var(--bg-sheet)] px-2.5">
              <span className="text-[10.5px] font-medium text-[var(--text-muted)]">
                Done · Str
              </span>
            </div>
          </div>

          {/* Section A: Habit Checkbox Matrix */}
          <DndContext
            sensors={sensors}
            collisionDetection={closestCenter}
            onDragEnd={onHabitDragEnd}
          >
            <SortableContext
              items={habits.map((h) => h.id)}
              strategy={verticalListSortingStrategy}
            >
              {habits.map((habit) => {
                const dayChecks: Record<DateKey, boolean> = {};
                for (const d of visibleDays) {
                  const previewKey = `${habit.id}:${d.dateKey}`;
                  dayChecks[d.dateKey] = paintPreview.has(previewKey)
                    ? paintPreview.get(previewKey)!
                    : Boolean(habitChecks[d.dateKey]?.[habit.id]);
                }

                const stats = habitStatsMap.get(habit.id) ?? {
                  done: 0,
                  eligible: 0,
                  elapsedDays: 0,
                  pct: null,
                  streak: 0,
                  bestStreak: 0,
                };

                return (
                  <HabitRow
                    key={habit.id}
                    habit={habit}
                    days={visibleDays}
                    dayChecks={dayChecks}
                    stats={stats}
                    todayKey={todayKey}
                    focusedDateKey={
                      activeCell?.section === 'habit' && activeCell.id === habit.id
                        ? activeCell.dateKey
                        : null
                    }
                    pulsingDateKey={
                      pulsingCell?.section === 'habit' && pulsingCell.id === habit.id
                        ? pulsingCell.dateKey
                        : null
                    }
                    highlightedDateKey={highlightedDateKey}
                    isWeekMode={isWeekMode}
                    gridTemplateColumns={gridTemplateColumns}
                    onPaintStart={handlePaintStart}
                    onPaintEnter={handlePaintEnter}
                    onFocusCell={handleFocusHabitCell}
                    onEditHabit={onEditHabit}
                    onQuickRename={onQuickRenameHabit}
                  />
                );
              })}
            </SortableContext>
          </DndContext>

          <AddHabitRow
            gridTemplateColumns={gridTemplateColumns}
            colSpan={visibleDays.length}
            onQuickAdd={onQuickAddHabit}
          />

          <DailySummaryRow
            days={visibleDays}
            seriesByDate={seriesByDate}
            monthPct={monthPct}
            highlightedDateKey={highlightedDateKey}
            todayKey={todayKey}
            gridTemplateColumns={gridTemplateColumns}
          />

          {/* Section B Header: Daily Trackers (Numeric & Time) */}
          <div
            style={{ gridTemplateColumns }}
            className="grid bg-[var(--bg-subtle)]/35"
          >
            <div className="sticky left-0 z-10 flex h-[30px] items-center justify-between border-b border-r border-[var(--border-hairline)] bg-[var(--bg-subtle)]/80 px-3 pl-7">
              <span className="text-[10px] font-semibold uppercase tracking-[0.08em] text-[var(--text-muted)]">
                Daily Trackers
              </span>
              <span className="font-mono-num text-[10px] text-[var(--text-muted)]">
                {metrics.length}
              </span>
            </div>
            <div
              className="flex h-[30px] items-center justify-between border-b border-[var(--border-hairline)] px-3"
              style={{ gridColumn: `span ${visibleDays.length} / span ${visibleDays.length}` }}
            >
              <span className="text-[11px] text-[var(--text-muted)]">
                Click or type in any cell · Enter moves down · Tab moves right
              </span>
              <button
                type="button"
                onClick={onOpenAddMetric}
                className="flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--accent)]"
              >
                <Plus className="h-3 w-3" />
                Add metric
              </button>
            </div>
            <div className="sticky right-0 z-10 flex h-[30px] items-center justify-end border-b border-l border-[var(--border-hairline)] bg-[var(--bg-subtle)]/80 px-2.5">
              <span className="text-[9.5px] font-semibold uppercase tracking-[0.08em] text-[var(--text-muted)]">
                Monthly Avg
              </span>
            </div>
          </div>

          <DndContext
            sensors={sensors}
            collisionDetection={closestCenter}
            onDragEnd={onMetricDragEnd}
          >
            <SortableContext
              items={metrics.map((m) => m.id)}
              strategy={verticalListSortingStrategy}
            >
              {metrics.map((metric) => {
                const dayValues: Record<DateKey, number | undefined> = {};
                for (const d of visibleDays) {
                  dayValues[d.dateKey] = metricLogs[d.dateKey]?.[metric.id];
                }
                const stats = metricStatsMap.get(metric.id) ?? {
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

                return (
                  <MetricRow
                    key={metric.id}
                    metric={metric}
                    days={visibleDays}
                    dayValues={dayValues}
                    stats={stats}
                    timeFormat={timeFormat}
                    todayKey={todayKey}
                    focusedDateKey={
                      activeCell?.section === 'metric' && activeCell.id === metric.id
                        ? activeCell.dateKey
                        : null
                    }
                    editingDateKey={
                      editingMetricCell?.metricId === metric.id
                        ? editingMetricCell.dateKey
                        : null
                    }
                    pendingInitialText={
                      editingMetricCell?.metricId === metric.id
                        ? editingMetricCell.initialText
                        : null
                    }
                    pulsingDateKey={
                      pulsingCell?.section === 'metric' && pulsingCell.id === metric.id
                        ? pulsingCell.dateKey
                        : null
                    }
                    highlightedDateKey={highlightedDateKey}
                    isWeekMode={isWeekMode}
                    gridTemplateColumns={gridTemplateColumns}
                    onFocusCell={handleFocusMetricCell}
                    onStartEdit={handleStartMetricEdit}
                    onStopEdit={handleStopMetricEdit}
                    onSetValue={onSetMetricValue}
                    onEditMetric={onEditMetric}
                  />
                );
              })}
            </SortableContext>
          </DndContext>

          {metrics.length === 0 && (
            <div className="flex h-16 items-center justify-center gap-2 text-[12.5px] text-[var(--text-muted)]">
              No daily trackers in this month.
              <button
                type="button"
                onClick={onOpenAddMetric}
                className="font-medium text-[var(--accent)] hover:underline"
              >
                Add one
              </button>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
