import { useCallback, useEffect, useRef, useState } from 'react';
import { arrayMove } from '@dnd-kit/sortable';
import type { DateKey, Habit, Metric, MonthKey, TrackerStateV1 } from '../types/tracker';
import { buildSampleData, createInitialState } from '../constants/defaults';
import { pickNextColor } from '../constants/palette';
import { getMonthDays, getTodayDateKey, toMonthKey } from '../lib/dates';
import {
  createHistory,
  pushHistory,
  redoHistory,
  undoHistory,
  type HistoryStack,
} from '../lib/history';
import { createLocalStorageAdapter, STORAGE_KEY, validateTrackerState } from '../lib/storage';

const adapter = createLocalStorageAdapter(STORAGE_KEY);

function loadInitialState(): TrackerStateV1 {
  if (typeof window === 'undefined') return createInitialState();
  return adapter.load() ?? createInitialState();
}

function makeId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

export interface NewHabitInput {
  name: string;
  color?: string;
  weeklyGoal?: number;
  category?: string;
  createdAtMonth: MonthKey;
}

export interface NewMetricInput {
  name: string;
  kind: Metric['kind'];
  unit: string;
  step: number;
  precision: number;
  target?: number;
  direction: Metric['direction'];
  color?: string;
  createdAtMonth: MonthKey;
}

