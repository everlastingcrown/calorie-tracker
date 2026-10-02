import { Platform } from 'react-native';
import { getLocales } from 'expo-localization';
import { create } from 'zustand';
import { getDatabase } from '@/db/database';
import { readWebStorageValue, writeWebStorageValue } from '@/stores/webStorage';
import {
  DEFAULT_MEAL_TYPE_TIME_BUCKETS,
  normalizeMealTypeTimeBuckets,
  type MealTypeTimeBucket,
} from '@/utils/mealTypeTimeBuckets';

export type UnitPreference = 'imperial' | 'metric';
export type MeasurementSystemPreference = 'imperial' | 'metric';
export type DatasetUpdateStrategy = 'auto' | 'notify' | 'manual';
export function isDatasetUpdateStrategy(value: unknown): value is DatasetUpdateStrategy {
  return value === 'auto' || value === 'notify' || value === 'manual';
}

export type ThemePreference = 'light' | 'dark' | 'system';
export type CalorieSummaryModePreference = 'target' | 'remaining';
export type CountryCodePreference = string | null;
export type FoodSeedVersionPreference = string | null;
export type DiarySectionPreference =
  | 'saved_meals'
  | 'quick_add_foods'
  | 'breakfast'
  | 'lunch'
  | 'dinner'
  | 'snack'
  | 'exercise';
export type DiaryCategoryPreference =
  | 'saved_meals'
  | 'quick_add_foods'
  | 'breakfast'
  | 'lunch'
  | 'dinner'
  | 'snack'
  | 'exercise';
export type HealthSourcePreference = string | null;

export interface AppPreferences {
  units: UnitPreference;
  measurementSystem: MeasurementSystemPreference;
  theme: ThemePreference;
  calorieSummaryMode: CalorieSummaryModePreference;
  countryCode: CountryCodePreference;
  foodSeedVersionId: FoodSeedVersionPreference;
  datasetUpdateStrategy: DatasetUpdateStrategy;
  collapsedDiarySections: DiarySectionPreference[];
  hiddenDiarySections: DiaryCategoryPreference[];
  inAppNotificationsEnabled: boolean;
  showEatAgainSuggestions: boolean;
  increaseTargetForPositiveExercise: boolean;
  reduceTargetForNegativeExercise: boolean;
  mealReminderEnabled: boolean;
  mealReminderTime: string;
  preferredHealthSource: HealthSourcePreference;
  mealTypeTimeBuckets: MealTypeTimeBucket[];
}

interface PreferenceRow {
  value: string | null;
}

interface NativePreferenceValue {
  value: string | null;
  exists: boolean;
}

interface PreferencesState {
  preferences: AppPreferences;
  loadPreferences: () => void;
  setDatasetUpdateStrategy: (strategy: DatasetUpdateStrategy) => void;
  setUnitsPreference: (units: UnitPreference) => void;
  setMeasurementSystemPreference: (measurementSystem: MeasurementSystemPreference) => void;
  setThemePreference: (theme: ThemePreference) => void;
  setCalorieSummaryModePreference: (mode: CalorieSummaryModePreference) => void;
  setCountryCodePreference: (countryCode: CountryCodePreference) => void;
  setFoodSeedVersionPreference: (versionId: FoodSeedVersionPreference) => void;
  setDiarySectionCollapsed: (section: DiarySectionPreference, collapsed: boolean) => void;
  setDiarySectionVisible: (section: DiaryCategoryPreference, visible: boolean) => void;
  setInAppNotificationsEnabled: (enabled: boolean) => void;
  setShowEatAgainSuggestions: (visible: boolean) => void;
  setIncreaseTargetForPositiveExercise: (enabled: boolean) => void;
  setReduceTargetForNegativeExercise: (enabled: boolean) => void;
  setMealReminderPreference: (enabled: boolean, time?: string) => void;
  setPreferredHealthSource: (source: HealthSourcePreference) => void;
  setMealTypeTimeBuckets: (buckets: MealTypeTimeBucket[]) => void;
}

