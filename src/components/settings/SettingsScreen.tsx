import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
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
import * as AuthSession from 'expo-auth-session';
import * as DocumentPicker from 'expo-document-picker';
import * as Google from 'expo-auth-session/providers/google';
import { router } from 'expo-router';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import * as WebBrowser from 'expo-web-browser';
import {
  clearActiveHealthProvider,
  getActiveHealthProvider,
  setActiveHealthProvider,
  type HealthSyncProvider,
} from '@/services/health/ActiveHealthProviderStore';
import { healthService } from '@/services/health';
import { AppleHealthEntitlementError } from '@/services/health/AppleHealthService';
import type { HealthDataOrigin } from '@/services/health/HealthService';
import { HealthAutoSyncService } from '@/services/health/HealthAutoSyncService';
import {
  getExistingGoogleNativeAccessToken,
  reauthorizeWithGoogleNative,
  signInWithGoogleNative,
  signOutGoogleNative,
} from '@/services/auth/GoogleNativeAuthService';
import { BackupSerializer } from '@/services/backup/BackupSerializer';
import { FileTransport } from '@/services/backup/FileTransport';
import type { ImportMode, MissingFoodSource } from '@/services/import/ImportService';
import { getDatabase } from '@/db/database';
import { useResolvedTheme } from '@/hooks/useResolvedTheme';
import { useDiaryStore } from '@/stores/diaryStore';
import {
  convertEnergyInputValue,
  energyUnitLabel,
  formatEnergy,
  formatEnergyInputValue,
  preferredEnergyInputToKcal,
  usePreferencesStore,
} from '@/stores/preferencesStore';
import { refreshStoresAfterRestore } from '@/stores/refreshAfterRestore';
import { useTargetsStore } from '@/stores/targetsStore';
import { CalorieTargetCalculator } from '@/components/CalorieTargetCalculator';
import { HealthDisclaimer } from '@/components/HealthDisclaimer';
import { SyncMessageBanner } from '@/components/SyncMessageBanner';
import type { MacroTargetMode, Target } from '@/types';
import type { TargetCalculatorResult } from '@/utils/calorieTargets';
import { formatManualHealthSyncResult } from '@/utils/healthSyncStatus';
import { localDateString } from '@/utils/date';
import { MEAL_LABELS } from '@/components/diary/diaryScreenConstants';
import {
  findMealTypeTimeBucketOverlaps,
  isValidMealTypeTimeBucket,
  type MealTypeTimeBucket,
} from '@/utils/mealTypeTimeBuckets';
import { getFoodCountryPreferenceLabel } from '@/utils/foodCountryPreferences';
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
import { AboutSection } from './AboutSection';
import { DiaryDataSection, FileBackupSection, SyncBackupSection } from './DataPrivacySection';
import { FoodCountryPickerModal } from './FoodCountryPickerModal';
import { HealthPermissionDisclosureModal } from './HealthPermissionDisclosureModal';
import { GoogleDriveRemovalButton } from './GoogleDriveRemovalButton';
import { SettingsToggleRow } from './SettingsToggleRow';
import { confirmGoogleDriveDisconnect } from './googleDriveDisconnect';
import { confirmGoogleDriveRemoval } from './googleDriveRemoval';
import { disconnectHealthConnect } from './healthConnectDisconnect';
import {
  getGoogleOAuthConfig,
  getMicrosoftOAuthConfig,
  hasGoogleOAuthConfig,
} from './settingsAuth';
import {
  GOOGLE_AUTH_NATIVE_REDIRECT_URI,
  GOOGLE_AUTH_REDIRECT_OPTIONS,
  GOOGLE_AUTH_REDIRECT_SCHEME,
  GOOGLE_DRIVE_SCOPES,
  MEASUREMENT_SYSTEM_OPTIONS,
  MICROSOFT_AUTH_DISCOVERY,
  ONEDRIVE_AUTH_REDIRECT_PATH,
  ONEDRIVE_SCOPES,
  ONEDRIVE_SYNC_ENABLED,
  THEME_OPTIONS,
  UNIT_OPTIONS,
} from './settingsOptions';
import {
  formatSyncStatus,
  generateId,
  macroTargetInputsForTarget,
  padTwo,
  parseOptionalMacroTarget,
  parseRequiredMacroPercent,
} from './settingsUtils';
import type { HealthPermissionDisclosureProvider } from '@/services/health/HealthPermissionConsentStore';
import { continueHealthPermissionDisclosure } from './healthPermissionDisclosureFlow';

const PORTABLE_BACKUP_COVERAGE_COPY =
  'Syncs diary and exercise entries, custom and quick-add foods, food-source references, saved meals, targets, profile, dietary preferences, and app preferences. Bundled and branded food database content, credentials, permissions, connection status, and device diagnostics stay on this device.';

async function getDriveAccessToken(
  service: GoogleDriveSyncService,
  config: ReturnType<typeof getGoogleOAuthConfig>
): Promise<string | null> {
  return service.getAccessToken(
    Platform.OS === 'web'
      ? undefined
      : async () =>
          (await getExistingGoogleNativeAccessToken(config, GOOGLE_DRIVE_SCOPES))?.accessToken ??
          null
  );
}

function showMissingFoodSourcesPrompt(sources: MissingFoodSource[]): void {
  if (sources.length === 0) return;
  const hasBundled = sources.some((source) => source.sourceType === 'bundled_seed');
  const hasBranded = sources.some((source) => source.sourceType === 'branded_database');
  const sourceNames = sources.map((source) => source.databaseName).join(', ');
  const actions: Array<{
    text: string;
    style?: 'default' | 'cancel' | 'destructive';
    onPress?: () => void;
  }> = [{ text: 'Cancel', style: 'cancel' }];
  if (hasBundled) {
    actions.push({
      text: 'Restore offline foods',
      style: 'default' as const,
      onPress: () => router.push('/settings/data-sources'),
    });
  }
  if (hasBranded) {
    actions.push({
      text: 'Install branded DB',
      style: 'default' as const,
      onPress: () => router.push('/settings/data-sources'),
    });
  }
  Alert.alert(
    'Food database required',
    `This backup references ${sourceNames}. Restore the named source, then retry sync. Your local data has not changed.`,
    actions
  );
}

WebBrowser.maybeCompleteAuthSession();

function getInitialOnlineState(): boolean {
  if (Platform.OS !== 'web') return true;
  return typeof navigator === 'undefined' ? true : navigator.onLine;
}

function formatDriveDiffField(field: string): string {
  return field
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/_/g, ' ')
    .replace(/^./, (character) => character.toUpperCase());
}

function parseStoredReminderTime(value: string): ReminderTime {
  const [hour, minute] = value.split(':').map(Number);
  return { hour, minute };
}

