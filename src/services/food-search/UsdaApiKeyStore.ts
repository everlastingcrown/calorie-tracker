import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';

const SECURE_STORE_KEY = 'usda-api-key';
const WEB_STORAGE_KEY = 'calorie-tracker:usda-api-key';

function shouldUseWebStorage(): boolean {
  return Platform.OS === 'web' || typeof globalThis.localStorage !== 'undefined';
}

export async function getStoredUsdaApiKey(): Promise<string | null> {
  if (shouldUseWebStorage()) {
    return globalThis.localStorage?.getItem(WEB_STORAGE_KEY) ?? null;
  }

  return SecureStore.getItemAsync(SECURE_STORE_KEY);
}

export async function setStoredUsdaApiKey(apiKey: string): Promise<void> {
  const trimmed = apiKey.trim();
  if (shouldUseWebStorage()) {
    if (trimmed) {
      globalThis.localStorage?.setItem(WEB_STORAGE_KEY, trimmed);
    } else {
      globalThis.localStorage?.removeItem(WEB_STORAGE_KEY);
    }
    return;
  }

  if (trimmed) {
    await SecureStore.setItemAsync(SECURE_STORE_KEY, trimmed);
  } else {
    await SecureStore.deleteItemAsync(SECURE_STORE_KEY);
  }
}

export async function clearStoredUsdaApiKey(): Promise<void> {
  await setStoredUsdaApiKey('');
}
