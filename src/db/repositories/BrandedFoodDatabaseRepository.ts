import type { SQLiteDatabase } from 'expo-sqlite';
import { withDatabaseErrorHandling, withDatabaseErrorHandlingAsync } from '@/db/errors';
import type { Food, InstalledFoodDatabase } from '@/types';
import type { BrandedFoodDatabaseStorageInstallOptions } from '@/services/food-database/BrandedFoodDatabaseService';

const FOOD_INSERT_BATCH_SIZE = 40;
const FOOD_COLUMN_COUNT = 21;
const UPSERT_FOOD_PREFIX = `INSERT INTO foods
  (id, name, calories_per_100g, protein_per_100g, carbs_per_100g,
   fat_per_100g, quality, serving_size_g, serving_quantity, serving_unit, serving_description,
   serving_weights_g, serving_sizes, barcode, source, country_code, brand_name, image_url, license,
   source_updated_at, created_at)
 VALUES `;
const UPSERT_FOOD_SUFFIX = ` ON CONFLICT(id) DO UPDATE SET
   name=excluded.name,
   calories_per_100g=excluded.calories_per_100g,
   protein_per_100g=excluded.protein_per_100g,
   carbs_per_100g=excluded.carbs_per_100g,
   fat_per_100g=excluded.fat_per_100g,
   quality=excluded.quality,
   serving_size_g=excluded.serving_size_g,
   serving_quantity=excluded.serving_quantity,
   serving_unit=excluded.serving_unit,
   serving_description=excluded.serving_description,
   serving_weights_g=excluded.serving_weights_g,
   serving_sizes=excluded.serving_sizes,
   barcode=excluded.barcode,
   source=excluded.source,
   country_code=excluded.country_code,
   brand_name=excluded.brand_name,
   image_url=excluded.image_url,
   license=excluded.license,
   source_updated_at=excluded.source_updated_at`;

interface InstalledFoodDatabaseRow {
  id: string;
  country_code: string;
  country_name: string;
  version: string;
  food_count: number;
  source: string;
  license: string | null;
  sha256: string;
  size_bytes: number | null;
  installed_at: string;
  updated_at: string;
}

function stringifyServingWeights(weights: Food['servingWeightsG']): string | null {
  return weights ? JSON.stringify(weights) : null;
}

function foodBindParams(food: Food, database: InstalledFoodDatabase): (string | number | null)[] {
  return [
    food.id,
    food.name,
    food.caloriesPer100g,
    food.proteinPer100g,
    food.carbsPer100g,
    food.fatPer100g,
    food.quality ?? null,
    food.servingSizeG,
    food.servingQuantity ?? food.servingSizeG,
    food.servingUnit ?? 'g',
    food.servingDescription ?? null,
    stringifyServingWeights(food.servingWeightsG),
    food.servingSizes?.length ? JSON.stringify(food.servingSizes) : null,
    food.barcode,
    food.source,
    food.countryCode ?? database.countryCode,
    food.brandName ?? null,
    food.imageUrl ?? null,
    food.license ?? database.license,
    food.sourceUpdatedAt ?? null,
    food.createdAt,
  ];
}

function batchedUpsertSql(rowCount: number): string {
  const row = `(${Array.from({ length: FOOD_COLUMN_COUNT }, () => '?').join(', ')})`;
  return `${UPSERT_FOOD_PREFIX}${Array.from({ length: rowCount }, () => row).join(
    ', '
  )}${UPSERT_FOOD_SUFFIX}`;
}

function rowToInstalledDatabase(row: InstalledFoodDatabaseRow): InstalledFoodDatabase {
  return {
    id: row.id,
    countryCode: row.country_code,
    countryName: row.country_name,
    version: row.version,
    foodCount: row.food_count,
    source: row.source,
    license: row.license,
    sha256: row.sha256,
    sizeBytes: row.size_bytes,
    installedAt: row.installed_at,
    updatedAt: row.updated_at,
  };
}

export class BrandedFoodDatabaseRepository {
  constructor(private db: SQLiteDatabase) {}

  findInstalled(): InstalledFoodDatabase[] {
    return withDatabaseErrorHandling('load installed food databases', () => {
      const rows = this.db.getAllSync<InstalledFoodDatabaseRow>(
        'SELECT * FROM installed_food_databases ORDER BY country_name ASC'
      );
      return rows.map(rowToInstalledDatabase);
    });
  }

