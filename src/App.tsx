import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Sparkles, X } from 'lucide-react';
import type { ActiveCell, DateKey, Habit, Metric, MonthKey, ToastMessage, ViewMode } from './types/tracker';
import {
  getMonthDays,
  getMonthLabel,
  getTodayDateKey,
  getWeekGroups,
  shiftMonth,
  toMonthKey,
} from './lib/dates';
import {
  getDailyCompletionSeries,
  getHabitMonthStats,
  getMetricChartSeries,
  getMetricMonthStats,
  getMonthCompletionStats,
  isHabitVisibleInMonth,
  isMetricVisibleInMonth,
} from './lib/stats';
import {
  exportMonthAsCsv,
  exportStateAsJson,
  parseImportedJson,
  triggerFileDownload,
} from './lib/storage';
import { useTrackerStore } from './state/useTrackerStore';
import { TopBar } from './components/TopBar';
import { KpiStrip } from './components/KpiStrip';
import { TrackerGrid } from './components/TrackerGrid';
import { AnalyticsDeck } from './components/AnalyticsDeck';
import { HabitModal } from './components/HabitModal';
import { MetricModal } from './components/MetricModal';
import { ArchiveDrawer } from './components/ArchiveDrawer';
import { ShortcutsModal } from './components/ShortcutsModal';
import { SyncModal } from './components/SyncModal';
import { LockScreen } from './components/LockScreen';
import { MobileShell } from './components/MobileShell';
import { Toast } from './components/Toast';

function useIsMobile(breakpoint = 900): boolean {
  const [isMobile, setIsMobile] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth < breakpoint : false
  );
  useEffect(() => {
    const mq = window.matchMedia(`(max-width: ${breakpoint - 1}px)`);
    const update = () => setIsMobile(mq.matches);
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, [breakpoint]);
  return isMobile;
}

