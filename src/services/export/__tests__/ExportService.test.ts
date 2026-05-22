import { ExportService } from '../ExportService';

const mockFoodRepository = {
  findAllIncludingQuickAdd: jest.fn(),
};
const mockDiaryRepository = {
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

jest.mock('@/db/repositories/FoodRepository', () => ({
  FoodRepository: jest.fn(() => mockFoodRepository),
}));
jest.mock('@/db/repositories/DiaryRepository', () => ({
  DiaryRepository: jest.fn(() => mockDiaryRepository),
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
    mockTargetsRepository.findAll.mockReturnValue([]);
    mockUserProfileRepository.find.mockReturnValue(null);
    mockMealComboRepository.findAll.mockReturnValue([]);
    mockMealComboRepository.findAllItems.mockReturnValue([]);
  });

  it('exports all food rows, including quick-add foods referenced by diary entries', () => {
    const service = new ExportService({} as never);

    const data = JSON.parse(service.exportAsJson());

    expect(mockFoodRepository.findAllIncludingQuickAdd).toHaveBeenCalled();
    expect(data.foods).toEqual(mockFoodRepository.findAllIncludingQuickAdd.mock.results[0].value);
  });
});
