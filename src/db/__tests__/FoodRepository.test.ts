import { FoodRepository } from '../repositories/FoodRepository';
import type { Food } from '@/types';

jest.mock('expo-sqlite', () => ({
  openDatabaseSync: () => ({
    execSync: jest.fn(),
    getFirstSync: jest.fn(),
    getAllSync: jest.fn(),
    runSync: jest.fn(),
  }),
}));

const mockFood: Food = {
  id: 'food-1',
  name: 'Chicken Breast',
  caloriesPer100g: 165,
  proteinPer100g: 31,
  carbsPer100g: 0,
  fatPer100g: 3.6,
  servingSizeG: 100,
  barcode: null,
  source: 'user',
  createdAt: '2026-04-08T00:00:00.000Z',
};

describe('FoodRepository', () => {
  let repo: FoodRepository;
  let mockDb: ReturnType<typeof import('expo-sqlite').openDatabaseSync>;

  beforeEach(() => {
    jest.clearAllMocks();
    const { getDatabase } = require('../database');
    mockDb = getDatabase();
    repo = new FoodRepository(mockDb);
  });

  describe('create', () => {
    it('inserts a food record into the database', () => {
      repo.create(mockFood);
      expect(mockDb.runSync).toHaveBeenCalledWith(
        expect.stringContaining('INSERT INTO foods'),
        expect.arrayContaining([mockFood.id, mockFood.name])
      );
    });
  });

  describe('findById', () => {
    it('returns null when food is not found', () => {
      (mockDb.getFirstSync as jest.Mock).mockReturnValue(null);
      const result = repo.findById('nonexistent');
      expect(result).toBeNull();
    });

    it('returns a Food object when found', () => {
      (mockDb.getFirstSync as jest.Mock).mockReturnValue({
        id: mockFood.id,
        name: mockFood.name,
        calories_per_100g: mockFood.caloriesPer100g,
        protein_per_100g: mockFood.proteinPer100g,
        carbs_per_100g: mockFood.carbsPer100g,
        fat_per_100g: mockFood.fatPer100g,
        serving_size_g: mockFood.servingSizeG,
        barcode: mockFood.barcode,
        source: mockFood.source,
        created_at: mockFood.createdAt,
      });
      const result = repo.findById(mockFood.id);
      expect(result).toEqual(mockFood);
    });
  });

  describe('findAll', () => {
    it('returns all food records mapped to Food objects', () => {
      (mockDb.getAllSync as jest.Mock).mockReturnValue([
        {
          id: mockFood.id,
          name: mockFood.name,
          calories_per_100g: mockFood.caloriesPer100g,
          protein_per_100g: mockFood.proteinPer100g,
          carbs_per_100g: mockFood.carbsPer100g,
          fat_per_100g: mockFood.fatPer100g,
          serving_size_g: mockFood.servingSizeG,
          barcode: mockFood.barcode,
          source: mockFood.source,
          created_at: mockFood.createdAt,
        },
      ]);
      const results = repo.findAll();
      expect(results).toHaveLength(1);
      expect(results[0]).toEqual(mockFood);
    });
  });

  describe('delete', () => {
    it('deletes a food record by id', () => {
      repo.delete(mockFood.id);
      expect(mockDb.runSync).toHaveBeenCalledWith(
        expect.stringContaining('DELETE FROM foods'),
        [mockFood.id]
      );
    });
  });
});
