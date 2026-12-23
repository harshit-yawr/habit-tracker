import { describe, expect, it } from 'vitest';
import { createInitialState } from '../constants/defaults';
import { exportMonthAsCsv, exportStateAsJson, parseImportedJson } from '../lib/storage';

describe('storage & export', () => {
  it('round-trips valid JSON backup', () => {
    const state = createInitialState('2026-12');
    state.habitChecks['2026-12-01'] = { 'habit-1': true };
    state.metricLogs['2026-12-01'] = { 'metric-sleep': 7.5 };

    const json = exportStateAsJson(state);
    const result = parseImportedJson(json);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.state.habitChecks['2026-12-01']?.['habit-1']).toBe(true);
      expect(result.state.metricLogs['2026-12-01']?.['metric-sleep']).toBe(7.5);
    }
  });

  it('rejects corrupt or invalid JSON safely', () => {
    expect(parseImportedJson('{bad json').ok).toBe(false);
    expect(parseImportedJson('{"version":99}').ok).toBe(false);
  });

  it('escapes CSV cells and outputs Excel-friendly headers', () => {
    const state = createInitialState('2026-12');
    state.habits[0] = { ...state.habits[0]!, name: 'Read, "Deep Work"' };
    state.habitChecks['2026-12-01'] = { 'habit-1': true };

    const csv = exportMonthAsCsv(state, '2026-12', '2026-12-24');
    const lines = csv.split('\r\n');
    expect(lines[0]?.startsWith('Type,Name,Unit / Goal,1,2,')).toBe(true);
    expect(lines[1]).toContain('"Read, ""Deep Work"""');
  });
});
