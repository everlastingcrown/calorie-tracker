import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { create } from 'zustand';
import { readWebStorageValue, writeWebStorageValue } from '@/stores/webStorage';

const STORAGE_KEY = 'onboarding-completed';
const COMPLETE_VALUE = '1';
const DISCLAIMER_ACCEPTANCE_STORAGE_KEY = 'health-disclaimer-accepted-version';
const DISCLAIMER_VERSION = '1';

interface OnboardingState {
  completed: boolean;
  hydrated: boolean;
  loadOnboardingStatus: () => Promise<void>;
  completeOnboarding: () => Promise<void>;
}

async function readCompleted(): Promise<boolean> {
  if (Platform.OS === 'web') {
    return readWebStorageValue(STORAGE_KEY) === COMPLETE_VALUE;
  }
  return (await SecureStore.getItemAsync(STORAGE_KEY)) === COMPLETE_VALUE;
}

async function writeCompleted(): Promise<void> {
  if (Platform.OS === 'web') {
    writeWebStorageValue(STORAGE_KEY, COMPLETE_VALUE);
    return;
  }
  await SecureStore.setItemAsync(STORAGE_KEY, COMPLETE_VALUE);
}

async function writeDisclaimerAcceptance(): Promise<void> {
  if (Platform.OS === 'web') {
    writeWebStorageValue(DISCLAIMER_ACCEPTANCE_STORAGE_KEY, DISCLAIMER_VERSION);
    return;
  }
  await SecureStore.setItemAsync(DISCLAIMER_ACCEPTANCE_STORAGE_KEY, DISCLAIMER_VERSION);
}

export const useOnboardingStore = create<OnboardingState>((set) => ({
  completed: false,
  hydrated: false,
  loadOnboardingStatus: async () => {
    try {
      set({ completed: await readCompleted(), hydrated: true });
    } catch {
      set({ completed: false, hydrated: true });
    }
  },
  completeOnboarding: async () => {
    await writeDisclaimerAcceptance();
    await writeCompleted();
    set({ completed: true, hydrated: true });
  },
}));
