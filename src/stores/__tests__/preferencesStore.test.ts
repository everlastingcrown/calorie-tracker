import { installMockLocalStorage } from '../testUtils/webStorageTestUtils';

const mockDb = {
  getFirstSync: jest.fn(),
  runSync: jest.fn(),
};

function loadPreferencesModule({
  platform = 'web',
  locales = [{ regionCode: 'AU', languageRegionCode: 'AU', languageTag: 'en-AU' }],
}: {
  platform?: string;
  locales?: Array<{
    regionCode?: string | null;
    languageRegionCode?: string | null;
    languageTag?: string;
  }>;
} = {}) {
  jest.doMock('@/db/database', () => ({
    getDatabase: jest.fn(() => mockDb),
  }));
  jest.doMock('expo-localization', () => ({
    getLocales: jest.fn(() => locales),
  }));
  jest.doMock('react-native', () => {
    return {
      Platform: {
        OS: platform,
      },
    };
  });
  return require('../preferencesStore') as typeof import('../preferencesStore');
}

describe('preferencesStore web persistence', () => {
  beforeEach(() => {
    jest.resetModules();
    jest.clearAllMocks();
    installMockLocalStorage();
    globalThis.localStorage.clear();
  });

  it.each(['auto', 'notify', 'manual'] as const)(
    'persists dataset strategy %s across reloads',
    (strategy) => {
      const { usePreferencesStore } = loadPreferencesModule();
      usePreferencesStore.getState().loadPreferences();
      usePreferencesStore.getState().setDatasetUpdateStrategy(strategy);
      usePreferencesStore.getState().loadPreferences();
      expect(usePreferencesStore.getState().preferences.datasetUpdateStrategy).toBe(strategy);
    }
  );

  it.each([undefined, 'invalid'])(
    'defaults legacy or invalid dataset strategy to notify',
    (value) => {
      globalThis.localStorage.setItem(
        'calorie-tracker:app-preferences',
        JSON.stringify({ datasetUpdateStrategy: value })
      );
      const { usePreferencesStore } = loadPreferencesModule();
      usePreferencesStore.getState().loadPreferences();
      expect(usePreferencesStore.getState().preferences.datasetUpdateStrategy).toBe('notify');
    }
  );

  it('detects and stores the country from the device locale when none is stored', () => {
    const { usePreferencesStore } = loadPreferencesModule();

    usePreferencesStore.getState().loadPreferences();

    expect(usePreferencesStore.getState().preferences).toEqual({
      units: 'imperial',
      measurementSystem: 'metric',
      theme: 'system',
      calorieSummaryMode: 'target',
      countryCode: 'AU',
      foodSeedVersionId: null,
      datasetUpdateStrategy: 'notify',
      collapsedDiarySections: ['saved_meals'],
      hiddenDiarySections: [],
      inAppNotificationsEnabled: true,
      showEatAgainSuggestions: true,
      increaseTargetForPositiveExercise: true,
      reduceTargetForNegativeExercise: true,
      mealReminderEnabled: false,
      mealReminderTime: '20:00',
      preferredHealthSource: null,
      mealTypeTimeBuckets: [
        { startTime: '00:00', endTime: '10:00', mealType: 'breakfast' },
        { startTime: '10:00', endTime: '14:00', mealType: 'lunch' },
        { startTime: '17:00', endTime: '21:00', mealType: 'dinner' },
      ],
    });
    expect(
      JSON.parse(globalThis.localStorage.getItem('calorie-tracker:app-preferences') ?? '')
    ).toEqual({
      units: 'imperial',
      measurementSystem: 'metric',
      theme: 'system',
      calorieSummaryMode: 'target',
      countryCode: 'AU',
      foodSeedVersionId: null,
      datasetUpdateStrategy: 'notify',
      collapsedDiarySections: ['saved_meals'],
      hiddenDiarySections: [],
      inAppNotificationsEnabled: true,
      showEatAgainSuggestions: true,
      increaseTargetForPositiveExercise: true,
      reduceTargetForNegativeExercise: true,
      mealReminderEnabled: false,
      mealReminderTime: '20:00',
      preferredHealthSource: null,
      mealTypeTimeBuckets: [
        { startTime: '00:00', endTime: '10:00', mealType: 'breakfast' },
        { startTime: '10:00', endTime: '14:00', mealType: 'lunch' },
        { startTime: '17:00', endTime: '21:00', mealType: 'dinner' },
      ],
    });
  });

  it('falls back to the locale language tag when the region code is unavailable', () => {
    const { detectCountryCodeFromDeviceLocale } = loadPreferencesModule({
      locales: [{ regionCode: null, languageRegionCode: null, languageTag: 'en-HK' }],
    });

    expect(detectCountryCodeFromDeviceLocale()).toBe('HK');
  });

  it('preserves an explicit empty country preference', () => {
    globalThis.localStorage.setItem(
      'calorie-tracker:app-preferences',
      JSON.stringify({
        units: 'imperial',
        measurementSystem: 'metric',
        theme: 'system',
        countryCode: null,
        foodSeedVersionId: null,
        datasetUpdateStrategy: 'notify',
      })
    );
    const { usePreferencesStore } = loadPreferencesModule();

    usePreferencesStore.getState().loadPreferences();

    expect(usePreferencesStore.getState().preferences.countryCode).toBeNull();
  });

  it('persists unit, measurement, theme, and country preferences to web storage', () => {
    const { usePreferencesStore } = loadPreferencesModule();

    usePreferencesStore.getState().setUnitsPreference('metric');
    usePreferencesStore.getState().setMeasurementSystemPreference('imperial');
    usePreferencesStore.getState().setThemePreference('dark');
    usePreferencesStore.getState().setCalorieSummaryModePreference('remaining');
    usePreferencesStore.getState().setCountryCodePreference('AU');
    usePreferencesStore.getState().setFoodSeedVersionPreference('2.0.0+20260719T091437Z');
    usePreferencesStore.getState().setDiarySectionCollapsed('breakfast', true);
    usePreferencesStore.getState().setDiarySectionCollapsed('exercise', true);
    usePreferencesStore.getState().setDiarySectionCollapsed('quick_add_foods', true);
    usePreferencesStore.getState().setDiarySectionVisible('lunch', false);
    usePreferencesStore.getState().setDiarySectionVisible('saved_meals', false);
    usePreferencesStore.getState().setDiarySectionVisible('quick_add_foods', false);
    usePreferencesStore.getState().setShowEatAgainSuggestions(false);
    usePreferencesStore
      .getState()
      .setMealTypeTimeBuckets([{ startTime: '08:00', endTime: '11:00', mealType: 'snack' }]);

    expect(
      JSON.parse(globalThis.localStorage.getItem('calorie-tracker:app-preferences') ?? '')
    ).toEqual({
      units: 'metric',
      measurementSystem: 'imperial',
      theme: 'dark',
      calorieSummaryMode: 'remaining',
      countryCode: 'AU',
      foodSeedVersionId: '2.0.0+20260719T091437Z',
      datasetUpdateStrategy: 'notify',
      collapsedDiarySections: ['saved_meals', 'quick_add_foods', 'breakfast', 'exercise'],
      hiddenDiarySections: ['saved_meals', 'quick_add_foods', 'lunch'],
      inAppNotificationsEnabled: true,
      showEatAgainSuggestions: false,
      increaseTargetForPositiveExercise: true,
      reduceTargetForNegativeExercise: true,
      mealReminderEnabled: false,
      mealReminderTime: '20:00',
      preferredHealthSource: null,
      mealTypeTimeBuckets: [{ startTime: '08:00', endTime: '11:00', mealType: 'snack' }],
    });

    jest.resetModules();
    const reloaded = loadPreferencesModule();
    reloaded.usePreferencesStore.getState().loadPreferences();

    expect(reloaded.usePreferencesStore.getState().preferences).toEqual({
      units: 'metric',
      measurementSystem: 'imperial',
      theme: 'dark',
      calorieSummaryMode: 'remaining',
      countryCode: 'AU',
      foodSeedVersionId: '2.0.0+20260719T091437Z',
      datasetUpdateStrategy: 'notify',
      collapsedDiarySections: ['saved_meals', 'quick_add_foods', 'breakfast', 'exercise'],
      hiddenDiarySections: ['saved_meals', 'quick_add_foods', 'lunch'],
      inAppNotificationsEnabled: true,
      showEatAgainSuggestions: false,
      increaseTargetForPositiveExercise: true,
      reduceTargetForNegativeExercise: true,
      mealReminderEnabled: false,
      mealReminderTime: '20:00',
      preferredHealthSource: null,
      mealTypeTimeBuckets: [{ startTime: '08:00', endTime: '11:00', mealType: 'snack' }],
    });
  });

  it('defaults both exercise target adjustments on and persists each preference', () => {
    const { usePreferencesStore } = loadPreferencesModule();

    expect(usePreferencesStore.getState().preferences).toMatchObject({
      increaseTargetForPositiveExercise: true,
      reduceTargetForNegativeExercise: true,
    });

    usePreferencesStore.getState().setIncreaseTargetForPositiveExercise(false);
    usePreferencesStore.getState().setReduceTargetForNegativeExercise(false);

    expect(usePreferencesStore.getState().preferences).toMatchObject({
      increaseTargetForPositiveExercise: false,
      reduceTargetForNegativeExercise: false,
    });
    expect(
      JSON.parse(globalThis.localStorage.getItem('calorie-tracker:app-preferences') ?? '')
    ).toMatchObject({
      increaseTargetForPositiveExercise: false,
      reduceTargetForNegativeExercise: false,
    });
  });

  it('persists portable reminder intent and preferred health source', () => {
    const { usePreferencesStore } = loadPreferencesModule();
    usePreferencesStore.getState().loadPreferences();

    usePreferencesStore.getState().setMealReminderPreference(true, '07:45');
    usePreferencesStore
      .getState()
      .setPreferredHealthSource('com.garmin.android.apps.connectmobile');

    expect(usePreferencesStore.getState().preferences).toMatchObject({
      mealReminderEnabled: true,
      mealReminderTime: '07:45',
      preferredHealthSource: 'com.garmin.android.apps.connectmobile',
    });
    expect(
      JSON.parse(globalThis.localStorage.getItem('calorie-tracker:app-preferences') ?? '')
    ).toMatchObject({
      mealReminderEnabled: true,
      mealReminderTime: '07:45',
      preferredHealthSource: 'com.garmin.android.apps.connectmobile',
    });
  });

  it('clears a retired provider preference so all Health Connect sources are the default', () => {
    globalThis.localStorage.setItem(
      'calorie-tracker:app-preferences',
      JSON.stringify({ preferredHealthSource: 'google_fit' })
    );
    const { usePreferencesStore } = loadPreferencesModule();

    usePreferencesStore.getState().loadPreferences();

    expect(usePreferencesStore.getState().preferences.preferredHealthSource).toBeNull();
  });

  it('ignores unknown persisted diary sections and expands a section when requested', () => {
    globalThis.localStorage.setItem(
      'calorie-tracker:app-preferences',
      JSON.stringify({ collapsedDiarySections: ['lunch', 'unknown'] })
    );
    const { usePreferencesStore } = loadPreferencesModule();

    usePreferencesStore.getState().loadPreferences();
    usePreferencesStore.getState().setDiarySectionCollapsed('lunch', false);

    expect(usePreferencesStore.getState().preferences.collapsedDiarySections).toEqual([]);
  });

  it('ignores unknown hidden diary sections and restores a category when requested', () => {
    globalThis.localStorage.setItem(
      'calorie-tracker:app-preferences',
      JSON.stringify({ hiddenDiarySections: ['lunch', 'unknown'] })
    );
    const { usePreferencesStore } = loadPreferencesModule();

    usePreferencesStore.getState().loadPreferences();
    usePreferencesStore.getState().setDiarySectionVisible('lunch', true);

    expect(usePreferencesStore.getState().preferences.hiddenDiarySections).toEqual([]);
  });

  it('keeps new categories visible when upgrading legacy web preferences', () => {
    globalThis.localStorage.setItem(
      'calorie-tracker:app-preferences',
      JSON.stringify({ hiddenDiarySections: ['lunch'] })
    );
    const { usePreferencesStore } = loadPreferencesModule();

    usePreferencesStore.getState().loadPreferences();

    expect(usePreferencesStore.getState().preferences.hiddenDiarySections).toEqual(['lunch']);
  });

  it('formats energy in the selected unit', () => {
    const {
      convertEnergyInputValue,
      energyUnitLabel,
      formatEnergy,
      formatEnergyInputValue,
      formatEnergyPer100g,
      formatEnergyValue,
      formatSignedEnergy,
      preferredEnergyInputToKcal,
    } = loadPreferencesModule();

    expect(formatEnergy(2000, 'imperial')).toBe('2000 kcal');
    expect(formatEnergy(2000, 'metric')).toBe('8368 kJ');
    expect(energyUnitLabel('imperial')).toBe('kcal');
    expect(energyUnitLabel('metric')).toBe('kJ');
    expect(formatEnergyValue(123.4, 'imperial')).toBe('123');
    expect(formatEnergyValue(123.4, 'metric')).toBe('516');
    expect(formatEnergyInputValue(123.4, 'metric')).toBe('516');
    expect(preferredEnergyInputToKcal(418.4, 'metric')).toBeCloseTo(100);
    expect(preferredEnergyInputToKcal(100, 'imperial')).toBe(100);
    expect(convertEnergyInputValue('2000', 'imperial', 'metric')).toBe('8368');
    expect(convertEnergyInputValue('8368', 'metric', 'imperial')).toBe('2000');
    expect(convertEnergyInputValue('', 'imperial', 'metric')).toBe('');
    expect(convertEnergyInputValue('not a number', 'imperial', 'metric')).toBe('not a number');
    expect(formatSignedEnergy(50, 'imperial')).toBe('+50 kcal');
    expect(formatSignedEnergy(-50, 'imperial')).toBe('-50 kcal');
    expect(formatSignedEnergy(0, 'imperial')).toBe('0 kcal');
    expect(formatEnergyPer100g(100, 'imperial')).toBe('100 kcal / 100g');
    expect(formatEnergyPer100g(100, 'imperial', '/100g')).toBe('100 kcal/100g');
  });

  it('detects and stores the country in native preferences when no country row exists', () => {
    delete (globalThis as { localStorage?: Storage }).localStorage;
    mockDb.getFirstSync.mockReturnValue(null);
    const { usePreferencesStore } = loadPreferencesModule({
      platform: 'ios',
      locales: [{ regionCode: 'US', languageRegionCode: 'US', languageTag: 'en-US' }],
    });

    usePreferencesStore.getState().loadPreferences();

    expect(usePreferencesStore.getState().preferences.countryCode).toBe('US');
    expect(mockDb.runSync).toHaveBeenCalledWith(expect.stringContaining('app_preferences'), [
      'countryCode',
      'US',
      expect.any(String),
    ]);
  });

  it.each(['auto', 'notify', 'manual'] as const)(
    'writes and restores Android dataset strategy %s',
    (strategy) => {
      delete (globalThis as { localStorage?: Storage }).localStorage;
      const rows = new Map<string, string>();
      mockDb.getFirstSync.mockImplementation((_sql: string, params: string[]) =>
        rows.has(params[0]) ? { value: rows.get(params[0]) } : null
      );
      mockDb.runSync.mockImplementation((_sql: string, params: string[]) =>
        rows.set(params[0], params[1])
      );
      const { usePreferencesStore } = loadPreferencesModule({ platform: 'android' });
      usePreferencesStore.getState().loadPreferences();
      expect(usePreferencesStore.getState().preferences.datasetUpdateStrategy).toBe('notify');
      usePreferencesStore.getState().setDatasetUpdateStrategy(strategy);
      usePreferencesStore.getState().loadPreferences();
      expect(rows.get('datasetUpdateStrategy')).toBe(strategy);
      expect(usePreferencesStore.getState().preferences.datasetUpdateStrategy).toBe(strategy);
    }
  );

  it('persists the calorie summary mode to native preferences', () => {
    delete (globalThis as { localStorage?: Storage }).localStorage;
    const { usePreferencesStore } = loadPreferencesModule({ platform: 'android' });

    usePreferencesStore.getState().setCalorieSummaryModePreference('remaining');

    expect(usePreferencesStore.getState().preferences.calorieSummaryMode).toBe('remaining');
    expect(mockDb.runSync).toHaveBeenCalledWith(expect.stringContaining('app_preferences'), [
      'calorieSummaryMode',
      'remaining',
      expect.any(String),
    ]);
  });

  it('writes a null country preference to native storage as SQL NULL', () => {
    delete (globalThis as { localStorage?: Storage }).localStorage;
    const { usePreferencesStore } = loadPreferencesModule({ platform: 'ios' });

    usePreferencesStore.getState().setCountryCodePreference(null);

    expect(mockDb.runSync).toHaveBeenCalledWith(expect.stringContaining('app_preferences'), [
      'countryCode',
      null,
      expect.any(String),
    ]);
  });

  it('persists collapsed diary sections to native app preferences', () => {
    delete (globalThis as { localStorage?: Storage }).localStorage;
    const { usePreferencesStore } = loadPreferencesModule({ platform: 'ios' });

    usePreferencesStore.getState().setDiarySectionCollapsed('dinner', true);

    expect(mockDb.runSync).toHaveBeenCalledWith(expect.stringContaining('app_preferences'), [
      'collapsedDiarySections',
      '["saved_meals","dinner"]',
      expect.any(String),
    ]);
  });

  it('persists diary visibility preferences to native app preferences', () => {
    delete (globalThis as { localStorage?: Storage }).localStorage;
    const { usePreferencesStore } = loadPreferencesModule({ platform: 'android' });

    usePreferencesStore.getState().setDiarySectionVisible('dinner', false);
    usePreferencesStore.getState().setDiarySectionVisible('saved_meals', false);
    usePreferencesStore.getState().setDiarySectionVisible('quick_add_foods', false);
    usePreferencesStore.getState().setShowEatAgainSuggestions(false);

    expect(mockDb.runSync).toHaveBeenCalledWith(expect.stringContaining('app_preferences'), [
      'hiddenDiarySections',
      '["saved_meals","quick_add_foods","dinner"]',
      expect.any(String),
    ]);
    expect(mockDb.runSync).toHaveBeenCalledWith(expect.stringContaining('app_preferences'), [
      'showEatAgainSuggestions',
      'false',
      expect.any(String),
    ]);
  });

  it('persists and restores a native Health Connect data origin', () => {
    delete (globalThis as { localStorage?: Storage }).localStorage;
    const dataOrigin = 'com.garmin.android.apps.connectmobile';
    const { usePreferencesStore } = loadPreferencesModule({ platform: 'android' });

    usePreferencesStore.getState().setPreferredHealthSource(dataOrigin);

    expect(mockDb.runSync).toHaveBeenCalledWith(expect.stringContaining('app_preferences'), [
      'preferredHealthSource',
      dataOrigin,
      expect.any(String),
    ]);

    mockDb.getFirstSync.mockImplementation((_sql: string, [key]: [string]) =>
      key === 'preferredHealthSource' ? { value: dataOrigin } : null
    );
    usePreferencesStore.getState().loadPreferences();

    expect(usePreferencesStore.getState().preferences.preferredHealthSource).toBe(dataOrigin);
  });

  it('keeps Saved Meals collapsed by default when native preferences are empty', () => {
    delete (globalThis as { localStorage?: Storage }).localStorage;
    mockDb.getFirstSync.mockReturnValue(null);
    const { usePreferencesStore } = loadPreferencesModule({ platform: 'android' });

    usePreferencesStore.getState().loadPreferences();

    expect(usePreferencesStore.getState().preferences.collapsedDiarySections).toEqual([
      'saved_meals',
    ]);
  });

  it('restores collapsed diary sections from native app preferences', () => {
    delete (globalThis as { localStorage?: Storage }).localStorage;
    mockDb.getFirstSync.mockImplementation((_sql: string, [key]: [string]) =>
      key === 'collapsedDiarySections' ? { value: '["quick_add_foods","breakfast"]' } : null
    );
    const { usePreferencesStore } = loadPreferencesModule({ platform: 'android' });

    usePreferencesStore.getState().loadPreferences();

    expect(usePreferencesStore.getState().preferences.collapsedDiarySections).toEqual([
      'quick_add_foods',
      'breakfast',
    ]);
  });

  it('preserves an explicit native null country preference', () => {
    delete (globalThis as { localStorage?: Storage }).localStorage;
    mockDb.getFirstSync.mockImplementation((sql: string, [key]: [string]) => {
      if (key === 'countryCode') return { value: null };
      return null;
    });
    const { usePreferencesStore } = loadPreferencesModule({
      platform: 'ios',
      locales: [{ regionCode: 'US', languageRegionCode: 'US', languageTag: 'en-US' }],
    });

    usePreferencesStore.getState().loadPreferences();

    expect(usePreferencesStore.getState().preferences.countryCode).toBeNull();
    expect(mockDb.runSync).not.toHaveBeenCalled();
  });
});

