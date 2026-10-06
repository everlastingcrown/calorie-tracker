import type { SQLiteBindValue, SQLiteDatabase } from 'expo-sqlite';
import { getBrandedInstallDatabase } from '@/db/brandedInstallDatabase';
import { withDatabaseErrorHandling, withDatabaseErrorHandlingAsync } from '@/db/errors';
import type { Food, InstalledFoodDatabase } from '@/types';
import type { BrandedFoodDatabaseStorageInstallOptions } from '@/services/food-database/BrandedFoodDatabaseService';

// The frozen-AU Android profile found 120 rows to be the fastest tested size: it reduced SQLite
// time 37.9% versus 40 rows without a material sustained-memory increase. Adding release provenance
// raises each row to 22 binds; the
// 2,640-bind statement uses 8.1% of Expo SDK 55's bundled SQLITE_MAX_VARIABLE_NUMBER (32,766).
const FOOD_INSERT_BATCH_SIZE = 120;
const FOOD_COLUMN_COUNT = 22;
const FOOD_BIND_BUFFER_SIZE = FOOD_INSERT_BATCH_SIZE * FOOD_COLUMN_COUNT;
const FOOD_COLUMNS = `(id, name, calories_per_100g, protein_per_100g, carbs_per_100g,
   fat_per_100g, quality, serving_size_g, serving_quantity, serving_unit, serving_description,
   serving_weights_g, serving_sizes, barcode, source, country_code, brand_name, image_url, license,
   source_updated_at, created_at, dataset_release)`;
