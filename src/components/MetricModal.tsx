import { useEffect, useState } from 'react';
import { Archive, Trash2, X } from 'lucide-react';
import type { Metric, MetricDirection, MetricKind, MonthKey } from '../types/tracker';
import { PALETTE, pickNextColor } from '../constants/palette';
import { formatMinutesDisplay, parseTimeToMinutes } from '../lib/time';

interface MetricModalProps {
  open: boolean;
  editingMetric: Metric | null;
  usedColors: string[];
  activeMonth: MonthKey;
  onClose: () => void;
  onCreate: (draft: {
    name: string;
    kind: MetricKind;
    unit: string;
    step: number;
    precision: number;
    target?: number;
    direction: MetricDirection;
    color: string;
  }) => void;
  onUpdate: (
    id: string,
    patch: {
      name: string;
      kind: MetricKind;
      unit: string;
      step: number;
      precision: number;
      target?: number;
      direction: MetricDirection;
      color: string;
    }
  ) => void;
  onArchive: (id: string, monthKey: MonthKey) => void;
  onDelete: (id: string) => void;
}

export function MetricModal({
  open,
  editingMetric,
  usedColors,
  activeMonth,
  onClose,
  onCreate,
  onUpdate,
  onArchive,
  onDelete,
}: MetricModalProps) {
  const [name, setName] = useState('');
  const [kind, setKind] = useState<MetricKind>('number');
  const [unit, setUnit] = useState('');
  const [targetInput, setTargetInput] = useState('');
  const [precision, setPrecision] = useState(1);
  const [direction, setDirection] = useState<MetricDirection>('higher');
  const [color, setColor] = useState(PALETTE[1]!.hex);
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setConfirmDelete(false);
    if (editingMetric) {
      setName(editingMetric.name);
      setKind(editingMetric.kind);
      setUnit(editingMetric.unit);
      setPrecision(editingMetric.precision);
      setDirection(editingMetric.direction);
      setColor(editingMetric.color);
      setTargetInput(
        editingMetric.target === undefined
          ? ''
          : editingMetric.kind === 'time'
            ? formatMinutesDisplay(editingMetric.target, '24h')
            : String(editingMetric.target)
      );
    } else {
      setName('');
      setKind('number');
      setUnit('');
      setTargetInput('');
      setPrecision(1);
      setDirection('higher');
      setColor(pickNextColor(usedColors));
    }
  }, [open, editingMetric, usedColors]);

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

    let parsedTarget: number | undefined = undefined;
    const rawTarget = targetInput.trim();
    if (rawTarget) {
      if (kind === 'time') {
        const mins = parseTimeToMinutes(rawTarget);
        if (mins === null) {
          setError('Enter a valid time like 06:30 or 6:30am.');
          return;
        }
        parsedTarget = mins;
      } else {
        const num = Number(rawTarget);
        if (!Number.isFinite(num) || num < 0) {
          setError('Goal must be a non-negative number.');
          return;
        }
        parsedTarget = num;
      }
    }

    const step = kind === 'time' ? 5 : precision === 0 ? 1 : precision === 1 ? 0.5 : 0.25;
    const payload = {
      name: trimmed,
      kind,
      unit: kind === 'time' ? '' : unit.trim(),
      step,
      precision: kind === 'time' ? 0 : precision,
      target: parsedTarget,
      direction,
      color,
    };

    if (editingMetric) {
      onUpdate(editingMetric.id, payload);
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
        aria-label={editingMetric ? 'Edit metric' : 'New daily metric'}
        className="w-full max-w-md rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-elevated)] p-5"
        style={{ boxShadow: 'var(--shadow-popover)' }}
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-[15px] font-semibold tracking-[-0.01em] text-[var(--text-primary)]">
            {editingMetric ? 'Edit Daily Tracker' : 'New Daily Tracker'}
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
          <div className="grid grid-cols-[1fr_auto] gap-3">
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
                placeholder="e.g. Pages Read, Screen Time"
                className="h-9 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-sheet)] px-3 text-[13px] text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-[12px] font-medium text-[var(--text-secondary)]">
                Type
              </label>
              <select
                value={kind}
                onChange={(e) => {
                  const next = e.target.value as MetricKind;
                  setKind(next);
                  setError(null);
                  if (next === 'time') setDirection('lower');
                }}
                className="h-9 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-sheet)] px-2.5 text-[13px] text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
              >
                <option value="number">Number</option>
                <option value="time">Clock time</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1.5 block text-[12px] font-medium text-[var(--text-secondary)]">
                Daily goal <span className="font-normal text-[var(--text-muted)]">(optional)</span>
              </label>
              <input
                type="text"
                value={targetInput}
                onChange={(e) => {
                  setTargetInput(e.target.value);
                  if (error) setError(null);
                }}
                placeholder={kind === 'time' ? '06:30' : 'e.g. 8'}
                className="font-mono-num h-9 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-sheet)] px-3 text-[13px] text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
              />
            </div>

            {kind === 'number' ? (
              <div>
                <label className="mb-1.5 block text-[12px] font-medium text-[var(--text-secondary)]">
                  Unit
                </label>
                <input
                  type="text"
                  value={unit}
                  onChange={(e) => setUnit(e.target.value)}
                  placeholder="hrs, L, ml, min, g"
                  className="h-9 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-sheet)] px-3 text-[13px] text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
                />
              </div>
            ) : (
              <div>
                <label className="mb-1.5 block text-[12px] font-medium text-[var(--text-secondary)]">
                  Goal direction
                </label>
                <select
                  value={direction}
                  onChange={(e) => setDirection(e.target.value as MetricDirection)}
                  className="h-9 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-sheet)] px-2.5 text-[13px] text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
                >
                  <option value="lower">Earlier is better</option>
                  <option value="higher">Later is better</option>
                </select>
              </div>
            )}
          </div>

          {kind === 'number' && (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1.5 block text-[12px] font-medium text-[var(--text-secondary)]">
                  Decimals
                </label>
                <select
                  value={precision}
                  onChange={(e) => setPrecision(Number(e.target.value))}
                  className="h-9 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-sheet)] px-2.5 text-[13px] text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
                >
                  <option value={0}>Whole numbers (45)</option>
                  <option value={1}>1 decimal (7.5)</option>
                  <option value={2}>2 decimals (2.25)</option>
                </select>
              </div>

              <div>
                <label className="mb-1.5 block text-[12px] font-medium text-[var(--text-secondary)]">
                  Goal direction
                </label>
                <select
                  value={direction}
                  onChange={(e) => setDirection(e.target.value as MetricDirection)}
                  className="h-9 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-sheet)] px-2.5 text-[13px] text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
                >
                  <option value="higher">Higher is better</option>
                  <option value="lower">Lower is better</option>
                </select>
              </div>
            </div>
          )}

          {error && (
            <p className="rounded-md bg-[var(--danger-soft)] px-2.5 py-1.5 text-[12px] text-[var(--danger)]">
              {error}
            </p>
          )}

          <div>
            <label className="mb-2 block text-[12px] font-medium text-[var(--text-secondary)]">
              Chart & accent color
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
            {editingMetric ? (
              <div className="flex items-center gap-1.5">
                {confirmDelete ? (
                  <button
                    type="button"
                    onClick={() => {
                      onDelete(editingMetric.id);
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
                        onArchive(editingMetric.id, activeMonth);
                        onClose();
                      }}
                      className="flex h-8 items-center gap-1.5 rounded-lg border border-[var(--border-hairline)] px-2.5 text-[12px] font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                    >
                      <Archive className="h-3.5 w-3.5" />
                      Archive
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(true)}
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
                {editingMetric ? 'Save' : 'Add metric'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
