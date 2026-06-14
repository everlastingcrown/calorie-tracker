import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { create } from 'zustand';
import { readWebStorageValue, writeWebStorageValue } from '@/stores/webStorage';

const STORAGE_KEY = 'onboarding-completed';
const BRANDED_DATABASE_SUGGESTION_KEY = 'onboarding-branded-database-suggestion';
const COMPLETE_VALUE = '1';
const SKIPPED_VALUE = 'skipped';

interface OnboardingState {
  completed: boolean;
  brandedDatabaseSuggestionSkipped: boolean;
  brandedDatabaseSuggestionDismissedForSession: boolean;
  hydrated: boolean;
  loadOnboardingStatus: () => Promise<void>;
  completeOnboarding: () => Promise<void>;
  skipBrandedDatabaseSuggestion: () => Promise<void>;
  remindBrandedDatabaseSuggestionLater: () => void;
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

async function readBrandedDatabaseSuggestionSkipped(): Promise<boolean> {
  if (Platform.OS === 'web') {
    return readWebStorageValue(BRANDED_DATABASE_SUGGESTION_KEY) === SKIPPED_VALUE;
  }
  return (await SecureStore.getItemAsync(BRANDED_DATABASE_SUGGESTION_KEY)) === SKIPPED_VALUE;
}

async function writeBrandedDatabaseSuggestionSkipped(): Promise<void> {
  if (Platform.OS === 'web') {
    writeWebStorageValue(BRANDED_DATABASE_SUGGESTION_KEY, SKIPPED_VALUE);
    return;
  }
  await SecureStore.setItemAsync(BRANDED_DATABASE_SUGGESTION_KEY, SKIPPED_VALUE);
}

export const useOnboardingStore = create<OnboardingState>((set) => ({
  completed: false,
  brandedDatabaseSuggestionSkipped: false,
  brandedDatabaseSuggestionDismissedForSession: false,
  hydrated: false,
  loadOnboardingStatus: async () => {
    try {
      const [completed, brandedDatabaseSuggestionSkipped] = await Promise.all([
        readCompleted(),
        readBrandedDatabaseSuggestionSkipped(),
      ]);
      set({ completed, brandedDatabaseSuggestionSkipped, hydrated: true });
    } catch {
      set({
        completed: false,
        brandedDatabaseSuggestionSkipped: false,
        brandedDatabaseSuggestionDismissedForSession: false,
        hydrated: true,
      });
    }
  },
  completeOnboarding: async () => {
    await writeCompleted();
    set({ completed: true, hydrated: true });
  },
  skipBrandedDatabaseSuggestion: async () => {
    await writeBrandedDatabaseSuggestionSkipped();
    set({
      brandedDatabaseSuggestionSkipped: true,
      brandedDatabaseSuggestionDismissedForSession: true,
    });
  },
  remindBrandedDatabaseSuggestionLater: () => {
    set({ brandedDatabaseSuggestionDismissedForSession: true });
  },
}));
