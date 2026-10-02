import type { FoodDatabaseUpdate } from '@/services/food-database/FoodDatabaseUpdateService';
import { create } from 'zustand';
import { usePreferencesStore } from './preferencesStore';

interface InAppNotification {
  id: string;
  title: string;
  message: string;
  kind?: 'dataset';
}

interface NotificationState {
  notifications: InAppNotification[];
  seenEvents: Set<string>;
  claimEvent: (id: string) => boolean;
  notify: (notification: InAppNotification) => void;
  dismiss: (id: string) => void;
}

// Session state only: dismissed events must not leak into portable backups.
export const useInAppNotificationStore = create<NotificationState>((set, get) => ({
  notifications: [],
  seenEvents: new Set(),
  claimEvent: (id) => {
    if (!usePreferencesStore.getState().preferences.inAppNotificationsEnabled) return false;
    if (get().seenEvents.has(id)) return false;
    set({ seenEvents: new Set([...get().seenEvents, id]) });
    return true;
  },
  notify: (notification) => {
    if (!get().claimEvent(notification.id)) return;
    set({ notifications: [...get().notifications, notification] });
  },
  dismiss: (id) => {
    set({ notifications: get().notifications.filter((item) => item.id !== id) });
  },
}));

usePreferencesStore.subscribe((state) => {
  if (!state.preferences.inAppNotificationsEnabled) {
    useInAppNotificationStore.setState({ notifications: [] });
  }
});

let backupAttempt = 0;

export function nextBackupNotificationId(provider: string): string {
  return `backup:${provider}:${++backupAttempt}`;
}

export function notifyBackupResult(
  id: string,
  provider: string,
  status: { state: string; lastError: string | null }
): void {
  if (!['synced', 'error', 'conflict'].includes(status.state)) return;
  useInAppNotificationStore.getState().notify({
    id,
    title: status.state === 'synced' ? 'Backup synced' : 'Backup sync needs attention',
    message:
      status.state === 'synced'
        ? `Your ${provider} backup is up to date.`
        : status.state === 'conflict'
          ? `Review the ${provider} backup conflict in Settings.`
          : `${provider} sync didn’t finish. Check Settings to retry.`,
  });
}

export function claimDatasetUpdates(updates: FoodDatabaseUpdate[]): FoodDatabaseUpdate[] {
  return updates.filter((update) =>
    useInAppNotificationStore
      .getState()
      .claimEvent(`dataset:${update.databaseId}:${update.availableVersion}`)
  );
}

export function notifyDatasetApplied(databaseId: string, name: string, version: string): void {
  useInAppNotificationStore.getState().notify({
    id: `dataset-applied:${databaseId}:${version}`,
    kind: 'dataset',
    title: 'Dataset updated',
    message: `${name} updated to ${version}.`,
  });
}
