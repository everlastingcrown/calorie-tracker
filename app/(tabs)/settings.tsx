import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Linking,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import Constants from 'expo-constants';
import * as AuthSession from 'expo-auth-session';
import * as DocumentPicker from 'expo-document-picker';
import * as Google from 'expo-auth-session/providers/google';
import { router } from 'expo-router';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import * as WebBrowser from 'expo-web-browser';
import {
  DEFAULT_GARMIN_SCOPES,
  GarminHealthService,
  type GarminOAuthConfig,
} from '@/services/health/GarminHealthService';
import {
  clearActiveHealthProvider,
  getActiveHealthProvider,
  healthSyncProviderLabel,
  setActiveHealthProvider,
  type HealthSyncProvider,
} from '@/services/health/ActiveHealthProviderStore';
import { healthService } from '@/services/health';
import { GoogleFitWebService } from '@/services/health/GoogleFitWebService';
import { HealthAutoSyncService } from '@/services/health/HealthAutoSyncService';
import { signInWithGoogleNative } from '@/services/auth/GoogleNativeAuthService';
import { ExportService } from '@/services/export/ExportService';
import { ImportService, type ImportMode } from '@/services/import/ImportService';
import { getDatabase } from '@/db/database';
import { useResolvedTheme } from '@/hooks/useResolvedTheme';
import { useBurnStore } from '@/stores/burnStore';
import { useDiaryStore } from '@/stores/diaryStore';
import {
  formatEnergy,
  type MeasurementSystemPreference,
  type ThemePreference,
  type UnitPreference,
  usePreferencesStore,
} from '@/stores/preferencesStore';
import { useTargetsStore } from '@/stores/targetsStore';
import { SyncMessageBanner } from '@/components/SyncMessageBanner';
import type { MacroTargetMode, Target } from '@/types';
import {
  calculateTargetCalories,
  inchesToCm,
  poundsToKg,
  type TargetCalculatorActivity,
  type TargetCalculatorResult,
  type TargetCalculatorSex,
} from '@/utils/calorieTargets';
import { formatHealthSyncStatus, formatManualHealthSyncResult } from '@/utils/healthSyncStatus';
import { localDateString } from '@/utils/date';
import {
  FOOD_COUNTRY_OPTIONS,
  getFoodCountryPreferenceLabel,
} from '@/utils/foodCountryPreferences';
import {
  GoogleDriveSyncService,
  type GoogleDriveSyncStatus,
} from '@/services/sync/GoogleDriveSyncService';
import { OneDriveSyncService, type OneDriveSyncStatus } from '@/services/sync/OneDriveSyncService';
import {
  cancelDailyReminder,
  getDailyReminderTime,
  requestNotificationPermissions,
  scheduleDailyReminder,
  type ReminderTime,
} from '@/services/notifications/NotificationService';

WebBrowser.maybeCompleteAuthSession();

const GOOGLE_DRIVE_SCOPES = ['https://www.googleapis.com/auth/drive.appdata'];
const GOOGLE_FIT_SCOPES = ['https://www.googleapis.com/auth/fitness.activity.read'];
const GOOGLE_AUTH_REDIRECT_SCHEME = 'com.calorietracker.app';
const GOOGLE_AUTH_NATIVE_REDIRECT_URI = `${GOOGLE_AUTH_REDIRECT_SCHEME}:/oauthredirect`;
const GOOGLE_AUTH_REDIRECT_OPTIONS = { scheme: GOOGLE_AUTH_REDIRECT_SCHEME };
const ONEDRIVE_SCOPES = ['openid', 'offline_access', 'Files.ReadWrite.AppFolder'];
const MICROSOFT_AUTH_DISCOVERY = {
  authorizationEndpoint: 'https://login.microsoftonline.com/common/oauth2/v2.0/authorize',
  tokenEndpoint: 'https://login.microsoftonline.com/common/oauth2/v2.0/token',
};
const ONEDRIVE_AUTH_REDIRECT_PATH = 'onedrive-oauth';
const FIT_SYNC_INTERVAL_MS = 10 * 60 * 1000;
const GARMIN_AUTH_REDIRECT_PATH = 'garmin-oauth';
const OPEN_SOURCE_REPO_URL = 'https://github.com/everlastingcrown/calorie-tracker';

const UNIT_OPTIONS: Array<{ value: UnitPreference; label: string }> = [
  { value: 'imperial', label: 'cal' },
  { value: 'metric', label: 'kJ' },
];

const MEASUREMENT_SYSTEM_OPTIONS: Array<{ value: MeasurementSystemPreference; label: string }> = [
  { value: 'metric', label: 'Metric' },
  { value: 'imperial', label: 'Imperial' },
];

const THEME_OPTIONS: Array<{ value: ThemePreference; label: string }> = [
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
  { value: 'system', label: 'System' },
];

const SEX_OPTIONS: Array<{ value: TargetCalculatorSex; label: string }> = [
  { value: 'male', label: 'Male' },
  { value: 'female', label: 'Female' },
];

const ACTIVITY_OPTIONS: Array<{ value: TargetCalculatorActivity; label: string }> = [
  { value: 'sedentary', label: 'Sedentary' },
  { value: 'light', label: 'Light' },
  { value: 'moderate', label: 'Moderate' },
  { value: 'active', label: 'Active' },
  { value: 'very_active', label: 'Very active' },
];

interface GoogleOAuthConfig {
  webClientId?: string;
  iosClientId?: string;
  androidClientId?: string;
}

interface MicrosoftOAuthConfig {
  clientId?: string;
}

function getGoogleOAuthConfig(): GoogleOAuthConfig {
  const extra = Constants.expoConfig?.extra as { googleOAuth?: GoogleOAuthConfig } | undefined;
  const config = extra?.googleOAuth ?? {};
  return {
    webClientId: config.webClientId || undefined,
    iosClientId: config.iosClientId || undefined,
    androidClientId: config.androidClientId || undefined,
  };
}

function hasGoogleOAuthConfig(config: GoogleOAuthConfig): boolean {
  if (Platform.OS === 'web') return Boolean(config.webClientId);
  if (Platform.OS === 'ios') return Boolean(config.iosClientId);
  return Boolean(config.androidClientId);
}

function getMicrosoftOAuthConfig(): MicrosoftOAuthConfig {
  const extra = Constants.expoConfig?.extra as
    | { microsoftOAuth?: MicrosoftOAuthConfig }
    | undefined;
  return { clientId: extra?.microsoftOAuth?.clientId || undefined };
}

function getGarminOAuthConfig(): GarminOAuthConfig {
  const extra = Constants.expoConfig?.extra as { garminOAuth?: GarminOAuthConfig } | undefined;
  const config = extra?.garminOAuth ?? {};
  return {
    clientId: config.clientId || undefined,
    authorizationEndpoint: config.authorizationEndpoint || undefined,
    tokenEndpoint: config.tokenEndpoint || undefined,
    activityEndpoint: config.activityEndpoint || undefined,
    dailyEndpoint: config.dailyEndpoint || undefined,
    scopes: config.scopes?.length ? config.scopes : DEFAULT_GARMIN_SCOPES,
  };
}

function generateId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

function padTwo(n: number): string {
  return String(n).padStart(2, '0');
}

function formatExportDate(isoString: string): string {
  const d = new Date(isoString);
  return d.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
}

function formatSyncStatus(
  status: GoogleDriveSyncStatus | OneDriveSyncStatus,
  signedIn: boolean
): string {
  if (!signedIn) return 'Not connected.';
  if (status.state === 'pending') return 'Sync pending.';
  if (status.state === 'error') return status.lastError ?? 'Sync error.';
  if (status.lastSyncedAt) return `Synced ${formatExportDate(status.lastSyncedAt)}.`;
  return 'Ready to sync.';
}

function formatFitStatus(
  signedIn: boolean,
  lastSyncedAt: string | null,
  lastError: string | null
): string {
  return formatHealthSyncStatus(signedIn, lastSyncedAt, lastError);
}

function formatGarminStatus(
  connected: boolean,
  lastSyncedAt: string | null,
  lastError: string | null
): string {
  return formatHealthSyncStatus(connected, lastSyncedAt, lastError);
}

function getInitialOnlineState(): boolean {
  if (Platform.OS !== 'web') return true;
  return typeof navigator === 'undefined' ? true : navigator.onLine;
}

function confirmHealthProviderSwitch(
  activeProvider: HealthSyncProvider | null,
  nextProvider: HealthSyncProvider
): Promise<boolean> {
  if (!activeProvider || activeProvider === nextProvider) return Promise.resolve(true);

  const activeLabel = healthSyncProviderLabel(activeProvider);
  const nextLabel = healthSyncProviderLabel(nextProvider);
  const message = `Switch from ${activeLabel} to ${nextLabel}? Only one health sync provider can be active at a time. Existing synced entries stay in your diary, but unsynced provider state may be lost.`;

  if (Platform.OS === 'web' && typeof globalThis.confirm === 'function') {
    return Promise.resolve(globalThis.confirm(message));
  }

  return new Promise((resolve) => {
    Alert.alert('Switch health sync provider?', message, [
      { text: 'Cancel', style: 'cancel', onPress: () => resolve(false) },
      { text: `Use ${nextLabel}`, style: 'destructive', onPress: () => resolve(true) },
    ]);
  });
}

function parseOptionalMacroTarget(value: string): number | null | undefined {
  const trimmed = value.trim();
  if (!trimmed) return null;
  const parsed = parseFloat(trimmed);
  return !isNaN(parsed) && parsed > 0 ? parsed : undefined;
}

function parseRequiredMacroPercent(value: string): number | undefined {
  const parsed = parseFloat(value.trim());
  return Number.isFinite(parsed) && parsed > 0 && parsed < 100 ? parsed : undefined;
}

function macroTargetInputsForTarget(target: Target | null, mode: MacroTargetMode) {
  if (mode === 'percentage') {
    return {
      protein: target?.proteinPercent?.toString() ?? '',
      carbs: target?.carbsPercent?.toString() ?? '',
      fat: target?.fatPercent?.toString() ?? '',
    };
  }

  return {
    protein: target?.proteinG?.toString() ?? '',
    carbs: target?.carbsG?.toString() ?? '',
    fat: target?.fatG?.toString() ?? '',
  };
}

