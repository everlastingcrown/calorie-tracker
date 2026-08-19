import * as SecureStore from 'expo-secure-store';

const ACTIVE_HEALTH_PROVIDER_KEY = 'active-health-sync-provider';

export type HealthSyncProvider = 'health_connect' | 'garmin';

export function healthSyncProviderLabel(provider: HealthSyncProvider): string {
  if (provider === 'health_connect') return 'All connected apps';
  return 'Garmin via bridge';
}

function isHealthSyncProvider(value: unknown): value is HealthSyncProvider {
  return value === 'health_connect' || value === 'garmin';
}

export async function getActiveHealthProvider(): Promise<HealthSyncProvider | null> {
  try {
    const stored = await SecureStore.getItemAsync(ACTIVE_HEALTH_PROVIDER_KEY);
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
