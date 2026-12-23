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
import type { DateKey, Metric } from '../types/tracker';
import type { MetricChartPoint, MetricMonthStats } from '../lib/stats';
import { formatMetricDelta, formatMetricValue, formatMinutesDisplay } from '../lib/time';
import { hexToRgba } from '../constants/palette';

interface AreaMetricChartProps {
  metric: Metric;
  series: MetricChartPoint[];
  stats: MetricMonthStats;
  timeFormat: '12h' | '24h';
  theme: 'light' | 'dark';
  highlighted?: boolean;
  onHoverDateKey: (dateKey: DateKey | null) => void;
  onJumpToCell: (metricId: string, dateKey: DateKey) => void;
  onEditMetric: (metric: Metric) => void;
}

interface ChartTooltipProps {
  active?: boolean;
  payload?: Array<{ payload: MetricChartPoint }>;
  metric: Metric;
  timeFormat: '12h' | '24h';
}

function MetricTooltip({ active, payload, metric, timeFormat }: ChartTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  const point = payload[0]?.payload;
  if (!point) return null;

  return (
    <div
      className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-3 py-2 text-[12px]"
      style={{ boxShadow: 'var(--shadow-popover)' }}
    >
      <div className="flex items-center justify-between gap-4">
        <span className="font-medium text-[var(--text-secondary)]">{point.label}</span>
        {metric.target !== undefined && (
          <span className="font-mono-num text-[10.5px] text-[var(--text-muted)]">
            Goal {formatMetricValue(metric.target, metric, timeFormat)}
          </span>
        )}
      </div>
      <div className="mt-1 flex items-center gap-1.5">
        <span
          className="h-2 w-2 rounded-full"
          style={{ backgroundColor: metric.color }}
        />
        <span className="font-mono-num text-[14px] font-semibold text-[var(--text-primary)]">
          {point.value === null
            ? 'Not logged'
            : formatMetricValue(point.value, metric, timeFormat)}
        </span>
      </div>
    </div>
  );
}