const WEB_STORAGE_KEY = 'app-preferences';
const COUNTRY_CODE_PATTERN = /^[A-Z]{2}$/;
const DIARY_SECTIONS: DiarySectionPreference[] = [
  'saved_meals',
  'quick_add_foods',
  'breakfast',
  'lunch',
  'dinner',
  'snack',
  'exercise',
];
const DIARY_CATEGORIES: DiaryCategoryPreference[] = [
  'saved_meals',
  'quick_add_foods',
  'breakfast',
  'lunch',
  'dinner',
  'snack',
  'exercise',
];
const DEFAULT_PREFERENCES: AppPreferences = {
  units: 'imperial',
  measurementSystem: 'metric',
  theme: 'system',
  calorieSummaryMode: 'target',
  countryCode: null,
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
  mealTypeTimeBuckets: DEFAULT_MEAL_TYPE_TIME_BUCKETS,
};

const REMINDER_TIME_PATTERN = /^(?:[01]\d|2[0-3]):[0-5]\d$/;

function shouldUseWebStorage(): boolean {
  return Platform.OS === 'web' || typeof globalThis.localStorage !== 'undefined';
}

function isUnitPreference(value: unknown): value is UnitPreference {
  return value === 'imperial' || value === 'metric';
}

function isMeasurementSystemPreference(value: unknown): value is MeasurementSystemPreference {
  return value === 'imperial' || value === 'metric';
}

function isThemePreference(value: unknown): value is ThemePreference {
  return value === 'light' || value === 'dark' || value === 'system';
}

function isCalorieSummaryModePreference(value: unknown): value is CalorieSummaryModePreference {
  return value === 'target' || value === 'remaining';
}

function isHealthSourcePreference(value: unknown): value is Exclude<HealthSourcePreference, null> {
  return (
    typeof value === 'string' &&
    value.length <= 255 &&
    /^[A-Za-z0-9]+(?:\.[A-Za-z0-9_-]+)+$/.test(value)
  );
}

function normalizeHealthSourcePreference(value: unknown): HealthSourcePreference {
  if (value === 'google_fit' || value === 'health_connect' || value === 'garmin') return null;
  return isHealthSourcePreference(value) ? value : null;
}

function normalizeCollapsedDiarySections(value: unknown): DiarySectionPreference[] {
  if (!Array.isArray(value)) return DEFAULT_PREFERENCES.collapsedDiarySections;
  return DIARY_SECTIONS.filter((section) => value.includes(section));
}

function normalizeHiddenDiarySections(value: unknown): DiaryCategoryPreference[] {
  if (!Array.isArray(value)) return DEFAULT_PREFERENCES.hiddenDiarySections;
  return DIARY_CATEGORIES.filter((section) => value.includes(section));
}

function normalizeCountryCodePreference(
  value: unknown
): Exclude<CountryCodePreference, null> | null {
  if (typeof value !== 'string') return null;
  const normalized = value.trim().toUpperCase();
  return COUNTRY_CODE_PATTERN.test(normalized) ? normalized : null;
}

function extractAlpha2RegionFromLanguageTag(languageTag: string | null | undefined): string | null {
  if (!languageTag) return null;

  const [, ...regionCandidates] = languageTag.split('-');
  for (const part of regionCandidates) {
    const countryCode = normalizeCountryCodePreference(part);
    if (countryCode) return countryCode;
  }

  return null;
}

export function detectCountryCodeFromDeviceLocale(): Exclude<CountryCodePreference, null> | null {
  try {
    for (const locale of getLocales()) {
      const regionCode =
        normalizeCountryCodePreference(locale.regionCode) ??
        normalizeCountryCodePreference(locale.languageRegionCode) ??
        extractAlpha2RegionFromLanguageTag(locale.languageTag);
      if (regionCode) return regionCode;
    }
  } catch {
    return null;
  }

  return null;
}

