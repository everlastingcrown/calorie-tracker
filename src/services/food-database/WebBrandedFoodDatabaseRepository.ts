import type { Food, InstalledFoodDatabase } from '@/types';
import { readWebStorageArray, writeWebStorageArray } from '@/stores/webStorage';
import type { BrandedFoodDatabaseStorageInstallOptions } from './BrandedFoodDatabaseService';

const DATABASES_STORAGE_KEY = 'installed-food-databases';
const FOODS_STORAGE_KEY = 'foods';
let installQueue = Promise.resolve();

function sortFoodsByName(foods: Food[]): Food[] {
  return [...foods].sort((a, b) => a.name.localeCompare(b.name));
}

export class WebBrandedFoodDatabaseRepository {
  findInstalled(): InstalledFoodDatabase[] {
    return readWebStorageArray<InstalledFoodDatabase>(DATABASES_STORAGE_KEY).sort((a, b) =>
      a.countryName.localeCompare(b.countryName)
    );
  }

  install(
    database: InstalledFoodDatabase,
    foodChunks: AsyncIterable<readonly Food[]>,
    options: BrandedFoodDatabaseStorageInstallOptions = {}
  ): Promise<void> {
    const operation = installQueue.then(() => this.installLocked(database, foodChunks, options));
    installQueue = operation.catch(() => undefined);
    return operation;
  }

  private async installLocked(
    database: InstalledFoodDatabase,
    foodChunks: AsyncIterable<readonly Food[]>,
    options: BrandedFoodDatabaseStorageInstallOptions
  ): Promise<void> {
    const currentInstalled = readWebStorageArray<InstalledFoodDatabase>(DATABASES_STORAGE_KEY);
    const currentFoods = readWebStorageArray<Food>(FOODS_STORAGE_KEY);
    const installed = currentInstalled.filter((item) => item.id !== database.id);

    const referencedFoodIds = new Set([
      ...readWebStorageArray<{ foodId: string }>('diary-entries').map((entry) => entry.foodId),
      ...readWebStorageArray<{ foodId: string }>('meal-combo-items').map((item) => item.foodId),
    ]);
    const isVersionChange = currentInstalled.some((item) => item.id === database.id);
    const countryCode = database.countryCode.toUpperCase();
    const retainedFoods = currentFoods.filter(
      (food) =>
        !isVersionChange ||
        food.source !== 'branded_database' ||
        food.countryCode?.toUpperCase() !== countryCode ||
        referencedFoodIds.has(food.id)
    );
    const byId = new Map(retainedFoods.map((food) => [food.id, food]));
    let processedItems = 0;
    for await (const foods of foodChunks) {
      options.throwIfCancelled?.();
      for (const food of foods) byId.set(food.id, food);
      processedItems += foods.length;
      options.onRowsProcessed?.(processedItems, options.totalItems);
    }
    // Consume the potentially failing ingestion before changing either storage key. Web is only a
    // test surface, but it should not advertise metadata for a payload that failed validation.
    options.throwIfCancelled?.();
    options.onCommitStarted?.();
    try {
      writeWebStorageArray(FOODS_STORAGE_KEY, sortFoodsByName([...byId.values()]));
      options.throwIfCancelled?.();
      writeWebStorageArray(DATABASES_STORAGE_KEY, [...installed, database]);
      options.throwIfCancelled?.();
    } catch (error) {
      // localStorage has no transaction primitive, so restore both snapshots before surfacing a
      // cancellation or write failure.
      writeWebStorageArray(FOODS_STORAGE_KEY, currentFoods);
      writeWebStorageArray(DATABASES_STORAGE_KEY, currentInstalled);
      throw error;
    }
    options.onCommitCompleted?.();
  }

  remove(database: InstalledFoodDatabase): void {
    writeWebStorageArray(
      DATABASES_STORAGE_KEY,
      this.findInstalled().filter((item) => item.id !== database.id)
    );

    const countryCode = database.countryCode.toUpperCase();
    const referencedFoodIds = new Set([
      ...readWebStorageArray<{ foodId: string }>('diary-entries').map((entry) => entry.foodId),
      ...readWebStorageArray<{ foodId: string }>('meal-combo-items').map((item) => item.foodId),
    ]);
    writeWebStorageArray(
      FOODS_STORAGE_KEY,
      readWebStorageArray<Food>(FOODS_STORAGE_KEY).filter(
        (food) =>
          food.source !== 'branded_database' ||
          food.countryCode?.toUpperCase() !== countryCode ||
          referencedFoodIds.has(food.id)
      )
    );
  }

  rollbackInstall(database: InstalledFoodDatabase): void {
    writeWebStorageArray(
      DATABASES_STORAGE_KEY,
      this.findInstalled().filter((item) => item.id !== database.id)
    );
    const referencedFoodIds = new Set([
      ...readWebStorageArray<{ foodId: string }>('diary-entries').map((entry) => entry.foodId),
      ...readWebStorageArray<{ foodId: string }>('meal-combo-items').map((item) => item.foodId),
    ]);
    const countryCode = database.countryCode.toUpperCase();
    writeWebStorageArray(
      FOODS_STORAGE_KEY,
      readWebStorageArray<Food>(FOODS_STORAGE_KEY).filter(
        (food) =>
          food.source !== 'branded_database' ||
          food.countryCode?.toUpperCase() !== countryCode ||
          referencedFoodIds.has(food.id)
      )
    );
  }
}