export function AreaMetricChart({
  metric,
  series,
  stats,
  timeFormat,
  theme,
  highlighted,
  onHoverDateKey,
  onJumpToCell,
  onEditMetric,
}: AreaMetricChartProps) {
  const gradId = `area-grad-${metric.id}`;
  const topOpacity = theme === 'dark' ? 0.34 : 0.24;
  const bottomOpacity = theme === 'dark' ? 0.02 : 0.015;

  const hasData = stats.count > 0;

  // Compute comfortable Y-axis domain so graphs breathe naturally (especially Wake-up clock time)
  const numericValues = series
    .map((p) => p.value)
    .filter((v): v is number => v !== null);
  if (metric.target !== undefined && hasData) {
    numericValues.push(metric.target);
  }

  let yDomain: [number | 'auto', number | 'auto'] = [0, 'auto'];
  if (metric.kind === 'time' && numericValues.length > 0) {
    const minV = Math.min(...numericValues);
    const maxV = Math.max(...numericValues);
    const pad = Math.max(15, Math.round((maxV - minV) * 0.18));
    yDomain = [Math.max(0, Math.floor((minV - pad) / 15) * 15), Math.min(1439, Math.ceil((maxV + pad) / 15) * 15)];
  } else if (hasData && metric.id === 'metric-sleep' && numericValues.length > 0) {
    const minV = Math.min(...numericValues);
    yDomain = [Math.max(0, Math.floor(minV - 1)), 'auto'];
  }

  const hasDelta =
    stats.delta !== null && Math.abs(stats.delta) >= (metric.kind === 'time' ? 1 : 0.05);
  const deltaIsGood =
    stats.delta !== null
      ? metric.direction === 'higher'
        ? stats.delta > 0
        : stats.delta < 0
      : false;

  return (
    <article
      id={`chart-${metric.id}`}
      className={`flex flex-col rounded-xl border bg-[var(--bg-sheet)] p-4 transition-all ${
        highlighted
          ? 'border-[var(--accent)] ring-2 ring-[var(--accent)]/20'
          : 'border-[var(--border-hairline)]'
      }`}
      style={{ boxShadow: 'var(--shadow-sheet)' }}
    >
      {/* Header */}
      <div className="mb-3 flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span
              className="h-2.5 w-2.5 shrink-0 rounded-full"
              style={{ backgroundColor: metric.color }}
            />
            <button
              type="button"
              onClick={() => onEditMetric(metric)}
              title="Edit metric"
              className="truncate text-[13.5px] font-semibold tracking-[-0.01em] text-[var(--text-primary)] hover:underline"
            >
              {metric.name}
            </button>
            {metric.kind === 'time' && metric.direction === 'lower' && (
              <span className="rounded bg-[var(--bg-subtle)] px-1.5 py-px text-[9.5px] font-medium text-[var(--text-muted)]">
                earlier better
              </span>
            )}
          </div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="font-mono-num text-[22px] font-semibold leading-none tracking-[-0.03em] text-[var(--text-primary)]">
              {stats.avg === null ? '—' : formatMetricValue(stats.avg, metric, timeFormat)}
            </span>
            <span className="text-[11px] text-[var(--text-muted)]">avg</span>
            {hasDelta && stats.delta !== null && (
              <span
                className={`font-mono-num text-[11px] font-medium ${
                  deltaIsGood ? 'text-[var(--positive)]' : 'text-[var(--negative)]'
                }`}
              >
                {formatMetricDelta(stats.delta, metric)}
              </span>
            )}
          </div>
        </div>

        {stats.hitRate !== null && (
          <span
            className="font-mono-num shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold"
            style={{
              backgroundColor: hexToRgba(metric.color, theme === 'dark' ? 0.2 : 0.12),
              color: metric.color,
            }}
            title={`Target met ${stats.hitCount} of ${stats.count} logged days`}
          >
            {stats.hitRate}% goal
          </span>
        )}
      </div>

      {/* Colorful Area Chart */}
      <div className="h-[175px] w-full">
        {hasData ? (
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart
              data={series}
              syncId="month-tracker"
              margin={{ top: 8, right: 8, left: metric.kind === 'time' ? -2 : -18, bottom: 0 }}
              onMouseMove={(state) => {
                const idx = typeof state?.activeTooltipIndex === 'number' ? state.activeTooltipIndex : -1;
                const pt = idx >= 0 ? series[idx] : undefined;
                onHoverDateKey(pt?.dateKey ?? null);
              }}
              onMouseLeave={() => onHoverDateKey(null)}
              onClick={(state) => {
                const idx = typeof state?.activeTooltipIndex === 'number' ? state.activeTooltipIndex : -1;
                const pt = idx >= 0 ? series[idx] : undefined;
                if (pt) onJumpToCell(metric.id, pt.dateKey);
              }}
            >
              <defs>
                <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={metric.color} stopOpacity={topOpacity} />
                  <stop offset="96%" stopColor={metric.color} stopOpacity={bottomOpacity} />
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
                interval="preserveStartEnd"
                minTickGap={18}
                tick={{ fill: 'var(--text-muted)', fontSize: 10.5, fontFamily: 'var(--font-mono)' }}
              />

              <YAxis
                domain={yDomain}
                axisLine={false}
                tickLine={false}
                width={metric.kind === 'time' ? 54 : 44}
                tickFormatter={(v: number) =>
                  metric.kind === 'time'
                    ? formatMinutesDisplay(v, timeFormat).replace(/\s(AM|PM)$/, '$1').toLowerCase()
                    : Number(v.toFixed(metric.precision)).toString()
                }
                tick={{ fill: 'var(--text-muted)', fontSize: 10, fontFamily: 'var(--font-mono)' }}
              />

              <Tooltip
                cursor={{ stroke: metric.color, strokeWidth: 1, strokeOpacity: 0.45, strokeDasharray: '3 3' }}
                content={<MetricTooltip metric={metric} timeFormat={timeFormat} />}
              />

              {metric.target !== undefined && (
                <ReferenceLine
                  y={metric.target}
                  stroke={metric.color}
                  strokeOpacity={0.55}
                  strokeDasharray="4 4"
                />
              )}

              {stats.avg !== null && (
                <ReferenceLine
                  y={stats.avg}
                  stroke="var(--text-muted)"
                  strokeOpacity={0.4}
                  strokeDasharray="2 3"
                />
              )}

              <Area
                type="monotone"
                dataKey="value"
                stroke={metric.color}
                strokeWidth={2.2}
                fill={`url(#${gradId})`}
                connectNulls={false}
                isAnimationActive={true}
                animationDuration={360}
                dot={{ r: 2.2, fill: metric.color, strokeWidth: 0 }}
                activeDot={{
                  r: 4.5,
                  fill: metric.color,
                  stroke: 'var(--bg-sheet)',
                  strokeWidth: 2,
                }}
              />
            </AreaChart>
          </ResponsiveContainer>
        ) : (
          <div className="flex h-full flex-col items-center justify-center rounded-lg border border-dashed border-[var(--border-hairline)] bg-[var(--bg-subtle)]/35 text-[12px] text-[var(--text-muted)]">
            <span>No {metric.name.toLowerCase()} logs this month</span>
            <span className="mt-0.5 text-[11px] opacity-80">Enter values in the sheet above to plot</span>
          </div>
        )}
      </div>

      {/* Micro stats footer */}
      <div className="mt-3 flex items-center justify-between border-t border-[var(--border-hairline)] pt-2.5 text-[11px] text-[var(--text-muted)]">
        <div className="flex items-center gap-3 font-mono-num">
          <span>
            Min{' '}
            <strong className="font-medium text-[var(--text-secondary)]">
              {stats.min === null ? '—' : formatMetricValue(stats.min, metric, timeFormat)}
            </strong>
          </span>
          <span>
            Max{' '}
            <strong className="font-medium text-[var(--text-secondary)]">
              {stats.max === null ? '—' : formatMetricValue(stats.max, metric, timeFormat)}
            </strong>
          </span>
          {stats.total !== null && (
            <span>
              Sum{' '}
              <strong className="font-medium text-[var(--text-secondary)]">
                {formatMetricValue(stats.total, metric, timeFormat)}
              </strong>
            </span>
          )}
        </div>
        <span className="font-mono-num">{stats.count}d</span>
      </div>
    </article>
  );
}
