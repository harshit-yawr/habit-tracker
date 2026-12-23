import { memo } from 'react';
import type { DateKey } from '../types/tracker';
import type { DayInfo } from '../lib/dates';
import type { DailyCompletionPoint } from '../lib/stats';
import { COMPLETION_COLOR, hexToRgba } from '../constants/palette';

interface DailySummaryRowProps {
  days: DayInfo[];
  seriesByDate: Map<DateKey, DailyCompletionPoint>;
  monthPct: number | null;
  highlightedDateKey: DateKey | null;
  todayKey: DateKey;
  gridTemplateColumns: string;
}

export const DailySummaryRow = memo(function DailySummaryRow({
  days,
  seriesByDate,
  monthPct,
  highlightedDateKey,
  todayKey,
  gridTemplateColumns,
}: DailySummaryRowProps) {
  return (
    <div
      style={{ gridTemplateColumns }}
      className="grid bg-[var(--bg-subtle)]/55"
    >
      <div className="sticky left-0 z-10 flex h-[28px] items-center justify-between border-b border-r border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-3 pl-7">
        <span className="text-[10.5px] font-semibold uppercase tracking-[0.06em] text-[var(--text-muted)]">
          Daily %
        </span>
      </div>

      {days.map((d) => {
        const point = seriesByDate.get(d.dateKey);
        const pct = point?.pct ?? null;
        const isHighlighted = highlightedDateKey === d.dateKey;
        const isToday = d.dateKey === todayKey;

        return (
          <div
            key={d.dateKey}
            title={
              point && pct !== null
                ? `${point.label}: ${point.done}/${point.total} (${pct}%)`
                : d.dateKey
            }
            className={`relative flex h-[28px] items-center justify-center border-b border-[var(--border-hairline)] ${
              d.isStartOfWeek ? 'border-l border-l-[var(--border-week)]' : 'border-l border-l-[var(--border-hairline)]/60'
            } ${isHighlighted ? 'bg-[var(--bg-col-highlight)]' : isToday ? 'bg-[var(--bg-today-col)]' : ''}`}
          >
            <span
              className={`font-mono-num text-[10px] font-medium ${
                pct === null
                  ? 'text-[var(--text-muted)]/40'
                  : pct === 100
                    ? 'text-[var(--positive)] font-semibold'
                    : 'text-[var(--text-secondary)]'
              }`}
            >
              {pct === null ? '·' : pct}
            </span>
            {pct !== null && pct > 0 && (
              <span
                className="pointer-events-none absolute inset-x-0 bottom-0 h-[2px]"
                style={{
                  backgroundColor: hexToRgba(COMPLETION_COLOR, Math.max(0.18, pct / 100)),
                }}
              />
            )}
          </div>
        );
      })}

      <div className="sticky right-0 z-10 flex h-[28px] items-center justify-end border-b border-l border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-2.5">
        <span className="font-mono-num text-[11px] font-semibold text-[var(--text-primary)]">
          {monthPct === null ? '—' : `${monthPct}%`}
        </span>
      </div>
    </div>
  );
});
