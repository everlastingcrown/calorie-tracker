import type { SQLiteDatabase } from 'expo-sqlite';
import { TargetsRepository } from '../repositories/TargetsRepository';
import type { Target } from '@/types';

const mockTarget: Target = {
  id: 'target-1',
  calories: 2000,
  proteinG: 150,
  carbsG: 200,
  fatG: 65,
  effectiveFrom: '2026-04-01',
};

const mockDb = {
  execSync: jest.fn(),
  getFirstSync: jest.fn(),
  getAllSync: jest.fn(),
  runSync: jest.fn(),
} as unknown as SQLiteDatabase;

describe('TargetsRepository', () => {
  let repo: TargetsRepository;

  beforeEach(() => {
    jest.clearAllMocks();
    repo = new TargetsRepository(mockDb);
  });

  describe('save', () => {
    it('inserts a target into the database', () => {
      repo.save(mockTarget);
      expect(mockDb.runSync).toHaveBeenCalledWith(
        expect.stringContaining('INSERT INTO targets'),
        [
          mockTarget.id,
          mockTarget.calories,
          mockTarget.proteinG,
          mockTarget.carbsG,
          mockTarget.fatG,
          mockTarget.effectiveFrom,
        ]
      );
    });
  });

  describe('findCurrent', () => {
    it('returns the most recent target effective on or before today', () => {
      (mockDb.getFirstSync as jest.Mock).mockReturnValue({
        id: mockTarget.id,
        calories: mockTarget.calories,
        protein_g: mockTarget.proteinG,
        carbs_g: mockTarget.carbsG,
        fat_g: mockTarget.fatG,
        effective_from: mockTarget.effectiveFrom,
      });
      const result = repo.findCurrent('2026-04-08');
      expect(result).toEqual(mockTarget);
    });

    it('returns null when no target exists', () => {
      (mockDb.getFirstSync as jest.Mock).mockReturnValue(null);
      const result = repo.findCurrent('2026-04-08');
      expect(result).toBeNull();
    });
  });
});
