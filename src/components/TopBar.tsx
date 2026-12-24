import { useEffect, useRef, useState } from 'react';
import {
  Archive,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  FileSpreadsheet,
  Keyboard,
  Moon,
  MoreHorizontal,
  Plus,
  Redo2,
  Sparkles,
  Sun,
  Trash2,
  Undo2,
  Upload,
} from 'lucide-react';
import type { MonthKey, ViewMode } from '../types/tracker';
import type { SyncStatus } from '../lib/sync';
import { SyncBadge } from './SyncBadge';
import {
  getMonthLabel,
  getShortMonthName,
  makeMonthKey,
  parseMonthKey,
  shiftMonth,
} from '../lib/dates';

interface TopBarProps {
  monthKey: MonthKey;
  todayMonthKey: MonthKey;
  minMonthKey: MonthKey;
  maxMonthKey: MonthKey;
  viewMode: ViewMode;
  theme: 'light' | 'dark';
  timeFormat: '12h' | '24h';
  hasSampleData: boolean;
  canUndo: boolean;
  canRedo: boolean;
  archivedCount: number;
  syncStatus: SyncStatus;
  onOpenSync: () => void;
  onChangeMonth: (next: MonthKey) => void;
  onJumpToday: () => void;
  onChangeViewMode: (mode: ViewMode) => void;
  onOpenAddHabit: () => void;
  onOpenAddMetric: () => void;
  onToggleTheme: () => void;
  onToggleTimeFormat: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onExportCsv: () => void;
  onExportJson: () => void;
  onImportJson: () => void;
  onOpenArchive: () => void;
  onOpenShortcuts: () => void;
  onLoadSample: () => void;
  onClearSample: () => void;
  onClearMonth: () => void;
}

