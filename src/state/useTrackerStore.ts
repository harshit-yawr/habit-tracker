import { useCallback, useEffect, useRef, useState } from 'react';
import { arrayMove } from '@dnd-kit/sortable';
import type { RealtimeChannel } from '@supabase/supabase-js';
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
import { clearSyncedClient, getSyncedClient, isSupabaseConfigured } from '../lib/supabase';
import {
  changeRemotePin,
  clearAllRemoteLogs,
  clearRemoteMonth,
  deleteHabitRow,
  deleteMetricRow,
  deriveChannelId,
  fetchCloudBackupMeta,
  fetchCloudBackupSnapshot,
  fetchCloudState,
  PIN_STORAGE_KEY,
  pushFullCloudState,
  pushHabitCheckBatch,
  pushHabitRow,
  pushHabitsBatch,
  pushMetricLog,
  pushMetricRow,
  pushMetricsBatch,
  pushPreferences,
  replaceAllRemoteState,
  saveCloudBackup,
  type CloudBackupMeta,
  type SyncStatus,
} from '../lib/sync';

const adapter = createLocalStorageAdapter(STORAGE_KEY);

function loadInitialState(): TrackerStateV1 {
  if (typeof window === 'undefined') return createInitialState();
  return adapter.load() ?? createInitialState();
}

