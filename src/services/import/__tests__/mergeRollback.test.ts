import { openSqliteTestDatabase } from '@/db/testing/sqliteTestDatabase';
import { initialiseSchema } from '@/db/schema';
import { ImportService } from '../ImportService';

const food = {
  id: 'food',
  name: 'Apple',
  caloriesPer100g: 52,
  proteinPer100g: 0,
  carbsPer100g: 14,
  fatPer100g: 0,
  servingSizeG: 100,
  barcode: null,
  source: 'user',
  createdAt: '2026-01-01T00:00:00.000Z',
};

let database: ReturnType<typeof openSqliteTestDatabase>;
let service: ImportService;
beforeEach(() => {
  database = openSqliteTestDatabase(':memory:');
  initialiseSchema(database.db);
  service = new ImportService(database.db);
});
afterEach(() => database.close());

it('preserves the original record on a real duplicate ID and imports new records', () => {
  service.importData({ version: 8, foods: [food] }, 'merge');
  const result = service.importData(
    {
      version: 8,
      foods: [
        { ...food, name: 'Changed' },
        { ...food, id: 'new-food' },
      ],
    },
    'merge'
  );
  expect(result.foodsImported).toBe(1);
  expect(result.duplicateIdsSkipped).toBe(1);
  expect(database.db.getFirstSync('SELECT name FROM foods WHERE id = ?', ['food'])).toEqual({
    name: 'Apple',
  });
});

it('rolls back earlier writes when a saved meal item has a broken reference, then allows retry', () => {
  service.importData({ version: 8, foods: [{ ...food, id: 'existing' }] }, 'merge');
  const backup = {
    version: 8,
    foods: [food],
    mealComboItems: [
      { id: 'item', comboId: 'missing-combo', foodId: 'food', quantityG: 100, sortOrder: 0 },
    ],
  };
  expect(() => service.importData(backup, 'merge')).toThrow('FOREIGN KEY constraint failed');
  expect(database.db.getAllSync('SELECT id FROM foods')).toEqual([{ id: 'existing' }]);
  expect(database.db.getAllSync('SELECT id FROM meal_combo_items')).toEqual([]);
  expect(
    service.importData(
      {
        ...backup,
        mealCombos: [
          {
            id: 'missing-combo',
            name: 'Breakfast',
            createdAt: food.createdAt,
            updatedAt: food.createdAt,
          },
        ],
      },
      'merge'
    ).mealComboItemsImported
  ).toBe(1);
});

it.each(['database or disk is full', 'attempt to write a readonly database'])(
  'rolls back prior writes on %s',
  (reason) => {
    const run = database.db.runSync.bind(database.db);
    const spy = jest.spyOn(database.db, 'runSync').mockImplementation((sql, ...args) => {
      if (sql.includes('INSERT INTO app_preferences')) throw new Error(reason);
      return run(sql, ...args);
    });
    expect(() =>
      service.importData({ version: 8, foods: [food], appPreferences: { theme: 'dark' } }, 'merge')
    ).toThrow(reason);
    expect(database.db.getAllSync('SELECT id FROM foods')).toEqual([]);
    expect(database.db.getAllSync('SELECT key FROM app_preferences')).toEqual([]);
    spy.mockRestore();
  }
);

it('restores a deleted burn entry if writing its deletion marker fails', () => {
  service.importData(
    {
      version: 8,
      burnEntries: [
        {
          id: 'health-burn',
          name: 'Walking',
          date: '2026-01-01',
          durationMinutes: 30,
          caloriesBurned: 100,
          createdAt: food.createdAt,
        },
      ],
    },
    'merge'
  );
  const run = database.db.runSync.bind(database.db);
  const spy = jest.spyOn(database.db, 'runSync').mockImplementation((sql, ...args) => {
    if (sql.includes('INSERT OR REPLACE INTO deleted_health_burn_entries'))
      throw new Error('disk full');
    return run(sql, ...args);
  });
  expect(() =>
    service.importData(
      { version: 8, deletedHealthBurnEntries: [{ id: 'health-burn', deletedAt: food.createdAt }] },
      'merge'
    )
  ).toThrow('Could not merge deleted health burn entry (health-burn): disk full');
  expect(database.db.getFirstSync('SELECT id FROM burn_entries')).toEqual({ id: 'health-burn' });
  expect(database.db.getAllSync('SELECT id FROM deleted_health_burn_entries')).toEqual([]);
  spy.mockRestore();
});
