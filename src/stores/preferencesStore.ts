import { Platform } from 'react-native';
import { create } from 'zustand';
import { getDatabase } from '@/db/database';
import { readWebStorageValue, writeWebStorageValue } from '@/stores/webStorage';

export type UnitPreference = 'imperial' | 'metric';
export type MeasurementSystemPreference = 'imperial' | 'metric';
export type ThemePreference = 'light' | 'dark' | 'system';
export type CountryCodePreference = 'AU' | 'HK' | 'US' | null;

export interface AppPreferences {
  units: UnitPreference;
  measurementSystem: MeasurementSystemPreference;
  theme: ThemePreference;
  countryCode: CountryCodePreference;
}

interface PreferenceRow {
  value: string;
}

interface PreferencesState {
  preferences: AppPreferences;
  loadPreferences: () => void;
  setUnitsPreference: (units: UnitPreference) => void;
  setMeasurementSystemPreference: (measurementSystem: MeasurementSystemPreference) => void;
  setThemePreference: (theme: ThemePreference) => void;
  setCountryCodePreference: (countryCode: CountryCodePreference) => void;
}

const WEB_STORAGE_KEY = 'app-preferences';
const DEFAULT_PREFERENCES: AppPreferences = {
  units: 'imperial',
  measurementSystem: 'metric',
  theme: 'system',
  countryCode: null,
};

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

function isCountryCodePreference(value: unknown): value is Exclude<CountryCodePreference, null> {
  return value === 'AU' || value === 'HK' || value === 'US';
}

function normalizePreferences(raw: Partial<AppPreferences> | null | undefined): AppPreferences {
  return {
    units: isUnitPreference(raw?.units) ? raw.units : DEFAULT_PREFERENCES.units,
    measurementSystem: isMeasurementSystemPreference(raw?.measurementSystem)
      ? raw.measurementSystem
      : DEFAULT_PREFERENCES.measurementSystem,
    theme: isThemePreference(raw?.theme) ? raw.theme : DEFAULT_PREFERENCES.theme,
    countryCode: isCountryCodePreference(raw?.countryCode)
      ? raw.countryCode
      : DEFAULT_PREFERENCES.countryCode,
  };
}

function readWebPreferences(): AppPreferences {
  const raw = readWebStorageValue(WEB_STORAGE_KEY);
  if (!raw) return DEFAULT_PREFERENCES;

  try {
    return normalizePreferences(JSON.parse(raw) as Partial<AppPreferences>);
  } catch {
    return DEFAULT_PREFERENCES;
  }
}

function writeWebPreferences(preferences: AppPreferences): void {
  writeWebStorageValue(WEB_STORAGE_KEY, JSON.stringify(preferences));
}

function readNativePreference(key: keyof AppPreferences): string | null {
  const row = getDatabase().getFirstSync<PreferenceRow>(
    'SELECT value FROM app_preferences WHERE key = ?',
    [key]
  );
  return row?.value ?? null;
}

function writeNativePreference(key: keyof AppPreferences, value: string): void {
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
  const countryCode = readNativePreference('countryCode');
  return {
    units: isUnitPreference(units) ? units : DEFAULT_PREFERENCES.units,
    measurementSystem: isMeasurementSystemPreference(measurementSystem)
      ? measurementSystem
      : DEFAULT_PREFERENCES.measurementSystem,
    theme: isThemePreference(theme) ? theme : DEFAULT_PREFERENCES.theme,
    countryCode: isCountryCodePreference(countryCode)
      ? countryCode
      : DEFAULT_PREFERENCES.countryCode,
  };
}

function writePreference(
  key: keyof AppPreferences,
  value: UnitPreference | MeasurementSystemPreference | ThemePreference | CountryCodePreference
): void {
  if (shouldUseWebStorage()) {
    writeWebPreferences({ ...readWebPreferences(), [key]: value });
    return;
  }

  writeNativePreference(key, value ?? '');
}

export function formatEnergy(kcal: number, units: UnitPreference): string {
  if (units === 'metric') return `${Math.round(kcal * 4.184)} kJ`;
  return `${Math.round(kcal)} kcal`;
}

export const usePreferencesStore = create<PreferencesState>((set, get) => ({
  preferences: DEFAULT_PREFERENCES,
  loadPreferences: () => {
    set({ preferences: readPreferences() });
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
  setCountryCodePreference: (countryCode) => {
    writePreference('countryCode', countryCode);
    set({ preferences: { ...get().preferences, countryCode } });
  },
}));
