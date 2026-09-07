import * as SecureStore from 'expo-secure-store';

const ACTIVE_HEALTH_PROVIDER_KEY = 'active-health-sync-provider';
const SINGLE_PROVIDER_MIGRATION_KEY = 'health-connect-single-provider-migration-v1';
const LEGACY_GARMIN_KEYS = ['garmin-health-token', 'garmin-health-status'] as const;

export type HealthSyncProvider = 'health_connect' | 'apple_health';

function isHealthSyncProvider(value: unknown): value is HealthSyncProvider {
  return value === 'health_connect' || value === 'apple_health';
}

export async function getActiveHealthProvider(): Promise<HealthSyncProvider | null> {
  try {
    const migrationComplete =
      (await SecureStore.getItemAsync(SINGLE_PROVIDER_MIGRATION_KEY)) === 'complete';
    if (!migrationComplete) {
      await Promise.all(LEGACY_GARMIN_KEYS.map((key) => SecureStore.deleteItemAsync(key)));
      await SecureStore.setItemAsync(SINGLE_PROVIDER_MIGRATION_KEY, 'complete');
    }
    const stored = await SecureStore.getItemAsync(ACTIVE_HEALTH_PROVIDER_KEY);
    if (stored === 'garmin') {
      await SecureStore.deleteItemAsync(ACTIVE_HEALTH_PROVIDER_KEY);
      return null;
    }
    if (stored === 'google_fit') {
      await SecureStore.deleteItemAsync(ACTIVE_HEALTH_PROVIDER_KEY);
      return null;
    }
    return isHealthSyncProvider(stored) ? stored : null;
  } catch {
    return null;
  }
}

export async function setActiveHealthProvider(provider: HealthSyncProvider): Promise<void> {
  await SecureStore.setItemAsync(ACTIVE_HEALTH_PROVIDER_KEY, provider);
}

export async function clearActiveHealthProvider(provider?: HealthSyncProvider): Promise<void> {
  if (provider) {
    const activeProvider = await getActiveHealthProvider();
    if (activeProvider !== provider) return;
  }
  await SecureStore.deleteItemAsync(ACTIVE_HEALTH_PROVIDER_KEY);
}
