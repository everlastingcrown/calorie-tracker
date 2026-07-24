import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { create } from 'zustand';
import { readWebStorageValue, writeWebStorageValue } from '@/stores/webStorage';

export const ADD_FOOD_TOOLTIP_STORAGE_KEY = 'add-food-hold-tooltip-dismissed';
const DISMISSED_VALUE = '1';

interface AddFoodTooltipState {
  dismissed: boolean;
  hydrated: boolean;
  loadDismissedStatus: () => Promise<void>;
  dismiss: () => Promise<void>;
}

async function readDismissed(): Promise<boolean> {
  if (Platform.OS === 'web' || typeof globalThis.localStorage !== 'undefined') {
    return readWebStorageValue(ADD_FOOD_TOOLTIP_STORAGE_KEY) === DISMISSED_VALUE;
  }
  return (await SecureStore.getItemAsync(ADD_FOOD_TOOLTIP_STORAGE_KEY)) === DISMISSED_VALUE;
}

async function writeDismissed(): Promise<void> {
  if (Platform.OS === 'web' || typeof globalThis.localStorage !== 'undefined') {
    writeWebStorageValue(ADD_FOOD_TOOLTIP_STORAGE_KEY, DISMISSED_VALUE);
    return;
  }
  await SecureStore.setItemAsync(ADD_FOOD_TOOLTIP_STORAGE_KEY, DISMISSED_VALUE);
}

export const useAddFoodTooltipStore = create<AddFoodTooltipState>((set) => ({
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
    await writeDismissed();
    set({ dismissed: true, hydrated: true });
  },
}));
