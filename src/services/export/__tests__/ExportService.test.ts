import { ExportService } from '../ExportService';

const mockFoodRepository = {
  findAllIncludingQuickAdd: jest.fn(),
};
const mockDiaryRepository = {
  findAll: jest.fn(),
};
const mockBurnRepository = {
  findAll: jest.fn(),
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
const mockDb: { getFirstSync: jest.Mock } = {
  getFirstSync: jest.fn(() => null),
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
    mockFoodRepository.findAllIncludingQuickAdd.mockReturnValue([
      {
        id: 'quick-food',
        name: 'Quick add',
        caloriesPer100g: 250,
        proteinPer100g: 0,
        carbsPer100g: 0,
        fatPer100g: 0,
        servingSizeG: null,
        barcode: null,
        source: 'quick_add',
        createdAt: '2026-05-22T00:00:00.000Z',
      },
    ]);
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
    mockTargetsRepository.findAll.mockReturnValue([]);
    mockUserProfileRepository.find.mockReturnValue(null);
    mockMealComboRepository.findAll.mockReturnValue([]);
    mockMealComboRepository.findAllItems.mockReturnValue([]);
  });

  it('exports all food rows, including quick-add foods referenced by diary entries', () => {
    const service = new ExportService(mockDb as never);

    const data = JSON.parse(service.exportAsJson());

    expect(mockFoodRepository.findAllIncludingQuickAdd).toHaveBeenCalled();
    expect(data.foods).toEqual(mockFoodRepository.findAllIncludingQuickAdd.mock.results[0].value);
  });

  it('exports manual burn entries', () => {
    const service = new ExportService(mockDb as never);

    const data = JSON.parse(service.exportAsJson());

    expect(data.version).toBe(3);
    expect(mockBurnRepository.findAll).toHaveBeenCalled();
    expect(data.burnEntries).toEqual(mockBurnRepository.findAll.mock.results[0].value);
  });

  it('includes user-facing app preferences in the backup', () => {
    mockDb.getFirstSync.mockImplementation((_sql: string, params: string[]) => {
      const values: Record<string, string> = {
        theme: 'dark',
        mealReminderEnabled: 'true',
        mealReminderTime: '07:45',
        preferredHealthSource: 'health_connect',
        favoriteFoodIds: JSON.stringify(['missing-branded-food', 'quick-food']),
        hiddenRecentFoodIds: JSON.stringify(['missing-seed-food']),
      };
      return { value: values[params[0]] ?? null };
    });

    const data = JSON.parse(new ExportService(mockDb as never).exportAsJson());

    expect(data.appPreferences.theme).toBe('dark');
    expect(data.appPreferences).toHaveProperty('countryCode');
    expect(data.appPreferences).toMatchObject({
      mealReminderEnabled: 'true',
      mealReminderTime: '07:45',
      preferredHealthSource: 'health_connect',
      favoriteFoodIds: JSON.stringify(['missing-branded-food', 'quick-food']),
      hiddenRecentFoodIds: JSON.stringify(['missing-seed-food']),
    });
    expect(data.appPreferences).not.toHaveProperty('accessToken');
    expect(data.appPreferences).not.toHaveProperty('providerStatus');
    expect(data.appPreferences).not.toHaveProperty('scheduledNotificationIdentifier');
  });
});
