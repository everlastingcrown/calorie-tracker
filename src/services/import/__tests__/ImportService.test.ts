import type { SQLiteDatabase } from 'expo-sqlite';
import type { Target } from '@/types';
import { BurnRepository } from '@/db/repositories/BurnRepository';
import { ImportService, MissingFoodSourcesError, MergeImportError } from '../ImportService';

const mockDb = {
  execSync: jest.fn(),
  getFirstSync: jest.fn(),
  getAllSync: jest.fn(),
  runSync: jest.fn(),
  withTransactionSync: jest.fn((fn: () => void) => fn()),
} as unknown as SQLiteDatabase;

const validV2Backup = {
  exportedAt: '2026-05-15T10:00:00.000Z',
  version: 8,
  foods: [
    {
      id: 'food-1',
      name: 'Chicken Breast',
      caloriesPer100g: 165,
      proteinPer100g: 31,
      carbsPer100g: 0,
      fatPer100g: 3.6,
      servingSizeG: 100,
      barcode: null,
      source: 'user',
      createdAt: '2026-05-01T00:00:00.000Z',
    },
  ],
  diaryEntries: [
    {
      id: 'entry-1',
      foodId: 'food-1',
      date: '2026-05-01',
      mealType: 'lunch',
      quantityG: 200,
      createdAt: '2026-05-01T12:00:00.000Z',
    },
  ],
  burnEntries: [
    {
      id: 'burn-1',
      name: 'Walking',
      date: '2026-05-01',
      durationMinutes: 45,
      caloriesBurned: 160,
      createdAt: '2026-05-01T18:00:00.000Z',
    },
  ],
  targets: [
    {
      id: 'target-1',
      calories: 2000,
      macroProfile: 'standard',
      proteinGPerKg: null,
      carbsGPerKg: null,
      fatGPerKg: null,
      proteinG: null,
      carbsG: null,
      fatG: null,
      effectiveFrom: '2026-01-01',
    },
  ],
  userProfile: {
    id: 'profile-1',
    // Legacy v1/v2 exports may contain this field; targets remain authoritative.
    calorieTarget: 2000,
    preferredUnits: 'metric',
    dietaryPreferences: [],
    bodyWeightKg: 80,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-05-01T00:00:00.000Z',
  },
  mealCombos: [
    {
      id: 'combo-1',
      name: 'My Breakfast',
      createdAt: '2026-05-01T00:00:00.000Z',
      updatedAt: '2026-05-01T00:00:00.000Z',
    },
  ],
  mealComboItems: [
    {
      id: 'item-1',
      comboId: 'combo-1',
      foodId: 'food-1',
      quantityG: 150,
      sortOrder: 0,
    },
  ],
  appPreferences: {
    units: 'metric',
    theme: 'dark',
    calorieSummaryMode: 'remaining',
    datasetUpdateStrategy: 'manual',
    countryCode: 'GB',
    hiddenDiarySections: JSON.stringify(['lunch']),
    showEatAgainSuggestions: 'false',
    increaseTargetForPositiveExercise: 'false',
    reduceTargetForNegativeExercise: 'true',
    inAppNotificationsEnabled: 'false',
    mealReminderEnabled: 'true',
    mealReminderTime: '07:45',
    preferredHealthSource: 'com.garmin.android.apps.connectmobile',
    mealTypeTimeBuckets: JSON.stringify([
      { startTime: '08:00', endTime: '11:00', mealType: 'breakfast' },
    ]),
    favoriteFoodIds: JSON.stringify(['missing-branded-food', 'food-1']),
    hiddenRecentFoodIds: JSON.stringify(['missing-seed-food']),
    calorieTargetCalculatorDraft: JSON.stringify({ age: '35', weight: '80' }),
    accessToken: 'must-not-restore',
    providerStatus: 'connected',
    scheduledNotificationIdentifier: 'daily-meal-reminder',
  },
};

const validV1Backup = {
  exportedAt: '2026-05-01T10:00:00.000Z',
  version: 8,
  foods: validV2Backup.foods,
  diaryEntries: validV2Backup.diaryEntries,
  targets: validV2Backup.targets,
  userProfile: validV2Backup.userProfile,
};

