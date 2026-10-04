import React from 'react';
import { Text } from 'react-native';
import { act, fireEvent, render } from '@testing-library/react-native';
import { InAppBackupBanner } from '../InAppBackupBanner';
import { usePreferencesStore } from '@/stores/preferencesStore';
import {
  notifyDatasetApplied,
  notifyBackupResult,
  useInAppNotificationStore,
} from '@/stores/inAppNotificationStore';

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 59, left: 24, right: 24, bottom: 34 }),
}));
jest.mock('@/db/database', () => ({ getDatabase: jest.fn() }));

describe('InAppBackupBanner', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    usePreferencesStore.setState({
      preferences: {
        ...usePreferencesStore.getState().preferences,
        inAppNotificationsEnabled: true,
      },
    });
    useInAppNotificationStore.setState({ notifications: [], seenEvents: new Set() });
  });

  afterEach(() => jest.useRealTimers());

  it.each([false, true])('overlays safe-area chrome and dismisses on tap in dark=%s', (isDark) => {
    notifyBackupResult('backup:1', 'Google Drive', { state: 'synced', lastError: null });
    const screen = render(<InAppBackupBanner isDark={isDark} />);
    expect(screen.getByTestId('in-app-notification-overlay')).toHaveStyle({
      position: 'absolute',
      top: 63,
      left: 32,
      right: 32,
      zIndex: 1000,
      elevation: 20,
    });
    expect(screen.getByTestId('in-app-notification-overlay').props.pointerEvents).toBe('box-none');
    expect(screen.getByText('Backup synced').props.numberOfLines).toBe(1);
    expect(screen.getByText('Your Google Drive backup is up to date.').props.numberOfLines).toBe(1);
    expect(screen.getByTestId('in-app-backup-banner')).toHaveStyle({
      paddingVertical: 6,
      backgroundColor: isDark ? '#451a03' : '#fffbeb',
    });
    fireEvent.press(screen.getByRole('button', { name: 'Dismiss backup notification' }));
    expect(screen.queryByTestId('in-app-notification-overlay')).toBeNull();
  });

  it('keeps the original timeout across root rerenders and advances queued results', () => {
    notifyDatasetApplied('off-us', 'United States', 'v2');
    notifyBackupResult('backup:2', 'Google Drive', { state: 'error', lastError: null });
    const screen = render(<InAppBackupBanner isDark={false} />);
    expect(screen.getByRole('button', { name: 'Dismiss dataset notification' })).toBeTruthy();
    act(() => jest.advanceTimersByTime(3000));
    screen.rerender(<InAppBackupBanner isDark />);
    act(() => jest.advanceTimersByTime(2999));
    expect(screen.getByText('Dataset updated')).toBeTruthy();
    act(() => jest.advanceTimersByTime(1));
    expect(screen.getByText('Backup sync needs attention')).toBeTruthy();
    act(() => jest.advanceTimersByTime(6000));
    expect(screen.queryByTestId('in-app-notification-overlay')).toBeNull();
  });

  it('immediately hides notifications on opt-out', () => {
    notifyDatasetApplied('off-us', 'United States', 'v2');
    const screen = render(<InAppBackupBanner isDark={false} />);
    act(() =>
      usePreferencesStore.setState({
        preferences: {
          ...usePreferencesStore.getState().preferences,
          inAppNotificationsEnabled: false,
        },
      })
    );
    expect(screen.queryByTestId('in-app-notification-overlay')).toBeNull();
    expect(useInAppNotificationStore.getState().notifications).toEqual([]);
  });

  it('omits an empty body', () => {
    useInAppNotificationStore
      .getState()
      .notify({ id: 'title-only', title: 'Complete', message: '' });
    const screen = render(<InAppBackupBanner isDark={false} />);
    expect(screen.getByText('Complete')).toBeTruthy();
    expect(screen.UNSAFE_getAllByType(Text)).toHaveLength(1);
  });
});
