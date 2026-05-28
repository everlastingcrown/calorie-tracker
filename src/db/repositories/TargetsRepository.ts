import type { SQLiteDatabase } from 'expo-sqlite';
import { withDatabaseErrorHandling } from '@/db/errors';
import type { Target } from '@/types';

interface TargetRow {
  id: string;
  calories: number;
  protein_g: number | null;
  carbs_g: number | null;
  fat_g: number | null;
  effective_from: string;
}

function rowToTarget(row: TargetRow): Target {
  return {
    id: row.id,
    calories: row.calories,
    proteinG: row.protein_g,
    carbsG: row.carbs_g,
    fatG: row.fat_g,
    effectiveFrom: row.effective_from,
  };
}

export class TargetsRepository {
  constructor(private db: SQLiteDatabase) {}

  save(target: Target): void {
    withDatabaseErrorHandling('save calorie target', () => {
      this.db.runSync(
        `INSERT INTO targets
        (id, calories, protein_g, carbs_g, fat_g, effective_from)
       VALUES (?, ?, ?, ?, ?, ?)`,
        [
          target.id,
          target.calories,
          target.proteinG,
          target.carbsG,
          target.fatG,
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
