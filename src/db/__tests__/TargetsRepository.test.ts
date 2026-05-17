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

function createTargetsDb() {
  type StoredTargetRow = {
    rowid: number;
    id: string;
    calories: number;
    protein_g: number | null;
    carbs_g: number | null;
    fat_g: number | null;
    effective_from: string;
  };

  const rows: StoredTargetRow[] = [];

  const db = {
    execSync: jest.fn(),
    runSync: jest.fn((sql: string, params?: unknown[]) => {
      if (!sql.includes('INSERT INTO targets') || !params) return;
      rows.push({
        rowid: rows.length + 1,
        id: params[0] as string,
        calories: params[1] as number,
        protein_g: params[2] as number | null,
        carbs_g: params[3] as number | null,
        fat_g: params[4] as number | null,
        effective_from: params[5] as string,
      });
    }),
    getFirstSync: jest.fn((_sql: string, params?: unknown[]) => {
      const date = params?.[0] as string;
      return (
        rows
          .filter((row) => row.effective_from <= date)
          .sort(
            (left, right) =>
              right.effective_from.localeCompare(left.effective_from) || right.rowid - left.rowid
          )[0] ?? null
      );
    }),
    getAllSync: jest.fn(() =>
      [...rows].sort(
        (left, right) =>
          left.effective_from.localeCompare(right.effective_from) || left.rowid - right.rowid
      )
    ),
  } as unknown as SQLiteDatabase;

  return db;
}

describe('TargetsRepository', () => {
  let repo: TargetsRepository;

  beforeEach(() => {
    jest.clearAllMocks();
    repo = new TargetsRepository(mockDb);
  });

  describe('save', () => {
    it('inserts a target into the database', () => {
      repo.save(mockTarget);
      expect(mockDb.runSync).toHaveBeenCalledWith(expect.stringContaining('INSERT INTO targets'), [
        mockTarget.id,
        mockTarget.calories,
        mockTarget.proteinG,
        mockTarget.carbsG,
        mockTarget.fatG,
        mockTarget.effectiveFrom,
      ]);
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

    it('uses the latest saved target when multiple targets share the same effective date', () => {
      const db = createTargetsDb();
      const repoWithRows = new TargetsRepository(db);
      const updatedTarget: Target = {
        ...mockTarget,
        id: 'target-2',
        calories: 2100,
      };

      repoWithRows.save(mockTarget);
      repoWithRows.save(updatedTarget);

      expect(repoWithRows.findCurrent('2026-04-01')).toEqual(updatedTarget);
    });

    it('orders current target lookup by effective date and insertion order', () => {
      repo.findCurrent('2026-04-08');
      expect(mockDb.getFirstSync).toHaveBeenCalledWith(
        expect.stringContaining('ORDER BY effective_from DESC, rowid DESC'),
        ['2026-04-08']
      );
    });

    it('returns null when no target exists', () => {
      (mockDb.getFirstSync as jest.Mock).mockReturnValue(null);
      const result = repo.findCurrent('2026-04-08');
      expect(result).toBeNull();
    });
  });
});
