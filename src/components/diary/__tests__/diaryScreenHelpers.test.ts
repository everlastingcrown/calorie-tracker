import { getBurnDisplayDetails } from '@/utils/tdeeOffset';
import type { BurnEntry } from '@/types';
import {
  burnEntrySubtitle,
  formatDateLabel,
  formatFoodMacrosForGrams,
  formatMacroLine,
} from '../diaryScreenHelpers';

describe('diary screen helpers', () => {
  it('formats relative diary dates', () => {
    expect(formatDateLabel('2026-07-29', '2026-07-29')).toBe('Today');
    expect(formatDateLabel('2026-07-28', '2026-07-29')).toBe('Yesterday');
  });

  it('formats a compact macro summary', () => {
    expect(formatMacroLine({ protein: 12, carbs: 20.5, fat: 7 })).toBe('P 12g · C 20.5g · F 7g');
  });

  it('scales the serving macro summary from per-100g values', () => {
    expect(
      formatFoodMacrosForGrams(
        {
          id: 'granola',
          name: 'Granola',
          caloriesPer100g: 438,
          proteinPer100g: 11,
          carbsPer100g: 61,
          fatPer100g: 17,
          servingSizeG: 45,
          barcode: null,
          source: 'branded_database',
          createdAt: '2026-08-20T00:00:00Z',
        },
        45
      )
    ).toBe('P 5g · C 27.4g · F 7.7g');
  });

  it('presents Health Connect record type, duration, and source in the diary row', () => {
    const entry: BurnEntry = {
      id: 'health-fitbit-via-health-connect-2026-08-25',
      name: 'Health Connect active calories',
      date: '2026-08-25',
      durationMinutes: 45,
      caloriesBurned: 320,
      createdAt: '2026-08-25T08:00:00.000Z',
      sourceType: 'synced_active_calories',
      sourceName: 'Fitbit via Health Connect',
    };

    expect(burnEntrySubtitle(entry, getBurnDisplayDetails(entry, null))).toBe(
      'Active calories · 45 min · Fitbit via Health Connect'
    );
  });

  it('keeps legacy manual diary entries unchanged', () => {
    const entry: BurnEntry = {
      id: 'legacy-google-fit-entry',
      name: 'Imported morning walk',
      date: '2024-05-01',
      durationMinutes: 30,
      caloriesBurned: 180,
      createdAt: '2024-05-01T08:00:00.000Z',
    };

    expect(burnEntrySubtitle(entry, getBurnDisplayDetails(entry, null))).toBe('30 min');
  });
});
