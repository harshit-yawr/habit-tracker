import { Cloud, CloudOff, Loader2, RefreshCw } from 'lucide-react';
import type { SyncStatus } from '../lib/sync';

interface SyncBadgeProps {
  status: SyncStatus;
  userEmail: string | null;
  compact?: boolean;
  onClick: () => void;
}

export function SyncBadge({ status, userEmail, compact, onClick }: SyncBadgeProps) {
  let label = 'Link phone';
  let dotClass = 'bg-[var(--text-muted)]';
  let icon = <Cloud className="h-3.5 w-3.5" />;
  let toneClass =
    'border-[var(--border-hairline)] bg-[var(--bg-sheet)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]';

  if (status === 'connecting' || status === 'syncing') {
    label = status === 'connecting' ? 'Connecting' : 'Syncing';
    dotClass = 'bg-amber-500 animate-pulse';
    icon = <Loader2 className="h-3.5 w-3.5 animate-spin text-amber-500" />;
    toneClass = 'border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300';
  } else if (status === 'synced') {
    label = 'Synced';
    dotClass = 'bg-emerald-500';
    icon = <span className={`h-2 w-2 rounded-full ${dotClass}`} />;
    toneClass = 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300';
  } else if (status === 'offline') {
    label = 'Offline';
    dotClass = 'bg-stone-400';
    icon = <CloudOff className="h-3.5 w-3.5 text-[var(--text-muted)]" />;
    toneClass = 'border-[var(--border-strong)] bg-[var(--bg-subtle)] text-[var(--text-secondary)]';
  } else if (status === 'error') {
    label = 'Sync issue';
    dotClass = 'bg-red-500';
    icon = <RefreshCw className="h-3.5 w-3.5 text-[var(--danger)]" />;
    toneClass = 'border-[var(--danger)]/35 bg-[var(--danger-soft)] text-[var(--danger)]';
  } else if (userEmail) {
    label = 'Connected';
  }

  return (
    <button
      type="button"
      onClick={onClick}
      title={userEmail ? `Signed in as ${userEmail} · Click to manage sync` : 'Link Phone & PC with live sync'}
      className={`flex h-8 shrink-0 items-center gap-1.5 rounded-full border px-2.5 text-[11.5px] font-medium transition-all active:scale-[0.97] ${toneClass}`}
    >
      {icon}
      {!compact && <span>{label}</span>}
    </button>
  );
}