function parsePositiveNumber(value: string): number | null {
  const parsed = parseFloat(value.trim());
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

function formatSignedDailyEnergy(value: number, units: UnitPreference): string {
  if (value === 0) return `${formatEnergy(0, units)}/day`;
  return `${value > 0 ? '+' : '-'}${formatEnergy(Math.abs(value), units)}/day`;
}

async function readLastExportDate(): Promise<string | null> {
  try {
    const metaFile = new File(Paths.document, '.backup-meta.json');
    if (!metaFile.exists) return null;
    const content = await metaFile.text();
    const meta = JSON.parse(content) as { lastExportedAt?: string };
    return meta.lastExportedAt ?? null;
  } catch {
    return null;
  }
}

function writeLastExportDate(isoString: string): void {
  try {
    const metaFile = new File(Paths.document, '.backup-meta.json');
    metaFile.write(JSON.stringify({ lastExportedAt: isoString }));
  } catch {
    // best-effort; don't block export flow
  }
}

async function exchangeGarminCode(
  service: GarminHealthService,
  clientId: string,
  code: string,
  redirectUri: string,
  codeVerifier: string
) {
  const response = await fetch(service.getTokenEndpoint(), {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'authorization_code',
      client_id: clientId,
      code,
      redirect_uri: redirectUri,
      code_verifier: codeVerifier,
    }).toString(),
  });
  if (!response.ok) {
    throw new Error(`Garmin authorization failed (${response.status})`);
  }

  const token = (await response.json()) as {
    access_token?: string;
    refresh_token?: string;
    expires_in?: number;
  };
  if (!token.access_token) {
    throw new Error('Garmin authorization did not return an access token.');
  }
  return {
    accessToken: token.access_token,
    refreshToken: token.refresh_token ?? null,
    expiresAt:
      token.expires_in != null
        ? new Date(Date.now() + token.expires_in * 1000).toISOString()
        : null,
  };
}

function executeImport(
  service: ImportService,
  rawData: ReturnType<typeof service.parse>,
  mode: ImportMode,
  onStart: () => void,
  onDone: () => void
): void {
  onStart();
  try {
    const result = service.importData(rawData, mode);
    Alert.alert(
      'Import complete',
      `Imported: ${result.foodsImported} food${result.foodsImported !== 1 ? 's' : ''}, ${result.diaryEntriesImported} diary entr${result.diaryEntriesImported !== 1 ? 'ies' : 'y'}, ${result.burnEntriesImported} burn entr${result.burnEntriesImported !== 1 ? 'ies' : 'y'}, ${result.mealCombosImported} meal combo${result.mealCombosImported !== 1 ? 's' : ''}.`
    );
  } catch (err) {
    Alert.alert(
      'Import failed',
      err instanceof Error ? err.message : 'An error occurred during import.'
    );
  } finally {
    onDone();
  }
}

