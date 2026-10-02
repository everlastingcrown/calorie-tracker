import type { SQLiteDatabase } from 'expo-sqlite';
import { withDatabaseErrorHandling } from '@/db/errors';
import { isSyncedBurnChild } from '@/utils/burnEntries';
import { addExerciseAdjustment, getBurnCalorieAdjustment } from '@/utils/burnCalorieAdjustment';
import type {
  BurnEntry,
  DailyBurnTotal,
  DateBounds,
  DeletedHealthBurnEntry,
  HealthSyncDetail,
} from '@/types';

interface BurnRow {
  id: string;
  name: string;
  date: string;
  duration_minutes: number;
  calories_burned: number;
  created_at: string;
  source_type?: BurnEntry['sourceType'];
  synced_at?: string | null;
  source_name?: string | null;
  sync_details?: string | null;
}

interface DailyBurnRow {
  date: string;
  calories_burned: number;
  has_synced_total_calories?: number;
  manual_calories?: number;
  positive_health_calories?: number;
  negative_health_calories?: number;
}

function parseSyncDetails(value: string | null | undefined): HealthSyncDetail[] {
  if (!value) return [];
  try {
    const parsed = JSON.parse(value) as unknown;
    return Array.isArray(parsed) ? (parsed as HealthSyncDetail[]) : [];
  } catch {
    return [];
  }
}

function serializeSyncDetails(details: HealthSyncDetail[] | undefined): string | null {
  return details?.length ? JSON.stringify(details) : null;
}

function rowToEntry(row: BurnRow): BurnEntry {
  const syncDetails = parseSyncDetails(row.sync_details);
  return {
    id: row.id,
    name: row.name,
    date: row.date,
    durationMinutes: row.duration_minutes,
    caloriesBurned: row.calories_burned,
    createdAt: row.created_at,
    sourceType: row.source_type ?? 'manual',
    syncedAt: row.synced_at ?? null,
    sourceName: row.source_name ?? null,
    ...(syncDetails.length ? { syncDetails } : {}),
  };
}

function rowToDailyBurnTotal(row: DailyBurnRow): DailyBurnTotal {
  return {
    date: row.date,
    caloriesBurned: row.calories_burned,
    exerciseAdjustments: {
      manual: row.manual_calories ?? 0,
      positiveHealth: row.positive_health_calories ?? 0,
      negativeHealth: row.negative_health_calories ?? 0,
    },
    ...(row.has_synced_total_calories ? { hasSyncedTotalCalories: true } : {}),
  };
}

export class BurnRepository {
  constructor(private db: SQLiteDatabase) {}

