import { Alert } from 'react-native';
import type { BackupSerializer } from '@/services/backup/BackupSerializer';
import { MergeImportError } from '@/services/import/ImportService';
import { refreshStoresAfterRestore } from '@/stores/refreshAfterRestore';
import { executeImport } from '../executeImport';

jest.mock('@/stores/refreshAfterRestore', () => ({ refreshStoresAfterRestore: jest.fn() }));

beforeEach(() => jest.clearAllMocks());
afterEach(() => jest.restoreAllMocks());

it('shows merge failure details and safe retry copy without displaying completion or refreshing stores', () => {
  const error = new MergeImportError('food', 'food-1', new Error('disk full'));
  const service = {
    restore: jest.fn(() => {
      throw error;
    }),
  } as unknown as BackupSerializer;
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  const onDone = jest.fn();
  executeImport(service, { version: 8 }, 'merge', jest.fn(), onDone, jest.fn());
  expect(alert).toHaveBeenCalledTimes(1);
  expect(alert).toHaveBeenCalledWith('Import failed', error.message);
  expect(error.message).toContain('No changes were saved');
  expect(error.message).toContain('import the same backup again');
  expect(refreshStoresAfterRestore).not.toHaveBeenCalled();
  expect(onDone).toHaveBeenCalledTimes(1);
});

it('reports committed counts and skipped IDs after a successful merge', () => {
  const service = {
    restore: jest.fn(() => ({
      foodsImported: 1,
      diaryEntriesImported: 0,
      burnEntriesImported: 0,
      mealCombosImported: 0,
      duplicateIdsSkipped: 2,
    })),
  } as unknown as BackupSerializer;
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  executeImport(service, { version: 8 }, 'merge', jest.fn(), jest.fn(), jest.fn());
  expect(alert).toHaveBeenCalledWith(
    'Merge complete',
    expect.stringContaining('All merge changes were saved. Skipped 2 existing record IDs.')
  );
  expect(refreshStoresAfterRestore).toHaveBeenCalledTimes(1);
});

it('preserves overwrite completion copy', () => {
  const service = {
    restore: jest.fn(() => ({
      foodsImported: 1,
      diaryEntriesImported: 0,
      burnEntriesImported: 0,
      mealCombosImported: 0,
    })),
  } as unknown as BackupSerializer;
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  executeImport(service, { version: 8 }, 'overwrite', jest.fn(), jest.fn(), jest.fn());
  expect(alert).toHaveBeenCalledWith(
    'Import complete',
    'Imported: 1 food, 0 diary entries, 0 burn entries, 0 meal combos.'
  );
});
