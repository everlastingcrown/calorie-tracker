import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Platform, Pressable, Text, View } from 'react-native';
import type { StyleProp, TextStyle, ViewStyle } from 'react-native';
import { router } from 'expo-router';
import { getDatabase } from '@/db/database';
import { SyncMessageBanner } from '@/components/SyncMessageBanner';
import {
  ICloudBackupService,
  type ICloudBackupStatus,
  type ICloudConflictChoice,
} from '@/services/icloud/ICloudBackupService';
import { isICloudBackupConfigured } from '@/services/icloud/ICloudBackupNative';

const INITIAL_STATUS: ICloudBackupStatus = {
  state: 'unavailable',
  accountStatus: 'unavailable',
  lastSyncedAt: null,
  lastError: null,
  lastSyncedFingerprint: null,
  authoritativeSide: null,
  conflict: null,
  missingFoodSources: null,
};

interface Props {
  cardStyle: StyleProp<ViewStyle>;
  cardTitleStyle: StyleProp<TextStyle>;
  isDark: boolean;
}

export function ICloudBackupSection({ cardStyle, cardTitleStyle, isDark }: Props) {
  const [status, setStatus] = useState(INITIAL_STATUS);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const service = new ICloudBackupService(getDatabase());
    const [savedStatus, accountStatus] = await Promise.all([
      service.getStatus(),
      service.getAvailability(),
    ]);
    setStatus({
      ...savedStatus,
      accountStatus,
      state: accountStatus === 'available' ? savedStatus.state : 'unavailable',
      lastError:
        accountStatus === 'signed_out'
          ? 'Sign in to iCloud and enable iCloud Drive to use cloud backup.'
          : savedStatus.lastError,
    });
  }, []);

  useEffect(() => {
    if (Platform.OS === 'ios' && isICloudBackupConfigured()) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- load resolves native iCloud state asynchronously.
      void load();
    }
  }, [load]);

  const runSync = useCallback(async () => {
    setBusy(true);
    try {
      const next = await new ICloudBackupService(getDatabase()).syncNow();
      setStatus(next);
      if (next.missingFoodSources?.length) {
        Alert.alert(
          'Food database required',
          `Restore ${next.missingFoodSources.map((source) => source.databaseName).join(', ')}, then retry. Your local data was not changed.`,
          [
            { text: 'Cancel', style: 'cancel' },
            {
              text: 'Manage food databases',
              onPress: () => router.push('/settings/data-sources'),
            },
          ]
        );
      }
    } finally {
      setBusy(false);
    }
  }, []);

  const resolveConflict = useCallback(async (choice: ICloudConflictChoice) => {
    setBusy(true);
    try {
      setStatus(await new ICloudBackupService(getDatabase()).resolveConflict(choice));
    } finally {
      setBusy(false);
    }
  }, []);

  if (Platform.OS !== 'ios' || !isICloudBackupConfigured()) return null;

  const available = status.accountStatus === 'available';

  return (
    <View
      className="rounded-2xl px-4 py-4 border mb-4"
      style={cardStyle}
      testID="icloud-backup-section"
    >
      <Text className="text-base font-semibold mb-1" style={cardTitleStyle}>
        Apple Cloud backup — iCloud Drive
      </Text>
      <Text className="text-xs text-gray-400 mb-3">
        Stores the same portable backup as JSON export in your private iCloud Drive container.
      </Text>
      {status.lastSyncedAt ? (
        <Text className="text-xs text-gray-400 mb-3">
          Last backup: {new Date(status.lastSyncedAt).toLocaleString()}
        </Text>
      ) : null}
      {!available ? (
        <SyncMessageBanner
          title={
            status.accountStatus === 'signed_out' ? 'iCloud sign-in required' : 'iCloud unavailable'
          }
          message={
            status.lastError ??
            'Use Export JSON above until iCloud Drive is available on this device.'
          }
          isDark={isDark}
          testID="icloud-unavailable-banner"
        />
      ) : null}
      {status.state === 'error' ? (
        <SyncMessageBanner
          title="iCloud backup didn’t finish"
          message={status.lastError ?? 'Your local data was not changed. Try again.'}
          actionLabel="Retry iCloud backup"
          onAction={runSync}
          isDark={isDark}
          testID="icloud-error-banner"
        />
      ) : null}
      {status.state === 'conflict' && status.conflict ? (
        <View
          className="rounded-xl border border-amber-400 bg-amber-50 dark:bg-amber-950 px-3 py-3 mb-3"
          testID="icloud-backup-conflict"
        >
          <Text className="text-sm font-semibold text-amber-900 dark:text-amber-100 mb-1">
            This iPhone and iCloud have different data
          </Text>
          <Text className="text-xs text-amber-800 dark:text-amber-200 mb-3">
            {status.conflict.differences.reduce(
              (count, difference) => count + difference.changedCount,
              0
            )}{' '}
            portable records differ. Choose which complete copy to keep.
          </Text>
          <View className="flex-row gap-2">
            <Pressable
              onPress={() => resolveConflict('keep_local')}
              disabled={busy}
              className="flex-1 bg-blue-600 rounded-lg py-2.5 px-2 items-center"
              accessibilityRole="button"
              accessibilityLabel="Keep data on this iPhone"
            >
              <Text className="text-white font-semibold text-sm">Keep this iPhone</Text>
            </Pressable>
            <Pressable
              onPress={() => resolveConflict('keep_remote')}
              disabled={busy}
              className="flex-1 bg-amber-700 rounded-lg py-2.5 px-2 items-center"
              accessibilityRole="button"
              accessibilityLabel="Restore data from iCloud"
            >
              <Text className="text-white font-semibold text-sm">Keep iCloud</Text>
            </Pressable>
          </View>
        </View>
      ) : null}
      <Pressable
        onPress={runSync}
        disabled={!available || busy}
        className="bg-blue-600 rounded-xl py-3 px-5 items-center"
        style={{ opacity: available && !busy ? 1 : 0.5 }}
        accessibilityRole="button"
        accessibilityLabel="Back up or restore with iCloud"
        accessibilityState={{ disabled: !available || busy }}
      >
        <View className="flex-row items-center justify-center">
          {busy ? (
            <ActivityIndicator size="small" color="#ffffff" style={{ marginRight: 8 }} />
          ) : null}
          <Text className="text-white font-semibold text-base">
            {busy ? 'Checking iCloud...' : 'Back up or restore now'}
          </Text>
        </View>
      </Pressable>
    </View>
  );
}
