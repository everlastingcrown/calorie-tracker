import type { SQLiteDatabase } from 'expo-sqlite';
import { ExportService, type ExportData } from '@/services/export/ExportService';
import { ImportService } from '@/services/import/ImportService';
import { BackupSerializer } from '../BackupSerializer';
import { FileTransport } from '../FileTransport';

jest.mock('@/services/export/ExportService', () => ({ ExportService: jest.fn() }));
jest.mock('@/services/import/ImportService', () => ({ ImportService: jest.fn() }));

const exportedAt = '2026-08-05T09:00:00.000Z';
const fixture: ExportData = {
  version: 9,
  exportedAt,
  foods: [
    {
      id: 'food-1',
      name: 'Custom porridge',
      caloriesPer100g: 143,
      proteinPer100g: 5.1,
      carbsPer100g: 21.4,
      fatPer100g: 4.2,
      quality: 'high',
      servingSizeG: 250,
      servingQuantity: 2,
      servingUnit: 'cup',
      servingDescription: '2 cups',
      servingWeightsG: { cup: 125, tbsp: 8 },
      servingSizes: [
        {
          grams: 250,
          quantity: 2,
          unit: 'cup',
          description: '2 cups',
          source: 'user',
          quality: 'high',
          confidence: 0.95,
        },
      ],
      barcode: '1234567890123',
      source: 'user',
      countryCode: 'GB',
      brandName: 'Home recipe',
      imageUrl: 'https://example.test/custom-food.jpg',
      license: 'CC-BY-4.0',
      sourceUpdatedAt: '2026-08-01T09:00:00.000Z',
      createdAt: '2026-08-01T08:00:00.000Z',
    },
  ],
  foodReferences: [
    {
      foodId: 'usda-apple',
      foodName: 'Apple',
      releaseVersion: '2026-08',
      datasetSource: 'usda',
      nutritionSignature: '[52,0.3,14,0.2]',
      databaseId: 'food-seed:2026-08',
      databaseName: 'Bundled offline food database (2026-08)',
      sourceType: 'bundled_seed',
      foodSource: 'usda',
      countryCode: 'US',
    },
  ],
  diaryEntries: [
    {
      id: 'diary-1',
      foodId: 'food-1',
      date: '2026-08-02',
      mealType: 'breakfast',
      quantityG: 250,
      servingQuantity: 2,
      servingUnit: 'cup',
      createdAt: '2026-08-02T07:30:00.000Z',
    },
  ],
  burnEntries: [
    {
      id: 'burn-1',
      name: 'Health Connect total calories',
      date: '2026-08-02',
      durationMinutes: 1440,
      caloriesBurned: 2250,
      createdAt: '2026-08-02T20:00:00.000Z',
      sourceType: 'synced_total_calories',
      syncedAt: '2026-08-02T20:05:00.000Z',
      sourceName: 'Health Connect',
      syncDetails: [
        {
          recordType: 'TotalCaloriesBurnedRecord',
          startTime: '2026-08-02T00:00:00.000Z',
          endTime: '2026-08-02T20:00:00.000Z',
          calories: 2250,
          source: 'com.example.health',
          modifiedAt: '2026-08-02T20:01:00.000Z',
          usedInImport: true,
        },
      ],
    },
  ],
  deletedHealthBurnEntries: [
    { id: 'health-google-fit-2026-08-01', deletedAt: '2026-08-02T10:00:00.000Z' },
  ],
  targets: [
    {
      id: 'target-1',
      calories: 1900,
      maintenanceCalories: 2400,
      goalAdjustmentCalories: -300,
      macroTargetMode: 'grams',
      macroApproach: 'bodyweight',
      macroEditorState: {
        locks: { protein: true, carbs: false, fat: true },
        lockedInputs: { protein: '2.25', carbs: '3', fat: '1' },
        chosenGrams: { protein: '180', carbs: '240', fat: '80' },
      },
      bodyWeightKg: 80,
      proteinGPerKg: 2.25,
      carbsGPerKg: 3,
      fatGPerKg: 1,
      macroProfile: 'standard',
      proteinG: 180,
      carbsG: 240,
      fatG: 80,
      proteinPercent: null,
      carbsPercent: null,
      fatPercent: null,
      effectiveFrom: '2026-08-01',
    },
  ],
  userProfile: {
    id: 'profile-1',
    preferredUnits: 'metric',
    dietaryPreferences: ['vegetarian'],
    bodyWeightKg: 80,
    createdAt: '2026-08-01T08:00:00.000Z',
    updatedAt: '2026-08-02T08:00:00.000Z',
  },
  mealCombos: [
    {
      id: 'combo-1',
      name: 'Breakfast',
      createdAt: '2026-08-01T08:00:00.000Z',
      updatedAt: '2026-08-02T08:00:00.000Z',
    },
  ],
  mealComboItems: [
    {
      id: 'item-1',
      comboId: 'combo-1',
      foodId: 'food-1',
      quantityG: 250,
      servingQuantity: 2,
      servingUnit: 'cup',
      sortOrder: 0,
    },
  ],
  appPreferences: {
    units: 'kcal',
    measurementSystem: 'metric',
    theme: 'dark',
    calorieSummaryMode: 'remaining',
    countryCode: 'GB',
    collapsedDiarySections: JSON.stringify(['snack']),
    hiddenDiarySections: JSON.stringify(['lunch']),
    showEatAgainSuggestions: 'false',
    increaseTargetForPositiveExercise: 'false',
    inAppNotificationsEnabled: 'false',
    datasetUpdateStrategy: 'manual',
    mealReminderEnabled: 'true',
    mealReminderTime: '07:45',
    preferredHealthSource: 'com.garmin.android.apps.connectmobile',
    mealTypeTimeBuckets: JSON.stringify([
      { startTime: '08:00', endTime: '11:00', mealType: 'breakfast' },
    ]),
    favoriteFoodIds: JSON.stringify(['missing-branded-food', 'food-1']),
    hiddenRecentFoodIds: JSON.stringify(['missing-seed-food']),
  },
};

