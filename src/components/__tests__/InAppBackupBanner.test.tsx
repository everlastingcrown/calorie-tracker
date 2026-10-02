import { useEffect } from 'react';
import { InAppBackupBanner } from '../InAppBackupBanner';
import { usePreferencesStore } from '@/stores/preferencesStore';
import {
  notifyDatasetApplied,
  notifyBackupResult,
  useInAppNotificationStore,
} from '@/stores/inAppNotificationStore';

jest.mock('react', () => ({
  ...jest.requireActual('react'),
  useEffect: jest.fn(),
  useSyncExternalStore: (_subscribe: unknown, getSnapshot: () => unknown) => getSnapshot(),
  useDebugValue: () => undefined,
  useCallback: (callback: unknown) => callback,
}));

jest.mock('@/db/database', () => ({ getDatabase: jest.fn() }));

describe('InAppBackupBanner', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    (useEffect as jest.Mock).mockImplementation((effect) => effect());
    usePreferencesStore.setState({
      preferences: {
        ...usePreferencesStore.getState().preferences,
        inAppNotificationsEnabled: true,
      },
    });
    useInAppNotificationStore.setState({ notifications: [], seenEvents: new Set() });
  });

  afterEach(() => jest.useRealTimers());

  it.each([false, true])('dismisses a non-modal banner in dark=%s', (isDark) => {
    notifyBackupResult('backup:1', 'Google Drive', { state: 'synced', lastError: null });
    const banner = InAppBackupBanner({ isDark });
    expect(banner?.props.title).toBe('Backup synced');
    expect(banner?.props.isDark).toBe(isDark);
    banner?.props.onAction();
    expect(InAppBackupBanner({ isDark })).toBeNull();
  });

  it.each([false, true])(
    'renders dataset completion with the correct dismiss label in dark=%s',
    (isDark) => {
      notifyDatasetApplied('off-us', 'United States', 'v2');
      const banner = InAppBackupBanner({ isDark });
      expect(banner?.props.title).toBe('Dataset updated');
      expect(banner?.props.testID).toBe('in-app-dataset-banner');
      expect(banner?.props.actionLabel).toBe('Dismiss dataset notification');
      expect(banner?.props.isDark).toBe(isDark);
      banner?.props.onAction();
      expect(InAppBackupBanner({ isDark })).toBeNull();
    }
  );

  it('expires results in order and immediately hides them on opt-out', () => {
    notifyBackupResult('backup:1', 'Google Drive', { state: 'synced', lastError: null });
    notifyBackupResult('backup:2', 'Google Drive', { state: 'error', lastError: null });
    InAppBackupBanner({ isDark: false });
    jest.advanceTimersByTime(6000);
    expect(InAppBackupBanner({ isDark: false })?.props.title).toBe('Backup sync needs attention');
    usePreferencesStore.setState({
      preferences: {
        ...usePreferencesStore.getState().preferences,
        inAppNotificationsEnabled: false,
      },
    });
    expect(InAppBackupBanner({ isDark: false })).toBeNull();
    expect(useInAppNotificationStore.getState().notifications).toEqual([]);
  });
});
