import * as SecureStore from 'expo-secure-store';
import {
  getHealthPermissionConsent,
  HEALTH_PERMISSION_DISCLOSURE_VERSION,
  recordHealthPermissionConsent,
} from '../HealthPermissionConsentStore';

jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(),
  setItemAsync: jest.fn(),
}));

describe('HealthPermissionConsentStore', () => {
  beforeEach(() => jest.clearAllMocks());

  it('records provider-specific affirmative consent with its version and timestamp', async () => {
    const acceptedAt = '2026-08-15T12:00:00.000Z';

    await expect(recordHealthPermissionConsent('garmin', acceptedAt)).resolves.toEqual({
      acceptedAt,
      provider: 'garmin',
      version: HEALTH_PERMISSION_DISCLOSURE_VERSION,
    });
    expect(SecureStore.setItemAsync).toHaveBeenCalledWith(
      'health-permission-disclosure-consent:garmin',
      JSON.stringify({
        acceptedAt,
        provider: 'garmin',
        version: HEALTH_PERMISSION_DISCLOSURE_VERSION,
      })
    );
  });

  it('ignores stale or invalid consent records', async () => {
    (SecureStore.getItemAsync as jest.Mock).mockResolvedValue(
      JSON.stringify({
        acceptedAt: '2026-08-15T12:00:00.000Z',
        provider: 'health_connect',
        version: 0,
      })
    );

    await expect(getHealthPermissionConsent('health_connect')).resolves.toBeNull();
  });
});
