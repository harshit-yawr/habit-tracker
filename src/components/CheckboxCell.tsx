import { memo, useState } from 'react';
import type { DateKey } from '../types/tracker';

interface CheckboxCellProps {
  habitId: string;
  dateKey: DateKey;
  habitName: string;
  color: string;
  checked: boolean;
  isWeekend: boolean;
  isToday: boolean;
  isFuture: boolean;
  isStartOfWeek: boolean;
  isFocused: boolean;
  isPulsing: boolean;
  isColHighlighted: boolean;
  isWeekMode: boolean;
  onPaintStart: (habitId: string, dateKey: DateKey, targetChecked: boolean) => void;
  onPaintEnter: (habitId: string, dateKey: DateKey) => void;
  onFocusCell: (habitId: string, dateKey: DateKey) => void;
}

export const CheckboxCell = memo(function CheckboxCell({
  habitId,
  dateKey,
  habitName,
  color,
  checked,
  isWeekend,
  isToday,
  isFuture,
  isStartOfWeek,
  isFocused,
  isPulsing,
  isColHighlighted,
  isWeekMode,
  onPaintStart,
  onPaintEnter,
  onFocusCell,
}: CheckboxCellProps) {
  const [animKey, setAnimKey] = useState(0);

  const bgClass = isColHighlighted
    ? 'bg-[var(--bg-col-highlight)]'
    : isToday
      ? 'bg-[var(--bg-today-col)]'
      : isWeekend
        ? 'bg-[var(--bg-weekend)]'
        : '';

  return (
    <div
      role="gridcell"
      aria-selected={isFocused}
      data-cell-id={`habit:${habitId}:${dateKey}`}
      onPointerDown={(e) => {
        if (e.button !== 0 || isFuture) return;
        e.preventDefault();
        if (!checked) setAnimKey((k) => k + 1);
        onFocusCell(habitId, dateKey);
        onPaintStart(habitId, dateKey, !checked);
      }}
      onPointerEnter={(e) => {
        if (isFuture) return;
        if (e.buttons === 1) {
          if (!checked) setAnimKey((k) => k + 1);
          onPaintEnter(habitId, dateKey);
        }
      }}
      aria-disabled={isFuture}
      title={isFuture ? `${dateKey} (future date locked)` : undefined}
      className={`group/cell relative flex h-[34px] items-center justify-center border-b border-[var(--border-hairline)] select-none transition-colors ${bgClass} ${
        isStartOfWeek ? 'border-l border-l-[var(--border-week)]' : 'border-l border-l-[var(--border-hairline)]/60'
      } ${isFocused ? 'focus-cell' : ''} ${isPulsing ? 'animate-cell-pulse z-10' : ''} ${
        isFuture
          ? 'cursor-not-allowed opacity-35'
          : 'cursor-pointer hover:bg-[var(--bg-cell-empty-hover)]'
      }`}
    >
      <button
        type="button"
        tabIndex={-1}
        aria-label={`${habitName} on ${dateKey}: ${checked ? 'done' : 'not done'}`}
        aria-pressed={checked}
        onClick={(e) => e.preventDefault()}
        className={`flex items-center justify-center rounded-[5px] border transition-all duration-100 pointer-events-none ${
          isWeekMode ? 'h-[22px] w-[22px] rounded-[6px]' : 'h-[18px] w-[18px]'
        } ${
          checked
            ? 'border-transparent text-white shadow-[0_1px_2px_rgba(0,0,0,0.08)]'
            : isFuture
              ? 'border-[var(--border-hairline)] bg-transparent group-hover/cell:border-[var(--border-checkbox)]'
              : 'border-[var(--border-checkbox)] bg-transparent group-hover/cell:border-[var(--text-muted)]'
        } ${checked && animKey > 0 ? 'animate-cell-pop' : ''}`}
        style={checked ? { backgroundColor: color } : undefined}
      >
        {checked && (
          <svg
            key={animKey}
            viewBox="0 0 16 16"
            className={isWeekMode ? 'h-3.5 w-3.5' : 'h-3 w-3'}
            fill="none"
            aria-hidden="true"
          >
            <path
              d="M3.2 8.2L6.6 11.6L12.8 4.6"
              stroke="currentColor"
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeLinejoin="round"
              className={animKey > 0 ? 'animate-tick-draw' : undefined}
            />
          </svg>
        )}
      </button>
    </div>
  );
});
