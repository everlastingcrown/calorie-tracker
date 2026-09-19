import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import { create } from 'zustand';
import { readWebStorageValue, writeWebStorageValue } from '@/stores/webStorage';

export const DIARY_TUTORIAL_STORAGE_KEY = 'diary-tutorial-completed';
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
  return (await SecureStore.getItemAsync(DIARY_TUTORIAL_STORAGE_KEY)) === COMPLETED_VALUE;
}

async function writeCompleted(): Promise<void> {
  if (Platform.OS === 'web' || typeof globalThis.localStorage !== 'undefined') {
    writeWebStorageValue(DIARY_TUTORIAL_STORAGE_KEY, COMPLETED_VALUE);
    return;
  }
  await SecureStore.setItemAsync(DIARY_TUTORIAL_STORAGE_KEY, COMPLETED_VALUE);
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
