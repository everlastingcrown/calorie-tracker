import React from 'react';
import type { ThemePreference } from '@/stores/preferencesStore';
import { applyNativeWindThemePreference } from '@/utils/theme';

/** Keep NativeWind in sync before React Native commits the frame to the screen. */
export function useThemePreferenceSync(themePreference: ThemePreference): void {
  React.useLayoutEffect(() => {
    applyNativeWindThemePreference(themePreference);
  }, [themePreference]);
}