  async install(
    database: InstalledFoodDatabase,
    foodChunks: AsyncIterable<readonly Food[]>,
    options: BrandedFoodDatabaseStorageInstallOptions = {}
  ): Promise<void> {
    await withDatabaseErrorHandlingAsync('install branded food database', async () => {
      const nowMs = options.nowMs ?? (() => performance.now());
      const databaseSizeBeforeBytes = options.onDiagnostics ? await this.databaseSizeBytes() : null;
      let sqliteWritesMs = 0;
      const measureSqliteCall = async <Value>(work: () => Promise<Value>): Promise<Value> => {
        if (!options.onDiagnostics) return work();
        const startedAt = nowMs();
        try {
          return await work();
        } finally {
          sqliteWritesMs += nowMs() - startedAt;
        }
      };
      // Do not use withExclusiveTransactionAsync here. Expo SQLite implements that helper with a
      // temporary native connection and closes it after COMMIT. On Android (Expo SDK 55), closing
      // that connection after this import can double-finalize a SQLite statement and abort the
      // process even though the transaction committed successfully. Keep the transaction on the
      // app's long-lived connection instead.
      let processedRows = 0;
      let sqliteBatchCount = 0;
      let firstFood: Food | undefined;
      const transactionStartedAt = options.onDiagnostics ? nowMs() : 0;
      let transactionBodyFinishedAt = transactionStartedAt;
      await this.db.withTransactionAsync(async () => {
        if (options.onDiagnostics) sqliteWritesMs += nowMs() - transactionStartedAt;
        // Keep FTS in sync incrementally so a large payload and a second full index build do not
        // occupy native memory at the same time on resource-constrained devices.
        await measureSqliteCall(() =>
          this.db.runAsync(
            `DELETE FROM foods
             WHERE source = 'branded_database'
               AND UPPER(country_code) = UPPER(?)
               AND EXISTS (SELECT 1 FROM installed_food_databases WHERE id = ?)
               AND NOT EXISTS (SELECT 1 FROM diary_entries WHERE diary_entries.food_id = foods.id)
               AND NOT EXISTS (
                 SELECT 1 FROM meal_combo_items WHERE meal_combo_items.food_id = foods.id
               )`,
            [database.countryCode, database.id]
          )
        );

        for await (const chunk of foodChunks) {
          for (let offset = 0; offset < chunk.length; offset += FOOD_INSERT_BATCH_SIZE) {
            options.throwIfCancelled?.();
            const batch = chunk.slice(offset, offset + FOOD_INSERT_BATCH_SIZE);
            firstFood ??= batch[0];
            await measureSqliteCall(() =>
              this.db.runAsync(
                batchedUpsertSql(batch.length),
                batch.flatMap((food) => foodBindParams(food, database))
              )
            );
            processedRows += batch.length;
            sqliteBatchCount += 1;
          }
          options.onRowsProcessed?.(processedRows);
        }

        options.throwIfCancelled?.();
        options.onCommitStarted?.();
        await measureSqliteCall(() =>
          this.db.runAsync(
            `INSERT INTO installed_food_databases
              (id, country_code, country_name, version, food_count, source, license, sha256,
               size_bytes, installed_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
             ON CONFLICT(id) DO UPDATE SET
               country_code=excluded.country_code,
               country_name=excluded.country_name,
               version=excluded.version,
               food_count=excluded.food_count,
               source=excluded.source,
               license=excluded.license,
               sha256=excluded.sha256,
               size_bytes=excluded.size_bytes,
               updated_at=excluded.updated_at`,
            [
              database.id,
              database.countryCode,
              database.countryName,
              database.version,
              database.foodCount,
              database.source,
              database.license,
              database.sha256,
              database.sizeBytes,
              database.installedAt,
              database.updatedAt,
            ]
          )
        );
        if (options.onDiagnostics) transactionBodyFinishedAt = nowMs();
      });
      if (options.onDiagnostics) sqliteWritesMs += nowMs() - transactionBodyFinishedAt;
      options.onCommitCompleted?.();

      if (options.onDiagnostics) {
        const databaseSizeAfterBytes = await this.databaseSizeBytes();
        const ftsStartedAt = nowMs();
        let firstValidFtsSearchSucceeded = processedRows === 0;
        if (firstFood) {
          const quotedName = `"${firstFood.name.replace(/"/g, '""')}"`;
          const result = await this.db.getFirstAsync<{ id: string }>(
            `SELECT foods.id
             FROM foods_fts
             JOIN foods ON foods.rowid = foods_fts.rowid
             WHERE foods_fts MATCH ? AND foods.id = ?
             LIMIT 1`,
            [quotedName, firstFood.id]
          );
          firstValidFtsSearchSucceeded = result?.id === firstFood.id;
        }
        options.onDiagnostics({
          sqliteWritesMs,
          sqliteBatchSize: FOOD_INSERT_BATCH_SIZE,
          sqliteBatchCount,
          sqliteRowCount: processedRows,
          databaseSizeBeforeBytes,
          databaseSizeAfterBytes,
          firstValidFtsSearchMs: nowMs() - ftsStartedAt,
          firstValidFtsSearchSucceeded,
        });
      }
    });
  }

  recoverInterruptedInstallations(): void {
    withDatabaseErrorHandling('recover branded food database installs', () => {
      this.db.runSync(
        `DELETE FROM installed_food_databases
         WHERE food_count > 0
           AND NOT EXISTS (
           SELECT 1 FROM foods
           WHERE foods.source = 'branded_database'
             AND UPPER(foods.country_code) = UPPER(installed_food_databases.country_code)
         )`
      );
    });
  }

  private async databaseSizeBytes(): Promise<number | null> {
    const pageCount = await this.db.getFirstAsync<{ page_count: number }>('PRAGMA page_count');
    const pageSize = await this.db.getFirstAsync<{ page_size: number }>('PRAGMA page_size');
    return pageCount && pageSize ? pageCount.page_count * pageSize.page_size : null;
  }

  remove(database: InstalledFoodDatabase): void {
    withDatabaseErrorHandling('remove branded food database', () => {
      this.db.withTransactionSync(() => {
        this.db.runSync(
          `DELETE FROM foods
           WHERE source = 'branded_database'
             AND UPPER(country_code) = UPPER(?)`,
          [database.countryCode]
        );
        this.db.runSync('DELETE FROM installed_food_databases WHERE id = ?', [database.id]);
      });
    });
  }
}