function normalizePreferences(raw: Partial<AppPreferences> | null | undefined): AppPreferences {
  return {
    units: isUnitPreference(raw?.units) ? raw.units : DEFAULT_PREFERENCES.units,
    measurementSystem: isMeasurementSystemPreference(raw?.measurementSystem)
      ? raw.measurementSystem
      : DEFAULT_PREFERENCES.measurementSystem,
    theme: isThemePreference(raw?.theme) ? raw.theme : DEFAULT_PREFERENCES.theme,
    calorieSummaryMode: isCalorieSummaryModePreference(raw?.calorieSummaryMode)
      ? raw.calorieSummaryMode
      : DEFAULT_PREFERENCES.calorieSummaryMode,
    countryCode: normalizeCountryCodePreference(raw?.countryCode),
    foodSeedVersionId:
      typeof raw?.foodSeedVersionId === 'string' && raw.foodSeedVersionId.length > 0
        ? raw.foodSeedVersionId
        : null,
    datasetUpdateStrategy: isDatasetUpdateStrategy(raw?.datasetUpdateStrategy)
      ? raw.datasetUpdateStrategy
      : DEFAULT_PREFERENCES.datasetUpdateStrategy,
    collapsedDiarySections: normalizeCollapsedDiarySections(raw?.collapsedDiarySections),
    hiddenDiarySections: normalizeHiddenDiarySections(raw?.hiddenDiarySections),
    inAppNotificationsEnabled:
      typeof raw?.inAppNotificationsEnabled === 'boolean'
        ? raw.inAppNotificationsEnabled
        : DEFAULT_PREFERENCES.inAppNotificationsEnabled,
    showEatAgainSuggestions:
      typeof raw?.showEatAgainSuggestions === 'boolean'
        ? raw.showEatAgainSuggestions
        : DEFAULT_PREFERENCES.showEatAgainSuggestions,
    increaseTargetForPositiveExercise:
      typeof raw?.increaseTargetForPositiveExercise === 'boolean'
        ? raw.increaseTargetForPositiveExercise
        : DEFAULT_PREFERENCES.increaseTargetForPositiveExercise,
    reduceTargetForNegativeExercise:
      typeof raw?.reduceTargetForNegativeExercise === 'boolean'
        ? raw.reduceTargetForNegativeExercise
        : DEFAULT_PREFERENCES.reduceTargetForNegativeExercise,
    mealReminderEnabled:
      typeof raw?.mealReminderEnabled === 'boolean'
        ? raw.mealReminderEnabled
        : DEFAULT_PREFERENCES.mealReminderEnabled,
    mealReminderTime:
      typeof raw?.mealReminderTime === 'string' && REMINDER_TIME_PATTERN.test(raw.mealReminderTime)
        ? raw.mealReminderTime
        : DEFAULT_PREFERENCES.mealReminderTime,
    preferredHealthSource: normalizeHealthSourcePreference(raw?.preferredHealthSource),
    mealTypeTimeBuckets: normalizeMealTypeTimeBuckets(raw?.mealTypeTimeBuckets),
  };
}

function readWebPreferences(): AppPreferences {
  const raw = readWebStorageValue(WEB_STORAGE_KEY);
  if (!raw) {
    const preferences = {
      ...DEFAULT_PREFERENCES,
      countryCode: detectCountryCodeFromDeviceLocale(),
    };
    writeWebPreferences(preferences);
    return preferences;
  }

  try {
    const parsed = JSON.parse(raw) as Partial<AppPreferences>;
    const preferences = normalizePreferences(parsed);
    if (!Object.prototype.hasOwnProperty.call(parsed, 'countryCode')) {
      preferences.countryCode = detectCountryCodeFromDeviceLocale();
      writeWebPreferences(preferences);
    }
    return preferences;
  } catch {
    const preferences = {
      ...DEFAULT_PREFERENCES,
      countryCode: detectCountryCodeFromDeviceLocale(),
    };
    writeWebPreferences(preferences);
    return preferences;
  }
}

function writeWebPreferences(preferences: AppPreferences): void {
  writeWebStorageValue(WEB_STORAGE_KEY, JSON.stringify(preferences));
}

function readNativePreference(key: keyof AppPreferences): string | null {
  return readNativePreferenceValue(key).value;
}

function readNativePreferenceValue(key: keyof AppPreferences): NativePreferenceValue {
  const row = getDatabase().getFirstSync<PreferenceRow>(
    'SELECT value FROM app_preferences WHERE key = ?',
    [key]
  );
  return { value: row?.value ?? null, exists: row != null };
}

function writeNativePreference(key: keyof AppPreferences, value: string | null): void {
  getDatabase().runSync(
    `INSERT INTO app_preferences (key, value, updated_at)
     VALUES (?, ?, ?)
     ON CONFLICT(key) DO UPDATE SET
      value = excluded.value,
      updated_at = excluded.updated_at`,
    [key, value, new Date().toISOString()]
  );
}

