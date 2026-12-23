import { useRef, useState } from 'react';
import { Plus } from 'lucide-react';

interface AddHabitRowProps {
  gridTemplateColumns: string;
  colSpan: number;
  onQuickAdd: (name: string) => void;
}

export function AddHabitRow({ gridTemplateColumns, colSpan, onQuickAdd }: AddHabitRowProps) {
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  const open = () => {
    setAdding(true);
    requestAnimationFrame(() => inputRef.current?.focus());
  };

  const commit = () => {
    const trimmed = name.trim();
    if (trimmed) {
      onQuickAdd(trimmed);
      setName('');
      // Keep open for fast multi-entry; user presses Esc or blurs to close
      requestAnimationFrame(() => inputRef.current?.focus());
    } else {
      setAdding(false);
    }
  };

  return (
    <div
      style={{ gridTemplateColumns }}
      className="grid bg-[var(--bg-sheet)]"
    >
      <div className="sticky left-0 z-10 flex h-[32px] items-center gap-2 border-b border-r border-[var(--border-hairline)] bg-[var(--bg-sheet)] px-2.5">
        {adding ? (
          <input
            ref={inputRef}
            type="text"
            value={name}
            placeholder="Habit name, press Enter..."
            onChange={(e) => setName(e.target.value)}
            onBlur={() => {
              if (!name.trim()) setAdding(false);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                commit();
              } else if (e.key === 'Escape') {
                setName('');
                setAdding(false);
              }
            }}
            className="h-6 w-full rounded border border-[var(--accent)] bg-[var(--bg-sheet)] px-2 text-[12px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none"
          />
        ) : (
          <button
            type="button"
            onClick={open}
            className="flex h-full w-full items-center gap-2 text-[12px] font-medium text-[var(--text-muted)] transition-colors hover:text-[var(--accent)]"
          >
            <Plus className="h-3.5 w-3.5" />
            Add habit
          </button>
        )}
      </div>

      <div
        className="border-b border-[var(--border-hairline)] bg-[var(--bg-subtle)]/25"
        style={{ gridColumn: `span ${colSpan + 1} / span ${colSpan + 1}` }}
      />
    </div>
  );
}
