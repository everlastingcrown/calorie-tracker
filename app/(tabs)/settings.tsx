import { useCallback, useEffect, useState } from 'react';
import {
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
import Constants from 'expo-constants';
import * as DocumentPicker from 'expo-document-picker';
import * as Google from 'expo-auth-session/providers/google';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import * as WebBrowser from 'expo-web-browser';
import { GoogleFitWebService } from '@/services/health/GoogleFitWebService';
import { signInWithGoogleNative } from '@/services/auth/GoogleNativeAuthService';
import { ExportService } from '@/services/export/ExportService';
import { ImportService, type ImportMode } from '@/services/import/ImportService';
import { getDatabase } from '@/db/database';
import { useBurnStore } from '@/stores/burnStore';
import { useTargetsStore } from '@/stores/targetsStore';
import type { Target } from '@/types';
import {
  GoogleDriveSyncService,
  type GoogleDriveSyncStatus,
} from '@/services/sync/GoogleDriveSyncService';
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
const FIT_SYNC_INTERVAL_MS = 6 * 60 * 60 * 1000;

interface GoogleOAuthConfig {
  webClientId?: string;
  iosClientId?: string;
  androidClientId?: string;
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

function localDateStr(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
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

function formatSyncStatus(status: GoogleDriveSyncStatus, signedIn: boolean): string {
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
  if (lastError) return lastError;
  if (!signedIn) return 'Not connected.';
  if (lastSyncedAt) return `Synced ${formatExportDate(lastSyncedAt)}.`;
  return 'Ready to sync.';
}

function parseOptionalMacroTarget(value: string): number | null | undefined {
  const trimmed = value.trim();
  if (!trimmed) return null;
  const parsed = parseFloat(trimmed);
  return !isNaN(parsed) && parsed > 0 ? parsed : undefined;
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
  const googleOAuthConfig = getGoogleOAuthConfig();
  const isGoogleOAuthConfigured = hasGoogleOAuthConfig(googleOAuthConfig);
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
  const { currentTarget, loadCurrentTarget, saveTarget } = useTargetsStore();
  const importHealthReadings = useBurnStore((state) => state.importHealthReadings);
  const [targetOverride, setTargetOverride] = useState<string | null>(null);
  const [proteinTargetOverride, setProteinTargetOverride] = useState<string | null>(null);
  const [carbsTargetOverride, setCarbsTargetOverride] = useState<string | null>(null);
  const [fatTargetOverride, setFatTargetOverride] = useState<string | null>(null);
  const inputValue = targetOverride ?? currentTarget?.calories?.toString() ?? '';
  const proteinInputValue = proteinTargetOverride ?? currentTarget?.proteinG?.toString() ?? '';
  const carbsInputValue = carbsTargetOverride ?? currentTarget?.carbsG?.toString() ?? '';
  const fatInputValue = fatTargetOverride ?? currentTarget?.fatG?.toString() ?? '';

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
  const [fitSignedIn, setFitSignedIn] = useState(false);
  const [fitAccessToken, setFitAccessToken] = useState<string | null>(null);
  const [fitLastSyncedAt, setFitLastSyncedAt] = useState<string | null>(null);
  const [fitLastError, setFitLastError] = useState<string | null>(null);
  const [fitSyncing, setFitSyncing] = useState(false);

  useEffect(() => {
    loadCurrentTarget(localDateStr());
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
    }
  }, [loadCurrentTarget]);

  function handleSaveTarget() {
    const calories = parseInt(inputValue, 10);
    if (isNaN(calories) || calories <= 0) {
      Alert.alert('Invalid value', 'Please enter a valid calorie target greater than 0.');
      return;
    }
    const proteinG = parseOptionalMacroTarget(proteinInputValue);
    const carbsG = parseOptionalMacroTarget(carbsInputValue);
    const fatG = parseOptionalMacroTarget(fatInputValue);
    if (proteinG === undefined || carbsG === undefined || fatG === undefined) {
      Alert.alert('Invalid value', 'Macro targets must be empty or greater than 0.');
      return;
    }
    const target: Target = {
      id: generateId(),
      calories,
      proteinG,
      carbsG,
      fatG,
      effectiveFrom: localDateStr(),
    };
    saveTarget(target);
    setTargetOverride(null);
    setProteinTargetOverride(null);
    setCarbsTargetOverride(null);
    setFatTargetOverride(null);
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
        if (status.state === 'error') {
          Alert.alert('Google Drive sync failed', status.lastError ?? 'Unable to sync.');
        }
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

  const handleFitSignIn = useCallback(async () => {
    if (!isGoogleOAuthConfigured) {
      Alert.alert(
        'Google Fit is not configured',
        'Add Google OAuth client IDs to app config before enabling Fit sync.'
      );
      return;
    }
    if (Platform.OS !== 'web') {
      const date = localDateStr();
      setFitSyncing(true);
      setFitLastError(null);
      try {
        const token = await signInWithGoogleNative(googleOAuthConfig, GOOGLE_FIT_SCOPES);
        if (!token) return;

        setFitAccessToken(token.accessToken);
        setFitSignedIn(true);
        const readings = await new GoogleFitWebService().getCaloriesBurned(token.accessToken, date);
        const imported = importHealthReadings(date, readings);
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
  }, [googleOAuthConfig, importHealthReadings, isGoogleOAuthConfigured, promptFitGoogleSignIn]);

  const handleFitSync = useCallback(
    async (providedAccessToken?: string) => {
      const date = localDateStr();
      setFitSyncing(true);
      setFitLastError(null);
      try {
        const token = providedAccessToken ?? fitAccessToken;
        if (!token) {
          await handleFitSignIn();
          return;
        }

        setFitSignedIn(true);
        const readings = await new GoogleFitWebService().getCaloriesBurned(token, date);

        const imported = importHealthReadings(date, readings);
        const syncedAt = new Date().toISOString();
        setFitLastSyncedAt(syncedAt);
        if (!imported) {
          setFitLastError('No Google Fit calorie burn found for today.');
        }
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Unable to sync Google Fit.';
        setFitLastError(message);
        Alert.alert('Google Fit sync failed', message);
      } finally {
        setFitSyncing(false);
      }
    },
    [fitAccessToken, handleFitSignIn, importHealthReadings]
  );

  const handleDriveSync = useCallback(
    async (providedAccessToken?: string) => {
      const service = new GoogleDriveSyncService(getDatabase());
      const token = providedAccessToken ?? (await service.getStoredToken())?.accessToken;
      if (!token) {
        await handleGoogleSignIn();
        return;
      }

      setDriveSyncing(true);
      const status = await service.syncNow(token);
      setDriveStatus(status);
      setDriveSignedIn(status.state !== 'signed_out');
      setDriveSyncing(false);
      if (status.state === 'error') {
        Alert.alert('Google Drive sync failed', status.lastError ?? 'Unable to sync.');
      }
    },
    [handleGoogleSignIn]
  );

  const handleDriveSignOut = useCallback(async () => {
    const service = new GoogleDriveSyncService(getDatabase());
    await service.signOut();
    setDriveSignedIn(false);
    setDriveStatus({ state: 'signed_out', lastSyncedAt: null, lastError: null });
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
    if (fitGoogleResponse?.type !== 'success') return;
    const authentication = fitGoogleResponse.authentication;
    if (!authentication?.accessToken) {
      Alert.alert('Google sign-in failed', 'No access token was returned.');
      return;
    }

    Promise.resolve().then(() => {
      setFitAccessToken(authentication.accessToken);
      setFitSignedIn(true);
      handleFitSync(authentication.accessToken);
    });
  }, [fitGoogleResponse, handleFitSync]);

  useEffect(() => {
    if (!fitSignedIn) return;
    const interval = setInterval(() => {
      handleFitSync();
    }, FIT_SYNC_INTERVAL_MS);
    return () => clearInterval(interval);
  }, [fitSignedIn, handleFitSync]);

  return (
    <SafeAreaView className="flex-1 bg-gray-50">
      <ScrollView className="flex-1" contentContainerClassName="px-6 pt-6 pb-8">
        <Text className="text-2xl font-bold text-gray-900 mb-6">Settings</Text>

        {/* Daily calorie target */}
        <View className="bg-white rounded-2xl px-4 py-4 mb-4 border border-gray-100">
          <Text className="text-base font-semibold text-gray-800 mb-1">Daily calorie target</Text>
          <Text className="text-xs text-gray-400 mb-3">
            Used to show your progress toward your goal on the home screen.
          </Text>
          <View className="flex-row items-center">
            <TextInput
              className="flex-1 bg-gray-100 rounded-xl px-4 py-3 text-gray-900 mr-3"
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
          <Text className="text-sm font-medium text-gray-500 mt-4 mb-2">
            Macro targets (optional)
          </Text>
          <View className="flex-row">
            <View className="flex-1 mr-1">
              <Text className="text-xs text-gray-400 mb-1">Protein (g)</Text>
              <TextInput
                className="bg-gray-100 rounded-xl px-3 py-3 text-gray-900"
                placeholder="e.g. 150"
                placeholderTextColor="#9ca3af"
                value={proteinInputValue}
                onChangeText={setProteinTargetOverride}
                keyboardType="numeric"
                returnKeyType="next"
                accessibilityLabel="Protein target input"
              />
            </View>
            <View className="flex-1 mx-1">
              <Text className="text-xs text-gray-400 mb-1">Carbs (g)</Text>
              <TextInput
                className="bg-gray-100 rounded-xl px-3 py-3 text-gray-900"
                placeholder="e.g. 200"
                placeholderTextColor="#9ca3af"
                value={carbsInputValue}
                onChangeText={setCarbsTargetOverride}
                keyboardType="numeric"
                returnKeyType="next"
                accessibilityLabel="Carbs target input"
              />
            </View>
            <View className="flex-1 ml-1">
              <Text className="text-xs text-gray-400 mb-1">Fat (g)</Text>
              <TextInput
                className="bg-gray-100 rounded-xl px-3 py-3 text-gray-900"
                placeholder="e.g. 67"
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
              Current goal: {currentTarget.calories} kcal/day
              {currentTarget.proteinG && currentTarget.carbsG && currentTarget.fatG
                ? ` · P ${currentTarget.proteinG}g · C ${currentTarget.carbsG}g · F ${currentTarget.fatG}g`
                : ''}
            </Text>
          )}
        </View>

        {/* Meal reminders — Android/iOS only */}
        {Platform.OS !== 'web' && (
          <View className="bg-white rounded-2xl px-4 py-4 mb-4 border border-gray-100">
            <View className="flex-row items-center justify-between mb-1">
              <Text className="text-base font-semibold text-gray-800">Daily meal reminder</Text>
              <Switch
                value={reminderEnabled}
                onValueChange={handleToggleReminder}
                trackColor={{ false: '#e5e7eb', true: '#10b981' }}
                thumbColor="#ffffff"
              />
            </View>
            <Text className="text-xs text-gray-400 mb-3">Get a daily nudge to log your meals.</Text>

            {reminderEnabled && (
              <View className="flex-row items-center mt-1">
                <Text className="text-sm text-gray-600 mr-3">Time</Text>
                <TextInput
                  className="bg-gray-100 rounded-xl px-3 py-2 text-gray-900 w-14 text-center"
                  value={reminderHourInput}
                  onChangeText={setReminderHourInput}
                  keyboardType="number-pad"
                  maxLength={2}
                  returnKeyType="next"
                />
                <Text className="text-gray-400 mx-1 text-lg font-bold">:</Text>
                <TextInput
                  className="bg-gray-100 rounded-xl px-3 py-2 text-gray-900 w-14 text-center"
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
        )}

        {/* Data — export and import (Android/iOS only) */}
        {Platform.OS !== 'web' ? (
          <View className="bg-white rounded-2xl px-4 py-4 border border-gray-100 mb-4">
            <Text className="text-base font-semibold text-gray-800 mb-1">Data backup</Text>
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
          <View className="bg-white rounded-2xl px-4 py-4 border border-gray-100">
            <Text className="text-base font-semibold text-gray-800 mb-3">Data</Text>
            <Pressable
              onPress={handleExport}
              className="bg-blue-600 rounded-xl py-3 px-5 items-center"
            >
              <Text className="text-white font-semibold text-base">Export data as JSON</Text>
            </Pressable>
          </View>
        )}

        {/* Google Drive sync — Android/iOS only */}
        {Platform.OS !== 'web' ? (
          <View className="bg-white rounded-2xl px-4 py-4 border border-gray-100">
            <Text className="text-base font-semibold text-gray-800 mb-1">Google Drive sync</Text>
            <Text className="text-xs text-gray-400 mb-3">
              {formatSyncStatus(driveStatus, driveSignedIn)}
            </Text>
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
                  <Text className="text-white font-semibold text-base">
                    {driveSyncing ? 'Syncing...' : 'Sync now'}
                  </Text>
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
          <View className="bg-white rounded-2xl px-4 py-4 border border-gray-100 mt-4">
            <Text className="text-base font-semibold text-gray-800 mb-1">Google Drive sync</Text>
            <Text className="text-xs text-gray-400">
              Available on Android and iOS. Web still works without sync.
            </Text>
          </View>
        )}

        {/* Google Fit sync — Android and web */}
        {(Platform.OS === 'android' || Platform.OS === 'web') && (
          <View className="bg-white rounded-2xl px-4 py-4 border border-gray-100 mt-4">
            <Text className="text-base font-semibold text-gray-800 mb-1">Google Fit sync</Text>
            <Text className="text-xs text-gray-400 mb-3">
              {formatFitStatus(fitSignedIn, fitLastSyncedAt, fitLastError)}
            </Text>
            <Pressable
              onPress={() => handleFitSync()}
              disabled={fitSyncing || (Platform.OS === 'web' && !fitGoogleRequest)}
              className="bg-blue-600 rounded-xl py-3 px-5 items-center"
              accessibilityRole="button"
              accessibilityLabel={fitSignedIn ? 'Sync Google Fit calories' : 'Connect Google Fit'}
            >
              <Text className="text-white font-semibold text-base">
                {fitSyncing
                  ? 'Syncing...'
                  : fitSignedIn
                    ? 'Sync Google Fit calories'
                    : 'Connect Google Fit'}
              </Text>
            </Pressable>
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