function readPreferences(): AppPreferences {
  if (shouldUseWebStorage()) return readWebPreferences();

  const units = readNativePreference('units');
  const measurementSystem = readNativePreference('measurementSystem');
  const theme = readNativePreference('theme');
  const calorieSummaryMode = readNativePreference('calorieSummaryMode');
  const countryCode = readNativePreferenceValue('countryCode');
  const foodSeedVersionId = readNativePreference('foodSeedVersionId');
  const collapsedDiarySections = readNativePreference('collapsedDiarySections');
  const hiddenDiarySections = readNativePreference('hiddenDiarySections');
  const inAppNotificationsEnabled = readNativePreference('inAppNotificationsEnabled');
  const showEatAgainSuggestions = readNativePreference('showEatAgainSuggestions');
  const increaseTargetForPositiveExercise = readNativePreference(
    'increaseTargetForPositiveExercise'
  );
  const reduceTargetForNegativeExercise = readNativePreference('reduceTargetForNegativeExercise');
  const mealReminderEnabled = readNativePreference('mealReminderEnabled');
  const mealReminderTime = readNativePreference('mealReminderTime');
  const preferredHealthSource = readNativePreference('preferredHealthSource');
  const mealTypeTimeBuckets = readNativePreference('mealTypeTimeBuckets');
  const detectedCountryCode = countryCode.exists ? null : detectCountryCodeFromDeviceLocale();
  if (!countryCode.exists && detectedCountryCode) {
    writeNativePreference('countryCode', detectedCountryCode);
  }
  return {
    units: isUnitPreference(units) ? units : DEFAULT_PREFERENCES.units,
    measurementSystem: isMeasurementSystemPreference(measurementSystem)
      ? measurementSystem
      : DEFAULT_PREFERENCES.measurementSystem,
    theme: isThemePreference(theme) ? theme : DEFAULT_PREFERENCES.theme,
    calorieSummaryMode: isCalorieSummaryModePreference(calorieSummaryMode)
      ? calorieSummaryMode
      : DEFAULT_PREFERENCES.calorieSummaryMode,
    countryCode: countryCode.exists
      ? normalizeCountryCodePreference(countryCode.value)
      : detectedCountryCode,
    foodSeedVersionId: foodSeedVersionId || null,
    datasetUpdateStrategy: (() => {
      const value = readNativePreference('datasetUpdateStrategy');
      return isDatasetUpdateStrategy(value) ? value : DEFAULT_PREFERENCES.datasetUpdateStrategy;
    })(),
    collapsedDiarySections: (() => {
      if (collapsedDiarySections === null) {
        return DEFAULT_PREFERENCES.collapsedDiarySections;
      }
      try {
        return normalizeCollapsedDiarySections(JSON.parse(collapsedDiarySections));
      } catch {
        return DEFAULT_PREFERENCES.collapsedDiarySections;
      }
    })(),
    hiddenDiarySections: (() => {
      if (hiddenDiarySections === null) return DEFAULT_PREFERENCES.hiddenDiarySections;
      try {
        return normalizeHiddenDiarySections(JSON.parse(hiddenDiarySections));
      } catch {
        return DEFAULT_PREFERENCES.hiddenDiarySections;
      }
    })(),
    inAppNotificationsEnabled: inAppNotificationsEnabled !== 'false',
    showEatAgainSuggestions:
      showEatAgainSuggestions === null
        ? DEFAULT_PREFERENCES.showEatAgainSuggestions
        : showEatAgainSuggestions === 'true',
    increaseTargetForPositiveExercise:
      increaseTargetForPositiveExercise === null
        ? DEFAULT_PREFERENCES.increaseTargetForPositiveExercise
        : increaseTargetForPositiveExercise === 'true',
    reduceTargetForNegativeExercise:
      reduceTargetForNegativeExercise === null
        ? DEFAULT_PREFERENCES.reduceTargetForNegativeExercise
        : reduceTargetForNegativeExercise === 'true',
    mealReminderEnabled: mealReminderEnabled === 'true',
    mealReminderTime:
      mealReminderTime && REMINDER_TIME_PATTERN.test(mealReminderTime)
        ? mealReminderTime
        : DEFAULT_PREFERENCES.mealReminderTime,
    preferredHealthSource: normalizeHealthSourcePreference(preferredHealthSource),
    mealTypeTimeBuckets: (() => {
      if (mealTypeTimeBuckets === null) return normalizeMealTypeTimeBuckets(null);
      try {
        return normalizeMealTypeTimeBuckets(JSON.parse(mealTypeTimeBuckets));
      } catch {
        return normalizeMealTypeTimeBuckets(null);
      }
    })(),
  };
}

