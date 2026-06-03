import { useColorScheme } from 'react-native';
import { usePreferencesStore } from '@/stores/preferencesStore';
import type { ThemePreference } from '@/stores/preferencesStore';

export type ResolvedTheme = 'light' | 'dark';

export function resolveThemePreference(
  themePreference: ThemePreference,
  colorScheme: 'light' | 'dark' | 'unspecified' | null | undefined
): ResolvedTheme {
  if (themePreference === 'dark') return 'dark';
  if (themePreference === 'light') return 'light';
  return colorScheme === 'dark' ? 'dark' : 'light';
}

export function useResolvedTheme() {
  const colorScheme = useColorScheme();
  const preferences = usePreferencesStore((state) => state.preferences);
  const resolvedTheme = resolveThemePreference(preferences.theme, colorScheme);
  const isDark = resolvedTheme === 'dark';

  return { isDark, themePreference: preferences.theme, resolvedTheme };
}
