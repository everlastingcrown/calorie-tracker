import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import { create } from 'zustand';
import { getDatabase } from '@/db/database';
import { readWebStorageValue, writeWebStorageValue } from '@/stores/webStorage';

export const DIARY_TUTORIAL_STORAGE_KEY = 'diary-tutorial-completed';
const IOS_STORAGE_MIGRATION_KEY = 'diary-tutorial-ios-storage-migrated';
const COMPLETED_VALUE = '1';

interface DiaryTutorialState {
  completed: boolean;
  hydrated: boolean;
  loadCompletionStatus: () => Promise<void>;
  complete: () => Promise<void>;
}

async function readCompleted(): Promise<boolean> {
  if (Platform.OS === 'web' || typeof globalThis.localStorage !== 'undefined') {
    return readWebStorageValue(DIARY_TUTORIAL_STORAGE_KEY) === COMPLETED_VALUE;
  }
  if (Platform.OS === 'ios') {
    return (
      getDatabase().getFirstSync<{ value: string | null }>(
        'SELECT value FROM app_preferences WHERE key = ?',
        [DIARY_TUTORIAL_STORAGE_KEY]
      )?.value === COMPLETED_VALUE
    );
  }
  return (await SecureStore.getItemAsync(DIARY_TUTORIAL_STORAGE_KEY)) === COMPLETED_VALUE;
}

async function writeCompleted(): Promise<void> {
  if (Platform.OS === 'web' || typeof globalThis.localStorage !== 'undefined') {
    writeWebStorageValue(DIARY_TUTORIAL_STORAGE_KEY, COMPLETED_VALUE);
    return;
  }
  if (Platform.OS === 'ios') {
    getDatabase().runSync(
      'INSERT INTO app_preferences (key, value, updated_at) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at',
      [DIARY_TUTORIAL_STORAGE_KEY, COMPLETED_VALUE, new Date().toISOString()]
    );
    return;
  }
  await SecureStore.setItemAsync(DIARY_TUTORIAL_STORAGE_KEY, COMPLETED_VALUE);
}

export async function initializeIosDiaryTutorialCompletion(
  previouslyCompletedOnboarding: boolean
): Promise<void> {
  if (Platform.OS !== 'ios') return;
  const database = getDatabase();
  const migrated = database.getFirstSync<{ value: string | null }>(
    'SELECT value FROM app_preferences WHERE key = ?',
    [IOS_STORAGE_MIGRATION_KEY]
  );
  if (migrated) return;

  // SecureStore can survive an iOS reinstall. Only an existing onboarding record
  // proves this is an upgrade whose old tutorial status should be carried forward.
  if (
    previouslyCompletedOnboarding &&
    (await SecureStore.getItemAsync(DIARY_TUTORIAL_STORAGE_KEY)) === COMPLETED_VALUE
  ) {
    await writeCompleted();
  }
  database.runSync('INSERT INTO app_preferences (key, value, updated_at) VALUES (?, ?, ?)', [
    IOS_STORAGE_MIGRATION_KEY,
    COMPLETED_VALUE,
    new Date().toISOString(),
  ]);
}

export const useDiaryTutorialStore = create<DiaryTutorialState>((set) => ({
  completed: false,
  hydrated: false,
  loadCompletionStatus: async () => {
    try {
      set({ completed: await readCompleted(), hydrated: true });
    } catch {
      set({ completed: false, hydrated: true });
    }
  },
  complete: async () => {
    set({ completed: true, hydrated: true });
    await writeCompleted();
  },
}));
