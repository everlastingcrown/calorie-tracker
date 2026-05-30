const STORAGE_PREFIX = 'calorie-tracker:';

function getStorage(): Storage | null {
  if (typeof globalThis.localStorage === 'undefined') return null;
  return globalThis.localStorage;
}

export function readWebStorageArray<T>(key: string): T[] {
  const storage = getStorage();
  if (!storage) return [];

  try {
    const rawValue = storage.getItem(`${STORAGE_PREFIX}${key}`);
    if (!rawValue) return [];
    const parsed = JSON.parse(rawValue);
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

export function writeWebStorageArray<T>(key: string, value: T[]): void {
  const storage = getStorage();
  if (!storage) return;
  storage.setItem(`${STORAGE_PREFIX}${key}`, JSON.stringify(value));
}

export function readWebStorageValue(key: string): string | null {
  return getStorage()?.getItem(`${STORAGE_PREFIX}${key}`) ?? null;
}

export function writeWebStorageValue(key: string, value: string): void {
  getStorage()?.setItem(`${STORAGE_PREFIX}${key}`, value);
}

export function clearWebStorageKeyForTests(key: string): void {
  getStorage()?.removeItem(`${STORAGE_PREFIX}${key}`);
}
