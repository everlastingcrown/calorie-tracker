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
      theme: 'system',
    });
  });

  it('persists unit and theme preferences to web storage', () => {
    const { usePreferencesStore } = loadPreferencesModule();

    usePreferencesStore.getState().setUnitsPreference('metric');
    usePreferencesStore.getState().setThemePreference('dark');

    expect(
      JSON.parse(globalThis.localStorage.getItem('calorie-tracker:app-preferences') ?? '')
    ).toEqual({
      units: 'metric',
      theme: 'dark',
    });

    jest.resetModules();
    const reloaded = loadPreferencesModule();
    reloaded.usePreferencesStore.getState().loadPreferences();

    expect(reloaded.usePreferencesStore.getState().preferences).toEqual({
      units: 'metric',
      theme: 'dark',
    });
  });

  it('formats energy in the selected unit', () => {
    const { formatEnergy } = loadPreferencesModule();

    expect(formatEnergy(2000, 'imperial')).toBe('2000 kcal');
    expect(formatEnergy(2000, 'metric')).toBe('8368 kJ');
  });
});