function writePreference(
  key: keyof AppPreferences,
  value:
    | DatasetUpdateStrategy
    | UnitPreference
    | MeasurementSystemPreference
    | ThemePreference
    | CalorieSummaryModePreference
    | CountryCodePreference
): void {
  if (shouldUseWebStorage()) {
    writeWebPreferences({ ...readWebPreferences(), [key]: value });
    return;
  }

  writeNativePreference(key, value);
}

export function formatEnergy(kcal: number, units: UnitPreference): string {
  if (units === 'metric') return `${Math.round(kcal * 4.184)} kJ`;
  return `${Math.round(kcal)} kcal`;
}

export function energyUnitLabel(units: UnitPreference): string {
  return units === 'metric' ? 'kJ' : 'kcal';
}

export function formatEnergyValue(kcal: number, units: UnitPreference): string {
  return String(Math.round(units === 'metric' ? kcal * 4.184 : kcal));
}

export function formatEnergyInputValue(kcal: number, units: UnitPreference): string {
  return formatEnergyValue(kcal, units);
}

export function preferredEnergyInputToKcal(value: number, units: UnitPreference): number {
  return units === 'metric' ? value / 4.184 : value;
}

export function convertEnergyInputValue(
  value: string,
  fromUnits: UnitPreference,
  toUnits: UnitPreference
): string {
  if (fromUnits === toUnits) return value;
  if (value.trim() === '') return value;
  const parsed = Number(value.trim());
  if (!Number.isFinite(parsed)) return value;
  return formatEnergyInputValue(preferredEnergyInputToKcal(parsed, fromUnits), toUnits);
}

export function formatSignedEnergy(kcal: number, units: UnitPreference): string {
  const formatted = formatEnergy(Math.abs(kcal), units);
  if (kcal > 0) return `+${formatted}`;
  if (kcal < 0) return `-${formatted}`;
  return formatted;
}

export function formatEnergyPer100g(
  kcal: number,
  units: UnitPreference,
  suffix = ' / 100g'
): string {
  return `${formatEnergy(kcal, units)}${suffix}`;
}

