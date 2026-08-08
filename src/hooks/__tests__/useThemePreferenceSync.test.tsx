import React from 'react';
import { applyNativeWindThemePreference } from '@/utils/theme';
import { useThemePreferenceSync } from '../useThemePreferenceSync';

jest.mock('@/utils/theme', () => ({
  applyNativeWindThemePreference: jest.fn(),
}));

describe('useThemePreferenceSync', () => {
  const previousThemePreference = { current: null as 'light' | 'dark' | 'system' | null };

  beforeEach(() => {
    jest.mocked(applyNativeWindThemePreference).mockClear();
    previousThemePreference.current = null;
    jest.spyOn(React, 'useRef').mockReturnValue(previousThemePreference);
    jest.spyOn(React, 'useLayoutEffect').mockImplementation((effect) => effect());
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('preserves the native system value during first-launch bootstrap', () => {
    useThemePreferenceSync('system');

    expect(applyNativeWindThemePreference).not.toHaveBeenCalled();
  });

  it('applies explicit changes and resets to System through the shared path', () => {
    useThemePreferenceSync('system');

    useThemePreferenceSync('light');
    useThemePreferenceSync('system');

    expect(applyNativeWindThemePreference).toHaveBeenNthCalledWith(1, 'light');
    expect(applyNativeWindThemePreference).toHaveBeenNthCalledWith(2, 'system');
  });
});
