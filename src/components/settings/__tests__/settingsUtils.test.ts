import type { Target } from '@/types';
import {
  formatSyncStatus,
  macroTargetInputsForTarget,
  padTwo,
  parseOptionalMacroTarget,
  parsePositiveNumber,
  parseRequiredMacroPercent,
} from '../settingsUtils';

describe('settings utilities', () => {
  it('parses target inputs without changing empty and invalid semantics', () => {
    expect(parseOptionalMacroTarget('')).toBeNull();
    expect(parseOptionalMacroTarget(' 42.5 ')).toBe(42.5);
    expect(parseOptionalMacroTarget('0')).toBeUndefined();
    expect(parseRequiredMacroPercent('25')).toBe(25);
    expect(parseRequiredMacroPercent('100')).toBeUndefined();
    expect(parsePositiveNumber('1.5')).toBe(1.5);
    expect(parsePositiveNumber('-1')).toBeNull();
  });

  it('maps the selected macro mode to the matching target fields', () => {
    const target: Target = {
      id: 'target-1',
      calories: 2000,
      macroTargetMode: 'percentage',
      proteinG: 150,
      carbsG: 200,
      fatG: 70,
      proteinPercent: 30,
      carbsPercent: 40,
      fatPercent: 30,
      effectiveFrom: '2026-07-29',
    };

    expect(macroTargetInputsForTarget(target, 'grams')).toEqual({
      protein: '150',
      carbs: '200',
      fat: '70',
    });
    expect(macroTargetInputsForTarget(target, 'percentage')).toEqual({
      protein: '30',
      carbs: '40',
      fat: '30',
    });
  });

  it('keeps sync status labels and time padding stable', () => {
    expect(
      formatSyncStatus({ state: 'signed_out', lastSyncedAt: null, lastError: null }, false)
    ).toBe('Not connected.');
    expect(formatSyncStatus({ state: 'pending', lastSyncedAt: null, lastError: null }, true)).toBe(
      'Sync pending.'
    );
    expect(formatSyncStatus({ state: 'conflict', lastSyncedAt: null, lastError: null }, true)).toBe(
      'Choose which copy to keep.'
    );
    expect(
      formatSyncStatus({ state: 'error', lastSyncedAt: null, lastError: 'Retry.' }, true)
    ).toBe('Retry.');
    expect(
      formatSyncStatus(
        {
          state: 'pending',
          lastSyncedAt: null,
          lastAttemptedAt: '2026-08-05T12:30:00.000Z',
          lastError: null,
        },
        true
      )
    ).toContain('Syncing since');
    expect(
      formatSyncStatus(
        {
          state: 'error',
          lastSyncedAt: null,
          lastFailedAt: '2026-08-05T12:31:00.000Z',
          lastError: 'Couldn’t reach Google Drive.',
        },
        true
      )
    ).toContain('Failed');
    expect(
      formatSyncStatus(
        {
          state: 'synced',
          lastSyncedAt: '2026-08-05T12:32:00.000Z',
          lastError: null,
        },
        true
      )
    ).toMatch(/^Synced .+12:32/);
    expect(padTwo(7)).toBe('07');
  });
});
