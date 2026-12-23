import { useEffect, useState } from 'react';
import { Archive, Trash2, X } from 'lucide-react';
import type { Habit, MonthKey } from '../types/tracker';
import { PALETTE, pickNextColor } from '../constants/palette';

interface HabitModalProps {
  open: boolean;
  editingHabit: Habit | null;
  usedColors: string[];
  activeMonth: MonthKey;
  onClose: () => void;
  onCreate: (draft: { name: string; color: string; weeklyGoal: number; category?: string }) => void;
  onUpdate: (id: string, patch: { name: string; color: string; weeklyGoal: number; category?: string }) => void;
  onArchive: (id: string, monthKey: MonthKey) => void;
  onDelete: (id: string) => void;
}

export function HabitModal({
  open,
  editingHabit,
  usedColors,
  activeMonth,
  onClose,
  onCreate,
  onUpdate,
  onArchive,
  onDelete,
}: HabitModalProps) {
  const [name, setName] = useState('');
  const [color, setColor] = useState(PALETTE[0]!.hex);
  const [weeklyGoal, setWeeklyGoal] = useState(7);
  const [category, setCategory] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    if (!open) return;
    setConfirmDelete(false);
    if (editingHabit) {
      setName(editingHabit.name);
      setColor(editingHabit.color);
      setWeeklyGoal(editingHabit.weeklyGoal);
      setCategory(editingHabit.category ?? '');
    } else {
      setName('');
      setColor(pickNextColor(usedColors));
      setWeeklyGoal(7);
      setCategory('');
    }
  }, [open, editingHabit, usedColors]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return;
    const payload = {
      name: trimmed,
      color,
      weeklyGoal,
      category: category.trim() || undefined,
    };
    if (editingHabit) {
      onUpdate(editingHabit.id, payload);
    } else {
      onCreate(payload);
    }
    onClose();
  };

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
        aria-label={editingHabit ? 'Edit habit' : 'New habit'}
        className="w-full max-w-md rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-elevated)] p-5"
        style={{ boxShadow: 'var(--shadow-popover)' }}
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-[15px] font-semibold tracking-[-0.01em] text-[var(--text-primary)]">
            {editingHabit ? 'Edit Habit' : 'New Habit'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="flex h-7 w-7 items-center justify-center rounded-md text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={submit} className="flex flex-col gap-4">
          <div>
            <label className="mb-1.5 block text-[12px] font-medium text-[var(--text-secondary)]">
              Name
            </label>
            <input
              type="text"
              autoFocus
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Solve 20 Physics PYQs"
              className="h-9 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-sheet)] px-3 text-[13px] text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1.5 block text-[12px] font-medium text-[var(--text-secondary)]">
                Weekly Goal
              </label>
              <select
                value={weeklyGoal}
                onChange={(e) => setWeeklyGoal(Number(e.target.value))}
                className="h-9 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-sheet)] px-2.5 text-[13px] text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
              >
                <option value={7}>Daily (7d / week)</option>
                <option value={6}>6 days / week</option>
                <option value={5}>5 days / week</option>
                <option value={4}>4 days / week</option>
                <option value={3}>3 days / week</option>
                <option value={2}>2 days / week</option>
                <option value={1}>1 day / week</option>
              </select>
            </div>

            <div>
              <label className="mb-1.5 block text-[12px] font-medium text-[var(--text-secondary)]">
                Category <span className="font-normal text-[var(--text-muted)]">(optional)</span>
              </label>
              <input
                type="text"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                placeholder="Focus, Health..."
                className="h-9 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-sheet)] px-3 text-[13px] text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
              />
            </div>
          </div>

          <div>
            <label className="mb-2 block text-[12px] font-medium text-[var(--text-secondary)]">
              Accent color
            </label>
            <div className="flex flex-wrap gap-2">
              {PALETTE.map((swatch) => {
                const selected = color.toLowerCase() === swatch.hex.toLowerCase();
                return (
                  <button
                    key={swatch.id}
                    type="button"
                    title={swatch.label}
                    onClick={() => setColor(swatch.hex)}
                    className={`h-7 w-7 rounded-lg transition-transform ${
                      selected ? 'scale-110 ring-2 ring-[var(--text-primary)] ring-offset-2 ring-offset-[var(--bg-elevated)]' : 'hover:scale-105'
                    }`}
                    style={{ backgroundColor: swatch.hex }}
                  />
                );
              })}
            </div>
          </div>

          <div className="mt-1 flex items-center justify-between border-t border-[var(--border-hairline)] pt-4">
            {editingHabit ? (
              <div className="flex items-center gap-1.5">
                {confirmDelete ? (
                  <button
                    type="button"
                    onClick={() => {
                      onDelete(editingHabit.id);
                      onClose();
                    }}
                    className="flex h-8 items-center gap-1.5 rounded-lg bg-[var(--danger)] px-3 text-[12px] font-medium text-white hover:opacity-90"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Confirm delete
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        onArchive(editingHabit.id, activeMonth);
                        onClose();
                      }}
                      title="Hides going forward while keeping past months intact"
                      className="flex h-8 items-center gap-1.5 rounded-lg border border-[var(--border-hairline)] px-2.5 text-[12px] font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                    >
                      <Archive className="h-3.5 w-3.5" />
                      Archive
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(true)}
                      title="Permanently delete habit and history"
                      className="flex h-8 items-center justify-center rounded-lg px-2 text-[var(--danger)] hover:bg-[var(--danger-soft)]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </>
                )}
              </div>
            ) : (
              <div />
            )}

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="h-8 rounded-lg px-3 text-[12.5px] font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="h-8 rounded-lg bg-[var(--accent)] px-4 text-[12.5px] font-semibold text-white transition-opacity hover:opacity-90"
              >
                {editingHabit ? 'Save' : 'Add habit'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
