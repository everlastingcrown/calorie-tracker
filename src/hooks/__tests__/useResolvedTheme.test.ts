import { resolveThemePreference } from '../useResolvedTheme';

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
