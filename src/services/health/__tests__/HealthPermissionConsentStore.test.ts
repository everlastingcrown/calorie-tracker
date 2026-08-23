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

  it('records Health Connect consent with its version and timestamp', async () => {
    const acceptedAt = '2026-08-15T12:00:00.000Z';

    await expect(recordHealthPermissionConsent('health_connect', acceptedAt)).resolves.toEqual({
      acceptedAt,
      provider: 'health_connect',
      version: HEALTH_PERMISSION_DISCLOSURE_VERSION,
    });
    expect(SecureStore.setItemAsync).toHaveBeenCalledWith(
      'health-permission-disclosure-consent-health_connect',
      JSON.stringify({
        acceptedAt,
        provider: 'health_connect',
        version: HEALTH_PERMISSION_DISCLOSURE_VERSION,
      })
    );
  });

  it('updates Health Connect consent after permissions change', async () => {
    const firstAcceptedAt = '2026-08-15T12:00:00.000Z';
    const updatedAcceptedAt = '2026-08-23T08:30:00.000Z';

    await recordHealthPermissionConsent('health_connect', firstAcceptedAt);
    await recordHealthPermissionConsent('health_connect', updatedAcceptedAt);

    expect(SecureStore.setItemAsync).toHaveBeenLastCalledWith(
      'health-permission-disclosure-consent-health_connect',
      JSON.stringify({
        acceptedAt: updatedAcceptedAt,
        provider: 'health_connect',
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
