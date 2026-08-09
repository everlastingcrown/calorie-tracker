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

interface PreferenceRow {
  value: string | null;
}

interface CalorieTargetCalculatorState {
  draft: CalorieTargetCalculatorDraft | null;
  hydrated: boolean;
  loadDraft: () => void;
  saveDraft: (draft: CalorieTargetCalculatorDraft) => void;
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

export const useCalorieTargetCalculatorStore = create<CalorieTargetCalculatorState>((set, get) => ({
  draft: null,
  hydrated: false,
  loadDraft: () => {
    if (get().hydrated) return;
    set({ draft: readDraft(), hydrated: true });
  },
  saveDraft: (draft) => {
    writeDraft(draft);
    set({ draft, hydrated: true });
  },
}));
