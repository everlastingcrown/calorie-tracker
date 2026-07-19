import { applyNativeWindThemePreference } from '../theme';

const mockSetColorScheme = jest.fn();

jest.mock('nativewind', () => ({
  colorScheme: { set: (theme: string) => mockSetColorScheme(theme) },
}));

describe('applyNativeWindThemePreference', () => {
  beforeEach(() => {
    mockSetColorScheme.mockClear();
  });

  it('keeps system mode connected to live OS appearance updates', () => {
    applyNativeWindThemePreference('system');

    expect(mockSetColorScheme).toHaveBeenCalledWith('system');
  });

  it('passes explicit light and dark overrides through unchanged', () => {
    applyNativeWindThemePreference('light');
    applyNativeWindThemePreference('dark');

    expect(mockSetColorScheme).toHaveBeenNthCalledWith(1, 'light');
    expect(mockSetColorScheme).toHaveBeenNthCalledWith(2, 'dark');
  });
});
