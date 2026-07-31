import {
  DatabaseOperationError,
  formatDatabaseErrorMessage,
  withDatabaseErrorHandling,
  withDatabaseErrorHandlingAsync,
} from '@/db/errors';

describe('database error handling', () => {
  it('wraps storage failures with actionable user guidance', () => {
    expect(() =>
      withDatabaseErrorHandling('save diary entry', () => {
        throw new Error('SQLITE_FULL: database or disk is full');
      })
    ).toThrow(DatabaseOperationError);

    try {
      withDatabaseErrorHandling('save diary entry', () => {
        throw new Error('SQLITE_FULL: database or disk is full');
      });
    } catch (error) {
      expect(formatDatabaseErrorMessage(error, 'Fallback')).toContain(
        'Please check device storage space and try again.'
      );
      expect(formatDatabaseErrorMessage(error, 'Fallback')).toContain(
        'Free some space on this device'
      );
    }
  });

  it('adds a recovery suggestion for corrupted database failures', () => {
    const error = new DatabaseOperationError(
      'load diary entries',
      new Error('database disk image is malformed')
    );

    expect(formatDatabaseErrorMessage(error, 'Fallback')).toContain(
      'local database may be damaged'
    );
    expect(formatDatabaseErrorMessage(error, 'Fallback')).toContain('restore from a recent backup');
  });

  it('uses fallback copy for non-database failures', () => {
    expect(formatDatabaseErrorMessage(new Error('network down'), 'Try again later.')).toBe(
      'Try again later.'
    );
  });

  it('classifies rejected asynchronous database operations', async () => {
    await expect(
      withDatabaseErrorHandlingAsync('install branded food database', async () => {
        throw new Error('database or disk is full');
      })
    ).rejects.toMatchObject({
      kind: 'storage',
      operation: 'install branded food database',
    });
  });
});
