import { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { DateKey, Habit, Metric, MonthKey } from '../types/tracker';
import type {
  DailyCompletionPoint,
  HabitChecksMap,
  HabitMonthStats,
  MetricChartPoint,
  MetricMonthStats,
  MonthCompletionStats,
} from '../lib/stats';
import { getMonthDays, getShortDateLabel, toMonthKey } from '../lib/dates';
import { COMPLETION_COLOR } from '../constants/palette';
import { AreaMetricChart } from './AreaMetricChart';
import { HabitBreakdown } from './HabitBreakdown';

interface AnalyticsDeckProps {
  monthKey: MonthKey;
  todayKey: DateKey;
  theme: 'light' | 'dark';
  timeFormat: '12h' | '24h';
  habits: Habit[];
  habitChecks: HabitChecksMap;
  habitStatsMap: Map<string, HabitMonthStats>;
  dailyCompletionSeries: DailyCompletionPoint[];
  monthCompletion: MonthCompletionStats;
  metricCards: Array<{
    metric: Metric;
    series: MetricChartPoint[];
    stats: MetricMonthStats;
  }>;
  focusedMetricId: string | null;
  onHoverDateKey: (dateKey: DateKey | null) => void;
  onJumpToMetricCell: (metricId: string, dateKey: DateKey) => void;
  onJumpToHabitCell: (habitId: string, dateKey: DateKey) => void;
  onEditMetric: (metric: Metric) => void;
}

interface HeroTooltipProps {
  active?: boolean;
  payload?: Array<{ payload: DailyCompletionPoint }>;
  selectedHabitName: string | null;
  accentColor: string;
}

function HeroTooltip({ active, payload, selectedHabitName, accentColor }: HeroTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  const pt = payload[0]?.payload;
  if (!pt) return null;

  return (
    <div
      className="max-w-[220px] rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-3 py-2 text-[12px]"
      style={{ boxShadow: 'var(--shadow-popover)' }}
    >
      <div className="flex items-center justify-between gap-3">
        <span className="font-medium text-[var(--text-secondary)]">{pt.label}</span>
        {selectedHabitName === null && pt.total > 0 && pt.pct !== null && (
          <span className="font-mono-num text-[10.5px] text-[var(--text-muted)]">
            {pt.done}/{pt.total}
          </span>
        )}
      </div>

      <div className="mt-1 flex items-center gap-1.5">
        <span
          className="h-2 w-2 rounded-full"
          style={{ backgroundColor: accentColor }}
        />
        <span className="font-mono-num text-[14px] font-semibold text-[var(--text-primary)]">
          {pt.pct === null
            ? 'Upcoming'
            : selectedHabitName
              ? pt.pct === 100
                ? 'Done'
                : 'Missed'
              : `${pt.pct}%`}
        </span>
      </div>

      {selectedHabitName === null && pt.pct !== null && pt.missedNames.length > 0 && pt.missedNames.length <= 4 && (
        <div className="mt-1.5 border-t border-[var(--border-hairline)] pt-1.5 text-[10.5px] text-[var(--text-muted)]">
          Missed: {pt.missedNames.join(', ')}
        </div>
      )}
    </div>
  );
}

export function AnalyticsDeck({
  monthKey,
  todayKey,
  theme,
  timeFormat,
  habits,
  habitChecks,
  habitStatsMap,
  dailyCompletionSeries,
  monthCompletion,
  metricCards,
  focusedMetricId,
  onHoverDateKey,
  onJumpToMetricCell,
  onJumpToHabitCell,
  onEditMetric,
}: AnalyticsDeckProps) {
  const [selectedHabitId, setSelectedHabitId] = useState<string | null>(null);

  const selectedHabit = useMemo(
    () => habits.find((h) => h.id === selectedHabitId) ?? null,
    [habits, selectedHabitId]
  );

  // If inspecting one habit, show crisp binary completion curve for that habit across the month
  const activeSeries: DailyCompletionPoint[] = useMemo(() => {
    if (!selectedHabit) return dailyCompletionSeries;
    const days = getMonthDays(monthKey);
    const todayMonth = toMonthKey(todayKey);
    return days.map((d) => {
      const done = Boolean(habitChecks[d.dateKey]?.[selectedHabit.id]);
      const isFuture =
        monthKey > todayMonth || (monthKey === todayMonth && d.dateKey > todayKey);
      return {
        day: d.day,
        dateKey: d.dateKey,
        label: getShortDateLabel(d.dateKey),
        pct: isFuture && !done ? null : done ? 100 : 0,
        done: done ? 1 : 0,
        total: 1,
        missedNames: done ? [] : [selectedHabit.name],
      };
    });
  }, [selectedHabit, dailyCompletionSeries, monthKey, todayKey, habitChecks]);

  const heroColor = selectedHabit?.color ?? COMPLETION_COLOR;
  const heroGradId = `hero-completion-grad-${selectedHabit?.id ?? 'all'}`;
  const topOpacity = theme === 'dark' ? 0.36 : 0.26;
  const hasHeroData = activeSeries.some((p) => p.pct !== null);

  return (
    <section aria-label="Monthly analytics charts" className="flex flex-col gap-4">
      <div className="flex items-end justify-between px-0.5">
        <div>
          <h2 className="text-[14px] font-semibold tracking-[-0.015em] text-[var(--text-primary)]">
            Trends & Insights
          </h2>
          <p className="text-[12px] text-[var(--text-muted)]">
            Hover any chart to sync dates across every graph and highlight the sheet column. Click a point to jump to that cell.
          </p>
        </div>
      </div>

      {/* Hero Full-Width Area Chart: Habit Completion % */}
      <article
        className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-sheet)] p-5"
        style={{ boxShadow: 'var(--shadow-sheet)' }}
      >
        <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <span
                className="h-2.5 w-2.5 rounded-full"
                style={{ backgroundColor: heroColor }}
              />
              <h3 className="text-[14px] font-semibold tracking-[-0.01em] text-[var(--text-primary)]">
                {selectedHabit ? selectedHabit.name : 'Daily Habit Completion'}
              </h3>
              {monthCompletion.bestDay && !selectedHabit && (
                <span className="font-mono-num rounded-full bg-[var(--bg-subtle)] px-2 py-0.5 text-[10.5px] font-medium text-[var(--text-secondary)]">
                  Peak {monthCompletion.bestDay.label} · {monthCompletion.bestDay.pct}%
                </span>
              )}
            </div>
            <div className="mt-1.5 flex items-baseline gap-2.5">
              <span className="font-mono-num text-[26px] font-semibold leading-none tracking-[-0.03em] text-[var(--text-primary)]">
                {selectedHabit
                  ? `${habitStatsMap.get(selectedHabit.id)?.pct ?? 0}%`
                  : monthCompletion.pct === null
                    ? '—'
                    : `${monthCompletion.pct}%`}
              </span>
              <span className="text-[12px] text-[var(--text-muted)]">
                {selectedHabit
                  ? `${habitStatsMap.get(selectedHabit.id)?.done ?? 0} of ${habitStatsMap.get(selectedHabit.id)?.eligible ?? 0} target days`
                  : monthCompletion.possible > 0
                    ? `${monthCompletion.done} of ${monthCompletion.possible} check-ins completed`
                    : 'No elapsed days in this month yet'}
              </span>
            </div>
          </div>

          {/* Filter pills: Overall + individual habits */}
          <div className="flex max-w-[680px] flex-wrap items-center gap-1">
            <button
              type="button"
              onClick={() => setSelectedHabitId(null)}
              className={`h-7 rounded-full px-2.5 text-[11.5px] font-medium transition-colors ${
                selectedHabitId === null
                  ? 'bg-[var(--text-primary)] text-[var(--bg-canvas)]'
                  : 'bg-[var(--bg-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              Overall
            </button>
            {habits.map((h) => {
              const active = selectedHabitId === h.id;
              return (
                <button
                  key={h.id}
                  type="button"
                  onClick={() => setSelectedHabitId(active ? null : h.id)}
                  className={`flex h-7 items-center gap-1.5 rounded-full px-2.5 text-[11.5px] font-medium transition-colors ${
                    active
                      ? 'text-white'
                      : 'bg-[var(--bg-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                  style={active ? { backgroundColor: h.color } : undefined}
                >
                  {!active && (
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{ backgroundColor: h.color }}
                    />
                  )}
                  <span className="max-w-[115px] truncate">{h.name}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="h-[235px] w-full">
          {hasHeroData ? (
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={activeSeries}
                syncId="month-tracker"
                margin={{ top: 10, right: 12, left: -16, bottom: 0 }}
                onMouseMove={(state) => {
                  const idx = typeof state?.activeTooltipIndex === 'number' ? state.activeTooltipIndex : -1;
                  const pt = idx >= 0 ? activeSeries[idx] : undefined;
                  onHoverDateKey(pt?.dateKey ?? null);
                }}
                onMouseLeave={() => onHoverDateKey(null)}
                onClick={(state) => {
                  const idx = typeof state?.activeTooltipIndex === 'number' ? state.activeTooltipIndex : -1;
                  const pt = idx >= 0 ? activeSeries[idx] : undefined;
                  if (!pt || pt.dateKey > todayKey) return;
                  if (selectedHabit) onJumpToHabitCell(selectedHabit.id, pt.dateKey);
                  else if (habits[0]) onJumpToHabitCell(habits[0].id, pt.dateKey);
                }}
              >
                <defs>
                  <linearGradient id={heroGradId} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={heroColor} stopOpacity={topOpacity} />
                    <stop offset="96%" stopColor={heroColor} stopOpacity={0.015} />
                  </linearGradient>
                </defs>

                <CartesianGrid
                  vertical={false}
                  stroke="var(--grid-chart-line)"
                  strokeDasharray="3 3"
                />

                <XAxis
                  dataKey="day"
                  axisLine={false}
                  tickLine={false}
                  minTickGap={16}
                  tick={{ fill: 'var(--text-muted)', fontSize: 11, fontFamily: 'var(--font-mono)' }}
                />

                <YAxis
                  domain={[0, 100]}
                  ticks={selectedHabit ? [0, 100] : [0, 25, 50, 75, 100]}
                  axisLine={false}
                  tickLine={false}
                  width={44}
                  tickFormatter={(v: number) => `${v}%`}
                  tick={{ fill: 'var(--text-muted)', fontSize: 10.5, fontFamily: 'var(--font-mono)' }}
                />

                <Tooltip
                  cursor={{ stroke: heroColor, strokeWidth: 1.2, strokeOpacity: 0.45, strokeDasharray: '3 3' }}
                  content={
                    <HeroTooltip
                      selectedHabitName={selectedHabit?.name ?? null}
                      accentColor={heroColor}
                    />
                  }
                />

                {!selectedHabit && (
                  <ReferenceLine
                    y={80}
                    stroke={heroColor}
                    strokeOpacity={0.4}
                    strokeDasharray="5 5"
                  />
                )}

                <Area
                  type={selectedHabit ? 'stepAfter' : 'monotone'}
                  dataKey="pct"
                  stroke={heroColor}
                  strokeWidth={2.5}
                  fill={`url(#${heroGradId})`}
                  connectNulls={false}
                  isAnimationActive={true}
                  animationDuration={380}
                  dot={{ r: 2.5, fill: heroColor, strokeWidth: 0 }}
                  activeDot={{
                    r: 5,
                    fill: heroColor,
                    stroke: 'var(--bg-sheet)',
                    strokeWidth: 2,
                  }}
                />
              </AreaChart>
            </ResponsiveContainer>
          ) : (
            <div className="flex h-full items-center justify-center rounded-lg border border-dashed border-[var(--border-hairline)] bg-[var(--bg-subtle)]/35 text-[12.5px] text-[var(--text-muted)]">
              Check off habits in the spreadsheet above to watch your completion curve come alive.
            </div>
          )}
        </div>
      </article>

      {/* Auto-generated Colorful Area Chart Grid (one per active metric) */}
      {metricCards.length > 0 && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 xl:grid-cols-3">
          {metricCards.map(({ metric, series, stats }) => (
            <AreaMetricChart
              key={metric.id}
              metric={metric}
              series={series}
              stats={stats}
              timeFormat={timeFormat}
              theme={theme}
              highlighted={focusedMetricId === metric.id}
              onHoverDateKey={onHoverDateKey}
              onJumpToCell={onJumpToMetricCell}
              onEditMetric={onEditMetric}
            />
          ))}
        </div>
      )}

      {/* Horizontal Consistency Breakdown */}
      <HabitBreakdown
        habits={habits}
        habitStatsMap={habitStatsMap}
        selectedHabitId={selectedHabitId}
        onSelectHabit={setSelectedHabitId}
      />
    </section>
  );
}
