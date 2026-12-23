import type { Metric, MonthKey } from '../types/tracker';
import type { MetricMonthStats, MonthCompletionStats } from '../lib/stats';
import { formatMetricDelta, formatMetricValue } from '../lib/time';
import { COMPLETION_COLOR } from '../constants/palette';

interface KpiStripProps {
  monthKey: MonthKey;
  todayMonthKey: MonthKey;
  timeFormat: '12h' | '24h';
  completion: MonthCompletionStats;
  metrics: Array<{ metric: Metric; stats: MetricMonthStats }>;
  onFocusMetric?: (metricId: string) => void;
}

export function KpiStrip({
  monthKey,
  todayMonthKey,
  timeFormat,
  completion,
  metrics,
  onFocusMetric,
}: KpiStripProps) {
  const isCurrent = monthKey === todayMonthKey;

  return (
    <section
      aria-label="Monthly summary"
      className="flex items-stretch overflow-x-auto rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-sheet)]"
      style={{ boxShadow: 'var(--shadow-sheet)' }}
    >
      {/* Completion Hero Cell */}
      <div className="flex min-w-[205px] flex-1 flex-col justify-between gap-2 px-4 py-3">
        <div className="flex items-center justify-between gap-2">
          <span className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-[0.06em] text-[var(--text-muted)]">
            <span
              className="h-2 w-2 rounded-full"
              style={{ backgroundColor: COMPLETION_COLOR }}
            />
            Completion
            {isCurrent && (
              <span className="rounded bg-[var(--bg-subtle)] px-1 py-px text-[9.5px] font-semibold tracking-normal text-[var(--text-muted)]">
                MTD
              </span>
            )}
          </span>
          {completion.deltaPct !== null && (
            <span
              className={`font-mono-num text-[11px] font-medium ${
                completion.deltaPct > 0
                  ? 'text-[var(--positive)]'
                  : completion.deltaPct < 0
                    ? 'text-[var(--negative)]'
                    : 'text-[var(--text-muted)]'
              }`}
            >
              {completion.deltaPct > 0 ? `+${completion.deltaPct}%` : `${completion.deltaPct}%`}
            </span>
          )}
        </div>
        <div className="flex items-baseline gap-2">
          <span className="font-mono-num text-[22px] font-semibold leading-none tracking-[-0.03em] text-[var(--text-primary)]">
            {completion.pct === null ? '—' : `${completion.pct}%`}
          </span>
          <span className="font-mono-num text-[11.5px] text-[var(--text-muted)]">
            {completion.possible > 0 ? `${completion.done}/${completion.possible}` : 'No days yet'}
          </span>
        </div>
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
          <div
            className="h-full rounded-full transition-all duration-300 ease-out"
            style={{
              width: `${completion.pct ?? 0}%`,
              backgroundColor: COMPLETION_COLOR,
            }}
          />
        </div>
      </div>

      {/* Metric Averages */}
      {metrics.map(({ metric, stats }) => {
        const hasDelta = stats.delta !== null && Math.abs(stats.delta) >= (metric.kind === 'time' ? 1 : 0.05);
        const deltaIsGood =
          stats.delta !== null
            ? metric.direction === 'higher'
              ? stats.delta > 0
              : stats.delta < 0
            : false;

        const targetLabel =
          metric.target !== undefined
            ? `Goal ${formatMetricValue(metric.target, metric, timeFormat)}`
            : stats.count > 0
              ? `${stats.count}d logged`
              : 'No logs';

        return (
          <button
            key={metric.id}
            type="button"
            onClick={() => onFocusMetric?.(metric.id)}
            className="flex min-w-[140px] flex-1 flex-col justify-between gap-2 border-l border-[var(--border-hairline)] px-4 py-3 text-left transition-colors hover:bg-[var(--bg-subtle)]/60"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 truncate text-[11px] font-medium uppercase tracking-[0.06em] text-[var(--text-muted)]">
                <span
                  className="h-2 w-2 shrink-0 rounded-full"
                  style={{ backgroundColor: metric.color }}
                />
                <span className="truncate">Avg {metric.name}</span>
              </span>
              {hasDelta && stats.delta !== null && (
                <span
                  className={`font-mono-num shrink-0 text-[11px] font-medium ${
                    deltaIsGood ? 'text-[var(--positive)]' : 'text-[var(--negative)]'
                  }`}
                >
                  {formatMetricDelta(stats.delta, metric)}
                </span>
              )}
            </div>

            <div className="flex items-baseline gap-1.5">
              <span className="font-mono-num text-[21px] font-semibold leading-none tracking-[-0.03em] text-[var(--text-primary)]">
                {stats.avg === null
                  ? '—'
                  : formatMetricValue(stats.avg, metric, timeFormat)}
              </span>
            </div>

            <div className="flex items-center justify-between text-[11px] text-[var(--text-muted)]">
              <span className="truncate">{targetLabel}</span>
              {stats.hitRate !== null && (
                <span className="font-mono-num ml-1 shrink-0 font-medium text-[var(--text-secondary)]">
                  {stats.hitRate}%
                </span>
              )}
            </div>
          </button>
        );
      })}
    </section>
  );
}
