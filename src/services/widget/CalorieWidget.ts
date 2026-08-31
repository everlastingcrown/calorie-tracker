import { Platform } from 'react-native';
import { requireNativeModule } from 'expo-modules-core';
import { getDatabase } from '@/db/database';

interface CalorieWidgetModule {
  getInitialWidgetUrl: () => string | null;
  refresh: (databasePath: string) => Promise<void>;
}

let nativeModule: CalorieWidgetModule | null | undefined;
const platformOSKey = 'OS';

function getNativeModule(): CalorieWidgetModule | null {
  if (Platform[platformOSKey] !== 'android') return null;
  if (nativeModule !== undefined) return nativeModule;

  try {
    nativeModule = requireNativeModule<CalorieWidgetModule>('CalorieWidget');
  } catch {
    nativeModule = null;
  }

  return nativeModule;
}

export function refreshAndroidCalorieWidget(): void {
  const module = getNativeModule();
  if (!module) return;

  try {
    void module.refresh(getDatabase().databasePath);
  } catch {
    // Widget refresh is best-effort and should not interrupt diary or target writes.
  }
}

export function getInitialAndroidWidgetUrl(): string | null {
  const module = getNativeModule();
  if (!module) return null;

  try {
    return module.getInitialWidgetUrl();
  } catch {
    return null;
  }
}
