import { Flame } from 'lucide-react';
import type { Habit } from '../types/tracker';
import type { HabitMonthStats } from '../lib/stats';
import { hexToRgba } from '../constants/palette';

interface HabitBreakdownProps {
  habits: Habit[];
  habitStatsMap: Map<string, HabitMonthStats>;
  selectedHabitId: string | null;
  onSelectHabit: (habitId: string | null) => void;
}

export function HabitBreakdown({
  habits,
  habitStatsMap,
  selectedHabitId,
  onSelectHabit,
}: HabitBreakdownProps) {
  if (habits.length === 0) return null;

  const sorted = [...habits].sort((a, b) => {
    const pctA = habitStatsMap.get(a.id)?.pct ?? -1;
    const pctB = habitStatsMap.get(b.id)?.pct ?? -1;
    return pctB - pctA;
  });

  return (
    <section
      aria-label="Per-habit monthly consistency"
      className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-sheet)] p-4"
      style={{ boxShadow: 'var(--shadow-sheet)' }}
    >
      <div className="mb-3.5 flex items-center justify-between">
        <div>
          <h3 className="text-[13.5px] font-semibold tracking-[-0.01em] text-[var(--text-primary)]">
            Habit Consistency Breakdown
          </h3>
          <p className="mt-0.5 text-[11.5px] text-[var(--text-muted)]">
            Click any bar to inspect that habit on the completion chart above
          </p>
        </div>
        {selectedHabitId && (
          <button
            type="button"
            onClick={() => onSelectHabit(null)}
            className="rounded-md border border-[var(--border-hairline)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
          >
            Show overall
          </button>
        )}
      </div>

      <div className="grid gap-2 md:grid-cols-2">
        {sorted.map((habit) => {
          const stats = habitStatsMap.get(habit.id);
          const pct = stats?.pct ?? 0;
          const isSelected = selectedHabitId === habit.id;

          return (
            <button
              key={habit.id}
              type="button"
              onClick={() => onSelectHabit(isSelected ? null : habit.id)}
              className={`group flex items-center gap-3 rounded-lg border px-3 py-2 text-left transition-all ${
                isSelected
                  ? 'border-[var(--border-strong)] bg-[var(--bg-subtle)]'
                  : 'border-transparent hover:bg-[var(--bg-subtle)]/60'
              }`}
            >
              <span
                className="h-2.5 w-2.5 shrink-0 rounded-[3px]"
                style={{ backgroundColor: habit.color }}
              />
              <span className="w-36 shrink-0 truncate text-[12.5px] font-medium text-[var(--text-primary)]">
                {habit.name}
              </span>

              <div
                className="relative h-2.5 flex-1 overflow-hidden rounded-full"
                style={{ backgroundColor: hexToRgba(habit.color, 0.14) }}
              >
                <div
                  className="h-full rounded-full transition-all duration-300 ease-out"
                  style={{
                    width: `${pct}%`,
                    backgroundColor: habit.color,
                  }}
                />
              </div>

              <div className="flex w-20 shrink-0 items-center justify-end gap-2">
                {stats && stats.streak >= 2 && (
                  <span className="font-mono-num flex items-center gap-0.5 text-[10.5px] font-semibold text-amber-600 dark:text-amber-400">
                    <Flame className="h-2.5 w-2.5 fill-current" />
                    {stats.streak}
                  </span>
                )}
                <span className="font-mono-num w-9 text-right text-[12px] font-semibold text-[var(--text-primary)]">
                  {stats?.pct === null || stats?.pct === undefined ? '—' : `${pct}%`}
                </span>
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
}
