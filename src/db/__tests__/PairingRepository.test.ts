import type { SQLiteDatabase } from 'expo-sqlite';
import { PairingRepository } from '../repositories/PairingRepository';

const mockDb = {
  execSync: jest.fn(),
  getFirstSync: jest.fn(),
  getAllSync: jest.fn(),
  runSync: jest.fn(),
} as unknown as SQLiteDatabase;

describe('PairingRepository', () => {
  let repo: PairingRepository;

  beforeEach(() => {
    jest.clearAllMocks();
    repo = new PairingRepository(mockDb);
  });

  describe('getSuggestions', () => {
    it('returns ranked suggestions from the database', () => {
      (mockDb.getAllSync as jest.Mock).mockReturnValue([
        { food_id: 'toast', co_count: 7, avg_qty: 30 },
        { food_id: 'butter', co_count: 4, avg_qty: 10 },
        { food_id: 'coffee', co_count: 3, avg_qty: 250 },
      ]);

      const results = repo.getSuggestions('eggs', 'breakfast');

      expect(results).toHaveLength(3);
      expect(results[0]).toEqual({ foodId: 'toast', coCount: 7, avgQuantityG: 30 });
      expect(results[1]).toEqual({ foodId: 'butter', coCount: 4, avgQuantityG: 10 });
      expect(results[2]).toEqual({ foodId: 'coffee', coCount: 3, avgQuantityG: 250 });
    });

    it('passes minCount and limit to the SQL query', () => {
      (mockDb.getAllSync as jest.Mock).mockReturnValue([]);

      repo.getSuggestions('eggs', 'breakfast', [], 5, 3);

      expect(mockDb.getAllSync).toHaveBeenCalledWith(
        expect.stringContaining('HAVING co_count >= ?'),
        expect.arrayContaining([5, 3])
      );
    });

    it('filters out excludeIds from results', () => {
      (mockDb.getAllSync as jest.Mock).mockReturnValue([
        { food_id: 'toast', co_count: 7, avg_qty: 30 },
        { food_id: 'butter', co_count: 4, avg_qty: 10 },
        { food_id: 'coffee', co_count: 3, avg_qty: 250 },
      ]);

      const results = repo.getSuggestions('eggs', 'breakfast', ['butter']);

      expect(results).toHaveLength(2);
      expect(results.map((r) => r.foodId)).not.toContain('butter');
    });

    it('returns empty array when no pairings found', () => {
      (mockDb.getAllSync as jest.Mock).mockReturnValue([]);

      const results = repo.getSuggestions('eggs', 'breakfast');

      expect(results).toHaveLength(0);
    });

    it('rounds avgQuantityG to the nearest integer', () => {
      (mockDb.getAllSync as jest.Mock).mockReturnValue([
        { food_id: 'toast', co_count: 5, avg_qty: 33.333 },
      ]);

      const results = repo.getSuggestions('eggs', 'breakfast');

      expect(results[0].avgQuantityG).toBe(33);
    });

    it('queries for the correct food and meal type', () => {
      (mockDb.getAllSync as jest.Mock).mockReturnValue([]);

      repo.getSuggestions('chicken-id', 'dinner');

      expect(mockDb.getAllSync).toHaveBeenCalledWith(
        expect.stringContaining('de1.food_id = ?'),
        expect.arrayContaining(['chicken-id', 'chicken-id', 'dinner'])
      );
    });
  });
});
