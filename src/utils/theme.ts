import { colorScheme } from 'nativewind';
import type { ThemePreference } from '@/stores/preferencesStore';

export function applyNativeWindThemePreference(themePreference: ThemePreference): void {
  colorScheme.set(themePreference);
}