export const usePreferencesStore = create<PreferencesState>((set, get) => ({
  preferences: DEFAULT_PREFERENCES,
  loadPreferences: () => {
    set({ preferences: readPreferences() });
  },
  setDatasetUpdateStrategy: (datasetUpdateStrategy) => {
    writePreference('datasetUpdateStrategy', datasetUpdateStrategy);
    set({ preferences: { ...get().preferences, datasetUpdateStrategy } });
  },
  setUnitsPreference: (units) => {
    writePreference('units', units);
    set({ preferences: { ...get().preferences, units } });
  },
  setMeasurementSystemPreference: (measurementSystem) => {
    writePreference('measurementSystem', measurementSystem);
    set({ preferences: { ...get().preferences, measurementSystem } });
  },
  setThemePreference: (theme) => {
    writePreference('theme', theme);
    set({ preferences: { ...get().preferences, theme } });
  },
  setCalorieSummaryModePreference: (calorieSummaryMode) => {
    writePreference('calorieSummaryMode', calorieSummaryMode);
    set({ preferences: { ...get().preferences, calorieSummaryMode } });
  },
  setCountryCodePreference: (countryCode) => {
    writePreference('countryCode', countryCode);
    set({ preferences: { ...get().preferences, countryCode } });
  },
  setFoodSeedVersionPreference: (foodSeedVersionId) => {
    writePreference('foodSeedVersionId', foodSeedVersionId);
    set({ preferences: { ...get().preferences, foodSeedVersionId } });
  },
  setDiarySectionCollapsed: (section, collapsed) => {
    const current = get().preferences.collapsedDiarySections;
    const collapsedDiarySections = collapsed
      ? DIARY_SECTIONS.filter((candidate) => candidate === section || current.includes(candidate))
      : current.filter((candidate) => candidate !== section);

    if (shouldUseWebStorage()) {
      writeWebPreferences({ ...readWebPreferences(), collapsedDiarySections });
    } else {
      writeNativePreference('collapsedDiarySections', JSON.stringify(collapsedDiarySections));
    }
    set({ preferences: { ...get().preferences, collapsedDiarySections } });
  },
  setDiarySectionVisible: (section, visible) => {
    const current = get().preferences.hiddenDiarySections;
    const hiddenDiarySections = visible
      ? current.filter((candidate) => candidate !== section)
      : DIARY_CATEGORIES.filter(
          (candidate) => candidate === section || current.includes(candidate)
        );
    if (shouldUseWebStorage()) {
      writeWebPreferences({ ...readWebPreferences(), hiddenDiarySections });
    } else {
      writeNativePreference('hiddenDiarySections', JSON.stringify(hiddenDiarySections));
    }
    set({ preferences: { ...get().preferences, hiddenDiarySections } });
  },
  setInAppNotificationsEnabled: (inAppNotificationsEnabled) => {
    if (shouldUseWebStorage()) {
      writeWebPreferences({ ...readWebPreferences(), inAppNotificationsEnabled });
    } else {
      writeNativePreference('inAppNotificationsEnabled', String(inAppNotificationsEnabled));
    }
    set({ preferences: { ...get().preferences, inAppNotificationsEnabled } });
  },
  setShowEatAgainSuggestions: (showEatAgainSuggestions) => {
    if (shouldUseWebStorage()) {
      writeWebPreferences({ ...readWebPreferences(), showEatAgainSuggestions });
    } else {
      writeNativePreference('showEatAgainSuggestions', String(showEatAgainSuggestions));
    }
    set({ preferences: { ...get().preferences, showEatAgainSuggestions } });
  },
  setIncreaseTargetForPositiveExercise: (increaseTargetForPositiveExercise) => {
    if (shouldUseWebStorage()) {
      writeWebPreferences({ ...readWebPreferences(), increaseTargetForPositiveExercise });
    } else {
      writeNativePreference(
        'increaseTargetForPositiveExercise',
        String(increaseTargetForPositiveExercise)
      );
    }
    set({ preferences: { ...get().preferences, increaseTargetForPositiveExercise } });
  },
  setReduceTargetForNegativeExercise: (reduceTargetForNegativeExercise) => {
    if (shouldUseWebStorage()) {
      writeWebPreferences({ ...readWebPreferences(), reduceTargetForNegativeExercise });
    } else {
      writeNativePreference(
        'reduceTargetForNegativeExercise',
        String(reduceTargetForNegativeExercise)
      );
    }
    set({ preferences: { ...get().preferences, reduceTargetForNegativeExercise } });
  },
  setMealReminderPreference: (mealReminderEnabled, mealReminderTime) => {
    const nextTime =
      mealReminderTime && REMINDER_TIME_PATTERN.test(mealReminderTime)
        ? mealReminderTime
        : get().preferences.mealReminderTime;
    if (shouldUseWebStorage()) {
      writeWebPreferences({
        ...readWebPreferences(),
        mealReminderEnabled,
        mealReminderTime: nextTime,
      });
    } else {
      writeNativePreference('mealReminderEnabled', String(mealReminderEnabled));
      writeNativePreference('mealReminderTime', nextTime);
    }
    set({
      preferences: { ...get().preferences, mealReminderEnabled, mealReminderTime: nextTime },
    });
  },
  setPreferredHealthSource: (preferredHealthSource) => {
    if (shouldUseWebStorage()) {
      writeWebPreferences({ ...readWebPreferences(), preferredHealthSource });
    } else {
      writeNativePreference('preferredHealthSource', preferredHealthSource);
    }
    set({ preferences: { ...get().preferences, preferredHealthSource } });
  },
  setMealTypeTimeBuckets: (buckets) => {
    const mealTypeTimeBuckets = normalizeMealTypeTimeBuckets(buckets);
    if (shouldUseWebStorage()) {
      writeWebPreferences({ ...readWebPreferences(), mealTypeTimeBuckets });
    } else {
      writeNativePreference('mealTypeTimeBuckets', JSON.stringify(mealTypeTimeBuckets));
    }
    set({ preferences: { ...get().preferences, mealTypeTimeBuckets } });
  },
}));
