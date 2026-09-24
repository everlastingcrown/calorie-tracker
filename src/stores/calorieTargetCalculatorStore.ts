import { Platform } from 'react-native';
import { create } from 'zustand';
import { getDatabase } from '@/db/database';
import { readWebStorageValue, writeWebStorageValue } from '@/stores/webStorage';
import {
  normalizeCalorieTargetCalculatorDraft,
  serializeCalorieTargetCalculatorDraft,
  type CalorieTargetCalculatorDraft,
} from '@/utils/calorieTargetCalculatorDraft';

export {
  createEmptyCalorieTargetCalculatorDraft,
  type CalculatorMeasurementDraft,
  type CalorieTargetCalculatorDraft,
} from '@/utils/calorieTargetCalculatorDraft';

export const CALORIE_TARGET_CALCULATOR_DRAFT_KEY = 'calorieTargetCalculatorDraft';
export const CALORIE_TARGET_CALCULATOR_DISCLAIMER_KEY = 'calorieTargetCalculatorDisclaimerVersion';
export const CALORIE_TARGET_CALCULATOR_DISCLAIMER_VERSION = '2';

const NATIVE_DRAFT_WRITE_DELAY_MS = 300;
let pendingNativeDraftWrite: ReturnType<typeof setTimeout> | null = null;

interface PreferenceRow {
  value: string | null;
}

interface CalorieTargetCalculatorState {
  draft: CalorieTargetCalculatorDraft | null;
  disclaimerAccepted: boolean;
  hydrated: boolean;
  loadDraft: () => void;
  saveDraft: (draft: CalorieTargetCalculatorDraft) => void;
  saveDraftNow: (draft: CalorieTargetCalculatorDraft) => void;
  acceptDisclaimer: () => void;
}

function shouldUseWebStorage(): boolean {
  return Platform.OS === 'web' || typeof globalThis.localStorage !== 'undefined';
}

function readDraft(): CalorieTargetCalculatorDraft | null {
  const raw = shouldUseWebStorage()
    ? readWebStorageValue(CALORIE_TARGET_CALCULATOR_DRAFT_KEY)
    : getDatabase().getFirstSync<PreferenceRow>('SELECT value FROM app_preferences WHERE key = ?', [
        CALORIE_TARGET_CALCULATOR_DRAFT_KEY,
      ])?.value;
  if (!raw) return null;
  try {
    return normalizeCalorieTargetCalculatorDraft(JSON.parse(raw));
  } catch {
    return null;
  }
}

function writeDraft(draft: CalorieTargetCalculatorDraft): void {
  const serialized = serializeCalorieTargetCalculatorDraft(draft);
  if (shouldUseWebStorage()) {
    writeWebStorageValue(CALORIE_TARGET_CALCULATOR_DRAFT_KEY, serialized);
    return;
  }
  getDatabase().runSync(
    `INSERT INTO app_preferences (key, value, updated_at)
     VALUES (?, ?, ?)
     ON CONFLICT(key) DO UPDATE SET
      value = excluded.value,
      updated_at = excluded.updated_at`,
    [CALORIE_TARGET_CALCULATOR_DRAFT_KEY, serialized, new Date().toISOString()]
  );
}

function readDisclaimerAccepted(): boolean {
  const acceptedVersion = shouldUseWebStorage()
    ? readWebStorageValue(CALORIE_TARGET_CALCULATOR_DISCLAIMER_KEY)
    : getDatabase().getFirstSync<PreferenceRow>('SELECT value FROM app_preferences WHERE key = ?', [
        CALORIE_TARGET_CALCULATOR_DISCLAIMER_KEY,
      ])?.value;
  return acceptedVersion === CALORIE_TARGET_CALCULATOR_DISCLAIMER_VERSION;
}

function writeDisclaimerAccepted(): void {
  if (shouldUseWebStorage()) {
    writeWebStorageValue(
      CALORIE_TARGET_CALCULATOR_DISCLAIMER_KEY,
      CALORIE_TARGET_CALCULATOR_DISCLAIMER_VERSION
    );
    return;
  }
  getDatabase().runSync(
    `INSERT INTO app_preferences (key, value, updated_at)
     VALUES (?, ?, ?)
     ON CONFLICT(key) DO UPDATE SET
      value = excluded.value,
      updated_at = excluded.updated_at`,
    [
      CALORIE_TARGET_CALCULATOR_DISCLAIMER_KEY,
      CALORIE_TARGET_CALCULATOR_DISCLAIMER_VERSION,
      new Date().toISOString(),
    ]
  );
}

export const useCalorieTargetCalculatorStore = create<CalorieTargetCalculatorState>((set, get) => ({
  draft: null,
  disclaimerAccepted: false,
  hydrated: false,
  loadDraft: () => {
    if (get().hydrated) return;
    set({ draft: readDraft(), disclaimerAccepted: readDisclaimerAccepted(), hydrated: true });
  },
  saveDraft: (draft) => {
    set({ draft, hydrated: true });
    if (shouldUseWebStorage()) {
      writeDraft(draft);
      return;
    }

    if (pendingNativeDraftWrite) clearTimeout(pendingNativeDraftWrite);
    pendingNativeDraftWrite = setTimeout(() => {
      pendingNativeDraftWrite = null;
      writeDraft(draft);
    }, NATIVE_DRAFT_WRITE_DELAY_MS);
  },
  saveDraftNow: (draft) => {
    if (pendingNativeDraftWrite) clearTimeout(pendingNativeDraftWrite);
    pendingNativeDraftWrite = null;
    writeDraft(draft);
    set({ draft, hydrated: true });
  },
  acceptDisclaimer: () => {
    writeDisclaimerAccepted();
    set({ disclaimerAccepted: true, hydrated: true });
  },
}));
