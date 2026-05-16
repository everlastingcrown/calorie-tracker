import { create } from 'zustand';
import { Platform } from 'react-native';
import { PairingRepository } from '@/db/repositories/PairingRepository';
import { getDatabase } from '@/db/database';
import type { FoodSuggestion } from '@/types';

interface SuggestionState {
  activeMealType: string | null;
  suggestions: FoodSuggestion[];
  dismissedIds: string[];
  loadSuggestions: (foodId: string, mealType: string, existingFoodIds: string[]) => void;
  dismissSuggestion: (foodId: string) => void;
  clearSuggestions: () => void;
}

export const useSuggestionStore = create<SuggestionState>((set, get) => ({
  activeMealType: null,
  suggestions: [],
  dismissedIds: [],

  loadSuggestions: (foodId, mealType, existingFoodIds) => {
    if (Platform.OS === 'web') return;
    const repo = new PairingRepository(getDatabase());
    const dismissed = get().dismissedIds;
    const exclude = [...existingFoodIds, ...dismissed];
    const suggestions = repo.getSuggestions(foodId, mealType, exclude);
    set({ activeMealType: mealType, suggestions });
  },

  dismissSuggestion: (foodId) => {
    set((state) => ({
      dismissedIds: [...state.dismissedIds, foodId],
      suggestions: state.suggestions.filter((s) => s.foodId !== foodId),
    }));
  },

  clearSuggestions: () => {
    set({ activeMealType: null, suggestions: [] });
  },
}));
