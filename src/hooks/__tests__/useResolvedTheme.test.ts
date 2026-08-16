import { resolveSystemTheme, resolveThemePreference } from '../useResolvedTheme';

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
