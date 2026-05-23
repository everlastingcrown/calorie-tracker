import { Platform } from 'react-native';
import { requireNativeModule } from 'expo-modules-core';

interface CalorieWidgetModule {
  refresh: () => Promise<void>;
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
  void getNativeModule()?.refresh();
}
