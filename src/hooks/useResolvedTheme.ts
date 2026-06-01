import { useColorScheme } from 'react-native';
import { usePreferencesStore } from '@/stores/preferencesStore';

export function useResolvedTheme() {
  const colorScheme = useColorScheme();
  const preferences = usePreferencesStore((state) => state.preferences);
  const isDark =
    preferences.theme === 'dark' || (preferences.theme === 'system' && colorScheme === 'dark');

  return { isDark, themePreference: preferences.theme };
}
