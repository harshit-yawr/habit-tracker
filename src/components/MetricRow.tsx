import { memo, useEffect, useRef, useState } from 'react';
import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { GripVertical, Pencil } from 'lucide-react';
import type { DateKey, Metric } from '../types/tracker';
import type { DayInfo } from '../lib/dates';
import type { MetricMonthStats } from '../lib/stats';
import { isTargetMet } from '../lib/stats';
import {
  formatMetricValue,
  formatMinutesDisplay,
  parseTimeToMinutes,
} from '../lib/time';
import { hexToRgba } from '../constants/palette';

interface MetricRowProps {
  metric: Metric;
  days: DayInfo[];
  dayValues: Record<DateKey, number | undefined>;
  stats: MetricMonthStats;
  timeFormat: '12h' | '24h';
  todayKey: DateKey;
  focusedDateKey: DateKey | null;
  editingDateKey: DateKey | null;
  pendingInitialText: string | null;
  pulsingDateKey: DateKey | null;
  highlightedDateKey: DateKey | null;
  isWeekMode: boolean;
  gridTemplateColumns: string;
  onFocusCell: (metricId: string, dateKey: DateKey) => void;
  onStartEdit: (metricId: string, dateKey: DateKey, initialText?: string) => void;
  onStopEdit: (moveDir?: 'next' | 'prev' | 'down' | 'up') => void;
  onSetValue: (metricId: string, dateKey: DateKey, value: number | null) => void;
  onEditMetric: (metric: Metric) => void;
}