describe('in-app notification preference', () => {
  beforeEach(() => {
    jest.resetModules();
    jest.clearAllMocks();
    installMockLocalStorage();
    globalThis.localStorage.clear();
  });

  it('defaults on for existing web preferences and persists opt-out', () => {
    globalThis.localStorage.setItem('app-preferences', JSON.stringify({ theme: 'dark' }));
    const { usePreferencesStore } = loadPreferencesModule();
    usePreferencesStore.getState().loadPreferences();
    expect(usePreferencesStore.getState().preferences.inAppNotificationsEnabled).toBe(true);
    usePreferencesStore.getState().setInAppNotificationsEnabled(false);
    usePreferencesStore.getState().loadPreferences();
    expect(usePreferencesStore.getState().preferences.inAppNotificationsEnabled).toBe(false);
    usePreferencesStore.getState().setInAppNotificationsEnabled(true);
    usePreferencesStore.getState().loadPreferences();
    expect(usePreferencesStore.getState().preferences.inAppNotificationsEnabled).toBe(true);
  });

  it('defaults on for existing Android preferences and writes opt-out to SQLite', () => {
    delete (globalThis as { localStorage?: Storage }).localStorage;
    mockDb.getFirstSync.mockReturnValue(null);
    const { usePreferencesStore } = loadPreferencesModule({ platform: 'android' });
    usePreferencesStore.getState().loadPreferences();
    expect(usePreferencesStore.getState().preferences.inAppNotificationsEnabled).toBe(true);
    usePreferencesStore.getState().setInAppNotificationsEnabled(false);
    expect(mockDb.runSync).toHaveBeenCalledWith(
      expect.stringContaining('INSERT INTO app_preferences'),
      ['inAppNotificationsEnabled', 'false', expect.any(String)]
    );
    mockDb.getFirstSync.mockImplementation((_sql, [key]) =>
      key === 'inAppNotificationsEnabled' ? { value: 'false' } : null
    );
    usePreferencesStore.getState().loadPreferences();
    expect(usePreferencesStore.getState().preferences.inAppNotificationsEnabled).toBe(false);
  });
});