function confirmHealthSourceSwitch(
  providerLabel: string,
  currentLabel: string,
  nextLabel: string
): Promise<boolean> {
  const message = `Switch from ${currentLabel} to ${nextLabel}? Future syncs will use only the new ${providerLabel} source. Existing imported entries stay in your diary.`;

  if (Platform.OS === 'web' && typeof globalThis.confirm === 'function') {
    return Promise.resolve(globalThis.confirm(message));
  }

  return new Promise((resolve) => {
    Alert.alert(`Change ${providerLabel} source?`, message, [
      { text: 'Cancel', style: 'cancel', onPress: () => resolve(false) },
      { text: `Use ${nextLabel}`, style: 'destructive', onPress: () => resolve(true) },
    ]);
  });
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

function executeImport(
  service: BackupSerializer,
  rawData: ReturnType<typeof service.deserialize>,
  mode: ImportMode,
  onStart: () => void,
  onDone: () => void
): void {
  onStart();
  try {
    const result = service.restore(rawData, mode);
    refreshStoresAfterRestore();
    Alert.alert(
      'Import complete',
      `Imported: ${result.foodsImported} food${result.foodsImported !== 1 ? 's' : ''}, ${result.diaryEntriesImported} diary entr${result.diaryEntriesImported !== 1 ? 'ies' : 'y'}, ${result.burnEntriesImported} burn entr${result.burnEntriesImported !== 1 ? 'ies' : 'y'}, ${result.mealCombosImported} meal combo${result.mealCombosImported !== 1 ? 's' : ''}.`
    );
  } catch (err) {
    if ((err as { name?: string })?.name === 'MissingFoodSourcesError') {
      showMissingFoodSourcesPrompt(
        (err as { missingSources?: MissingFoodSource[] }).missingSources ?? []
      );
      return;
    }
    Alert.alert(
      'Import failed',
      err instanceof Error ? err.message : 'An error occurred during import.'
    );
  } finally {
    onDone();
  }
}

export type SettingsSection = 'display' | 'goals' | 'diary' | 'sync' | 'integrations' | 'about';

const SETTINGS_SECTION_TITLES: Record<SettingsSection, string> = {
  display: 'Display & food',
  goals: 'Goals & targets',
  diary: 'Diary',
  sync: 'Sync & backup',
  integrations: 'Integrations',
  about: 'About, privacy & data',
};

export function SettingsScreen({ section }: { section: SettingsSection }) {
  const { isDark, systemTheme } = useResolvedTheme();
  const googleOAuthConfig = useMemo(() => getGoogleOAuthConfig(), []);
  const isGoogleOAuthConfigured = hasGoogleOAuthConfig(googleOAuthConfig);
  const microsoftOAuthConfig = getMicrosoftOAuthConfig();
  const isMicrosoftOAuthConfigured = Boolean(microsoftOAuthConfig.clientId);
  const nativeHealthProvider: HealthSyncProvider =
    Platform.OS === 'ios' ? 'apple_health' : 'health_connect';
  const nativeHealthLabel = Platform.OS === 'ios' ? 'Apple Health' : 'Health Connect';
  const nativeHealthPlatform = Platform.OS === 'ios' ? 'iOS' : 'Android';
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
  const {
    currentTarget,
    loadCurrentTarget,
    saveTarget,
    targetInputDraft,
    setTargetInputDraft,
    clearTargetInputDraft,
  } = useTargetsStore();
  const clearAllDiaryEntries = useDiaryStore((state) => state.clearAllEntries);
  const {
    preferences,
    loadPreferences,
    setUnitsPreference,
    setMeasurementSystemPreference,
    setThemePreference,
    setCountryCodePreference,
    setDiarySectionVisible,
    setShowEatAgainSuggestions,
    setIncreaseTargetForPositiveExercise,
    setReduceTargetForNegativeExercise,
    setMealReminderPreference,
    setPreferredHealthSource,
    setMealTypeTimeBuckets,
  } = usePreferencesStore();
  const [macroTargetModeOverride, setMacroTargetModeOverride] = useState<MacroTargetMode | null>(
    null
  );
  const [proteinTargetOverride, setProteinTargetOverride] = useState<string | null>(null);
  const [carbsTargetOverride, setCarbsTargetOverride] = useState<string | null>(null);
  const [fatTargetOverride, setFatTargetOverride] = useState<string | null>(null);
  const [calculatorOpen, setCalculatorOpen] = useState(false);
  const [targetSaveMessage, setTargetSaveMessage] = useState<string | null>(null);
  const inputValue = targetInputDraft
    ? convertEnergyInputValue(targetInputDraft.value, targetInputDraft.units, preferences.units)
    : currentTarget
      ? formatEnergyInputValue(currentTarget.calories, preferences.units)
      : '';
  const macroTargetMode = macroTargetModeOverride ?? currentTarget?.macroTargetMode ?? 'grams';
  const currentMacroTargetInputs = macroTargetInputsForTarget(currentTarget, macroTargetMode);
  const proteinInputValue = proteinTargetOverride ?? currentMacroTargetInputs.protein;
  const carbsInputValue = carbsTargetOverride ?? currentMacroTargetInputs.carbs;
  const fatInputValue = fatTargetOverride ?? currentMacroTargetInputs.fat;
  const [countryPickerOpen, setCountryPickerOpen] = useState(false);
  const selectedFoodCountryLabel = getFoodCountryPreferenceLabel(preferences.countryCode);
  const [mealBucketDrafts, setMealBucketDrafts] = useState<MealTypeTimeBucket[] | null>(null);
  const displayedMealBuckets = mealBucketDrafts ?? preferences.mealTypeTimeBuckets;
  const mealBucketOverlaps = findMealTypeTimeBucketOverlaps(displayedMealBuckets);
  const mealBucketRangesValid = displayedMealBuckets.every(isValidMealTypeTimeBucket);
  const mealBucketSaveDisabled = !mealBucketRangesValid || mealBucketOverlaps.length > 0;
  const [mealBucketSaveMessage, setMealBucketSaveMessage] = useState<string | null>(null);

  const storedReminderTime = parseStoredReminderTime(preferences.mealReminderTime);
  const [reminderEnabled, setReminderEnabled] = useState(false);
  const [reminderTime, setReminderTime] = useState<ReminderTime>(storedReminderTime);
  const [reminderHourInput, setReminderHourInput] = useState(padTwo(storedReminderTime.hour));
  const [reminderMinuteInput, setReminderMinuteInput] = useState(padTwo(storedReminderTime.minute));
  const restoredReminderNeedsActivation = preferences.mealReminderEnabled && !reminderEnabled;

  const [lastExportedAt, setLastExportedAt] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);
  const [driveStatus, setDriveStatus] = useState<GoogleDriveSyncStatus>({
    state: 'signed_out',
    lastSyncedAt: null,
    lastError: null,
  });
  const [driveSignedIn, setDriveSignedIn] = useState(false);
  const [driveSyncing, setDriveSyncing] = useState(false);
  const [driveRemoving, setDriveRemoving] = useState(false);
  const [driveDiffVisible, setDriveDiffVisible] = useState(false);
  const [oneDriveStatus, setOneDriveStatus] = useState<OneDriveSyncStatus>({
    state: 'signed_out',
    lastSyncedAt: null,
    lastError: null,
  });
  const [oneDriveSignedIn, setOneDriveSignedIn] = useState(false);
  const [oneDriveSyncing, setOneDriveSyncing] = useState(false);
  const [healthDataOrigins, setHealthDataOrigins] = useState<HealthDataOrigin[]>([]);
  const [manualHealthSyncing, setManualHealthSyncing] = useState(false);
  const [manualHealthSyncMessage, setManualHealthSyncMessage] = useState<string | null>(null);
  const [manualHealthSyncError, setManualHealthSyncError] = useState(false);
  const [isOnline, setIsOnline] = useState(getInitialOnlineState);
  const [activeHealthProvider, setActiveHealthProviderState] = useState<HealthSyncProvider | null>(
    null
  );
  const nativeHealthConnected = activeHealthProvider === nativeHealthProvider;
  const [healthDisclosureProvider, setHealthDisclosureProvider] =
    useState<HealthPermissionDisclosureProvider | null>(null);
  const healthDisclosureResolverRef = useRef<((accepted: boolean) => void) | null>(null);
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
          setMealReminderPreference(true, `${padTwo(time.hour)}:${padTwo(time.minute)}`);
        }
      });
      readLastExportDate().then(setLastExportedAt);
      if (Platform.OS === 'android') {
        const service = new GoogleDriveSyncService(getDatabase());
        Promise.all([service.getStatus(), service.getStoredToken()]).then(([status, token]) => {
          setDriveStatus(status);
          setDriveSignedIn(Boolean(token));
          if (token) {
            getDriveAccessToken(service, googleOAuthConfig)
              .then((accessToken) =>
                accessToken ? service.refreshRemoteBackupPresence(accessToken) : status
              )
              .then(setDriveStatus)
              .catch(() => {
                // Keep the last known presence state when Drive cannot be reached.
              });
          }
        });
      }
      if (ONEDRIVE_SYNC_ENABLED) {
        const oneDriveService = new OneDriveSyncService(getDatabase());
        oneDriveService.getStatus().then(setOneDriveStatus);
        oneDriveService.getStoredToken().then((token) => setOneDriveSignedIn(Boolean(token)));
      }
    }
    getActiveHealthProvider().then((provider) => {
      setActiveHealthProviderState(provider);
      if (provider && Platform.OS !== 'web' && healthService) {
        healthService
          .getDataOrigins()
          .then(setHealthDataOrigins)
          .catch(() => undefined);
      }
    });
  }, [googleOAuthConfig, loadCurrentTarget, loadPreferences, setMealReminderPreference]);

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
    const enteredEnergy = Number(inputValue.trim());
    const calories = Math.round(preferredEnergyInputToKcal(enteredEnergy, preferences.units));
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
    clearTargetInputDraft();
    setMacroTargetModeOverride(null);
    setProteinTargetOverride(null);
    setCarbsTargetOverride(null);
    setFatTargetOverride(null);
    setTargetSaveMessage(`Goal saved: ${formatEnergy(calories, preferences.units)}/day.`);
  }

  function handleApplyCalculatedTarget(calculatorResult: TargetCalculatorResult) {
    const macroTargets = getMacroTargetValues();
    if (!macroTargets) return;

    saveTarget({
      id: generateId(),
      calories: calculatorResult.targetCalories,
      maintenanceCalories: calculatorResult.tdee,
      ...macroTargets,
      effectiveFrom: localDateString(),
    });
    clearTargetInputDraft();
    setMacroTargetModeOverride(null);
    setProteinTargetOverride(null);
    setCarbsTargetOverride(null);
    setFatTargetOverride(null);
    setCalculatorOpen(false);
    setTargetSaveMessage(
      `Calculated goal saved: ${formatEnergy(calculatorResult.targetCalories, preferences.units)}/day.`
    );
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
    let nextTime = reminderTime;
    if (enabled) {
      const granted = await requestNotificationPermissions();
      if (!granted) {
        Alert.alert(
          'Permission required',
          'Enable notifications in system settings to use meal reminders.'
        );
        return;
      }
      const activationTime = restoredReminderNeedsActivation ? storedReminderTime : reminderTime;
      await scheduleDailyReminder(activationTime);
      nextTime = activationTime;
      setReminderTime(activationTime);
      setReminderHourInput(padTwo(activationTime.hour));
      setReminderMinuteInput(padTwo(activationTime.minute));
    } else {
      await cancelDailyReminder();
    }
    setReminderEnabled(enabled);
    setMealReminderPreference(enabled, `${padTwo(nextTime.hour)}:${padTwo(nextTime.minute)}`);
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
    setMealReminderPreference(
      preferences.mealReminderEnabled || reminderEnabled,
      `${padTwo(hour)}:${padTwo(minute)}`
    );
    if (reminderEnabled) {
      await scheduleDailyReminder(time);
    }
  }

  function updateMealBucketDraft(index: number, update: Partial<MealTypeTimeBucket>) {
    const next = displayedMealBuckets.map((bucket, bucketIndex) =>
      bucketIndex === index ? { ...bucket, ...update } : bucket
    );
    setMealBucketDrafts(next);
    setMealBucketSaveMessage(null);
  }

  function saveMealBuckets() {
    if (mealBucketSaveDisabled) return;
    setMealTypeTimeBuckets(displayedMealBuckets);
    setMealBucketDrafts(null);
    setMealBucketSaveMessage('Meal times saved.');
  }

  const handleExport = useCallback(async () => {
    if (Platform.OS === 'web') {
      Alert.alert('Not supported', 'Data export is not available on web.');
      return;
    }
    const exportFile = new File(Paths.cache, `calorie-tracker-backup-${Date.now()}.json`);
    try {
      const exportedAt = new Date().toISOString();
      const serializer = new BackupSerializer(getDatabase());
      await new FileTransport(exportFile).push(
        serializer.serialize(serializer.createData(exportedAt)),
        { existingReference: null, exportedAt }
      );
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
      writeLastExportDate(exportedAt);
      setLastExportedAt(exportedAt);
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
      const transport = new FileTransport(pickedFile);
      const content = await transport.pull(uri);
      const service = new BackupSerializer(getDatabase());
      let rawData: ReturnType<typeof service.deserialize>;
      try {
        rawData = service.deserialize(content);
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

  const connectGoogleDrive = useCallback(
    async (forceReauthorization: boolean) => {
      if (!isGoogleOAuthConfigured) {
        Alert.alert(
          'Google Drive is not configured',
          'Add Google OAuth client IDs to app config before enabling Drive sync.'
        );
        return;
      }

      const service = new GoogleDriveSyncService(getDatabase());
      const cachedAccessToken = forceReauthorization
        ? (await service.getStoredToken())?.accessToken
        : undefined;

      if (forceReauthorization) {
        // Preserve the last successful fingerprint while consent is retried. Clearing the full
        // sync status here makes the next sync look like two unrelated copies and creates a
        // false conflict after an otherwise successful reconnect.
        setDriveStatus((current) => ({ ...current, lastError: null }));
      }

      if (Platform.OS !== 'web') {
        try {
          const token = forceReauthorization
            ? await reauthorizeWithGoogleNative(
                googleOAuthConfig,
                GOOGLE_DRIVE_SCOPES,
                cachedAccessToken
              )
            : await signInWithGoogleNative(googleOAuthConfig, GOOGLE_DRIVE_SCOPES);
          if (!token) return;

          await service.saveToken({ accessToken: token.accessToken, expiresAt: null });
          setDriveSignedIn(true);
          setDriveSyncing(true);
          const status = await service.syncNow(token.accessToken);
          setDriveStatus(status);
          setDriveSignedIn(status.state !== 'signed_out');
          showMissingFoodSourcesPrompt(status.missingFoodSources ?? []);
        } catch (error) {
          Alert.alert(
            forceReauthorization ? 'Google Drive reconnect failed' : 'Google sign-in failed',
            error instanceof Error ? error.message : 'Unable to sign in with Google.'
          );
        } finally {
          setDriveSyncing(false);
        }
        return;
      }
      await promptDriveGoogleSignIn();
    },
    [googleOAuthConfig, isGoogleOAuthConfigured, promptDriveGoogleSignIn]
  );

  const handleGoogleSignIn = useCallback(async () => {
    await connectGoogleDrive(false);
  }, [connectGoogleDrive]);

  const handleGoogleReconnect = useCallback(async () => {
    await connectGoogleDrive(true);
  }, [connectGoogleDrive]);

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

  const activateHealthProvider = useCallback(
    async (provider: HealthSyncProvider): Promise<void> => {
      await setActiveHealthProvider(provider);
      setActiveHealthProviderState(provider);
    },
    []
  );

  const handleHealthSourceChange = useCallback(
    async (nextOrigin: string | null, nextLabel: string) => {
      if (preferences.preferredHealthSource === nextOrigin) return;
      const currentLabel = preferences.preferredHealthSource
        ? (healthDataOrigins.find((origin) => origin.id === preferences.preferredHealthSource)
            ?.label ?? 'Previously selected source')
        : `All ${nativeHealthLabel} sources`;
      if (!(await confirmHealthSourceSwitch(nativeHealthLabel, currentLabel, nextLabel))) return;
      setPreferredHealthSource(nextOrigin);
      setManualHealthSyncError(false);
      setManualHealthSyncMessage(
        `${nativeHealthLabel} source changed to ${nextLabel}. Existing imported entries were kept.`
      );
    },
    [
      healthDataOrigins,
      nativeHealthLabel,
      preferences.preferredHealthSource,
      setPreferredHealthSource,
    ]
  );

  const requestHealthPermissionConsent = useCallback(
    (provider: HealthPermissionDisclosureProvider): Promise<boolean> => {
      healthDisclosureResolverRef.current?.(false);
      return new Promise((resolve) => {
        healthDisclosureResolverRef.current = resolve;
        setHealthDisclosureProvider(provider);
      });
    },
    []
  );

  const dismissHealthPermissionDisclosure = useCallback(() => {
    healthDisclosureResolverRef.current?.(false);
    healthDisclosureResolverRef.current = null;
    setHealthDisclosureProvider(null);
  }, []);

  const acceptHealthPermissionDisclosure = useCallback(async () => {
    if (!healthDisclosureProvider) return;
    await continueHealthPermissionDisclosure(healthDisclosureProvider, () => {
      healthDisclosureResolverRef.current?.(true);
    });
    healthDisclosureResolverRef.current = null;
    setHealthDisclosureProvider(null);
  }, [healthDisclosureProvider]);

  const handleNativeHealthConnect = useCallback(async () => {
    if (Platform.OS === 'web' || !healthService || !(await healthService.isAvailable())) {
      Alert.alert(
        `${nativeHealthLabel} is unavailable`,
        `${nativeHealthLabel} calorie sync requires a supported ${nativeHealthPlatform} device.`
      );
      return;
    }

    if (!(await requestHealthPermissionConsent(nativeHealthProvider))) return;

    let granted: boolean;
    try {
      granted = await healthService.requestPermissions();
    } catch (error) {
      if (error instanceof AppleHealthEntitlementError) {
        Alert.alert('Apple Health capability missing', error.message);
        return;
      }
      throw error;
    }
    if (!granted) {
      Alert.alert(
        'Permission required',
        Platform.OS === 'ios'
          ? 'Allow active and basal energy access in Apple Health to enable sync.'
          : 'Allow active and total calorie access in Health Connect to enable sync.'
      );
      return;
    }
    await activateHealthProvider(nativeHealthProvider);
    try {
      setHealthDataOrigins(await healthService.getDataOrigins());
      setManualHealthSyncError(false);
      setManualHealthSyncMessage(`${nativeHealthLabel} is connected and ready to sync.`);
    } catch (error) {
      setHealthDataOrigins([]);
      setManualHealthSyncError(false);
      setManualHealthSyncMessage(
        `${nativeHealthLabel} is connected, but sources could not be loaded: ${error instanceof Error ? error.message : 'Please try again.'}`
      );
    }
  }, [
    activateHealthProvider,
    nativeHealthLabel,
    nativeHealthPlatform,
    nativeHealthProvider,
    requestHealthPermissionConsent,
  ]);

  const handleDriveSync = useCallback(
    async (providedAccessToken?: string) => {
      const service = new GoogleDriveSyncService(getDatabase());
      const token = providedAccessToken ?? (await getDriveAccessToken(service, googleOAuthConfig));
      if (!token) {
        await handleGoogleSignIn();
        return;
      }

      setDriveSyncing(true);
      setDriveStatus((current) => ({
        ...current,
        state: 'pending',
        lastAttemptedAt: new Date().toISOString(),
        lastError: null,
      }));
      try {
        const status = await service.syncNow(token);
        setDriveStatus(status);
        setDriveSignedIn(status.state !== 'signed_out');
        setDriveDiffVisible(false);
        showMissingFoodSourcesPrompt(status.missingFoodSources ?? []);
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
    [driveStatus.lastSyncedAt, googleOAuthConfig, handleGoogleSignIn, setDriveDiffVisible]
  );

  const handleDriveConflictResolution = useCallback(
    async (choice: 'keep_local' | 'keep_remote') => {
      const service = new GoogleDriveSyncService(getDatabase());
      const token = await getDriveAccessToken(service, googleOAuthConfig);
      if (!token) {
        await handleGoogleSignIn();
        return;
      }
      setDriveSyncing(true);
      setDriveStatus((current) => ({
        ...current,
        state: 'pending',
        lastAttemptedAt: new Date().toISOString(),
        lastError: null,
      }));
      try {
        const status = await service.resolveConflict(token, choice);
        setDriveStatus(status);
        setDriveDiffVisible(false);
        showMissingFoodSourcesPrompt(status.missingFoodSources ?? []);
      } finally {
        setDriveSyncing(false);
      }
    },
    [googleOAuthConfig, handleGoogleSignIn]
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
    setManualHealthSyncError(false);
    setManualHealthSyncMessage(null);
    try {
      const result = await new HealthAutoSyncService().syncConnectedHealthApps({ force: true });
      setManualHealthSyncError(result.results.some((providerResult) => providerResult.error));
      setManualHealthSyncMessage(formatManualHealthSyncResult(result));
    } catch (error) {
      setManualHealthSyncError(true);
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
    setDriveStatus(await service.getStatus());
    await signOutGoogleNative(googleOAuthConfig, GOOGLE_DRIVE_SCOPES);
  }, [googleOAuthConfig]);

  const confirmDriveSignOut = useCallback(() => {
    confirmGoogleDriveDisconnect(() => {
      handleDriveSignOut().catch((error) => {
        Alert.alert(
          'Google Drive disconnect failed',
          error instanceof Error ? error.message : 'Unable to disconnect Google Drive.'
        );
      });
    });
  }, [handleDriveSignOut]);

  const handleDriveRemoval = useCallback(async () => {
    const service = new GoogleDriveSyncService(getDatabase());
    const token = await getDriveAccessToken(service, googleOAuthConfig);
    if (!token) {
      Alert.alert(
        'Google Drive access expired',
        'Reconnect Google Drive before removing its data.'
      );
      return;
    }

    setDriveRemoving(true);
    try {
      const status = await service.clearRemoteData(token);
      setDriveStatus(status);
      setDriveDiffVisible(false);
      Alert.alert(
        'Synced data removed',
        'Your Google Drive backup was permanently deleted. Your local app data and Drive connection were not changed.'
      );
    } catch (error) {
      setDriveStatus(await service.getStatus());
      Alert.alert(
        'Could not remove synced data',
        error instanceof Error ? error.message : 'Google Drive did not remove the backup.'
      );
    } finally {
      setDriveRemoving(false);
    }
  }, [googleOAuthConfig, setDriveDiffVisible]);

  const confirmDriveRemoval = useCallback(() => {
    confirmGoogleDriveRemoval(() => {
      handleDriveRemoval().catch(() => undefined);
    });
  }, [handleDriveRemoval]);

  const handleOneDriveSignOut = useCallback(async () => {
    const service = new OneDriveSyncService(getDatabase());
    await service.signOut();
    setOneDriveSignedIn(false);
    setOneDriveStatus({ state: 'signed_out', lastSyncedAt: null, lastError: null });
  }, []);

  const handleNativeHealthDisconnect = useCallback(async () => {
    if (!healthService) return;

    try {
      await disconnectHealthConnect(healthService, () =>
        clearActiveHealthProvider(nativeHealthProvider)
      );
      setPreferredHealthSource(null);
      setActiveHealthProviderState(null);
      setHealthDataOrigins([]);
      setManualHealthSyncError(false);
      setManualHealthSyncMessage(null);
    } catch (error) {
      Alert.alert(
        `${nativeHealthLabel} disconnect failed`,
        error instanceof Error
          ? error.message
          : `Unable to disconnect ${nativeHealthLabel}. Please try again.`
      );
    }
  }, [nativeHealthLabel, nativeHealthProvider, setPreferredHealthSource]);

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
    if (!ONEDRIVE_SYNC_ENABLED) return;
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
        <Pressable
          onPress={() => router.back()}
          className="flex-row items-center mb-4 self-start"
          accessibilityRole="button"
          accessibilityLabel="Back to settings"
        >
          <Ionicons name="chevron-back" size={22} color="#10b981" />
          <Text className="text-emerald-600 font-semibold ml-1">Settings</Text>
        </Pressable>
        <Text className="text-2xl font-bold mb-5" style={{ color: isDark ? '#f9fafb' : '#111827' }}>
          {SETTINGS_SECTION_TITLES[section]}
        </Text>

        {section === 'display' && (
          <>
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
                  const label =
                    option.value === 'system'
                      ? `System (${systemTheme === 'dark' ? 'Dark' : 'Light'})`
                      : option.label;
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
                        {label}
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
                <Text className="text-white font-semibold text-base">
                  Data sources and databases
                </Text>
              </Pressable>
            </View>
          </>
        )}

        {section === 'goals' && (
          <>
            <Text className="text-xs font-semibold uppercase mb-2" style={sectionTitleStyle}>
              Goals
            </Text>
            <View
              className="rounded-2xl px-4 py-4 mb-4 border"
              style={cardStyle}
              testID="settings-target-card"
            >
              <Text className="text-base font-semibold mb-1" style={cardTitleStyle}>
                Daily calorie target ({energyUnitLabel(preferences.units)})
              </Text>
              <Text className="text-xs text-gray-400 mb-3">
                Used to show your progress toward your goal on the home screen.
              </Text>
              <TextInput
                className="rounded-xl px-4 py-3"
                style={inputStyle}
                placeholder={preferences.units === 'metric' ? 'e.g. 8368' : 'e.g. 2000'}
                placeholderTextColor="#9ca3af"
                value={inputValue}
                onChangeText={(value) => setTargetInputDraft({ value, units: preferences.units })}
                keyboardType="numeric"
                returnKeyType="done"
                onSubmitEditing={handleSaveTarget}
                accessibilityLabel={`Daily calorie target input (${energyUnitLabel(preferences.units)})`}
              />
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
                    returnKeyType="done"
                    onSubmitEditing={handleSaveTarget}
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
                    returnKeyType="done"
                    onSubmitEditing={handleSaveTarget}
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
              <View className="mt-4 border-t border-gray-100 dark:border-gray-700">
                <SettingsToggleRow
                  label="Increase target for positive exercise offsets"
                  description="When synced total calories are above your maintenance baseline, increase today's calorie target by the positive offset."
                  value={preferences.increaseTargetForPositiveExercise}
                  onValueChange={setIncreaseTargetForPositiveExercise}
                  isDark={isDark}
                  accessibilityLabel="Increase calorie target for positive exercise offsets"
                />
                <SettingsToggleRow
                  label="Reduce target for negative exercise offsets"
                  description="When synced total calories are below your maintenance baseline, reduce today's calorie target by the negative offset."
                  value={preferences.reduceTargetForNegativeExercise}
                  onValueChange={setReduceTargetForNegativeExercise}
                  isDark={isDark}
                  accessibilityLabel="Reduce calorie target for negative exercise offsets"
                  isLast
                />
              </View>
              {targetSaveMessage ? (
                <View
                  className="mt-3 rounded-xl border border-emerald-500 bg-emerald-50 dark:bg-emerald-950 px-3 py-3"
                  accessibilityLiveRegion="polite"
                  accessibilityLabel="Goal save confirmation"
                >
                  <Text className="text-sm font-semibold text-emerald-800 dark:text-emerald-200">
                    {targetSaveMessage}
                  </Text>
                </View>
              ) : null}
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
                  <CalorieTargetCalculator onApply={handleApplyCalculatedTarget} />
                </View>
              )}
              <Pressable
                onPress={handleSaveTarget}
                className="bg-emerald-500 rounded-xl px-5 py-3 mt-4"
                accessibilityRole="button"
                accessibilityLabel="Save goal settings"
              >
                <Text className="text-white font-semibold text-center">Save goal settings</Text>
              </Pressable>
            </View>
          </>
        )}

        {section === 'diary' && (
          <>
            <Text className="text-xs font-semibold uppercase mt-2 mb-2" style={sectionTitleStyle}>
              Diary
            </Text>
            <View
              className="rounded-2xl px-4 py-4 mb-4 border"
              style={cardStyle}
              testID="settings-diary-features-card"
            >
              <Text className="text-base font-semibold mb-1" style={cardTitleStyle}>
                Visible categories
              </Text>
              <Text className="text-xs text-gray-400 mb-1">
                Choose which categories appear in your diary.
              </Text>
              {(
                [
                  ['saved_meals', 'Saved Meals'],
                  ['quick_add_foods', 'Quick Add'],
                  ['breakfast', 'Breakfast'],
                  ['lunch', 'Lunch'],
                  ['dinner', 'Dinner'],
                  ['snack', 'Snacks'],
                  ['exercise', 'Exercise'],
                ] as const
              ).map(([section, label]) => (
                <SettingsToggleRow
                  key={section}
                  label={label}
                  value={!preferences.hiddenDiarySections.includes(section)}
                  onValueChange={(visible) => setDiarySectionVisible(section, visible)}
                  isDark={isDark}
                  accessibilityLabel={`Show ${label} in diary`}
                />
              ))}
              <SettingsToggleRow
                label="Eat Again suggestions"
                description="Show recent meals when a food category is empty."
                value={preferences.showEatAgainSuggestions}
                onValueChange={setShowEatAgainSuggestions}
                isDark={isDark}
                accessibilityLabel="Show Eat Again suggestions"
                isLast
              />
            </View>

            <View
              className="rounded-2xl px-4 py-4 mb-4 border"
              style={cardStyle}
              testID="settings-meal-type-defaults-card"
            >
              <Text className="text-base font-semibold mb-1" style={cardTitleStyle}>
                Automatic meal type
              </Text>
              <Text className="text-xs text-gray-400 mb-3">
                Set one local-time range for each meal category. Times outside these ranges use
                Snacks.
              </Text>
              {displayedMealBuckets.map((bucket, index) => (
                <View
                  key={index}
                  className={index > 0 ? 'border-t pt-3 mt-3' : ''}
                  style={index > 0 ? { borderColor: cardStyle.borderColor } : undefined}
                >
                  <Text className="text-sm font-semibold mb-2" style={labelStyle}>
                    {MEAL_LABELS[bucket.mealType]}
                  </Text>
                  <View className="flex-row items-center mb-2">
                    <TextInput
                      className="rounded-xl px-3 py-2 flex-1 text-center"
                      style={inputStyle}
                      value={bucket.startTime}
                      onChangeText={(startTime) => updateMealBucketDraft(index, { startTime })}
                      placeholder="08:00"
                      placeholderTextColor="#9ca3af"
                      maxLength={5}
                      keyboardType="numbers-and-punctuation"
                      accessibilityLabel={`Meal range ${index + 1} start time`}
                    />
                    <Text className="text-gray-400 mx-2">to</Text>
                    <TextInput
                      className="rounded-xl px-3 py-2 flex-1 text-center"
                      style={inputStyle}
                      value={bucket.endTime}
                      onChangeText={(endTime) => updateMealBucketDraft(index, { endTime })}
                      placeholder="10:00"
                      placeholderTextColor="#9ca3af"
                      maxLength={5}
                      keyboardType="numbers-and-punctuation"
                      accessibilityLabel={`Meal range ${index + 1} end time`}
                    />
                  </View>
                </View>
              ))}
              {!mealBucketRangesValid ? (
                <Text
                  className="text-sm text-red-600 dark:text-red-400 mb-3"
                  accessibilityRole="alert"
                  testID="meal-time-range-error"
                >
                  Use 24-hour times and make each end later than its start.
                </Text>
              ) : null}
              {mealBucketOverlaps.map(({ firstIndex, secondIndex }) => (
                <Text
                  key={`${firstIndex}-${secondIndex}`}
                  className="text-sm text-red-600 dark:text-red-400 mb-3"
                  accessibilityRole="alert"
                  testID="meal-time-overlap-error"
                >
                  {MEAL_LABELS[displayedMealBuckets[firstIndex].mealType]} and{' '}
                  {MEAL_LABELS[displayedMealBuckets[secondIndex].mealType]} overlap. Adjust one of
                  these time ranges.
                </Text>
              ))}
              {mealBucketSaveMessage ? (
                <Text
                  className="text-sm text-emerald-600 dark:text-emerald-400 mb-3"
                  accessibilityLiveRegion="polite"
                  testID="meal-time-save-feedback"
                >
                  {mealBucketSaveMessage}
                </Text>
              ) : null}
              <Pressable
                onPress={saveMealBuckets}
                disabled={mealBucketSaveDisabled}
                className="bg-emerald-500 rounded-xl py-3 px-5 items-center"
                style={mealBucketSaveDisabled ? { opacity: 0.5 } : undefined}
                accessibilityRole="button"
                accessibilityLabel="Save automatic meal times"
                accessibilityState={{ disabled: mealBucketSaveDisabled }}
              >
                <Text className="text-white font-semibold">Save meal times</Text>
              </Pressable>
            </View>

            {Platform.OS !== 'web' && (
              <>
                <Text
                  className="text-xs font-semibold uppercase mt-2 mb-2"
                  style={sectionTitleStyle}
                >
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

                  {restoredReminderNeedsActivation && (
                    <Text className="text-xs text-amber-600 dark:text-amber-400 mb-3">
                      Restored preference: {preferences.mealReminderTime}. Turn the reminder on to
                      grant permission and schedule it on this device.
                    </Text>
                  )}

                  {(reminderEnabled || restoredReminderNeedsActivation) && (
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
          </>
        )}

        {section === 'sync' && (
          <>
            {!isOnline ? (
              <SyncMessageBanner
                title="You're offline"
                message="Showing saved settings and cached data. Reconnect before syncing services."
                isDark={isDark}
                testID="settings-offline-banner"
              />
            ) : null}
            {/* prettier-ignore */}
            <SyncBackupSection sectionTitleStyle={sectionTitleStyle}>
        <FileBackupSection
          cardStyle={cardStyle}
          cardTitleStyle={cardTitleStyle}
          importing={importing}
          lastExportedAt={lastExportedAt}
          onExport={handleExport}
          onImport={handleImport}
        />
        {ONEDRIVE_SYNC_ENABLED ? (
          Platform.OS !== 'web' ? (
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
                        <ActivityIndicator
                          size="small"
                          color="#ffffff"
                          style={{ marginRight: 8 }}
                        />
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
          )
        ) : null}

        {Platform.OS === 'android' ? (
          <View className="rounded-2xl px-4 py-4 border mb-4" style={cardStyle}>
            <Text className="text-base font-semibold mb-1" style={cardTitleStyle}>
              Cloud backup — Google Drive
            </Text>
            <Text className="text-xs text-gray-400 mb-3">
              Optional private backup in your Google Drive. Nothing is uploaded until you sign in.
            </Text>
            <Text className="text-xs text-gray-400 mb-3">{PORTABLE_BACKUP_COVERAGE_COPY}</Text>
            <Text className="text-xs text-gray-400 mb-3">
              {formatSyncStatus(driveStatus, driveSignedIn)}
            </Text>
            {driveStatus.lastClearedAt ? (
              <Text className="text-xs text-gray-400 mb-3" testID="drive-last-cleared">
                Last cleared from Drive: {new Date(driveStatus.lastClearedAt).toLocaleString()}
              </Text>
            ) : null}
            {driveSignedIn && driveStatus.lastSyncedAt ? (
              <View
                className="rounded-xl border border-gray-200 dark:border-gray-700 px-3 py-3 mb-3"
                testID="drive-sync-status"
              >
                <Text className="text-sm font-semibold mb-2" style={cardTitleStyle}>
                  Sync status
                </Text>
                <Text className="text-xs text-gray-400 mb-1">
                  Last sync: {new Date(driveStatus.lastSyncedAt).toLocaleString()}
                </Text>
                <Text className="text-xs text-gray-400 mb-1">
                  Last device: {driveStatus.lastDevice?.model ?? 'Unknown'} (
                  {driveStatus.lastDevice?.anonymousId ?? 'not recorded'})
                </Text>
                <Text className="text-xs text-gray-400">
                  Authoritative side:{' '}
                  {driveStatus.authoritativeSide === 'in_sync'
                    ? 'Local and Drive match'
                    : driveStatus.authoritativeSide === 'remote'
                      ? 'Google Drive'
                      : driveStatus.authoritativeSide === 'local'
                        ? 'This device'
                        : 'Not decided'}
                </Text>
                {driveStatus.lastResolution ? (
                  <Text className="text-xs text-gray-400 mt-1">
                    Last conflict:{' '}
                    {driveStatus.lastResolution.choice === 'keep_local'
                      ? 'kept this device'
                      : 'kept Google Drive'}{' '}
                    at {new Date(driveStatus.lastResolution.resolvedAt).toLocaleString()}
                  </Text>
                ) : null}
              </View>
            ) : null}
            {driveStatus.state === 'conflict' && driveStatus.conflict ? (
              <View
                className="rounded-xl border border-amber-400 bg-amber-50 dark:bg-amber-950 px-3 py-3 mb-3"
                testID="drive-sync-conflict"
              >
                <Text className="text-sm font-semibold text-amber-900 dark:text-amber-100 mb-1">
                  This device and Google Drive have different data
                </Text>
                <Text className="text-xs text-amber-800 dark:text-amber-200 mb-3">
                  Drive was last written by {driveStatus.conflict.remoteDevice.model} (
                  {driveStatus.conflict.remoteDevice.anonymousId}) on{' '}
                  {new Date(driveStatus.conflict.remoteModifiedAt).toLocaleString()}. Choose which
                  complete copy to keep.
                </Text>
                <Pressable
                  onPress={() => setDriveDiffVisible((visible) => !visible)}
                  className="border border-amber-500 rounded-lg py-2 px-3 items-center mb-2"
                  accessibilityRole="button"
                  accessibilityLabel="View Google Drive sync differences"
                >
                  <Text className="text-amber-900 dark:text-amber-100 font-semibold text-sm">
                    {driveDiffVisible ? 'Hide diff' : 'View diff'}
                  </Text>
                </Pressable>
                {driveDiffVisible ? (
                  <ScrollView
                    className="mb-2"
                    style={{ maxHeight: 320 }}
                    nestedScrollEnabled
                    persistentScrollbar
                    testID="drive-sync-diff"
                    accessibilityLabel="Google Drive sync field differences"
                  >
                    {driveStatus.conflict.differences.map((difference) => (
                      <View
                        key={difference.label}
                        className="rounded-lg border border-amber-300 dark:border-amber-700 px-2 py-2 mb-2"
                      >
                        <Text className="text-xs font-semibold text-amber-900 dark:text-amber-100 mb-1">
                          {difference.label}: {difference.changedCount} changed (this device{' '}
                          {difference.localCount}, Drive {difference.remoteCount})
                        </Text>
                        {(difference.records ?? []).map((record) => (
                          <View
                            key={record.id}
                            className="border-t border-amber-200 dark:border-amber-800 pt-1 mt-1"
                            accessibilityLabel={`${difference.label} record ${record.label}, ${record.status.replace('_', ' ')}`}
                          >
                            <Text className="text-xs font-semibold text-amber-900 dark:text-amber-100">
                              {record.label}
                              {record.status === 'local_only'
                                ? ' — This device only'
                                : record.status === 'remote_only'
                                  ? ' — Drive only'
                                  : ''}
                            </Text>
                            {record.fields.map((field) => (
                              <View key={field.field} className="mt-1">
                                <Text className="text-xs text-amber-900 dark:text-amber-100">
                                  {formatDriveDiffField(field.field)}
                                </Text>
                                <Text
                                  className="text-xs text-amber-800 dark:text-amber-200"
                                  accessibilityLabel={`${formatDriveDiffField(field.field)}, this device ${field.localValue}, Drive ${field.remoteValue}`}
                                >
                                  This device: {field.localValue}
                                </Text>
                                <Text className="text-xs text-amber-800 dark:text-amber-200">
                                  Drive: {field.remoteValue}
                                </Text>
                              </View>
                            ))}
                          </View>
                        ))}
                      </View>
                    ))}
                  </ScrollView>
                ) : null}
                <View className="flex-row gap-2">
                  <Pressable
                    onPress={() => handleDriveConflictResolution('keep_local')}
                    disabled={driveSyncing}
                    className="flex-1 bg-blue-600 rounded-lg py-2.5 px-2 items-center"
                    accessibilityRole="button"
                    accessibilityLabel="Keep data on this device"
                  >
                    <Text className="text-white font-semibold text-sm">Keep this device</Text>
                  </Pressable>
                  <Pressable
                    onPress={() => handleDriveConflictResolution('keep_remote')}
                    disabled={driveSyncing}
                    className="flex-1 bg-amber-700 rounded-lg py-2.5 px-2 items-center"
                    accessibilityRole="button"
                    accessibilityLabel="Keep data from Google Drive"
                  >
                    <Text className="text-white font-semibold text-sm">Keep Google Drive</Text>
                  </Pressable>
                </View>
              </View>
            ) : null}
            {driveStatus.state === 'error' ? (
              <SyncMessageBanner
                title={
                  driveStatus.failureCode === 'authentication'
                    ? 'Reconnect Google Drive'
                    : 'Drive sync didn’t finish'
                }
                message={driveStatus.lastError ?? 'Your data was not changed. Try again.'}
                actionLabel={
                  driveStatus.failureCode === 'authentication'
                    ? 'Reconnect Google Drive'
                    : driveStatus.failureCode === 'missing_food_sources'
                      ? 'Manage food databases'
                      : driveStatus.retryable
                        ? 'Retry Google Drive sync'
                        : undefined
                }
                onAction={
                  driveStatus.failureCode === 'authentication'
                    ? handleGoogleReconnect
                    : driveStatus.failureCode === 'missing_food_sources'
                      ? () => router.push('/settings/data-sources')
                      : driveStatus.retryable
                        ? () => handleDriveSync()
                        : undefined
                }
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
                  disabled={driveSyncing || driveRemoving}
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
                <GoogleDriveRemovalButton
                  onRemove={confirmDriveRemoval}
                  driveSyncing={driveSyncing}
                  driveRemoving={driveRemoving}
                  remoteBackupExists={driveStatus.remoteBackupExists}
                />
                <Pressable
                  onPress={confirmDriveSignOut}
                  disabled={driveSyncing || driveRemoving}
                  className="bg-gray-700 rounded-xl py-3 px-5 items-center"
                  accessibilityRole="button"
                  accessibilityLabel="Disconnect Google Drive"
                  accessibilityState={{ disabled: driveSyncing || driveRemoving }}
                >
                  <Text className="text-white font-semibold text-base">
                    Disconnect Google Drive
                  </Text>
                </Pressable>
              </View>
            )}
          </View>
        ) : Platform.OS === 'web' ? (
          <View className="rounded-2xl px-4 py-4 border mb-4" style={cardStyle}>
            <Text className="text-base font-semibold mb-1" style={cardTitleStyle}>
              Cloud backup — Google Drive
            </Text>
            <Text className="text-xs text-gray-400 mb-2">
              Optional private backup in your Google Drive. Nothing is uploaded until you sign in.
            </Text>
            <Text className="text-xs text-gray-400 mb-2">{PORTABLE_BACKUP_COVERAGE_COPY}</Text>
            <Text className="text-xs text-gray-400">
              Available on Android and iOS. Web still works without sync.
            </Text>
          </View>
        ) : null}
        </SyncBackupSection>
          </>
        )}

        {section === 'integrations' && (
          <>
            <Text className="text-xs font-semibold uppercase mt-2 mb-2" style={sectionTitleStyle}>
              Connected services
            </Text>
            <View className="rounded-2xl px-4 py-4 border mb-4" style={cardStyle}>
              <Text className="text-base font-semibold mb-1" style={cardTitleStyle}>
                {nativeHealthLabel}
              </Text>
              <Text className="text-xs text-gray-400 mb-3">
                Connect once, then choose the one upstream {nativeHealthLabel} source Calorie
                Tracker should use for calorie sync.
              </Text>
              {nativeHealthConnected ? (
                <>
                  <Pressable
                    onPress={handleNativeHealthDisconnect}
                    className="bg-gray-700 rounded-xl py-2.5 px-4 items-center mb-4"
                    accessibilityRole="button"
                    accessibilityLabel={`Disconnect ${nativeHealthLabel}`}
                  >
                    <Text className="text-white font-semibold">Disconnect {nativeHealthLabel}</Text>
                  </Pressable>

                  <View className="border-t border-gray-200 dark:border-gray-700 pt-3 mb-4">
                    <Text className="text-sm font-semibold mb-1" style={cardTitleStyle}>
                      Calorie source
                    </Text>
                    <Text className="text-xs text-gray-400 mb-3">
                      Choose one reported source to avoid duplicate calories, or keep the
                      all-sources default.
                    </Text>
                    <Pressable
                      onPress={() =>
                        handleHealthSourceChange(null, `All ${nativeHealthLabel} sources`)
                      }
                      className="rounded-xl border border-gray-200 dark:border-gray-700 px-3 py-3 mb-2"
                      accessibilityRole="button"
                      accessibilityLabel={`Use all ${nativeHealthLabel} sources`}
                    >
                      <Text className="text-sm font-semibold" style={cardTitleStyle}>
                        {preferences.preferredHealthSource === null ? '✓ ' : ''}All{' '}
                        {nativeHealthLabel}
                        sources
                      </Text>
                    </Pressable>
                    {healthDataOrigins.map((origin) => (
                      <Pressable
                        key={origin.id}
                        onPress={() => handleHealthSourceChange(origin.id, origin.label)}
                        className="rounded-xl border border-gray-200 dark:border-gray-700 px-3 py-3 mb-2"
                        accessibilityRole="button"
                        accessibilityLabel={`Use ${origin.label} ${nativeHealthLabel} source`}
                      >
                        <Text className="text-sm font-semibold" style={cardTitleStyle}>
                          {preferences.preferredHealthSource === origin.id ? '✓ ' : ''}
                          {origin.label}
                        </Text>
                        <Text className="text-xs text-gray-400 mt-1">
                          Reported by {nativeHealthLabel}
                        </Text>
                      </Pressable>
                    ))}
                    {preferences.preferredHealthSource &&
                    !healthDataOrigins.some(
                      (origin) => origin.id === preferences.preferredHealthSource
                    ) ? (
                      <Text className="text-xs text-amber-600 dark:text-amber-400 mt-1">
                        No calorie records from the previously selected source were found in the
                        past year. Choose another source before syncing.
                      </Text>
                    ) : null}
                  </View>
                </>
              ) : (
                <>
                  <Text className="text-xs text-gray-400 mb-3">
                    Available on supported {nativeHealthPlatform} devices.
                  </Text>
                  <Pressable
                    onPress={handleNativeHealthConnect}
                    disabled={Platform.OS === 'web'}
                    className="bg-gray-700 rounded-xl py-2.5 px-4 items-center mb-4"
                    style={Platform.OS === 'web' ? { opacity: 0.5 } : undefined}
                    accessibilityRole="button"
                    accessibilityLabel={`Connect ${nativeHealthLabel}`}
                  >
                    <Text className="text-white font-semibold">Connect {nativeHealthLabel}</Text>
                  </Pressable>
                </>
              )}

              {manualHealthSyncMessage && manualHealthSyncError ? (
                <SyncMessageBanner
                  title="Health sync didn’t finish"
                  message={manualHealthSyncMessage}
                  actionLabel="Retry health sync"
                  onAction={handleManualHealthSync}
                  isDark={isDark}
                  testID="health-sync-error-banner"
                />
              ) : manualHealthSyncMessage ? (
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
                disabled={
                  manualHealthSyncing ||
                  !activeHealthProvider ||
                  Boolean(
                    preferences.preferredHealthSource &&
                    !healthDataOrigins.some(
                      (origin) => origin.id === preferences.preferredHealthSource
                    )
                  )
                }
                className="bg-blue-600 rounded-xl py-3 px-5 items-center"
                accessibilityRole="button"
                accessibilityLabel="Sync health data now"
                accessibilityState={{
                  disabled:
                    manualHealthSyncing ||
                    !activeHealthProvider ||
                    Boolean(
                      preferences.preferredHealthSource &&
                      !healthDataOrigins.some(
                        (origin) => origin.id === preferences.preferredHealthSource
                      )
                    ),
                }}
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
          </>
        )}

        {section === 'about' && (
          <>
            <Text className="text-xs font-semibold uppercase mb-2" style={sectionTitleStyle}>
              Legal
            </Text>
            <View
              className="rounded-2xl px-4 py-4 mb-4 border"
              style={cardStyle}
              testID="settings-health-disclaimer-card"
            >
              <HealthDisclaimer isDark={isDark} />
            </View>

            <AboutSection
              cardStyle={cardStyle}
              cardTitleStyle={cardTitleStyle}
              sectionTitleStyle={sectionTitleStyle}
            />
            <DiaryDataSection
              cardStyle={cardStyle}
              cardTitleStyle={cardTitleStyle}
              sectionTitleStyle={sectionTitleStyle}
              onClearDiaryData={confirmClearDiaryData}
            />
          </>
        )}
      </ScrollView>
      <FoodCountryPickerModal
        visible={countryPickerOpen}
        countryCode={preferences.countryCode}
        isDark={isDark}
        cardStyle={cardStyle}
        cardTitleStyle={cardTitleStyle}
        onClose={() => setCountryPickerOpen(false)}
        onSelect={(countryCode) => {
          setCountryCodePreference(countryCode);
          setCountryPickerOpen(false);
        }}
      />
      <HealthPermissionDisclosureModal
        provider={healthDisclosureProvider}
        isDark={isDark}
        onAccept={acceptHealthPermissionDisclosure}
        onDismiss={dismissHealthPermissionDisclosure}
      />
    </SafeAreaView>
  );
}
