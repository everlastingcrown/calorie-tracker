import { installMockLocalStorage } from '../testUtils/webStorageTestUtils';

function loadPreferencesModule() {
  jest.doMock('@/db/database', () => ({
    getDatabase: jest.fn(),
  }));
  jest.doMock('react-native', () => {
    return {
      Platform: {
        OS: 'web',
      },
    };
  });
  return require('../preferencesStore') as typeof import('../preferencesStore');
}

describe('preferencesStore web persistence', () => {
  beforeEach(() => {
    jest.resetModules();
    installMockLocalStorage();
    globalThis.localStorage.clear();
  });

  it('loads default preferences when none are stored', () => {
    const { usePreferencesStore } = loadPreferencesModule();

    usePreferencesStore.getState().loadPreferences();

    expect(usePreferencesStore.getState().preferences).toEqual({
      units: 'imperial',
      measurementSystem: 'metric',
      theme: 'system',
      countryCode: null,
    });
  });

  it('persists unit, measurement, theme, and country preferences to web storage', () => {
    const { usePreferencesStore } = loadPreferencesModule();

    usePreferencesStore.getState().setUnitsPreference('metric');
    usePreferencesStore.getState().setMeasurementSystemPreference('imperial');
    usePreferencesStore.getState().setThemePreference('dark');
    usePreferencesStore.getState().setCountryCodePreference('AU');

    expect(
      JSON.parse(globalThis.localStorage.getItem('calorie-tracker:app-preferences') ?? '')
    ).toEqual({
      units: 'metric',
      measurementSystem: 'imperial',
      theme: 'dark',
      countryCode: 'AU',
    });

    jest.resetModules();
    const reloaded = loadPreferencesModule();
    reloaded.usePreferencesStore.getState().loadPreferences();

    expect(reloaded.usePreferencesStore.getState().preferences).toEqual({
      units: 'metric',
      measurementSystem: 'imperial',
      theme: 'dark',
      countryCode: 'AU',
    });
  });

  it('formats energy in the selected unit', () => {
    const { formatEnergy } = loadPreferencesModule();

    expect(formatEnergy(2000, 'imperial')).toBe('2000 kcal');
    expect(formatEnergy(2000, 'metric')).toBe('8368 kJ');
  });
});
