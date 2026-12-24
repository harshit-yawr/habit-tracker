import { useCallback, useEffect, useRef, useState } from 'react';
import { arrayMove } from '@dnd-kit/sortable';
import type { User } from '@supabase/supabase-js';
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
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import {
  clearAllRemoteLogs,
  clearRemoteMonth,
  deleteHabitRow,
  deleteMetricRow,
  fetchCloudState,
  fromRemoteHabit,
  fromRemoteMetric,
  pushFullCloudState,
  pushHabitCheckBatch,
  pushHabitRow,
  pushHabitsBatch,
  pushMetricLog,
  pushMetricRow,
  pushMetricsBatch,
  pushPreferences,
  type RemoteCheckRow,
  type RemoteHabitRow,
  type RemoteMetricLogRow,
  type RemoteMetricRow,
  type RemotePreferencesRow,
  type SyncStatus,
} from '../lib/sync';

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

  // Cloud sync state
  const [user, setUser] = useState<User | null>(null);
  const userRef = useRef<User | null>(null);
  userRef.current = user;
  const [syncStatus, setSyncStatus] = useState<SyncStatus>(
    isSupabaseConfigured ? 'local' : 'local'
  );
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);
  const inflightWritesRef = useRef(0);

  // Persist synchronously after state changes (local-first, zero race on reload).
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
      if (userRef.current) setSyncStatus('offline');
    };
    const onOnline = () => {
      if (userRef.current) setSyncStatus('synced');
    };
    window.addEventListener('offline', onOffline);
    window.addEventListener('online', onOnline);
    return () => {
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('online', onOnline);
    };
  }, []);

  /** Run a fire-and-forget cloud mutation with clean status indicators. */
  const runCloudWrite = useCallback(async (task: (userId: string) => Promise<void>) => {
    const uid = userRef.current?.id;
    if (!uid || !supabase) return;
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setSyncStatus('offline');
      return;
    }
    inflightWritesRef.current += 1;
    setSyncStatus('syncing');
    setSyncError(null);
    try {
      await task(uid);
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
  }, []);

  const pullCloud = useCallback(async (userId: string, pushIfEmpty: boolean) => {
    if (!supabase) return;
    setSyncStatus('connecting');
    setSyncError(null);
    const cloud = await fetchCloudState(userId);
    if (!cloud.hasCloudData) {
      if (pushIfEmpty) {
        await pushFullCloudState(userId, stateRef.current);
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

  // Auth session bootstrap + listener
  useEffect(() => {
    if (!supabase) return;
    let active = true;
    supabase.auth.getSession().then(({ data }) => {
      if (!active) return;
      setUser(data.session?.user ?? null);
    });
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!active) return;
      setUser(session?.user ?? null);
      if (!session?.user) {
        setSyncStatus('local');
        setSyncError(null);
      }
    });
    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  // Pull initial cloud state + subscribe to live Realtime updates when signed in
  useEffect(() => {
    if (!supabase || !user) return;
    const client = supabase;
    const userId = user.id;

    pullCloud(userId, true).catch((err) => {
      setSyncError(err instanceof Error ? err.message : 'Could not load cloud data.');
      setSyncStatus('error');
    });

    const channel = client
      .channel(`gridline-sync-${userId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'gridline_preferences', filter: `user_id=eq.${userId}` },
        (payload) => {
          if (payload.eventType === 'INSERT' || payload.eventType === 'UPDATE') {
            const row = payload.new as RemotePreferencesRow;
            setState((prev) =>
              prev.theme === row.theme && prev.timeFormat === row.time_format
                ? prev
                : { ...prev, theme: row.theme, timeFormat: row.time_format }
            );
            setLastSyncedAt(new Date().toISOString());
          }
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'gridline_habits', filter: `user_id=eq.${userId}` },
        (payload) => {
          if (payload.eventType === 'DELETE') {
            const oldRow = payload.old as { id?: string };
            if (!oldRow.id) return;
            setState((prev) => ({
              ...prev,
              habits: prev.habits.filter((h) => h.id !== oldRow.id),
            }));
          } else {
            const nextHabit = fromRemoteHabit(payload.new as RemoteHabitRow);
            setState((prev) => {
              const exists = prev.habits.some((h) => h.id === nextHabit.id);
              const habits = exists
                ? prev.habits.map((h) => (h.id === nextHabit.id ? nextHabit : h))
                : [...prev.habits, nextHabit];
              return { ...prev, habits: habits.sort((a, b) => a.order - b.order) };
            });
          }
          setLastSyncedAt(new Date().toISOString());
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'gridline_metrics', filter: `user_id=eq.${userId}` },
        (payload) => {
          if (payload.eventType === 'DELETE') {
            const oldRow = payload.old as { id?: string };
            if (!oldRow.id) return;
            setState((prev) => ({
              ...prev,
              metrics: prev.metrics.filter((m) => m.id !== oldRow.id),
            }));
          } else {
            const nextMetric = fromRemoteMetric(payload.new as RemoteMetricRow);
            setState((prev) => {
              const exists = prev.metrics.some((m) => m.id === nextMetric.id);
              const metrics = exists
                ? prev.metrics.map((m) => (m.id === nextMetric.id ? nextMetric : m))
                : [...prev.metrics, nextMetric];
              return { ...prev, metrics: metrics.sort((a, b) => a.order - b.order) };
            });
          }
          setLastSyncedAt(new Date().toISOString());
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'gridline_habit_checks', filter: `user_id=eq.${userId}` },
        (payload) => {
          if (payload.eventType === 'DELETE') {
            const oldRow = payload.old as Partial<RemoteCheckRow>;
            if (!oldRow.date_key || !oldRow.habit_id) return;
            const dk = oldRow.date_key as DateKey;
            const hid = oldRow.habit_id;
            setState((prev) => {
              const day = prev.habitChecks[dk];
              if (!day?.[hid]) return prev;
              const copy = { ...day };
              delete copy[hid];
              const nextChecks = { ...prev.habitChecks };
              if (Object.keys(copy).length === 0) delete nextChecks[dk];
              else nextChecks[dk] = copy;
              return { ...prev, habitChecks: nextChecks };
            });
          } else {
            const row = payload.new as RemoteCheckRow;
            const dk = row.date_key as DateKey;
            setState((prev) => {
              if (!row.checked) {
                const day = prev.habitChecks[dk];
                if (!day?.[row.habit_id]) return prev;
                const copy = { ...day };
                delete copy[row.habit_id];
                const nextChecks = { ...prev.habitChecks };
                if (Object.keys(copy).length === 0) delete nextChecks[dk];
                else nextChecks[dk] = copy;
                return { ...prev, habitChecks: nextChecks };
              }
              if (prev.habitChecks[dk]?.[row.habit_id]) return prev;
              return {
                ...prev,
                habitChecks: {
                  ...prev.habitChecks,
                  [dk]: { ...(prev.habitChecks[dk] ?? {}), [row.habit_id]: true },
                },
              };
            });
          }
          setLastSyncedAt(new Date().toISOString());
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'gridline_metric_logs', filter: `user_id=eq.${userId}` },
        (payload) => {
          if (payload.eventType === 'DELETE') {
            const oldRow = payload.old as Partial<RemoteMetricLogRow>;
            if (!oldRow.date_key || !oldRow.metric_id) return;
            const dk = oldRow.date_key as DateKey;
            const mid = oldRow.metric_id;
            setState((prev) => {
              const day = prev.metricLogs[dk];
              if (day?.[mid] === undefined) return prev;
              const copy = { ...day };
              delete copy[mid];
              const nextLogs = { ...prev.metricLogs };
              if (Object.keys(copy).length === 0) delete nextLogs[dk];
              else nextLogs[dk] = copy;
              return { ...prev, metricLogs: nextLogs };
            });
          } else {
            const row = payload.new as RemoteMetricLogRow;
            const dk = row.date_key as DateKey;
            const val = Number(row.value);
            setState((prev) => {
              if (prev.metricLogs[dk]?.[row.metric_id] === val) return prev;
              return {
                ...prev,
                metricLogs: {
                  ...prev.metricLogs,
                  [dk]: { ...(prev.metricLogs[dk] ?? {}), [row.metric_id]: val },
                },
              };
            });
          }
          setLastSyncedAt(new Date().toISOString());
        }
      )
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          setSyncStatus((cur) => (cur === 'syncing' ? cur : 'synced'));
        }
      });

    return () => {
      client.removeChannel(channel);
    };
  }, [user, pullCloud]);

  // Auth actions
  const signIn = useCallback(async (email: string, password: string) => {
    if (!supabase) return { error: 'Supabase is not configured.' };
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    return { error: error ? error.message : null };
  }, []);

  const signUp = useCallback(async (email: string, password: string) => {
    if (!supabase) return { error: 'Supabase is not configured.' };
    const { data, error } = await supabase.auth.signUp({ email, password });
    if (error) return { error: error.message };
    if (!data.session) {
      return { error: null, message: 'Check your email to confirm your account, then sign in.' };
    }
    return { error: null, message: 'Account created and linked!' };
  }, []);

  const signOut = useCallback(async () => {
    if (!supabase) return;
    await supabase.auth.signOut();
    setUser(null);
    setSyncStatus('local');
  }, []);

  const forcePullCloud = useCallback(async () => {
    const uid = userRef.current?.id;
    if (!uid) return;
    await pullCloud(uid, false);
  }, [pullCloud]);

  const forcePushCloud = useCallback(async () => {
    const uid = userRef.current?.id;
    if (!uid) return;
    await runCloudWrite((id) => pushFullCloudState(id, stateRef.current));
  }, [runCloudWrite]);

  /** Commit a data mutation while recording an undo snapshot. */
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

  const undo = useCallback(() => {
    setHistory((h) => {
      const result = undoHistory(h, stateRef.current);
      if (!result) return h;
      setState(result.value);
      void runCloudWrite((uid) => pushFullCloudState(uid, result.value));
      return result.stack;
    });
  }, [runCloudWrite]);

  const redo = useCallback(() => {
    setHistory((h) => {
      const result = redoHistory(h, stateRef.current);
      if (!result) return h;
      setState(result.value);
      void runCloudWrite((uid) => pushFullCloudState(uid, result.value));
      return result.stack;
    });
  }, [runCloudWrite]);

  const toggleTheme = useCallback(() => {
    const nextTheme = stateRef.current.theme === 'light' ? 'dark' : 'light';
    commitPref((prev) => ({ ...prev, theme: nextTheme }));
    void runCloudWrite((uid) => pushPreferences(uid, nextTheme, stateRef.current.timeFormat));
  }, [commitPref, runCloudWrite]);

  const toggleTimeFormat = useCallback(() => {
    const nextFmt = stateRef.current.timeFormat === '12h' ? '24h' : '12h';
    commitPref((prev) => ({ ...prev, timeFormat: nextFmt }));
    void runCloudWrite((uid) => pushPreferences(uid, stateRef.current.theme, nextFmt));
  }, [commitPref, runCloudWrite]);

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
      void runCloudWrite((uid) => pushHabitCheckBatch(uid, entries));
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
      void runCloudWrite((uid) => pushMetricLog(uid, metricId, dateKey, value));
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
      void runCloudWrite((uid) => pushHabitRow(uid, newHabit));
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
      void runCloudWrite((uid) => pushHabitRow(uid, updated));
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
      void runCloudWrite((uid) => pushHabitRow(uid, updated));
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
      void runCloudWrite((uid) => pushHabitRow(uid, updated));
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
      void runCloudWrite((uid) => deleteHabitRow(uid, id));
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
        void runCloudWrite((uid) => pushHabitsBatch(uid, movedList));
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
      void runCloudWrite((uid) => pushMetricRow(uid, newMetric));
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
      void runCloudWrite((uid) => pushMetricRow(uid, updated));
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
      void runCloudWrite((uid) => pushMetricRow(uid, updated));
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
      void runCloudWrite((uid) => pushMetricRow(uid, updated));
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
      void runCloudWrite((uid) => deleteMetricRow(uid, id));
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
        void runCloudWrite((uid) => pushMetricsBatch(uid, movedList));
      }
    },
    [commit, runCloudWrite]
  );

  const loadSampleData = useCallback(
    (monthKey: MonthKey) => {
      const next = buildSampleData(stateRef.current, monthKey);
      commit(() => next);
      void runCloudWrite((uid) => pushFullCloudState(uid, next));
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
    void runCloudWrite((uid) => clearAllRemoteLogs(uid));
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
      void runCloudWrite((uid) => clearRemoteMonth(uid, dateKeys));
    },
    [commit, runCloudWrite]
  );

  const importState = useCallback(
    (imported: TrackerStateV1) => {
      commit(() => imported);
      void runCloudWrite((uid) => pushFullCloudState(uid, imported));
    },
    [commit, runCloudWrite]
  );

  const resetToFresh = useCallback(() => {
    const fresh = createInitialState(toMonthKey(getTodayDateKey()));
    commit(() => fresh);
    void runCloudWrite((uid) => pushFullCloudState(uid, fresh));
  }, [commit, runCloudWrite]);

  const markExported = useCallback(() => {
    commitPref((prev) => ({ ...prev, lastExportedAt: new Date().toISOString() }));
  }, [commitPref]);

  return {
    state,
    canUndo: history.past.length > 0,
    canRedo: history.future.length > 0,
    isSupabaseConfigured,
    userEmail: user?.email ?? null,
    syncStatus,
    lastSyncedAt,
    syncError,
    signIn,
    signUp,
    signOut,
    forcePullCloud,
    forcePushCloud,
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
