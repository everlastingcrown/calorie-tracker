import type { SQLiteDatabase } from 'expo-sqlite';
import { MealComboRepository } from '../repositories/MealComboRepository';
import type { MealCombo, MealComboItem } from '@/types';

const mockCombo: MealCombo = {
  id: 'combo-1',
  name: 'My Breakfast',
  createdAt: '2026-05-15T08:00:00.000Z',
  updatedAt: '2026-05-15T08:00:00.000Z',
};

const mockItem: MealComboItem = {
  id: 'item-1',
  comboId: 'combo-1',
  foodId: 'food-1',
  quantityG: 150,
  servingQuantity: 1.25,
  servingUnit: 'cup',
  sortOrder: 0,
};

const mockDb = {
  execSync: jest.fn(),
  getFirstSync: jest.fn(),
  getAllSync: jest.fn(),
  runSync: jest.fn(),
  withTransactionSync: jest.fn((callback: () => void) => callback()),
} as unknown as SQLiteDatabase;

describe('MealComboRepository', () => {
  let repo: MealComboRepository;

  beforeEach(() => {
    jest.clearAllMocks();
    repo = new MealComboRepository(mockDb);
  });

  describe('create', () => {
    it('inserts a meal combo into the database', () => {
      repo.create(mockCombo);
      expect(mockDb.runSync).toHaveBeenCalledWith(
        expect.stringContaining('INSERT INTO meal_combos'),
        [mockCombo.id, mockCombo.name, mockCombo.createdAt, mockCombo.updatedAt]
      );
    });
  });

  describe('findAll', () => {
    it('returns all combos ordered by name', () => {
      (mockDb.getAllSync as jest.Mock).mockReturnValue([
        {
          id: mockCombo.id,
          name: mockCombo.name,
          created_at: mockCombo.createdAt,
          updated_at: mockCombo.updatedAt,
        },
      ]);
      const results = repo.findAll();
      expect(results).toHaveLength(1);
      expect(results[0]).toEqual(mockCombo);
      expect(mockDb.getAllSync).toHaveBeenCalledWith(expect.stringContaining('ORDER BY name ASC'));
    });

    it('returns empty array when no combos exist', () => {
      (mockDb.getAllSync as jest.Mock).mockReturnValue([]);
      expect(repo.findAll()).toHaveLength(0);
    });
  });

  describe('findById', () => {
    it('returns a combo when found', () => {
      (mockDb.getFirstSync as jest.Mock).mockReturnValue({
        id: mockCombo.id,
        name: mockCombo.name,
        created_at: mockCombo.createdAt,
        updated_at: mockCombo.updatedAt,
      });
      expect(repo.findById('combo-1')).toEqual(mockCombo);
    });

    it('returns null when not found', () => {
      (mockDb.getFirstSync as jest.Mock).mockReturnValue(null);
      expect(repo.findById('nonexistent')).toBeNull();
    });
  });

  describe('update', () => {
    it('updates name and updated_at', () => {
      repo.update('combo-1', 'New Name', '2026-05-16T00:00:00.000Z');
      expect(mockDb.runSync).toHaveBeenCalledWith(expect.stringContaining('UPDATE meal_combos'), [
        'New Name',
        '2026-05-16T00:00:00.000Z',
        'combo-1',
      ]);
    });
  });

  describe('delete', () => {
    it('deletes items then the combo in a transaction', () => {
      repo.delete('combo-1');
      expect(mockDb.withTransactionSync).toHaveBeenCalledTimes(1);
      expect(mockDb.runSync).toHaveBeenCalledWith(
        expect.stringContaining('DELETE FROM meal_combo_items'),
        ['combo-1']
      );
      expect(mockDb.runSync).toHaveBeenCalledWith(
        expect.stringContaining('DELETE FROM meal_combos'),
        ['combo-1']
      );
    });
  });

  describe('addItem', () => {
    it('inserts a meal combo item', () => {
      repo.addItem(mockItem);
      expect(mockDb.runSync).toHaveBeenCalledWith(
        expect.stringContaining('INSERT INTO meal_combo_items'),
        [
          mockItem.id,
          mockItem.comboId,
          mockItem.foodId,
          mockItem.quantityG,
          mockItem.servingQuantity,
          mockItem.servingUnit,
          mockItem.sortOrder,
        ]
      );
    });
  });

  describe('findAllItems', () => {
    it('returns all items ordered by combo_id and sort_order', () => {
      (mockDb.getAllSync as jest.Mock).mockReturnValue([
        {
          id: mockItem.id,
          combo_id: mockItem.comboId,
          food_id: mockItem.foodId,
          quantity_g: mockItem.quantityG,
          serving_quantity: mockItem.servingQuantity,
          serving_unit: mockItem.servingUnit,
          sort_order: mockItem.sortOrder,
        },
      ]);
      const results = repo.findAllItems();
      expect(results).toHaveLength(1);
      expect(results[0]).toEqual(mockItem);
    });
  });

  describe('replaceItems', () => {
    it('deletes existing items and inserts new ones in a transaction', () => {
      const newItems = [
        {
          id: 'item-2',
          foodId: 'food-2',
          quantityG: 200,
          servingQuantity: 2,
          servingUnit: 'serving' as const,
          sortOrder: 0,
        },
      ];
      repo.replaceItems('combo-1', newItems);
      expect(mockDb.withTransactionSync).toHaveBeenCalledTimes(1);
      expect(mockDb.runSync).toHaveBeenCalledWith(
        expect.stringContaining('DELETE FROM meal_combo_items'),
        ['combo-1']
      );
      expect(mockDb.runSync).toHaveBeenCalledWith(
        expect.stringContaining('INSERT INTO meal_combo_items'),
        ['item-2', 'combo-1', 'food-2', 200, 2, 'serving', 0]
      );
    });
  });
});
