import React from 'react';
import type { ThemePreference } from '@/stores/preferencesStore';
import { applyNativeWindThemePreference } from '@/utils/theme';

/** Keep NativeWind in sync before React Native commits the frame to the screen. */
export function useThemePreferenceSync(themePreference: ThemePreference): void {
  const previousThemePreference = React.useRef<ThemePreference | null>(null);

  React.useLayoutEffect(() => {
    // app.json starts native in automatic mode. Calling NativeWind's `system`
    // setter here would replace React Native's correct initial Appearance cache
    // with "unspecified". An explicit -> System change still needs the setter
    // to remove the explicit native override.
    const shouldApply = !(themePreference === 'system' && previousThemePreference.current === null);
    if (shouldApply) {
      applyNativeWindThemePreference(themePreference);
    }
    previousThemePreference.current = themePreference;
  }, [themePreference]);
}
