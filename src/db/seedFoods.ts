import type { SQLiteDatabase } from 'expo-sqlite';
import { bundledFoodSeed } from '@/data/foodSeed';
import { bundledFoodSeedRelease } from '@/data/foodSeedMetadata';
import type { Food } from '@/types';

export const FOOD_SEED_VERSION_KEY = 'foods_seed_schema_version';
export const BUNDLED_FOOD_SEED_VERSION_KEY = 'foods_seed_bundled_version';
const ASYNC_SEED_BATCH_SIZE = 100;
const PREPARE_SEED_TABLE_SQL = `CREATE TEMP TABLE IF NOT EXISTS next_bundled_food_ids (
  id TEXT PRIMARY KEY NOT NULL
);
DELETE FROM next_bundled_food_ids;`;
const UPSERT_FOOD_SQL = `INSERT INTO foods
  (id, name, calories_per_100g, protein_per_100g, carbs_per_100g,
   fat_per_100g, quality, serving_size_g, serving_quantity, serving_unit, serving_description,
   serving_weights_g, serving_sizes, barcode, source, country_code, brand_name, image_url, license,
   source_updated_at, created_at, dataset_release)
 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
 ON CONFLICT(id) DO UPDATE SET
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
const DELETE_STALE_SEED_FOODS_SQL = `DELETE FROM foods
  WHERE source IN ('usda', 'afcd', 'ausnut')
    AND NOT EXISTS (SELECT 1 FROM next_bundled_food_ids next WHERE next.id = foods.id)
    AND NOT EXISTS (SELECT 1 FROM diary_entries diary WHERE diary.food_id = foods.id)
    AND NOT EXISTS (SELECT 1 FROM meal_combo_items item WHERE item.food_id = foods.id)`;
const RECORD_SEED_VERSION_SQL = `INSERT INTO app_preferences (key, value, updated_at)
  VALUES (?, ?, ?)
  ON CONFLICT(key) DO UPDATE SET
    value=excluded.value,
    updated_at=excluded.updated_at`;

function stringifyServingWeights(weights: Food['servingWeightsG']): string | null {
  return weights ? JSON.stringify(weights) : null;
}

function foodBindParams(food: Food): (string | number | null)[] {
  return [
    food.id,
    food.name,
    food.caloriesPer100g,
    food.proteinPer100g ?? 0,
    food.carbsPer100g ?? 0,
    food.fatPer100g ?? 0,
    food.quality ?? null,
    food.servingSizeG,
    food.servingQuantity ?? food.servingSizeG,
    food.servingUnit ?? 'g',
    food.servingDescription ?? null,
    stringifyServingWeights(food.servingWeightsG),
    food.servingSizes?.length ? JSON.stringify(food.servingSizes) : null,
    food.barcode,
    food.source,
    food.countryCode ?? null,
    food.brandName ?? null,
    food.imageUrl ?? null,
    food.license ?? null,
    food.sourceUpdatedAt ?? null,
    food.createdAt,
  ];
}

function yieldToUserActions(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

export function seedBundledFoods(db: SQLiteDatabase): void {
  const installed = db.getFirstSync<{ value: string }>(
    'SELECT value FROM app_preferences WHERE key = ?',
    [FOOD_SEED_VERSION_KEY]
  )?.value;
  const previouslyBundled = db.getFirstSync<{ value: string }>(
    'SELECT value FROM app_preferences WHERE key = ?',
    [BUNDLED_FOOD_SEED_VERSION_KEY]
  )?.value;

  if (previouslyBundled === bundledFoodSeedRelease.versionId) return;

  const shouldInstallBundle =
    !installed || /^[0-9]+$/.test(installed) || installed === previouslyBundled;
  if (shouldInstallBundle) {
    replaceBundledFoods(db, bundledFoodSeedRelease.versionId, bundledFoodSeed);
  }

  db.runSync(RECORD_SEED_VERSION_SQL, [
    BUNDLED_FOOD_SEED_VERSION_KEY,
    bundledFoodSeedRelease.versionId,
    new Date().toISOString(),
  ]);
}

export function replaceBundledFoods(db: SQLiteDatabase, seedVersion: string, foods: Food[]): void {
  const previousSeedVersion = db.getFirstSync<{ value: string }>(
    'SELECT value FROM app_preferences WHERE key = ?',
    [FOOD_SEED_VERSION_KEY]
  );

  if (previousSeedVersion?.value === seedVersion) return;

  const seededAt = new Date().toISOString();

  db.withTransactionSync(() => {
    db.execSync(PREPARE_SEED_TABLE_SQL);

    for (const food of foods) {
      db.runSync('INSERT INTO next_bundled_food_ids (id) VALUES (?)', [food.id]);
      db.runSync(UPSERT_FOOD_SQL, [...foodBindParams(food), seedVersion]);
    }

    // Keep removed seed rows that are referenced by diary entries or meal combos. This preserves
    // user history while allowing unreferenced rows from the previous release to be cleaned up.
    db.runSync(DELETE_STALE_SEED_FOODS_SQL);

    db.runSync(RECORD_SEED_VERSION_SQL, [FOOD_SEED_VERSION_KEY, seedVersion, seededAt]);
  });
}

export async function replaceBundledFoodsAsync(
  db: SQLiteDatabase,
  seedVersion: string,
  foods: Food[]
): Promise<void> {
  const previousSeedVersion = await db.getFirstAsync<{ value: string }>(
    'SELECT value FROM app_preferences WHERE key = ?',
    [FOOD_SEED_VERSION_KEY]
  );

  if (previousSeedVersion?.value === seedVersion) return;

  const seededAt = new Date().toISOString();

  // A long exclusive async transaction uses a second SQLite connection and rejects diary writes
  // for the duration of the seed install. Keep each synchronous transaction small instead: user
  // actions run between batches, while an interrupted install safely retries because the version
  // marker is only written after every batch succeeds.
  db.withTransactionSync(() => {
    db.execSync(PREPARE_SEED_TABLE_SQL);
  });

  for (let offset = 0; offset < foods.length; offset += ASYNC_SEED_BATCH_SIZE) {
    const batch = foods.slice(offset, offset + ASYNC_SEED_BATCH_SIZE);
    db.withTransactionSync(() => {
      for (const food of batch) {
        db.runSync('INSERT INTO next_bundled_food_ids (id) VALUES (?)', [food.id]);
        db.runSync(UPSERT_FOOD_SQL, [...foodBindParams(food), seedVersion]);
      }
    });
    await yieldToUserActions();
  }

  db.withTransactionSync(() => {
    db.runSync(DELETE_STALE_SEED_FOODS_SQL);
    db.runSync(RECORD_SEED_VERSION_SQL, [FOOD_SEED_VERSION_KEY, seedVersion, seededAt]);
  });
}
