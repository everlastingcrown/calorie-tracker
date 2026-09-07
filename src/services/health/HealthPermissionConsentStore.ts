import * as SecureStore from 'expo-secure-store';

export type HealthPermissionDisclosureProvider = 'health_connect' | 'apple_health';

export const HEALTH_PERMISSION_DISCLOSURE_VERSION = 1;

export interface HealthPermissionConsentRecord {
  acceptedAt: string;
  provider: HealthPermissionDisclosureProvider;
  version: number;
}

const STORAGE_KEY_PREFIX = 'health-permission-disclosure-consent';

function storageKey(provider: HealthPermissionDisclosureProvider): string {
  // SecureStore keys may only contain alphanumeric characters, `.`, `-`, and `_`.
  return `${STORAGE_KEY_PREFIX}-${provider}`;
}

export async function recordHealthPermissionConsent(
  provider: HealthPermissionDisclosureProvider,
  acceptedAt = new Date().toISOString()
): Promise<HealthPermissionConsentRecord> {
  const record: HealthPermissionConsentRecord = {
    acceptedAt,
    provider,
    version: HEALTH_PERMISSION_DISCLOSURE_VERSION,
  };
  await SecureStore.setItemAsync(storageKey(provider), JSON.stringify(record));
  return record;
}

export async function getHealthPermissionConsent(
  provider: HealthPermissionDisclosureProvider
): Promise<HealthPermissionConsentRecord | null> {
  const stored = await SecureStore.getItemAsync(storageKey(provider));
  if (!stored) return null;

  try {
    const record = JSON.parse(stored) as Partial<HealthPermissionConsentRecord>;
    if (
      record.version !== HEALTH_PERMISSION_DISCLOSURE_VERSION ||
      record.provider !== provider ||
      typeof record.acceptedAt !== 'string'
    ) {
      return null;
    }
    return record as HealthPermissionConsentRecord;
  } catch {
    return null;
  }
}
