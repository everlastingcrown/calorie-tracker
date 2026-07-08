import type { SQLiteDatabase } from 'expo-sqlite';
import { DatabaseOperationError } from '@/db/errors';
import { DiaryRepository } from '../repositories/DiaryRepository';
import type { DiaryEntry } from '@/types';

const mockEntry: DiaryEntry = {
  id: 'entry-1',
  foodId: 'food-1',
  date: '2026-04-08',
  mealType: 'lunch',
  quantityG: 150,
  servingQuantity: 1,
  servingUnit: 'cup',
  createdAt: '2026-04-08T12:00:00.000Z',
};

const mockDb = {
  execSync: jest.fn(),
  getFirstSync: jest.fn(),
  getAllSync: jest.fn(),
  runSync: jest.fn(),
  withTransactionSync: jest.fn((callback: () => void) => callback()),
} as unknown as SQLiteDatabase;

describe('DiaryRepository', () => {
  let repo: DiaryRepository;

  beforeEach(() => {
    jest.clearAllMocks();
    repo = new DiaryRepository(mockDb);
  });

  describe('create', () => {
    it('inserts a diary entry into the database', () => {
      repo.create(mockEntry);
      expect(mockDb.runSync).toHaveBeenCalledWith(
        expect.stringContaining('INSERT INTO diary_entries'),
        [
          mockEntry.id,
          mockEntry.foodId,
          mockEntry.date,
          mockEntry.mealType,
          mockEntry.quantityG,
          mockEntry.servingQuantity,
          mockEntry.servingUnit,
          mockEntry.createdAt,
        ]
      );
    });

    it('wraps database insert failures with a user-facing error', () => {
      (mockDb.runSync as jest.Mock).mockImplementationOnce(() => {
        throw new Error('SQLITE_FULL: database or disk is full');
      });

      try {
        repo.create(mockEntry);
        throw new Error('Expected create to throw');
      } catch (error) {
        expect(error).toBeInstanceOf(DatabaseOperationError);
        expect((error as Error).message).toContain('Could not save diary entry');
      }
    });
  });

  describe('findByDate', () => {
    it('returns all entries for a given date', () => {
      (mockDb.getAllSync as jest.Mock).mockReturnValue([
        {
          id: mockEntry.id,
          food_id: mockEntry.foodId,
          date: mockEntry.date,
          meal_type: mockEntry.mealType,
          quantity_g: mockEntry.quantityG,
          serving_quantity: mockEntry.servingQuantity,
          serving_unit: mockEntry.servingUnit,
          created_at: mockEntry.createdAt,
        },
      ]);
      const results = repo.findByDate('2026-04-08');
      expect(results).toHaveLength(1);
      expect(results[0]).toEqual(mockEntry);
    });

    it('returns an empty array when no entries exist for the date', () => {
      (mockDb.getAllSync as jest.Mock).mockReturnValue([]);
      const results = repo.findByDate('2026-01-01');
      expect(results).toHaveLength(0);
    });

    it('wraps database read failures with a user-facing error', () => {
      (mockDb.getAllSync as jest.Mock).mockImplementationOnce(() => {
        throw new Error('database disk image is malformed');
      });

      try {
        repo.findByDate('2026-04-08');
        throw new Error('Expected findByDate to throw');
      } catch (error) {
        expect(error).toBeInstanceOf(DatabaseOperationError);
        expect((error as Error).message).toContain('Could not load diary entries');
      }
    });
  });

  describe('update', () => {
    it('updates the selected food, date, meal type, and quantity for an existing entry', () => {
      repo.update({ ...mockEntry, foodId: 'food-2', mealType: 'dinner', quantityG: 250 });
      expect(mockDb.runSync).toHaveBeenCalledWith(expect.stringContaining('UPDATE diary_entries'), [
        'food-2',
        mockEntry.date,
        'dinner',
        250,
        mockEntry.servingQuantity,
        mockEntry.servingUnit,
        mockEntry.id,
      ]);
    });
  });

  describe('findByDateRange', () => {
    it('returns entries within the given date range', () => {
      (mockDb.getAllSync as jest.Mock).mockReturnValue([
        {
          id: mockEntry.id,
          food_id: mockEntry.foodId,
          date: mockEntry.date,
          meal_type: mockEntry.mealType,
          quantity_g: mockEntry.quantityG,
          serving_quantity: mockEntry.servingQuantity,
          serving_unit: mockEntry.servingUnit,
          created_at: mockEntry.createdAt,
        },
      ]);
      const results = repo.findByDateRange('2026-04-01', '2026-04-30');
      expect(results).toHaveLength(1);
      expect(results[0]).toEqual(mockEntry);
      expect(mockDb.getAllSync).toHaveBeenCalledWith(expect.stringContaining('date >= ?'), [
        '2026-04-01',
        '2026-04-30',
      ]);
    });

    it('returns an empty array when no entries exist in range', () => {
      (mockDb.getAllSync as jest.Mock).mockReturnValue([]);
      const results = repo.findByDateRange('2026-01-01', '2026-01-07');
      expect(results).toHaveLength(0);
    });
  });

  describe('findLastServingForFood', () => {
    it('returns the most recently logged serving for a food', () => {
      (mockDb.getFirstSync as jest.Mock).mockReturnValue({
        id: mockEntry.id,
        food_id: mockEntry.foodId,
        date: mockEntry.date,
        meal_type: mockEntry.mealType,
        quantity_g: mockEntry.quantityG,
        serving_quantity: mockEntry.servingQuantity,
        serving_unit: mockEntry.servingUnit,
        created_at: mockEntry.createdAt,
      });

      expect(repo.findLastServingForFood(mockEntry.foodId)).toEqual({
        quantityG: mockEntry.quantityG,
        servingQuantity: mockEntry.servingQuantity,
        servingUnit: mockEntry.servingUnit,
        mealType: mockEntry.mealType,
      });
      expect(mockDb.getFirstSync).toHaveBeenCalledWith(
        expect.stringContaining('ORDER BY created_at DESC'),
        [mockEntry.foodId]
      );
    });

    it('returns null when the food has no diary entries', () => {
      (mockDb.getFirstSync as jest.Mock).mockReturnValue(null);

      expect(repo.findLastServingForFood('unused-food')).toBeNull();
    });
  });

  describe('findDailyNutritionByDateRange', () => {
    it('returns daily nutrition totals grouped by date', () => {
      (mockDb.getAllSync as jest.Mock).mockReturnValue([
        {
          date: '2026-04-08',
          calories: 450,
          protein: 30.5,
          carbs: 42.1,
          fat: 12.8,
        },
      ]);

      expect(repo.findDailyNutritionByDateRange('2026-04-01', '2026-04-30')).toEqual([
        {
          date: '2026-04-08',
          calories: 450,
          protein: 30.5,
          carbs: 42.1,
          fat: 12.8,
        },
      ]);
      expect(mockDb.getAllSync).toHaveBeenCalledWith(expect.stringContaining('GROUP BY d.date'), [
        '2026-04-01',
        '2026-04-30',
      ]);
    });
  });

  describe('findDateBounds', () => {
    it('returns the earliest and latest diary dates', () => {
      (mockDb.getFirstSync as jest.Mock).mockReturnValue({
        start_date: '2026-04-01',
        end_date: '2026-04-30',
      });

      expect(repo.findDateBounds()).toEqual({
        startDate: '2026-04-01',
        endDate: '2026-04-30',
      });
    });

    it('returns null when no diary dates exist', () => {
      (mockDb.getFirstSync as jest.Mock).mockReturnValue({
        start_date: null,
        end_date: null,
      });

      expect(repo.findDateBounds()).toBeNull();
    });
  });

  describe('delete', () => {
    it('deletes a diary entry by id', () => {
      repo.delete(mockEntry.id);
      expect(mockDb.runSync).toHaveBeenCalledWith(
        expect.stringContaining('DELETE FROM diary_entries'),
        [mockEntry.id]
      );
    });

    it('deletes an orphaned quick-add food after deleting its diary entry', () => {
      (mockDb.getFirstSync as jest.Mock).mockReturnValue({ food_id: mockEntry.foodId });

      repo.delete(mockEntry.id);

      expect(mockDb.withTransactionSync).toHaveBeenCalledTimes(1);
      expect(mockDb.runSync).toHaveBeenNthCalledWith(
        1,
        expect.stringContaining('DELETE FROM diary_entries'),
        [mockEntry.id]
      );
      expect(mockDb.runSync).toHaveBeenNthCalledWith(
        2,
        expect.stringContaining("source = 'quick_add'"),
        [mockEntry.foodId, mockEntry.foodId]
      );
    });
  });
});