describe('portable backup transport', () => {
  let states: Map<SQLiteDatabase, ExportData>;

  beforeEach(() => {
    states = new Map();
    (ExportService as jest.Mock).mockImplementation((db: SQLiteDatabase) => ({
      exportData: (timestamp: string) => ({ ...states.get(db)!, exportedAt: timestamp }),
    }));
    (ImportService as jest.Mock).mockImplementation((db: SQLiteDatabase) => ({
      parse: (json: string) => JSON.parse(json),
      importData: (data: ExportData) => {
        states.set(db, data);
        return {
          foodsImported: data.foods.length,
          diaryEntriesImported: data.diaryEntries.length,
          burnEntriesImported: data.burnEntries.length,
          deletedHealthBurnEntriesImported: data.deletedHealthBurnEntries.length,
          targetsImported: data.targets.length,
          userProfileImported: data.userProfile ? 1 : 0,
          mealCombosImported: data.mealCombos.length,
          mealComboItemsImported: data.mealComboItems.length,
        };
      },
    }));
  });

  it('round-trips app A JSON through app B byte-for-byte when metadata is fixed', () => {
    const appA = {} as SQLiteDatabase;
    const appB = {} as SQLiteDatabase;
    states.set(appA, fixture);

    const serializerA = new BackupSerializer(appA);
    const firstJson = serializerA.serialize(serializerA.createData(exportedAt));
    new BackupSerializer(appB).restoreJson(firstJson, 'overwrite');
    const serializerB = new BackupSerializer(appB);
    const secondJson = serializerB.serialize(serializerB.createData(exportedAt));

    expect(secondJson).toBe(firstJson);
    expect(JSON.parse(secondJson)).toMatchObject({
      foods: fixture.foods,
      burnEntries: fixture.burnEntries,
      deletedHealthBurnEntries: fixture.deletedHealthBurnEntries,
      targets: fixture.targets,
      mealComboItems: fixture.mealComboItems,
      appPreferences: fixture.appPreferences,
    });
  });

  it('moves canonical JSON unchanged through the file adapter', async () => {
    let contents = '';
    const file = {
      uri: 'file:///backup.json',
      text: async () => contents,
      write: (payload: string) => {
        contents = payload;
      },
    };
    const transport = new FileTransport(file);

    await transport.push('canonical-json', { existingReference: null, exportedAt });

    await expect(transport.locate()).resolves.toBe(file.uri);
    await expect(transport.pull(file.uri)).resolves.toBe('canonical-json');
  });
});
