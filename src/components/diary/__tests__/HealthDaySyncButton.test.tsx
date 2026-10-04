import React from 'react';
import { Animated } from 'react-native';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';
import { HealthDaySyncButton } from '../HealthDaySyncButton';
import type { BurnEntry } from '@/types';

const mockCanSyncDay = jest.fn();
const mockSyncDay = jest.fn();
jest.mock('@/services/health/HealthAutoSyncService', () => ({
  HealthAutoSyncService: jest.fn(() => ({
    canSyncDay: (...args: unknown[]) => mockCanSyncDay(...args),
    syncDay: (...args: unknown[]) => mockSyncDay(...args),
  })),
}));
jest.mock('@/hooks/useResolvedTheme', () => ({ useResolvedTheme: () => ({ isDark: true }) }));
jest.mock('@expo/vector-icons', () => ({ Ionicons: 'Icon' }));
jest.mock('expo-router', () => ({
  useFocusEffect: (effect: () => void) => require('react').useEffect(effect, [effect]),
}));
const entry: BurnEntry = {
  id: 'health-health-connect-2026-06-01',
  date: '2026-06-01',
  name: 'Health Connect active calories',
  caloriesBurned: -100,
  durationMinutes: 0,
  createdAt: '2026-06-01T12:00:00Z',
  sourceType: 'synced_active_calories',
  sourceName: 'Health Connect',
};
const label = 'Sync this day from Health Connect';
beforeEach(() => {
  jest.clearAllMocks();
  jest
    .spyOn(Animated, 'timing')
    .mockReturnValue({ start: jest.fn(), stop: jest.fn(), reset: jest.fn() });
  mockCanSyncDay.mockResolvedValue(true);
});
it('shows an accessible button, disables it until the exact entry finishes, then permits retry', async () => {
  let finish!: () => void;
  mockSyncDay.mockReturnValue(
    new Promise<void>((resolve) => {
      finish = resolve;
    })
  );
  const screen = render(<HealthDaySyncButton entry={entry} />);
  await waitFor(() => expect(screen.getByRole('button', { name: label })).toBeTruthy());
  fireEvent.press(screen.getByRole('button', { name: label }));
  expect(screen.getByTestId('health-day-sync-loading')).toBeTruthy();
  expect(screen.getByRole('button', { name: label }).props.accessibilityState).toEqual({
    disabled: true,
    busy: true,
  });
  fireEvent.press(screen.getByRole('button', { name: label }));
  expect(mockSyncDay).toHaveBeenCalledTimes(1);
  expect(mockSyncDay).toHaveBeenCalledWith(entry);
  await act(async () => finish());
  expect(screen.queryByTestId('health-day-sync-loading')).toBeNull();
  expect(screen.getByRole('button', { name: label }).props.accessibilityState.disabled).toBe(false);
});
it('displays a non-blocking error even if access was revoked', async () => {
  mockSyncDay.mockRejectedValue(new Error('Permission revoked'));
  const screen = render(<HealthDaySyncButton entry={entry} />);
  await waitFor(() => expect(screen.getByRole('button', { name: label })).toBeTruthy());
  mockCanSyncDay.mockResolvedValue(false);
  fireEvent.press(screen.getByRole('button', { name: label }));
  await waitFor(() => expect(screen.getByText('Permission revoked')).toBeTruthy());
  expect(screen.queryByRole('button', { name: label })).toBeNull();
});
it('hides the affordance when the service disallows refresh', async () => {
  mockCanSyncDay.mockResolvedValue(false);
  const screen = render(<HealthDaySyncButton entry={entry} />);
  await waitFor(() => expect(mockCanSyncDay).toHaveBeenCalledWith(entry));
  expect(screen.queryByRole('button', { name: label })).toBeNull();
});
