import { Alert } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import type { HealthPermissionDisclosureProvider } from '@/services/health/HealthPermissionConsentStore';
import { continueHealthPermissionDisclosure } from '../healthPermissionDisclosureFlow';

jest.mock('expo-secure-store', () => ({
  setItemAsync: jest.fn(),
}));

describe('continueHealthPermissionDisclosure', () => {
  const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  const warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => undefined);

  beforeEach(() => {
    jest.clearAllMocks();
  });

  afterAll(() => {
    alertSpy.mockRestore();
    warnSpy.mockRestore();
  });

  it.each<[HealthPermissionDisclosureProvider, string]>([
    ['health_connect', 'Health Connect'],
    ['apple_health', 'Apple Health'],
  ])(
    'continues the %s permission request when consent storage fails',
    async (provider, providerLabel) => {
      const storageError = new Error('SecureStore unavailable');
      const requestPermissions = jest.fn();
      (SecureStore.setItemAsync as jest.Mock).mockRejectedValueOnce(storageError);

      await continueHealthPermissionDisclosure(provider, requestPermissions);

      expect(requestPermissions).toHaveBeenCalledTimes(1);
      expect(warnSpy).toHaveBeenCalledWith(
        `Unable to record health permission consent for ${providerLabel}.`,
        storageError
      );
      expect(alertSpy).toHaveBeenCalledWith(
        `Unable to save ${providerLabel} consent`,
        `Calorie Tracker could not save your health data choice. Your ${providerLabel} connection will continue.`
      );
    }
  );
});
