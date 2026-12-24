import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Cloud,
  CloudDownload,
  CloudUpload,
  KeyRound,
  Loader2,
  Lock,
  RotateCcw,
  Save,
  Smartphone,
  X,
} from 'lucide-react';
import type { CloudBackupMeta, SyncStatus } from '../lib/sync';

interface SyncModalProps {
  open: boolean;
  configured: boolean;
  status: SyncStatus;
  lastSyncedAt: string | null;
  syncError: string | null;
  cloudBackup: CloudBackupMeta | null;
  onClose: () => void;
  onForcePull: () => Promise<void>;
  onForcePush: () => Promise<void>;
  onBackupNow: () => Promise<CloudBackupMeta>;
  onRestoreBackup: () => Promise<CloudBackupMeta | null>;
  onChangePin: (oldPin: string, newPin: string) => Promise<{ ok: boolean; error?: string }>;
  onLockDevice: () => void;
}

export function SyncModal({
  open,
  configured,
  status,
  lastSyncedAt,
  syncError,
  cloudBackup,
  onClose,
  onForcePull,
  onForcePush,
  onBackupNow,
  onRestoreBackup,
  onChangePin,
  onLockDevice,
}: SyncModalProps) {
  const [busy, setBusy] = useState(false);
  const [showChangePin, setShowChangePin] = useState(false);
  const [oldPin, setOldPin] = useState('');
  const [newPin, setNewPin] = useState('');
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setNotice(null);
    setError(null);
    setShowChangePin(false);
    setOldPin('');
    setNewPin('');
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const handlePinChange = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    if (newPin.trim().length < 4 || newPin.trim().length > 12) {
      setError('New PIN must be 4–12 digits/characters.');
      return;
    }
    setBusy(true);
    try {
      const res = await onChangePin(oldPin.trim(), newPin.trim());
      if (!res.ok) {
        setError(res.error ?? 'Old PIN did not match.');
        return;
      }
      setNotice('PIN updated. Re-enter it on your phone next time it syncs.');
      setShowChangePin(false);
      setOldPin('');
      setNewPin('');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-[2px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Phone and PC sync"
        className="w-full max-w-md rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-elevated)] p-5"
        style={{ boxShadow: 'var(--shadow-popover)' }}
      >
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--accent-soft)] text-[var(--accent)]">
              <Smartphone className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-[15px] font-semibold tracking-[-0.01em] text-[var(--text-primary)]">
                Phone & PC Live Sync
              </h2>
              <p className="text-[11px] text-[var(--text-muted)]">
                Private PIN lock · Instant two-way sync
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close sync dialog"
            className="flex h-7 w-7 items-center justify-center rounded-md text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {!configured ? (
          <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-4 text-[12.5px] leading-relaxed text-[var(--text-secondary)]">
            <div className="mb-1 flex items-center gap-2 font-semibold text-[var(--text-primary)]">
              <Cloud className="h-4 w-4 text-[var(--text-muted)]" />
              Running in local-only mode
            </div>
            <p>
              Add <code className="font-mono-num rounded bg-[var(--bg-sheet)] px-1 py-0.5 text-[11px]">VITE_SUPABASE_URL</code> and <code className="font-mono-num rounded bg-[var(--bg-sheet)] px-1 py-0.5 text-[11px]">VITE_SUPABASE_PUBLISHABLE_KEY</code> to enable live Phone ↔ PC sync.
            </p>
          </div>
        ) : (
          <div className="flex flex-col gap-3.5">
            <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/8 p-3.5">
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-2 text-[13px] font-semibold text-[var(--text-primary)]">
                  <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                  Synced via Supabase
                </span>
                <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10.5px] font-semibold capitalize text-emerald-700 dark:text-emerald-300">
                  {status}
                </span>
              </div>
              {lastSyncedAt && (
                <p className="mt-1 text-[11px] text-[var(--text-muted)]">
                  Last synced {new Date(lastSyncedAt).toLocaleTimeString()}
                </p>
              )}
            </div>

            <p className="text-[12px] leading-relaxed text-[var(--text-muted)]">
              Open Gridline on your phone and enter the same PIN. Every tick, number, and edit syncs immediately between both devices.
            </p>

            {(error || syncError) && (
              <p className="rounded-lg bg-[var(--danger-soft)] px-3 py-2 text-[12px] text-[var(--danger)]">
                {error ?? syncError}
              </p>
            )}
            {notice && (
              <p className="rounded-lg bg-[var(--accent-soft)] px-3 py-2 text-[12px] text-[var(--accent)]">
                {notice}
              </p>
            )}

            {/* Single replaceable cloud backup */}
            <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)]/55 p-3.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[12.5px] font-semibold text-[var(--text-primary)]">
                  Cloud Backup
                </span>
                <span className="text-[10.5px] text-[var(--text-muted)]">
                  Replaces previous
                </span>
              </div>
              <p className="mt-1 font-mono-num text-[11px] text-[var(--text-secondary)]">
                {cloudBackup
                  ? `Saved ${new Date(cloudBackup.backedUpAt).toLocaleString()} · ${cloudBackup.habitCount} habits · ${cloudBackup.checkDayCount}d`
                  : 'No cloud backup saved yet'}
              </p>
              <div className="mt-2.5 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={async () => {
                    setBusy(true);
                    setError(null);
                    try {
                      await onBackupNow();
                      setNotice('Backup saved (replaced previous one).');
                    } catch (err) {
                      setError(err instanceof Error ? err.message : 'Backup failed.');
                    } finally {
                      setBusy(false);
                    }
                  }}
                  className="flex h-9 items-center justify-center gap-1.5 rounded-lg bg-[var(--accent)] text-[12px] font-semibold text-white hover:opacity-90 disabled:opacity-50"
                >
                  {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                  Back up now
                </button>
                <button
                  type="button"
                  disabled={busy || !cloudBackup}
                  onClick={async () => {
                    if (!window.confirm('Restore your saved backup? This replaces current live data on both Phone & PC (you can Undo right after).')) {
                      return;
                    }
                    setBusy(true);
                    setError(null);
                    try {
                      const restored = await onRestoreBackup();
                      setNotice(restored ? 'Restored saved backup on all devices.' : 'No backup found.');
                    } catch (err) {
                      setError(err instanceof Error ? err.message : 'Restore failed.');
                    } finally {
                      setBusy(false);
                    }
                  }}
                  className="flex h-9 items-center justify-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-sheet)] text-[12px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] disabled:opacity-45"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Restore backup
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  setError(null);
                  try {
                    await onForcePull();
                    setNotice('Pulled latest changes.');
                  } catch (err) {
                    setError(err instanceof Error ? err.message : 'Pull failed.');
                  } finally {
                    setBusy(false);
                  }
                }}
                className="flex h-9 items-center justify-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-sheet)] text-[12px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] disabled:opacity-50"
              >
                <CloudDownload className="h-3.5 w-3.5" />
                Pull latest
              </button>

              <button
                type="button"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  setError(null);
                  try {
                    await onForcePush();
                    setNotice('Uploaded local snapshot.');
                  } catch (err) {
                    setError(err instanceof Error ? err.message : 'Push failed.');
                  } finally {
                    setBusy(false);
                  }
                }}
                className="flex h-9 items-center justify-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-sheet)] text-[12px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] disabled:opacity-50"
              >
                <CloudUpload className="h-3.5 w-3.5" />
                Push backup
              </button>
            </div>

            {showChangePin ? (
              <form
                onSubmit={handlePinChange}
                className="flex flex-col gap-2.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)]/55 p-3"
              >
                <input
                  type="password"
                  inputMode="numeric"
                  required
                  value={oldPin}
                  onChange={(e) => setOldPin(e.target.value)}
                  placeholder="Current PIN"
                  className="font-mono-num h-9 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-sheet)] px-3 text-[13px] outline-none focus:border-[var(--accent)]"
                />
                <input
                  type="password"
                  inputMode="numeric"
                  required
                  value={newPin}
                  onChange={(e) => setNewPin(e.target.value)}
                  placeholder="New PIN (4–6 digits)"
                  className="font-mono-num h-9 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-sheet)] px-3 text-[13px] outline-none focus:border-[var(--accent)]"
                />
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowChangePin(false)}
                    className="h-8 rounded-lg px-2.5 text-[12px] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={busy}
                    className="flex h-8 items-center gap-1.5 rounded-lg bg-[var(--accent)] px-3 text-[12px] font-semibold text-white"
                  >
                    {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                    Save PIN
                  </button>
                </div>
              </form>
            ) : (
              <div className="grid grid-cols-2 gap-2 border-t border-[var(--border-hairline)] pt-3">
                <button
                  type="button"
                  onClick={() => setShowChangePin(true)}
                  className="flex h-9 items-center justify-center gap-1.5 rounded-lg border border-[var(--border-hairline)] text-[12px] font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                >
                  <KeyRound className="h-3.5 w-3.5" />
                  Change PIN
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onLockDevice();
                    onClose();
                  }}
                  className="flex h-9 items-center justify-center gap-1.5 rounded-lg border border-[var(--border-hairline)] text-[12px] font-medium text-[var(--danger)] hover:bg-[var(--danger-soft)]"
                >
                  <Lock className="h-3.5 w-3.5" />
                  Lock device
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
