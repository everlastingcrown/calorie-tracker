import { create } from 'zustand';
import { Platform } from 'react-native';
import { DiaryRepository } from '@/db/repositories/DiaryRepository';
import { PairingRepository } from '@/db/repositories/PairingRepository';
import { getDatabase } from '@/db/database';
import type { FoodSuggestion } from '@/types';

interface SuggestionState {
  activeMealType: string | null;
  suggestions: FoodSuggestion[];
  dismissedIds: string[];
  loadSuggestionsForMeal: (foodId: string, mealType: string, date: string) => void;
  dismissSuggestion: (foodId: string) => void;
  clearSuggestions: () => void;
}

export const useSuggestionStore = create<SuggestionState>((set, get) => ({
  activeMealType: null,
  suggestions: [],
  dismissedIds: [],

  loadSuggestionsForMeal: (foodId, mealType, date) => {
    if (Platform.OS === 'web') return;
    const db = getDatabase();
    const diaryRepo = new DiaryRepository(db);
    const existingFoodIds = diaryRepo
      .findByDate(date)
      .filter((entry) => entry.mealType === mealType)
      .map((entry) => entry.foodId);
    const dismissed = get().dismissedIds;
    const repo = new PairingRepository(db);
    const suggestions = repo.getSuggestions(foodId, mealType, [...existingFoodIds, ...dismissed]);
    set({ activeMealType: mealType, suggestions });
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