const UPSERT_FOOD_PREFIX = `INSERT INTO foods ${FOOD_COLUMNS} VALUES `;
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
   source_updated_at=excluded.source_updated_at,
   dataset_release=excluded.dataset_release`;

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

function writeFoodBindParams(
  buffer: SQLiteBindValue[],
  offset: number,
  food: Food,
  database: InstalledFoodDatabase
): void {
  buffer[offset] = food.id;
  buffer[offset + 1] = food.name;
  buffer[offset + 2] = food.caloriesPer100g;
  buffer[offset + 3] = food.proteinPer100g ?? 0;
  buffer[offset + 4] = food.carbsPer100g ?? 0;
  buffer[offset + 5] = food.fatPer100g ?? 0;
  buffer[offset + 6] = food.quality ?? null;
  buffer[offset + 7] = food.servingSizeG;
  buffer[offset + 8] = food.servingQuantity ?? food.servingSizeG;
  buffer[offset + 9] = food.servingUnit ?? 'g';
  buffer[offset + 10] = food.servingDescription ?? null;
  buffer[offset + 11] = stringifyServingWeights(food.servingWeightsG);
  buffer[offset + 12] = food.servingSizes?.length ? JSON.stringify(food.servingSizes) : null;
  buffer[offset + 13] = food.barcode;
  buffer[offset + 14] = food.source;
  buffer[offset + 15] = food.countryCode ?? database.countryCode;
  buffer[offset + 16] = food.brandName ?? null;
  buffer[offset + 17] = food.imageUrl ?? null;
  buffer[offset + 18] = food.license ?? database.license;
  buffer[offset + 19] = food.sourceUpdatedAt ?? null;
  buffer[offset + 20] = food.createdAt;
  buffer[offset + 21] = database.version;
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
  private static installInProgress = false;

  constructor(
    private db: SQLiteDatabase,
    private getStagingDatabase: () => SQLiteDatabase = getBrandedInstallDatabase
  ) {}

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
      if (BrandedFoodDatabaseRepository.installInProgress) {
        throw new Error('A branded food database installation is already in progress');
      }
      BrandedFoodDatabaseRepository.installInProgress = true;
      let staging: SQLiteDatabase | undefined;
      try {
        const stage = this.getStagingDatabase();
        staging = stage;
        // Copy the current foods schema, including additive migrations, but no app data or FTS.
        // Recreate it before every install so interrupted staging and older schemas are discarded.
        const foodSchema = this.db.getFirstSync<{ sql: string }>(
          "SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'foods'"
        );
        if (!foodSchema) throw new Error('Food table schema is missing');
        stage.execSync('PRAGMA foreign_keys = ON');
        stage.execSync('DROP TABLE IF EXISTS foods');
        stage.execSync(foodSchema.sql);
        let processedRows = 0;
        let sqliteBatchCount = 0;
        let firstFood: Food | undefined;
        const foodBindBuffer = new Array<SQLiteBindValue>(FOOD_BIND_BUFFER_SIZE);
        const stagingTransactionStartedAt = options.onDiagnostics ? nowMs() : 0;
        let stagingBodyFinishedAt = stagingTransactionStartedAt;
        // This open transaction belongs to a different file and cannot enlist app writes.
        await stage.withTransactionAsync(async () => {
          if (options.onDiagnostics) sqliteWritesMs += nowMs() - stagingTransactionStartedAt;
          const foodUpsertStatement = await measureSqliteCall(() =>
            stage.prepareAsync(batchedUpsertSql(FOOD_INSERT_BATCH_SIZE))
          );
          try {
            for await (const chunk of foodChunks) {
              for (let offset = 0; offset < chunk.length; offset += FOOD_INSERT_BATCH_SIZE) {
                options.throwIfCancelled?.();
                const batchLength = Math.min(FOOD_INSERT_BATCH_SIZE, chunk.length - offset);
                firstFood ??= chunk[offset];
                for (let rowIndex = 0; rowIndex < batchLength; rowIndex += 1) {
                  writeFoodBindParams(
                    foodBindBuffer,
                    rowIndex * FOOD_COLUMN_COUNT,
                    chunk[offset + rowIndex],
                    database
                  );
                }

                // The fixed-size statement is prepared once. Pad its final partial batch by copying
                // the last row's already-serialized values; repeated upserts leave the same final row.
                const lastRowOffset = (batchLength - 1) * FOOD_COLUMN_COUNT;
                for (let rowIndex = batchLength; rowIndex < FOOD_INSERT_BATCH_SIZE; rowIndex += 1) {
                  const targetOffset = rowIndex * FOOD_COLUMN_COUNT;
                  for (let columnIndex = 0; columnIndex < FOOD_COLUMN_COUNT; columnIndex += 1) {
                    foodBindBuffer[targetOffset + columnIndex] =
                      foodBindBuffer[lastRowOffset + columnIndex];
                  }
                }

                await measureSqliteCall(() => foodUpsertStatement.executeAsync(foodBindBuffer));
                processedRows += batchLength;
                sqliteBatchCount += 1;
              }
              options.onRowsProcessed?.(processedRows, options.totalItems);
            }
          } finally {
            await measureSqliteCall(() => foodUpsertStatement.finalizeAsync());
          }
          if (options.onDiagnostics) stagingBodyFinishedAt = nowMs();
        });
        if (options.onDiagnostics) sqliteWritesMs += nowMs() - stagingBodyFinishedAt;

        options.throwIfCancelled?.();
        options.onCommitStarted?.();
        const commitStartedAt = options.onDiagnostics ? nowMs() : 0;
        // Publish through staging too: the singleton app connection never enters an install
        // transaction. Do not yield while writing the attached app file, so JS diary/health
        // mutations cannot run until the publication lock is released by COMMIT/ROLLBACK.
        stage.runSync('ATTACH DATABASE ? AS app_install', [this.db.databasePath]);
        try {
          stage.withTransactionSync(() => {
            stage.runSync(
              `DELETE FROM app_install.foods
             WHERE source = 'branded_database'
               AND UPPER(country_code) = UPPER(?)
               AND EXISTS (SELECT 1 FROM app_install.installed_food_databases WHERE id = ?)
               AND NOT EXISTS (SELECT 1 FROM app_install.diary_entries WHERE diary_entries.food_id = foods.id)
               AND NOT EXISTS (
                 SELECT 1 FROM app_install.meal_combo_items WHERE meal_combo_items.food_id = foods.id
               )`,
              [database.countryCode, database.id]
            );
            // WHERE avoids SQLite's INSERT SELECT / ON CONFLICT parser ambiguity. Preserve the
            // existing conflict updates and FTS triggers, including referenced food identities.
            stage.runSync(
              `INSERT INTO app_install.foods ${FOOD_COLUMNS} SELECT ${FOOD_COLUMNS.slice(1, -1)}
             FROM main.foods WHERE 1 ${UPSERT_FOOD_SUFFIX}`
            );
            stage.runSync(
              `INSERT INTO app_install.installed_food_databases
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
            );
            options.throwIfCancelled?.();
          });
        } finally {
          stage.execSync('DETACH DATABASE app_install');
          if (options.onDiagnostics) sqliteWritesMs += nowMs() - commitStartedAt;
        }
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
      } finally {
        // Cleanup failure cannot turn a committed install into an apparent failure. The next
        // attempt recreates the staging table before reading/writing it, including after a crash.
        try {
          await staging?.execAsync('DROP TABLE IF EXISTS foods');
        } catch {
          // Best effort after disk failure. This device-only file is never exported or read by UI.
        }
        BrandedFoodDatabaseRepository.installInProgress = false;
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

  async remove(database: InstalledFoodDatabase): Promise<void> {
    await withDatabaseErrorHandlingAsync('remove branded food database', async () => {
      this.db.withTransactionSync(() => {
        this.db.runSync(
          `DELETE FROM foods
           WHERE source = 'branded_database'
             AND UPPER(country_code) = UPPER(?)
             AND NOT EXISTS (SELECT 1 FROM diary_entries WHERE diary_entries.food_id = foods.id)
             AND NOT EXISTS (
               SELECT 1 FROM meal_combo_items WHERE meal_combo_items.food_id = foods.id
             )`,
          [database.countryCode]
        );
        this.db.runSync('DELETE FROM installed_food_databases WHERE id = ?', [database.id]);
      });
    });
  }

  rollbackInstall(database: InstalledFoodDatabase): void {
    withDatabaseErrorHandling('roll back branded food database install', () => {
      this.db.withTransactionSync(() => {
        this.db.runSync(
          `DELETE FROM foods
           WHERE source = 'branded_database'
             AND UPPER(country_code) = UPPER(?)
             AND NOT EXISTS (SELECT 1 FROM diary_entries WHERE diary_entries.food_id = foods.id)
             AND NOT EXISTS (
               SELECT 1 FROM meal_combo_items WHERE meal_combo_items.food_id = foods.id
             )`,
          [database.countryCode]
        );
        this.db.runSync('DELETE FROM installed_food_databases WHERE id = ?', [database.id]);
      });
    });
  }
}