export const MetricRow = memo(function MetricRow({
  metric,
  days,
  dayValues,
  stats,
  timeFormat,
  todayKey,
  focusedDateKey,
  editingDateKey,
  pendingInitialText,
  pulsingDateKey,
  highlightedDateKey,
  isWeekMode,
  gridTemplateColumns,
  onFocusCell,
  onStartEdit,
  onStopEdit,
  onSetValue,
  onEditMetric,
}: MetricRowProps) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: metric.id });

  const [draft, setDraft] = useState('');
  const [invalidFlash, setInvalidFlash] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!editingDateKey) return;
    if (pendingInitialText !== null) {
      setDraft(pendingInitialText);
    } else {
      const existing = dayValues[editingDateKey];
      if (existing === undefined) {
        setDraft('');
      } else if (metric.kind === 'time') {
        setDraft(formatMinutesDisplay(existing, '24h'));
      } else {
        setDraft(String(existing));
      }
    }
    setInvalidFlash(false);
    requestAnimationFrame(() => {
      const el = inputRef.current;
      if (!el) return;
      el.focus();
      if (pendingInitialText !== null) {
        el.setSelectionRange(el.value.length, el.value.length);
      } else {
        el.select();
      }
    });
  }, [editingDateKey, pendingInitialText, metric.kind, dayValues]);

  const commitValue = (moveDir?: 'next' | 'prev' | 'down' | 'up') => {
    if (!editingDateKey) return;
    const trimmed = draft.trim();
    if (!trimmed) {
      onSetValue(metric.id, editingDateKey, null);
      onStopEdit(moveDir);
      return;
    }

    if (metric.kind === 'time') {
      const mins = parseTimeToMinutes(trimmed);
      if (mins === null) {
        setInvalidFlash(true);
        return;
      }
      onSetValue(metric.id, editingDateKey, mins);
      onStopEdit(moveDir);
      return;
    }

    const parsed = Number(trimmed);
    if (!Number.isFinite(parsed) || parsed < 0) {
      setInvalidFlash(true);
      return;
    }
    const clean =
      metric.precision === 0
        ? Math.round(parsed)
        : Number(parsed.toFixed(metric.precision));
    onSetValue(metric.id, editingDateKey, clean);
    onStopEdit(moveDir);
  };

  const summaryTitle =
    stats.avg === null
      ? `${metric.name} · No entries logged yet`
      : [
          `Avg: ${formatMetricValue(stats.avg, metric, timeFormat)}`,
          stats.min !== null ? `Min: ${formatMetricValue(stats.min, metric, timeFormat)}` : '',
          stats.max !== null ? `Max: ${formatMetricValue(stats.max, metric, timeFormat)}` : '',
          stats.total !== null ? `Total: ${formatMetricValue(stats.total, metric, timeFormat)}` : '',
          stats.hitRate !== null ? `Target hit: ${stats.hitCount}/${stats.count} (${stats.hitRate}%)` : '',
        ]
          .filter(Boolean)
          .join(' · ');

  const style = {
    gridTemplateColumns,
    transform: CSS.Transform.toString(transform),
    transition,
    zIndex: isDragging ? 20 : undefined,
    opacity: isDragging ? 0.92 : undefined,
  };

  return (
    <div
      ref={setNodeRef}
      role="row"
      style={style}
      className={`group/row grid bg-[var(--bg-sheet)] transition-colors hover:bg-[var(--bg-crosshair)] ${
        isDragging ? 'shadow-[var(--shadow-popover)] ring-1 ring-[var(--accent)]/40' : ''
      }`}
    >
      {/* Sticky left metric label */}
      <div className="sticky left-0 z-10 flex h-[34px] items-center gap-1.5 border-b border-r border-[var(--border-hairline)] bg-[var(--bg-sheet)] px-2 group-hover/row:bg-[var(--bg-subtle)]/55">
        <button
          type="button"
          {...attributes}
          {...listeners}
          tabIndex={-1}
          aria-label={`Reorder ${metric.name}`}
          className="flex h-5 w-4 shrink-0 cursor-grab items-center justify-center rounded text-[var(--text-muted)] opacity-0 transition-opacity hover:text-[var(--text-primary)] group-hover/row:opacity-65 active:cursor-grabbing"
        >
          <GripVertical className="h-3.5 w-3.5" />
        </button>

        <span
          className="h-2.5 w-2.5 shrink-0 rounded-full"
          style={{ backgroundColor: metric.color }}
        />

        <span className="min-w-0 flex-1 truncate text-[12.5px] font-medium text-[var(--text-primary)]">
          {metric.name}
        </span>

        <span className="font-mono-num shrink-0 rounded bg-[var(--bg-subtle)] px-1.5 py-px text-[10px] text-[var(--text-muted)]">
          {metric.kind === 'time' ? 'time' : metric.unit || '#'}
        </span>

        <button
          type="button"
          tabIndex={-1}
          onClick={() => onEditMetric(metric)}
          title={`Edit ${metric.name}`}
          aria-label={`Edit ${metric.name}`}
          className="flex h-6 w-6 shrink-0 items-center justify-center rounded text-[var(--text-muted)] opacity-0 transition-all hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] group-hover/row:opacity-100"
        >
          <Pencil className="h-3 w-3" />
        </button>
      </div>

      {/* Numeric / Time spreadsheet cells */}
      {days.map((d) => {
        const value = dayValues[d.dateKey];
        const isEditing = editingDateKey === d.dateKey;
        const isFocused = focusedDateKey === d.dateKey;
        const isPulsing = pulsingDateKey === d.dateKey;
        const isHighlighted = highlightedDateKey === d.dateKey;
        const isToday = d.dateKey === todayKey;
        const isFuture = d.dateKey > todayKey;
        const met = value !== undefined ? isTargetMet(value, metric) : null;

        const bgClass = isHighlighted
          ? 'bg-[var(--bg-col-highlight)]'
          : isToday
            ? 'bg-[var(--bg-today-col)]'
            : d.isWeekend
              ? 'bg-[var(--bg-weekend)]'
              : '';

        return (
          <div
            key={d.dateKey}
            role="gridcell"
            aria-selected={isFocused}
            aria-disabled={isFuture}
            data-cell-id={`metric:${metric.id}:${d.dateKey}`}
            title={isFuture ? `${d.dateKey} (future date locked)` : undefined}
            onClick={() => {
              if (isFuture) return;
              onFocusCell(metric.id, d.dateKey);
              if (!isEditing) onStartEdit(metric.id, d.dateKey);
            }}
            className={`relative flex h-[34px] items-center justify-center border-b border-[var(--border-hairline)] transition-colors ${bgClass} ${
              d.isStartOfWeek ? 'border-l border-l-[var(--border-week)]' : 'border-l border-l-[var(--border-hairline)]/60'
            } ${isFocused && !isEditing ? 'focus-cell' : ''} ${isPulsing ? 'animate-cell-pulse z-10' : ''} ${
              isFuture
                ? 'cursor-not-allowed opacity-35'
                : 'cursor-text hover:bg-[var(--bg-cell-empty-hover)]'
            }`}
          >
            {isEditing ? (
              <input
                ref={inputRef}
                type="text"
                inputMode={metric.kind === 'time' ? 'text' : 'decimal'}
                value={draft}
                placeholder={metric.kind === 'time' ? '6:30' : ''}
                onChange={(e) => {
                  setDraft(e.target.value);
                  if (invalidFlash) setInvalidFlash(false);
                }}
                onBlur={() => commitValue()}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    commitValue(e.shiftKey ? 'up' : 'down');
                  } else if (e.key === 'Tab') {
                    e.preventDefault();
                    commitValue(e.shiftKey ? 'prev' : 'next');
                  } else if (e.key === 'Escape') {
                    e.preventDefault();
                    onStopEdit();
                  }
                }}
                className={`font-mono-num h-full w-full bg-[var(--bg-sheet)] px-0.5 text-center text-[11px] font-medium text-[var(--text-primary)] outline-2 -outline-offset-2 ${
                  invalidFlash ? 'outline-[var(--danger)]' : 'outline-[var(--accent)]'
                }`}
              />
            ) : (
              <>
                <span
                  title={
                    value !== undefined
                      ? `${metric.name} on ${d.dateKey}: ${formatMetricValue(value, metric, timeFormat)}`
                      : `Click to log ${metric.name} on ${d.dateKey}`
                  }
                  className={`font-mono-num truncate px-0.5 leading-none ${
                    isWeekMode ? 'text-[12px]' : metric.kind === 'time' ? 'text-[9.5px]' : 'text-[10.5px]'
                  } ${
                    value === undefined
                      ? 'text-transparent'
                      : met === true
                        ? 'font-semibold text-[var(--text-primary)]'
                        : 'font-medium text-[var(--text-secondary)]'
                  }`}
                >
                  {value === undefined
                    ? ''
                    : formatMetricValue(value, metric, timeFormat, {
                        compact: !isWeekMode,
                        includeUnit: false,
                      })}
                </span>
                {value !== undefined && met === true && (
                  <span
                    className="pointer-events-none absolute inset-x-[2px] bottom-[2px] h-[2px] rounded-full"
                    style={{ backgroundColor: hexToRgba(metric.color, 0.75) }}
                  />
                )}
              </>
            )}
          </div>
        );
      })}

      {/* Sticky right average summary cell */}
      <div
        title={summaryTitle}
        className="sticky right-0 z-10 flex h-[34px] items-center justify-end gap-1.5 border-b border-l border-[var(--border-hairline)] bg-[var(--bg-sheet)] px-2.5 group-hover/row:bg-[var(--bg-subtle)]/55"
      >
        <span className="text-[10px] uppercase tracking-[0.04em] text-[var(--text-muted)]">
          avg
        </span>
        <span
          className="font-mono-num text-[11.5px] font-semibold"
          style={{ color: stats.avg !== null ? metric.color : 'var(--text-muted)' }}
        >
          {stats.avg === null ? '—' : formatMetricValue(stats.avg, metric, timeFormat)}
        </span>
      </div>
    </div>
  );
});
