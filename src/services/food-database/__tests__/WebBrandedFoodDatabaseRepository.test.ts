import type { Food, InstalledFoodDatabase } from '@/types';
import { readWebStorageArray, writeWebStorageArray } from '@/stores/webStorage';
import { installMockLocalStorage } from '@/stores/testUtils/webStorageTestUtils';
import { WebBrandedFoodDatabaseRepository } from '../WebBrandedFoodDatabaseRepository';

const DATABASES_STORAGE_KEY = 'installed-food-databases';
const FOODS_STORAGE_KEY = 'foods';

function database(
  id: string,
  countryName: string,
  overrides: Partial<InstalledFoodDatabase> = {}
): InstalledFoodDatabase {
  return {
    id,
    countryCode: id.slice(-2).toUpperCase(),
    countryName,
    version: '2026-06',
    foodCount: 1,
    source: 'Open Food Facts',
    license: 'ODbL 1.0',
    sha256: id.padEnd(64, 'a').slice(0, 64),
    sizeBytes: 1024,
    installedAt: '2026-06-10T00:00:00.000Z',
    updatedAt: '2026-06-10T00:00:00.000Z',
    ...overrides,
  };
}

function food(id: string, name: string, overrides: Partial<Food> = {}): Food {
  return {
    id,
    name,
    caloriesPer100g: 380,
    proteinPer100g: 8,
    carbsPer100g: 74,
    fatPer100g: 4,
    servingSizeG: 40,
    barcode: null,
    source: 'branded_database',
    countryCode: 'US',
    brandName: 'Sample Brand',
    imageUrl: null,
    license: null,
    sourceUpdatedAt: null,
    createdAt: '2026-06-10T00:00:00.000Z',
    ...overrides,
  };
}

describe('WebBrandedFoodDatabaseRepository', () => {
  beforeEach(() => {
    installMockLocalStorage();
  });

  it('returns installed database metadata sorted by country name', () => {
    const australia = database('off-au', 'Australia');
    const unitedStates = database('off-us', 'United States');
    writeWebStorageArray(DATABASES_STORAGE_KEY, [unitedStates, australia]);

    expect(new WebBrandedFoodDatabaseRepository().findInstalled()).toEqual([
      australia,
      unitedStates,
    ]);
  });

  it('installs database metadata without foods', () => {
    const australia = database('off-au', 'Australia', { foodCount: 0 });

    new WebBrandedFoodDatabaseRepository().install(australia, []);

    expect(readWebStorageArray<InstalledFoodDatabase>(DATABASES_STORAGE_KEY)).toEqual([australia]);
    expect(readWebStorageArray<Food>(FOODS_STORAGE_KEY)).toEqual([]);
  });

  it('upserts foods and keeps them sorted by name', () => {
    const repository = new WebBrandedFoodDatabaseRepository();
    writeWebStorageArray(FOODS_STORAGE_KEY, [food('existing', 'Muesli')]);

    repository.install(database('off-us', 'United States'), [
      food('banana', 'Banana Cereal'),
      food('apple', 'Apple Cereal'),
    ]);

    expect(readWebStorageArray<Food>(FOODS_STORAGE_KEY).map((item) => item.id)).toEqual([
      'apple',
      'banana',
      'existing',
    ]);
  });

  it('replaces an installed database entry and updated foods with the same ids', () => {
    const repository = new WebBrandedFoodDatabaseRepository();
    const initialDatabase = database('off-us', 'United States', { version: '2026-05' });
    const updatedDatabase = database('off-us', 'United States', { version: '2026-06' });
    repository.install(initialDatabase, [food('off-us-1', 'Old Name')]);

    repository.install(updatedDatabase, [food('off-us-1', 'Updated Name')]);

    expect(readWebStorageArray<InstalledFoodDatabase>(DATABASES_STORAGE_KEY)).toEqual([
      updatedDatabase,
    ]);
    expect(readWebStorageArray<Food>(FOODS_STORAGE_KEY)).toEqual([
      food('off-us-1', 'Updated Name'),
    ]);
  });

  it('removes stale foods when switching versions but keeps diary references', () => {
    const repository = new WebBrandedFoodDatabaseRepository();
    repository.install(database('off-us', 'United States', { version: '2026-05' }), [
      food('retained', 'Diary Food'),
      food('stale', 'Stale Food'),
    ]);
    writeWebStorageArray('diary-entries', [{ foodId: 'retained' }]);

    repository.install(database('off-us', 'United States', { version: '2026-06' }), [
      food('new', 'New Food'),
    ]);

    expect(readWebStorageArray<Food>(FOODS_STORAGE_KEY).map((item) => item.id)).toEqual([
      'retained',
      'new',
    ]);
  });

  it('keeps installs from concurrent callers using separate repository instances', async () => {
    const firstRepository = new WebBrandedFoodDatabaseRepository();
    const secondRepository = new WebBrandedFoodDatabaseRepository();

    await Promise.all([
      Promise.resolve().then(() =>
        firstRepository.install(database('off-us', 'United States'), [food('us-food', 'US Food')])
      ),
      Promise.resolve().then(() =>
        secondRepository.install(database('off-au', 'Australia'), [food('au-food', 'AU Food')])
      ),
    ]);

    expect(new WebBrandedFoodDatabaseRepository().findInstalled().map((item) => item.id)).toEqual([
      'off-au',
      'off-us',
    ]);
    expect(readWebStorageArray<Food>(FOODS_STORAGE_KEY).map((item) => item.id)).toEqual([
      'au-food',
      'us-food',
    ]);
  });

  it('removes installed metadata and branded foods for that country only', () => {
    const repository = new WebBrandedFoodDatabaseRepository();
    const unitedStates = database('off-us', 'United States');
    const australia = database('off-au', 'Australia');
    writeWebStorageArray(DATABASES_STORAGE_KEY, [unitedStates, australia]);
    writeWebStorageArray(FOODS_STORAGE_KEY, [
      food('us-branded', 'US Branded Food', { countryCode: 'us' }),
      food('au-branded', 'AU Branded Food', { countryCode: 'AU' }),
      food('user-food', 'User Food', { source: 'user', countryCode: 'US' }),
    ]);

    repository.remove(unitedStates);

    expect(readWebStorageArray<InstalledFoodDatabase>(DATABASES_STORAGE_KEY)).toEqual([australia]);
    expect(readWebStorageArray<Food>(FOODS_STORAGE_KEY).map((item) => item.id)).toEqual([
      'au-branded',
      'user-food',
    ]);
  });
});
