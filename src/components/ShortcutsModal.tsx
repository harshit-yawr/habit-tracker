import { useEffect } from 'react';
import { X } from 'lucide-react';

interface ShortcutsModalProps {
  open: boolean;
  onClose: () => void;
}

const GROUPS = [
  {
    title: 'Spreadsheet Navigation',
    items: [
      { keys: '↑ ↓ ← →', desc: 'Move active cell across habits & trackers' },
      { keys: 'Tab / Shift+Tab', desc: 'Move right / left across days' },
      { keys: 'Home / End', desc: 'Jump to first / last visible day' },
      { keys: 'Click & Drag', desc: 'Paint checkmarks across multiple days' },
    ],
  },
  {
    title: 'Fast Editing',
    items: [
      { keys: 'Space / Enter', desc: 'Toggle habit checkbox or edit metric cell' },
      { keys: '0-9 / : / .', desc: 'Start typing directly into a metric cell' },
      { keys: 'Backspace / Del', desc: 'Clear metric value or uncheck habit' },
      { keys: 'Double-click', desc: 'Inline rename any habit' },
    ],
  },
  {
    title: 'App Controls',
    items: [
      { keys: '[ / ]', desc: 'Previous / next month' },
      { keys: 'T', desc: 'Jump to current month & today' },
      { keys: 'Ctrl + Z', desc: 'Undo last action (drag paints undo together)' },
      { keys: 'Ctrl + Shift + Z', desc: 'Redo' },
      { keys: '?', desc: 'Toggle this shortcuts panel' },
    ],
  },
] as const;

export function ShortcutsModal({ open, onClose }: ShortcutsModalProps) {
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
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 p-4 backdrop-blur-[2px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Keyboard shortcuts"
        className="w-full max-w-md rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-elevated)] p-5"
        style={{ boxShadow: 'var(--shadow-popover)' }}
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-[15px] font-semibold text-[var(--text-primary)]">
            Keyboard Shortcuts
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close shortcuts"
            className="flex h-7 w-7 items-center justify-center rounded-md text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex flex-col gap-4">
          {GROUPS.map((group) => (
            <div key={group.title}>
              <h3 className="mb-2 text-[10.5px] font-semibold uppercase tracking-[0.07em] text-[var(--text-muted)]">
                {group.title}
              </h3>
              <div className="flex flex-col gap-1.5">
                {group.items.map((item) => (
                  <div
                    key={item.keys}
                    className="flex items-center justify-between gap-4 text-[12.5px]"
                  >
                    <span className="text-[var(--text-secondary)]">{item.desc}</span>
                    <kbd className="font-mono-num shrink-0 rounded border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-1.5 py-0.5 text-[10.5px] font-medium text-[var(--text-primary)]">
                      {item.keys}
                    </kbd>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
