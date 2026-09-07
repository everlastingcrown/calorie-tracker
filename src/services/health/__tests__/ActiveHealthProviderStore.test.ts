jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(),
  setItemAsync: jest.fn(),
  deleteItemAsync: jest.fn(),
}));

import * as SecureStore from 'expo-secure-store';
import { getActiveHealthProvider } from '../ActiveHealthProviderStore';

describe('ActiveHealthProviderStore', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('restores a connected Apple Health provider', async () => {
    (SecureStore.getItemAsync as jest.Mock).mockImplementation(async (key: string) =>
      key === 'active-health-sync-provider' ? 'apple_health' : 'complete'
    );

    await expect(getActiveHealthProvider()).resolves.toBe('apple_health');
  });

  it('retires a stored Google Fit provider instead of returning it', async () => {
    (SecureStore.getItemAsync as jest.Mock).mockImplementation(async (key: string) =>
      key === 'active-health-sync-provider' ? 'google_fit' : null
    );

    await expect(getActiveHealthProvider()).resolves.toBeNull();
    expect(SecureStore.deleteItemAsync).toHaveBeenCalledWith('active-health-sync-provider');
  });

  it('clears the retired Garmin connection and removes credentials', async () => {
    (SecureStore.getItemAsync as jest.Mock).mockImplementation(async (key: string) =>
      key === 'active-health-sync-provider' ? 'garmin' : null
    );

    await expect(getActiveHealthProvider()).resolves.toBeNull();
    expect(SecureStore.deleteItemAsync).toHaveBeenCalledWith('active-health-sync-provider');
    expect(SecureStore.deleteItemAsync).toHaveBeenCalledWith('garmin-health-token');
    expect(SecureStore.deleteItemAsync).toHaveBeenCalledWith('garmin-health-status');
    expect(SecureStore.setItemAsync).toHaveBeenCalledWith(
      'health-connect-single-provider-migration-v1',
      'complete'
    );
  });
});
