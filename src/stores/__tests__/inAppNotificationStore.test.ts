import { usePreferencesStore } from '../preferencesStore';
import {
  claimDatasetUpdates,
  notifyDatasetApplied,
  notifyBackupResult,
  nextBackupNotificationId,
  useInAppNotificationStore,
} from '../inAppNotificationStore';

jest.mock('@/db/database', () => ({ getDatabase: jest.fn() }));

describe('session in-app notifications', () => {
  beforeEach(() => {
    usePreferencesStore.setState({
      preferences: {
        ...usePreferencesStore.getState().preferences,
        inAppNotificationsEnabled: true,
      },
    });
    useInAppNotificationStore.setState({ notifications: [], seenEvents: new Set() });
  });

  it.each(['synced', 'error', 'conflict'])('reports a backup %s result once', (state) => {
    notifyBackupResult('backup:1', 'Google Drive', { state, lastError: null });
    notifyBackupResult('backup:1', 'Google Drive', { state, lastError: null });
    expect(useInAppNotificationStore.getState().notifications).toHaveLength(1);
    expect(useInAppNotificationStore.getState().notifications[0].message).toContain('Google Drive');
    useInAppNotificationStore.getState().dismiss('backup:1');
    notifyBackupResult('backup:1', 'Google Drive', { state, lastError: null });
    expect(useInAppNotificationStore.getState().notifications).toHaveLength(0);
  });

  it('allows separate backup attempts, including repeated successes', () => {
    for (let i = 0; i < 2; i++) {
      notifyBackupResult(nextBackupNotificationId('Google Drive'), 'Google Drive', {
        state: 'synced',
        lastError: null,
      });
    }
    expect(useInAppNotificationStore.getState().notifications).toHaveLength(2);
  });

  it('suppresses backup and dataset events and clears queued banners when disabled', () => {
    notifyBackupResult('backup:1', 'Google Drive', { state: 'synced', lastError: null });
    usePreferencesStore.setState({
      preferences: {
        ...usePreferencesStore.getState().preferences,
        inAppNotificationsEnabled: false,
      },
    });
    notifyBackupResult('backup:2', 'Google Drive', {
      state: 'error',
      lastError: 'private details',
    });
    expect(useInAppNotificationStore.getState().notifications).toEqual([]);
    expect(useInAppNotificationStore.getState().claimEvent('dataset:bundled:v2')).toBe(false);
  });

  it.each(['bundled', 'branded-gb'])(
    'deduplicates each %s dataset version in this session',
    (id) => {
      const { claimEvent } = useInAppNotificationStore.getState();
      expect(claimEvent(`dataset:${id}:v2`)).toBe(true);
      expect(claimEvent(`dataset:${id}:v2`)).toBe(false);
      expect(claimEvent(`dataset:${id}:v3`)).toBe(true);
    }
  );

  it('claims bundled and branded detection results once and suppresses them after opt-out', () => {
    const updates = ['bundled-food-seed', 'off-gb'].map((databaseId) => ({
      databaseId,
      countryName: databaseId,
      installedVersion: 'v1',
      availableVersion: 'v2',
    }));
    expect(claimDatasetUpdates(updates)).toEqual(updates);
    expect(claimDatasetUpdates(updates)).toEqual([]);
    usePreferencesStore.setState({
      preferences: {
        ...usePreferencesStore.getState().preferences,
        inAppNotificationsEnabled: false,
      },
    });
    expect(
      claimDatasetUpdates(updates.map((update) => ({ ...update, availableVersion: 'v3' })))
    ).toEqual([]);
  });

  it.each(['bundled-food-seed', 'off-us'])(
    'reports %s completion separately from availability and honors opt-out',
    (databaseId) => {
      useInAppNotificationStore.getState().claimEvent(`dataset:${databaseId}:v2`);
      notifyDatasetApplied(databaseId, 'Food database', 'v2');
      notifyDatasetApplied(databaseId, 'Food database', 'v2');
      expect(useInAppNotificationStore.getState().notifications).toEqual([
        expect.objectContaining({
          kind: 'dataset',
          title: 'Dataset updated',
          message: 'Food database updated to v2.',
        }),
      ]);
      usePreferencesStore.setState({
        preferences: {
          ...usePreferencesStore.getState().preferences,
          inAppNotificationsEnabled: false,
        },
      });
      notifyDatasetApplied(databaseId, 'Food database', 'v3');
      expect(useInAppNotificationStore.getState().notifications).toEqual([]);
    }
  );

  it('does not notify about pending or signed out syncs', () => {
    for (const state of ['pending', 'signed_out']) {
      notifyBackupResult(state, 'Google Drive', { state, lastError: null });
    }
    expect(useInAppNotificationStore.getState().notifications).toEqual([]);
  });
});
