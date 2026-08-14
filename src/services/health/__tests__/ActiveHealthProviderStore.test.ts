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

  it('retires a stored Google Fit provider instead of returning it', async () => {
    (SecureStore.getItemAsync as jest.Mock).mockResolvedValue('google_fit');

    await expect(getActiveHealthProvider()).resolves.toBeNull();
    expect(SecureStore.deleteItemAsync).toHaveBeenCalledWith('active-health-sync-provider');
  });
});