describe('ImportService', () => {
  let service: ImportService;

  beforeEach(() => {
    jest.resetAllMocks();
    (mockDb.getAllSync as jest.Mock).mockReturnValue([]);
    (mockDb.withTransactionSync as jest.Mock).mockImplementation((fn: () => void) => fn());
    service = new ImportService(mockDb);
  });

  describe('parse', () => {
    it('accepts the current backup version', () => {
      const raw = service.parse(JSON.stringify(validV2Backup));
      expect(raw.version).toBe(8);
    });

    it('preserves bodyweight macro approach fields', () => {
      const bodyweightTarget = {
        ...validV2Backup.targets[0],
        macroApproach: 'bodyweight',
        macroEditorState: {
          locks: { protein: false, carbs: true, fat: true },
          lockedInputs: { protein: '1.6', carbs: '0.44', fat: '1.9' },
          chosenGrams: { protein: '120', carbs: '35', fat: '152' },
        },
        bodyWeightKg: 80,
        proteinGPerKg: 1.6,
        carbsGPerKg: 0.44,
        fatGPerKg: 1.9,
        macroProfile: 'keto',
        proteinG: 128,
        carbsG: 35,
        fatG: 152,
      };
      const raw = service.parse(JSON.stringify({ ...validV2Backup, targets: [bodyweightTarget] }));
      expect(raw.targets).toEqual([
        expect.objectContaining({
          macroApproach: 'bodyweight',
          macroEditorState: expect.objectContaining({
            locks: { protein: false, carbs: true, fat: true },
          }),
          bodyWeightKg: 80,
          proteinGPerKg: 1.6,
          carbsGPerKg: 0.44,
          fatGPerKg: 1.9,
          carbsG: 35,
        }),
      ]);
    });

    it('accepts a bodyweight macro reduced to zero grams', () => {
      const target = {
        ...validV2Backup.targets[0],
        macroApproach: 'bodyweight',
        bodyWeightKg: 80,
        carbsG: 0,
      };
      expect(() =>
        service.parse(JSON.stringify({ ...validV2Backup, targets: [target] }))
      ).not.toThrow();
    });

    it.each(['grams', 'percentage', 'none'] as const)(
      'preserves the %s macro approach',
      (macroApproach) => {
        const target = {
          ...validV2Backup.targets[0],
          macroApproach,
          macroProfile: macroApproach === 'none' ? 'standard' : 'custom',
          macroTargetMode: macroApproach === 'percentage' ? 'percentage' : 'grams',
          proteinG: macroApproach === 'none' ? null : 150,
          carbsG: macroApproach === 'none' ? null : 200,
          fatG: macroApproach === 'none' ? null : 67,
          proteinPercent: macroApproach === 'percentage' ? 30 : null,
          carbsPercent: macroApproach === 'percentage' ? 40 : null,
          fatPercent: macroApproach === 'percentage' ? 30 : null,
        };
        const raw = service.parse(JSON.stringify({ ...validV2Backup, targets: [target] }));
        expect((raw.targets as Target[])[0].macroApproach).toBe(macroApproach);
      }
    );

    it.each([1, 2, 3, 4, 5, 6])(
      'rejects deprecated v%s backups with a start-fresh message',
      (version) => {
        expect(() => service.parse(JSON.stringify({ ...validV2Backup, version }))).toThrow(
          /deprecated.*start fresh/i
        );
      }
    );

    it.each(['synced_active_calories', 'synced_total_calories'] as const)(
      'accepts finite nonnegative duration for %s snapshots',
      (sourceType) => {
        for (const durationMinutes of [0, 0.25, 45]) {
          const burn = { ...validV2Backup.burnEntries[0], sourceType, durationMinutes };
          const raw = service.parse(JSON.stringify({ ...validV2Backup, burnEntries: [burn] }));
          expect(service.importData(raw, 'merge').burnEntriesImported).toBe(1);
        }
      }
    );

    it.each(['manual', undefined, 'synced_unknown'])(
      'rejects zero duration for source %s',
      (sourceType) => {
        const burn = { ...validV2Backup.burnEntries[0], sourceType, durationMinutes: 0 };
        const raw = service.parse(JSON.stringify({ ...validV2Backup, burnEntries: [burn] }));
        expect(() => service.importData(raw, 'merge')).toThrow('Invalid burn entry');
      }
    );

    it.each(['synced_active_calories', 'synced_total_calories', 'manual', undefined])(
      'rejects invalid durations for source %s',
      (sourceType) => {
        for (const durationMinutes of [-1, NaN, Infinity, -Infinity, '0', null]) {
          const burn = { ...validV2Backup.burnEntries[0], sourceType, durationMinutes };
          const raw = service.parse(JSON.stringify({ ...validV2Backup, burnEntries: [burn] }));
          expect(() => service.importData(raw, 'merge')).toThrow('Invalid burn entry');
        }
      }
    );

    it('throws on invalid JSON', () => {
      expect(() => service.parse('not json')).toThrow('not valid JSON');
    });

    it('throws on missing version field', () => {
      expect(() => service.parse('{"foods":[]}')).toThrow(
        'Not a valid calorie-tracker backup file'
      );
    });

    it('throws on unsupported version', () => {
      expect(() => service.parse(JSON.stringify({ ...validV2Backup, version: 99 }))).toThrow(
        /deprecated.*start fresh/i
      );
    });
  });

  it('parses and preserves negative synced health offsets', () => {
    const backup = {
      ...validV2Backup,
      burnEntries: [
        {
          ...validV2Backup.burnEntries[0],
          sourceType: 'synced_active_calories',
          sourceName: 'Apple Health',
          caloriesBurned: -200,
        },
      ],
    };

    expect(service.parse(JSON.stringify(backup)).burnEntries).toEqual([
      expect.objectContaining({
        sourceType: 'synced_active_calories',
        sourceName: 'Apple Health',
        caloriesBurned: -200,
      }),
    ]);
  });

  describe('importData — overwrite mode', () => {
    it('wraps clear and inserts in a transaction', () => {
      const raw = service.parse(JSON.stringify(validV2Backup));
      service.importData(raw, 'overwrite');
      expect(mockDb.withTransactionSync).toHaveBeenCalledTimes(1);
    });

    it('clears all tables then inserts records', () => {
      const raw = service.parse(JSON.stringify(validV2Backup));
      const result = service.importData(raw, 'overwrite');

      expect(mockDb.runSync).toHaveBeenCalledWith(
        expect.stringContaining('DELETE FROM meal_combo_items')
      );
      expect(mockDb.runSync).toHaveBeenCalledWith(
        expect.stringContaining('DELETE FROM diary_entries')
      );
      expect(mockDb.runSync).toHaveBeenCalledWith(
        expect.stringContaining('DELETE FROM burn_entries')
      );
      expect(mockDb.runSync).toHaveBeenCalledWith(expect.stringContaining('DELETE FROM foods'));

      expect(result.foodsImported).toBe(1);
      expect(result.diaryEntriesImported).toBe(1);
      expect(result.burnEntriesImported).toBe(1);
      expect(result.targetsImported).toBe(1);
      expect(result.userProfileImported).toBe(1);
      expect(result.mealCombosImported).toBe(1);
      expect(result.mealComboItemsImported).toBe(1);
    });

    it('returns zero counts when backup is empty', () => {
      const empty = { version: 8, exportedAt: new Date().toISOString() };
      const raw = service.parse(JSON.stringify(empty));
      const result = service.importData(raw, 'overwrite');

      expect(result.foodsImported).toBe(0);
      expect(result.diaryEntriesImported).toBe(0);
      expect(result.burnEntriesImported).toBe(0);
      expect(result.targetsImported).toBe(0);
      expect(result.mealCombosImported).toBe(0);
    });

    it('restores nullable quick-add macros through the portable food contract', () => {
      const quickAddFood = {
        ...validV2Backup.foods[0],
        id: 'quick-add-food',
        source: 'quick_add',
        proteinPer100g: 12.5,
        carbsPer100g: null,
        fatPer100g: 4.25,
      };
      const raw = service.parse(
        JSON.stringify({
          ...validV2Backup,
          foods: [quickAddFood],
          diaryEntries: [],
          mealComboItems: [],
          foodReferences: [],
        })
      );

      service.importData(raw, 'merge');

      const foodInsert = (mockDb.runSync as jest.Mock).mock.calls.find(([sql]) =>
        String(sql).includes('INSERT INTO foods')
      );
      expect(foodInsert?.[1].slice(3, 9)).toEqual([12.5, 0, 4.25, 12.5, null, 4.25]);
    });

    it('preserves installed database foods while replacing current portable data', () => {
      const raw = service.parse(
        JSON.stringify({
          ...validV2Backup,
          version: 8,
          foodReferences: [],
        })
      );

      service.importData(raw, 'overwrite');

      expect(mockDb.runSync).toHaveBeenCalledWith(
        "DELETE FROM foods WHERE source IN ('user', 'quick_add')"
      );
      expect(mockDb.runSync).not.toHaveBeenCalledWith('DELETE FROM foods');
      expect(mockDb.runSync).toHaveBeenCalledWith('DELETE FROM deleted_health_burn_entries');
    });

    it('round-trips every persisted user-owned field and health deletion tombstone', () => {
      const tombstones = new Map<string, string>();
      (mockDb.runSync as jest.Mock).mockImplementation((sql: string, params?: unknown[]) => {
        if (sql.includes('INSERT OR REPLACE INTO deleted_health_burn_entries')) {
          tombstones.set(params?.[0] as string, params?.[1] as string);
        } else if (sql.includes('DELETE FROM deleted_health_burn_entries WHERE id')) {
          tombstones.delete(params?.[0] as string);
        } else if (sql === 'DELETE FROM deleted_health_burn_entries') {
          tombstones.clear();
        }
      });
      (mockDb.getFirstSync as jest.Mock).mockImplementation((sql: string, params?: unknown[]) =>
        sql.includes('SELECT id FROM deleted_health_burn_entries') &&
        tombstones.has(params?.[0] as string)
          ? { id: params?.[0] }
          : null
      );
      const food = {
        ...validV2Backup.foods[0],
        quality: 'high',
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
        countryCode: 'GB',
        brandName: 'Home recipe',
        imageUrl: 'https://example.test/custom-food.jpg',
        license: 'CC-BY-4.0',
        sourceUpdatedAt: '2026-05-02T08:30:00.000Z',
      };
      const burnEntry = {
        ...validV2Backup.burnEntries[0],
        sourceType: 'synced_total_calories',
        syncedAt: '2026-05-01T19:00:00.000Z',
        sourceName: 'Health Connect',
        syncDetails: [
          {
            recordType: 'TotalCaloriesBurnedRecord',
            startTime: '2026-05-01T00:00:00.000Z',
            endTime: '2026-05-01T18:30:00.000Z',
            calories: 2160,
            source: 'com.example.health',
            modifiedAt: '2026-05-01T18:45:00.000Z',
            usedInImport: true,
          },
        ],
      };
      const target = {
        ...validV2Backup.targets[0],
        baseCalories: 2200,
        activityLevel: 'active',
        weightGoal: 'lose',
        weeklyRateKg: 0.25,
        maintenanceCalories: 2450,
        goalAdjustmentCalories: -350,
      };
      const deletedHealthBurnEntry = {
        id: 'health-connect-deleted-2026-04-30',
        deletedAt: '2026-05-01T20:00:00.000Z',
      };
      const raw = service.parse(
        JSON.stringify({
          ...validV2Backup,
          version: 8,
          foods: [food],
          diaryEntries: [],
          mealComboItems: [],
          burnEntries: [burnEntry],
          deletedHealthBurnEntries: [deletedHealthBurnEntry],
          targets: [target],
          foodReferences: [],
        })
      );

      const result = service.importData(raw, 'overwrite');

      expect(mockDb.runSync).toHaveBeenCalledWith(expect.stringContaining('INSERT INTO foods'), [
        food.id,
        food.name,
        food.caloriesPer100g,
        food.proteinPer100g,
        food.carbsPer100g,
        food.fatPer100g,
        null,
        null,
        null,
        food.quality,
        food.servingSizeG,
        food.servingQuantity,
        food.servingUnit,
        food.servingDescription,
        JSON.stringify(food.servingWeightsG),
        JSON.stringify(food.servingSizes),
        food.barcode,
        food.source,
        food.countryCode,
        food.brandName,
        food.imageUrl,
        food.license,
        food.sourceUpdatedAt,
        food.createdAt,
      ]);
      expect(mockDb.runSync).toHaveBeenCalledWith(
        expect.stringContaining('INSERT INTO burn_entries'),
        [
          burnEntry.id,
          burnEntry.name,
          burnEntry.date,
          burnEntry.durationMinutes,
          burnEntry.caloriesBurned,
          burnEntry.createdAt,
          burnEntry.sourceType,
          burnEntry.syncedAt,
          burnEntry.sourceName,
          JSON.stringify(burnEntry.syncDetails),
        ]
      );
      expect(mockDb.runSync).toHaveBeenCalledWith(expect.stringContaining('INSERT INTO targets'), [
        target.id,
        target.calories,
        target.baseCalories,
        target.activityLevel,
        target.weightGoal,
        target.weeklyRateKg,
        target.maintenanceCalories,
        target.goalAdjustmentCalories,
        'grams',
        target.macroProfile,
        'percentage',
        null,
        null,
        target.proteinGPerKg ?? null,
        target.carbsGPerKg ?? null,
        target.fatGPerKg ?? null,
        target.proteinG,
        target.carbsG,
        target.fatG,
        null,
        null,
        null,
        target.effectiveFrom,
      ]);
      expect(mockDb.runSync).toHaveBeenCalledWith(expect.stringContaining('app_preferences'), [
        'datasetUpdateStrategy',
        'manual',
        expect.any(String),
      ]);
      expect(result.deletedHealthBurnEntriesImported).toBe(1);
      expect(new BurnRepository(mockDb).isHealthEntryDeleted(deletedHealthBurnEntry.id)).toBe(true);
    });

    it.each(['auto', 'notify', 'manual'])(
      'restores dataset strategy %s',
      (datasetUpdateStrategy) => {
        const raw = service.parse(
          JSON.stringify({ ...validV2Backup, appPreferences: { datasetUpdateStrategy } })
        );
        service.importData(raw, 'merge');
        expect(mockDb.runSync).toHaveBeenCalledWith(expect.stringContaining('app_preferences'), [
          'datasetUpdateStrategy',
          datasetUpdateStrategy,
          expect.any(String),
        ]);
      }
    );

    it('rejects unsupported dataset strategy before changing local data', () => {
      const raw = service.parse(
        JSON.stringify({ ...validV2Backup, appPreferences: { datasetUpdateStrategy: 'sometimes' } })
      );
      expect(() => service.importData(raw, 'merge')).toThrow();
      expect(mockDb.runSync).not.toHaveBeenCalled();
    });

    it('fails before the transaction when a referenced branded database is missing', () => {
      const raw = service.parse(
        JSON.stringify({
          ...validV2Backup,
          version: 8,
          foods: [],
          diaryEntries: [{ ...validV2Backup.diaryEntries[0], foodId: 'off-gb-123' }],
          mealComboItems: [],
          foodReferences: [
            {
              foodId: 'off-gb-123',
              databaseId: 'off-gb-2026',
              databaseName: 'United Kingdom',
              sourceType: 'branded_database',
              foodSource: 'branded_database',
              countryCode: 'GB',
            },
          ],
        })
      );

      expect(() => service.importData(raw, 'overwrite')).toThrow(MissingFoodSourcesError);
      expect(mockDb.withTransactionSync).not.toHaveBeenCalled();
      expect(mockDb.runSync).not.toHaveBeenCalled();
    });

    it('restores references after the required database food is present locally', () => {
      (mockDb.getAllSync as jest.Mock).mockReturnValue([
        {
          id: 'usda-123',
          name: 'Apple',
          calories_per_100g: 52,
          protein_per_100g: 0.3,
          carbs_per_100g: 14,
          fat_per_100g: 0.2,
          quality: 'high',
          serving_size_g: 100,
          serving_quantity: 100,
          serving_unit: 'g',
          serving_description: null,
          serving_weights_g: null,
          serving_sizes: null,
          barcode: null,
          source: 'usda',
          country_code: 'US',
          brand_name: null,
          image_url: null,
          license: null,
          source_updated_at: null,
          created_at: '2026-01-01T00:00:00.000Z',
        },
      ]);
      const raw = service.parse(
        JSON.stringify({
          ...validV2Backup,
          version: 8,
          foods: [],
          diaryEntries: [{ ...validV2Backup.diaryEntries[0], foodId: 'usda-123' }],
          mealComboItems: [],
          foodReferences: [
            {
              foodId: 'usda-123',
              databaseId: 'food-seed:seed-2026-08',
              databaseName: 'Bundled offline food database (seed-2026-08)',
              sourceType: 'bundled_seed',
              foodSource: 'usda',
              countryCode: 'US',
            },
          ],
        })
      );

      expect(() => service.importData(raw, 'overwrite')).toThrow(MissingFoodSourcesError);
      const result = service.importData(raw, 'overwrite', 'use_installed');

      expect(result.diaryEntriesImported).toBe(1);
      expect(mockDb.withTransactionSync).toHaveBeenCalledTimes(1);
    });

    it('restores user-facing app preferences', () => {
      const raw = service.parse(JSON.stringify(validV2Backup));
      service.importData(raw, 'overwrite');

      expect(mockDb.runSync).toHaveBeenCalledWith(
        expect.stringContaining('INSERT INTO app_preferences'),
        ['theme', 'dark', expect.any(String)]
      );
      expect(mockDb.runSync).toHaveBeenCalledWith(
        expect.stringContaining('INSERT INTO app_preferences'),
        ['calorieSummaryMode', 'remaining', expect.any(String)]
      );
      expect(mockDb.runSync).toHaveBeenCalledWith(
        expect.stringContaining('INSERT INTO app_preferences'),
        ['mealReminderEnabled', 'true', expect.any(String)]
      );
      expect(mockDb.runSync).toHaveBeenCalledWith(
        expect.stringContaining('INSERT INTO app_preferences'),
        ['inAppNotificationsEnabled', 'false', expect.any(String)]
      );
      expect(mockDb.runSync).toHaveBeenCalledWith(
        expect.stringContaining('INSERT INTO app_preferences'),
        ['mealReminderTime', '07:45', expect.any(String)]
      );
      expect(mockDb.runSync).toHaveBeenCalledWith(
        expect.stringContaining('INSERT INTO app_preferences'),
        ['preferredHealthSource', 'com.garmin.android.apps.connectmobile', expect.any(String)]
      );
      expect(mockDb.runSync).toHaveBeenCalledWith(
        expect.stringContaining('INSERT INTO app_preferences'),
        ['hiddenDiarySections', JSON.stringify(['lunch']), expect.any(String)]
      );
      expect(mockDb.runSync).toHaveBeenCalledWith(
        expect.stringContaining('INSERT INTO app_preferences'),
        ['showEatAgainSuggestions', 'false', expect.any(String)]
      );
      expect(mockDb.runSync).toHaveBeenCalledWith(
        expect.stringContaining('INSERT INTO app_preferences'),
        ['increaseTargetForPositiveExercise', 'false', expect.any(String)]
      );
      expect(mockDb.runSync).toHaveBeenCalledWith(
        expect.stringContaining('INSERT INTO app_preferences'),
        ['reduceTargetForNegativeExercise', 'true', expect.any(String)]
      );
      expect(mockDb.runSync).toHaveBeenCalledWith(
        expect.stringContaining('INSERT INTO app_preferences'),
        ['favoriteFoodIds', JSON.stringify(['missing-branded-food', 'food-1']), expect.any(String)]
      );
      expect(mockDb.runSync).toHaveBeenCalledWith(
        expect.stringContaining('INSERT INTO app_preferences'),
        ['hiddenRecentFoodIds', JSON.stringify(['missing-seed-food']), expect.any(String)]
      );
      expect(mockDb.runSync).not.toHaveBeenCalledWith(
        expect.stringContaining('INSERT INTO app_preferences'),
        ['accessToken', expect.anything(), expect.any(String)]
      );
      expect(mockDb.runSync).not.toHaveBeenCalledWith(
        expect.stringContaining('INSERT INTO app_preferences'),
        ['providerStatus', expect.anything(), expect.any(String)]
      );
      expect(mockDb.runSync).not.toHaveBeenCalledWith(
        expect.stringContaining('INSERT INTO app_preferences'),
        ['calorieTargetCalculatorDraft', expect.anything(), expect.any(String)]
      );
      expect(mockDb.runSync).not.toHaveBeenCalledWith(
        expect.stringContaining('INSERT INTO app_preferences'),
        ['scheduledNotificationIdentifier', expect.anything(), expect.any(String)]
      );
    });

    it('leaves food-list preferences unchanged when an older backup omits them', () => {
      const {
        favoriteFoodIds: _favorites,
        hiddenRecentFoodIds: _hidden,
        ...legacyPreferences
      } = validV2Backup.appPreferences;
      const raw = service.parse(
        JSON.stringify({ ...validV2Backup, appPreferences: legacyPreferences })
      );

      service.importData(raw, 'overwrite');

      expect(mockDb.runSync).not.toHaveBeenCalledWith(
        expect.stringContaining('INSERT INTO app_preferences'),
        ['favoriteFoodIds', expect.anything(), expect.any(String)]
      );
      expect(mockDb.runSync).not.toHaveBeenCalledWith(
        expect.stringContaining('INSERT INTO app_preferences'),
        ['hiddenRecentFoodIds', expect.anything(), expect.any(String)]
      );
    });

    it('rejects malformed portable reminder, health-source, meal-bucket, or food-list preferences', () => {
      for (const appPreferences of [
        { calorieSummaryMode: 'unknown' },
        { inAppNotificationsEnabled: 'yes' },
        { mealReminderEnabled: 'yes' },
        { mealReminderTime: '25:00' },
        { preferredHealthSource: 'unknown_provider' },
        { showEatAgainSuggestions: 'sometimes' },
        { hiddenDiarySections: JSON.stringify(['lunch', 'unknown']) },
        {
          mealTypeTimeBuckets: JSON.stringify([
            { startTime: '18:00', endTime: '17:00', mealType: 'dinner' },
          ]),
        },
        { favoriteFoodIds: 'not-json' },
        { hiddenRecentFoodIds: JSON.stringify(['valid-id', 42]) },
      ]) {
        const raw = service.parse(JSON.stringify({ ...validV2Backup, appPreferences }));
        expect(() => service.importData(raw, 'overwrite')).toThrow('Invalid app preference');
      }
    });

    it('restores Saved Meals and Quick Add diary visibility preferences', () => {
      const hiddenDiarySections = JSON.stringify(['saved_meals', 'quick_add_foods']);
      const raw = service.parse(
        JSON.stringify({
          ...validV2Backup,
          appPreferences: { hiddenDiarySections },
        })
      );

      service.importData(raw, 'overwrite');

      expect(mockDb.runSync).toHaveBeenCalledWith(
        expect.stringContaining('INSERT INTO app_preferences'),
        ['hiddenDiarySections', hiddenDiarySections, expect.any(String)]
      );
    });

    it('clears a legacy provider backup preference to the all-sources default', () => {
      const raw = service.parse(
        JSON.stringify({
          ...validV2Backup,
          appPreferences: { preferredHealthSource: 'google_fit' },
        })
      );

      service.importData(raw, 'overwrite');

      expect(mockDb.runSync).toHaveBeenCalledWith(
        expect.stringContaining('INSERT INTO app_preferences'),
        ['preferredHealthSource', null, expect.any(String)]
      );
    });

    it('propagates a mid-restore database failure so SQLite rolls back the overwrite', () => {
      let serializedDatabase = 'pre-sync-database';
      (mockDb.withTransactionSync as jest.Mock).mockImplementation((fn: () => void) => {
        const snapshot = serializedDatabase;
        try {
          fn();
        } catch (error) {
          serializedDatabase = snapshot;
          throw error;
        }
      });
      (mockDb.runSync as jest.Mock).mockImplementation((sql: string) => {
        serializedDatabase += `|${sql}`;
        if (sql.includes('INSERT INTO diary_entries')) {
          throw new Error('forced write failure');
        }
      });
      const raw = service.parse(JSON.stringify(validV2Backup));

      expect(() => service.importData(raw, 'overwrite')).toThrow(
        'Could not save diary entry. Please try again.'
      );
      expect(mockDb.withTransactionSync).toHaveBeenCalledTimes(1);
      expect(serializedDatabase).toBe('pre-sync-database');
      expect(mockDb.runSync).not.toHaveBeenCalledWith(
        expect.stringContaining('INSERT INTO burn_entries'),
        expect.anything()
      );
    });
  });

  describe('importData — merge mode', () => {
    it('does not clear tables and wraps the merge in a transaction', () => {
      const raw = service.parse(JSON.stringify(validV2Backup));
      service.importData(raw, 'merge');

      const deleteCalls = (mockDb.runSync as jest.Mock).mock.calls.filter(
        (call: unknown[]) =>
          typeof call[0] === 'string' && (call[0] as string).startsWith('DELETE FROM')
      );
      expect(deleteCalls).toHaveLength(0);
      expect(mockDb.withTransactionSync).toHaveBeenCalledTimes(1);
    });

    it('skips records that throw on insert (duplicate IDs)', () => {
      (mockDb.runSync as jest.Mock).mockImplementation((sql: string) => {
        if (typeof sql === 'string' && sql.includes('INSERT INTO foods')) {
          throw new Error('UNIQUE constraint failed: foods.id');
        }
      });

      const raw = service.parse(JSON.stringify(validV2Backup));
      const result = service.importData(raw, 'merge');
      expect(result.foodsImported).toBe(0);
      expect(result.duplicateIdsSkipped).toBe(1);
      expect(result.diaryEntriesImported).toBe(1);
    });
  });

  describe('merge failure details', () => {
    it.each([
      ['foods', 'food', 'disk full'],
      ['diary_entries', 'diary entry', 'attempt to write a readonly database'],
      ['meal_combo_items', 'saved meal item', 'FOREIGN KEY constraint failed'],
      ['burn_entries', 'burn entry', 'disk I/O error'],
      ['targets', 'calorie target', 'UNIQUE constraint failed: targets.effective_from'],
      ['user_profiles', 'user profile', 'write failed'],
      ['app_preferences', 'app preference', 'write failed'],
      ['meal_combos', 'saved meal', 'write failed'],
    ])('surfaces %s failures with context', (table, entity, reason) => {
      (mockDb.runSync as jest.Mock).mockImplementation((sql: string) => {
        if (sql.includes(`INSERT INTO ${table}`)) throw new Error(reason);
      });
      try {
        service.importData(validV2Backup, 'merge');
        throw new Error('Expected merge to fail');
      } catch (error) {
        expect(error).toBeInstanceOf(MergeImportError);
        expect((error as Error).message).toContain(`Could not merge ${entity}`);
        expect((error as Error).message).toContain(reason);
        expect((error as Error).message).toContain('No changes were saved');
      }
    });

    it.each([
      'foods',
      'diary_entries',
      'burn_entries',
      'targets',
      'meal_combos',
      'meal_combo_items',
    ])('skips only primary-key conflicts for %s, including native error prefixes', (table) => {
      (mockDb.runSync as jest.Mock).mockImplementation((sql: string) => {
        if (sql.includes(`INSERT INTO ${table}`)) {
          throw new Error(`Call to function failed: UNIQUE constraint failed: ${table}.id`);
        }
      });
      expect(service.importData(validV2Backup, 'merge').duplicateIdsSkipped).toBe(1);
    });

    it('does not suppress an ID constraint from another table or a composite unique constraint', () => {
      for (const reason of [
        'UNIQUE constraint failed: unrelated.id',
        'UNIQUE constraint failed: foods.id, foods.name',
      ]) {
        (mockDb.runSync as jest.Mock).mockImplementation(() => {
          throw new Error(reason);
        });
        expect(() => service.importData(validV2Backup, 'merge')).toThrow(reason);
      }
    });
  });

  describe('importData — optional current fields', () => {
    it('imports a current backup without saved meals', () => {
      const raw = service.parse(JSON.stringify(validV1Backup));
      const result = service.importData(raw, 'overwrite');

      expect(result.foodsImported).toBe(1);
      expect(result.diaryEntriesImported).toBe(1);
      expect(result.burnEntriesImported).toBe(0);
      expect(result.mealCombosImported).toBe(0);
    });

    it('ignores unknown userProfile fields during import', () => {
      const raw = service.parse(JSON.stringify(validV1Backup));
      service.importData(raw, 'overwrite');

      const profileInsert = (mockDb.runSync as jest.Mock).mock.calls.find(
        (call: unknown[]) =>
          typeof call[0] === 'string' && (call[0] as string).includes('INSERT INTO user_profiles')
      );

      expect(profileInsert?.[1]).not.toContain(validV1Backup.userProfile.calorieTarget);
    });
  });

  describe('validation', () => {
    function expectImportToThrow(backup: unknown, message: string) {
      const raw = service.parse(JSON.stringify(backup));
      expect(() => service.importData(raw, 'overwrite')).toThrow(message);
    }

    it('throws when a food record is missing required fields', () => {
      const badBackup = {
        ...validV2Backup,
        foods: [{ id: 'f1', name: 'Bad Food' }],
      };
      expectImportToThrow(badBackup, 'Invalid food record');
    });

    it('rejects authored AUSNUT rows from the portable backup', () => {
      const raw = service.parse(
        JSON.stringify({
          ...validV2Backup,
          foods: [{ ...validV2Backup.foods[0], id: 'ausnut-200', source: 'ausnut' }],
        })
      );

      expect(() => service.importData(raw, 'overwrite')).toThrow(
        'Backups may only contain user-created food records'
      );
    });

    it('rejects authored AFCD rows from the portable backup', () => {
      const raw = service.parse(
        JSON.stringify({
          ...validV2Backup,
          foods: [{ ...validV2Backup.foods[0], id: 'afcd-F002258', source: 'afcd' }],
        })
      );

      expect(() => service.importData(raw, 'overwrite')).toThrow(
        'Backups may only contain user-created food records'
      );
    });

    it('throws when a diary entry has an invalid mealType', () => {
      const badBackup = {
        ...validV2Backup,
        diaryEntries: [{ ...validV2Backup.diaryEntries[0], mealType: 'brunch' }],
      };
      expectImportToThrow(badBackup, 'Invalid diary entry');
    });

    it('throws when a burn entry is missing required fields', () => {
      const badBackup = {
        ...validV2Backup,
        burnEntries: [{ id: 'burn-1', name: 'Walking' }],
      };
      expectImportToThrow(badBackup, 'Invalid burn entry');
    });

    it('throws when a meal combo is missing updatedAt', () => {
      const badBackup = {
        ...validV2Backup,
        mealCombos: [{ id: 'c1', name: 'Bad Combo', createdAt: '2026-01-01T00:00:00.000Z' }],
      };
      expectImportToThrow(badBackup, 'Invalid meal combo');
    });

    it.each([
      [
        'negative food calories',
        {
          ...validV2Backup,
          foods: [{ ...validV2Backup.foods[0], caloriesPer100g: -1 }],
        },
        'Invalid food record',
      ],
      [
        'negative food macro',
        {
          ...validV2Backup,
          foods: [{ ...validV2Backup.foods[0], proteinPer100g: -1 }],
        },
        'Invalid food record',
      ],
      [
        'zero food serving size',
        {
          ...validV2Backup,
          foods: [{ ...validV2Backup.foods[0], servingSizeG: 0 }],
        },
        'Invalid food record',
      ],
      [
        'invalid food timestamp',
        {
          ...validV2Backup,
          foods: [{ ...validV2Backup.foods[0], createdAt: '2026-02-30T00:00:00.000Z' }],
        },
        'Invalid food record',
      ],
      [
        'zero diary quantity',
        {
          ...validV2Backup,
          diaryEntries: [{ ...validV2Backup.diaryEntries[0], quantityG: 0 }],
        },
        'Invalid diary entry',
      ],
      [
        'invalid diary calendar date',
        {
          ...validV2Backup,
          diaryEntries: [{ ...validV2Backup.diaryEntries[0], date: '2026-02-30' }],
        },
        'Invalid diary entry',
      ],
      [
        'invalid diary timestamp',
        {
          ...validV2Backup,
          diaryEntries: [{ ...validV2Backup.diaryEntries[0], createdAt: 'not-a-date' }],
        },
        'Invalid diary entry',
      ],
      [
        'zero burn duration',
        {
          ...validV2Backup,
          burnEntries: [{ ...validV2Backup.burnEntries[0], durationMinutes: 0 }],
        },
        'Invalid burn entry',
      ],
      [
        'negative burn calories',
        {
          ...validV2Backup,
          burnEntries: [{ ...validV2Backup.burnEntries[0], caloriesBurned: -1 }],
        },
        'Invalid burn entry',
      ],
      [
        'invalid burn calendar date',
        {
          ...validV2Backup,
          burnEntries: [{ ...validV2Backup.burnEntries[0], date: '2026-13-01' }],
        },
        'Invalid burn entry',
      ],
      [
        'zero calorie target',
        {
          ...validV2Backup,
          targets: [{ ...validV2Backup.targets[0], calories: 0 }],
        },
        'Invalid target',
      ],
      [
        'negative macro target',
        {
          ...validV2Backup,
          targets: [{ ...validV2Backup.targets[0], proteinG: -1 }],
        },
        'Invalid target',
      ],
      [
        'invalid macro profile',
        {
          ...validV2Backup,
          targets: [{ ...validV2Backup.targets[0], macroProfile: 'bulk' }],
        },
        'Invalid target',
      ],
      [
        'invalid target effective date',
        {
          ...validV2Backup,
          targets: [{ ...validV2Backup.targets[0], effectiveFrom: 'not-a-date' }],
        },
        'Invalid target',
      ],
      [
        'invalid user profile timestamp',
        {
          ...validV2Backup,
          userProfile: { ...validV2Backup.userProfile, updatedAt: '2026-02-30T00:00:00.000Z' },
        },
        'Invalid user profile',
      ],
      [
        'invalid meal combo timestamp',
        {
          ...validV2Backup,
          mealCombos: [{ ...validV2Backup.mealCombos[0], updatedAt: 'not-a-date' }],
        },
        'Invalid meal combo',
      ],
      [
        'zero meal combo item quantity',
        {
          ...validV2Backup,
          mealComboItems: [{ ...validV2Backup.mealComboItems[0], quantityG: 0 }],
        },
        'Invalid meal combo item',
      ],
    ])('throws for %s', (_name, badBackup, message) => {
      expectImportToThrow(badBackup, message);
    });
  });
});
