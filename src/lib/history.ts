export const MAX_HISTORY = 50;

export interface HistoryStack<T> {
  past: T[];
  future: T[];
}

export function createHistory<T>(): HistoryStack<T> {
  return { past: [], future: [] };
}

export function pushHistory<T>(stack: HistoryStack<T>, snapshot: T): HistoryStack<T> {
  const nextPast =
    stack.past.length >= MAX_HISTORY
      ? [...stack.past.slice(stack.past.length - MAX_HISTORY + 1), snapshot]
      : [...stack.past, snapshot];
  return { past: nextPast, future: [] };
}

export function undoHistory<T>(
  stack: HistoryStack<T>,
  current: T
): { stack: HistoryStack<T>; value: T } | null {
  if (stack.past.length === 0) return null;
  const previous = stack.past[stack.past.length - 1]!;
  return {
    value: previous,
    stack: {
      past: stack.past.slice(0, -1),
      future: [current, ...stack.future].slice(0, MAX_HISTORY),
    },
  };
}

export function redoHistory<T>(
  stack: HistoryStack<T>,
  current: T
): { stack: HistoryStack<T>; value: T } | null {
  if (stack.future.length === 0) return null;
  const next = stack.future[0]!;
  return {
    value: next,
    stack: {
      past: [...stack.past, current].slice(-MAX_HISTORY),
      future: stack.future.slice(1),
    },
  };
}