export function TopBar({
  monthKey,
  todayMonthKey,
  minMonthKey,
  maxMonthKey,
  viewMode,
  theme,
  timeFormat,
  hasSampleData,
  canUndo,
  canRedo,
  archivedCount,
  syncStatus,
  onOpenSync,
  onChangeMonth,
  onJumpToday,
  onChangeViewMode,
  onOpenAddHabit,
  onOpenAddMetric,
  onToggleTheme,
  onToggleTimeFormat,
  onUndo,
  onRedo,
  onExportCsv,
  onExportJson,
  onImportJson,
  onOpenArchive,
  onOpenShortcuts,
  onLoadSample,
  onClearSample,
  onClearMonth,
}: TopBarProps) {
  const [pickerOpen, setPickerOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const { year: activeYear, month: activeMonth } = parseMonthKey(monthKey);
  const [pickerYear, setPickerYear] = useState(activeYear);
  const pickerRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setPickerYear(activeYear);
  }, [activeYear]);

  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (pickerRef.current && !pickerRef.current.contains(e.target as Node)) {
        setPickerOpen(false);
      }
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setPickerOpen(false);
        setMenuOpen(false);
      }
    };
    window.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, []);

  const isCurrentMonth = monthKey === todayMonthKey;
  const canGoPrev = monthKey > minMonthKey;
  const canGoNext = monthKey < maxMonthKey;
  const { year: minYear } = parseMonthKey(minMonthKey);
  const { year: maxYear } = parseMonthKey(maxMonthKey);

  return (
    <header className="sticky top-0 z-30 h-14 border-b border-[var(--border-hairline)] bg-[var(--bg-canvas)]/92 backdrop-blur-md">
      <div className="mx-auto flex h-full max-w-[1680px] items-center justify-between gap-4 px-5">
        {/* Left: Brand mark + Month Switcher */}
        <div className="flex items-center gap-5">
          <div className="flex items-center gap-2.5 select-none">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-[var(--accent)] text-white shadow-sm">
              <Check className="h-4 w-4 stroke-[2.8]" />
            </div>
            <span className="text-[15px] font-semibold tracking-[-0.02em] text-[var(--text-primary)]">
              Gridline
            </span>
          </div>

          <div className="h-4 w-px bg-[var(--border-hairline)]" />

          <div className="relative flex items-center gap-1" ref={pickerRef}>
            <button
              type="button"
              disabled={!canGoPrev}
              onClick={() => onChangeMonth(shiftMonth(monthKey, -1))}
              title={canGoPrev ? 'Previous month ([)' : 'Start of your tracking history'}
              aria-label="Previous month"
              className="flex h-7 w-7 items-center justify-center rounded-md text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] disabled:pointer-events-none disabled:opacity-30"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={() => setPickerOpen((o) => !o)}
              className="flex h-8 min-w-[152px] items-center justify-center rounded-md px-3 text-[14px] font-semibold tracking-[-0.01em] text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-hover)]"
            >
              {getMonthLabel(monthKey)}
            </button>

            <button
              type="button"
              disabled={!canGoNext}
              onClick={() => onChangeMonth(shiftMonth(monthKey, 1))}
              title={canGoNext ? 'Next month (])' : 'Future months are locked'}
              aria-label="Next month"
              className="flex h-7 w-7 items-center justify-center rounded-md text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] disabled:pointer-events-none disabled:opacity-30"
            >
              <ChevronRight className="h-4 w-4" />
            </button>

            {!isCurrentMonth && (
              <button
                type="button"
                onClick={onJumpToday}
                title="Jump to current month (T)"
                className="ml-1.5 h-6 rounded-full border border-[var(--border-strong)] bg-[var(--bg-sheet)] px-2.5 text-[11px] font-medium text-[var(--text-secondary)] transition-colors hover:border-[var(--accent)] hover:text-[var(--accent)]"
              >
                Today
              </button>
            )}

            {pickerOpen && (
              <div
                className="absolute left-0 top-10 z-50 w-64 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-elevated)] p-3"
                style={{ boxShadow: 'var(--shadow-popover)' }}
              >
                <div className="mb-2.5 flex items-center justify-between px-1">
                  <button
                    type="button"
                    disabled={pickerYear <= minYear}
                    onClick={() => setPickerYear((y) => y - 1)}
                    className="flex h-7 w-7 items-center justify-center rounded-md text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] disabled:pointer-events-none disabled:opacity-30"
                    aria-label="Previous year"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                  <span className="font-mono-num text-[13px] font-semibold text-[var(--text-primary)]">
                    {pickerYear}
                  </span>
                  <button
                    type="button"
                    disabled={pickerYear >= maxYear}
                    onClick={() => setPickerYear((y) => y + 1)}
                    className="flex h-7 w-7 items-center justify-center rounded-md text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] disabled:pointer-events-none disabled:opacity-30"
                    aria-label="Next year"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>
                <div className="grid grid-cols-3 gap-1">
                  {Array.from({ length: 12 }, (_, idx) => {
                    const m = idx + 1;
                    const mk = makeMonthKey(pickerYear, m);
                    const isSelected = pickerYear === activeYear && m === activeMonth;
                    const isTodayM = mk === todayMonthKey;
                    const outOfRange = mk < minMonthKey || mk > maxMonthKey;
                    return (
                      <button
                        key={mk}
                        type="button"
                        disabled={outOfRange}
                        onClick={() => {
                          onChangeMonth(mk);
                          setPickerOpen(false);
                        }}
                        className={`h-8 rounded-md text-[12px] font-medium transition-colors ${
                          outOfRange
                            ? 'cursor-not-allowed text-[var(--text-muted)] opacity-30'
                            : isSelected
                              ? 'bg-[var(--accent)] text-white'
                              : isTodayM
                                ? 'bg-[var(--accent-soft)] text-[var(--accent)] hover:opacity-90'
                                : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        {getShortMonthName(m)}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Right: View toggle + Quick add + Utilities */}
        <div className="flex items-center gap-2">
          <SyncBadge status={syncStatus} onClick={onOpenSync} />

          {/* Month / Week segmented toggle */}
          <div className="flex items-center rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-0.5">
            {(['month', 'week'] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => onChangeViewMode(mode)}
                className={`h-7 rounded-md px-2.5 text-[12px] font-medium capitalize transition-all ${
                  viewMode === mode
                    ? 'bg-[var(--bg-sheet)] text-[var(--text-primary)] shadow-xs'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                {mode}
              </button>
            ))}
          </div>

          <div className="mx-1 h-4 w-px bg-[var(--border-hairline)]" />

          <button
            type="button"
            onClick={onOpenAddHabit}
            className="flex h-8 items-center gap-1.5 rounded-lg bg-[var(--text-primary)] px-3 text-[12px] font-medium text-[var(--bg-canvas)] transition-opacity hover:opacity-90"
          >
            <Plus className="h-3.5 w-3.5 stroke-[2.2]" />
            Habit
          </button>

          <button
            type="button"
            onClick={onOpenAddMetric}
            className="flex h-8 items-center gap-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-sheet)] px-2.5 text-[12px] font-medium text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
          >
            <Plus className="h-3.5 w-3.5" />
            Metric
          </button>

          <div className="mx-1 h-4 w-px bg-[var(--border-hairline)]" />

          <div className="flex items-center gap-0.5">
            <button
              type="button"
              onClick={onUndo}
              disabled={!canUndo}
              title="Undo (Ctrl+Z)"
              aria-label="Undo"
              className="flex h-8 w-8 items-center justify-center rounded-md text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] disabled:pointer-events-none disabled:opacity-30"
            >
              <Undo2 className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={onRedo}
              disabled={!canRedo}
              title="Redo (Ctrl+Shift+Z)"
              aria-label="Redo"
              className="flex h-8 w-8 items-center justify-center rounded-md text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] disabled:pointer-events-none disabled:opacity-30"
            >
              <Redo2 className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={onToggleTheme}
              title={theme === 'light' ? 'Switch to Midnight Desk (dark)' : 'Switch to Morning Paper (light)'}
              aria-label="Toggle theme"
              className="flex h-8 w-8 items-center justify-center rounded-md text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
            >
              {theme === 'light' ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
            </button>

            <div className="relative" ref={menuRef}>
              <button
                type="button"
                onClick={() => setMenuOpen((o) => !o)}
                title="More actions"
                aria-label="More actions"
                className="flex h-8 w-8 items-center justify-center rounded-md text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
              >
                <MoreHorizontal className="h-4 w-4" />
              </button>

              {menuOpen && (
                <div
                  className="absolute right-0 top-10 z-50 w-56 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-elevated)] py-1.5 text-[12.5px]"
                  style={{ boxShadow: 'var(--shadow-popover)' }}
                >
                  <button
                    type="button"
                    onClick={() => {
                      onToggleTimeFormat();
                      setMenuOpen(false);
                    }}
                    className="flex w-full items-center justify-between px-3 py-2 text-left text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                  >
                    <span className="flex items-center gap-2.5">
                      <Clock className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                      Clock format
                    </span>
                    <span className="font-mono-num rounded bg-[var(--bg-subtle)] px-1.5 py-0.5 text-[10.5px] font-medium text-[var(--text-secondary)]">
                      {timeFormat}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      onOpenArchive();
                      setMenuOpen(false);
                    }}
                    className="flex w-full items-center justify-between px-3 py-2 text-left text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                  >
                    <span className="flex items-center gap-2.5">
                      <Archive className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                      Archive & Backups
                    </span>
                    {archivedCount > 0 && (
                      <span className="font-mono-num rounded-full bg-[var(--bg-subtle)] px-1.5 py-0.5 text-[10.5px] text-[var(--text-secondary)]">
                        {archivedCount}
                      </span>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      onOpenShortcuts();
                      setMenuOpen(false);
                    }}
                    className="flex w-full items-center justify-between px-3 py-2 text-left text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                  >
                    <span className="flex items-center gap-2.5">
                      <Keyboard className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                      Keyboard shortcuts
                    </span>
                    <kbd className="font-mono-num rounded border border-[var(--border-hairline)] px-1 text-[10px] text-[var(--text-muted)]">
                      ?
                    </kbd>
                  </button>

                  <div className="my-1 h-px bg-[var(--border-hairline)]" />

                  <button
                    type="button"
                    onClick={() => {
                      onExportCsv();
                      setMenuOpen(false);
                    }}
                    className="flex w-full items-center gap-2.5 px-3 py-2 text-left text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                  >
                    <FileSpreadsheet className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                    Export month CSV
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      onExportJson();
                      setMenuOpen(false);
                    }}
                    className="flex w-full items-center gap-2.5 px-3 py-2 text-left text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                  >
                    <Download className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                    Download JSON backup
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      onImportJson();
                      setMenuOpen(false);
                    }}
                    className="flex w-full items-center gap-2.5 px-3 py-2 text-left text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                  >
                    <Upload className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                    Restore from JSON
                  </button>

                  <div className="my-1 h-px bg-[var(--border-hairline)]" />

                  {hasSampleData ? (
                    <button
                      type="button"
                      onClick={() => {
                        onClearSample();
                        setMenuOpen(false);
                      }}
                      className="flex w-full items-center gap-2.5 px-3 py-2 text-left text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                    >
                      <Sparkles className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                      Clear sample data
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        onLoadSample();
                        setMenuOpen(false);
                      }}
                      className="flex w-full items-center gap-2.5 px-3 py-2 text-left text-[var(--accent)] hover:bg-[var(--accent-soft)]"
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                      Load sample month
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      onClearMonth();
                      setMenuOpen(false);
                    }}
                    className="flex w-full items-center gap-2.5 px-3 py-2 text-left text-[var(--danger)] hover:bg-[var(--danger-soft)]"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Clear {getShortMonthName(activeMonth)} logs
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </header>
  );
}
