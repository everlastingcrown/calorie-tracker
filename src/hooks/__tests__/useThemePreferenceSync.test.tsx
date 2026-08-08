import React from 'react';
import { applyNativeWindThemePreference } from '@/utils/theme';
import { useThemePreferenceSync } from '../useThemePreferenceSync';

jest.mock('@/utils/theme', () => ({
  applyNativeWindThemePreference: jest.fn(),
}));

describe('useThemePreferenceSync', () => {
  beforeEach(() => {
    jest.mocked(applyNativeWindThemePreference).mockClear();
    jest.spyOn(React, 'useLayoutEffect').mockImplementation((effect) => effect());
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('uses the same pre-paint sync path for first-launch System and explicit changes', () => {
    useThemePreferenceSync('system');

    expect(applyNativeWindThemePreference).toHaveBeenLastCalledWith('system');

    useThemePreferenceSync('dark');

    expect(applyNativeWindThemePreference).toHaveBeenLastCalledWith('dark');
  });
});
