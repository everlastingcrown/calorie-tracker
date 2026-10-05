import type { ExportData } from '@/services/export/ExportService';
import { buildGoogleDriveDiff } from '../GoogleDriveDiff';

function backup(overrides: Partial<ExportData> = {}): ExportData {
  return {
    exportedAt: '2026-08-21T00:00:00.000Z',
    version: 9,
    foods: [],
    foodReferences: [],
    diaryEntries: [],
    burnEntries: [],
    deletedHealthBurnEntries: [],
    targets: [],
    userProfile: null,
    mealCombos: [],
    mealComboItems: [],
    appPreferences: {},
    ...overrides,
  };
}

describe('buildGoogleDriveDiff', () => {
  it('marks records that exist only on this device or Drive', () => {
    const local = backup({
      diaryEntries: [{ id: 'local-entry', foodId: 'food-1', date: '2026-08-20' } as never],
    });
    const remote = backup({
      diaryEntries: [{ id: 'drive-entry', foodId: 'food-2', date: '2026-08-21' } as never],
    });

    const diary = buildGoogleDriveDiff(local, remote).find(
      (difference) => difference.label === 'Diary entries'
    );

    expect(diary).toMatchObject({ localCount: 1, remoteCount: 1, changedCount: 2 });
    expect(diary?.records).toEqual([
      { id: 'drive-entry', label: 'drive-entry', status: 'remote_only', fields: [] },
      { id: 'local-entry', label: 'local-entry', status: 'local_only', fields: [] },
    ]);
  });

  it('lists only changed fields with this-device and Drive values', () => {
    const local = backup({
      burnEntries: [
        {
          id: 'burn-1',
          name: 'Run',
          date: '2026-08-21',
          durationMinutes: 30,
          caloriesBurned: 250,
          createdAt: '2026-08-21T08:00:00.000Z',
        },
      ],
    });
    const remote = backup({
      burnEntries: [
        {
          ...local.burnEntries[0],
          durationMinutes: 45,
          caloriesBurned: 400,
        },
      ],
    });

    const burn = buildGoogleDriveDiff(local, remote).find(
      (difference) => difference.label === 'Burn entries'
    );

    expect(burn?.records).toEqual([
      {
        id: 'burn-1',
        label: 'burn-1',
        status: 'changed',
        fields: [
          { field: 'caloriesBurned', localValue: '250', remoteValue: '400' },
          { field: 'durationMinutes', localValue: '30', remoteValue: '45' },
        ],
      },
    ]);
  });

  it('diffs saved-meal items, targets, profile, and app preferences by record', () => {
    const local = backup({
      mealComboItems: [
        { id: 'item-1', comboId: 'meal-1', foodId: 'food-1', quantityG: 100, sortOrder: 0 },
      ],
      targets: [
        {
          id: 'target-1',
          calories: 2000,
          proteinG: 100,
          carbsG: 200,
          fatG: 60,
          effectiveFrom: '2026-08-21',
        },
      ],
      userProfile: {
        id: 'profile-1',
        preferredUnits: 'metric',
        dietaryPreferences: [],
        createdAt: '2026-08-20T00:00:00.000Z',
        updatedAt: '2026-08-20T00:00:00.000Z',
      },
      appPreferences: { theme: 'dark' },
    });
    const remote = backup({
      mealComboItems: [{ ...local.mealComboItems[0], quantityG: 150 }],
      targets: [{ ...local.targets[0], calories: 2200 }],
      userProfile: { ...local.userProfile!, preferredUnits: 'imperial' },
      appPreferences: { theme: 'light' },
    });

    const diff = buildGoogleDriveDiff(local, remote);

    expect(diff.find((item) => item.label === 'Saved meals')?.records[0]).toMatchObject({
      id: 'item:item-1',
      fields: [{ field: 'quantityG', localValue: '100', remoteValue: '150' }],
    });
    expect(diff.find((item) => item.label === 'Calorie targets')?.records[0]).toMatchObject({
      id: 'target-1',
      fields: [{ field: 'calories', localValue: '2000', remoteValue: '2200' }],
    });
    expect(diff.find((item) => item.label === 'Settings')?.records).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: 'app-preferences' }),
        expect.objectContaining({ id: 'profile:profile-1' }),
      ])
    );
  });
});

it('shows food release and nutrition changes in the conflict model', () => {
  const reference = {
    foodId: 'apple',
    foodName: 'Apple',
    databaseId: 'seed',
    databaseName: 'Offline foods',
    sourceType: 'bundled_seed' as const,
    foodSource: 'usda' as const,
    countryCode: 'US',
    releaseVersion: 'old',
    nutritionSignature: '[52,0.3,14,0.2]',
  };
  const local = { ...backup(), foodReferences: [reference] };
  const remote = {
    ...backup(),
    foodReferences: [
      { ...reference, releaseVersion: 'new', nutritionSignature: '[80,0.3,14,0.2]' },
    ],
  };
  expect(buildGoogleDriveDiff(local, remote)).toEqual(
    expect.arrayContaining([
      expect.objectContaining({
        label: 'Referenced foods',
        changedCount: 1,
        records: [
          expect.objectContaining({
            label: 'Apple',
            fields: expect.arrayContaining([
              expect.objectContaining({ field: 'releaseVersion' }),
              expect.objectContaining({ field: 'nutritionSignature' }),
            ]),
          }),
        ],
      }),
    ])
  );
});
