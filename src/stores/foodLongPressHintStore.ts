import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { create } from 'zustand';
import { readWebStorageValue, writeWebStorageValue } from '@/stores/webStorage';

export const FOOD_LONG_PRESS_HINT_STORAGE_KEY = 'food-long-press-hint-dismissed';
const DISMISSED_VALUE = '1';

interface FoodLongPressHintState {
  dismissed: boolean;
  hydrated: boolean;
  loadDismissedStatus: () => Promise<void>;
  dismiss: () => Promise<void>;
}

async function readDismissed(): Promise<boolean> {
  if (Platform.OS === 'web' || typeof globalThis.localStorage !== 'undefined') {
    return readWebStorageValue(FOOD_LONG_PRESS_HINT_STORAGE_KEY) === DISMISSED_VALUE;
  }
  return (await SecureStore.getItemAsync(FOOD_LONG_PRESS_HINT_STORAGE_KEY)) === DISMISSED_VALUE;
}

async function writeDismissed(): Promise<void> {
  if (Platform.OS === 'web' || typeof globalThis.localStorage !== 'undefined') {
    writeWebStorageValue(FOOD_LONG_PRESS_HINT_STORAGE_KEY, DISMISSED_VALUE);
    return;
  }
  await SecureStore.setItemAsync(FOOD_LONG_PRESS_HINT_STORAGE_KEY, DISMISSED_VALUE);
}

export const useFoodLongPressHintStore = create<FoodLongPressHintState>((set) => ({
  dismissed: false,
  hydrated: false,
  loadDismissedStatus: async () => {
    try {
      set({ dismissed: await readDismissed(), hydrated: true });
    } catch {
      set({ dismissed: false, hydrated: true });
    }
  },
  dismiss: async () => {
    set({ dismissed: true, hydrated: true });
    await writeDismissed();
  },
}));
