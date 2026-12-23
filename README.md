# Gridline

A minimal, desktop-first monthly habit tracker built like a tactile spreadsheet in React + TypeScript. Track daily check-ins, log sleep/water/study/exercise/wake-up time (plus any custom metric), inspect live averages, and read colorful gradient area charts across the entire month.

## Features

- **Month-wise checkbox matrix:** Clean empty vs animated checkmark cells for every day (`1..28/29/30/31`). Fits a full 31-day month inside a `1280px` desktop viewport with zero horizontal scroll.
- **Click-and-drag painting:** Drag across consecutive days to check or uncheck in one gesture, committed as a single undoable step.
- **Daily numeric & time trackers:** Built-in rows for **Sleep** (`hrs`), **Water** (`L`), **Study** (`hrs`), **Exercise** (`min`), and **Wake-up** (`HH:mm`), plus custom metrics (`number` or `time`, custom unit, decimals, daily goal, higher/lower-is-better direction).
- **Smart wake-up time input:** Type `630`, `6:30`, `06:30`, `630a`, or `19:30`. Displays compact times inside the sheet and proper `12h` / `24h` formatting in KPIs, tooltips, and chart axes.
- **Live averages & fair math:**
  - Metric averages divide by **logged days only** (never by `31`).
  - Completion `%` tracks **month-to-date** elapsed days for the active month so future days are never penalized.
  - Cross-month streaks apply **today grace** so early-morning visits do not reset streaks to `0`.
- **Colorful area graphs:** Full-width **Daily Habit Completion** area chart (toggleable to inspect any individual habit) plus an auto-generated gradient area chart for every active metric. Cross-chart hover sync highlights the matching date column in the sheet; clicking any data point jumps to and pulses that exact cell. Missing metric entries stay `null` instead of dropping falsely to zero.
- **Add, edit, reorder, archive:** Inline `+ Add habit` row, full edit modals, drag-and-drop row reordering (`@dnd-kit`), and history-safe archiving (hides rows going forward while keeping past months intact).
- **Dual theme:** **Morning Paper** (light default) and **Midnight Desk** (dark toggle).
- **Local-first persistence & backups:** Stores data synchronously in versioned `localStorage` with cross-tab sync, JSON backup/restore (strictly validated on import), and Excel-ready CSV export.
- **Sample preview:** One-click sample-month loader on empty sheets to preview charts and month-over-month deltas immediately.

## Keyboard Shortcuts

| Keys | Action |
| --- | --- |
| `↑ ↓ ← →` | Move active cell across habits and daily trackers |
| `Tab` / `Shift+Tab` | Move right / left across days |
| `Home` / `End` | Jump to first / last visible day |
| `Space` / `Enter` | Toggle habit checkbox or edit metric cell |
| `0-9` / `:` / `.` | Start typing directly into a focused metric cell |
| `Backspace` / `Delete` | Clear metric cell or uncheck habit |
| `Double-click` | Inline rename any habit |
| `[` / `]` | Previous / next month |
| `T` | Jump to current month and today |
| `Ctrl+Z` / `Ctrl+Shift+Z` | Undo / redo (50-step stack) |
| `?` | Toggle shortcuts modal |

## Stack

- React 19, TypeScript (strict), Vite 8
- Tailwind CSS v4 + CSS custom properties (`src/styles/tokens.css`)
- Recharts (`AreaChart`, synchronized `syncId`)
- `@dnd-kit` (sortable habit & metric rows)
- `lucide-react` + `@fontsource-variable/inter` & `@fontsource-variable/jetbrains-mono`
- Vitest (unit tests for date math, time parser, stats invariants, and backup validation)

## Local Development

```bash
npm install
npm run dev
```

Build and test:

```bash
npm test
npm run build
```

## Project Layout

```text
src/
├── constants/   # Curated semantic palette, starter habits/metrics, sample data builder
├── lib/         # Local-timezone date helpers, time parser, stats engine, storage, undo history
├── state/       # Reducer-backed store with cross-tab sync and batched drag-paint updates
├── components/  # TopBar, KpiStrip, TrackerGrid, rows, charts, modals, archive drawer, toast
├── styles/      # Light/dark design tokens, tabular numerals, checkbox animations
└── __tests__/   # Vitest unit tests
```
