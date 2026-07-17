import { create } from 'zustand';
import { Platform } from 'react-native';
import { DiaryRepository } from '@/db/repositories/DiaryRepository';
import { PairingRepository } from '@/db/repositories/PairingRepository';
import { getDatabase } from '@/db/database';
import type { FoodSuggestion } from '@/types';

const platformOSKey: keyof typeof Platform = 'OS';

interface SuggestionState {
  activeMealType: string | null;
  suggestions: FoodSuggestion[];
  dismissedIds: string[];
  loadSuggestionsForMeal: (foodId: string, mealType: string, date: string) => void;
  dismissSuggestion: (foodId: string) => void;
  clearSuggestions: () => void;
}

export const useSuggestionStore = create<SuggestionState>((set) => ({
  activeMealType: null,
  suggestions: [],
  dismissedIds: [],

  loadSuggestionsForMeal: (foodId, mealType, date) => {
    if (Platform[platformOSKey] === 'web') return;
    const db = getDatabase();
    const diaryRepo = new DiaryRepository(db);
    const existingFoodIds = diaryRepo
      .findByDate(date)
      .filter((entry) => entry.mealType === mealType)
      .map((entry) => entry.foodId);
    const repo = new PairingRepository(db);
    const suggestions = repo.getSuggestions(foodId, mealType, existingFoodIds);
    set({ activeMealType: mealType, suggestions, dismissedIds: [] });
  },

  dismissSuggestion: (foodId) => {
    set((state) => ({
      dismissedIds: [...state.dismissedIds, foodId],
      suggestions: state.suggestions.filter((s) => s.foodId !== foodId),
    }));
  },

  clearSuggestions: () => {
    set({ activeMealType: null, suggestions: [], dismissedIds: [] });
  },
}));
