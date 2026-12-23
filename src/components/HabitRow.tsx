import { memo, useEffect, useRef, useState } from 'react';
import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { Flame, GripVertical, Pencil } from 'lucide-react';
import type { DateKey, Habit } from '../types/tracker';
import type { DayInfo } from '../lib/dates';
import type { HabitMonthStats } from '../lib/stats';
import { CheckboxCell } from './CheckboxCell';

interface HabitRowProps {
  habit: Habit;
  days: DayInfo[];
  dayChecks: Record<DateKey, boolean>;
  stats: HabitMonthStats;
  todayKey: DateKey;
  focusedDateKey: DateKey | null;
  pulsingDateKey: DateKey | null;
  highlightedDateKey: DateKey | null;
  isWeekMode: boolean;
  gridTemplateColumns: string;
  onPaintStart: (habitId: string, dateKey: DateKey, targetChecked: boolean) => void;
  onPaintEnter: (habitId: string, dateKey: DateKey) => void;
  onFocusCell: (habitId: string, dateKey: DateKey) => void;
  onEditHabit: (habit: Habit) => void;
  onQuickRename: (habitId: string, name: string) => void;
}

export const HabitRow = memo(function HabitRow({
  habit,
  days,
  dayChecks,
  stats,
  todayKey,
  focusedDateKey,
  pulsingDateKey,
  highlightedDateKey,
  isWeekMode,
  gridTemplateColumns,
  onPaintStart,
  onPaintEnter,
  onFocusCell,
  onEditHabit,
  onQuickRename,
}: HabitRowProps) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: habit.id });

  const [editingName, setEditingName] = useState(false);
  const [draftName, setDraftName] = useState(habit.name);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setDraftName(habit.name);
  }, [habit.name]);

  useEffect(() => {
    if (editingName) inputRef.current?.select();
  }, [editingName]);

  const commitRename = () => {
    const trimmed = draftName.trim();
    if (trimmed && trimmed !== habit.name) {
      onQuickRename(habit.id, trimmed);
    } else {
      setDraftName(habit.name);
    }
    setEditingName(false);
  };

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
      {/* Sticky left habit name cell */}
      <div className="sticky left-0 z-10 flex h-[34px] items-center gap-1.5 border-b border-r border-[var(--border-hairline)] bg-[var(--bg-sheet)] px-2 group-hover/row:bg-[var(--bg-subtle)]/55">
        <button
          type="button"
          {...attributes}
          {...listeners}
          tabIndex={-1}
          aria-label={`Reorder ${habit.name}`}
          className="flex h-5 w-4 shrink-0 cursor-grab items-center justify-center rounded text-[var(--text-muted)] opacity-0 transition-opacity hover:text-[var(--text-primary)] group-hover/row:opacity-65 active:cursor-grabbing"
        >
          <GripVertical className="h-3.5 w-3.5" />
        </button>

        <span
          className="h-2.5 w-2.5 shrink-0 rounded-[3px]"
          style={{ backgroundColor: habit.color }}
        />

        {editingName ? (
          <input
            ref={inputRef}
            type="text"
            value={draftName}
            onChange={(e) => setDraftName(e.target.value)}
            onBlur={commitRename}
            onKeyDown={(e) => {
              if (e.key === 'Enter') commitRename();
              if (e.key === 'Escape') {
                setDraftName(habit.name);
                setEditingName(false);
              }
            }}
            className="h-6 min-w-0 flex-1 rounded border border-[var(--accent)] bg-[var(--bg-sheet)] px-1.5 text-[12.5px] font-medium text-[var(--text-primary)] outline-none"
          />
        ) : (
          <span
            onDoubleClick={() => setEditingName(true)}
            title={`${habit.name} (double-click to rename)`}
            className="min-w-0 flex-1 truncate text-[12.5px] font-medium text-[var(--text-primary)]"
          >
            {habit.name}
          </span>
        )}

        {habit.weeklyGoal < 7 && !editingName && (
          <span className="font-mono-num shrink-0 rounded bg-[var(--bg-subtle)] px-1 py-px text-[9.5px] font-medium text-[var(--text-muted)]">
            {habit.weeklyGoal}d/w
          </span>
        )}

        {!editingName && (
          <button
            type="button"
            tabIndex={-1}
            onClick={() => onEditHabit(habit)}
            title={`Edit ${habit.name}`}
            aria-label={`Edit ${habit.name}`}
            className="flex h-6 w-6 shrink-0 items-center justify-center rounded text-[var(--text-muted)] opacity-0 transition-all hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] group-hover/row:opacity-100"
          >
            <Pencil className="h-3 w-3" />
          </button>
        )}
      </div>

      {/* Day checkbox cells */}
      {days.map((d) => (
        <CheckboxCell
          key={d.dateKey}
          habitId={habit.id}
          dateKey={d.dateKey}
          habitName={habit.name}
          color={habit.color}
          checked={Boolean(dayChecks[d.dateKey])}
          isWeekend={d.isWeekend}
          isToday={d.dateKey === todayKey}
          isFuture={d.dateKey > todayKey}
          isStartOfWeek={d.isStartOfWeek}
          isFocused={focusedDateKey === d.dateKey}
          isPulsing={pulsingDateKey === d.dateKey}
          isColHighlighted={highlightedDateKey === d.dateKey}
          isWeekMode={isWeekMode}
          onPaintStart={onPaintStart}
          onPaintEnter={onPaintEnter}
          onFocusCell={onFocusCell}
        />
      ))}

      {/* Sticky right summary cell */}
      <div className="sticky right-0 z-10 flex h-[34px] items-center justify-between gap-2 border-b border-l border-[var(--border-hairline)] bg-[var(--bg-sheet)] px-2.5 group-hover/row:bg-[var(--bg-subtle)]/55">
        <div className="flex min-w-0 flex-1 items-center gap-1.5">
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
            <div
              className="h-full rounded-full transition-all duration-200"
              style={{
                width: `${stats.pct ?? 0}%`,
                backgroundColor: habit.color,
              }}
            />
          </div>
          <span
            className="font-mono-num shrink-0 text-[11px] font-medium text-[var(--text-secondary)]"
            title={
              stats.pct !== null
                ? `${stats.pct}% · Best streak in month: ${stats.bestStreak}d`
                : `${stats.done} checked`
            }
          >
            {stats.eligible > 0 ? `${stats.done}/${stats.eligible}` : stats.done}
          </span>
        </div>

        {stats.streak >= 2 && (
          <span
            title={`Current streak: ${stats.streak} days`}
            className="font-mono-num flex shrink-0 items-center gap-0.5 text-[10px] font-semibold text-amber-600 dark:text-amber-400"
          >
            <Flame className="h-2.5 w-2.5 fill-current" />
            {stats.streak}
          </span>
        )}
      </div>
    </div>
  );
});