export function useTrackerStore() {
  const [state, setState] = useState<TrackerStateV1>(loadInitialState);
  const [history, setHistory] = useState<HistoryStack<TrackerStateV1>>(() => createHistory());
  const stateRef = useRef(state);
  stateRef.current = state;

  // Persist synchronously after state changes (tiny payload, zero race on reload).
  useEffect(() => {
    adapter.save(state);
    document.documentElement.setAttribute('data-theme', state.theme);
  }, [state]);

  // Cross-tab sync
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key !== STORAGE_KEY || !e.newValue) return;
      try {
        const next = validateTrackerState(JSON.parse(e.newValue));
        if (next) setState(next);
      } catch {
        // Ignore invalid cross-tab data
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  /** Commit a data mutation while recording an undo snapshot. */
  const commit = useCallback((updater: (prev: TrackerStateV1) => TrackerStateV1) => {
    setState((prev) => {
      const next = updater(prev);
      if (next === prev) return prev;
      setHistory((h) => pushHistory(h, prev));
      return next;
    });
  }, []);

  /** Commit a preference change without polluting undo history. */
  const commitPref = useCallback((updater: (prev: TrackerStateV1) => TrackerStateV1) => {
    setState(updater);
  }, []);

  const undo = useCallback(() => {
    setHistory((h) => {
      const result = undoHistory(h, stateRef.current);
      if (!result) return h;
      setState(result.value);
      return result.stack;
    });
  }, []);

  const redo = useCallback(() => {
    setHistory((h) => {
      const result = redoHistory(h, stateRef.current);
      if (!result) return h;
      setState(result.value);
      return result.stack;
    });
  }, []);

  const toggleTheme = useCallback(() => {
    commitPref((prev) => ({
      ...prev,
      theme: prev.theme === 'light' ? 'dark' : 'light',
    }));
  }, [commitPref]);

  const toggleTimeFormat = useCallback(() => {
    commitPref((prev) => ({
      ...prev,
      timeFormat: prev.timeFormat === '12h' ? '24h' : '12h',
    }));
  }, [commitPref]);

  const applyHabitCheckBatch = useCallback(
    (entries: Array<{ habitId: string; dateKey: DateKey; checked: boolean }>) => {
      if (entries.length === 0) return;
      commit((prev) => {
        let changed = false;
        const nextChecks = { ...prev.habitChecks };

        for (const { habitId, dateKey, checked } of entries) {
          const existingDay = nextChecks[dateKey];
          const wasChecked = Boolean(existingDay?.[habitId]);
          if (wasChecked === checked) continue;
          changed = true;

          if (checked) {
            nextChecks[dateKey] = { ...(existingDay ?? {}), [habitId]: true };
          } else if (existingDay) {
            const copy = { ...existingDay };
            delete copy[habitId];
            if (Object.keys(copy).length === 0) {
              delete nextChecks[dateKey];
            } else {
              nextChecks[dateKey] = copy;
            }
          }
        }

        if (!changed) return prev;
        return { ...prev, habitChecks: nextChecks };
      });
    },
    [commit]
  );

  const toggleHabitCheck = useCallback(
    (habitId: string, dateKey: DateKey) => {
      const isChecked = Boolean(stateRef.current.habitChecks[dateKey]?.[habitId]);
      applyHabitCheckBatch([{ habitId, dateKey, checked: !isChecked }]);
    },
    [applyHabitCheckBatch]
  );

  const setMetricValue = useCallback(
    (metricId: string, dateKey: DateKey, value: number | null) => {
      commit((prev) => {
        const existingDay = prev.metricLogs[dateKey];
        const current = existingDay?.[metricId];
        if (value === null && current === undefined) return prev;
        if (value !== null && current === value) return prev;

        const nextLogs = { ...prev.metricLogs };
        if (value === null) {
          if (existingDay) {
            const copy = { ...existingDay };
            delete copy[metricId];
            if (Object.keys(copy).length === 0) {
              delete nextLogs[dateKey];
            } else {
              nextLogs[dateKey] = copy;
            }
          }
        } else {
          nextLogs[dateKey] = { ...(existingDay ?? {}), [metricId]: value };
        }
        return { ...prev, metricLogs: nextLogs };
      });
    },
    [commit]
  );

  const addHabit = useCallback(
    (input: NewHabitInput): Habit | null => {
      const trimmed = input.name.trim();
      if (!trimmed) return null;
      const newHabit: Habit = {
        id: makeId('habit'),
        name: trimmed,
        color:
          input.color ??
          pickNextColor(stateRef.current.habits.filter((h) => !h.archivedAtMonth).map((h) => h.color)),
        weeklyGoal: Math.min(7, Math.max(1, input.weeklyGoal ?? 7)),
        category: input.category?.trim() || undefined,
        createdAtMonth: input.createdAtMonth,
        order: stateRef.current.habits.length,
      };
      commit((prev) => ({
        ...prev,
        habits: [...prev.habits, { ...newHabit, order: prev.habits.length }],
      }));
      return newHabit;
    },
    [commit]
  );

  const updateHabit = useCallback(
    (id: string, patch: Partial<Omit<Habit, 'id'>>) => {
      commit((prev) => ({
        ...prev,
        habits: prev.habits.map((h) => (h.id === id ? { ...h, ...patch } : h)),
      }));
    },
    [commit]
  );

  const archiveHabit = useCallback(
    (id: string, monthKey: MonthKey) => {
      commit((prev) => ({
        ...prev,
        habits: prev.habits.map((h) =>
          h.id === id ? { ...h, archivedAtMonth: monthKey } : h
        ),
      }));
    },
    [commit]
  );

  const restoreHabit = useCallback(
    (id: string) => {
      commit((prev) => ({
        ...prev,
        habits: prev.habits.map((h) =>
          h.id === id ? { ...h, archivedAtMonth: undefined } : h
        ),
      }));
    },
    [commit]
  );

  const deleteHabit = useCallback(
    (id: string) => {
      commit((prev) => {
        const nextChecks: Record<DateKey, Record<string, true>> = {};
        for (const [dk, entry] of Object.entries(prev.habitChecks)) {
          if (entry[id]) {
            const copy = { ...entry };
            delete copy[id];
            if (Object.keys(copy).length > 0) nextChecks[dk as DateKey] = copy;
          } else {
            nextChecks[dk as DateKey] = entry;
          }
        }
        const remaining = prev.habits
          .filter((h) => h.id !== id)
          .sort((a, b) => a.order - b.order)
          .map((h, i) => ({ ...h, order: i }));
        return { ...prev, habits: remaining, habitChecks: nextChecks };
      });
    },
    [commit]
  );

  const reorderHabits = useCallback(
    (activeId: string, overId: string) => {
      if (activeId === overId) return;
      commit((prev) => {
        const sorted = [...prev.habits].sort((a, b) => a.order - b.order);
        const oldIndex = sorted.findIndex((h) => h.id === activeId);
        const newIndex = sorted.findIndex((h) => h.id === overId);
        if (oldIndex < 0 || newIndex < 0) return prev;
        const moved = arrayMove(sorted, oldIndex, newIndex).map((h, i) => ({
          ...h,
          order: i,
        }));
        return { ...prev, habits: moved };
      });
    },
    [commit]
  );

  const addMetric = useCallback(
    (input: NewMetricInput): Metric | null => {
      const trimmed = input.name.trim();
      if (!trimmed) return null;
      const newMetric: Metric = {
        id: makeId('metric'),
        name: trimmed,
        kind: input.kind,
        unit: input.kind === 'time' ? '' : input.unit.trim(),
        step: input.step > 0 ? input.step : 1,
        precision: Math.min(4, Math.max(0, input.precision)),
        target: input.target,
        direction: input.direction,
        color:
          input.color ??
          pickNextColor(stateRef.current.metrics.filter((m) => !m.archivedAtMonth).map((m) => m.color)),
        createdAtMonth: input.createdAtMonth,
        order: stateRef.current.metrics.length,
      };
      commit((prev) => ({
        ...prev,
        metrics: [...prev.metrics, { ...newMetric, order: prev.metrics.length }],
      }));
      return newMetric;
    },
    [commit]
  );

  const updateMetric = useCallback(
    (id: string, patch: Partial<Omit<Metric, 'id'>>) => {
      commit((prev) => ({
        ...prev,
        metrics: prev.metrics.map((m) => (m.id === id ? { ...m, ...patch } : m)),
      }));
    },
    [commit]
  );

  const archiveMetric = useCallback(
    (id: string, monthKey: MonthKey) => {
      commit((prev) => ({
        ...prev,
        metrics: prev.metrics.map((m) =>
          m.id === id ? { ...m, archivedAtMonth: monthKey } : m
        ),
      }));
    },
    [commit]
  );

  const restoreMetric = useCallback(
    (id: string) => {
      commit((prev) => ({
        ...prev,
        metrics: prev.metrics.map((m) =>
          m.id === id ? { ...m, archivedAtMonth: undefined } : m
        ),
      }));
    },
    [commit]
  );

  const deleteMetric = useCallback(
    (id: string) => {
      commit((prev) => {
        const nextLogs: Record<DateKey, Record<string, number>> = {};
        for (const [dk, entry] of Object.entries(prev.metricLogs)) {
          if (entry[id] !== undefined) {
            const copy = { ...entry };
            delete copy[id];
            if (Object.keys(copy).length > 0) nextLogs[dk as DateKey] = copy;
          } else {
            nextLogs[dk as DateKey] = entry;
          }
        }
        const remaining = prev.metrics
          .filter((m) => m.id !== id)
          .sort((a, b) => a.order - b.order)
          .map((m, i) => ({ ...m, order: i }));
        return { ...prev, metrics: remaining, metricLogs: nextLogs };
      });
    },
    [commit]
  );

  const reorderMetrics = useCallback(
    (activeId: string, overId: string) => {
      if (activeId === overId) return;
      commit((prev) => {
        const sorted = [...prev.metrics].sort((a, b) => a.order - b.order);
        const oldIndex = sorted.findIndex((m) => m.id === activeId);
        const newIndex = sorted.findIndex((m) => m.id === overId);
        if (oldIndex < 0 || newIndex < 0) return prev;
        const moved = arrayMove(sorted, oldIndex, newIndex).map((m, i) => ({
          ...m,
          order: i,
        }));
        return { ...prev, metrics: moved };
      });
    },
    [commit]
  );

  const loadSampleData = useCallback(
    (monthKey: MonthKey) => {
      commit((prev) => buildSampleData(prev, monthKey));
    },
    [commit]
  );

  const clearSampleData = useCallback(() => {
    commit((prev) => ({
      ...prev,
      habitChecks: {},
      metricLogs: {},
      hasSampleData: false,
    }));
  }, [commit]);

  const clearMonthData = useCallback(
    (monthKey: MonthKey) => {
      commit((prev) => {
        const days = new Set(getMonthDays(monthKey).map((d) => d.dateKey));
        const nextChecks: Record<DateKey, Record<string, true>> = {};
        const nextLogs: Record<DateKey, Record<string, number>> = {};

        for (const [dk, entry] of Object.entries(prev.habitChecks)) {
          if (!days.has(dk as DateKey)) nextChecks[dk as DateKey] = entry;
        }
        for (const [dk, entry] of Object.entries(prev.metricLogs)) {
          if (!days.has(dk as DateKey)) nextLogs[dk as DateKey] = entry;
        }
        return { ...prev, habitChecks: nextChecks, metricLogs: nextLogs };
      });
    },
    [commit]
  );

  const importState = useCallback(
    (imported: TrackerStateV1) => {
      commit(() => imported);
    },
    [commit]
  );

  const resetToFresh = useCallback(() => {
    commit(() => createInitialState(toMonthKey(getTodayDateKey())));
  }, [commit]);

  const markExported = useCallback(() => {
    commitPref((prev) => ({ ...prev, lastExportedAt: new Date().toISOString() }));
  }, [commitPref]);

  return {
    state,
    canUndo: history.past.length > 0,
    canRedo: history.future.length > 0,
    undo,
    redo,
    toggleTheme,
    toggleTimeFormat,
    toggleHabitCheck,
    applyHabitCheckBatch,
    setMetricValue,
    addHabit,
    updateHabit,
    archiveHabit,
    restoreHabit,
    deleteHabit,
    reorderHabits,
    addMetric,
    updateMetric,
    archiveMetric,
    restoreMetric,
    deleteMetric,
    reorderMetrics,
    loadSampleData,
    clearSampleData,
    clearMonthData,
    importState,
    resetToFresh,
    markExported,
  };
}
