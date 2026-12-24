import { Cloud, CloudOff, Loader2, RefreshCw } from 'lucide-react';
import type { SyncStatus } from '../lib/sync';

interface SyncBadgeProps {
  status: SyncStatus;
  compact?: boolean;
  onClick: () => void;
}

export function SyncBadge({ status, compact, onClick }: SyncBadgeProps) {
  let label = 'Sync';
  let icon = <Cloud className="h-3.5 w-3.5" />;
  let toneClass =
    'border-[var(--border-hairline)] bg-[var(--bg-sheet)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]';

  if (status === 'connecting' || status === 'syncing') {
    label = status === 'connecting' ? 'Loading' : 'Syncing';
    icon = <Loader2 className="h-3.5 w-3.5 animate-spin text-amber-500" />;
    toneClass = 'border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300';
  } else if (status === 'synced') {
    label = 'Synced';
    icon = <span className="h-2 w-2 rounded-full bg-emerald-500" />;
    toneClass = 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300';
  } else if (status === 'offline') {
    label = 'Offline';
    icon = <CloudOff className="h-3.5 w-3.5 text-[var(--text-muted)]" />;
    toneClass = 'border-[var(--border-strong)] bg-[var(--bg-subtle)] text-[var(--text-secondary)]';
  } else if (status === 'error') {
    label = 'Sync issue';
    icon = <RefreshCw className="h-3.5 w-3.5 text-[var(--danger)]" />;
    toneClass = 'border-[var(--danger)]/35 bg-[var(--danger-soft)] text-[var(--danger)]';
  }

  return (
    <button
      type="button"
      onClick={onClick}
      title="Phone & PC live sync status"
      className={`flex h-8 shrink-0 items-center gap-1.5 rounded-full border px-2.5 text-[11.5px] font-medium transition-all active:scale-[0.97] ${toneClass}`}
    >
      {icon}
      {!compact && <span>{label}</span>}
    </button>
  );
}
