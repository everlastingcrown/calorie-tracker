import React from 'react';
import {
  resolveSystemTheme,
  resolveThemePreference,
  useResolvedThemeForPlatform,
} from '../useResolvedTheme';

const mockUseColorScheme = jest.fn<'light' | 'dark' | null, []>();
const mockPreferences: { theme: 'system' | 'light' | 'dark' } = { theme: 'system' };
jest.mock('react-native/Libraries/Utilities/useColorScheme', () => ({
  __esModule: true,
  default: () => mockUseColorScheme(),
}));

jest.mock('@/stores/preferencesStore', () => ({
  usePreferencesStore: (
    selector: (state: { preferences: typeof mockPreferences }) => typeof mockPreferences
  ) => selector({ preferences: mockPreferences }),
}));

describe('resolveThemePreference', () => {
  it('keeps explicit light and dark preferences unchanged', () => {
    expect(resolveThemePreference('light', 'dark')).toBe('light');
    expect(resolveThemePreference('dark', 'light')).toBe('dark');
  });

  it('resolves system preference to the current device color scheme', () => {
    expect(resolveThemePreference('system', 'dark')).toBe('dark');
    expect(resolveThemePreference('system', 'light')).toBe('light');
  });

  it('defaults system preference to light when the device color scheme is unavailable', () => {
    expect(resolveThemePreference('system', undefined)).toBe('light');
  });

  it('keeps the last concrete system appearance while the native reset is unspecified', () => {
    expect(resolveThemePreference('system', 'unspecified', 'dark')).toBe('dark');
    expect(resolveThemePreference('system', null, 'light')).toBe('light');
  });
});

describe('resolveSystemTheme', () => {
  it('does not mistake an explicit app override for the device appearance', () => {
    let systemTheme = resolveSystemTheme('system', null, 'dark');
    expect(systemTheme).toBe('dark');

    systemTheme = resolveSystemTheme('light', 'system', 'light', systemTheme);
    expect(systemTheme).toBe('dark');

    systemTheme = resolveSystemTheme('system', 'light', 'light', systemTheme);
    expect(systemTheme).toBe('dark');

    systemTheme = resolveSystemTheme('system', 'system', 'unspecified', systemTheme);
    expect(systemTheme).toBe('dark');

    systemTheme = resolveSystemTheme('system', 'system', 'dark', systemTheme);
    expect(systemTheme).toBe('dark');
  });

  it('updates from live device appearance changes while System remains selected', () => {
    expect(resolveSystemTheme('system', 'system', 'light', 'dark')).toBe('light');
    expect(resolveSystemTheme('system', 'system', 'dark', 'light')).toBe('dark');
  });

  it('uses an independent device appearance source even under an explicit app theme', () => {
    expect(resolveSystemTheme('light', 'light', 'dark', 'light', true)).toBe('dark');
  });
});

describe('useResolvedTheme platform behavior', () => {
  const originalWindow = globalThis.window;
  const onStoreChange = jest.fn();
  let unsubscribe: (() => void) | undefined;

  beforeEach(() => {
    mockPreferences.theme = 'system';
    mockUseColorScheme.mockReturnValue('dark');
    onStoreChange.mockClear();
    jest.spyOn(React, 'useSyncExternalStore').mockImplementation((subscribe, getSnapshot) => {
      unsubscribe = subscribe(onStoreChange);
      return getSnapshot();
    });
    jest.spyOn(React, 'useLayoutEffect').mockImplementation((effect) => {
      effect();
    });
  });

  afterEach(() => {
    unsubscribe?.();
    unsubscribe = undefined;
    jest.restoreAllMocks();
    Object.defineProperty(globalThis, 'window', {
      configurable: true,
      writable: true,
      value: originalWindow,
    });
  });

  it('does not access matchMedia on Android when window exists without that API', () => {
    Object.defineProperty(globalThis, 'window', {
      configurable: true,
      writable: true,
      value: {},
    });

    const result = useResolvedThemeForPlatform('android');

    expect(result.resolvedTheme).toBe('dark');
    expect(result.systemTheme).toBe('dark');
  });

  it('reacts to web prefers-color-scheme changes', () => {
    let matches = true;
    let onChange: (() => void) | undefined;
    const mediaQuery = {
      get matches() {
        return matches;
      },
      addEventListener: jest.fn((_event: string, listener: () => void) => {
        onChange = listener;
      }),
      removeEventListener: jest.fn(),
    };
    const matchMedia = jest.fn(() => mediaQuery);
    Object.defineProperty(globalThis, 'window', {
      configurable: true,
      writable: true,
      value: { matchMedia },
    });

    expect(useResolvedThemeForPlatform('web').systemTheme).toBe('dark');
    expect(React.useSyncExternalStore).toHaveBeenCalled();
    expect(matchMedia).toHaveBeenCalled();
    expect(mediaQuery.addEventListener).toHaveBeenCalled();

    matches = false;
    onChange?.();

    expect(onStoreChange).toHaveBeenCalledTimes(1);
    expect(useResolvedThemeForPlatform('web').systemTheme).toBe('light');
    expect(useResolvedThemeForPlatform('web').resolvedTheme).toBe('light');
    expect(matchMedia).toHaveBeenCalledWith('(prefers-color-scheme: dark)');
  });

  it('is safe during web SSR when window is unavailable', () => {
    Object.defineProperty(globalThis, 'window', {
      configurable: true,
      writable: true,
      value: undefined,
    });

    const result = useResolvedThemeForPlatform('web');

    expect(result.systemTheme).toBe('light');
  });

  it('keeps explicit Light and Dark preferences unchanged', () => {
    mockPreferences.theme = 'light';
    expect(useResolvedThemeForPlatform('android').resolvedTheme).toBe('light');

    mockPreferences.theme = 'dark';
    expect(useResolvedThemeForPlatform('android').resolvedTheme).toBe('dark');
  });
});