function loadSavedPin(): string | null {
  if (typeof window === 'undefined' || !isSupabaseConfigured) return null;
  try {
    return window.localStorage.getItem(PIN_STORAGE_KEY);
  } catch {
    return null;
  }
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

  const [pin, setPin] = useState<string | null>(loadSavedPin);
  const pinRef = useRef<string | null>(pin);
  pinRef.current = pin;

  const [syncStatus, setSyncStatus] = useState<SyncStatus>(
    isSupabaseConfigured ? (pin ? 'connecting' : 'local') : 'local'
  );
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [cloudBackup, setCloudBackup] = useState<CloudBackupMeta | null>(null);
  const inflightWritesRef = useRef(0);
  const channelRef = useRef<RealtimeChannel | null>(null);
  const deviceIdRef = useRef<string>(makeId('dev'));

  // Persist synchronously after state changes (local-first, zero flicker on reload).
  useEffect(() => {
    adapter.save(state);
    document.documentElement.setAttribute('data-theme', state.theme);
  }, [state]);

  // Cross-tab localStorage sync
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key !== STORAGE_KEY || !e.newValue) return;
      try {
        const next = validateTrackerState(JSON.parse(e.newValue));
        if (next) setState(next);
      } catch {
        // Ignore malformed cross-tab writes
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  // Network online/offline awareness
  useEffect(() => {
    const onOffline = () => {
      if (pinRef.current) setSyncStatus('offline');
    };
    const onOnline = () => {
      if (pinRef.current) setSyncStatus('synced');
    };
    window.addEventListener('offline', onOffline);
    window.addEventListener('online', onOnline);
    return () => {
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('online', onOnline);
    };
  }, []);

  const broadcastChange = useCallback(() => {
    void channelRef.current?.send({
      type: 'broadcast',
      event: 'state-updated',
      payload: { sender: deviceIdRef.current, at: Date.now() },
    });
  }, []);

  const pullCloud = useCallback(async (activePin: string, pushIfEmpty: boolean) => {
    setSyncStatus('connecting');
    setSyncError(null);
    const cloud = await fetchCloudState(activePin);
    if (!cloud.hasCloudData) {
      if (pushIfEmpty) {
        await pushFullCloudState(activePin, stateRef.current);
      }
      setLastSyncedAt(new Date().toISOString());
      setSyncStatus('synced');
      return;
    }
    setState((prev) => ({
      ...prev,
      theme: cloud.prefs?.theme ?? prev.theme,
      timeFormat: cloud.prefs?.time_format ?? prev.timeFormat,
      habits: cloud.habits,
      metrics: cloud.metrics,
      habitChecks: cloud.habitChecks,
      metricLogs: cloud.metricLogs,
      hasSampleData: false,
    }));
    setLastSyncedAt(new Date().toISOString());
    setSyncStatus('synced');
  }, []);

  const runCloudWrite = useCallback(
    async (task: (activePin: string) => Promise<void>) => {
      const activePin = pinRef.current;
      if (!activePin || !isSupabaseConfigured) return;
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        setSyncStatus('offline');
        return;
      }
      inflightWritesRef.current += 1;
      setSyncStatus('syncing');
      setSyncError(null);
      try {
        await task(activePin);
        broadcastChange();
        setLastSyncedAt(new Date().toISOString());
      } catch (err) {
        setSyncError(err instanceof Error ? err.message : 'Cloud write failed.');
        setSyncStatus('error');
        inflightWritesRef.current = Math.max(0, inflightWritesRef.current - 1);
        return;
      }
      inflightWritesRef.current = Math.max(0, inflightWritesRef.current - 1);
      if (inflightWritesRef.current === 0) {
        setSyncStatus('synced');
      }
    },
    [broadcastChange]
  );

  // Pull cloud data + subscribe to instant Realtime Broadcast whenever unlocked
  useEffect(() => {
    if (!isSupabaseConfigured || !pin) return;
    const client = getSyncedClient(pin);
    if (!client) return;

    let cancelled = false;

    pullCloud(pin, true).catch((err) => {
      if (cancelled) return;
      setSyncError(err instanceof Error ? err.message : 'Could not load synced data.');
      setSyncStatus('error');
    });

    fetchCloudBackupMeta(pin)
      .then((meta) => {
        if (!cancelled) setCloudBackup(meta);
      })
      .catch(() => {});

    deriveChannelId(pin).then((channelName) => {
      if (cancelled) return;
      const channel = client
        .channel(channelName, { config: { broadcast: { self: false } } })
        .on('broadcast', { event: 'state-updated' }, (msg) => {
          const sender = (msg?.payload as { sender?: string } | undefined)?.sender;
          if (sender === deviceIdRef.current) return;
          void pullCloud(pin, false).catch(() => {});
        })
        .subscribe((status) => {
          if (status === 'SUBSCRIBED') {
            setSyncStatus((cur) => (cur === 'syncing' ? cur : 'synced'));
          }
        });
      channelRef.current = channel;
    });

    return () => {
      cancelled = true;
      if (channelRef.current) {
        client.removeChannel(channelRef.current);
        channelRef.current = null;
      }
    };
  }, [pin, pullCloud]);

  const unlockWithPin = useCallback((enteredPin: string) => {
    try {
      window.localStorage.setItem(PIN_STORAGE_KEY, enteredPin);
    } catch {
      // Ignore storage error
    }
    setPin(enteredPin);
    setSyncError(null);
    setSyncStatus('connecting');
  }, []);

  const lockDevice = useCallback(() => {
    try {
      window.localStorage.removeItem(PIN_STORAGE_KEY);
    } catch {
      // Ignore storage error
    }
    clearSyncedClient();
    channelRef.current = null;
    setPin(null);
    setSyncStatus('local');
  }, []);

  const handleChangePin = useCallback(async (oldPin: string, newPin: string) => {
    try {
      const ok = await changeRemotePin(oldPin, newPin);
      if (!ok) return { ok: false, error: 'Current PIN is incorrect.' };
      try {
        window.localStorage.setItem(PIN_STORAGE_KEY, newPin);
      } catch {
        // Ignore
      }
      clearSyncedClient();
      setPin(newPin);
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : 'Failed to change PIN.' };
    }
  }, []);

  const forcePullCloud = useCallback(async () => {
    const activePin = pinRef.current;
    if (!activePin) return;
    await pullCloud(activePin, false);
  }, [pullCloud]);

  const forcePushCloud = useCallback(async () => {
    await runCloudWrite((activePin) => pushFullCloudState(activePin, stateRef.current));
  }, [runCloudWrite]);

  const commit = useCallback((updater: (prev: TrackerStateV1) => TrackerStateV1) => {
    setState((prev) => {
      const next = updater(prev);
      if (next === prev) return prev;
      setHistory((h) => pushHistory(h, prev));
      return next;
    });
  }, []);

  const commitPref = useCallback((updater: (prev: TrackerStateV1) => TrackerStateV1) => {
    setState(updater);
  }, []);

  const backupNow = useCallback(async (): Promise<CloudBackupMeta> => {
    const activePin = pinRef.current;
    if (!activePin || !isSupabaseConfigured) {
      throw new Error('Unlock cloud sync first to save a cloud backup.');
    }
    const meta = await saveCloudBackup(activePin, stateRef.current);
    setCloudBackup(meta);
    commitPref((prev) => ({ ...prev, lastExportedAt: meta.backedUpAt }));
    return meta;
  }, [commitPref]);

  const restoreCloudBackup = useCallback(async (): Promise<CloudBackupMeta | null> => {
    const activePin = pinRef.current;
    if (!activePin || !isSupabaseConfigured) {
      throw new Error('Unlock cloud sync first to restore a cloud backup.');
    }
    const res = await fetchCloudBackupSnapshot(activePin);
    if (!res) return null;
    const validated = validateTrackerState(res.snapshot);
    if (!validated) {
      throw new Error('Saved backup snapshot is invalid.');
    }
    commit(() => validated);
    await runCloudWrite((p) => replaceAllRemoteState(p, validated));
    setCloudBackup(res.meta);
    return res.meta;
  }, [commit, runCloudWrite]);

  const undo = useCallback(() => {
    setHistory((h) => {
      const result = undoHistory(h, stateRef.current);
      if (!result) return h;
      setState(result.value);
      void runCloudWrite((activePin) => pushFullCloudState(activePin, result.value));
      return result.stack;
    });
  }, [runCloudWrite]);

  const redo = useCallback(() => {
    setHistory((h) => {
      const result = redoHistory(h, stateRef.current);
      if (!result) return h;
      setState(result.value);
      void runCloudWrite((activePin) => pushFullCloudState(activePin, result.value));
      return result.stack;
    });
  }, [runCloudWrite]);

  const toggleTheme = useCallback(() => {
    const nextTheme = stateRef.current.theme === 'light' ? 'dark' : 'light';
    commitPref((prev) => ({ ...prev, theme: nextTheme }));
    void runCloudWrite((activePin) => pushPreferences(activePin, nextTheme, stateRef.current.timeFormat));
  }, [commitPref, runCloudWrite]);

  const toggleTimeFormat = useCallback(() => {
    const nextFmt = stateRef.current.timeFormat === '12h' ? '24h' : '12h';
    commitPref((prev) => ({ ...prev, timeFormat: nextFmt }));
    void runCloudWrite((activePin) => pushPreferences(activePin, stateRef.current.theme, nextFmt));
  }, [commitPref, runCloudWrite]);

  const applyHabitCheckBatch = useCallback(
    (entries: Array<{ habitId: string; dateKey: DateKey; checked: boolean }>) => {
      const todayKey = getTodayDateKey();
      const allowed = entries.filter((e) => e.dateKey <= todayKey);
      if (allowed.length === 0) return;
      commit((prev) => {
        let changed = false;
        const nextChecks = { ...prev.habitChecks };

        for (const { habitId, dateKey, checked } of allowed) {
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
      void runCloudWrite((activePin) => pushHabitCheckBatch(activePin, allowed));
    },
    [commit, runCloudWrite]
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
      if (dateKey > getTodayDateKey()) return;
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
      void runCloudWrite((activePin) => pushMetricLog(activePin, metricId, dateKey, value));
    },
    [commit, runCloudWrite]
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
      void runCloudWrite((activePin) => pushHabitRow(activePin, newHabit));
      return newHabit;
    },
    [commit, runCloudWrite]
  );

  const updateHabit = useCallback(
    (id: string, patch: Partial<Omit<Habit, 'id'>>) => {
      const existing = stateRef.current.habits.find((h) => h.id === id);
      if (!existing) return;
      const updated = { ...existing, ...patch };
      commit((prev) => ({
        ...prev,
        habits: prev.habits.map((h) => (h.id === id ? updated : h)),
      }));
      void runCloudWrite((activePin) => pushHabitRow(activePin, updated));
    },
    [commit, runCloudWrite]
  );

  const archiveHabit = useCallback(
    (id: string, monthKey: MonthKey) => {
      const existing = stateRef.current.habits.find((h) => h.id === id);
      if (!existing) return;
      const updated = { ...existing, archivedAtMonth: monthKey };
      commit((prev) => ({
        ...prev,
        habits: prev.habits.map((h) => (h.id === id ? updated : h)),
      }));
      void runCloudWrite((activePin) => pushHabitRow(activePin, updated));
    },
    [commit, runCloudWrite]
  );

  const restoreHabit = useCallback(
    (id: string) => {
      const existing = stateRef.current.habits.find((h) => h.id === id);
      if (!existing) return;
      const updated = { ...existing, archivedAtMonth: undefined };
      commit((prev) => ({
        ...prev,
        habits: prev.habits.map((h) => (h.id === id ? updated : h)),
      }));
      void runCloudWrite((activePin) => pushHabitRow(activePin, updated));
    },
    [commit, runCloudWrite]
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
      void runCloudWrite((activePin) => deleteHabitRow(activePin, id));
    },
    [commit, runCloudWrite]
  );

  const reorderHabits = useCallback(
    (activeId: string, overId: string) => {
      if (activeId === overId) return;
      let movedList: Habit[] = [];
      commit((prev) => {
        const sorted = [...prev.habits].sort((a, b) => a.order - b.order);
        const oldIndex = sorted.findIndex((h) => h.id === activeId);
        const newIndex = sorted.findIndex((h) => h.id === overId);
        if (oldIndex < 0 || newIndex < 0) return prev;
        movedList = arrayMove(sorted, oldIndex, newIndex).map((h, i) => ({
          ...h,
          order: i,
        }));
        return { ...prev, habits: movedList };
      });
      if (movedList.length > 0) {
        void runCloudWrite((activePin) => pushHabitsBatch(activePin, movedList));
      }
    },
    [commit, runCloudWrite]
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
      void runCloudWrite((activePin) => pushMetricRow(activePin, newMetric));
      return newMetric;
    },
    [commit, runCloudWrite]
  );

  const updateMetric = useCallback(
    (id: string, patch: Partial<Omit<Metric, 'id'>>) => {
      const existing = stateRef.current.metrics.find((m) => m.id === id);
      if (!existing) return;
      const updated = { ...existing, ...patch };
      commit((prev) => ({
        ...prev,
        metrics: prev.metrics.map((m) => (m.id === id ? updated : m)),
      }));
      void runCloudWrite((activePin) => pushMetricRow(activePin, updated));
    },
    [commit, runCloudWrite]
  );

  const archiveMetric = useCallback(
    (id: string, monthKey: MonthKey) => {
      const existing = stateRef.current.metrics.find((m) => m.id === id);
      if (!existing) return;
      const updated = { ...existing, archivedAtMonth: monthKey };
      commit((prev) => ({
        ...prev,
        metrics: prev.metrics.map((m) => (m.id === id ? updated : m)),
      }));
      void runCloudWrite((activePin) => pushMetricRow(activePin, updated));
    },
    [commit, runCloudWrite]
  );

  const restoreMetric = useCallback(
    (id: string) => {
      const existing = stateRef.current.metrics.find((m) => m.id === id);
      if (!existing) return;
      const updated = { ...existing, archivedAtMonth: undefined };
      commit((prev) => ({
        ...prev,
        metrics: prev.metrics.map((m) => (m.id === id ? updated : m)),
      }));
      void runCloudWrite((activePin) => pushMetricRow(activePin, updated));
    },
    [commit, runCloudWrite]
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
      void runCloudWrite((activePin) => deleteMetricRow(activePin, id));
    },
    [commit, runCloudWrite]
  );

  const reorderMetrics = useCallback(
    (activeId: string, overId: string) => {
      if (activeId === overId) return;
      let movedList: Metric[] = [];
      commit((prev) => {
        const sorted = [...prev.metrics].sort((a, b) => a.order - b.order);
        const oldIndex = sorted.findIndex((m) => m.id === activeId);
        const newIndex = sorted.findIndex((m) => m.id === overId);
        if (oldIndex < 0 || newIndex < 0) return prev;
        movedList = arrayMove(sorted, oldIndex, newIndex).map((m, i) => ({
          ...m,
          order: i,
        }));
        return { ...prev, metrics: movedList };
      });
      if (movedList.length > 0) {
        void runCloudWrite((activePin) => pushMetricsBatch(activePin, movedList));
      }
    },
    [commit, runCloudWrite]
  );

  const loadSampleData = useCallback(
    (monthKey: MonthKey) => {
      const next = buildSampleData(stateRef.current, monthKey);
      commit(() => next);
      void runCloudWrite((activePin) => pushFullCloudState(activePin, next));
    },
    [commit, runCloudWrite]
  );

  const clearSampleData = useCallback(() => {
    commit((prev) => ({
      ...prev,
      habitChecks: {},
      metricLogs: {},
      hasSampleData: false,
    }));
    void runCloudWrite((activePin) => clearAllRemoteLogs(activePin));
  }, [commit, runCloudWrite]);

  const clearMonthData = useCallback(
    (monthKey: MonthKey) => {
      const dateKeys = getMonthDays(monthKey).map((d) => d.dateKey);
      const daySet = new Set(dateKeys);
      commit((prev) => {
        const nextChecks: Record<DateKey, Record<string, true>> = {};
        const nextLogs: Record<DateKey, Record<string, number>> = {};

        for (const [dk, entry] of Object.entries(prev.habitChecks)) {
          if (!daySet.has(dk as DateKey)) nextChecks[dk as DateKey] = entry;
        }
        for (const [dk, entry] of Object.entries(prev.metricLogs)) {
          if (!daySet.has(dk as DateKey)) nextLogs[dk as DateKey] = entry;
        }
        return { ...prev, habitChecks: nextChecks, metricLogs: nextLogs };
      });
      void runCloudWrite((activePin) => clearRemoteMonth(activePin, dateKeys));
    },
    [commit, runCloudWrite]
  );

  const importState = useCallback(
    (imported: TrackerStateV1) => {
      commit(() => imported);
      void runCloudWrite((activePin) => pushFullCloudState(activePin, imported));
    },
    [commit, runCloudWrite]
  );

  const resetToFresh = useCallback(() => {
    const fresh = createInitialState(toMonthKey(getTodayDateKey()));
    commit(() => fresh);
    void runCloudWrite((activePin) => pushFullCloudState(activePin, fresh));
  }, [commit, runCloudWrite]);

  const markExported = useCallback(() => {
    commitPref((prev) => ({ ...prev, lastExportedAt: new Date().toISOString() }));
  }, [commitPref]);

  return {
    state,
    canUndo: history.past.length > 0,
    canRedo: history.future.length > 0,
    isSupabaseConfigured,
    isUnlocked: !isSupabaseConfigured || Boolean(pin),
    syncStatus,
    lastSyncedAt,
    syncError,
    cloudBackup,
    unlockWithPin,
    lockDevice,
    changePin: handleChangePin,
    forcePullCloud,
    forcePushCloud,
    backupNow,
    restoreCloudBackup,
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
