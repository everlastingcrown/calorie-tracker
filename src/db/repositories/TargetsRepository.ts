import type { SQLiteDatabase } from 'expo-sqlite';
import { withDatabaseErrorHandling } from '@/db/errors';
import type { MacroApproach, MacroProfile, MacroTargetMode, Target } from '@/types';

interface TargetRow {
  id: string;
  calories: number;
  base_calories?: number | null;
  activity_level?: Target['activityLevel'];
  weight_goal?: Target['weightGoal'];
  weekly_rate_kg?: number | null;
  maintenance_calories?: number | null;
  goal_adjustment_calories?: number;
  macro_target_mode?: MacroTargetMode | null;

  macro_profile?: MacroProfile | null;
  macro_approach?: MacroApproach | null;
  macro_editor_state?: string | null;
  body_weight_kg?: number | null;
  protein_g_per_kg?: number | null;
  carbs_g_per_kg?: number | null;
  fat_g_per_kg?: number | null;
  protein_g: number | null;
  carbs_g: number | null;
  fat_g: number | null;
  protein_percent?: number | null;
  carbs_percent?: number | null;
  fat_percent?: number | null;
  effective_from: string;
}

function rowToTarget(row: TargetRow): Target {
  return {
    id: row.id,
    calories: row.calories,
    baseCalories: row.base_calories ?? null,
    activityLevel: row.activity_level ?? 'none',
    weightGoal: row.weight_goal ?? 'maintain',
    weeklyRateKg: row.weekly_rate_kg ?? null,
    maintenanceCalories: row.maintenance_calories ?? null,
    goalAdjustmentCalories: row.goal_adjustment_calories ?? 0,
    macroTargetMode: row.macro_target_mode ?? 'grams',

    macroProfile: row.macro_profile ?? 'standard',
    macroApproach: row.macro_approach ?? 'percentage',
    macroEditorState: row.macro_editor_state ? JSON.parse(row.macro_editor_state) : null,
    bodyWeightKg: row.body_weight_kg ?? null,
    proteinGPerKg: row.protein_g_per_kg ?? null,
    carbsGPerKg: row.carbs_g_per_kg ?? null,
    fatGPerKg: row.fat_g_per_kg ?? null,
    proteinG: row.protein_g,
    carbsG: row.carbs_g,
    fatG: row.fat_g,
    proteinPercent: row.protein_percent ?? null,
    carbsPercent: row.carbs_percent ?? null,
    fatPercent: row.fat_percent ?? null,
    effectiveFrom: row.effective_from,
  };
}

export class TargetsRepository {
  constructor(private db: SQLiteDatabase) {}

  save(target: Target): void {
    withDatabaseErrorHandling('save calorie target', () => {
      this.db.runSync(
        `INSERT INTO targets
        (id, calories, base_calories, activity_level, weight_goal, weekly_rate_kg, maintenance_calories, goal_adjustment_calories, macro_target_mode, macro_profile, macro_approach, macro_editor_state, body_weight_kg, protein_g_per_kg, carbs_g_per_kg, fat_g_per_kg, protein_g, carbs_g, fat_g, protein_percent, carbs_percent, fat_percent, effective_from)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          target.id,
          target.calories,
          target.baseCalories ?? null,
          target.activityLevel ?? 'none',
          target.weightGoal ?? 'maintain',
          target.weeklyRateKg ?? null,
          target.maintenanceCalories ?? null,
          target.goalAdjustmentCalories ?? 0,
          target.macroTargetMode ?? 'grams',

          target.macroProfile ?? 'standard',
          target.macroApproach ?? 'percentage',
          target.macroEditorState ? JSON.stringify(target.macroEditorState) : null,
          target.bodyWeightKg ?? null,
          target.proteinGPerKg ?? null,
          target.carbsGPerKg ?? null,
          target.fatGPerKg ?? null,
          target.proteinG,
          target.carbsG,
          target.fatG,
          target.proteinPercent ?? null,
          target.carbsPercent ?? null,
          target.fatPercent ?? null,
          target.effectiveFrom,
        ]
      );
    });
  }

  findCurrent(date: string): Target | null {
    return withDatabaseErrorHandling('load calorie target', () => {
      const row = this.db.getFirstSync<TargetRow>(
        `SELECT * FROM targets
       WHERE effective_from <= ?
       ORDER BY effective_from DESC, rowid DESC
       LIMIT 1`,
        [date]
      );
      return row ? rowToTarget(row) : null;
    });
  }

  findAll(): Target[] {
    return withDatabaseErrorHandling('load calorie targets', () => {
      const rows = this.db.getAllSync<TargetRow>(
        'SELECT * FROM targets ORDER BY effective_from ASC, rowid ASC'
      );
      return rows.map(rowToTarget);
    });
  }
}