  create(entry: BurnEntry): void {
    withDatabaseErrorHandling('save exercise entry', () => {
      this.db.runSync(
        `INSERT INTO burn_entries
        (id, name, date, duration_minutes, calories_burned, created_at, source_type, synced_at, source_name, sync_details)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          entry.id,
          entry.name,
          entry.date,
          entry.durationMinutes,
          entry.caloriesBurned,
          entry.createdAt,
          entry.sourceType ?? 'manual',
          entry.syncedAt ?? null,
          entry.sourceName ?? null,
          serializeSyncDetails(entry.syncDetails),
        ]
      );
    });
  }

  update(entry: BurnEntry): void {
    withDatabaseErrorHandling('update exercise entry', () => {
      this.db.runSync(
        `UPDATE burn_entries
       SET name = ?, date = ?, duration_minutes = ?, calories_burned = ?, created_at = ?, source_type = ?, synced_at = ?, source_name = ?, sync_details = ?
       WHERE id = ?`,
        [
          entry.name,
          entry.date,
          entry.durationMinutes,
          entry.caloriesBurned,
          entry.createdAt,
          entry.sourceType ?? 'manual',
          entry.syncedAt ?? null,
          entry.sourceName ?? null,
          serializeSyncDetails(entry.syncDetails),
          entry.id,
        ]
      );
    });
  }

  findAll(): BurnEntry[] {
    return withDatabaseErrorHandling('load exercise history', () => {
      const rows = this.db.getAllSync<BurnRow>(
        'SELECT * FROM burn_entries ORDER BY date ASC, created_at ASC'
      );
      return rows.map(rowToEntry);
    });
  }

  findByDate(date: string): BurnEntry[] {
    return withDatabaseErrorHandling('load exercise entries', () => {
      const rows = this.db.getAllSync<BurnRow>(
        'SELECT * FROM burn_entries WHERE date = ? ORDER BY created_at ASC',
        [date]
      );
      return rows.map(rowToEntry);
    });
  }

  findByDateRange(startDate: string, endDate: string): BurnEntry[] {
    return withDatabaseErrorHandling('load exercise history', () => {
      const rows = this.db.getAllSync<BurnRow>(
        'SELECT * FROM burn_entries WHERE date >= ? AND date <= ? ORDER BY date ASC, created_at ASC',
        [startDate, endDate]
      );
      return rows.map(rowToEntry);
    });
  }

  findDailyCaloriesByDateRange(
    startDate: string,
    endDate: string,
    today: string
  ): DailyBurnTotal[] {
    return withDatabaseErrorHandling('load exercise calorie history', () => {
      const rows = this.db.getAllSync<DailyBurnRow>(
        `WITH adjustments AS (
         SELECT entry.*,
                  CASE
                    WHEN entry.source_type = 'synced_total_calories' AND entry.date < ? THEN
                      ABS(ROUND(entry.calories_burned)) - ROUND(COALESCE(
                          (
                            SELECT target.calories - COALESCE(target.goal_adjustment_calories, 0)
                            FROM targets target
                            WHERE target.effective_from <= entry.date
                            ORDER BY target.effective_from DESC, target.rowid DESC
                            LIMIT 1
                          ),
                          0
                        ))
                    WHEN entry.source_type IN ('synced_active_calories', 'synced_total_calories')
                      THEN ABS(ROUND(entry.calories_burned))
                    ELSE MAX(0, ROUND(entry.calories_burned))
                  END AS adjustment
         FROM burn_entries entry
         WHERE entry.date >= ? AND entry.date <= ?
           AND NOT (
             entry.source_type = 'synced_active_calories'
             AND entry.source_name IS NOT NULL
             AND EXISTS (
               SELECT 1
               FROM burn_entries parent
               WHERE parent.date = entry.date
                 AND parent.source_type = 'synced_total_calories'
                 AND LOWER(parent.source_name) = LOWER(entry.source_name)
             )
           )
         )
         SELECT entry.date,
                SUM(entry.adjustment) AS calories_burned,
                SUM(CASE WHEN COALESCE(entry.source_type, 'manual') = 'manual' THEN entry.adjustment ELSE 0 END) AS manual_calories,
                SUM(CASE WHEN entry.source_type IN ('synced_active_calories', 'synced_total_calories') THEN MAX(0, entry.adjustment) ELSE 0 END) AS positive_health_calories,
                SUM(CASE WHEN entry.source_type IN ('synced_active_calories', 'synced_total_calories') THEN MIN(0, entry.adjustment) ELSE 0 END) AS negative_health_calories,
                MAX(CASE WHEN entry.source_type = 'synced_total_calories' THEN 1 ELSE 0 END) AS has_synced_total_calories
         FROM adjustments entry
         GROUP BY entry.date
         ORDER BY date ASC`,
        [today, startDate, endDate]
      );
      const totals = rows.map(rowToDailyBurnTotal);
      const currentDay = totals.find((total) => total.date === today);
      if (currentDay?.hasSyncedTotalCalories) {
        // A synced total is measured only through its sync time today. Match the
        // diary's interpolated baseline instead of treating the raw total as exercise.
        const target = this.db.getFirstSync<{
          calories: number;
          goal_adjustment_calories: number | null;
        }>(
          `SELECT calories, goal_adjustment_calories FROM targets
           WHERE effective_from <= ? ORDER BY effective_from DESC, rowid DESC LIMIT 1`,
          [today]
        );
        const goalExcludedCalories = target
          ? target.calories - (target.goal_adjustment_calories ?? 0)
          : null;
        const entries = this.findByDate(today);
        currentDay.exerciseAdjustments = { manual: 0, positiveHealth: 0, negativeHealth: 0 };
        currentDay.caloriesBurned = 0;
        for (const entry of entries) {
          if (isSyncedBurnChild(entry, entries)) continue;
          const adjustment = Math.round(getBurnCalorieAdjustment(entry, goalExcludedCalories));
          currentDay.caloriesBurned += adjustment;
          addExerciseAdjustment(currentDay.exerciseAdjustments, entry, adjustment);
        }
      }
      return totals;
    });
  }

  findDateBounds(): DateBounds | null {
    return withDatabaseErrorHandling('load exercise history date bounds', () => {
      const row = this.db.getFirstSync<{ start_date: string | null; end_date: string | null }>(
        'SELECT MIN(date) AS start_date, MAX(date) AS end_date FROM burn_entries'
      );
      if (!row?.start_date || !row.end_date) return null;
      return { startDate: row.start_date, endDate: row.end_date };
    });
  }

  delete(id: string): void {
    withDatabaseErrorHandling('delete exercise entry', () => {
      this.db.runSync('DELETE FROM burn_entries WHERE id = ?', [id]);
    });
  }

  deleteDailyHealthEntriesByDateExcept(date: string, replacementId: string | null): boolean {
    return withDatabaseErrorHandling('replace synced health entry', () => {
      const replacementFilter = replacementId ? 'AND id <> ?' : '';
      const result = this.db.runSync(
        `DELETE FROM burn_entries
         WHERE date = ?
           AND id LIKE 'health-%'
           AND source_type LIKE 'synced_%'
           ${replacementFilter}`,
        replacementId ? [date, replacementId] : [date]
      );
      return result.changes > 0;
    });
  }

  markHealthEntryDeleted(id: string, deletedAt: string): void {
    withDatabaseErrorHandling('remember deleted health entry', () => {
      this.db.runSync(
        `INSERT OR REPLACE INTO deleted_health_burn_entries
        (id, deleted_at)
       VALUES (?, ?)`,
        [id, deletedAt]
      );
    });
  }

  clearDeletedHealthEntry(id: string): void {
    withDatabaseErrorHandling('clear deleted health entry', () => {
      this.db.runSync('DELETE FROM deleted_health_burn_entries WHERE id = ?', [id]);
    });
  }

  isHealthEntryDeleted(id: string): boolean {
    return withDatabaseErrorHandling('check deleted health entry', () => {
      const row = this.db.getFirstSync<{ id: string }>(
        'SELECT id FROM deleted_health_burn_entries WHERE id = ?',
        [id]
      );
      return Boolean(row);
    });
  }

  findAllDeletedHealthEntries(): DeletedHealthBurnEntry[] {
    return withDatabaseErrorHandling('load deleted health entries', () => {
      const rows = this.db.getAllSync<{ id: string; deleted_at: string }>(
        'SELECT id, deleted_at FROM deleted_health_burn_entries ORDER BY id ASC'
      );
      return rows.map((row) => ({ id: row.id, deletedAt: row.deleted_at }));
    });
  }
}
