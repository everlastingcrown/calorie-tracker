const mockRefreshAfterExternalMutation = jest.fn();
let mockAppStateListener: ((state: string) => void) | null = null;
const mockRemove = jest.fn();

jest.mock('react-native', () => ({
  AppState: {
    addEventListener: jest.fn((_event: string, listener: (state: string) => void) => {
      mockAppStateListener = listener;
      return { remove: mockRemove };
    }),
  },
}));
jest.mock('@/stores/burnStore', () => ({
  useBurnStore: {
    getState: () => ({ refreshAfterExternalMutation: mockRefreshAfterExternalMutation }),
  },
}));
jest.mock('@/services/widget/CalorieWidget', () => ({
  refreshAndroidCalorieWidget: jest.fn(),
}));

import { refreshAndroidCalorieWidget } from '@/services/widget/CalorieWidget';
import {
  BURN_BASELINE_ROLLOVER_CHECK_INTERVAL_MS,
  startBurnBaselineRollover,
} from '../BurnBaselineRolloverService';

describe('BurnBaselineRolloverService', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.clearAllMocks();
    mockAppStateListener = null;
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('refreshes persisted burn views when the calendar day changes', () => {
    let now = new Date('2026-04-14T23:59:30');
    const stop = startBurnBaselineRollover(() => now);

    now = new Date('2026-04-15T00:00:30');
    jest.advanceTimersByTime(BURN_BASELINE_ROLLOVER_CHECK_INTERVAL_MS);

    expect(mockRefreshAfterExternalMutation).toHaveBeenCalledTimes(1);
    expect(refreshAndroidCalorieWidget).toHaveBeenCalledTimes(1);
    stop();
    expect(mockRemove).toHaveBeenCalledTimes(1);
  });

  it('checks for rollover when the app becomes active without triggering health sync', () => {
    let now = new Date('2026-04-14T20:00:00');
    const stop = startBurnBaselineRollover(() => now);

    now = new Date('2026-04-15T08:00:00');
    mockAppStateListener?.('active');

    expect(mockRefreshAfterExternalMutation).toHaveBeenCalledTimes(1);
    expect(refreshAndroidCalorieWidget).toHaveBeenCalledTimes(1);
    stop();
  });
});
