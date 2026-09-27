import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { create } from 'zustand';
import { getDatabase } from '@/db/database';
import { initializeIosDiaryTutorialCompletion } from '@/stores/diaryTutorialStore';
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

interface PreferenceRow {
  value: string | null;
}

function shouldUseIosStorage(): boolean {
  return Platform.OS === 'ios' && typeof globalThis.localStorage === 'undefined';
}

function readIosStorageValue(key: string): string | null {
  return (
    getDatabase().getFirstSync<PreferenceRow>('SELECT value FROM app_preferences WHERE key = ?', [
      key,
    ])?.value ?? null
  );
}

function writeIosStorageValue(key: string, value: string): void {
  getDatabase().runSync(
    'INSERT INTO app_preferences (key, value, updated_at) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at',
    [key, value, new Date().toISOString()]
  );
}

async function readCompleted(): Promise<boolean> {
  if (Platform.OS === 'web') {
    return readWebStorageValue(STORAGE_KEY) === COMPLETE_VALUE;
  }
  if (shouldUseIosStorage()) {
    return readIosStorageValue(STORAGE_KEY) === COMPLETE_VALUE;
  }
  return (await SecureStore.getItemAsync(STORAGE_KEY)) === COMPLETE_VALUE;
}

async function writeCompleted(): Promise<void> {
  if (Platform.OS === 'web') {
    writeWebStorageValue(STORAGE_KEY, COMPLETE_VALUE);
    return;
  }
  if (shouldUseIosStorage()) {
    writeIosStorageValue(STORAGE_KEY, COMPLETE_VALUE);
    return;
  }
  await SecureStore.setItemAsync(STORAGE_KEY, COMPLETE_VALUE);
}

async function readDisclaimerAccepted(): Promise<boolean> {
  const acceptedVersion =
    Platform.OS === 'web'
      ? readWebStorageValue(DISCLAIMER_ACCEPTANCE_STORAGE_KEY)
      : shouldUseIosStorage()
        ? readIosStorageValue(DISCLAIMER_ACCEPTANCE_STORAGE_KEY)
        : await SecureStore.getItemAsync(DISCLAIMER_ACCEPTANCE_STORAGE_KEY);
  return acceptedVersion === DISCLAIMER_VERSION;
}

async function writeDisclaimerAcceptance(): Promise<void> {
  if (Platform.OS === 'web') {
    writeWebStorageValue(DISCLAIMER_ACCEPTANCE_STORAGE_KEY, DISCLAIMER_VERSION);
    return;
  }
  if (shouldUseIosStorage()) {
    writeIosStorageValue(DISCLAIMER_ACCEPTANCE_STORAGE_KEY, DISCLAIMER_VERSION);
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
    await initializeIosDiaryTutorialCompletion(completed).catch(() => {
      // Tutorial state can be retried independently of the onboarding gate.
    });
    set({ completed, disclaimerAccepted, hydrated: true });
  },
  completeOnboarding: async () => {
    await initializeIosDiaryTutorialCompletion(false);
    await writeDisclaimerAcceptance();
    await writeCompleted();
    set({ completed: true, disclaimerAccepted: true, hydrated: true });
  },
  acceptHealthDisclaimer: async () => {
    await writeDisclaimerAcceptance();
    set({ disclaimerAccepted: true, hydrated: true });
  },
}));
