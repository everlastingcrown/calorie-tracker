import { ExportService } from '../ExportService';

const mockFoodRepository = {
  findAllPortable: jest.fn(),
  findByIds: jest.fn(),
};
const mockDiaryRepository = {
  findAll: jest.fn(),
};
const mockBurnRepository = {
  findAll: jest.fn(),
  findAllDeletedHealthEntries: jest.fn(),
};
const mockTargetsRepository = {
  findAll: jest.fn(),
};
const mockUserProfileRepository = {
  find: jest.fn(),
};
const mockMealComboRepository = {
  findAll: jest.fn(),
  findAllItems: jest.fn(),
};
const mockDb: { getFirstSync: jest.Mock; getAllSync: jest.Mock } = {
  getFirstSync: jest.fn(() => null),
  getAllSync: jest.fn(() => []),
};

jest.mock('@/db/repositories/FoodRepository', () => ({
  FoodRepository: jest.fn(() => mockFoodRepository),
}));
jest.mock('@/db/repositories/DiaryRepository', () => ({
  DiaryRepository: jest.fn(() => mockDiaryRepository),
}));
jest.mock('@/db/repositories/BurnRepository', () => ({
  BurnRepository: jest.fn(() => mockBurnRepository),
}));
jest.mock('@/db/repositories/TargetsRepository', () => ({
  TargetsRepository: jest.fn(() => mockTargetsRepository),
}));
jest.mock('@/db/repositories/UserProfileRepository', () => ({
  UserProfileRepository: jest.fn(() => mockUserProfileRepository),
}));
jest.mock('@/db/repositories/MealComboRepository', () => ({
  MealComboRepository: jest.fn(() => mockMealComboRepository),
}));

describe('ExportService', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockFoodRepository.findAllPortable.mockReturnValue([
      {
        id: 'custom-food',
        name: 'Custom food',
        source: 'user',
      },
      {
        id: 'quick-food',
        name: 'Quick add',
        source: 'quick_add',
        proteinPer100g: 12.5,
        carbsPer100g: null,
        fatPer100g: 4.25,
      },
    ]);
    mockFoodRepository.findByIds.mockReturnValue([]);
    mockDiaryRepository.findAll.mockReturnValue([]);
    mockBurnRepository.findAll.mockReturnValue([
      {
        id: 'burn-1',
        name: 'Walking',
        date: '2026-05-22',
        durationMinutes: 45,
        caloriesBurned: 160,
        createdAt: '2026-05-22T07:00:00.000Z',
      },
    ]);
    mockBurnRepository.findAllDeletedHealthEntries.mockReturnValue([
      {
        id: 'health-google-fit-2026-05-21',
        deletedAt: '2026-05-22T08:00:00.000Z',
      },
    ]);
    mockTargetsRepository.findAll.mockReturnValue([]);
    mockUserProfileRepository.find.mockReturnValue(null);
    mockMealComboRepository.findAll.mockReturnValue([]);
    mockMealComboRepository.findAllItems.mockReturnValue([]);
  });

  it('exports only user-owned food rows', () => {
    const service = new ExportService(mockDb as never);

    const data = JSON.parse(service.exportAsJson());

    expect(mockFoodRepository.findAllPortable).toHaveBeenCalled();
    expect(data.foods).toEqual(mockFoodRepository.findAllPortable.mock.results[0].value);
    expect(data.foods[1]).toEqual(
      expect.objectContaining({
        proteinPer100g: 12.5,
        carbsPer100g: null,
        fatPer100g: 4.25,
      })
    );
  });

  it('exports database foods as source references instead of full records', () => {
    mockDiaryRepository.findAll.mockReturnValue([
      { id: 'entry-1', foodId: 'branded-food' },
      { id: 'entry-2', foodId: 'seed-food' },
    ]);
    mockFoodRepository.findByIds.mockReturnValue([
      {
        id: 'branded-food',
        source: 'branded_database',
        countryCode: 'GB',
      },
      { id: 'seed-food', source: 'usda', countryCode: 'US' },
    ]);
    mockDb.getAllSync.mockImplementation((sql: string) =>
      sql.includes('dataset_release')
        ? [{ id: 'seed-food', dataset_release: 'seed-2026-08' }]
        : [{ id: 'off-gb-2026', country_code: 'GB', country_name: 'United Kingdom' }]
    );
    mockDb.getFirstSync.mockImplementation((sql: string) =>
      sql.includes('foods_seed_schema_version') ? { value: 'seed-2026-08' } : null
    );

    const data = new ExportService(mockDb as never).exportData();

    expect(data.foods).toEqual(mockFoodRepository.findAllPortable.mock.results[0].value);
    expect(data.foodReferences).toEqual([
      expect.objectContaining({
        foodId: 'branded-food',
        databaseId: 'off-gb-2026',
        sourceType: 'branded_database',
      }),
      expect.objectContaining({
        foodId: 'seed-food',
        databaseId: 'food-seed:seed-2026-08',
        sourceType: 'bundled_seed',
      }),
    ]);
  });

  it('exports manual burn entries', () => {
    const service = new ExportService(mockDb as never);

    const data = JSON.parse(service.exportAsJson());

    expect(data.version).toBe(9);
    expect(mockBurnRepository.findAll).toHaveBeenCalled();
    expect(data.burnEntries).toEqual(mockBurnRepository.findAll.mock.results[0].value);
    expect(data.deletedHealthBurnEntries).toEqual(
      mockBurnRepository.findAllDeletedHealthEntries.mock.results[0].value
    );
  });

  it('includes user-facing app preferences in the backup', () => {
    mockDb.getFirstSync.mockImplementation((_sql: string, params: string[]) => {
      const values: Record<string, string> = {
        theme: 'dark',
        calorieSummaryMode: 'remaining',
        datasetUpdateStrategy: 'manual',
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
        favoriteFoodIds: JSON.stringify(['missing-branded-food', 'quick-food']),
        hiddenRecentFoodIds: JSON.stringify(['missing-seed-food']),
        calorieTargetCalculatorDraft: JSON.stringify({ age: '35', weight: '80' }),
      };
      return { value: values[params[0]] ?? null };
    });

    const data = JSON.parse(new ExportService(mockDb as never).exportAsJson());

    expect(data.appPreferences.datasetUpdateStrategy).toBe('manual');
    expect(data.appPreferences.theme).toBe('dark');
    expect(data.appPreferences.calorieSummaryMode).toBe('remaining');
    expect(data.appPreferences).toHaveProperty('countryCode');
    expect(data.appPreferences).toMatchObject({
      inAppNotificationsEnabled: 'false',
      mealReminderEnabled: 'true',
      mealReminderTime: '07:45',
      preferredHealthSource: 'com.garmin.android.apps.connectmobile',
      mealTypeTimeBuckets: JSON.stringify([
        { startTime: '08:00', endTime: '11:00', mealType: 'breakfast' },
      ]),
      hiddenDiarySections: JSON.stringify(['lunch']),
      showEatAgainSuggestions: 'false',
      increaseTargetForPositiveExercise: 'false',
      favoriteFoodIds: JSON.stringify(['missing-branded-food', 'quick-food']),
      hiddenRecentFoodIds: JSON.stringify(['missing-seed-food']),
    });
    expect(data.appPreferences).not.toHaveProperty('accessToken');
    expect(data.appPreferences).not.toHaveProperty('providerStatus');
    expect(data.appPreferences).not.toHaveProperty('scheduledNotificationIdentifier');
    expect(data.appPreferences).not.toHaveProperty('calorieTargetCalculatorDraft');
  });
});
