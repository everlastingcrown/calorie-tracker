import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { create } from 'zustand';
import { readWebStorageValue, writeWebStorageValue } from '@/stores/webStorage';

const STORAGE_KEY = 'onboarding-completed';
const COMPLETE_VALUE = '1';
const DISCLAIMER_ACCEPTANCE_STORAGE_KEY = 'health-disclaimer-accepted-version';
export const DISCLAIMER_VERSION = '1';

interface OnboardingState {
  completed: boolean;
  disclaimerAccepted: boolean;
  hydrated: boolean;
  loadOnboardingStatus: () => Promise<void>;
  completeOnboarding: () => Promise<void>;
  acceptHealthDisclaimer: () => Promise<void>;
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

async function readDisclaimerAccepted(): Promise<boolean> {
  const acceptedVersion =
    Platform.OS === 'web'
      ? readWebStorageValue(DISCLAIMER_ACCEPTANCE_STORAGE_KEY)
      : await SecureStore.getItemAsync(DISCLAIMER_ACCEPTANCE_STORAGE_KEY);
  return acceptedVersion === DISCLAIMER_VERSION;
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
  disclaimerAccepted: false,
  hydrated: false,
  loadOnboardingStatus: async () => {
    const [completed, disclaimerAccepted] = await Promise.all([
      readCompleted().catch(() => false),
      readDisclaimerAccepted().catch(() => false),
    ]);
    set({ completed, disclaimerAccepted, hydrated: true });
  },
  completeOnboarding: async () => {
    await writeDisclaimerAcceptance();
    await writeCompleted();
    set({ completed: true, disclaimerAccepted: true, hydrated: true });
  },
  acceptHealthDisclaimer: async () => {
    await writeDisclaimerAcceptance();
    set({ disclaimerAccepted: true, hydrated: true });
  },
}));
