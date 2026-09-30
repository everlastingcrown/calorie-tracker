import type { SQLiteDatabase } from 'expo-sqlite';
import { TargetsRepository } from '../repositories/TargetsRepository';
import type { Target } from '@/types';

const mockTarget: Target = {
  id: 'target-1',
  calories: 2000,
  maintenanceCalories: 2400,
  goalAdjustmentCalories: -300,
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
    base_calories: number | null;
    activity_level: string;
    weight_goal: string;
    weekly_rate_kg: number | null;
    maintenance_calories: number | null;
    goal_adjustment_calories: number;
    protein_g: number | null;
    carbs_g: number | null;
    fat_g: number | null;
    macro_target_mode: string;
    macro_profile: string;
    protein_percent: number | null;
    macro_approach: string;
    macro_editor_state: string | null;
    body_weight_kg: number | null;
    protein_g_per_kg: number | null;
    carbs_g_per_kg: number | null;
    fat_g_per_kg: number | null;
    carbs_percent: number | null;
    fat_percent: number | null;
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
        base_calories: params[2] as number | null,
        activity_level: params[3] as string,
        weight_goal: params[4] as string,
        weekly_rate_kg: params[5] as number | null,
        maintenance_calories: params[6] as number | null,
        goal_adjustment_calories: params[7] as number,
        macro_target_mode: params[8] as string,
        macro_profile: params[9] as string,
        macro_approach: params[10] as string,
        macro_editor_state: params[11] as string | null,
        body_weight_kg: params[12] as number | null,
        protein_g_per_kg: params[13] as number | null,
        carbs_g_per_kg: params[14] as number | null,
        fat_g_per_kg: params[15] as number | null,
        protein_g: params[16] as number | null,
        carbs_g: params[17] as number | null,
        fat_g: params[18] as number | null,
        protein_percent: params[19] as number | null,
        carbs_percent: params[20] as number | null,
        fat_percent: params[21] as number | null,
        effective_from: params[22] as string,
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
        null,
        'none',
        'maintain',
        null,
        mockTarget.maintenanceCalories,
        mockTarget.goalAdjustmentCalories,
        'grams',
        'standard',
        'percentage',
        null,
        null,
        null,
        null,
        null,
        mockTarget.proteinG,
        mockTarget.carbsG,
        mockTarget.fatG,
        null,
        null,
        null,
        mockTarget.effectiveFrom,
      ]);
    });

    it('persists percentage macro target fields', () => {
      const target: Target = {
        ...mockTarget,
        macroTargetMode: 'percentage',
        proteinG: null,
        carbsG: null,
        fatG: null,
        proteinPercent: 30,
        carbsPercent: 40,
        fatPercent: 30,
      };

      repo.save(target);

      expect(mockDb.runSync).toHaveBeenCalledWith(expect.stringContaining('INSERT INTO targets'), [
        target.id,
        target.calories,
        null,
        'none',
        'maintain',
        null,
        target.maintenanceCalories,
        target.goalAdjustmentCalories,
        'percentage',
        'standard',
        'percentage',
        null,
        null,
        null,
        null,
        null,
        null,
        null,
        null,
        30,
        40,
        30,
        target.effectiveFrom,
      ]);
    });
  });

  describe('findCurrent', () => {
    it('returns the most recent target effective on or before today', () => {
      (mockDb.getFirstSync as jest.Mock).mockReturnValue({
        id: mockTarget.id,
        calories: mockTarget.calories,
        maintenance_calories: mockTarget.maintenanceCalories,
        goal_adjustment_calories: mockTarget.goalAdjustmentCalories,
        macro_target_mode: 'grams',
        macro_approach: 'percentage',
        body_weight_kg: null,
        protein_g_per_kg: null,
        carbs_g_per_kg: null,
        fat_g_per_kg: null,
        macro_profile: 'standard',
        protein_g: mockTarget.proteinG,
        carbs_g: mockTarget.carbsG,
        fat_g: mockTarget.fatG,
        protein_percent: null,
        carbs_percent: null,
        fat_percent: null,
        effective_from: mockTarget.effectiveFrom,
      });
      const result = repo.findCurrent('2026-04-08');
      expect(result).toEqual({
        ...mockTarget,
        baseCalories: null,
        activityLevel: 'none',
        weightGoal: 'maintain',
        weeklyRateKg: null,
        macroTargetMode: 'grams',
        macroProfile: 'standard',
        macroApproach: 'percentage',
        macroEditorState: null,
        bodyWeightKg: null,
        proteinGPerKg: null,
        carbsGPerKg: null,
        fatGPerKg: null,
        proteinPercent: null,
        carbsPercent: null,
        fatPercent: null,
      });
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

      expect(repoWithRows.findCurrent('2026-04-01')).toEqual({
        ...updatedTarget,
        baseCalories: null,
        activityLevel: 'none',
        weightGoal: 'maintain',
        weeklyRateKg: null,
        macroTargetMode: 'grams',
        macroProfile: 'standard',
        macroApproach: 'percentage',
        macroEditorState: null,
        bodyWeightKg: null,
        proteinGPerKg: null,
        carbsGPerKg: null,
        fatGPerKg: null,
        proteinPercent: null,
        carbsPercent: null,
        fatPercent: null,
      });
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
