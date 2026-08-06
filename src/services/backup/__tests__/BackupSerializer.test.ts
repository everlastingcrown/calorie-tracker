import type { SQLiteDatabase } from 'expo-sqlite';
import { ExportService, type ExportData } from '@/services/export/ExportService';
import { ImportService } from '@/services/import/ImportService';
import { BackupSerializer } from '../BackupSerializer';
import { FileTransport } from '../FileTransport';

jest.mock('@/services/export/ExportService', () => ({ ExportService: jest.fn() }));
jest.mock('@/services/import/ImportService', () => ({ ImportService: jest.fn() }));

const exportedAt = '2026-08-05T09:00:00.000Z';
const fixture: ExportData = {
  version: 4,
  exportedAt,
  foods: [{ id: 'food-1' } as never],
  foodReferences: [],
  diaryEntries: [{ id: 'diary-1' } as never],
  burnEntries: [{ id: 'burn-1' } as never],
  targets: [{ id: 'target-1' } as never],
  userProfile: { id: 'profile-1' } as never,
  mealCombos: [{ id: 'combo-1' } as never],
  mealComboItems: [{ id: 'item-1' } as never],
  appPreferences: {
    theme: 'dark',
    mealReminderEnabled: 'true',
    mealReminderTime: '07:45',
    preferredHealthSource: 'health_connect',
    favoriteFoodIds: JSON.stringify(['missing-branded-food', 'food-1']),
    hiddenRecentFoodIds: JSON.stringify(['missing-seed-food']),
  },
};

describe('portable backup transport', () => {
  let states: Map<SQLiteDatabase, ExportData>;

  beforeEach(() => {
    states = new Map();
    (ExportService as jest.Mock).mockImplementation((db: SQLiteDatabase) => ({
      exportData: (timestamp: string) => ({ ...states.get(db)!, exportedAt: timestamp }),
    }));
    (ImportService as jest.Mock).mockImplementation((db: SQLiteDatabase) => ({
      parse: (json: string) => JSON.parse(json),
      importData: (data: ExportData) => {
        states.set(db, data);
        return {
          foodsImported: data.foods.length,
          diaryEntriesImported: data.diaryEntries.length,
          burnEntriesImported: data.burnEntries.length,
          targetsImported: data.targets.length,
          userProfileImported: data.userProfile ? 1 : 0,
          mealCombosImported: data.mealCombos.length,
          mealComboItemsImported: data.mealComboItems.length,
        };
      },
    }));
  });

  it('round-trips app A JSON through app B byte-for-byte when metadata is fixed', () => {
    const appA = {} as SQLiteDatabase;
    const appB = {} as SQLiteDatabase;
    states.set(appA, fixture);

    const serializerA = new BackupSerializer(appA);
    const firstJson = serializerA.serialize(serializerA.createData(exportedAt));
    new BackupSerializer(appB).restoreJson(firstJson, 'overwrite');
    const serializerB = new BackupSerializer(appB);
    const secondJson = serializerB.serialize(serializerB.createData(exportedAt));

    expect(secondJson).toBe(firstJson);
    expect(JSON.parse(secondJson)).toMatchObject({
      foods: fixture.foods,
      burnEntries: fixture.burnEntries,
      mealComboItems: fixture.mealComboItems,
      appPreferences: fixture.appPreferences,
    });
  });

  it('moves canonical JSON unchanged through the file adapter', async () => {
    let contents = '';
    const file = {
      uri: 'file:///backup.json',
      text: async () => contents,
      write: (payload: string) => {
        contents = payload;
      },
    };
    const transport = new FileTransport(file);

    await transport.push('canonical-json', { existingReference: null, exportedAt });

    await expect(transport.locate()).resolves.toBe(file.uri);
    await expect(transport.pull(file.uri)).resolves.toBe('canonical-json');
  });
});