export function App() {
  const store = useTrackerStore();
  const { state } = store;
  const isMobile = useIsMobile(900);

  const todayKey = useMemo(() => getTodayDateKey(), []);
  const todayMonthKey = useMemo(() => toMonthKey(todayKey), [todayKey]);

  // Earliest navigable month = join month (or earliest recorded data/sample month).
  const minMonthKey = useMemo<MonthKey>(() => {
    let min: MonthKey = state.joinedAtMonth ?? todayMonthKey;
    for (const h of state.habits) {
      if (h.createdAtMonth < min) min = h.createdAtMonth;
    }
    for (const m of state.metrics) {
      if (m.createdAtMonth < min) min = m.createdAtMonth;
    }
    for (const dk of Object.keys(state.habitChecks)) {
      const mk = toMonthKey(dk as DateKey);
      if (mk < min) min = mk;
    }
    for (const dk of Object.keys(state.metricLogs)) {
      const mk = toMonthKey(dk as DateKey);
      if (mk < min) min = mk;
    }
    return min > todayMonthKey ? todayMonthKey : min;
  }, [state.joinedAtMonth, state.habits, state.metrics, state.habitChecks, state.metricLogs, todayMonthKey]);

  const maxMonthKey = todayMonthKey;

  const [monthKey, setMonthKey] = useState<MonthKey>(todayMonthKey);
  const [viewMode, setViewMode] = useState<ViewMode>('month');
  const [selectedWeekIndex, setSelectedWeekIndex] = useState<number>(() => {
    const days = getMonthDays(todayMonthKey);
    const todayInfo = days.find((d) => d.dateKey === todayKey);
    return todayInfo?.weekIndex ?? 0;
  });

  const [activeCell, setActiveCell] = useState<ActiveCell | null>(null);
  const [pulsingCell, setPulsingCell] = useState<ActiveCell | null>(null);
  const [highlightedDateKey, setHighlightedDateKey] = useState<DateKey | null>(null);
  const [focusedMetricId, setFocusedMetricId] = useState<string | null>(null);

  const [habitModalOpen, setHabitModalOpen] = useState(false);
  const [editingHabit, setEditingHabit] = useState<Habit | null>(null);
  const [metricModalOpen, setMetricModalOpen] = useState(false);
  const [editingMetric, setEditingMetric] = useState<Metric | null>(null);
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [syncOpen, setSyncOpen] = useState(false);
  const [sampleDismissed, setSampleDismissed] = useState(false);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const showToast = useCallback((text: string, actionLabel?: string, onAction?: () => void) => {
    setToast({ id: `${Date.now()}`, text, actionLabel, onAction });
  }, []);

  // Visible sorted habits & metrics scoped accurately to the active month
  const visibleHabits = useMemo(
    () =>
      state.habits
        .filter((h) => isHabitVisibleInMonth(h, monthKey, state.habitChecks))
        .sort((a, b) => a.order - b.order),
    [state.habits, monthKey, state.habitChecks]
  );

  const visibleMetrics = useMemo(
    () =>
      state.metrics
        .filter((m) => isMetricVisibleInMonth(m, monthKey, state.metricLogs))
        .sort((a, b) => a.order - b.order),
    [state.metrics, monthKey, state.metricLogs]
  );

  const archivedHabits = useMemo(
    () => state.habits.filter((h) => Boolean(h.archivedAtMonth)),
    [state.habits]
  );
  const archivedMetrics = useMemo(
    () => state.metrics.filter((m) => Boolean(m.archivedAtMonth)),
    [state.metrics]
  );

  // Derived monthly statistics
  const habitStatsMap = useMemo(() => {
    const map = new Map<string, ReturnType<typeof getHabitMonthStats>>();
    for (const h of visibleHabits) {
      map.set(h.id, getHabitMonthStats(h, monthKey, state.habitChecks, todayKey));
    }
    return map;
  }, [visibleHabits, monthKey, state.habitChecks, todayKey]);

  const dailyCompletionSeries = useMemo(
    () => getDailyCompletionSeries(visibleHabits, monthKey, state.habitChecks, todayKey),
    [visibleHabits, monthKey, state.habitChecks, todayKey]
  );

  const monthCompletion = useMemo(
    () =>
      getMonthCompletionStats(
        state.habits,
        visibleHabits,
        monthKey,
        state.habitChecks,
        todayKey
      ),
    [state.habits, visibleHabits, monthKey, state.habitChecks, todayKey]
  );

  const metricStatsMap = useMemo(() => {
    const map = new Map<string, ReturnType<typeof getMetricMonthStats>>();
    for (const m of visibleMetrics) {
      map.set(m.id, getMetricMonthStats(m, monthKey, state.metricLogs));
    }
    return map;
  }, [visibleMetrics, monthKey, state.metricLogs]);

  const metricCards = useMemo(
    () =>
      visibleMetrics.map((metric) => ({
        metric,
        series: getMetricChartSeries(metric, monthKey, state.metricLogs),
        stats: metricStatsMap.get(metric.id) ?? getMetricMonthStats(metric, monthKey, state.metricLogs),
      })),
    [visibleMetrics, monthKey, state.metricLogs, metricStatsMap]
  );

  const isCompletelyEmpty = useMemo(
    () =>
      Object.keys(state.habitChecks).length === 0 &&
      Object.keys(state.metricLogs).length === 0,
    [state.habitChecks, state.metricLogs]
  );

  const handleChangeMonth = useCallback(
    (next: MonthKey) => {
      if (next < minMonthKey || next > maxMonthKey) return;
      setMonthKey(next);
      setActiveCell(null);
      setHighlightedDateKey(null);
      const days = getMonthDays(next);
      const todayInfo = days.find((d) => d.dateKey === todayKey);
      if (todayInfo) {
        setSelectedWeekIndex(todayInfo.weekIndex);
      } else {
        setSelectedWeekIndex(0);
      }
    },
    [minMonthKey, maxMonthKey, todayKey]
  );

  const handleJumpToday = useCallback(() => {
    setMonthKey(todayMonthKey);
    const days = getMonthDays(todayMonthKey);
    const todayInfo = days.find((d) => d.dateKey === todayKey);
    setSelectedWeekIndex(todayInfo?.weekIndex ?? 0);
  }, [todayMonthKey, todayKey]);

  // Pulse helper for chart -> spreadsheet click-to-jump
  const triggerCellJump = useCallback((cell: ActiveCell) => {
    if (cell.dateKey > todayKey) return;
    if (viewMode === 'week') {
      const days = getMonthDays(monthKey);
      const weeks = getWeekGroups(days);
      const targetWeek = weeks.find((w) => w.days.some((d) => d.dateKey === cell.dateKey));
      if (targetWeek) setSelectedWeekIndex(targetWeek.weekIndex);
    }
    setActiveCell(cell);
    setPulsingCell(cell);

    requestAnimationFrame(() => {
      const el = document.querySelector<HTMLElement>(
        `[data-cell-id="${cell.section}:${cell.id}:${cell.dateKey}"]`
      );
      el?.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'center' });
    });

    window.setTimeout(() => {
      setPulsingCell((prev) =>
        prev &&
        prev.section === cell.section &&
        prev.id === cell.id &&
        prev.dateKey === cell.dateKey
          ? null
          : prev
      );
    }, 1900);
  }, [monthKey, viewMode, todayKey]);

  const handleFocusMetricFromKpi = useCallback((metricId: string) => {
    setFocusedMetricId(metricId);
    const el = document.getElementById(`chart-${metricId}`);
    el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    window.setTimeout(() => {
      setFocusedMetricId((prev) => (prev === metricId ? null : prev));
    }, 1600);
  }, []);

  // Global app-level keyboard shortcuts (Undo/Redo, month navigation, Today, ?)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inEditable =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z' && !inEditable) {
        e.preventDefault();
        if (e.shiftKey) {
          store.redo();
        } else {
          store.undo();
        }
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'y' && !inEditable) {
        e.preventDefault();
        store.redo();
        return;
      }

      if (inEditable || habitModalOpen || metricModalOpen || archiveOpen || syncOpen || e.metaKey || e.ctrlKey || e.altKey) {
        return;
      }

      if (e.key === '?') {
        e.preventDefault();
        setShortcutsOpen((o) => !o);
      } else if (e.key === '[') {
        e.preventDefault();
        handleChangeMonth(shiftMonth(monthKey, -1));
      } else if (e.key === ']') {
        e.preventDefault();
        handleChangeMonth(shiftMonth(monthKey, 1));
      } else if (e.key.toLowerCase() === 't') {
        e.preventDefault();
        handleJumpToday();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [store, habitModalOpen, metricModalOpen, archiveOpen, syncOpen, monthKey, handleChangeMonth, handleJumpToday]);

  // Export & Import handlers
  const handleExportCsv = useCallback(() => {
    const csv = exportMonthAsCsv(state, monthKey, todayKey);
    triggerFileDownload(`gridline-${monthKey}.csv`, csv, 'text/csv;charset=utf-8');
    store.markExported();
    showToast(`Exported ${getMonthLabel(monthKey)} CSV`);
  }, [state, monthKey, todayKey, store, showToast]);

  const handleExportJson = useCallback(() => {
    const json = exportStateAsJson(state);
    triggerFileDownload('gridline-backup.json', json, 'application/json');
    store.markExported();
    showToast('Saved gridline-backup.json');
  }, [state, store, showToast]);

  const handleTriggerImport = useCallback(() => {
    fileInputRef.current?.click();
  }, []);

  const handleFileChange = useCallback(
    async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      e.target.value = '';
      if (!file) return;
      const text = await file.text();
      const result = parseImportedJson(text);
      if (!result.ok) {
        showToast(result.error);
        return;
      }
      store.importState(result.state);
      showToast('Backup restored successfully', 'Undo', store.undo);
    },
    [store, showToast]
  );

  const handleClearMonth = useCallback(() => {
    const confirmed = window.confirm(
      `Clear all habit checks and metric entries for ${getMonthLabel(monthKey)}? You can undo right after.`
    );
    if (!confirmed) return;
    store.clearMonthData(monthKey);
    showToast(`Cleared ${getMonthLabel(monthKey)} logs`, 'Undo', store.undo);
  }, [monthKey, store, showToast]);

  const handleDeleteHabit = useCallback(
    (id: string) => {
      const target = state.habits.find((h) => h.id === id);
      store.deleteHabit(id);
      showToast(
        target ? `Deleted "${target.name}"` : 'Habit deleted',
        'Undo',
        store.undo
      );
    },
    [state.habits, store, showToast]
  );

  const handleDeleteMetric = useCallback(
    (id: string) => {
      const target = state.metrics.find((m) => m.id === id);
      store.deleteMetric(id);
      showToast(
        target ? `Deleted "${target.name}"` : 'Tracker deleted',
        'Undo',
        store.undo
      );
    },
    [state.metrics, store, showToast]
  );

  if (!store.isUnlocked) {
    return <LockScreen onUnlocked={store.unlockWithPin} />;
  }

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)] transition-colors duration-150">
      <input
        ref={fileInputRef}
        type="file"
        accept=".json,application/json"
        className="hidden"
        onChange={handleFileChange}
      />

      {isMobile ? (
        <MobileShell
          monthKey={monthKey}
          todayKey={todayKey}
          todayMonthKey={todayMonthKey}
          minMonthKey={minMonthKey}
          maxMonthKey={maxMonthKey}
          theme={state.theme}
          timeFormat={state.timeFormat}
          habits={visibleHabits}
          metrics={visibleMetrics}
          habitChecks={state.habitChecks}
          metricLogs={state.metricLogs}
          habitStatsMap={habitStatsMap}
          metricStatsMap={metricStatsMap}
          dailyCompletionSeries={dailyCompletionSeries}
          monthCompletion={monthCompletion}
          metricCards={metricCards}
          syncStatus={store.syncStatus}
          hasSampleData={Boolean(state.hasSampleData)}
          canUndo={store.canUndo}
          canRedo={store.canRedo}
          archivedCount={archivedHabits.length + archivedMetrics.length}
          onOpenSync={() => setSyncOpen(true)}
          onToggleTheme={store.toggleTheme}
          onToggleTimeFormat={store.toggleTimeFormat}
          onUndo={store.undo}
          onRedo={store.redo}
          onExportCsv={handleExportCsv}
          onExportJson={handleExportJson}
          onImportJson={handleTriggerImport}
          onOpenArchive={() => setArchiveOpen(true)}
          onClearMonth={handleClearMonth}
          onChangeMonth={handleChangeMonth}
          onToggleHabit={store.toggleHabitCheck}
          onSetMetricValue={store.setMetricValue}
          onQuickAddHabit={(name) => store.addHabit({ name, createdAtMonth: monthKey })}
          onEditHabit={(habit) => {
            setEditingHabit(habit);
            setHabitModalOpen(true);
          }}
          onReorderHabits={store.reorderHabits}
          onOpenAddHabit={() => {
            setEditingHabit(null);
            setHabitModalOpen(true);
          }}
          onOpenAddMetric={() => {
            setEditingMetric(null);
            setMetricModalOpen(true);
          }}
          onEditMetric={(metric) => {
            setEditingMetric(metric);
            setMetricModalOpen(true);
          }}
          onReorderMetrics={store.reorderMetrics}
          onLoadSample={() => {
            store.loadSampleData(monthKey);
            showToast('Loaded sample month preview', 'Clear', store.clearSampleData);
          }}
          onClearSample={() => {
            store.clearSampleData();
            showToast('Cleared sample data', 'Undo', store.undo);
          }}
        />
      ) : (
        <>
          <TopBar
            monthKey={monthKey}
            todayMonthKey={todayMonthKey}
            minMonthKey={minMonthKey}
            maxMonthKey={maxMonthKey}
            viewMode={viewMode}
            theme={state.theme}
            timeFormat={state.timeFormat}
            hasSampleData={Boolean(state.hasSampleData)}
            canUndo={store.canUndo}
            canRedo={store.canRedo}
            archivedCount={archivedHabits.length + archivedMetrics.length}
            syncStatus={store.syncStatus}
            onOpenSync={() => setSyncOpen(true)}
            onChangeMonth={handleChangeMonth}
            onJumpToday={handleJumpToday}
            onChangeViewMode={setViewMode}
            onOpenAddHabit={() => {
              setEditingHabit(null);
              setHabitModalOpen(true);
            }}
            onOpenAddMetric={() => {
              setEditingMetric(null);
              setMetricModalOpen(true);
            }}
            onToggleTheme={store.toggleTheme}
            onToggleTimeFormat={store.toggleTimeFormat}
            onUndo={store.undo}
            onRedo={store.redo}
            onExportCsv={handleExportCsv}
            onExportJson={handleExportJson}
            onImportJson={handleTriggerImport}
            onOpenArchive={() => setArchiveOpen(true)}
            onOpenShortcuts={() => setShortcutsOpen(true)}
            onLoadSample={() => {
              store.loadSampleData(monthKey);
              showToast('Loaded sample month preview', 'Clear', store.clearSampleData);
            }}
            onClearSample={() => {
              store.clearSampleData();
              showToast('Cleared sample data', 'Undo', store.undo);
            }}
            onClearMonth={handleClearMonth}
          />

          <main
            key={monthKey}
            className="animate-month-in mx-auto flex max-w-[1680px] flex-col gap-5 px-5 py-5 pb-12"
          >
        {/* First-run subtle sample preview prompt */}
        {isCompletelyEmpty && !sampleDismissed && (
          <div className="flex items-center justify-between gap-4 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-sheet)] px-4 py-2.5 text-[12.5px]">
            <div className="flex items-center gap-2.5 text-[var(--text-secondary)]">
              <Sparkles className="h-4 w-4 shrink-0 text-[var(--accent)]" />
              <span>
                Fresh sheet ready for <strong className="font-semibold text-[var(--text-primary)]">{getMonthLabel(monthKey)}</strong>. Start clicking checkboxes, or load a sample month to preview the area graphs right away.
              </span>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  store.loadSampleData(monthKey);
                  showToast('Loaded sample month preview', 'Clear', store.clearSampleData);
                }}
                className="h-7 rounded-lg bg-[var(--accent-soft)] px-3 text-[12px] font-semibold text-[var(--accent)] transition-opacity hover:opacity-85"
              >
                Load sample month
              </button>
              <button
                type="button"
                onClick={() => setSampleDismissed(true)}
                aria-label="Dismiss tip"
                className="flex h-7 w-7 items-center justify-center rounded-md text-[var(--text-muted)] hover:bg-[var(--bg-hover)]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* Active sample indicator banner */}
        {state.hasSampleData && (
          <div className="flex items-center justify-between gap-4 rounded-xl border border-[var(--accent)]/30 bg-[var(--accent-soft)]/50 px-4 py-2 text-[12px] text-[var(--text-primary)]">
            <span className="flex items-center gap-2">
              <Sparkles className="h-3.5 w-3.5 text-[var(--accent)]" />
              Viewing sample preview data across two months so trends and deltas are active.
            </span>
            <button
              type="button"
              onClick={() => {
                store.clearSampleData();
                showToast('Sample data cleared. Ready to track for real.', 'Undo', store.undo);
              }}
              className="rounded-md bg-[var(--bg-sheet)] px-2.5 py-1 text-[11.5px] font-semibold text-[var(--text-primary)] shadow-xs hover:bg-[var(--bg-hover)]"
            >
              Clear sample & start fresh
            </button>
          </div>
        )}

        {/* Compact Single-Row Live KPI Strip */}
        <KpiStrip
          monthKey={monthKey}
          todayMonthKey={todayMonthKey}
          timeFormat={state.timeFormat}
          completion={monthCompletion}
          metrics={visibleMetrics.map((metric) => ({
            metric,
            stats: metricStatsMap.get(metric.id) ?? getMetricMonthStats(metric, monthKey, state.metricLogs),
          }))}
          onFocusMetric={handleFocusMetricFromKpi}
        />

        {/* Hero Spreadsheet Matrix */}
        <TrackerGrid
          monthKey={monthKey}
          todayKey={todayKey}
          viewMode={viewMode}
          selectedWeekIndex={selectedWeekIndex}
          timeFormat={state.timeFormat}
          habits={visibleHabits}
          metrics={visibleMetrics}
          habitChecks={state.habitChecks}
          metricLogs={state.metricLogs}
          habitStatsMap={habitStatsMap}
          metricStatsMap={metricStatsMap}
          dailyCompletionSeries={dailyCompletionSeries}
          monthPct={monthCompletion.pct}
          highlightedDateKey={highlightedDateKey}
          pulsingCell={pulsingCell}
          activeCell={activeCell}
          onChangeActiveCell={setActiveCell}
          onHoverDateKey={setHighlightedDateKey}
          onChangeWeekIndex={setSelectedWeekIndex}
          onPaintBatch={store.applyHabitCheckBatch}
          onSetMetricValue={store.setMetricValue}
          onQuickAddHabit={(name) => {
            store.addHabit({ name, createdAtMonth: monthKey });
          }}
          onOpenAddMetric={() => {
            setEditingMetric(null);
            setMetricModalOpen(true);
          }}
          onEditHabit={(habit) => {
            setEditingHabit(habit);
            setHabitModalOpen(true);
          }}
          onQuickRenameHabit={(id, name) => store.updateHabit(id, { name })}
          onEditMetric={(metric) => {
            setEditingMetric(metric);
            setMetricModalOpen(true);
          }}
          onReorderHabits={store.reorderHabits}
          onReorderMetrics={store.reorderMetrics}
        />

        {/* Colorful Area Analytics Deck */}
        <AnalyticsDeck
          monthKey={monthKey}
          todayKey={todayKey}
          theme={state.theme}
          timeFormat={state.timeFormat}
          habits={visibleHabits}
          habitChecks={state.habitChecks}
          habitStatsMap={habitStatsMap}
          dailyCompletionSeries={dailyCompletionSeries}
          monthCompletion={monthCompletion}
          metricCards={metricCards}
          focusedMetricId={focusedMetricId}
          onHoverDateKey={setHighlightedDateKey}
          onJumpToMetricCell={(metricId, dateKey) =>
            triggerCellJump({ section: 'metric', id: metricId, dateKey })
          }
          onJumpToHabitCell={(habitId, dateKey) =>
            triggerCellJump({ section: 'habit', id: habitId, dateKey })
          }
          onEditMetric={(metric) => {
            setEditingMetric(metric);
            setMetricModalOpen(true);
          }}
        />
      </main>
        </>
      )}

      <HabitModal
        open={habitModalOpen}
        editingHabit={editingHabit}
        usedColors={visibleHabits.map((h) => h.color)}
        activeMonth={monthKey}
        onClose={() => setHabitModalOpen(false)}
        onCreate={(draft) => {
          store.addHabit({ ...draft, createdAtMonth: monthKey });
          showToast(`Added "${draft.name}"`);
        }}
        onUpdate={(id, patch) => store.updateHabit(id, patch)}
        onArchive={(id, mk) => {
          const target = state.habits.find((h) => h.id === id);
          store.archiveHabit(id, mk);
          showToast(
            target ? `Archived "${target.name}"` : 'Habit archived',
            'Undo',
            store.undo
          );
        }}
        onDelete={handleDeleteHabit}
      />

      <MetricModal
        open={metricModalOpen}
        editingMetric={editingMetric}
        usedColors={visibleMetrics.map((m) => m.color)}
        activeMonth={monthKey}
        onClose={() => setMetricModalOpen(false)}
        onCreate={(draft) => {
          store.addMetric({ ...draft, createdAtMonth: monthKey });
          showToast(`Added "${draft.name}" tracker`);
        }}
        onUpdate={(id, patch) => store.updateMetric(id, patch)}
        onArchive={(id, mk) => {
          const target = state.metrics.find((m) => m.id === id);
          store.archiveMetric(id, mk);
          showToast(
            target ? `Archived "${target.name}"` : 'Tracker archived',
            'Undo',
            store.undo
          );
        }}
        onDelete={handleDeleteMetric}
      />

      <ArchiveDrawer
        open={archiveOpen}
        archivedHabits={archivedHabits}
        archivedMetrics={archivedMetrics}
        lastExportedAt={state.lastExportedAt}
        cloudBackup={store.cloudBackup}
        cloudEnabled={store.isSupabaseConfigured}
        onClose={() => setArchiveOpen(false)}
        onRestoreHabit={(id) => {
          store.restoreHabit(id);
          showToast('Habit restored');
        }}
        onDeleteHabit={handleDeleteHabit}
        onRestoreMetric={(id) => {
          store.restoreMetric(id);
          showToast('Tracker restored');
        }}
        onDeleteMetric={handleDeleteMetric}
        onBackupNow={async () => {
          try {
            await store.backupNow();
            showToast('Cloud backup saved (replaced old one)');
          } catch (err) {
            showToast(err instanceof Error ? err.message : 'Backup failed');
          }
        }}
        onRestoreCloudBackup={async () => {
          if (!window.confirm('Restore your saved backup? This replaces current live data (you can Undo right after).')) {
            return;
          }
          try {
            const meta = await store.restoreCloudBackup();
            showToast(meta ? 'Backup restored' : 'No backup found', meta ? 'Undo' : undefined, meta ? store.undo : undefined);
          } catch (err) {
            showToast(err instanceof Error ? err.message : 'Restore failed');
          }
        }}
        onExportCsv={handleExportCsv}
        onExportJson={handleExportJson}
        onImportJson={handleTriggerImport}
      />

      <ShortcutsModal open={shortcutsOpen} onClose={() => setShortcutsOpen(false)} />
      <SyncModal
        open={syncOpen}
        configured={store.isSupabaseConfigured}
        status={store.syncStatus}
        lastSyncedAt={store.lastSyncedAt}
        syncError={store.syncError}
        cloudBackup={store.cloudBackup}
        onClose={() => setSyncOpen(false)}
        onForcePull={store.forcePullCloud}
        onForcePush={store.forcePushCloud}
        onBackupNow={store.backupNow}
        onRestoreBackup={store.restoreCloudBackup}
        onChangePin={store.changePin}
        onLockDevice={store.lockDevice}
      />
      <Toast toast={toast} onDismiss={() => setToast(null)} />
    </div>
  );
}
export default App;
