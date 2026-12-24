import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Cloud,
  CloudDownload,
  CloudUpload,
  Loader2,
  LogOut,
  Smartphone,
  X,
} from 'lucide-react';
import type { SyncStatus } from '../lib/sync';

interface SyncModalProps {
  open: boolean;
  configured: boolean;
  status: SyncStatus;
  userEmail: string | null;
  lastSyncedAt: string | null;
  syncError: string | null;
  onClose: () => void;
  onSignIn: (email: string, password: string) => Promise<{ error: string | null }>;
  onSignUp: (email: string, password: string) => Promise<{ error: string | null; message?: string }>;
  onSignOut: () => Promise<void>;
  onForcePull: () => Promise<void>;
  onForcePush: () => Promise<void>;
}

export function SyncModal({
  open,
  configured,
  status,
  userEmail,
  lastSyncedAt,
  syncError,
  onClose,
  onSignIn,
  onSignUp,
  onSignOut,
  onForcePull,
  onForcePush,
}: SyncModalProps) {
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setNotice(null);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    if (!email.trim() || password.length < 6) {
      setError('Enter a valid email and a password of at least 6 characters.');
      return;
    }
    setBusy(true);
    try {
      if (mode === 'signin') {
        const res = await onSignIn(email.trim(), password);
        if (res.error) setError(res.error);
        else setNotice('Connected. Syncing your habits live across devices.');
      } else {
        const res = await onSignUp(email.trim(), password);
        if (res.error) setError(res.error);
        else if (res.message) setNotice(res.message);
      }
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
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--accent-soft)] text-[var(--accent)]">
              <Smartphone className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-[15px] font-semibold tracking-[-0.01em] text-[var(--text-primary)]">
                Phone & PC Live Sync
              </h2>
              <p className="text-[11px] text-[var(--text-muted)]">
                Tick on phone, see it instantly on your PC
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
              Cloud sync is not connected yet
            </div>
            <p>
              Currently saving only inside this browser. Add your Supabase URL and publishable key in <code className="font-mono-num rounded bg-[var(--bg-sheet)] px-1 py-0.5 text-[11px]">.env.local</code> and run <code className="font-mono-num rounded bg-[var(--bg-sheet)] px-1 py-0.5 text-[11px]">supabase/schema.sql</code> to turn on live Phone ↔ PC sync.
            </p>
          </div>
        ) : userEmail ? (
          <div className="flex flex-col gap-4">
            <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/8 p-3.5">
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-2 text-[13px] font-semibold text-[var(--text-primary)]">
                  <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                  Linked account
                </span>
                <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10.5px] font-semibold capitalize text-emerald-700 dark:text-emerald-300">
                  {status}
                </span>
              </div>
              <p className="mt-1 truncate font-mono-num text-[12px] text-[var(--text-secondary)]">
                {userEmail}
              </p>
              {lastSyncedAt && (
                <p className="mt-1 text-[11px] text-[var(--text-muted)]">
                  Last synced {new Date(lastSyncedAt).toLocaleTimeString()}
                </p>
              )}
            </div>

            {syncError && (
              <p className="rounded-lg bg-[var(--danger-soft)] px-3 py-2 text-[12px] text-[var(--danger)]">
                {syncError}
              </p>
            )}

            <p className="text-[12px] leading-relaxed text-[var(--text-muted)]">
              Open Gridline on your phone, tap <strong>Link phone</strong>, and sign in with the same email & password. Every checkbox and number syncs in real time.
            </p>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  setError(null);
                  try {
                    await onForcePull();
                    setNotice('Pulled latest data from cloud.');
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
                    setNotice('Pushed this device data to cloud.');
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

            {error && (
              <p className="rounded-lg bg-[var(--danger-soft)] px-3 py-2 text-[12px] text-[var(--danger)]">
                {error}
              </p>
            )}
            {notice && (
              <p className="rounded-lg bg-[var(--accent-soft)] px-3 py-2 text-[12px] text-[var(--accent)]">
                {notice}
              </p>
            )}

            <button
              type="button"
              onClick={async () => {
                setBusy(true);
                await onSignOut();
                setBusy(false);
              }}
              disabled={busy}
              className="flex h-9 items-center justify-center gap-2 rounded-lg border border-[var(--border-hairline)] text-[12px] font-medium text-[var(--danger)] hover:bg-[var(--danger-soft)]"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign out (keeps local copy)
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="flex flex-col gap-3.5">
            <div className="grid grid-cols-2 gap-1 rounded-lg bg-[var(--bg-subtle)] p-1">
              <button
                type="button"
                onClick={() => {
                  setMode('signin');
                  setError(null);
                  setNotice(null);
                }}
                className={`h-8 rounded-md text-[12px] font-semibold transition-all ${
                  mode === 'signin'
                    ? 'bg-[var(--bg-sheet)] text-[var(--text-primary)] shadow-xs'
                    : 'text-[var(--text-muted)]'
                }`}
              >
                Sign in
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('signup');
                  setError(null);
                  setNotice(null);
                }}
                className={`h-8 rounded-md text-[12px] font-semibold transition-all ${
                  mode === 'signup'
                    ? 'bg-[var(--bg-sheet)] text-[var(--text-primary)] shadow-xs'
                    : 'text-[var(--text-muted)]'
                }`}
              >
                Create account
              </button>
            </div>

            <div>
              <label className="mb-1 block text-[12px] font-medium text-[var(--text-secondary)]">
                Email
              </label>
              <input
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="h-10 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-sheet)] px-3 text-[13.5px] text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
              />
            </div>

            <div>
              <label className="mb-1 block text-[12px] font-medium text-[var(--text-secondary)]">
                Password
              </label>
              <input
                type="password"
                required
                minLength={6}
                autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Min 6 characters"
                className="h-10 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-sheet)] px-3 text-[13.5px] text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
              />
            </div>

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

            <button
              type="submit"
              disabled={busy}
              className="mt-1 flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-[var(--accent)] text-[13px] font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-60"
            >
              {busy && <Loader2 className="h-4 w-4 animate-spin" />}
              {mode === 'signin' ? 'Link this device' : 'Create sync account'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
