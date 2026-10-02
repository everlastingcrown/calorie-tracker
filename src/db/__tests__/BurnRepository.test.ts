import type { SQLiteDatabase } from 'expo-sqlite';
import { BurnRepository } from '../repositories/BurnRepository';
import type { BurnEntry } from '@/types';
import { getBurnTargetAdjustment } from '@/utils/tdeeOffset';
import { getExerciseAdjustedCalorieTargetProgress } from '@/utils/calorieTargets';

const mockEntry: BurnEntry = {
  id: 'burn-1',
  name: 'Running',
  date: '2026-04-08',
  durationMinutes: 30,
  caloriesBurned: 295,
  createdAt: '2026-04-08T12:00:00.000Z',
  sourceType: 'manual',
  syncedAt: null,
  sourceName: null,
};

const mockSyncDetails = [
  {
    recordType: 'TotalCaloriesBurned',
    startTime: '2026-04-08T00:00:00.000Z',
    endTime: '2026-04-08T17:22:00.000Z',
    calories: 1433,
    source: 'com.garmin.android.apps.connectmobile',
    modifiedAt: '2026-04-08T17:23:00.000Z',
    usedInImport: true,
  },
];

const mockDb = {
  execSync: jest.fn(),
  getFirstSync: jest.fn(),
  getAllSync: jest.fn(),
  runSync: jest.fn(),
} as unknown as SQLiteDatabase;

