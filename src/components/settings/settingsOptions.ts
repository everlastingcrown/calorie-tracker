import type {
  MeasurementSystemPreference,
  ThemePreference,
  UnitPreference,
} from '@/stores/preferencesStore';

export const GOOGLE_DRIVE_SCOPES = ['https://www.googleapis.com/auth/drive.appdata'];
export const GOOGLE_FIT_SCOPES = ['https://www.googleapis.com/auth/fitness.activity.read'];
export const GOOGLE_AUTH_REDIRECT_SCHEME = 'com.github.everlastingcrown.calorietracker';
export const GOOGLE_AUTH_NATIVE_REDIRECT_URI = `${GOOGLE_AUTH_REDIRECT_SCHEME}:/oauthredirect`;
export const GOOGLE_AUTH_REDIRECT_OPTIONS = { scheme: GOOGLE_AUTH_REDIRECT_SCHEME };
export const ONEDRIVE_SCOPES = ['openid', 'offline_access', 'Files.ReadWrite.AppFolder'];
export const MICROSOFT_AUTH_DISCOVERY = {
  authorizationEndpoint: 'https://login.microsoftonline.com/common/oauth2/v2.0/authorize',
  tokenEndpoint: 'https://login.microsoftonline.com/common/oauth2/v2.0/token',
};
export const ONEDRIVE_AUTH_REDIRECT_PATH = 'onedrive-oauth';
export const FIT_SYNC_INTERVAL_MS = 10 * 60 * 1000;
export const GARMIN_AUTH_REDIRECT_PATH = 'garmin-oauth';
// Set this build-time flag to true to restore the existing OneDrive settings and sync flow.
export function isOneDriveSyncEnabled(value: string | undefined): boolean {
  return value === 'true';
}
export const ONEDRIVE_SYNC_ENABLED = isOneDriveSyncEnabled(
  process.env.EXPO_PUBLIC_ONEDRIVE_SYNC_ENABLED
);
export const OPEN_SOURCE_REPOSITORY_ENABLED =
  process.env.EXPO_PUBLIC_OPEN_SOURCE_REPOSITORY_ENABLED === 'true';
export const PRIVACY_POLICY_URL = 'https://everlastingcrown.github.io/calorie-tracker/privacy/';

export const UNIT_OPTIONS: Array<{ value: UnitPreference; label: string }> = [
  { value: 'imperial', label: 'cal' },
  { value: 'metric', label: 'kJ' },
];

export const MEASUREMENT_SYSTEM_OPTIONS: Array<{
  value: MeasurementSystemPreference;
  label: string;
}> = [
  { value: 'metric', label: 'Metric' },
  { value: 'imperial', label: 'Imperial' },
];

export const THEME_OPTIONS: Array<{ value: ThemePreference; label: string }> = [
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
  { value: 'system', label: 'System' },
];