export default function SettingsScreen() {
  const { isDark } = useResolvedTheme();
  const googleOAuthConfig = getGoogleOAuthConfig();
  const isGoogleOAuthConfigured = hasGoogleOAuthConfig(googleOAuthConfig);
  const microsoftOAuthConfig = getMicrosoftOAuthConfig();
  const isMicrosoftOAuthConfigured = Boolean(microsoftOAuthConfig.clientId);
  const garminOAuthConfig = useMemo(() => getGarminOAuthConfig(), []);
  const garminService = useMemo(
    () => new GarminHealthService(garminOAuthConfig),
    [garminOAuthConfig]
  );
  const isGarminOAuthConfigured = garminService.isConfigured();
  const garminRedirectUri = AuthSession.makeRedirectUri({
    scheme: GOOGLE_AUTH_REDIRECT_SCHEME,
    path: GARMIN_AUTH_REDIRECT_PATH,
  });
  const [garminRequest, garminResponse, promptGarminSignIn] = AuthSession.useAuthRequest(
    {
      clientId: garminOAuthConfig.clientId ?? 'missing-garmin-oauth-client-id',
      redirectUri: garminRedirectUri,
      responseType: AuthSession.ResponseType.Code,
      scopes: garminService.getScopes(),
      usePKCE: true,
    },
    {
      authorizationEndpoint: garminService.getAuthorizationEndpoint(),
      tokenEndpoint: garminService.getTokenEndpoint(),
    }
  );
  const [driveGoogleRequest, driveGoogleResponse, promptDriveGoogleSignIn] = Google.useAuthRequest(
    {
      ...googleOAuthConfig,
      clientId:
        googleOAuthConfig.webClientId ??
        googleOAuthConfig.iosClientId ??
        googleOAuthConfig.androidClientId ??
        'missing-google-oauth-client-id',
      redirectUri: Platform.OS === 'web' ? undefined : GOOGLE_AUTH_NATIVE_REDIRECT_URI,
      scopes: GOOGLE_DRIVE_SCOPES,
      selectAccount: true,
    },
    GOOGLE_AUTH_REDIRECT_OPTIONS
  );
  const [fitGoogleRequest, fitGoogleResponse, promptFitGoogleSignIn] = Google.useAuthRequest(
    {
      ...googleOAuthConfig,
      clientId:
        googleOAuthConfig.webClientId ??
        googleOAuthConfig.iosClientId ??
        googleOAuthConfig.androidClientId ??
        'missing-google-oauth-client-id',
      redirectUri: Platform.OS === 'web' ? undefined : GOOGLE_AUTH_NATIVE_REDIRECT_URI,
      scopes: GOOGLE_FIT_SCOPES,
      selectAccount: true,
    },
    GOOGLE_AUTH_REDIRECT_OPTIONS
  );
  const oneDriveRedirectUri = AuthSession.makeRedirectUri({
    scheme: GOOGLE_AUTH_REDIRECT_SCHEME,
    path: ONEDRIVE_AUTH_REDIRECT_PATH,
  });
  const [oneDriveRequest, oneDriveResponse, promptOneDriveSignIn] = AuthSession.useAuthRequest(
    {
      clientId: microsoftOAuthConfig.clientId ?? 'missing-microsoft-oauth-client-id',
      redirectUri: oneDriveRedirectUri,
      responseType: AuthSession.ResponseType.Code,
      scopes: ONEDRIVE_SCOPES,
      usePKCE: true,
    },
    MICROSOFT_AUTH_DISCOVERY
  );
  const { currentTarget, loadCurrentTarget, saveTarget } = useTargetsStore();
  const clearAllDiaryEntries = useDiaryStore((state) => state.clearAllEntries);
  const {
    preferences,
    loadPreferences,
    setUnitsPreference,
    setMeasurementSystemPreference,
    setThemePreference,
    setCountryCodePreference,
  } = usePreferencesStore();
  const importHealthReadings = useBurnStore((state) => state.importHealthReadings);
  const importHealthBurnEntries = useBurnStore((state) => state.importHealthBurnEntries);
  const [targetOverride, setTargetOverride] = useState<string | null>(null);
  const [macroTargetModeOverride, setMacroTargetModeOverride] = useState<MacroTargetMode | null>(
    null
  );
  const [proteinTargetOverride, setProteinTargetOverride] = useState<string | null>(null);
  const [carbsTargetOverride, setCarbsTargetOverride] = useState<string | null>(null);
  const [fatTargetOverride, setFatTargetOverride] = useState<string | null>(null);
  const [calculatorOpen, setCalculatorOpen] = useState(false);
  const [calculatorWeight, setCalculatorWeight] = useState('');
  const [calculatorTargetWeight, setCalculatorTargetWeight] = useState('');
  const [calculatorHeightCm, setCalculatorHeightCm] = useState('');
  const [calculatorHeightFt, setCalculatorHeightFt] = useState('');
  const [calculatorHeightIn, setCalculatorHeightIn] = useState('');
  const [calculatorAge, setCalculatorAge] = useState('');
  const [calculatorRate, setCalculatorRate] = useState('');
  const [calculatorSex, setCalculatorSex] = useState<TargetCalculatorSex>('female');
  const [calculatorActivity, setCalculatorActivity] =
    useState<TargetCalculatorActivity>('moderate');
  const [calculatorResult, setCalculatorResult] = useState<TargetCalculatorResult | null>(null);
  const inputValue = targetOverride ?? currentTarget?.calories?.toString() ?? '';
  const macroTargetMode = macroTargetModeOverride ?? currentTarget?.macroTargetMode ?? 'grams';
  const currentMacroTargetInputs = macroTargetInputsForTarget(currentTarget, macroTargetMode);
  const proteinInputValue = proteinTargetOverride ?? currentMacroTargetInputs.protein;
  const carbsInputValue = carbsTargetOverride ?? currentMacroTargetInputs.carbs;
  const fatInputValue = fatTargetOverride ?? currentMacroTargetInputs.fat;
  const usesMetricBodyUnits = preferences.measurementSystem === 'metric';
  const [countryPickerOpen, setCountryPickerOpen] = useState(false);
  const selectedFoodCountryLabel = getFoodCountryPreferenceLabel(preferences.countryCode);

  const [reminderEnabled, setReminderEnabled] = useState(false);
  const [reminderTime, setReminderTime] = useState<ReminderTime>({ hour: 20, minute: 0 });
  const [reminderHourInput, setReminderHourInput] = useState('20');
  const [reminderMinuteInput, setReminderMinuteInput] = useState('00');

  const [lastExportedAt, setLastExportedAt] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);
  const [driveStatus, setDriveStatus] = useState<GoogleDriveSyncStatus>({
    state: 'signed_out',
    lastSyncedAt: null,
    lastError: null,
  });
  const [driveSignedIn, setDriveSignedIn] = useState(false);
  const [driveSyncing, setDriveSyncing] = useState(false);
  const [oneDriveStatus, setOneDriveStatus] = useState<OneDriveSyncStatus>({
    state: 'signed_out',
    lastSyncedAt: null,
    lastError: null,
  });
  const [oneDriveSignedIn, setOneDriveSignedIn] = useState(false);
  const [oneDriveSyncing, setOneDriveSyncing] = useState(false);
  const [fitSignedIn, setFitSignedIn] = useState(false);
  const [fitAccessToken, setFitAccessToken] = useState<string | null>(null);
  const [fitLastSyncedAt, setFitLastSyncedAt] = useState<string | null>(null);
  const [fitLastError, setFitLastError] = useState<string | null>(null);
  const [fitSyncing, setFitSyncing] = useState(false);
  const [garminConnected, setGarminConnected] = useState(false);
  const [garminAccessToken, setGarminAccessToken] = useState<string | null>(null);
  const [garminLastSyncedAt, setGarminLastSyncedAt] = useState<string | null>(null);
  const [garminLastError, setGarminLastError] = useState<string | null>(null);
  const [garminSyncing, setGarminSyncing] = useState(false);
  const [manualHealthSyncing, setManualHealthSyncing] = useState(false);
  const [manualHealthSyncMessage, setManualHealthSyncMessage] = useState<string | null>(null);
  const [isOnline, setIsOnline] = useState(getInitialOnlineState);
  const [activeHealthProvider, setActiveHealthProviderState] = useState<HealthSyncProvider | null>(
    null
  );
  const confirmedHealthProviderSwitchRef = useRef<HealthSyncProvider | null>(null);
  const handledOneDriveCodeRef = useRef<string | null>(null);
  useEffect(() => {
    loadPreferences();
    loadCurrentTarget(localDateString());
    if (Platform.OS !== 'web') {
      getDailyReminderTime().then((time) => {
        if (time) {
          setReminderEnabled(true);
          setReminderTime(time);
          setReminderHourInput(padTwo(time.hour));
          setReminderMinuteInput(padTwo(time.minute));
        }
      });
      readLastExportDate().then(setLastExportedAt);
      const service = new GoogleDriveSyncService(getDatabase());
      service.getStatus().then(setDriveStatus);
      service.getStoredToken().then((token) => setDriveSignedIn(Boolean(token)));
      const oneDriveService = new OneDriveSyncService(getDatabase());
      oneDriveService.getStatus().then(setOneDriveStatus);
      oneDriveService.getStoredToken().then((token) => setOneDriveSignedIn(Boolean(token)));
    }
    garminService.getStatus().then((status) => {
      setGarminConnected(status.connected);
      setGarminLastSyncedAt(status.lastSyncedAt);
      setGarminLastError(status.lastError);
    });
    garminService.getStoredToken().then((token) => {
      setGarminAccessToken(token?.accessToken ?? null);
      setGarminConnected((connected) => connected || Boolean(token));
    });
    getActiveHealthProvider().then(setActiveHealthProviderState);
  }, [garminService, loadCurrentTarget, loadPreferences]);

  function handleMacroTargetModeChange(mode: MacroTargetMode) {
    setMacroTargetModeOverride(mode);
    setProteinTargetOverride(null);
    setCarbsTargetOverride(null);
    setFatTargetOverride(null);
  }

  function getMacroTargetValues(): Pick<
    Target,
    | 'macroTargetMode'
    | 'proteinG'
    | 'carbsG'
    | 'fatG'
    | 'proteinPercent'
    | 'carbsPercent'
    | 'fatPercent'
  > | null {
    if (macroTargetMode === 'percentage') {
      const proteinPercent = parseRequiredMacroPercent(proteinInputValue);
      const carbsPercent = parseRequiredMacroPercent(carbsInputValue);
      const fatPercent = parseRequiredMacroPercent(fatInputValue);
      const totalPercent = (proteinPercent ?? 0) + (carbsPercent ?? 0) + (fatPercent ?? 0);

      if (
        proteinPercent === undefined ||
        carbsPercent === undefined ||
        fatPercent === undefined ||
        Math.round(totalPercent * 10) / 10 !== 100
      ) {
        Alert.alert('Invalid value', 'Macro percentages must be greater than 0 and sum to 100.');
        return null;
      }

      return {
        macroTargetMode,
        proteinG: null,
        carbsG: null,
        fatG: null,
        proteinPercent,
        carbsPercent,
        fatPercent,
      };
    }

    const proteinG = parseOptionalMacroTarget(proteinInputValue);
    const carbsG = parseOptionalMacroTarget(carbsInputValue);
    const fatG = parseOptionalMacroTarget(fatInputValue);
    if (proteinG === undefined || carbsG === undefined || fatG === undefined) {
      Alert.alert('Invalid value', 'Macro targets must be empty or greater than 0.');
      return null;
    }

    return {
      macroTargetMode,
      proteinG,
      carbsG,
      fatG,
      proteinPercent: null,
      carbsPercent: null,
      fatPercent: null,
    };
  }

  function handleSaveTarget() {
    const calories = parseInt(inputValue, 10);
    if (isNaN(calories) || calories <= 0) {
      Alert.alert('Invalid value', 'Please enter a valid calorie target greater than 0.');
      return;
    }
    const macroTargets = getMacroTargetValues();
    if (!macroTargets) return;
    const target: Target = {
      id: generateId(),
      calories,
      ...macroTargets,
      effectiveFrom: localDateString(),
    };
    saveTarget(target);
    setTargetOverride(null);
    setMacroTargetModeOverride(null);
    setProteinTargetOverride(null);
    setCarbsTargetOverride(null);
    setFatTargetOverride(null);
  }

  function handleCalculateTarget() {
    const weight = parsePositiveNumber(calculatorWeight);
    const targetWeight = parsePositiveNumber(calculatorTargetWeight);
    const age = parsePositiveNumber(calculatorAge);
    const rate = parsePositiveNumber(calculatorRate);
    const heightCmInput = parsePositiveNumber(calculatorHeightCm);
    const heightFt = parseFloat(calculatorHeightFt.trim() || '0');
    const heightIn = parseFloat(calculatorHeightIn.trim() || '0');
    const heightCm = usesMetricBodyUnits
      ? heightCmInput
      : Number.isFinite(heightFt) && Number.isFinite(heightIn) && heightFt >= 0 && heightIn >= 0
        ? inchesToCm(heightFt * 12 + heightIn)
        : null;

    if (!weight || !targetWeight || !age || !rate || !heightCm || age < 13 || age > 120) {
      Alert.alert(
        'Invalid calculator values',
        'Enter valid body metrics, age between 13 and 120, and a weekly rate greater than 0.'
      );
      return;
    }

    const weightKg = usesMetricBodyUnits ? weight : poundsToKg(weight);
    const targetWeightKg = usesMetricBodyUnits ? targetWeight : poundsToKg(targetWeight);
    setCalculatorResult(
      calculateTargetCalories({
        weightKg,
        heightCm,
        age,
        sex: calculatorSex,
        activity: calculatorActivity,
        targetWeightKg,
        rateKgPerWeek: usesMetricBodyUnits ? rate : poundsToKg(rate),
      })
    );
  }

  function handleApplyCalculatedTarget() {
    if (!calculatorResult) return;
    const macroTargets = getMacroTargetValues();
    if (!macroTargets) return;

    saveTarget({
      id: generateId(),
      calories: calculatorResult.targetCalories,
      maintenanceCalories: calculatorResult.tdee,
      ...macroTargets,
      effectiveFrom: localDateString(),
    });
    setTargetOverride(null);
    setMacroTargetModeOverride(null);
    setProteinTargetOverride(null);
    setCarbsTargetOverride(null);
    setFatTargetOverride(null);
  }

  function handleClearDiaryData() {
    clearAllDiaryEntries();
    Alert.alert('Diary cleared', 'All diary entries have been deleted.');
  }

  function confirmClearDiaryData() {
    if (Platform.OS === 'web' && typeof globalThis.confirm === 'function') {
      if (globalThis.confirm('Delete all diary entries? This cannot be undone.')) {
        handleClearDiaryData();
      }
      return;
    }

    Alert.alert('Clear diary data?', 'This deletes every diary entry. This cannot be undone.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Clear data', style: 'destructive', onPress: handleClearDiaryData },
    ]);
  }

  async function handleToggleReminder(enabled: boolean) {
    if (enabled) {
      const granted = await requestNotificationPermissions();
      if (!granted) {
        Alert.alert(
          'Permission required',
          'Enable notifications in system settings to use meal reminders.'
        );
        return;
      }
      await scheduleDailyReminder(reminderTime);
    } else {
      await cancelDailyReminder();
    }
    setReminderEnabled(enabled);
  }

  async function handleSaveReminderTime() {
    const hour = parseInt(reminderHourInput, 10);
    const minute = parseInt(reminderMinuteInput, 10);
    if (isNaN(hour) || hour < 0 || hour > 23 || isNaN(minute) || minute < 0 || minute > 59) {
      Alert.alert('Invalid time', 'Enter a valid hour (0–23) and minute (0–59).');
      return;
    }
    const time: ReminderTime = { hour, minute };
    setReminderTime(time);
    if (reminderEnabled) {
      await scheduleDailyReminder(time);
    }
  }

  const handleExport = useCallback(async () => {
    if (Platform.OS === 'web') {
      Alert.alert('Not supported', 'Data export is not available on web.');
      return;
    }
    const exportFile = new File(Paths.cache, `calorie-tracker-backup-${Date.now()}.json`);
    try {
      const json = new ExportService(getDatabase()).exportAsJson();
      exportFile.write(json);
      const canShare = await Sharing.isAvailableAsync();
      if (!canShare) {
        Alert.alert('Export failed', 'File sharing is not available on this device.');
        return;
      }
      await Sharing.shareAsync(exportFile.uri, {
        mimeType: 'application/json',
        dialogTitle: 'Save backup file',
        UTI: 'public.json',
      });
      const now = new Date().toISOString();
      writeLastExportDate(now);
      setLastExportedAt(now);
    } catch {
      Alert.alert('Export failed', 'Unable to export data. Please try again.');
    } finally {
      try {
        exportFile.delete();
      } catch {
        // best-effort cleanup
      }
    }
  }, []);

  const handleImport = useCallback(async () => {
    if (Platform.OS === 'web') {
      Alert.alert('Not supported', 'Data import is not available on web.');
      return;
    }
    try {
      const picked = await DocumentPicker.getDocumentAsync({
        type: ['application/json', 'text/plain', '*/*'],
        copyToCacheDirectory: true,
      });
      if (picked.canceled) return;
      const uri = picked.assets[0].uri;
      const pickedFile = new File(uri);
      const content = await pickedFile.text();
      const service = new ImportService(getDatabase());
      let rawData: ReturnType<typeof service.parse>;
      try {
        rawData = service.parse(content);
      } catch (err) {
        Alert.alert('Invalid file', err instanceof Error ? err.message : 'Could not read backup.');
        return;
      }

      const foodCount = Array.isArray(rawData.foods) ? rawData.foods.length : 0;
      const entryCount = Array.isArray(rawData.diaryEntries) ? rawData.diaryEntries.length : 0;
      const burnCount = Array.isArray(rawData.burnEntries) ? rawData.burnEntries.length : 0;
      const comboCount = Array.isArray(rawData.mealCombos) ? rawData.mealCombos.length : 0;

      Alert.alert(
        'Import backup',
        `This backup contains ${foodCount} food${foodCount !== 1 ? 's' : ''}, ${entryCount} diary entr${entryCount !== 1 ? 'ies' : 'y'}, ${burnCount} burn entr${burnCount !== 1 ? 'ies' : 'y'}, and ${comboCount} meal combo${comboCount !== 1 ? 's' : ''}.\n\nHow would you like to import?`,
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Add missing only',
            onPress: () =>
              executeImport(
                service,
                rawData,
                'merge',
                () => setImporting(true),
                () => setImporting(false)
              ),
          },
          {
            text: 'Overwrite all data',
            style: 'destructive',
            onPress: () =>
              executeImport(
                service,
                rawData,
                'overwrite',
                () => setImporting(true),
                () => setImporting(false)
              ),
          },
        ]
      );
    } catch {
      Alert.alert('Import failed', 'Unable to open file. Please try again.');
    }
  }, []);

  const handleGoogleSignIn = useCallback(async () => {
    if (!isGoogleOAuthConfigured) {
      Alert.alert(
        'Google Drive is not configured',
        'Add Google OAuth client IDs to app config before enabling Drive sync.'
      );
      return;
    }
    if (Platform.OS !== 'web') {
      try {
        const token = await signInWithGoogleNative(googleOAuthConfig, GOOGLE_DRIVE_SCOPES);
        if (!token) return;

        const service = new GoogleDriveSyncService(getDatabase());
        await service.saveToken({ accessToken: token.accessToken, expiresAt: null });
        setDriveSignedIn(true);
        setDriveSyncing(true);
        const status = await service.syncNow(token.accessToken);
        setDriveStatus(status);
        setDriveSignedIn(status.state !== 'signed_out');
      } catch (error) {
        Alert.alert(
          'Google sign-in failed',
          error instanceof Error ? error.message : 'Unable to sign in with Google.'
        );
      } finally {
        setDriveSyncing(false);
      }
      return;
    }
    await promptDriveGoogleSignIn();
  }, [googleOAuthConfig, isGoogleOAuthConfigured, promptDriveGoogleSignIn]);

  const handleOneDriveSignIn = useCallback(async () => {
    if (!isMicrosoftOAuthConfigured) {
      Alert.alert(
        'OneDrive is not configured',
        'Add a Microsoft OAuth client ID to app config before enabling OneDrive sync.'
      );
      return;
    }
    await promptOneDriveSignIn();
  }, [isMicrosoftOAuthConfigured, promptOneDriveSignIn]);

  const deactivateHealthProvider = useCallback(
    async (provider: HealthSyncProvider): Promise<void> => {
      if (provider === 'google_fit') {
        setFitSignedIn(false);
        setFitAccessToken(null);
        setFitLastError(null);
        return;
      }

      if (provider === 'health_connect') return;

      await garminService.disconnect();
      setGarminConnected(false);
      setGarminAccessToken(null);
      setGarminLastSyncedAt(null);
      setGarminLastError(null);
    },
    [garminService]
  );

  const activateHealthProvider = useCallback(
    async (provider: HealthSyncProvider): Promise<void> => {
      if (activeHealthProvider && activeHealthProvider !== provider) {
        await deactivateHealthProvider(activeHealthProvider);
      }
      await setActiveHealthProvider(provider);
      setActiveHealthProviderState(provider);
      confirmedHealthProviderSwitchRef.current = null;
    },
    [activeHealthProvider, deactivateHealthProvider]
  );

  const canSwitchToHealthProvider = useCallback(
    async (provider: HealthSyncProvider): Promise<boolean> => {
      if (confirmedHealthProviderSwitchRef.current === provider) return true;
      const confirmed = await confirmHealthProviderSwitch(activeHealthProvider, provider);
      if (confirmed && activeHealthProvider && activeHealthProvider !== provider) {
        confirmedHealthProviderSwitchRef.current = provider;
      }
      return confirmed;
    },
    [activeHealthProvider]
  );

  const handleFitSignIn = useCallback(async () => {
    if (!isGoogleOAuthConfigured) {
      Alert.alert(
        'Google Fit is not configured',
        'Add Google OAuth client IDs to app config before enabling Fit sync.'
      );
      return;
    }
    if (!(await canSwitchToHealthProvider('google_fit'))) return;

    if (Platform.OS !== 'web') {
      const date = localDateString();
      setFitSyncing(true);
      setFitLastError(null);
      try {
        const token = await signInWithGoogleNative(googleOAuthConfig, GOOGLE_FIT_SCOPES);
        if (!token) return;

        setFitAccessToken(token.accessToken);
        setFitSignedIn(true);
        await activateHealthProvider('google_fit');
        const readings = await new GoogleFitWebService().getCaloriesBurned(token.accessToken, date);
        const imported = importHealthReadings(date, readings, { force: true });
        setFitLastSyncedAt(new Date().toISOString());
        if (!imported) {
          setFitLastError('No Google Fit calorie burn found for today.');
        }
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Unable to sign in with Google.';
        setFitLastError(message);
        Alert.alert('Google sign-in failed', message);
      } finally {
        setFitSyncing(false);
      }
      return;
    }
    await promptFitGoogleSignIn();
  }, [
    activateHealthProvider,
    canSwitchToHealthProvider,
    googleOAuthConfig,
    importHealthReadings,
    isGoogleOAuthConfigured,
    promptFitGoogleSignIn,
  ]);

  const handleFitSync = useCallback(
    async (providedAccessToken?: string, options: { force?: boolean } = { force: true }) => {
      if (!(await canSwitchToHealthProvider('google_fit'))) return;

      const date = localDateString();
      setFitSyncing(true);
      setFitLastError(null);
      try {
        const token = providedAccessToken ?? fitAccessToken;
        if (!token) {
          await handleFitSignIn();
          return;
        }

        setFitSignedIn(true);
        await activateHealthProvider('google_fit');
        const readings = await new GoogleFitWebService().getCaloriesBurned(token, date);

        const imported = importHealthReadings(date, readings, { force: options.force ?? true });
        const syncedAt = new Date().toISOString();
        setFitLastSyncedAt(syncedAt);
        if (!imported) {
          setFitLastError('No Google Fit calorie burn found for today.');
        }
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Unable to sync Google Fit.';
        setFitLastError(message);
      } finally {
        setFitSyncing(false);
      }
    },
    [
      activateHealthProvider,
      canSwitchToHealthProvider,
      fitAccessToken,
      handleFitSignIn,
      importHealthReadings,
    ]
  );

  const handleGarminSync = useCallback(
    async (providedAccessToken?: string, options: { force?: boolean } = { force: true }) => {
      if (!(await canSwitchToHealthProvider('garmin'))) return;

      const date = localDateString();
      setGarminSyncing(true);
      setGarminLastError(null);
      try {
        if (Platform.OS === 'android') {
          if (!healthService || !(await healthService.isAvailable())) {
            const message = 'Health Connect is unavailable on this device.';
            await garminService.markError(new Error(message));
            setGarminLastError(message);
            return;
          }

          const granted = await healthService.requestPermissions();
          if (!granted) {
            const message = 'Health Connect calorie permission was not granted.';
            await garminService.markError(new Error(message));
            setGarminLastError(message);
            return;
          }

          const readings = await healthService.getCaloriesBurned(date, {
            preferredSource: 'garmin',
          });
          const imported = importHealthReadings(date, readings, { force: options.force ?? true });
          const status = await garminService.markSynced();
          await activateHealthProvider('garmin');
          setGarminConnected(true);
          setGarminLastSyncedAt(status.lastSyncedAt);
          setGarminLastError(imported ? null : 'No Garmin calorie burn found for today.');
          return;
        }

        const token =
          providedAccessToken ??
          garminAccessToken ??
          (await garminService.getStoredToken())?.accessToken;
        if (!token) {
          if (!isGarminOAuthConfigured) {
            Alert.alert(
              'Garmin is not configured',
              'Add Garmin OAuth credentials to app config before enabling Garmin sync.'
            );
            return;
          }
          await promptGarminSignIn();
          return;
        }

        setGarminAccessToken(token);
        setGarminConnected(true);
        await activateHealthProvider('garmin');
        const [readings, activities] = await Promise.all([
          garminService.getCaloriesBurned(token, date),
          garminService.getActivityBurnEntries(token, date),
        ]);
        const importedDaily = importHealthReadings(date, readings, {
          force: options.force ?? true,
        });
        importHealthBurnEntries(activities, { force: options.force ?? true });
        const status = await garminService.markSynced();
        setGarminLastSyncedAt(status.lastSyncedAt);
        setGarminLastError(
          activities.length || importedDaily ? null : 'No Garmin calorie burn found for today.'
        );
      } catch (error) {
        const status = await garminService.markError(error);
        setGarminLastError(status.lastError);
      } finally {
        setGarminSyncing(false);
      }
    },
    [
      activateHealthProvider,
      canSwitchToHealthProvider,
      garminAccessToken,
      garminService,
      importHealthReadings,
      importHealthBurnEntries,
      isGarminOAuthConfigured,
      promptGarminSignIn,
    ]
  );

  const handleHealthConnectConnect = useCallback(async () => {
    if (!(await canSwitchToHealthProvider('health_connect'))) return;
    if (Platform.OS !== 'android' || !healthService || !(await healthService.isAvailable())) {
      Alert.alert(
        'Health Connect is unavailable',
        'Health Connect calorie sync requires a supported Android device.'
      );
      return;
    }

    const granted = await healthService.requestPermissions();
    if (!granted) {
      Alert.alert(
        'Permission required',
        'Allow active and total calorie access in Health Connect to enable sync.'
      );
      return;
    }
    await activateHealthProvider('health_connect');
    setManualHealthSyncMessage('Health Connect is connected and ready to sync.');
  }, [activateHealthProvider, canSwitchToHealthProvider]);

  const handleDriveSync = useCallback(
    async (providedAccessToken?: string) => {
      const service = new GoogleDriveSyncService(getDatabase());
      const token = providedAccessToken ?? (await service.getStoredToken())?.accessToken;
      if (!token) {
        await handleGoogleSignIn();
        return;
      }

      setDriveSyncing(true);
      try {
        const status = await service.syncNow(token);
        setDriveStatus(status);
        setDriveSignedIn(status.state !== 'signed_out');
      } catch (error) {
        setDriveStatus({
          state: 'error',
          lastSyncedAt: driveStatus.lastSyncedAt,
          lastError: error instanceof Error ? error.message : 'Unable to sync.',
        });
      } finally {
        setDriveSyncing(false);
      }
    },
    [driveStatus.lastSyncedAt, handleGoogleSignIn]
  );

  const handleOneDriveSync = useCallback(
    async (providedAccessToken?: string) => {
      const service = new OneDriveSyncService(getDatabase());
      const token = providedAccessToken ?? (await service.getStoredToken())?.accessToken;
      if (!token) {
        await handleOneDriveSignIn();
        return;
      }

      setOneDriveSyncing(true);
      try {
        const status = await service.syncNow(token);
        setOneDriveStatus(status);
        setOneDriveSignedIn(status.state !== 'signed_out');
      } catch (error) {
        setOneDriveStatus({
          state: 'error',
          lastSyncedAt: oneDriveStatus.lastSyncedAt,
          lastError: error instanceof Error ? error.message : 'Unable to sync.',
        });
      } finally {
        setOneDriveSyncing(false);
      }
    },
    [handleOneDriveSignIn, oneDriveStatus.lastSyncedAt]
  );

  const handleManualHealthSync = useCallback(async () => {
    setManualHealthSyncing(true);
    setManualHealthSyncMessage(null);
    try {
      const result = await new HealthAutoSyncService().syncConnectedHealthApps({ force: true });
      setManualHealthSyncMessage(formatManualHealthSyncResult(result));
    } catch (error) {
      setManualHealthSyncMessage(
        `Health sync failed: ${error instanceof Error ? error.message : 'Please try again.'}`
      );
    } finally {
      setManualHealthSyncing(false);
    }
  }, []);

  const handleDriveSignOut = useCallback(async () => {
    const service = new GoogleDriveSyncService(getDatabase());
    await service.signOut();
    setDriveSignedIn(false);
    setDriveStatus({ state: 'signed_out', lastSyncedAt: null, lastError: null });
  }, []);

  const handleOneDriveSignOut = useCallback(async () => {
    const service = new OneDriveSyncService(getDatabase());
    await service.signOut();
    setOneDriveSignedIn(false);
    setOneDriveStatus({ state: 'signed_out', lastSyncedAt: null, lastError: null });
  }, []);

  const handleGarminDisconnect = useCallback(async () => {
    await garminService.disconnect();
    await clearActiveHealthProvider('garmin');
    setActiveHealthProviderState((provider) => (provider === 'garmin' ? null : provider));
    setGarminConnected(false);
    setGarminAccessToken(null);
    setGarminLastSyncedAt(null);
    setGarminLastError(null);
  }, [garminService]);

  const handleFitDisconnect = useCallback(async () => {
    await clearActiveHealthProvider('google_fit');
    setActiveHealthProviderState((provider) => (provider === 'google_fit' ? null : provider));
    setFitSignedIn(false);
    setFitAccessToken(null);
    setFitLastError(null);
    setManualHealthSyncMessage(null);
  }, []);

  const handleHealthConnectDisconnect = useCallback(async () => {
    await clearActiveHealthProvider('health_connect');
    setActiveHealthProviderState((provider) => (provider === 'health_connect' ? null : provider));
    setManualHealthSyncMessage(null);
  }, []);

  useEffect(() => {
    if (driveGoogleResponse?.type !== 'success') return;
    const authentication = driveGoogleResponse.authentication;
    if (!authentication?.accessToken) {
      Alert.alert('Google sign-in failed', 'No access token was returned.');
      return;
    }

    const expiresAt =
      authentication.expiresIn != null
        ? new Date((authentication.issuedAt + authentication.expiresIn) * 1000).toISOString()
        : null;

    const service = new GoogleDriveSyncService(getDatabase());
    service
      .saveToken({ accessToken: authentication.accessToken, expiresAt })
      .then(() => {
        setDriveSignedIn(true);
        return handleDriveSync(authentication.accessToken);
      })
      .catch((error) => {
        Alert.alert(
          'Google Drive sync failed',
          error instanceof Error ? error.message : 'Unable to save Google sign-in.'
        );
      });
  }, [driveGoogleResponse, handleDriveSync]);

  useEffect(() => {
    if (oneDriveResponse?.type !== 'success') return;
    const code = oneDriveResponse.params.code;
    if (!code || !oneDriveRequest?.codeVerifier) {
      Alert.alert('Microsoft sign-in failed', 'No authorization code was returned.');
      return;
    }
    if (handledOneDriveCodeRef.current === code) return;
    handledOneDriveCodeRef.current = code;

    AuthSession.exchangeCodeAsync(
      {
        clientId: microsoftOAuthConfig.clientId ?? '',
        code,
        redirectUri: oneDriveRedirectUri,
        extraParams: { code_verifier: oneDriveRequest.codeVerifier },
      },
      MICROSOFT_AUTH_DISCOVERY
    )
      .then(async (authentication) => {
        const expiresAt =
          authentication.expiresIn != null
            ? new Date((authentication.issuedAt + authentication.expiresIn) * 1000).toISOString()
            : null;
        const service = new OneDriveSyncService(getDatabase());
        await service.saveToken({
          accessToken: authentication.accessToken,
          refreshToken: authentication.refreshToken ?? null,
          expiresAt,
        });
        setOneDriveSignedIn(true);
        await handleOneDriveSync(authentication.accessToken);
      })
      .catch((error) => {
        Alert.alert(
          'OneDrive sync failed',
          error instanceof Error ? error.message : 'Unable to complete Microsoft sign-in.'
        );
      });
  }, [
    handleOneDriveSync,
    microsoftOAuthConfig.clientId,
    oneDriveRedirectUri,
    oneDriveRequest,
    oneDriveResponse,
  ]);

  useEffect(() => {
    if (fitGoogleResponse?.type !== 'success') return;
    const authentication = fitGoogleResponse.authentication;
    if (!authentication?.accessToken) {
      Alert.alert('Google sign-in failed', 'No access token was returned.');
      return;
    }

    Promise.resolve().then(async () => {
      if (!(await canSwitchToHealthProvider('google_fit'))) return;
      setFitAccessToken(authentication.accessToken);
      setFitSignedIn(true);
      await activateHealthProvider('google_fit');
      handleFitSync(authentication.accessToken);
    });
  }, [activateHealthProvider, canSwitchToHealthProvider, fitGoogleResponse, handleFitSync]);

  useEffect(() => {
    if (garminResponse?.type !== 'success') return;
    const code = garminResponse.params.code;
    if (!code || !garminRequest?.codeVerifier || !garminOAuthConfig.clientId) {
      Alert.alert('Garmin sign-in failed', 'No authorization code was returned.');
      return;
    }

    exchangeGarminCode(
      garminService,
      garminOAuthConfig.clientId,
      code,
      garminRedirectUri,
      garminRequest.codeVerifier
    )
      .then(async (token) => {
        if (!(await canSwitchToHealthProvider('garmin'))) return;
        await garminService.saveToken(token);
        setGarminAccessToken(token.accessToken);
        setGarminConnected(true);
        await activateHealthProvider('garmin');
        return handleGarminSync(token.accessToken);
      })
      .catch((error) => {
        const message = error instanceof Error ? error.message : 'Unable to sign in with Garmin.';
        setGarminLastError(message);
        Alert.alert('Garmin sign-in failed', message);
      });
  }, [
    garminOAuthConfig.clientId,
    garminRedirectUri,
    garminRequest?.codeVerifier,
    garminResponse,
    garminService,
    handleGarminSync,
    activateHealthProvider,
    canSwitchToHealthProvider,
  ]);

  useEffect(() => {
    if (!fitSignedIn) return;
    const interval = setInterval(() => {
      handleFitSync(undefined, { force: false });
    }, FIT_SYNC_INTERVAL_MS);
    return () => clearInterval(interval);
  }, [fitSignedIn, handleFitSync]);

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    const updateOnlineState = () => setIsOnline(getInitialOnlineState());
    window.addEventListener('online', updateOnlineState);
    window.addEventListener('offline', updateOnlineState);
    updateOnlineState();
    return () => {
      window.removeEventListener('online', updateOnlineState);
      window.removeEventListener('offline', updateOnlineState);
    };
  }, []);

  const cardStyle = {
    backgroundColor: isDark ? '#1f2937' : '#ffffff',
    borderColor: isDark ? '#374151' : '#f3f4f6',
  };
  const cardTitleStyle = { color: isDark ? '#f9fafb' : '#1f2937' };
  const labelStyle = { color: isDark ? '#d1d5db' : '#4b5563' };
  const inputStyle = {
    backgroundColor: isDark ? '#111827' : '#f3f4f6',
    color: isDark ? '#f9fafb' : '#111827',
  };
  const sectionTitleStyle = { color: isDark ? '#9ca3af' : '#6b7280' };

  return (
    <SafeAreaView
      className="flex-1"
      style={{ backgroundColor: isDark ? '#111827' : '#f9fafb' }}
      testID="settings-screen"
    >
      <ScrollView className="flex-1" contentContainerClassName="px-5 pt-6 pb-8">
        <Text className="text-2xl font-bold mb-1" style={{ color: isDark ? '#f9fafb' : '#111827' }}>
          Settings
        </Text>
        <Text className="text-sm mb-5" style={{ color: isDark ? '#9ca3af' : '#6b7280' }}>
          Keep daily targets, display preferences, data, and sync connections in one place.
        </Text>

        <Text className="text-xs font-semibold uppercase mb-2" style={sectionTitleStyle}>
          Goals
        </Text>
        <View
          className="rounded-2xl px-4 py-4 mb-4 border"
          style={cardStyle}
          testID="settings-target-card"
        >
          <Text className="text-base font-semibold mb-1" style={cardTitleStyle}>
            Daily calorie target
          </Text>
          <Text className="text-xs text-gray-400 mb-3">
            Used to show your progress toward your goal on the home screen.
          </Text>
          <View className="flex-row items-center">
            <TextInput
              className="flex-1 rounded-xl px-4 py-3 mr-3"
              style={inputStyle}
              placeholder="e.g. 2000"
              placeholderTextColor="#9ca3af"
              value={inputValue}
              onChangeText={setTargetOverride}
              keyboardType="numeric"
              returnKeyType="done"
              onSubmitEditing={handleSaveTarget}
              accessibilityLabel="Daily calorie target input"
            />
            <Pressable
              onPress={handleSaveTarget}
              className="bg-emerald-500 rounded-xl px-5 py-3"
              accessibilityRole="button"
              accessibilityLabel="Save daily calorie target"
            >
              <Text className="text-white font-semibold">Save</Text>
            </Pressable>
          </View>
          <Text className="text-sm font-medium mt-4 mb-2" style={labelStyle}>
            Macro targets (optional)
          </Text>
          <View className="flex-row rounded-xl border border-gray-200 dark:border-gray-700 overflow-hidden mb-3">
            {(['grams', 'percentage'] as const).map((mode) => {
              const selected = macroTargetMode === mode;
              return (
                <Pressable
                  key={mode}
                  onPress={() => handleMacroTargetModeChange(mode)}
                  className={`flex-1 py-2 ${selected ? 'bg-emerald-500' : 'bg-gray-50 dark:bg-gray-900'}`}
                  accessibilityRole="button"
                  accessibilityLabel={`Use macro targets in ${mode}`}
                >
                  <Text
                    className={`text-center text-sm font-semibold ${selected ? 'text-white' : 'text-gray-600 dark:text-gray-300'}`}
                  >
                    {mode === 'grams' ? 'Grams' : 'Percent'}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          <View className="flex-row">
            <View className="flex-1 mr-1">
              <Text className="text-xs text-gray-400 mb-1">
                Protein ({macroTargetMode === 'grams' ? 'g' : '%'})
              </Text>
              <TextInput
                className="rounded-xl px-3 py-3"
                style={inputStyle}
                placeholder={macroTargetMode === 'grams' ? 'e.g. 150' : 'e.g. 30'}
                placeholderTextColor="#9ca3af"
                value={proteinInputValue}
                onChangeText={setProteinTargetOverride}
                keyboardType="numeric"
                returnKeyType="next"
                accessibilityLabel="Protein target input"
              />
            </View>
            <View className="flex-1 mx-1">
              <Text className="text-xs text-gray-400 mb-1">
                Carbs ({macroTargetMode === 'grams' ? 'g' : '%'})
              </Text>
              <TextInput
                className="rounded-xl px-3 py-3"
                style={inputStyle}
                placeholder={macroTargetMode === 'grams' ? 'e.g. 200' : 'e.g. 40'}
                placeholderTextColor="#9ca3af"
                value={carbsInputValue}
                onChangeText={setCarbsTargetOverride}
                keyboardType="numeric"
                returnKeyType="next"
                accessibilityLabel="Carbs target input"
              />
            </View>
            <View className="flex-1 ml-1">
              <Text className="text-xs text-gray-400 mb-1">
                Fat ({macroTargetMode === 'grams' ? 'g' : '%'})
              </Text>
              <TextInput
                className="rounded-xl px-3 py-3"
                style={inputStyle}
                placeholder={macroTargetMode === 'grams' ? 'e.g. 67' : 'e.g. 30'}
                placeholderTextColor="#9ca3af"
                value={fatInputValue}
                onChangeText={setFatTargetOverride}
                keyboardType="numeric"
                returnKeyType="done"
                onSubmitEditing={handleSaveTarget}
                accessibilityLabel="Fat target input"
              />
            </View>
          </View>
          {currentTarget !== null && (
            <Text className="text-xs text-gray-400 mt-2">
              Current goal: {formatEnergy(currentTarget.calories, preferences.units)}/day
              {(currentTarget.macroTargetMode ?? 'grams') === 'percentage' &&
              currentTarget.proteinPercent &&
              currentTarget.carbsPercent &&
              currentTarget.fatPercent
                ? ` · P ${currentTarget.proteinPercent}% · C ${currentTarget.carbsPercent}% · F ${currentTarget.fatPercent}%`
                : currentTarget.proteinG && currentTarget.carbsG && currentTarget.fatG
                  ? ` · P ${currentTarget.proteinG}g · C ${currentTarget.carbsG}g · F ${currentTarget.fatG}g`
                  : ''}
            </Text>
          )}
          <Pressable
            onPress={() => setCalculatorOpen((open) => !open)}
            className="mt-4 border border-emerald-500 rounded-xl px-4 py-3"
            accessibilityRole="button"
            accessibilityLabel="Open target calorie calculator"
          >
            <Text className="text-emerald-600 font-semibold text-center">
              {calculatorOpen ? 'Hide calculator' : 'Calculate from body metrics'}
            </Text>
          </Pressable>
          {calculatorOpen && (
            <View className="mt-4 border-t pt-4" style={{ borderColor: cardStyle.borderColor }}>
              <Text className="text-sm font-semibold mb-2" style={labelStyle}>
                Target calorie calculator
              </Text>
              <View className="flex-row mb-3">
                <View className="flex-1 mr-1">
                  <Text className="text-xs text-gray-400 mb-1">
                    Weight ({usesMetricBodyUnits ? 'kg' : 'lb'})
                  </Text>
                  <TextInput
                    className="rounded-xl px-3 py-3"
                    style={inputStyle}
                    placeholder={usesMetricBodyUnits ? 'e.g. 80' : 'e.g. 180'}
                    placeholderTextColor="#9ca3af"
                    value={calculatorWeight}
                    onChangeText={setCalculatorWeight}
                    keyboardType="numeric"
                    accessibilityLabel="Calculator current weight input"
                  />
                </View>
                <View className="flex-1 ml-1">
                  <Text className="text-xs text-gray-400 mb-1">
                    Target ({usesMetricBodyUnits ? 'kg' : 'lb'})
                  </Text>
                  <TextInput
                    className="rounded-xl px-3 py-3"
                    style={inputStyle}
                    placeholder={usesMetricBodyUnits ? 'e.g. 75' : 'e.g. 170'}
                    placeholderTextColor="#9ca3af"
                    value={calculatorTargetWeight}
                    onChangeText={setCalculatorTargetWeight}
                    keyboardType="numeric"
                    accessibilityLabel="Calculator target weight input"
                  />
                </View>
              </View>
              {usesMetricBodyUnits ? (
                <View className="mb-3">
                  <Text className="text-xs text-gray-400 mb-1">Height (cm)</Text>
                  <TextInput
                    className="rounded-xl px-3 py-3"
                    style={inputStyle}
                    placeholder="e.g. 180"
                    placeholderTextColor="#9ca3af"
                    value={calculatorHeightCm}
                    onChangeText={setCalculatorHeightCm}
                    keyboardType="numeric"
                    accessibilityLabel="Calculator height centimeters input"
                  />
                </View>
              ) : (
                <View className="flex-row mb-3">
                  <View className="flex-1 mr-1">
                    <Text className="text-xs text-gray-400 mb-1">Height (ft)</Text>
                    <TextInput
                      className="rounded-xl px-3 py-3"
                      style={inputStyle}
                      placeholder="e.g. 5"
                      placeholderTextColor="#9ca3af"
                      value={calculatorHeightFt}
                      onChangeText={setCalculatorHeightFt}
                      keyboardType="numeric"
                      accessibilityLabel="Calculator height feet input"
                    />
                  </View>
                  <View className="flex-1 ml-1">
                    <Text className="text-xs text-gray-400 mb-1">Height (in)</Text>
                    <TextInput
                      className="rounded-xl px-3 py-3"
                      style={inputStyle}
                      placeholder="e.g. 10"
                      placeholderTextColor="#9ca3af"
                      value={calculatorHeightIn}
                      onChangeText={setCalculatorHeightIn}
                      keyboardType="numeric"
                      accessibilityLabel="Calculator height inches input"
                    />
                  </View>
                </View>
              )}
              <View className="flex-row mb-3">
                <View className="flex-1 mr-1">
                  <Text className="text-xs text-gray-400 mb-1">Age</Text>
                  <TextInput
                    className="rounded-xl px-3 py-3"
                    style={inputStyle}
                    placeholder="e.g. 35"
                    placeholderTextColor="#9ca3af"
                    value={calculatorAge}
                    onChangeText={setCalculatorAge}
                    keyboardType="numeric"
                    accessibilityLabel="Calculator age input"
                  />
                </View>
                <View className="flex-1 ml-1">
                  <Text className="text-xs text-gray-400 mb-1">
                    Rate ({usesMetricBodyUnits ? 'kg' : 'lb'}/wk)
                  </Text>
                  <TextInput
                    className="rounded-xl px-3 py-3"
                    style={inputStyle}
                    placeholder="e.g. 0.5"
                    placeholderTextColor="#9ca3af"
                    value={calculatorRate}
                    onChangeText={setCalculatorRate}
                    keyboardType="numeric"
                    accessibilityLabel="Calculator weekly rate input"
                  />
                </View>
              </View>
              <Text className="text-xs text-gray-400 mb-1">Sex</Text>
              <View className="flex-row mb-3">
                {SEX_OPTIONS.map((option) => (
                  <Pressable
                    key={option.value}
                    onPress={() => setCalculatorSex(option.value)}
                    className={`flex-1 rounded-xl px-3 py-2 border ${option.value === 'male' ? 'mr-1' : 'ml-1'}`}
                    style={{
                      backgroundColor:
                        calculatorSex === option.value ? '#10b981' : inputStyle.backgroundColor,
                      borderColor:
                        calculatorSex === option.value ? '#10b981' : cardStyle.borderColor,
                    }}
                    accessibilityRole="button"
                    accessibilityLabel={`Calculator sex ${option.label}`}
                  >
                    <Text
                      className="text-center font-semibold"
                      style={{
                        color: calculatorSex === option.value ? '#ffffff' : inputStyle.color,
                      }}
                    >
                      {option.label}
                    </Text>
                  </Pressable>
                ))}
              </View>
              <Text className="text-xs text-gray-400 mb-1">Activity level</Text>
              <View className="flex-row flex-wrap mb-3">
                {ACTIVITY_OPTIONS.map((option) => (
                  <Pressable
                    key={option.value}
                    onPress={() => setCalculatorActivity(option.value)}
                    className="rounded-xl px-3 py-2 border mr-2 mb-2"
                    style={{
                      backgroundColor:
                        calculatorActivity === option.value
                          ? '#10b981'
                          : inputStyle.backgroundColor,
                      borderColor:
                        calculatorActivity === option.value ? '#10b981' : cardStyle.borderColor,
                    }}
                    accessibilityRole="button"
                    accessibilityLabel={`Calculator activity ${option.label}`}
                  >
                    <Text
                      className="font-semibold"
                      style={{
                        color: calculatorActivity === option.value ? '#ffffff' : inputStyle.color,
                      }}
                    >
                      {option.label}
                    </Text>
                  </Pressable>
                ))}
              </View>
              <Pressable
                onPress={handleCalculateTarget}
                className="bg-emerald-500 rounded-xl px-4 py-3"
                accessibilityRole="button"
                accessibilityLabel="Calculate target calories"
              >
                <Text className="text-white font-semibold text-center">Calculate</Text>
              </Pressable>
              {calculatorResult && (
                <View className="mt-3 rounded-xl px-3 py-3" style={inputStyle}>
                  <Text className="text-sm font-semibold mb-1" style={cardTitleStyle}>
                    Recommended target:{' '}
                    {formatEnergy(calculatorResult.targetCalories, preferences.units)}
                    /day
                  </Text>
                  <Text className="text-xs text-gray-400">
                    BMR {formatEnergy(calculatorResult.bmr, preferences.units)}/day · Maintenance{' '}
                    {formatEnergy(calculatorResult.tdee, preferences.units)}/day · Adjustment{' '}
                    {formatSignedDailyEnergy(calculatorResult.dailyAdjustment, preferences.units)}
                  </Text>
                  <Pressable
                    onPress={handleApplyCalculatedTarget}
                    className="bg-emerald-500 rounded-xl px-4 py-3 mt-3"
                    accessibilityRole="button"
                    accessibilityLabel="Apply calculated target"
                  >
                    <Text className="text-white font-semibold text-center">Apply to target</Text>
                  </Pressable>
                </View>
              )}
            </View>
          )}
        </View>

        <Text className="text-xs font-semibold uppercase mt-2 mb-2" style={sectionTitleStyle}>
          Display and food data
        </Text>
        <View className="rounded-2xl px-4 py-4 mb-4 border" style={cardStyle}>
          <Text
            className="text-base font-semibold mb-1"
            style={{ color: isDark ? '#f9fafb' : '#1f2937' }}
          >
            Units and appearance
          </Text>
          <Text className="text-xs mb-3" style={{ color: '#9ca3af' }}>
            Most-used display choices, stored locally on this device.
          </Text>

          <Text
            className="text-sm font-medium mb-2"
            style={{ color: isDark ? '#d1d5db' : '#4b5563' }}
          >
            Measurement system
          </Text>
          <View className="flex-row mb-4">
            {MEASUREMENT_SYSTEM_OPTIONS.map((option) => {
              const selected = preferences.measurementSystem === option.value;
              return (
                <Pressable
                  key={option.value}
                  onPress={() => setMeasurementSystemPreference(option.value)}
                  className={`flex-1 py-3 items-center border ${
                    option.value === 'metric' ? 'rounded-l-xl' : 'rounded-r-xl'
                  }`}
                  style={{
                    backgroundColor: selected ? '#10b981' : isDark ? '#111827' : '#f9fafb',
                    borderColor: selected ? '#10b981' : isDark ? '#374151' : '#e5e7eb',
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={`Use ${option.label} measurement system`}
                >
                  <Text
                    className="font-semibold"
                    style={{ color: selected ? '#ffffff' : isDark ? '#d1d5db' : '#374151' }}
                  >
                    {option.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <Text
            className="text-sm font-medium mb-2"
            style={{ color: isDark ? '#d1d5db' : '#4b5563' }}
          >
            Energy unit
          </Text>
          <View className="flex-row mb-4">
            {UNIT_OPTIONS.map((option) => {
              const selected = preferences.units === option.value;
              return (
                <Pressable
                  key={option.value}
                  onPress={() => setUnitsPreference(option.value)}
                  className={`flex-1 py-3 items-center border ${
                    option.value === 'imperial' ? 'rounded-l-xl' : 'rounded-r-xl'
                  }`}
                  style={{
                    backgroundColor: selected ? '#10b981' : isDark ? '#111827' : '#f9fafb',
                    borderColor: selected ? '#10b981' : isDark ? '#374151' : '#e5e7eb',
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={`Use ${option.label} units`}
                >
                  <Text
                    className="font-semibold"
                    style={{ color: selected ? '#ffffff' : isDark ? '#d1d5db' : '#374151' }}
                  >
                    {option.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <Text
            className="text-sm font-medium mb-2"
            style={{ color: isDark ? '#d1d5db' : '#4b5563' }}
          >
            Theme
          </Text>
          <View className="flex-row">
            {THEME_OPTIONS.map((option, index) => {
              const selected = preferences.theme === option.value;
              const rounded =
                index === 0
                  ? 'rounded-l-xl'
                  : index === THEME_OPTIONS.length - 1
                    ? 'rounded-r-xl'
                    : '';
              return (
                <Pressable
                  key={option.value}
                  onPress={() => setThemePreference(option.value)}
                  className={`flex-1 py-3 items-center border ${rounded}`}
                  style={{
                    backgroundColor: selected ? '#10b981' : isDark ? '#111827' : '#f9fafb',
                    borderColor: selected ? '#10b981' : isDark ? '#374151' : '#e5e7eb',
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={`Use ${option.label} theme`}
                >
                  <Text
                    className="font-semibold"
                    style={{ color: selected ? '#ffffff' : isDark ? '#d1d5db' : '#374151' }}
                  >
                    {option.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <Text
            className="text-sm font-medium mb-2 mt-4"
            style={{ color: isDark ? '#d1d5db' : '#4b5563' }}
          >
            Food country
          </Text>
          <Pressable
            onPress={() => setCountryPickerOpen(true)}
            className="rounded-xl border px-4 py-3 flex-row items-center justify-between"
            style={{
              backgroundColor: isDark ? '#111827' : '#f9fafb',
              borderColor: cardStyle.borderColor,
            }}
            accessibilityRole="button"
            accessibilityLabel="Food country dropdown"
          >
            <Text className="font-semibold" style={{ color: isDark ? '#f9fafb' : '#111827' }}>
              {selectedFoodCountryLabel}
            </Text>
            <Ionicons name="chevron-down" size={20} color={isDark ? '#d1d5db' : '#4b5563'} />
          </Pressable>
        </View>

        {Platform.OS !== 'web' ? (
          <View className="rounded-2xl px-4 py-4 border mb-4" style={cardStyle}>
            <Text className="text-base font-semibold mb-1" style={cardTitleStyle}>
              OneDrive sync
            </Text>
            <Text className="text-xs text-gray-400 mb-3">
              {formatSyncStatus(oneDriveStatus, oneDriveSignedIn)}
            </Text>
            {oneDriveStatus.state === 'error' ? (
              <SyncMessageBanner
                title="OneDrive sync needs a retry"
                message={`${oneDriveStatus.lastError ?? 'Unable to sync.'} Check your connection, then try again.`}
                actionLabel="Retry OneDrive sync"
                onAction={() => handleOneDriveSync()}
                isDark={isDark}
                testID="onedrive-sync-error-banner"
              />
            ) : null}
            {!oneDriveSignedIn ? (
              <Pressable
                onPress={handleOneDriveSignIn}
                disabled={!oneDriveRequest}
                className="bg-blue-600 rounded-xl py-3 px-5 items-center"
                accessibilityRole="button"
                accessibilityLabel="Sign in with Microsoft"
              >
                <Text className="text-white font-semibold text-base">Sign in with Microsoft</Text>
              </Pressable>
            ) : (
              <View>
                <Pressable
                  onPress={() => handleOneDriveSync()}
                  disabled={oneDriveSyncing}
                  className="bg-blue-600 rounded-xl py-3 px-5 items-center mb-3"
                  accessibilityRole="button"
                  accessibilityLabel="Sync with OneDrive"
                >
                  <View className="flex-row items-center justify-center">
                    {oneDriveSyncing ? (
                      <ActivityIndicator size="small" color="#ffffff" style={{ marginRight: 8 }} />
                    ) : null}
                    <Text className="text-white font-semibold text-base">
                      {oneDriveSyncing ? 'Syncing...' : 'Sync now'}
                    </Text>
                  </View>
                </Pressable>
                <Pressable
                  onPress={handleOneDriveSignOut}
                  className="bg-gray-700 rounded-xl py-3 px-5 items-center"
                  accessibilityRole="button"
                  accessibilityLabel="Disconnect OneDrive"
                >
                  <Text className="text-white font-semibold text-base">Disconnect OneDrive</Text>
                </Pressable>
              </View>
            )}
          </View>
        ) : (
          <View className="rounded-2xl px-4 py-4 border mb-4" style={cardStyle}>
            <Text className="text-base font-semibold mb-1" style={cardTitleStyle}>
              OneDrive sync
            </Text>
            <Text className="text-xs text-gray-400">
              Available on Android and iOS. Web still works without sync.
            </Text>
          </View>
        )}

        <View className="rounded-2xl px-4 py-4 border mb-4" style={cardStyle}>
          <Text className="text-base font-semibold mb-1" style={cardTitleStyle}>
            Food database
          </Text>
          <Text className="text-xs text-gray-400 mb-3">
            Review food source licenses and manage downloadable branded food databases.
          </Text>
          <Pressable
            onPress={() => router.push('/settings/data-sources')}
            className="bg-gray-900 rounded-xl py-3 px-5 items-center"
            accessibilityRole="button"
            accessibilityLabel="Open data sources and databases"
          >
            <Text className="text-white font-semibold text-base">Data sources and databases</Text>
          </Pressable>
        </View>

        {Platform.OS !== 'web' && (
          <>
            <Text className="text-xs font-semibold uppercase mt-2 mb-2" style={sectionTitleStyle}>
              Logging
            </Text>
            <View className="rounded-2xl px-4 py-4 mb-4 border" style={cardStyle}>
              <View className="flex-row items-center justify-between mb-1">
                <Text className="text-base font-semibold" style={cardTitleStyle}>
                  Daily meal reminder
                </Text>
                <Switch
                  value={reminderEnabled}
                  onValueChange={handleToggleReminder}
                  trackColor={{ false: '#e5e7eb', true: '#10b981' }}
                  thumbColor="#ffffff"
                />
              </View>
              <Text className="text-xs text-gray-400 mb-3">
                Get a daily nudge to log your meals.
              </Text>

              {reminderEnabled && (
                <View className="flex-row items-center mt-1">
                  <Text className="text-sm mr-3" style={labelStyle}>
                    Time
                  </Text>
                  <TextInput
                    className="rounded-xl px-3 py-2 w-14 text-center"
                    style={inputStyle}
                    value={reminderHourInput}
                    onChangeText={setReminderHourInput}
                    keyboardType="number-pad"
                    maxLength={2}
                    returnKeyType="next"
                  />
                  <Text className="text-gray-400 mx-1 text-lg font-bold">:</Text>
                  <TextInput
                    className="rounded-xl px-3 py-2 w-14 text-center"
                    style={inputStyle}
                    value={reminderMinuteInput}
                    onChangeText={setReminderMinuteInput}
                    keyboardType="number-pad"
                    maxLength={2}
                    returnKeyType="done"
                    onSubmitEditing={handleSaveReminderTime}
                  />
                  <Pressable
                    onPress={handleSaveReminderTime}
                    className="bg-emerald-500 rounded-xl px-4 py-2 ml-3"
                  >
                    <Text className="text-white font-semibold text-sm">Set</Text>
                  </Pressable>
                </View>
              )}
            </View>
          </>
        )}

        <Text className="text-xs font-semibold uppercase mt-2 mb-2" style={sectionTitleStyle}>
          Data and privacy
        </Text>
        {Platform.OS !== 'web' ? (
          <View className="rounded-2xl px-4 py-4 border mb-4" style={cardStyle}>
            <Text className="text-base font-semibold mb-1" style={cardTitleStyle}>
              Data backup
            </Text>
            {lastExportedAt ? (
              <Text className="text-xs text-gray-400 mb-3">
                Last backup: {formatExportDate(lastExportedAt)}
              </Text>
            ) : (
              <Text className="text-xs text-gray-400 mb-3">No backup yet.</Text>
            )}
            <Pressable
              onPress={handleExport}
              className="bg-blue-600 rounded-xl py-3 px-5 items-center mb-3"
            >
              <Text className="text-white font-semibold text-base">Export data as JSON</Text>
            </Pressable>
            <Pressable
              onPress={handleImport}
              disabled={importing}
              className="bg-gray-700 rounded-xl py-3 px-5 items-center"
            >
              <Text className="text-white font-semibold text-base">
                {importing ? 'Importing…' : 'Import from JSON backup'}
              </Text>
            </Pressable>
          </View>
        ) : (
          <View className="rounded-2xl px-4 py-4 border mb-4" style={cardStyle}>
            <Text className="text-base font-semibold mb-3" style={cardTitleStyle}>
              Data
            </Text>
            <Pressable
              onPress={handleExport}
              className="bg-blue-600 rounded-xl py-3 px-5 items-center"
            >
              <Text className="text-white font-semibold text-base">Export data as JSON</Text>
            </Pressable>
          </View>
        )}

        <View className="rounded-2xl px-4 py-4 border mb-4" style={cardStyle}>
          <Text className="text-base font-semibold mb-1" style={cardTitleStyle}>
            Diary data
          </Text>
          <Text className="text-xs text-gray-400 mb-3">
            Delete logged diary entries while keeping foods, targets, and preferences.
          </Text>
          <Pressable
            onPress={confirmClearDiaryData}
            className="bg-red-600 rounded-xl py-3 px-5 items-center"
            accessibilityRole="button"
            accessibilityLabel="Clear all diary data"
          >
            <Text className="text-white font-semibold text-base">Clear all diary data</Text>
          </Pressable>
        </View>

        <Text className="text-xs font-semibold uppercase mt-2 mb-2" style={sectionTitleStyle}>
          Connected services
        </Text>
        {!isOnline ? (
          <SyncMessageBanner
            title="You're offline"
            message="Showing saved settings and cached data. Reconnect before syncing services."
            isDark={isDark}
            testID="settings-offline-banner"
          />
        ) : null}
        {Platform.OS !== 'web' ? (
          <View className="rounded-2xl px-4 py-4 border mb-4" style={cardStyle}>
            <Text className="text-base font-semibold mb-1" style={cardTitleStyle}>
              Google Drive sync
            </Text>
            <Text className="text-xs text-gray-400 mb-3">
              {formatSyncStatus(driveStatus, driveSignedIn)}
            </Text>
            {driveStatus.state === 'error' ? (
              <SyncMessageBanner
                title="Drive sync needs a retry"
                message={`${driveStatus.lastError ?? 'Unable to sync.'} Check your connection, then try again.`}
                actionLabel="Retry Google Drive sync"
                onAction={() => handleDriveSync()}
                isDark={isDark}
                testID="drive-sync-error-banner"
              />
            ) : null}
            {!driveSignedIn ? (
              <Pressable
                onPress={handleGoogleSignIn}
                disabled={false}
                className="bg-blue-600 rounded-xl py-3 px-5 items-center"
                accessibilityRole="button"
                accessibilityLabel="Sign in with Google"
              >
                <Text className="text-white font-semibold text-base">Sign in with Google</Text>
              </Pressable>
            ) : (
              <View>
                <Pressable
                  onPress={() => handleDriveSync()}
                  disabled={driveSyncing}
                  className="bg-blue-600 rounded-xl py-3 px-5 items-center mb-3"
                  accessibilityRole="button"
                  accessibilityLabel="Sync with Google Drive"
                >
                  <View className="flex-row items-center justify-center">
                    {driveSyncing ? (
                      <ActivityIndicator size="small" color="#ffffff" style={{ marginRight: 8 }} />
                    ) : null}
                    <Text className="text-white font-semibold text-base">
                      {driveSyncing ? 'Syncing...' : 'Sync now'}
                    </Text>
                  </View>
                </Pressable>
                <Pressable
                  onPress={handleDriveSignOut}
                  className="bg-gray-700 rounded-xl py-3 px-5 items-center"
                  accessibilityRole="button"
                  accessibilityLabel="Disconnect Google Drive"
                >
                  <Text className="text-white font-semibold text-base">
                    Disconnect Google Drive
                  </Text>
                </Pressable>
              </View>
            )}
          </View>
        ) : (
          <View className="rounded-2xl px-4 py-4 border mb-4" style={cardStyle}>
            <Text className="text-base font-semibold mb-1" style={cardTitleStyle}>
              Google Drive sync
            </Text>
            <Text className="text-xs text-gray-400">
              Available on Android and iOS. Web still works without sync.
            </Text>
          </View>
        )}

        <View className="rounded-2xl px-4 py-4 border mb-4" style={cardStyle}>
          <Text className="text-base font-semibold mb-1" style={cardTitleStyle}>
            Health sync
          </Text>
          <Text className="text-xs text-gray-400 mb-3">
            Choose one source for calorie burn, then use the single sync button below.
          </Text>
          <Text className="text-xs font-semibold mb-4" style={cardTitleStyle}>
            Active provider:{' '}
            {activeHealthProvider ? healthSyncProviderLabel(activeHealthProvider) : 'None'}
          </Text>

          {(Platform.OS === 'android' || Platform.OS === 'web') && (
            <View className="border-t border-gray-200 dark:border-gray-700 pt-3 mb-3">
              <Text className="text-sm font-semibold mb-1" style={cardTitleStyle}>
                Google Fit
              </Text>
              <Text className="text-xs text-gray-400 mb-2">
                {formatFitStatus(fitSignedIn, fitLastSyncedAt, fitLastError)}
              </Text>
              {fitSignedIn && activeHealthProvider === 'google_fit' ? (
                <Pressable
                  onPress={handleFitDisconnect}
                  className="bg-gray-700 rounded-xl py-2.5 px-4 items-center"
                  accessibilityRole="button"
                  accessibilityLabel="Disconnect Google Fit"
                >
                  <Text className="text-white font-semibold">Disconnect</Text>
                </Pressable>
              ) : (
                <Pressable
                  onPress={handleFitSignIn}
                  disabled={fitSyncing || (Platform.OS === 'web' && !fitGoogleRequest)}
                  className="bg-gray-700 rounded-xl py-2.5 px-4 items-center"
                  accessibilityRole="button"
                  accessibilityLabel={
                    activeHealthProvider && activeHealthProvider !== 'google_fit'
                      ? 'Switch to Google Fit'
                      : 'Connect Google Fit'
                  }
                >
                  <Text className="text-white font-semibold">
                    {fitSyncing
                      ? 'Connecting...'
                      : activeHealthProvider && activeHealthProvider !== 'google_fit'
                        ? 'Switch provider'
                        : 'Connect'}
                  </Text>
                </Pressable>
              )}
            </View>
          )}

          <View className="border-t border-gray-200 dark:border-gray-700 pt-3 mb-3">
            <Text className="text-sm font-semibold mb-1" style={cardTitleStyle}>
              Health Connect
            </Text>
            <Text className="text-xs text-gray-400 mb-2">
              {Platform.OS === 'android'
                ? 'Import calories from Samsung Health, Fitbit, and other Health Connect apps.'
                : 'Available on supported Android devices.'}
            </Text>
            {activeHealthProvider === 'health_connect' ? (
              <Pressable
                onPress={handleHealthConnectDisconnect}
                className="bg-gray-700 rounded-xl py-2.5 px-4 items-center"
                accessibilityRole="button"
                accessibilityLabel="Disconnect Health Connect"
              >
                <Text className="text-white font-semibold">Disconnect</Text>
              </Pressable>
            ) : (
              <Pressable
                onPress={handleHealthConnectConnect}
                disabled={Platform.OS !== 'android'}
                className="bg-gray-700 rounded-xl py-2.5 px-4 items-center"
                style={Platform.OS !== 'android' ? { opacity: 0.5 } : undefined}
                accessibilityRole="button"
                accessibilityLabel={
                  activeHealthProvider ? 'Switch to Health Connect' : 'Connect Health Connect'
                }
              >
                <Text className="text-white font-semibold">
                  {activeHealthProvider ? 'Switch provider' : 'Connect'}
                </Text>
              </Pressable>
            )}
          </View>

          <View className="border-t border-gray-200 dark:border-gray-700 pt-3 mb-4">
            <Text className="text-sm font-semibold mb-1" style={cardTitleStyle}>
              Garmin
            </Text>
            <Text className="text-xs text-gray-400 mb-2">
              {formatGarminStatus(garminConnected, garminLastSyncedAt, garminLastError)}
            </Text>
            {garminConnected && activeHealthProvider === 'garmin' ? (
              <Pressable
                onPress={handleGarminDisconnect}
                className="bg-gray-700 rounded-xl py-2.5 px-4 items-center"
                accessibilityRole="button"
                accessibilityLabel="Disconnect Garmin"
              >
                <Text className="text-white font-semibold">Disconnect</Text>
              </Pressable>
            ) : (
              <Pressable
                onPress={() => handleGarminSync()}
                disabled={garminSyncing || (isGarminOAuthConfigured && !garminRequest)}
                className="bg-gray-700 rounded-xl py-2.5 px-4 items-center"
                accessibilityRole="button"
                accessibilityLabel={
                  activeHealthProvider && activeHealthProvider !== 'garmin'
                    ? 'Switch to Garmin'
                    : 'Connect Garmin'
                }
              >
                <Text className="text-white font-semibold">
                  {garminSyncing
                    ? 'Connecting...'
                    : activeHealthProvider && activeHealthProvider !== 'garmin'
                      ? 'Switch provider'
                      : 'Connect'}
                </Text>
              </Pressable>
            )}
          </View>

          {manualHealthSyncMessage ? (
            <Text
              className="text-xs text-gray-400 mb-3"
              accessibilityLiveRegion="polite"
              testID="manual-health-sync-status"
            >
              {manualHealthSyncMessage}
            </Text>
          ) : null}
          <Pressable
            onPress={handleManualHealthSync}
            disabled={manualHealthSyncing}
            className="bg-blue-600 rounded-xl py-3 px-5 items-center"
            accessibilityRole="button"
            accessibilityLabel="Sync health data now"
          >
            <View className="flex-row items-center justify-center">
              {manualHealthSyncing ? (
                <ActivityIndicator size="small" color="#ffffff" style={{ marginRight: 8 }} />
              ) : null}
              <Text className="text-white font-semibold text-base">
                {manualHealthSyncing ? 'Syncing...' : 'Sync Now'}
              </Text>
            </View>
          </Pressable>
        </View>

        <Text className="text-xs font-semibold uppercase mt-2 mb-2" style={sectionTitleStyle}>
          About
        </Text>
        <View className="rounded-2xl px-4 py-4 border mb-4" style={cardStyle}>
          <Text className="text-base font-semibold mb-1" style={cardTitleStyle}>
            Help & guides
          </Text>
          <Text className="text-xs text-gray-400 mb-3">
            Learn how tracking works and follow guides for common actions.
          </Text>
          <Pressable
            onPress={() => router.push('/settings/help')}
            className="bg-emerald-500 rounded-xl py-3 px-5 items-center mb-4"
            accessibilityRole="button"
            accessibilityLabel="Open help and guides"
          >
            <Text className="text-white font-semibold text-base">Open help & guides</Text>
          </Pressable>
          <Text className="text-base font-semibold mb-1" style={cardTitleStyle}>
            AI-assisted development
          </Text>
          <Text className="text-xs text-gray-400 mb-4">
            AI tools were used to help develop this app. All contributions remain subject to human
            review and testing.
          </Text>
          <Text className="text-base font-semibold mb-1" style={cardTitleStyle}>
            Open source
          </Text>
          <Text className="text-xs text-gray-400 mb-3">View the project source code.</Text>
          <Pressable
            onPress={() => Linking.openURL(OPEN_SOURCE_REPO_URL)}
            className="bg-gray-900 rounded-xl py-3 px-5 items-center"
            accessibilityRole="link"
            accessibilityLabel="Open source repository"
          >
            <Text className="text-white font-semibold text-base">Open source repository</Text>
          </Pressable>
        </View>
      </ScrollView>
      <Modal
        visible={countryPickerOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setCountryPickerOpen(false)}
      >
        <Pressable
          className="flex-1 justify-end bg-black/40"
          onPress={() => setCountryPickerOpen(false)}
          accessibilityRole="button"
          accessibilityLabel="Dismiss food country picker"
        >
          <Pressable
            className="rounded-t-2xl px-4 pt-4 pb-6 border"
            style={cardStyle}
            onPress={(event) => event.stopPropagation()}
            testID="food-country-picker"
          >
            <View className="flex-row items-center justify-between mb-3">
              <Text className="text-base font-semibold" style={cardTitleStyle}>
                Food country
              </Text>
              <Pressable
                onPress={() => setCountryPickerOpen(false)}
                className="p-2"
                accessibilityRole="button"
                accessibilityLabel="Close food country picker"
              >
                <Ionicons name="close" size={22} color={isDark ? '#d1d5db' : '#4b5563'} />
              </Pressable>
            </View>
            <ScrollView
              className="rounded-xl border"
              style={{ borderColor: cardStyle.borderColor, maxHeight: 360 }}
            >
              {FOOD_COUNTRY_OPTIONS.map((option, index) => {
                const selected = preferences.countryCode === option.value;
                const isLast = index === FOOD_COUNTRY_OPTIONS.length - 1;
                return (
                  <Pressable
                    key={option.value ?? 'none'}
                    onPress={() => {
                      setCountryCodePreference(option.value);
                      setCountryPickerOpen(false);
                    }}
                    className="px-4 py-3 border-b"
                    style={{
                      backgroundColor: selected ? '#10b981' : isDark ? '#111827' : '#f9fafb',
                      borderBottomWidth: isLast ? 0 : 1,
                      borderColor: cardStyle.borderColor,
                    }}
                    accessibilityRole="button"
                    accessibilityLabel={`Use ${option.label} food country`}
                  >
                    <Text
                      className="font-semibold"
                      style={{ color: selected ? '#ffffff' : isDark ? '#d1d5db' : '#374151' }}
                    >
                      {option.label}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>
    </SafeAreaView>
  );
}