describe('BurnRepository', () => {
  let repo: BurnRepository;

  beforeEach(() => {
    jest.clearAllMocks();
    (mockDb.runSync as jest.Mock).mockReturnValue({ changes: 0 });
    repo = new BurnRepository(mockDb);
  });

  it('inserts a burn entry into the database', () => {
    repo.create(mockEntry);
    expect(mockDb.runSync).toHaveBeenCalledWith(
      expect.stringContaining('INSERT INTO burn_entries'),
      [
        mockEntry.id,
        mockEntry.name,
        mockEntry.date,
        mockEntry.durationMinutes,
        mockEntry.caloriesBurned,
        mockEntry.createdAt,
        mockEntry.sourceType,
        mockEntry.syncedAt,
        mockEntry.sourceName,
        null,
      ]
    );
  });

  it('stores a negative synced health offset unchanged', () => {
    const healthOffset: BurnEntry = {
      ...mockEntry,
      id: 'health-apple-health-2026-04-08',
      caloriesBurned: -200,
      sourceType: 'synced_active_calories',
      sourceName: 'Apple Health',
    };

    repo.create(healthOffset);

    expect(mockDb.runSync).toHaveBeenCalledWith(
      expect.stringContaining('INSERT INTO burn_entries'),
      expect.arrayContaining([-200, 'synced_active_calories', 'Apple Health'])
    );
  });

  it('updates a burn entry by id', () => {
    repo.update({
      ...mockEntry,
      name: 'Trail run',
      durationMinutes: 45,
      caloriesBurned: 410,
      syncDetails: mockSyncDetails,
    });

    expect(mockDb.runSync).toHaveBeenCalledWith(expect.stringContaining('UPDATE burn_entries'), [
      'Trail run',
      mockEntry.date,
      45,
      410,
      mockEntry.createdAt,
      'manual',
      null,
      null,
      JSON.stringify(mockSyncDetails),
      mockEntry.id,
    ]);
  });

  it('returns burn entries for a date', () => {
    (mockDb.getAllSync as jest.Mock).mockReturnValue([
      {
        id: mockEntry.id,
        name: mockEntry.name,
        date: mockEntry.date,
        duration_minutes: mockEntry.durationMinutes,
        calories_burned: mockEntry.caloriesBurned,
        created_at: mockEntry.createdAt,
        source_type: 'synced_total_calories',
        synced_at: '2026-04-08T12:00:00.000Z',
        source_name: 'Google Fit',
        sync_details: JSON.stringify(mockSyncDetails),
      },
    ]);

    expect(repo.findByDate('2026-04-08')).toEqual([
      {
        ...mockEntry,
        sourceType: 'synced_total_calories',
        syncedAt: '2026-04-08T12:00:00.000Z',
        sourceName: 'Google Fit',
        syncDetails: mockSyncDetails,
      },
    ]);
  });

  it('returns all burn entries ordered by date and creation time', () => {
    (mockDb.getAllSync as jest.Mock).mockReturnValue([
      {
        id: mockEntry.id,
        name: mockEntry.name,
        date: mockEntry.date,
        duration_minutes: mockEntry.durationMinutes,
        calories_burned: mockEntry.caloriesBurned,
        created_at: mockEntry.createdAt,
      },
    ]);

    expect(repo.findAll()).toEqual([mockEntry]);
    expect(mockDb.getAllSync).toHaveBeenCalledWith(
      expect.stringContaining('ORDER BY date ASC, created_at ASC')
    );
  });

  it('returns burn entries within a date range', () => {
    (mockDb.getAllSync as jest.Mock).mockReturnValue([]);

    expect(repo.findByDateRange('2026-04-01', '2026-04-30')).toEqual([]);
    expect(mockDb.getAllSync).toHaveBeenCalledWith(expect.stringContaining('date >= ?'), [
      '2026-04-01',
      '2026-04-30',
    ]);
  });

  it('returns daily burned calorie totals grouped by date', () => {
    (mockDb.getAllSync as jest.Mock).mockReturnValue([
      { date: '2026-04-08', calories_burned: 320, manual_calories: 320 },
    ]);

    expect(repo.findDailyCaloriesByDateRange('2026-04-01', '2026-04-30', '2026-05-01')).toEqual([
      {
        date: '2026-04-08',
        caloriesBurned: 320,
        exerciseAdjustments: { manual: 320, positiveHealth: 0, negativeHealth: 0 },
      },
    ]);
    expect(mockDb.getAllSync).toHaveBeenCalledWith(expect.stringContaining('GROUP BY entry.date'), [
      '2026-05-01',
      '2026-04-01',
      '2026-04-30',
    ]);
    expect(mockDb.getAllSync).toHaveBeenCalledWith(
      expect.stringContaining("entry.source_type = 'synced_active_calories'"),
      expect.any(Array)
    );
    expect(mockDb.getAllSync).toHaveBeenCalledWith(
      expect.stringContaining("entry.source_type = 'synced_total_calories' AND entry.date < ?"),
      expect.any(Array)
    );
    expect(mockDb.getAllSync).toHaveBeenCalledWith(
      expect.stringContaining('target.calories - COALESCE(target.goal_adjustment_calories, 0)'),
      expect.any(Array)
    );
    expect(mockDb.getAllSync).toHaveBeenCalledWith(
      expect.stringContaining('AS has_synced_total_calories'),
      expect.any(Array)
    );
  });

  it('marks days with a synced total for exact historical targets', () => {
    (mockDb.getAllSync as jest.Mock).mockReturnValue([
      {
        date: '2026-04-08',
        calories_burned: -1300,
        negative_health_calories: -1300,
        has_synced_total_calories: 1,
      },
    ]);

    expect(repo.findDailyCaloriesByDateRange('2026-04-08', '2026-04-08', '2026-04-09')).toEqual([
      {
        date: '2026-04-08',
        caloriesBurned: -1300,
        hasSyncedTotalCalories: true,
        exerciseAdjustments: { manual: 0, positiveHealth: 0, negativeHealth: -1300 },
      },
    ]);
  });

  it.each([
    { totalBurn: 1100, expectedTarget: 2300 },
    { totalBurn: 1200, expectedTarget: 2400 },
    { totalBurn: 1300, expectedTarget: 2500 },
  ])(
    "matches today's diary target with $totalBurn synced burn",
    ({ totalBurn, expectedTarget }) => {
      jest.useFakeTimers().setSystemTime(new Date('2026-04-08T12:30:00'));
      try {
        const syncedAt = new Date('2026-04-08T12:00:00').toISOString();
        const healthEntry: BurnEntry = {
          ...mockEntry,
          id: 'health-total',
          caloriesBurned: totalBurn,
          sourceType: 'synced_total_calories',
          syncedAt,
        };
        (mockDb.getAllSync as jest.Mock)
          .mockReturnValueOnce([
            { date: '2026-04-07', calories_burned: -200, has_synced_total_calories: 1 },
            { date: '2026-04-08', calories_burned: totalBurn, has_synced_total_calories: 1 },
          ])
          .mockReturnValueOnce([
            {
              id: healthEntry.id,
              name: healthEntry.name,
              date: healthEntry.date,
              duration_minutes: healthEntry.durationMinutes,
              calories_burned: healthEntry.caloriesBurned,
              created_at: healthEntry.createdAt,
              source_type: healthEntry.sourceType,
              synced_at: healthEntry.syncedAt,
            },
          ]);
        (mockDb.getFirstSync as jest.Mock).mockReturnValue({
          calories: 2400,
          goal_adjustment_calories: 0,
        });

        const totals = repo.findDailyCaloriesByDateRange('2026-04-07', '2026-04-08', '2026-04-08');
        const diaryTarget = getExerciseAdjustedCalorieTargetProgress(
          0,
          2400,
          getBurnTargetAdjustment(healthEntry, 2400, true, true),
          true,
          true,
          true
        ).adjustedBudget;
        const historyTarget = getExerciseAdjustedCalorieTargetProgress(
          0,
          2400,
          totals[1].caloriesBurned,
          true,
          true,
          true
        ).adjustedBudget;

        expect(historyTarget).toBe(expectedTarget);
        expect(historyTarget).toBe(diaryTarget);
        expect(totals[0].caloriesBurned).toBe(-200);
      } finally {
        jest.useRealTimers();
      }
    }
  );

  it('returns the earliest and latest burn dates', () => {
    (mockDb.getFirstSync as jest.Mock).mockReturnValue({
      start_date: '2026-04-01',
      end_date: '2026-04-30',
    });

    expect(repo.findDateBounds()).toEqual({
      startDate: '2026-04-01',
      endDate: '2026-04-30',
    });
  });

  it('deletes a burn entry by id', () => {
    repo.delete(mockEntry.id);
    expect(mockDb.runSync).toHaveBeenCalledWith(
      expect.stringContaining('DELETE FROM burn_entries'),
      [mockEntry.id]
    );
  });

  it('deletes other daily health sources without touching the replacement', () => {
    repo.deleteDailyHealthEntriesByDateExcept(
      '2026-04-08',
      'health-fitbit-via-health-connect-2026-04-08'
    );

    expect(mockDb.runSync).toHaveBeenCalledWith(expect.stringContaining("AND id LIKE 'health-%'"), [
      '2026-04-08',
      'health-fitbit-via-health-connect-2026-04-08',
    ]);
  });

  it('deletes all daily health sources when the replacement is empty', () => {
    repo.deleteDailyHealthEntriesByDateExcept('2026-04-08', null);

    expect(mockDb.runSync).toHaveBeenCalledWith(expect.not.stringContaining('AND id <> ?'), [
      '2026-04-08',
    ]);
  });

  it('stores and clears deleted health burn entry tombstones', () => {
    repo.markHealthEntryDeleted('health-google-fit-2026-04-08', '2026-04-08T13:00:00.000Z');
    repo.clearDeletedHealthEntry('health-google-fit-2026-04-08');

    expect(mockDb.runSync).toHaveBeenNthCalledWith(
      1,
      expect.stringContaining('INSERT OR REPLACE INTO deleted_health_burn_entries'),
      ['health-google-fit-2026-04-08', '2026-04-08T13:00:00.000Z']
    );
    expect(mockDb.runSync).toHaveBeenNthCalledWith(
      2,
      expect.stringContaining('DELETE FROM deleted_health_burn_entries'),
      ['health-google-fit-2026-04-08']
    );
  });

  it('checks whether a health burn entry was deleted', () => {
    (mockDb.getFirstSync as jest.Mock).mockReturnValue({ id: 'health-google-fit-2026-04-08' });

    expect(repo.isHealthEntryDeleted('health-google-fit-2026-04-08')).toBe(true);
    expect(mockDb.getFirstSync).toHaveBeenCalledWith(
      expect.stringContaining('SELECT id FROM deleted_health_burn_entries'),
      ['health-google-fit-2026-04-08']
    );
  });

  it('returns deleted health burn entry tombstones', () => {
    (mockDb.getAllSync as jest.Mock).mockReturnValue([
      {
        id: 'health-google-fit-2026-04-08',
        deleted_at: '2026-04-08T13:00:00.000Z',
      },
    ]);

    expect(repo.findAllDeletedHealthEntries()).toEqual([
      {
        id: 'health-google-fit-2026-04-08',
        deletedAt: '2026-04-08T13:00:00.000Z',
      },
    ]);
    expect(mockDb.getAllSync).toHaveBeenCalledWith(
      expect.stringContaining('SELECT id, deleted_at FROM deleted_health_burn_entries')
    );
  });
});
