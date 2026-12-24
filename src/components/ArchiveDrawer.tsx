import { useEffect } from 'react';
import { Download, FileSpreadsheet, RotateCcw, Save, Trash2, Upload, X } from 'lucide-react';
import type { Habit, Metric } from '../types/tracker';
import type { CloudBackupMeta } from '../lib/sync';

interface ArchiveDrawerProps {
  open: boolean;
  archivedHabits: Habit[];
  archivedMetrics: Metric[];
  lastExportedAt?: string;
  cloudBackup: CloudBackupMeta | null;
  cloudEnabled: boolean;
  onClose: () => void;
  onRestoreHabit: (id: string) => void;
  onDeleteHabit: (id: string) => void;
  onRestoreMetric: (id: string) => void;
  onDeleteMetric: (id: string) => void;
  onBackupNow: () => Promise<void>;
  onRestoreCloudBackup: () => Promise<void>;
  onExportCsv: () => void;
  onExportJson: () => void;
  onImportJson: () => void;
}

export function ArchiveDrawer({
  open,
  archivedHabits,
  archivedMetrics,
  lastExportedAt,
  cloudBackup,
  cloudEnabled,
  onClose,
  onRestoreHabit,
  onDeleteHabit,
  onRestoreMetric,
  onDeleteMetric,
  onBackupNow,
  onRestoreCloudBackup,
  onExportCsv,
  onExportJson,
  onImportJson,
}: ArchiveDrawerProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/30 backdrop-blur-[2px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <aside
        role="dialog"
        aria-modal="true"
        aria-label="Archive and backups"
        className="flex h-full w-full max-w-sm flex-col border-l border-[var(--border-hairline)] bg-[var(--bg-elevated)]"
        style={{ boxShadow: 'var(--shadow-popover)' }}
      >
        <div className="flex h-14 items-center justify-between border-b border-[var(--border-hairline)] px-5">
          <h2 className="text-[14.5px] font-semibold text-[var(--text-primary)]">
            Archive & Backups
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close drawer"
            className="flex h-7 w-7 items-center justify-center rounded-md text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex flex-1 flex-col gap-6 overflow-y-auto p-5">
          {/* Backup Controls */}
          <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)]/50 p-3.5">
            <div className="text-[12px] font-semibold text-[var(--text-primary)]">
              Backup & Export
            </div>
            <p className="mt-1 text-[11.5px] leading-relaxed text-[var(--text-muted)]">
              One-click cloud backup always replaces the previous snapshot so you never pile up old duplicates.
            </p>
            {(cloudBackup?.backedUpAt || lastExportedAt) && (
              <p className="mt-2 font-mono-num text-[10.5px] text-[var(--text-secondary)]">
                Last backup: {new Date(cloudBackup?.backedUpAt ?? lastExportedAt!).toLocaleString()}
              </p>
            )}
            <div className="mt-3 flex flex-col gap-1.5">
              {cloudEnabled && (
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => void onBackupNow()}
                    className="flex h-8 items-center justify-center gap-1.5 rounded-lg bg-[var(--accent)] text-[12px] font-semibold text-white hover:opacity-90"
                  >
                    <Save className="h-3.5 w-3.5" />
                    Back up now
                  </button>
                  <button
                    type="button"
                    disabled={!cloudBackup}
                    onClick={() => void onRestoreCloudBackup()}
                    className="flex h-8 items-center justify-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-sheet)] text-[12px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] disabled:opacity-45"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Restore
                  </button>
                </div>
              )}
              <button
                type="button"
                onClick={onExportJson}
                className="flex h-8 w-full items-center justify-center gap-2 rounded-lg bg-[var(--text-primary)] text-[12px] font-medium text-[var(--bg-canvas)] hover:opacity-90"
              >
                <Download className="h-3.5 w-3.5" />
                Save gridline-backup.json
              </button>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={onExportCsv}
                  className="flex h-8 items-center justify-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-sheet)] text-[12px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                >
                  <FileSpreadsheet className="h-3.5 w-3.5" />
                  Export CSV
                </button>
                <button
                  type="button"
                  onClick={onImportJson}
                  className="flex h-8 items-center justify-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-sheet)] text-[12px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                >
                  <Upload className="h-3.5 w-3.5" />
                  Restore JSON
                </button>
              </div>
            </div>
          </div>

          {/* Archived Habits */}
          <div>
            <h3 className="mb-2 text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--text-muted)]">
              Archived Habits ({archivedHabits.length})
            </h3>
            {archivedHabits.length === 0 ? (
              <p className="text-[12px] text-[var(--text-muted)]">
                No archived habits. Archiving keeps past months accurate while hiding a habit going forward.
              </p>
            ) : (
              <div className="flex flex-col gap-1.5">
                {archivedHabits.map((h) => (
                  <div
                    key={h.id}
                    className="flex items-center justify-between gap-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-sheet)] px-3 py-2"
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-[3px]"
                        style={{ backgroundColor: h.color }}
                      />
                      <span className="truncate text-[12.5px] font-medium text-[var(--text-primary)]">
                        {h.name}
                      </span>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        onClick={() => onRestoreHabit(h.id)}
                        title="Restore habit"
                        className="flex h-7 w-7 items-center justify-center rounded text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--accent)]"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteHabit(h.id)}
                        title="Delete permanently"
                        className="flex h-7 w-7 items-center justify-center rounded text-[var(--text-muted)] hover:bg-[var(--danger-soft)] hover:text-[var(--danger)]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Archived Metrics */}
          <div>
            <h3 className="mb-2 text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--text-muted)]">
              Archived Daily Trackers ({archivedMetrics.length})
            </h3>
            {archivedMetrics.length === 0 ? (
              <p className="text-[12px] text-[var(--text-muted)]">
                No archived daily trackers.
              </p>
            ) : (
              <div className="flex flex-col gap-1.5">
                {archivedMetrics.map((m) => (
                  <div
                    key={m.id}
                    className="flex items-center justify-between gap-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-sheet)] px-3 py-2"
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{ backgroundColor: m.color }}
                      />
                      <span className="truncate text-[12.5px] font-medium text-[var(--text-primary)]">
                        {m.name}
                      </span>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        onClick={() => onRestoreMetric(m.id)}
                        title="Restore metric"
                        className="flex h-7 w-7 items-center justify-center rounded text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--accent)]"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteMetric(m.id)}
                        title="Delete permanently"
                        className="flex h-7 w-7 items-center justify-center rounded text-[var(--text-muted)] hover:bg-[var(--danger-soft)] hover:text-[var(--danger)]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </aside>
    </div>
  );
}
