import type { SQLiteDatabase } from 'expo-sqlite';
import { BurnRepository } from '../repositories/BurnRepository';
import {
  calculateDailyTotalsFromAggregates,
  getExerciseAdjustedTargets,
} from '@/utils/historyTrends';

const { DatabaseSync } = require('node:sqlite');

describe('native exercise adjustment aggregates', () => {
  it.each(['2026-04-08', '2026-04-09'])(
    'keeps manual and signed health offsets separate with today=%s',
    (today) => {
      jest.useFakeTimers().setSystemTime(new Date(`${today}T12:00:00`));
      const db = new DatabaseSync(':memory:');
      try {
        db.exec(`
          CREATE TABLE targets (calories REAL, goal_adjustment_calories REAL, effective_from TEXT);
          INSERT INTO targets VALUES (2100, 0, '2026-04-01');
          CREATE TABLE burn_entries (
            id TEXT, name TEXT, date TEXT, duration_minutes REAL, calories_burned REAL,
            created_at TEXT, source_type TEXT DEFAULT 'manual', synced_at TEXT, source_name TEXT
          );
        `);
        const insert = db.prepare('INSERT INTO burn_entries VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)');
        const date = '2026-04-08';
        const baseline = today === date ? 1050 : 2100;
        for (const [id, sourceType, calories, source] of [
          ['manual', 'manual', 300, null],
          ['active', 'synced_active_calories', 100, 'Health Connect'],
          ['positive', 'synced_total_calories', baseline + 200, 'Garmin'],
          ['negative', 'synced_total_calories', baseline - 200, 'Apple Health'],
          ['child', 'synced_active_calories', 999, 'Garmin'],
        ] as const) {
          insert.run(
            id,
            id,
            date,
            30,
            calories,
            `${date}T12:00:00`,
            sourceType,
            `${date}T12:00:00`,
            source
          );
        }
        // Old manual entries use the existing SQLite column default.
        db.exec(`INSERT INTO burn_entries (id, name, date, duration_minutes, calories_burned, created_at)
                 VALUES ('legacy', 'legacy', '${date}', 30, 100, '${date}T12:00:00')`);
        const adapter = {
          getAllSync: (sql: string, params: unknown[] = []) => db.prepare(sql).all(...params),
          getFirstSync: (sql: string, params: unknown[] = []) => db.prepare(sql).get(...params),
        } as unknown as SQLiteDatabase;
        const totals = new BurnRepository(adapter).findDailyCaloriesByDateRange(date, date, today);
        expect(totals).toEqual([
          {
            date,
            caloriesBurned: 500,
            hasSyncedTotalCalories: true,
            exerciseAdjustments: { manual: 400, positiveHealth: 300, negativeHealth: -200 },
          },
        ]);
        const days = calculateDailyTotalsFromAggregates([], totals, [date]);
        for (const increase of [false, true]) {
          for (const reduce of [false, true]) {
            expect(getExerciseAdjustedTargets(days, () => 2100, reduce, increase)).toEqual([
              { date, calories: 2500 + (increase ? 300 : 0) - (reduce ? 200 : 0) },
            ]);
          }
        }
      } finally {
        db.close();
        jest.useRealTimers();
      }
    }
  );
});
