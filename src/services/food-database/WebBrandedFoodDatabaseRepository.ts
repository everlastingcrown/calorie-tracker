import type { Food, InstalledFoodDatabase } from '@/types';
import { readWebStorageArray, writeWebStorageArray } from '@/stores/webStorage';

const DATABASES_STORAGE_KEY = 'installed-food-databases';
const FOODS_STORAGE_KEY = 'foods';

function sortFoodsByName(foods: Food[]): Food[] {
  return [...foods].sort((a, b) => a.name.localeCompare(b.name));
}

export class WebBrandedFoodDatabaseRepository {
  findInstalled(): InstalledFoodDatabase[] {
    return readWebStorageArray<InstalledFoodDatabase>(DATABASES_STORAGE_KEY).sort((a, b) =>
      a.countryName.localeCompare(b.countryName)
    );
  }

  install(database: InstalledFoodDatabase, foods: Food[]): void {
    const currentInstalled = this.findInstalled();
    const installed = currentInstalled.filter((item) => item.id !== database.id);
    writeWebStorageArray(DATABASES_STORAGE_KEY, [...installed, database]);

    const referencedFoodIds = new Set([
      ...readWebStorageArray<{ foodId: string }>('diary-entries').map((entry) => entry.foodId),
      ...readWebStorageArray<{ foodId: string }>('meal-combo-items').map((item) => item.foodId),
    ]);
    const isVersionChange = currentInstalled.some((item) => item.id === database.id);
    const countryCode = database.countryCode.toUpperCase();
    const retainedFoods = readWebStorageArray<Food>(FOODS_STORAGE_KEY).filter(
      (food) =>
        !isVersionChange ||
        food.source !== 'branded_database' ||
        food.countryCode?.toUpperCase() !== countryCode ||
        referencedFoodIds.has(food.id)
    );
    const byId = new Map(retainedFoods.map((food) => [food.id, food]));
    for (const food of foods) byId.set(food.id, food);
    writeWebStorageArray(FOODS_STORAGE_KEY, sortFoodsByName([...byId.values()]));
  }

  remove(database: InstalledFoodDatabase): void {
    writeWebStorageArray(
      DATABASES_STORAGE_KEY,
      this.findInstalled().filter((item) => item.id !== database.id)
    );

    const countryCode = database.countryCode.toUpperCase();
    writeWebStorageArray(
      FOODS_STORAGE_KEY,
      readWebStorageArray<Food>(FOODS_STORAGE_KEY).filter(
        (food) =>
          food.source !== 'branded_database' || food.countryCode?.toUpperCase() !== countryCode
      )
    );
  }
}
